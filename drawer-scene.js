import * as THREE from './vendor/three.module.min.js';
import { labelInk } from './archive-labels.js';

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

const finishes = new Map();

function finish(kind) {
  if (finishes.has(kind)) return finishes.get(kind);
  const paper = kind === 'paper';
  const steel = kind === 'steel';
  const size = kind === 'enamel' ? 1024 : 512;
  const random = randomGenerator(paper ? 702 : steel ? 183 : 17);
  const wear = new Uint8Array(size * size);

  // Fine irregular strokes run mostly along the direction of handling.
  for (let line = 0; line < (paper ? 1600 : 750); line++) {
    const startX = Math.floor(random() * size);
    const startY = Math.floor(random() * size);
    const length = Math.floor((paper ? 2 : 5) + random() ** 2 * (paper ? 28 : 93));
    const angle = (random() - .5) * (paper ? .26 : 1.2);
    const level = (paper ? 35 : 54) + random() * 112;
    for (let j = 0; j < length; j++) {
      const x = (startX + j) % size;
      const y = (startY + size + Math.round(j * angle)) % size;
      wear[y * size + x] = Math.max(wear[y * size + x], level * Math.sin(Math.PI * j / length));
    }
  }

  const paperTone = paper ? Float32Array.from({ length: 121 }, () => random() - .5) : null;
  function paperCloud(x, y) {
    const row = y * 10 / size;
    const col = x * 10 / size;
    const base = Math.floor(row) * 11 + Math.floor(col);
    const blend = THREE.MathUtils.lerp;
    const dx = col % 1;
    return blend(blend(paperTone[base], paperTone[base + 1], dx),
      blend(paperTone[base + 11], paperTone[base + 12], dx), row % 1);
  }
  const diffuse = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(diffuse.length);
  const rough = new Uint8Array(diffuse.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const offset = index * 4;
      const grain = random() - .5;
      const cloud = paper ? paperCloud(x, y) : Math.sin(x * .011 + y * .007) * Math.sin(y * .019 - x * .009) +
        .32 * Math.sin(y * .035 + x * .028);
      const stroke = wear[index] / 255;
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const rub = steel ? 0 : Math.exp(-edge / (paper ? 5 : 11)) * Math.max(0, cloud + grain);
      const brushed = steel ? 2.8 * Math.sin(y * 1.77 + x * .018) : 0;
      const tone = (paper ? 241 : 235) + cloud * (paper ? 2.8 : 5) +
        grain * 8 + brushed + stroke * (paper ? -11 : 23) + rub * 11;
      const depth = 126 + cloud * 6 + grain * (paper ? 25 : 13) - stroke * 51 + brushed * 4;
      const gloss = 208 + cloud * 20 + grain * 10 - stroke * 43 - rub * 16;
      for (let k = 0; k < 3; k++) {
        diffuse[offset + k] = Math.min(255, Math.max(0, tone));
        relief[offset + k] = Math.min(255, Math.max(0, depth));
        rough[offset + k] = Math.min(255, Math.max(0, gloss));
      }
      diffuse[offset + 3] = relief[offset + 3] = rough[offset + 3] = 255;
    }
  }
  function texture(bytes, colorSpace = THREE.NoColorSpace) {
    const map = new THREE.DataTexture(bytes, size, size);
    map.colorSpace = colorSpace;
    map.anisotropy = 8;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }
  const maps = { map: texture(diffuse, THREE.SRGBColorSpace),
    bumpMap: texture(relief), roughnessMap: texture(rough) };
  finishes.set(kind, maps);
  return maps;
}

function drawerLabel(geometry, id) {
  const map = new THREE.CanvasTexture(labelInk(id));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const ink = new THREE.Mesh(new THREE.PlaneGeometry(.084, .032),
    new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: .06, depthWrite: false, roughness: 1 }));
  ink.position.set(.004, .045, .0107);
  geometry.add(ink);
}

export function roomReflections() {
  const width = 256;
  const height = 128;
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
      const level = .027 + .26 * ceiling + .43 * bounce + 1.49 * lightStrip;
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
  const grip = new THREE.Mesh(new THREE.TubeGeometry(handle, 52, .0075, 18, false), metal);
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
  drawerLabel(group, id);
}

