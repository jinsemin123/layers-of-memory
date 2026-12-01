import * as THREE from './vendor/three.module.min.js';
import { createArchiveScene, defaultView, drawerViews, photo } from './archive-scene.js';
import { createPhotoProjection } from './photo-projection.js';

const photograph = document.querySelector('#archive-image');
const frame = photograph.parentElement;
const room = document.querySelector('#room');
const canvas = document.querySelector('#room-view');
const reset = document.querySelector('#reset');
const full = document.querySelector('#full');
const archive = document.querySelector('.archive');
const status = document.querySelector('#status');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const cameraDuration = 1250;
const drawerDuration = 500;
const openingLead = 290;
const ease = t => t * t * (3 - 2 * t);
const mix = THREE.MathUtils.lerp;

function interpolateView(from, to, progress) {
  return {
    position: from.position.map((value, i) => mix(value, to.position[i], progress)),
    target: from.target.map((value, i) => mix(value, to.target[i], progress)),
    fov: mix(from.fov, to.fov, progress)
  };
}

let sceneOnlyPreference = false;
let introOverride = null;
let focusedView = false;

function updateIntro() {
  const sceneOnly = introOverride ?? (focusedView || sceneOnlyPreference);
  archive.classList.toggle('scene-only', sceneOnly);
  full.setAttribute('aria-pressed', String(sceneOnly));
  full.textContent = sceneOnly ? '소개 함께 보기' : '공간만 보기';
}

full.addEventListener('click', () => {
  const showOnly = !archive.classList.contains('scene-only');
  if (focusedView) introOverride = showOnly;
  else sceneOnlyPreference = showOnly;
  updateIntro();
});

function placeButton(button, { points, depth }, frameRect, roomRect) {
  const x = Math.min(...points.map(point => point.x));
  const y = Math.min(...points.map(point => point.y));
  const width = Math.max(...points.map(point => point.x)) - x;
  const height = Math.max(...points.map(point => point.y)) - y;
  const left = frameRect.x + x / photo.width * frameRect.width;
  const top = frameRect.y + y / photo.height * frameRect.height;
  const visible = left < roomRect.right && top < roomRect.bottom &&
    left + width / photo.width * frameRect.width > roomRect.left &&
    top + height / photo.height * frameRect.height > roomRect.top;
  button.hidden = !visible;
  if (!visible) return;
  button.style.left = `${x / photo.width * 100}%`;
  button.style.top = `${y / photo.height * 100}%`;
  button.style.width = `${width / photo.width * 100}%`;
  button.style.height = `${height / photo.height * 100}%`;
  button.style.zIndex = String(Math.max(1, 3000 - Math.round(depth * 100)));
  const outline = points.map(point => `${(point.x - x) / width * 100}% ${(point.y - y) / height * 100}%`);
  button.style.clipPath = `polygon(${outline.join(',')})`;
}

