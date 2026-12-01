import * as THREE from './vendor/three.module.min.js';

const room = document.querySelector('#room');
const status = document.querySelector('#status');
const reset = document.querySelector('#reset');
const full = document.querySelector('#full');

try {
  createArchive();
} catch (error) {
  console.error(error);
  status.textContent = '3D 공간을 표시할 수 없습니다. 최신 Chrome 또는 Edge에서 그래픽 가속을 켜고 다시 열어 주세요.';
}

function createArchive() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  room.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#171913');
  scene.fog = new THREE.FogExp2('#171913', 0.038);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 45);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  let seed = 47373;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function texture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'), width, height);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  function wornSurface(base, dark, light, scratches = false) {
    return texture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 170; i++) {
        const x = random() * w;
        const y = random() * h;
        const radius = 8 + random() * 75;
        const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
        haze.addColorStop(0, i % 2 === 0 ? dark + '26' : light + '28');
        haze.addColorStop(1, light + '00');
        ctx.fillStyle = haze;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      for (let i = 0; i < 24000; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#07080034' : '#e6d6a726';
        ctx.fillRect(random() * w, random() * h, 0.6 + random() * 2, 0.7);
      }
      if (scratches) {
        for (let i = 0; i < 235; i++) {
          const x = random() * w;
          const y = random() * h;
          ctx.strokeStyle = i % 3 === 0 ? '#a38a5a70' : '#161b1490';
          ctx.lineWidth = 0.3 + random() * 1.1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + random() * 28, y + random() * 5 - 2.5);
          ctx.stroke();
        }
        ctx.strokeStyle = '#c3aa7270';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 3, w - 4, h - 6);
      }
    });
  }

  const material = (color, roughness = 0.8, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const steel = ['#66694c', '#555c46', '#62664a', '#777356'].map(base => {
    const map = wornSurface(base, '#211d15', '#a7986e', true);
    return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.022, roughness: 0.64, metalness: 0.38 });
  });
  const gap = material('#202319');
  const lip = material('#555741', 0.67, 0.34);
  const hardware = material('#aaa082', 0.43, 0.49);
  const rim = material('#77705a', 0.56, 0.39);
  const wood = material('#594332');
  const paper = ['#9f713e', '#b3844d', '#84603a', '#bc955f', '#71563a', '#d0ab76'].map(color => material(color));
  const plasterMap = wornSurface('#393a2d', '#151810', '#79715d');
  const plaster = new THREE.MeshStandardMaterial({ map: plasterMap, bumpMap: plasterMap, bumpScale: 0.065, roughness: 1 });
  const concreteMap = wornSurface('#4b493a', '#171811', '#a29271');
  concreteMap.wrapS = concreteMap.wrapT = THREE.RepeatWrapping;
  concreteMap.repeat.set(2, 3);
  const concrete = new THREE.MeshStandardMaterial({ map: concreteMap, roughness: 0.95 });

  function box(parent, w, h, d, x, y, z, mat, shadow = true) {
    const mesh = new THREE.Mesh(cube, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  box(scene, 15, .18, 18, 0, -.09, -1.1, concrete, false);
  box(scene, 15, 5.6, .25, 0, 2.8, -7.15, plaster, false);
  box(scene, .24, 5.6, 18, 6.45, 2.8, -1.1, plaster, false);
  box(scene, .24, 5.6, 18, -6.45, 2.8, -1.1, plaster, false);
  box(scene, 15, .2, 18, 0, 5.3, -1.1, plaster, false);
  box(scene, 13, .24, .18, 0, .12, -6.99, gap);
  for (let x = -6; x <= 6; x += 3) {
    box(scene, .015, .004, 16, x, .004, -1, gap, false);
  }
  for (let z = -6; z < 9; z += 3) {
    box(scene, 13, .004, .014, 0, .005, z, gap, false);
    box(scene, 13, .22, .25, 0, 4.99, z, gap);
  }

  const eras = ['거리의 풍경', '일상의 기록', '사진과 편지', '우리의 장소', '이웃의 기억', '우체국의 하루', '골목의 시간'];
  function drawerLabel(year, index, era) {
    return new THREE.MeshStandardMaterial({
      map: texture(384, 144, (ctx, w, h) => {
        ctx.fillStyle = '#bfa980';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 1400; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#51412637' : '#f1dfb948';
          ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1);
        }
        ctx.fillStyle = '#3a3121';
        ctx.font = '21px monospace';
        ctx.fillText(String(index).padStart(2, '0'), 299, 44);
        ctx.font = 'bold 59px Georgia';
        ctx.fillText(year, 18, 73);
        ctx.strokeStyle = '#776649';
        ctx.beginPath();
        ctx.moveTo(18, 84);
        ctx.lineTo(366, 84);
        ctx.stroke();
        ctx.font = '29px sans-serif';
        ctx.fillText(era, 18, 120);
      }),
      roughness: 0.94
    });
  }

  let drawerIndex = 0;
  function cabinet(x, z, rotation, style, firstYear) {
    const cabinetGroup = new THREE.Group();
    cabinetGroup.position.set(x, 0, z);
    cabinetGroup.rotation.y = rotation;
    scene.add(cabinetGroup);
    box(cabinetGroup, 1.22, 3.56, .93, 0, 1.97, 0, steel[style]);
    box(cabinetGroup, 1.17, .19, .83, 0, .105, 0, gap);
    box(cabinetGroup, 1.25, .055, .96, 0, 3.75, 0, lip);
    box(cabinetGroup, 1.10, 3.42, .025, 0, 1.97, .468, gap);
    for (let row = 0; row < 4; row++) {
      const y = 3.24 - row * .845;
      drawerIndex++;
      box(cabinetGroup, 1.07, .804, .067, 0, y, .495, steel[(style + row % 2) % steel.length]);
      box(cabinetGroup, 1.04, .013, .013, 0, y + .388, .536, lip);
      box(cabinetGroup, .52, .198, .022, 0, y + .145, .541, rim);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(.472, .171), drawerLabel(firstYear + row, drawerIndex, eras[(drawerIndex - 1) % eras.length]));
      label.position.set(0, y + .145, .554);
      label.receiveShadow = true;
      cabinetGroup.add(label);
      for (const side of [-1, 1]) {
        box(cabinetGroup, .057, .106, .055, side * .17, y - .16, .548, rim);
        box(cabinetGroup, .042, .038, .076, side * .15, y - .15, .579, hardware);
      }
      box(cabinetGroup, .32, .046, .034, 0, y - .15, .622, hardware);
    }
    return cabinetGroup;
  }

  function shelves(x, z, rotation = 0) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    scene.add(group);
    box(group, 1.69, 3.67, .07, 0, 1.91, -.33, gap);
    for (const side of [-1, 1]) {
      box(group, .074, 3.78, .72, side * .81, 1.89, 0, lip);
    }
    for (let row = 0; row <= 5; row++) {
      const base = .18 + row * .705;
      box(group, 1.66, .064, .74, 0, base, 0, wood);
      box(group, 1.69, .076, .032, 0, base, .377, lip);
      if (row === 5) break;
      for (let file = 0; file < 23; file++) {
        const h = .38 + random() * .19;
        const zOffset = random() * .15;
        const folder = box(group, .045, h, .56, -.735 + file * .066, base + .046 + h / 2, zOffset - .014, paper[Math.floor(random() * paper.length)]);
        folder.rotation.z = (random() - .5) * .06;
        box(group, .033, .067, .012, folder.position.x, base + h - .075, zOffset + .269, paper[5], false);
      }
    }
  }

  shelves(-4.75, -6.29);
  for (let i = 0; i < 6; i++) {
    cabinet(-3.18 + i * 1.39, -6.23 + (i % 3) * .025, 0, i % steel.length, 1930 + i * 10);
  }
  shelves(5.19, -6.28);
  for (let i = 0; i < 3; i++) {
    cabinet(5.85, -4.28 + i * 1.42, -Math.PI / 2, (i + 1) % steel.length, 1990 + i * 10);
  }
  shelves(5.86, .24, -Math.PI / 2);
  shelves(-5.83, -3.7, Math.PI / 2);

  const sign = texture(900, 144, (ctx, w, h) => {
    ctx.fillStyle = '#292920';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#aa9467';
    ctx.lineWidth = 3;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = '#c5ae81';
    ctx.textAlign = 'center';
    ctx.font = '38px Georgia';
    ctx.fillText('JINHAE POST OFFICE', w / 2, 65);
    ctx.font = '22px sans-serif';
    ctx.fillText('진 해 우 체 국    기 록 보 관 실', w / 2, 108);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.75, .44), new THREE.MeshStandardMaterial({ map: sign, roughness: .84 }));
  plaque.position.set(1.43, 4.24, -7.005);
  scene.add(plaque);

  scene.add(new THREE.HemisphereLight('#b1b8a2', '#574631', 0.92));
  function pendant(x, z, aimX, aimZ, strength) {
    const darkMetal = material('#36372b', .42, .62);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.13, .38, .23, 32, 1, true), darkMetal);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(x, 4.58, z);
    scene.add(shade);
    box(scene, .036, .52, .036, x, 4.94, z, darkMetal);
    const filament = new THREE.Mesh(new THREE.CircleGeometry(.27, 32), new THREE.MeshBasicMaterial({ color: '#ffe2a1' }));
    filament.rotation.x = Math.PI / 2;
    filament.position.set(x, 4.474, z);
    scene.add(filament);
    const light = new THREE.SpotLight('#ffce8c', strength, 14, Math.PI / 4.1, .66, 1.65);
    light.position.set(x, 4.42, z);
    light.target.position.set(aimX, 1.35, aimZ);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -.00025;
    light.shadow.normalBias = .018;
    scene.add(light, light.target);
  }
  pendant(.8, -4.05, 1.15, -6.4, 100);
  pendant(4.72, -2.9, 5.7, -3.3, 69);
  pendant(-3.77, -4.78, -3.64, -6.14, 41);

  const soft = new THREE.DirectionalLight('#d0bfa1', .54);
  soft.position.set(-2, 3, 6);
  scene.add(soft);

  // The view stays within the aisle. Dragging changes the gaze, not the cabinets.
  let yaw = 0;
  let pitch = 0;
  let pointer = null;
  let previousWidth = 0;
  let previousHeight = 0;
  function render() {
    const width = room.clientWidth;
    const height = room.clientHeight;
    if (!width || !height) return;
    const portrait = width < 631;
    camera.aspect = width / height;
    camera.fov = portrait ? 56 : 45;
    camera.position.set(portrait ? -1.15 : -2.7, 2.38, portrait ? 4.75 : 4.4);
    const baseYaw = portrait ? .25 : .175;
    camera.lookAt(
      camera.position.x + Math.sin(baseYaw + yaw) * 10,
      camera.position.y + (portrait ? -.07 : -.075) * 10 + pitch * 10,
      camera.position.z - Math.cos(baseYaw + yaw) * 10
    );
    camera.updateProjectionMatrix();
    if (width !== previousWidth || height !== previousHeight) {
      renderer.setSize(width, height, false);
      previousWidth = width;
      previousHeight = height;
    }
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = false;
  }
  function turn(dx, dy) {
    yaw = THREE.MathUtils.clamp(yaw + dx, -.45, .66);
    pitch = THREE.MathUtils.clamp(pitch + dy, -.22, .25);
    render();
  }
  room.tabIndex = 0;
  room.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    room.focus({ preventScroll: true });
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    room.setPointerCapture(event.pointerId);
  });
  room.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    turn((pointer.x - event.clientX) * .0028, (event.clientY - pointer.y) * .0028);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  room.addEventListener('lostpointercapture', () => { pointer = null; });
  window.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [-.055, 0], ArrowRight: [.055, 0], ArrowUp: [0, .055], ArrowDown: [0, -.055] };
    if (event.key in directions) {
      event.preventDefault();
      turn(...directions[event.key]);
    }
  });
  reset.addEventListener('click', () => {
    yaw = 0;
    pitch = 0;
    render();
  });
  full.addEventListener('click', () => {
    const sceneOnly = document.querySelector('.archive').classList.toggle('scene-only');
    full.setAttribute('aria-pressed', String(sceneOnly));
    full.textContent = sceneOnly ? '소개 함께 보기' : '공간만 보기';
  });
  renderer.domElement.addEventListener('webglcontextlost', () => {
    status.textContent = '그래픽 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
  });
  render();
  new ResizeObserver(render).observe(room);
  reset.disabled = full.disabled = false;
  status.textContent = '';
}