// A sheet has two thin faces and a closed edge; only its border is deformed.
function paperSheet(parent, material, width, height, thickness, x, y, z, curl, phase, bendAcross = false) {
  const columns = 14;
  const rows = 18;
  const surface = new THREE.PlaneGeometry(width, height, columns, rows);
  const position = surface.attributes.position;
  const uv = surface.attributes.uv;
  const count = position.count;
  const vertices = new Float32Array(count * 6);
  const coordinates = new Float32Array(count * 4);
  const tones = new Float32Array(count * 6);
  for (let v = 0; v < count; v++) {
    const u = uv.getX(v);
    const t = uv.getY(v);
    const edge = smoothBorder(Math.max(Math.abs(2 * u - 1), Math.abs(2 * t - 1)));
    const corner = smoothBorder(Math.abs(2 * u - 1)) * smoothBorder(Math.abs(2 * t - 1));
    const wave = edge * (.25 * Math.sin(u * 10 + phase) + .23 * Math.sin(t * 13 - phase)) +
      corner * (.54 + .35 * Math.sin((u + t) * 5 + phase));
    for (const side of [0, 1]) {
      const i = v + side * count;
      vertices.set([position.getX(v), position.getY(v), curl * wave + (side ? -thickness / 2 : thickness / 2)], 3 * i);
      coordinates.set([u, t], i * 2);
      // Subtle edge occlusion remains on thin leaves without self-shadow acne.
      const occlusion = 1 - .060 * edge * edge - .020 * corner;
      tones.set([occlusion, occlusion, occlusion], 3 * i);
    }
  }
  const index = Array.from(surface.index.array);
  for (let i = 0; i < surface.index.count; i += 3) {
    index.push(surface.index.getX(i + 2) + count, surface.index.getX(i + 1) + count, surface.index.getX(i) + count);
  }
  const stride = columns + 1;
  const border = [
    ...Array.from({ length: stride }, (_, i) => i),
    ...Array.from({ length: rows }, (_, i) => (i + 1) * stride + columns),
    ...Array.from({ length: columns }, (_, i) => rows * stride + columns - i - 1),
    ...Array.from({ length: rows - 1 }, (_, i) => (rows - 1 - i) * stride)
  ];
  border.forEach((start, i) => {
    const end = border[(i + 1) % border.length];
    index.push(start, end, end + count, start, end + count, start + count);
  });
  surface.setIndex(index);
  surface.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  surface.setAttribute('uv', new THREE.BufferAttribute(coordinates, 2));
  surface.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  surface.deleteAttribute('normal');
  surface.computeVertexNormals();
  const mesh = new THREE.Mesh(surface, material);
  mesh.position.set(x, y, z);
  mesh.userData.isThinSheet = true;
  if (bendAcross) mesh.userData.flexibleCover = true;
  parent.add(mesh);
  return mesh;
}

function smoothBorder(value) {
  const t = THREE.MathUtils.clamp((value - .73) / .27, 0, 1);
  return t * t * (3 - 2 * t);
}

// A single portrait geometry fits the tray when rolled sideways.
const folderWidth = .236;
const folderHeight = .351;
const folderThickness = .0048;
const folderTabHeight = .017;
const foldAxis = new THREE.Vector3(0, 0, 1);
const drawerLean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -.045);
const storedRotation = drawerLean.clone().multiply(new THREE.Quaternion().setFromAxisAngle(foldAxis, Math.PI / 2));

