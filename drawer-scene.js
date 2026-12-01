import * as THREE from './vendor/three.module.min.js';

// Model dimensions are the calibration of the original central 10 drawer.
const drawerWidth = 188 * 3.22 / 1380;
const drawerHeight = 127 * 3.22 / 1380;
const trayDepth = .59;
const travel = .50;

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const surfaceMaps = new Map();

function surfaceMap(base, paper = false) {
  const key = `${base}:${paper}`;
  if (surfaceMaps.has(key)) return surfaceMaps.get(key);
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
  surfaceMaps.set(key, texture);
  return texture;
}

export function roomReflections() {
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
      const lightStrip = Math.max(0, -.16 * dx + .57 * dy + .81 * dz) ** 31;
      const level = .027 + .26 * ceiling + .43 * bounce + 1.22 * lightStrip;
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

function drawerNumber(group, id) {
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
  zero.absellipse(0, 0, .0054, .009, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, .0031, .0071, 0, Math.PI * 2, true);
  zero.holes.push(hole);
  const seven = new THREE.Shape();
  seven.moveTo(-.005, .009);
  seven.lineTo(.005, .009);
  seven.lineTo(.005, .006);
  seven.lineTo(-.001, -.009);
  seven.lineTo(-.004, -.009);
  seven.lineTo(.002, .006);
  seven.lineTo(-.005, .006);
  const six = new THREE.Shape();
  six.moveTo(.004, .009);
  six.bezierCurveTo(-.009, .008, -.009, -.009, 0, -.009);
  six.bezierCurveTo(.009, -.009, .008, .004, -.002, .001);
  six.quadraticCurveTo(-.002, .005, .005, .007);
  const sixHole = new THREE.Path();
  sixHole.absellipse(.0002, -.004, .0026, .0033, 0, Math.PI * 2, true);
  six.holes.push(sixHole);
  const glyphs = { 0: zero, 1: one, 6: six, 7: seven };
  const paint = new THREE.MeshBasicMaterial({ color: '#d9c99d' });
  for (const [column, digit] of String(id).padStart(2, '0').split('').entries()) {
    const number = new THREE.Mesh(new THREE.ShapeGeometry(glyphs[digit], 12), paint);
    number.position.set(-.176 + column * .014, .110, .0028);
    group.add(number);
  }
}

function drawerHardware(group, metal, darkMetal, paper, id) {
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
  drawerNumber(group, id);
}

function folders(group) {
  const random = randomGenerator(932);
  const stocks = ['#a87a45', '#ab7843', '#bd8d53', '#997344', '#c39961', '#b4834e'];
  const cover = stocks.map(tone => new THREE.MeshStandardMaterial({ map: surfaceMap(tone, true), roughness: .94 }));
  const pages = new THREE.MeshStandardMaterial({ map: surfaceMap('#c8ae7b', true), roughness: 1 });

  const entries = [];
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
    entries.push({ mesh: paperFolder, restY: paperFolder.position.y, width, height, thickness, stock, tabX });
    z -= .028 + random() * .004;
  }
  return entries;
}

function stationaryPocket(parent) {
  const pocket = new THREE.Group();
  parent.add(pocket);
  const dark = new THREE.MeshStandardMaterial({ color: '#252113', roughness: .93 });
  const back = new THREE.MeshBasicMaterial({ color: '#19160e' });
  // A pocket slightly larger than the aperture keeps the cutout filled at oblique angles.
  box(pocket, back, drawerWidth + .018, drawerHeight + .018, .006, 0, 0, -trayDepth - .036);
  box(pocket, dark, drawerWidth + .018, .011, trayDepth + .038, 0, drawerHeight / 2 + .004, -trayDepth / 2 - .020);
  box(pocket, dark, drawerWidth + .018, .011, trayDepth + .038, 0, -drawerHeight / 2 - .004, -trayDepth / 2 - .020);
  for (const sign of [-1, 1]) {
    box(pocket, dark, .009, drawerHeight + .018, trayDepth + .038, sign * (drawerWidth / 2 + .004), 0, -trayDepth / 2 - .020);
  }
}

function contactShadow(parent) {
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
  shadow.position.set(.023, -drawerHeight / 2 - .077, .001);
  parent.add(shadow);
  return shadow;
}

