import * as THREE from './vendor/three.module.min.js';
import { createArchiveScene, defaultView, drawerViews, photo } from './archive-scene.js';
import { createPhotoProjection } from './photo-projection.js';
import { drawerLabels } from './archive-labels.js';
import { createPortfolioPages } from './portfolio-pages.js';

const photograph = document.querySelector('#archive-image');
const frame = photograph.parentElement;
const room = document.querySelector('#room');
const canvas = document.querySelector('#room-view');
const reset = document.querySelector('#reset');
const full = document.querySelector('#full');
const archive = document.querySelector('.archive');
const intro = document.querySelector('.intro');
const readingStart = document.querySelector('#reading-start');
const readingNav = document.querySelector('.reading-nav');
const readingPrevious = document.querySelector('#reading-previous');
const readingNext = document.querySelector('#reading-next');
const readingPosition = document.querySelector('#reading-position');
const imageViewer = document.querySelector('#portfolio-viewer');
const largeImage = imageViewer.querySelector('img');
const imageCaption = imageViewer.querySelector('figcaption');
const status = document.querySelector('#status');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const cameraDuration = 1250;
const drawerDuration = 500 / 1.5;
const folderDuration = 1090 / .75;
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
  const renderCamera = model.camera.clone();
  const frameToViewport = new THREE.Matrix4();
  const drawers = model.drawers.map(drawer => ({
    ...drawer,
    button: document.querySelector(`[data-drawer="${drawer.id}"]`),
    amount: 0,
    renderedAmount: 0
  }));
  const portfolio = createPortfolioPages(schedule);
  let currentView = defaultView;
  let cameraTarget = null;
  let cameraTransition = null;
  let request = null;
  let halted = false;
  let needsResize = true;
  let requestedDrawer = null;
  let activeDrawer = null;
  let transition = null;
  let folderProgress = 0;
  let folderMotion = null;
  let focusReadingPosition = false;

  function schedule() {
    if (!halted && request === null) request = requestAnimationFrame(render);
  }

  function resize(frameRect, roomRect) {
    const pixelRatio = Math.min(devicePixelRatio || 1, 2, 2304 / roomRect.width);
    renderer.setSize(Math.max(1, Math.round(roomRect.width * pixelRatio)),
      Math.max(1, Math.round(roomRect.height * pixelRatio)), false);
    canvas.style.left = `${roomRect.left - frameRect.left}px`;
    canvas.style.top = `${roomRect.top - frameRect.top}px`;
    canvas.style.width = `${roomRect.width}px`;
    canvas.style.height = `${roomRect.height}px`;

    // The larger canvas extends beyond the photo on narrow screens while
    // preserving the approved camera projection at every existing pixel.
    const xScale = frameRect.width / roomRect.width;
    const yScale = frameRect.height / roomRect.height;
    const xShift = 2 * (frameRect.left - roomRect.left) / roomRect.width + xScale - 1;
    const yShift = 1 - yScale - 2 * (frameRect.top - roomRect.top) / roomRect.height;
    frameToViewport.set(xScale, 0, 0, xShift, 0, yScale, 0, yShift, 0, 0, 1, 0, 0, 0, 0, 1);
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
    const priorFolderProgress = folderProgress;
    advanceFolder(now);
    const folderChanged = priorFolderProgress !== folderProgress;

    const frameRect = frame.getBoundingClientRect();
    const roomRect = room.getBoundingClientRect();
    const resized = needsResize;
    if (resized) resize(frameRect, roomRect);
    const atStart = currentView === defaultView;
    const hasFocus = !atStart || Boolean(cameraTarget);
    if (hasFocus !== focusedView) {
      focusedView = hasFocus;
      archive.toggleAttribute('data-reading-session', hasFocus);
      introOverride = null;
      updateIntro();
    }
    if (!atStart && (cameraChanged || resized)) {
      projection.render(model.camera, frameRect.width, frameRect.height);
    }
    projection.show(!atStart);
    projection.setOpen(openDrawer ? activeDrawer.id : null);
    if (openDrawer) {
      if (folderChanged || (resized && folderProgress > 0)) {
        activeDrawer.presentFolder(folderProgress, model.camera, frameRect, roomRect);
      }
      // Thin paper receives the cabinet shadow without casting into its shadow map.
      renderer.shadowMap.needsUpdate ||= shadowsChanged;
      renderCamera.copy(model.camera);
      renderCamera.projectionMatrix.premultiply(frameToViewport);
      renderCamera.projectionMatrixInverse.copy(renderCamera.projectionMatrix).invert();
      renderer.render(model.scene, renderCamera);
    }
    canvas.classList.toggle('visible', openDrawer);
    for (const drawer of drawers) placeButton(drawer.button, drawer.project(), frameRect, roomRect);
    const resetLabel = folderProgress > 0 ? '서류철 닫기' : '처음 시점';
    if (reset.textContent !== resetLabel) reset.textContent = resetLabel;
    reset.disabled = atHome();
    updateReadingControls();

    if (cameraTransition || transition || folderMotion ||
      (folderChanged && folderProgress === 0 && activeDrawer !== requestedDrawer)) schedule();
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

  function advanceFolder(now) {
    const to = Number(activeDrawer !== null && activeDrawer === requestedDrawer &&
      activeDrawer.amount === 1 && cameraTransition === null);
    if (folderMotion?.to !== to) {
      if (folderProgress === to || reduceMotion.matches) {
        folderProgress = to;
        folderMotion = null;
      } else {
        folderMotion = { from: folderProgress, to, now };
      }
    }
    if (!folderMotion) return;
    const distance = Math.abs(folderMotion.from - to);
    const t = Math.min(1, (now - folderMotion.now) / (folderDuration * distance));
    folderProgress = t === 1 ? to : mix(folderMotion.from, to, t);
    if (t === 1) folderMotion = null;
  }

  function advanceDrawer(now) {
    // The drawer stays open until the very last frame of reinsertion.
    if (folderProgress > 0) return false;
    let shadowsChanged = false;
    function place(drawer, amount) {
      drawer.amount = amount;
      if (drawer.renderedAmount === amount) return;
      drawer.place(amount);
      drawer.renderedAmount = amount;
      shadowsChanged = true;
      const expanded = amount > 0;
      drawer.button.setAttribute('aria-expanded', String(expanded));
      drawer.button.setAttribute('aria-label', `${drawer.id}번 서랍 ${drawerLabels[drawer.id].text} ${expanded ? '닫기' : '열기'}`);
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
    if (imageViewer.open) return;
    requestedDrawer = drawer;
    portfolio.prepare(drawer);
    room.classList.remove('portfolio-image-target');
    if (!drawer) focusReadingPosition = false;
    readingStart.disabled = !atHome();
    readingNav.hidden = true;
    schedule();
  }

  function atHome() {
    return currentView === defaultView && !cameraTransition && !activeDrawer && !requestedDrawer;
  }

  function isReading() {
    return activeDrawer !== null && activeDrawer === requestedDrawer && folderProgress === 1 &&
      !cameraTransition && !transition && !folderMotion;
  }

  function updateReadingControls() {
    readingStart.disabled = !atHome();
    readingNav.hidden = !isReading();
    if (readingNav.hidden) return;

    const index = drawers.indexOf(activeDrawer);
    const number = String(index + 1).padStart(2, '0');
    const total = String(drawers.length).padStart(2, '0');
    const text = `${number} / ${total} · ${drawerLabels[activeDrawer.id].text}`;
    if (readingPosition.textContent !== text) readingPosition.textContent = text;
    readingPrevious.disabled = index === 0;
    readingNext.setAttribute('aria-label', index === drawers.length - 1 ? '처음 화면으로 돌아가기' : '다음 기록');
    if (focusReadingPosition) {
      focusReadingPosition = false;
      readingPosition.focus({ preventScroll: true });
    }
  }

  function readDrawer(drawer, moveFocus = false) {
    if (!drawer || halted || imageViewer.open || (!atHome() && !isReading())) return false;
    if (focusedView && drawer !== activeDrawer && introOverride !== null) {
      introOverride = null;
      updateIntro();
    }
    focusReadingPosition = moveFocus;
    select(requestedDrawer === drawer ? null : drawer);
    return true;
  }

  function turnRecord(direction) {
    if (!isReading() || imageViewer.open) return;
    const index = drawers.indexOf(activeDrawer) + direction;
    if (index === drawers.length) {
      sceneOnlyPreference = false;
      select(null);
    } else {
      readDrawer(drawers[index], true);
    }
  }

  for (const drawer of drawers) {
    drawer.button.setAttribute('aria-label', `${drawer.id}번 서랍 ${drawerLabels[drawer.id].text} 열기`);
    drawer.button.addEventListener('click', () => readDrawer(drawer));
  }

  readingStart.addEventListener('click', () => {
    if (!atHome() || !readDrawer(drawers[0], true) || reduceMotion.matches) return;
    // Keep the introduction visible just long enough for its exit fade.
    intro.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], 250);
  });
  readingPrevious.addEventListener('click', () => turnRecord(-1));
  readingNext.addEventListener('click', () => turnRecord(1));

  function pointedImage(event) {
    if (!halted && !imageViewer.open && isReading()) {
      return portfolio.imageAt(activeDrawer, renderCamera, canvas.getBoundingClientRect(), event.clientX, event.clientY);
    }
    return null;
  }

  room.addEventListener('pointermove', event => room.classList.toggle('portfolio-image-target', Boolean(pointedImage(event))));
  room.addEventListener('pointerleave', () => room.classList.remove('portfolio-image-target'));
  room.addEventListener('click', event => {
    const figure = event.detail > 0 && pointedImage(event);
    if (!figure) return;
    event.preventDefault();
    event.stopPropagation();
    largeImage.src = figure.src;
    largeImage.alt = figure.caption;
    imageCaption.textContent = figure.caption;
    imageViewer.showModal();
  }, { capture: true });
  imageViewer.addEventListener('click', event => {
    if (event.target === imageViewer) imageViewer.close();
  });

  window.addEventListener('keydown', event => {
    if (halted || imageViewer.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      select(null);
    } else if (isReading() && !event.shiftKey && !event.repeat &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      turnRecord(event.key === 'ArrowLeft' ? -1 : 1);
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
    for (const drawer of drawers) drawer.button.hidden = true;
    reset.disabled = true;
    readingStart.disabled = true;
    readingNav.hidden = true;
    reset.textContent = '처음 시점';
    status.textContent = '3D 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
  });

  const resizeObserver = new ResizeObserver(() => {
    needsResize = true;
    schedule();
  });
  resizeObserver.observe(frame);
  resizeObserver.observe(room);
  status.textContent = '';
  schedule();
}

start().catch(error => {
  console.error(error);
  status.textContent = '기록실 탐색을 불러오지 못했습니다. WebGL을 지원하는 브라우저에서 다시 열어 주세요.';
});
