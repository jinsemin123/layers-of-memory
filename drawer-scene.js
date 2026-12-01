import * as THREE from './vendor/three.module.min.js';

export const photo = { width: 1672, height: 941 };
export const crop = { x: 828, y: 339, width: 292, height: 301 };
export const aperture = { x: 851, y: 364, width: 188, height: 127 };

// The image is a design render without camera metadata. Use a local off-axis
// projection: the drawer opening matches the photographed rectangle at z = 0.
const opticalCenter = new THREE.Vector2(836, 160);
const focalLength = 1380;
const cabinetDistance = 3.22;
const unitsPerPixel = cabinetDistance / focalLength;
const drawerWidth = aperture.width * unitsPerPixel;
const drawerHeight = aperture.height * unitsPerPixel;
const trayDepth = .59;
const travel = .50;

function onCabinet(x, y) {
  return new THREE.Vector3(
    (x - opticalCenter.x) * unitsPerPixel,
    (opticalCenter.y - y) * unitsPerPixel,
    0
  );
}

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surfaceMap(base, paper = false) {
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  const random = randomGenerator(paper ? 702 : 17);
  const baseColor = new THREE.Color(base);
  const rgb = baseColor.clone().convertLinearToSRGB().toArray().map(value => value * 255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = (random() - .5) * (paper ? 13 : 6);
      const weave = paper ? Math.sin(x * 1.41 + y * .013) * 2 : 0;
      const mottling = 1.6 * Math.sin(x * .063 + y * .096) * Math.sin(y * .17 - x * .011);
      const pit = random() < .004 ? -9 : 0;
      for (let channel = 0; channel < 3; channel++) {
        bytes[i + channel] = Math.round(rgb[channel] + grain + weave + mottling + pit);
      }
      bytes[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(bytes, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function roomReflections() {
  const width = 128;
  const height = 64;
  const pixels = new Uint16Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const latitude = (y / height - .5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const longitude = (x / width - .5) * 2 * Math.PI;
      const dx = Math.cos(latitude) * Math.cos(longitude);
      const dy = Math.sin(latitude);
      const dz = Math.cos(latitude) * Math.sin(longitude);
      const ceiling = Math.exp(-Math.pow((dy - .81) / .23, 2));
      const bounce = Math.max(0, -.28 * dx + .36 * dy + .88 * dz) ** 14;
      const level = .027 + .26 * ceiling + .43 * bounce;
      const i = (y * width + x) * 4;
      pixels[i] = THREE.DataUtils.toHalfFloat(level);
      pixels[i + 1] = THREE.DataUtils.toHalfFloat(level * .82);
      pixels[i + 2] = THREE.DataUtils.toHalfFloat(level * .59);
      pixels[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function box(parent, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function roundedOutline(w, h, r) {
  const shape = new THREE.Shape();
  const x = w / 2;
  const y = h / 2;
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

function plate(parent, material, w, h, d, bevel, x, y, z) {
  const outline = roundedOutline(w - 2 * bevel, h - 2 * bevel, bevel * 1.1);
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3, curveSegments: 4, steps: 1
  });
  // ExtrudeGeometry emits world-unit UVs. Normalize them for the material maps.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + .5, uv.getY(i) / h + .5);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function drawerNumber(group) {
  const one = new THREE.Shape();
  one.moveTo(-.008, .004);
  one.lineTo(-.003, .009);
  one.lineTo(-.001, .009);
  one.lineTo(-.001, -.007);
  one.lineTo(.002, -.007);
  one.lineTo(.002, -.009);
  one.lineTo(-.007, -.009);
  one.lineTo(-.007, -.007);
  one.lineTo(-.004, -.007);
  one.lineTo(-.004, .005);
  one.lineTo(-.008, .003);
  const zero = new THREE.Shape();
  zero.absellipse(.010, 0, .0054, .009, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absellipse(.010, 0, .0031, .0071, 0, Math.PI * 2, true);
  zero.holes.push(hole);
  const paint = new THREE.MeshBasicMaterial({ color: '#d9c99d' });
  const number = new THREE.Mesh(new THREE.ShapeGeometry([one, zero], 12), paint);
  number.position.set(-.170, .110, .0028);
  group.add(number);
}

function drawerHardware(group, metal, darkMetal, paper) {
  const handleY = -.054;
  for (const sign of [-1, 1]) {
    plate(group, darkMetal, .026, .027, .007, .003, sign * .063, handleY, .003);
    plate(group, metal, .018, .017, .010, .003, sign * .061, handleY, .007);
  }
  const handle = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.061, handleY, .014),
    new THREE.Vector3(-.057, handleY, .026),
    new THREE.Vector3(-.043, handleY + .001, .031),
    new THREE.Vector3(.043, handleY + .001, .031),
    new THREE.Vector3(.057, handleY, .026),
    new THREE.Vector3(.061, handleY, .014)
  ]);
  const grip = new THREE.Mesh(new THREE.TubeGeometry(handle, 36, .0075, 12, false), metal);
  grip.scale.y = .78;
  grip.position.y = handleY * (1 - grip.scale.y);
  group.add(grip);

  plate(group, darkMetal, .108, .054, .004, .002, .004, .044, .002);
  plate(group, metal, .101, .048, .003, .0015, .004, .045, .005);
  plate(group, paper, .087, .036, .001, .0008, .004, .045, .0085);
  for (const sign of [-1, 1]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(.0025, 10, 6), metal);
    rivet.position.set(.004 + sign * .048, .043, .010);
    group.add(rivet);
  }
  drawerNumber(group);
}

function folders(group) {
  const random = randomGenerator(932);
  const stocks = ['#a87a45', '#ab7843', '#bd8d53', '#997344', '#c39961', '#b4834e'];
  const cover = stocks.map(tone => new THREE.MeshStandardMaterial({ map: surfaceMap(tone, true), roughness: .94 }));
  const pages = new THREE.MeshStandardMaterial({ map: surfaceMap('#c8ae7b', true), roughness: 1 });

  let z = -.057;
  for (let i = 0; i < 16; i++) {
    const height = .207 + random() * .056;
    const width = .335 + random() * .048;
    const thickness = .010 + random() * .013;
    const paperFolder = new THREE.Group();
    paperFolder.position.set((random() - .5) * .013, -drawerHeight / 2 + .017, z);
    paperFolder.rotation.x = -.018 - random() * .065;
    group.add(paperFolder);
    const stock = cover[i % cover.length];
    plate(paperFolder, pages, width - .009, height - .011, thickness - .003, .001, 0, height / 2, -thickness / 2);
    plate(paperFolder, stock, width, height, .0012, .0012, 0, height / 2, thickness / 2);
    plate(paperFolder, stock, width, height + .003, .0012, .0012, 0, height / 2, -thickness / 2);
    const tabX = ((i % 3) - 1) * .104;
    plate(paperFolder, stock, .088 + random() * .017, .021, .001, .002, tabX, height + .007, -thickness / 2);
    z -= .028 + random() * .004;
  }
}

function stationaryPocket(scene, center) {
  const pocket = new THREE.Group();
  pocket.position.copy(center);
  scene.add(pocket);
  const dark = new THREE.MeshStandardMaterial({ color: '#252113', roughness: .93 });
  const back = new THREE.MeshBasicMaterial({ color: '#19160e' });
  box(pocket, back, drawerWidth, drawerHeight, .006, 0, 0, -trayDepth - .036);
  box(pocket, dark, drawerWidth, .011, trayDepth + .037, 0, drawerHeight / 2, -trayDepth / 2);
  box(pocket, dark, drawerWidth, .011, trayDepth + .037, 0, -drawerHeight / 2, -trayDepth / 2);
  for (const sign of [-1, 1]) {
    box(pocket, dark, .009, drawerHeight, trayDepth + .036, sign * drawerWidth / 2, 0, -trayDepth / 2);
  }

  // Depth-only cabinet front. Geometry still inside the cabinet can be seen
  // through the drawer opening, while the original photograph stays visible.
  const mask = new THREE.MeshBasicMaterial({ colorWrite: false });
  const w = drawerWidth;
  const h = drawerHeight;
  const depthMask = [
    [2, 4, -w / 2 - 1, 0], [2, 4, w / 2 + 1, 0],
    [w, 2, 0, h / 2 + 1], [w, 2, 0, -h / 2 - 1]
  ];
  for (const [width, height, x, y] of depthMask) {
    const occluder = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mask);
    occluder.position.set(x, y, .0001);
    occluder.renderOrder = -2;
    pocket.add(occluder);
  }
}

function contactShadow(scene, center) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { strength: { value: 0 } },
    vertexShader: `varying vec2 texel; void main() {
      texel = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `varying vec2 texel; uniform float strength; void main() {
      vec2 p = (texel - vec2(.5, .66)) * vec2(2.0, 2.5);
      float opacity = (1.0 - smoothstep(.05, 1.0, length(p))) * strength;
      opacity *= smoothstep(0.0, .10, texel.y) * (1.0 - smoothstep(.89, 1.0, texel.y));
      gl_FragColor = vec4(.047, .032, .014, opacity);
    }`
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.63, .28), material);
  shadow.position.set(center.x + .023, center.y - drawerHeight / 2 - .077, .001);
  scene.add(shadow);
  return shadow;
}

export function createDrawerScene() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(photo.height / (2 * focalLength))), photo.width / photo.height, .05, 15);
  camera.position.z = cabinetDistance;
  camera.setViewOffset(photo.width, photo.height, crop.x + photo.width / 2 - opticalCenter.x, crop.y + photo.height / 2 - opticalCenter.y, crop.width, crop.height);
  camera.updateMatrixWorld();

  const center = onCabinet(aperture.x + aperture.width / 2, aperture.y + aperture.height / 2);
  stationaryPocket(scene, center);
  const shadow = contactShadow(scene, center);
  const group = new THREE.Group();
  group.position.copy(center);
  scene.add(group);
  const enamel = new THREE.MeshStandardMaterial({ map: surfaceMap('#665d36'), metalness: .10, roughness: .76 });
  const foldedSteel = new THREE.MeshStandardMaterial({ map: surfaceMap('#68603e'), metalness: .28, roughness: .52 });
  const edge = new THREE.MeshStandardMaterial({ color: '#8b7f55', metalness: .28, roughness: .47 });
  const nickel = new THREE.MeshStandardMaterial({ color: '#afa286', metalness: .67, roughness: .29 });
  const agedMount = new THREE.MeshStandardMaterial({ color: '#665a41', metalness: .46, roughness: .49 });
  const agedPaper = new THREE.MeshStandardMaterial({ map: surfaceMap('#c6ab77', true), roughness: .93 });
  plate(group, enamel, drawerWidth, drawerHeight, .010, .0024, 0, 0, -.013);
  box(group, foldedSteel, drawerWidth - .020, .008, trayDepth, 0, -drawerHeight / 2 + .015, -trayDepth / 2);
  box(group, foldedSteel, drawerWidth - .023, .181, .006, 0, -.032, -trayDepth + .005);
  for (const sign of [-1, 1]) {
    const x = sign * (drawerWidth / 2 - .014);
    box(group, foldedSteel, .005, .222, trayDepth, x, -.020, -trayDepth / 2);
    box(group, edge, .007, .005, trayDepth, x, .092, -trayDepth / 2);
    box(group, nickel, .008, .018, trayDepth - .02, x + sign * .005, -.090, -trayDepth / 2);
    box(group, agedMount, .004, .006, trayDepth - .028, x + sign * .009, -.083, -trayDepth / 2);
  }
  folders(group);
  drawerHardware(group, nickel, agedMount, agedPaper);

  group.traverse(object => {
    if (object.isMesh && object.material.isMeshStandardMaterial) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.environment = roomReflections();
  scene.environmentIntensity = .65;
  scene.add(new THREE.HemisphereLight('#f9eacd', '#5b4e33', 1.52));
  const key = new THREE.DirectionalLight('#ffdeb0', 1.77);
  key.position.set(-.16, 1.8, .9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -1;
  key.shadow.camera.right = 1;
  key.shadow.camera.top = 1;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = .1;
  key.shadow.camera.far = 5;
  key.shadow.normalBias = .0025;
  key.shadow.bias = -.0003;
  key.shadow.radius = 2;
  key.target.position.copy(center);
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#fff0dc', .51);
  fill.position.set(1, .25, 2);
  scene.add(fill);

  const corner = new THREE.Vector3();
  const origin = group.position.z;
  function place(amount) {
    // The group rides straight along the rails at constant height and rotation.
    group.position.z = origin + amount * travel;
    shadow.material.uniforms.strength.value = .52 * amount;
  }

  function frontBounds() {
    corner.set(center.x - drawerWidth / 2, center.y + drawerHeight / 2, group.position.z).project(camera);
    const x = crop.x + (corner.x + 1) * crop.width / 2;
    const y = crop.y + (1 - corner.y) * crop.height / 2;
    corner.set(center.x + drawerWidth / 2, center.y - drawerHeight / 2, group.position.z).project(camera);
    return {
      x, y,
      width: crop.x + (corner.x + 1) * crop.width / 2 - x,
      height: crop.y + (1 - corner.y) * crop.height / 2 - y
    };
  }

  return { scene, camera, place, frontBounds };
}
