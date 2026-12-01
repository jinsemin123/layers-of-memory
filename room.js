import * as THREE from './vendor/three.module.min.js';
import { aperture, createDrawerScene, crop, photo } from './drawer-scene.js';

const photograph = document.querySelector('#archive-image');
const canvas = document.querySelector('#drawer-motion');
const drawer = document.querySelector('#drawer');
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

function setBounds(element, bounds) {
  element.style.left = `${bounds.x / photo.width * 100}%`;
  element.style.top = `${bounds.y / photo.height * 100}%`;
  element.style.width = `${bounds.width / photo.width * 100}%`;
  element.style.height = `${bounds.height / photo.height * 100}%`;
}

async function start() {
  await photograph.decode();
  setBounds(canvas, crop);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(crop.width, crop.height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const model = createDrawerScene();
  let progress = 0;
  let target = 0;
  let animation = 0;

  function render(value) {
    progress = value;
    if (value === 0) {
      canvas.style.opacity = '0';
      setBounds(drawer, aperture);
      return;
    }
    model.place(value);
    renderer.render(model.scene, model.camera);
    // A brief handoff at the first few millimeters keeps the closed photo exact.
    canvas.style.opacity = String(Math.min(value / .021, 1));
    setBounds(drawer, model.frontBounds());
  }

  function move(open) {
    const destination = Number(open);
    if (destination === target) return;
    target = destination;
    drawer.setAttribute('aria-expanded', String(open));
    drawer.setAttribute('aria-label', open ? '10번 서랍 닫기' : '10번 서랍 열기');
    reset.disabled = !open;
    cancelAnimationFrame(animation);
    const startPosition = progress;
    const distance = Math.abs(destination - startPosition);
    if (reduceMotion.matches || distance === 0) {
      render(destination);
      return;
    }
    const startTime = performance.now();
    const duration = 1000 * distance;
    function tick(now) {
      const fraction = Math.min((now - startTime) / duration, 1);
      const easing = fraction * fraction * (3 - 2 * fraction);
      render(THREE.MathUtils.lerp(startPosition, destination, easing));
      if (fraction < 1) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }

  render(0);
  // Compile ahead of the first pull so materials do not stall the animation.
  renderer.compile(model.scene, model.camera);
  drawer.addEventListener('click', () => move(!target));
  reset.addEventListener('click', () => {
    move(false);
    drawer.focus({ preventScroll: true });
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && target) move(false);
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(animation);
    target = 0;
    render(0);
    drawer.disabled = reset.disabled = true;
    drawer.setAttribute('aria-expanded', 'false');
    drawer.setAttribute('aria-label', '10번 서랍 열기');
    status.textContent = '3D 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
  });
  drawer.disabled = false;
  status.textContent = '';
}

start().catch(error => {
  console.error(error);
  status.textContent = '3D 서랍을 불러오지 못했습니다. WebGL을 지원하는 브라우저에서 다시 열어 주세요.';
});
