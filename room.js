const photograph = document.querySelector('#archive-image');
const canvas = document.querySelector('#drawer-motion');
const drawer = document.querySelector('#drawer');
const reset = document.querySelector('#reset');
const full = document.querySelector('#full');
const archive = document.querySelector('.archive');
const status = document.querySelector('#status');

// Coordinates match the approved 1672 × 941 photograph. The moving front is
// sampled from that photograph, preserving the original handle, label and light.
const frame = { x: 830, y: 340, width: 280, height: 320 };
const closed = { x: 851, y: 364, width: 188, height: 127 };
const opened = { x: 854, y: 413, width: 221, height: 127 };
const interiorOrigin = { x: 840, y: 355 };
const interior = new Image();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const ctx = canvas.getContext('2d');
let progress = 0;
let animation = 0;
let isOpen = false;

function setButtonBounds({ x, y, width, height }) {
  drawer.style.left = `${x / 1672 * 100}%`;
  drawer.style.top = `${y / 941 * 100}%`;
  drawer.style.width = `${width / 1672 * 100}%`;
  drawer.style.height = `${height / 941 * 100}%`;
}

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

function polygon(vertices) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function drawContents(front, amount) {
  // Compress the photographed tray toward the cabinet slot as it closes.
  // The back edge stays fixed while the near edge follows the drawer front.
  const backY = 362;
  const depth = (front.y - backY) / (opened.y - backY);
  ctx.save();
  polygon([
    [850, backY], [1039, backY], [front.x + front.width, front.y + 1],
    [front.x, front.y + 1]
  ]);
  ctx.clip();
  ctx.translate(850, backY);
  ctx.transform(1, 0, -.12 * (1 - amount), depth, 0, 0);
  ctx.drawImage(interior, interiorOrigin.x - 850, interiorOrigin.y - backY);
  ctx.restore();

  // The near left rim projects past the cabinet as the tray extends.
  ctx.save();
  polygon([
    [850, backY], [front.x + 1, front.y], [front.x + 1, front.y + front.height],
    [850, closed.y + closed.height]
  ]);
  ctx.clip();
  const metal = ctx.createLinearGradient(849, 0, 856, 0);
  metal.addColorStop(0, '#322d1c');
  metal.addColorStop(.72, '#80734d');
  metal.addColorStop(1, '#9b8e60');
  ctx.fillStyle = metal;
  ctx.fillRect(849, backY, 9, 181);
  ctx.restore();
}

function render(amount) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, frame.width, frame.height);
  if (amount === 0) {
    setButtonBounds(closed);
    return;
  }
  const front = {
    x: mix(closed.x, opened.x, amount),
    y: mix(closed.y, opened.y, amount),
    width: mix(closed.width, opened.width, amount),
    height: closed.height
  };
  setButtonBounds(front);
  ctx.translate(-frame.x, -frame.y);

  // Hide the original front with a recessed cavity and add the moving contact shadow.
  const shadow = ctx.createRadialGradient(952, front.y + 122, 15, 952, front.y + 122, 108);
  shadow.addColorStop(0, `rgba(18, 13, 5, ${.78 * amount})`);
  shadow.addColorStop(1, 'rgba(18, 13, 5, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(830, 485, 280, 170);
  const slot = ctx.createLinearGradient(0, 363, 0, 494);
  slot.addColorStop(0, '#18150d');
  slot.addColorStop(1, '#423820');
  ctx.fillStyle = slot;
  ctx.fillRect(851, 364, 188, 127);

  drawContents(front, amount);
  ctx.drawImage(
    photograph,
    closed.x, closed.y, closed.width, closed.height,
    front.x, front.y, front.width, front.height
  );
}

function moveDrawer(open) {
  isOpen = open;
  const destination = Number(open);
  drawer.setAttribute('aria-expanded', String(open));
  drawer.setAttribute('aria-label', open ? '10번 서랍 닫기' : '10번 서랍 열기');
  reset.disabled = !open;
  cancelAnimationFrame(animation);
  if (reduceMotion.matches) {
    progress = destination;
    render(progress);
    return;
  }

  const start = progress;
  const duration = 540 * Math.abs(destination - start);
  if (duration === 0) return;
  const started = performance.now();
  function tick(now) {
    const time = Math.min((now - started) / duration, 1);
    const ease = time * time * (3 - 2 * time);
    progress = mix(start, destination, ease);
    render(progress);
    if (time < 1) animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}

drawer.addEventListener('click', () => moveDrawer(!isOpen));
reset.addEventListener('click', () => moveDrawer(false));
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && isOpen) moveDrawer(false);
});
full.addEventListener('click', () => {
  const sceneOnly = archive.classList.toggle('scene-only');
  full.setAttribute('aria-pressed', String(sceneOnly));
  full.textContent = sceneOnly ? '소개 함께 보기' : '공간만 보기';
});

interior.src = './assets/drawer-interior.png';
Promise.all([photograph.decode(), interior.decode()]).then(() => {
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  render(0);
  drawer.disabled = false;
  status.textContent = '';
}).catch(error => {
  console.error(error);
  status.textContent = '보관실 이미지를 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
});