function folders(group, cabinetScale) {
  const stockMaterial = color => new THREE.MeshPhysicalMaterial({
    ...finish('paper'), color, roughness: 1, bumpScale: .00017, specularIntensity: .14, vertexColors: true, side: THREE.DoubleSide
  });
  const stocks = ['#a87a45', '#ab7843', '#bd8d53', '#997344', '#c39961', '#b4834e'].map(stockMaterial);
  const stock = stocks[0];
  const ivory = ['#e1d6bc', '#eee4ca', '#f6ecd6', '#faf3e2'].map(stockMaterial);
  const creaseMaterial = stockMaterial('#a68359');
  const rear = -folderThickness / 2;
  const template = new THREE.Group();
  const cover = new THREE.Group();
  cover.position.x = -folderWidth / 2;
  template.add(cover);
  paperSheet(template, stock, folderWidth, folderHeight, .00042, 0, 0, rear, -.00070, .1);
  paperSheet(template, stock, .058, .021, .00036, .055, folderHeight / 2 + .005, rear, -.00035, 1.4);
  paperSheet(template, creaseMaterial, .0038, folderHeight - .002, .00022,
    -folderWidth / 2 + .001, 0, rear + .0003, .00012, .5).userData.openOnly = true;
  paperSheet(cover, stock, folderWidth, folderHeight, .00042, folderWidth / 2, 0, -rear, .00085, 1.7, true);

  for (const [leaf, x, z, direction, name] of [
    [template, 0, rear, 1, 'right-document'], [cover, folderWidth / 2, -rear, -1, 'left-document']
  ]) {
    for (let i = 0; i < ivory.length; i++) {
      const page = paperSheet(leaf, ivory[i], folderWidth - .009 - i * .0011, folderHeight - .012 - i * .0013,
        .00015, x + (i % 2 ? -.00048 : .00048), (i - 1.5) * .00051, z + direction * (.0005 + i * .00029),
        direction * (.00020 + i * .00015), i * .32 + (direction === 1 ? .3 : 1.8));
      page.userData.openOnly = i > 0;
      if (i === ivory.length - 1) page.name = name;
    }
  }

  const random = randomGenerator(932);
  const entries = [];
  let z = -.057;
  for (let i = 0; i < 16; i++) {
    const mount = new THREE.Group();
    const restY = -drawerHeight / 2 + (.012 + folderWidth / 2) / cabinetScale.y;
    mount.position.set(.004 + random() * .008, restY, z);
    // Cabinet faces have slightly different proportions. The folders do not.
    mount.scale.set(1 / cabinetScale.x, 1 / cabinetScale.y, 1);
    const folder = template.clone();
    folder.quaternion.copy(storedRotation);
    const inside = [];
    folder.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.material === stock) mesh.material = stocks[i % stocks.length];
      if (mesh.userData.openOnly) {
        mesh.visible = false;
        inside.push(mesh);
      }
    });
    let flexibleCover;
    if (i === 2) {
      flexibleCover = folder.children[0].children.find(mesh => mesh.userData.flexibleCover);
      flexibleCover.geometry = flexibleCover.geometry.clone();
    }
    group.add(mount);
    mount.add(folder);
    entries.push({ mount, restY, folder, cover: folder.children[0], inside, flexibleCover });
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
  const { mount, folder, cover, inside, flexibleCover } = entries[2];
  const coverVertices = flexibleCover.geometry.attributes.position;
  const coverOriginal = coverVertices.array.slice();
  function flexCover(progress) {
    const bend = .0033 * Math.sin(Math.PI * progress);
    for (let i = 0; i < coverVertices.count; i++) {
      const u = flexibleCover.geometry.attributes.uv.getX(i);
      const v = flexibleCover.geometry.attributes.uv.getY(i);
      coverVertices.setZ(i, coverOriginal[i * 3 + 2] + bend * u * u * (.8 + .2 * Math.sin(Math.PI * v)));
    }
    coverVertices.needsUpdate = true;
    flexibleCover.geometry.computeVertexNormals();
  }
  const origin = new THREE.Vector3();
  const destination = new THREE.Vector3();
  const ray = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const spineOffset = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const viewportSide = id < 10 ? .726 : .274;
  const phase = (value, start, end) => {
    const t = THREE.MathUtils.clamp((value - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };

  return function present(progress, camera, frameRect, roomRect) {
    for (const [index, entry] of entries.entries()) {
      const delay = index * .0075;
      const slide = THREE.MathUtils.clamp((progress - delay) / .125, 0, 1);
      entry.mount.position.y = entry.restY + Math.sin(slide * Math.PI) * (.014 + index % 3 * .004);
    }

    if (progress <= .18) {
      if (folder.parent !== mount) {
        mount.add(folder);
        folder.position.set(0, 0, 0);
        folder.quaternion.copy(storedRotation);
        cover.rotation.y = 0;
        flexCover(0);
        for (const surface of inside) surface.visible = false;
      }
      return;
    }

    // Reparent the same object; its starting pose is the physical slot.
    if (folder.parent !== scene) scene.add(folder);
    mount.getWorldPosition(origin);
    const rise = phase(progress, .18, .43);
    const travel = phase(progress, .43, .76);
    const unfold = phase(progress, .76, 1);

    // Size on screen comes solely from distance, preserving paper proportions.
    const widthOnFrame = .515 * roomRect.width / frameRect.width;
    const heightOnFrame = Math.min(roomRect.height * .82, roomRect.width * .68) / frameRect.height;
    const depth = Math.max(
      camera.projectionMatrix.elements[0] * folderWidth / widthOnFrame,
      camera.projectionMatrix.elements[5] * (folderHeight + folderTabHeight) / (2 * heightOnFrame)
    );
    const swing = id < 10 ? -.054 * Math.sin(Math.PI * unfold ** .65) : .075 * Math.sin(Math.PI * unfold);
    const centerX = roomRect.left + roomRect.width * (viewportSide + swing);
    const centerY = roomRect.top + roomRect.height * .49;
    const screenX = 2 * (centerX - frameRect.left) / frameRect.width - 1;
    const screenY = 1 - 2 * (centerY - frameRect.top) / frameRect.height;
    ray.set(screenX, screenY, .15).unproject(camera).sub(camera.position).normalize();
    const swingDepth = depth * (1 + .27 * Math.sin(Math.PI * unfold));
    destination.copy(camera.position).addScaledVector(ray, swingDepth / ray.dot(camera.getWorldDirection(direction)));
    destination.add(spineOffset.set(folderWidth / 2, 0, 0).applyQuaternion(camera.quaternion));

    const croppedHeight = Math.max(0, 1 - roomRect.height / frameRect.height);
    folder.position.copy(origin);
    folder.position.y += rise * (folderWidth + .046 - .38 * croppedHeight);
    folder.position.lerp(destination, travel);
    folder.position.y -= Math.sin(Math.PI * travel) ** 1.5 * .16;
    // Unroll by exactly 90° while turning the portrait face toward the viewer.
    folder.quaternion.copy(drawerLean).slerp(camera.quaternion, travel)
      .multiply(roll.setFromAxisAngle(foldAxis, (1 - travel) * Math.PI / 2));
    cover.rotation.y = -Math.PI * unfold;
    if (cover.userData.unfold !== unfold) {
      flexCover(unfold);
      cover.userData.unfold = unfold;
    }
    for (const surface of inside) surface.visible = unfold > 0;
  };
}

export function createDrawer(scene, id, center, width, height) {
  const cabinet = new THREE.Group();
  cabinet.position.copy(center);
  cabinet.scale.set(width / drawerWidth, height / drawerHeight, 1);
  scene.add(cabinet);
  stationaryPocket(cabinet);
  const shadow = contactShadow(cabinet);
  const group = new THREE.Group();
  cabinet.add(group);

  const enamel = new THREE.MeshStandardMaterial({
    ...finish('enamel'), color: '#706a42', metalness: .19, roughness: .77, bumpScale: .00044
  });
  const foldedSteel = new THREE.MeshStandardMaterial({
    ...finish('enamel'), color: '#706541', metalness: .28, roughness: .67, bumpScale: .00029
  });
  const edge = new THREE.MeshStandardMaterial({ color: '#8b7f55', metalness: .28, roughness: .47 });
  const nickel = new THREE.MeshStandardMaterial({
    ...finish('steel'), color: '#d1c5ac', metalness: .78, roughness: .32, bumpScale: .00016
  });
  const agedMount = new THREE.MeshStandardMaterial({ color: '#665a41', metalness: .46, roughness: .49 });
  const agedPaper = new THREE.MeshStandardMaterial({
    ...finish('paper'), color: '#dfc397', roughness: .98, bumpScale: .00013
  });
  plate(group, enamel, drawerWidth, drawerHeight, .010, .0031, 0, 0, -.013);
  box(group, foldedSteel, drawerWidth - .020, .008, trayDepth, 0, -drawerHeight / 2 + .015, -trayDepth / 2);
  box(group, foldedSteel, drawerWidth - .023, .181, .006, 0, -.032, -trayDepth + .005);
  for (const sign of [-1, 1]) {
    const x = sign * (drawerWidth / 2 - .014);
    box(group, foldedSteel, .005, .222, trayDepth, x, -.020, -trayDepth / 2);
    box(group, edge, .007, .005, trayDepth, x, .092, -trayDepth / 2);
    box(group, nickel, .008, .018, trayDepth - .02, x + sign * .005, -.090, -trayDepth / 2);
    box(group, agedMount, .004, .006, trayDepth - .028, x + sign * .009, -.083, -trayDepth / 2);
  }
  const presentFolder = extractFolder(scene, folders(group, cabinet.scale), id);
  drawerHardware(group, nickel, agedMount, agedPaper, id);

  group.traverse(object => {
    if (object.isMesh && object.material.isMeshStandardMaterial) {
      object.castShadow = !object.userData.isThinSheet;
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