async function start() {
  await photograph.decode();
  const projection = await createPhotoProjection(photograph, frame);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const model = createArchiveScene();
  const drawers = model.drawers.map(drawer => ({
    ...drawer,
    button: document.querySelector(`[data-drawer="${drawer.id}"]`),
    amount: 0,
    renderedAmount: 0
  }));
  let currentView = defaultView;
  let cameraTarget = null;
  let cameraTransition = null;
  let request = null;
  let halted = false;
  let needsResize = true;
  let requestedDrawer = null;
  let activeDrawer = null;
  let transition = null;

  function schedule() {
    if (!halted && request === null) request = requestAnimationFrame(render);
  }

  function resize(frameRect) {
    const pixelWidth = Math.max(1, Math.round(Math.min(2100, frameRect.width * Math.min(devicePixelRatio || 1, 1.75))));
    renderer.setSize(pixelWidth, Math.round(pixelWidth * photo.height / photo.width), false);
    needsResize = false;
  }

  function render(now) {
    request = null;
    const previousView = currentView;
    updateCamera(now);
    const shadowsChanged = advanceDrawer(now);
    const cameraChanged = previousView !== currentView;
    if (cameraChanged) model.view(currentView);
    const openDrawer = activeDrawer !== null && activeDrawer.amount > 0;

    const frameRect = frame.getBoundingClientRect();
    const roomRect = room.getBoundingClientRect();
    const resized = needsResize;
    if (resized) resize(frameRect);
    const atStart = currentView === defaultView;
    const hasFocus = !atStart || Boolean(cameraTarget);
    if (hasFocus !== focusedView) {
      focusedView = hasFocus;
      introOverride = null;
      updateIntro();
    }
    if (!atStart && (cameraChanged || resized)) {
      projection.render(model.camera, frameRect.width, frameRect.height);
    }
    projection.show(!atStart);
    if (openDrawer) {
      renderer.shadowMap.needsUpdate ||= shadowsChanged;
      renderer.render(model.scene, model.camera);
    }
    canvas.classList.toggle('visible', openDrawer);
    const side = openDrawer && !cameraTransition ? (activeDrawer.id < 10 ? 'left' : 'right') : null;
    if (side && archive.dataset.drawerSide !== side) archive.dataset.drawerSide = side;
    if (!side && archive.hasAttribute('data-drawer-side')) delete archive.dataset.drawerSide;
    const clickableRect = {
      top: roomRect.top,
      bottom: roomRect.bottom,
      left: roomRect.left + (side === 'right' ? roomRect.width * .51 : 0),
      right: roomRect.right - (side === 'left' ? roomRect.width * .51 : 0)
    };
    for (const drawer of drawers) placeButton(drawer.button, drawer.project(), frameRect, clickableRect);
    reset.disabled = atStart && !cameraTransition && !activeDrawer && !requestedDrawer;

    if (cameraTransition || transition) schedule();
  }

  function focusCamera(drawer, now) {
    if (cameraTarget === drawer) return;
    cameraTarget = drawer;
    const to = drawer ? drawerViews[drawer.id] : defaultView;
    if (reduceMotion.matches) {
      currentView = to;
      cameraTransition = null;
    } else {
      cameraTransition = { from: currentView, to, started: now };
    }
  }

  function updateCamera(now) {
    if (!cameraTransition) return;
    const { from, to, started } = cameraTransition;
    const t = Math.min(1, (now - started) / cameraDuration);
    currentView = t === 1 ? to : interpolateView(from, to, ease(t));
    if (t === 1) cameraTransition = null;
  }

  function advanceDrawer(now) {
    let shadowsChanged = false;
    function place(drawer, amount) {
      drawer.amount = amount;
      if (drawer.renderedAmount === amount) return;
      drawer.place(amount);
      drawer.renderedAmount = amount;
      shadowsChanged = true;
      const expanded = amount > 0;
      drawer.button.setAttribute('aria-expanded', String(expanded));
      drawer.button.setAttribute('aria-label', `${drawer.id}번 서랍 ${expanded ? '닫기' : '열기'}`);
    }

    if (transition) {
      const { from, to, started, duration } = transition;
      const t = Math.min(1, Math.max(0, (now - started) / duration));
      place(activeDrawer, t === 1 ? to : mix(from, to, ease(t)));
      if (t === 1) transition = null;
    }

    // The latest request wins. Only the active drawer can move, and the
    // next drawer takes ownership only after the active one reaches zero.
    if (activeDrawer && activeDrawer !== requestedDrawer && activeDrawer.amount === 0) {
      activeDrawer = null;
      transition = null;
    }
    if (!activeDrawer) {
      focusCamera(requestedDrawer, now);
      const approaching = cameraTransition && now - cameraTransition.started < cameraDuration - openingLead;
      if (!requestedDrawer || approaching) return shadowsChanged;
      activeDrawer = requestedDrawer;
    }

    const target = Number(activeDrawer === requestedDrawer);
    if (transition?.to === target) return shadowsChanged;
    const length = Math.abs(target - activeDrawer.amount);
    if (reduceMotion.matches || length === 0) {
      place(activeDrawer, target);
      transition = null;
      if (target === 0) {
        activeDrawer = null;
        // A reduced-motion close still needs to hand back control to the camera.
        schedule();
      }
    } else {
      transition = { from: activeDrawer.amount, to: target, started: now, duration: drawerDuration * length };
    }
    return shadowsChanged;
  }

  function select(drawer) {
    requestedDrawer = drawer;
    schedule();
  }

  for (const drawer of drawers) {
    drawer.button.addEventListener('click', () => {
      if (!halted) select(requestedDrawer === drawer ? null : drawer);
    });
  }

  window.addEventListener('keydown', event => {
    if (!halted && event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      select(null);
    }
  });
  reset.addEventListener('click', () => {
    room.focus({ preventScroll: true });
    select(null);
  });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    halted = true;
    cancelAnimationFrame(request);
    request = null;
    canvas.classList.remove('visible');
    delete archive.dataset.drawerSide;
    for (const drawer of drawers) drawer.button.hidden = true;
    reset.disabled = true;
    status.textContent = '3D 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
  });

  new ResizeObserver(() => {
    needsResize = true;
    schedule();
  }).observe(frame);
  status.textContent = '';
  schedule();
}

start().catch(error => {
  console.error(error);
  status.textContent = '기록실 탐색을 불러오지 못했습니다. WebGL을 지원하는 브라우저에서 다시 열어 주세요.';
});