function extractFolder(scene, entries, id) {
  const selected = entries[2];
  const { width, height, thickness, stock, tabX } = selected;
  const folder = new THREE.Group();
  const cover = new THREE.Group();
  folder.add(cover);
  scene.add(folder);

  const binding = new THREE.MeshStandardMaterial({ color: '#7f592e', roughness: .93 });
  const paper = new THREE.MeshStandardMaterial({ map: surfaceMap('#f1e7cf', true), roughness: .93 });
  const edges = new THREE.MeshStandardMaterial({ color: '#bca783', roughness: .96 });
  const fold = new THREE.MeshStandardMaterial({ color: '#a77b46', roughness: .94 });
  const rear = -thickness / 2;
  const front = thickness / 2;
  plate(folder, stock, width, height + .003, .0012, .0012, width / 2, 0, rear);
  plate(folder, stock, .095, .021, .001, .002, width / 2 + tabX, height / 2 + .007, rear);
  plate(folder, binding, .013, height - .002, thickness * .70, .0013, .001, 0, rear);
  plate(folder, fold, .009, height - .009, .001, .0007, .007, 0, rear + .002);
  plate(cover, stock, width, height, .0012, .0012, width / 2, 0, 0);

  // Paper is attached to each inside surface, with blank faces and visible edges.
  for (const [leaf, direction, z] of [[folder, 1, rear + .002], [cover, -1, -.004]]) {
    for (let sheet = 0; sheet < 3; sheet++) {
      plate(leaf, sheet === 2 ? paper : edges, width - .031 - sheet * .0014, height - .026,
        .00065, .001, width / 2 + .004 + sheet * .001, -.001 - sheet * .0012,
        z + sheet * .00115 * direction);
    }
  }
  folder.traverse(mesh => {
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  folder.visible = false;

  const origin = new THREE.Vector3();
  const originRotation = new THREE.Quaternion();
  const restScale = new THREE.Vector3();
  const destination = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const presentationScale = new THREE.Vector3();
  const viewportSide = id < 10 ? .726 : .274;
  const phase = (value, start, end) => {
    const t = THREE.MathUtils.clamp((value - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };

  return function present(progress, camera, frameRect, roomRect) {
    for (const [index, entry] of entries.entries()) {
      const delay = index * .0075;
      const slide = THREE.MathUtils.clamp((progress - delay) / .125, 0, 1);
      const motion = Math.sin(slide * Math.PI);
      entry.mesh.position.y = entry.restY + motion * (.014 + index % 3 * .004);
    }
    const lifting = progress > .18;
    selected.mesh.visible = !lifting;
    folder.visible = lifting;
    if (!lifting) return;

    selected.mesh.localToWorld(origin.set(-width / 2, height / 2, 0));
    selected.mesh.getWorldQuaternion(originRotation);
    selected.mesh.getWorldScale(restScale);

    // Project the opened folio into the visible screen, using the same fixed
    // camera as the cabinet. Scaling is limited to the presentation stage.
    const rise = phase(progress, .18, .43);
    const travel = phase(progress, .43, .76);
    const unfold = phase(progress, .75, 1);
    const widthOnFrame = .515 * roomRect.width / frameRect.width;
    // Allow space for the near edge's perspective swing, then return the
    // spine to its exact half-screen position as the cover rests flat.
    const swing = id < 10 ? -.067 * Math.sin(Math.PI * unfold ** .65) : .094 * Math.sin(Math.PI * unfold);
    const centerX = roomRect.left + roomRect.width * (viewportSide + swing);
    const centerY = roomRect.top + roomRect.height * .49;
    const screenX = 2 * (centerX - frameRect.left) / frameRect.width - 1;
    const screenY = 1 - 2 * (centerY - frameRect.top) / frameRect.height;
    const depth = camera.projectionMatrix.elements[0] * width / widthOnFrame;
    // Keep a tall presentation while limiting distortion on portrait screens.
    const displayHeight = Math.min(roomRect.height * .82, roomRect.width * .68);
    const heightOnFrame = displayHeight / frameRect.height;
    presentationScale.set(1, 2 * depth * heightOnFrame /
      (camera.projectionMatrix.elements[5] * (height + .020)), 1);
    toward.set(screenX, screenY, .15).unproject(camera).sub(camera.position).normalize();
    destination.copy(camera.position).addScaledVector(toward,
      depth / toward.dot(camera.getWorldDirection(originDirection)));

    folder.position.copy(origin);
    const croppedHeight = Math.max(0, 1 - roomRect.height / frameRect.height);
    folder.position.y += rise * (height + .021 - .38 * croppedHeight);
    folder.position.lerp(destination, travel);
    folder.position.y += Math.sin(Math.PI * travel) * .036;
    folder.quaternion.copy(originRotation).slerp(camera.quaternion, travel);
    folder.scale.copy(restScale).lerp(presentationScale, travel);
    // The cover comes closer to the camera halfway through the swing.
    // Finish the vertical expansion as the two leaves settle flat.
    folder.scale.y = THREE.MathUtils.lerp(restScale.y, presentationScale.y, travel * (.45 + .55 * unfold));
    cover.position.z = THREE.MathUtils.lerp(front, rear + .002, unfold);
    cover.rotation.y = -Math.PI * unfold;
  };
}

const originDirection = new THREE.Vector3();

export function createDrawer(scene, id, center, width, height) {
  const cabinet = new THREE.Group();
  cabinet.position.copy(center);
  cabinet.scale.set(width / drawerWidth, height / drawerHeight, 1);
  scene.add(cabinet);
  stationaryPocket(cabinet);
  const shadow = contactShadow(cabinet);
  const group = new THREE.Group();
  cabinet.add(group);

  const enamel = new THREE.MeshStandardMaterial({ map: surfaceMap('#646037'), metalness: .10, roughness: .73 });
  const foldedSteel = new THREE.MeshStandardMaterial({ map: surfaceMap('#68603e'), metalness: .28, roughness: .52 });
  const edge = new THREE.MeshStandardMaterial({ color: '#8b7f55', metalness: .28, roughness: .47 });
  const nickel = new THREE.MeshStandardMaterial({ color: '#c3b79c', metalness: .66, roughness: .24 });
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
  const presentFolder = extractFolder(scene, folders(group), id);
  drawerHardware(group, nickel, agedMount, agedPaper, id);

  group.traverse(object => {
    if (object.isMesh && object.material.isMeshStandardMaterial) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  function place(amount) {
    cabinet.visible = amount > 0;
    group.position.z = amount * travel;
    shadow.material.uniforms.strength.value = .52 * amount;
  }

  function frontCorners() {
    const x = width / 2;
    const y = height / 2;
    const z = group.position.z;
    return [[-x, y], [x, y], [x, -y], [-x, -y]].map(([dx, dy]) =>
      new THREE.Vector3(center.x + dx, center.y + dy, z)
    );
  }

  place(0);
  return { place, frontCorners, presentFolder };
}
