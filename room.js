import * as THREE from './vendor/three.module.min.js';
import { createArchiveScene, defaultView, limits, photo } from './archive-scene.js';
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

full.addEventListener('click', () => {
  const sceneOnly = archive.classList.toggle('scene-only');
  full.setAttribute('aria-pressed', String(sceneOnly));
  full.textContent = sceneOnly ? '소개 함께 보기' : '공간만 보기';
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
  const current = { ...defaultView };
  const goal = { ...defaultView };
  let request = null;
  let previous = 0;
  let pointer = null;
  let suppressClick = false;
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
    const delta = previous ? Math.min(250, now - previous) : 16;
    previous = now;
    const factor = reduceMotion.matches ? 1 : 1 - Math.exp(-delta / 83);
    let movingCamera = false;
    let cameraChanged = false;
    for (const key of ['yaw', 'lift']) {
      const gap = goal[key] - current[key];
      cameraChanged ||= gap !== 0;
      current[key] = Math.abs(gap) < .00045 ? goal[key] : current[key] + gap * factor;
      movingCamera ||= current[key] !== goal[key];
    }
    if (cameraChanged) model.view(current.yaw, current.lift);
    const shadowsChanged = advanceDrawer(now);
    const openDrawer = activeDrawer !== null && activeDrawer.amount > 0;

    const frameRect = frame.getBoundingClientRect();
    const roomRect = room.getBoundingClientRect();
    const resized = needsResize;
    if (resized) resize(frameRect);
    const atStart = current.yaw === 0 && current.lift === 0;
    if (!atStart && (cameraChanged || resized)) {
      projection.render(model.camera, frameRect.width, frameRect.height);
    }
    projection.show(!atStart);
    if (openDrawer) {
      renderer.shadowMap.needsUpdate ||= shadowsChanged;
      renderer.render(model.scene, model.camera);
    }
    canvas.classList.toggle('visible', openDrawer);
    for (const drawer of drawers) placeButton(drawer.button, drawer.project(), frameRect, roomRect);
    reset.disabled = atStart && goal.yaw === 0 && goal.lift === 0 && !activeDrawer && !requestedDrawer;

    if (movingCamera || transition) schedule();
    else previous = 0;
  }

  function aim(yaw, lift) {
    goal.yaw = THREE.MathUtils.clamp(yaw, -limits.yaw, limits.yaw);
    goal.lift = THREE.MathUtils.clamp(lift, limits.liftDown, limits.liftUp);
    schedule();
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
      place(activeDrawer, t === 1 ? to : THREE.MathUtils.lerp(from, to, t * t * (3 - 2 * t)));
      if (t === 1) transition = null;
    }

    // The latest request wins. Only the active drawer can move, and the
    // next drawer takes ownership only after the active one reaches zero.
    if (activeDrawer && activeDrawer !== requestedDrawer && activeDrawer.amount === 0) {
      activeDrawer = null;
      transition = null;
    }
    if (!activeDrawer) activeDrawer = requestedDrawer;
    if (!activeDrawer) return shadowsChanged;

    const target = Number(activeDrawer === requestedDrawer);
    if (transition?.to === target) return shadowsChanged;
    const length = Math.abs(target - activeDrawer.amount);
    if (reduceMotion.matches || length === 0) {
      place(activeDrawer, target);
      transition = null;
      if (target === 0) {
        activeDrawer = null;
        // With reduced motion, settle the closing frame before replacing it.
        if (requestedDrawer) schedule();
      }
    } else {
      transition = { from: activeDrawer.amount, to: target, started: now, duration: 1000 * length };
    }
    return shadowsChanged;
  }

  function select(drawer) {
    requestedDrawer = drawer;
    schedule();
  }

  for (const drawer of drawers) {
    drawer.button.addEventListener('click', event => {
      if (!halted && !(suppressClick && event.detail > 0)) select(requestedDrawer === drawer ? null : drawer);
    });
  }

  room.addEventListener('pointerdown', event => {
    if (halted || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: goal.yaw, lift: goal.lift, active: false };
  });
  room.addEventListener('pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.active) {
      if (Math.hypot(dx, dy) < 6) return;
      pointer.active = true;
      suppressClick = true;
      room.classList.add('is-dragging');
      room.setPointerCapture(event.pointerId);
    }
    aim(pointer.yaw - dx * .0028, pointer.lift + dy * .0034);
  });
  function stopDrag(event) {
    if (pointer?.id !== event.pointerId) return;
    pointer = null;
    room.classList.remove('is-dragging');
  }
  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);
  room.addEventListener('lostpointercapture', stopDrag);

  window.addEventListener('keydown', event => {
    if (halted || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape') {
      select(null);
      return;
    }
    const offsets = { ArrowLeft: [-.082, 0], ArrowRight: [.082, 0], ArrowUp: [0, .105], ArrowDown: [0, -.105] };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const [yaw, lift] = offsets[event.key];
    aim(goal.yaw + yaw, goal.lift + lift);
  });
  reset.addEventListener('click', () => {
    room.focus({ preventScroll: true });
    aim(defaultView.yaw, defaultView.lift);
    select(null);
  });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    halted = true;
    cancelAnimationFrame(request);
    request = null;
    canvas.classList.remove('visible');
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
