import * as THREE from './vendor/three.module.min.js';
import { createDrawer, roomReflections } from './drawer-scene.js';

export const photo = { width: 1672, height: 941 };
export const defaultView = Object.freeze({ yaw: 0, lift: 0 });
export const limits = Object.freeze({ yaw: .53, liftUp: .68, liftDown: -.29 });

const principal = { x: 836, y: 435 };
const focal = 1380;
const distance = 3.22;
const scale = distance / focal;
const distanceFromSource = 2.85;
const cutouts = [
  { id: 1, x: 425, y: 238, width: 198, height: 124 },
  { id: 7, x: 645, y: 496, width: 187, height: 122 },
  { id: 10, x: 851, y: 364, width: 188, height: 127 },
  { id: 16, x: 1058, y: 623, width: 193, height: 121 }
];

const frontPoint = (x, y) => new THREE.Vector3((x - principal.x) * scale, (principal.y - y) * scale, 0);
const lowerLeft = frontPoint(210, 770);
const upperRight = frontPoint(1462, 138);
const bounds = {
  left: lowerLeft.x, right: upperRight.x, bottom: lowerLeft.y, top: upperRight.y
};

function roomSurfaces(scene, texture) {
  // Use the standard texture pipeline on every GPU. Sample the original
  // camera projection into a fine mesh so oblique views keep the same UVs.
  const material = new THREE.MeshBasicMaterial({
    map: texture, side: THREE.DoubleSide, toneMapped: false
  });
  function surface(origin, across, up, columns = 1, rows = 1) {
    const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) + .5;
      const v = position.getY(i) + .5;
      const x = origin[0] + across[0] * u + up[0] * v;
      const y = origin[1] + across[1] * u + up[1] * v;
      const z = origin[2] + across[2] * u + up[2] * v;
      const projection = focal / (distance - z);
      position.setXYZ(i, x, y, z);
      uv.setXY(i, (principal.x + x * projection) / photo.width,
        1 - (principal.y - y * projection) / photo.height);
    }
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    return mesh;
  }

  // Photo tiles over the four openings are removed individually. The
  // neighboring tiles still occlude any part of a drawer behind the facade.
  const leftEdge = 210, rightEdge = 1462, ceiling = 138, floor = 770;
  const xs = [...new Set([leftEdge, rightEdge, ...cutouts.flatMap(({x, width}) => [x, x + width])])].sort((a, b) => a - b);
  const ys = [...new Set([ceiling, floor, ...cutouts.flatMap(({y, height}) => [y, y + height])])].sort((a, b) => a - b);
  const covers = new Map(cutouts.map(({ id }) => [id, []]));
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < ys.length; j++) {
      const x = xs[i - 1], y = ys[j - 1];
      const right = xs[i], bottom = ys[j];
      const mesh = surface(frontPoint(x, bottom).toArray(), [(right - x) * scale, 0, 0], [0, (bottom - y) * scale, 0]);
      const drawer = cutouts.find(rect => x >= rect.x && right <= rect.x + rect.width &&
        y >= rect.y && bottom <= rect.y + rect.height);
      if (drawer) covers.get(drawer.id).push(mesh);
    }
  }

  const { left, right, bottom, top } = bounds;
  const z = distanceFromSource;
  const height = top - bottom;
  const width = right - left;
  surface([left, bottom, 0], [0, 0, z], [0, height, 0], 64);
  surface([right, bottom, 0], [0, 0, z], [0, height, 0], 64);
  surface([left, bottom, 0], [width, 0, 0], [0, 0, z], 1, 64);
  surface([left, top, 0], [width, 0, 0], [0, 0, z], 1, 64);
  return covers;
}

function lighting(scene) {
  scene.environment = roomReflections();
  scene.environmentIntensity = .65;
  scene.add(new THREE.HemisphereLight('#f9eacd', '#5b4e33', 1.52));
  const key = new THREE.DirectionalLight('#ffdeb0', 1.77);
  key.target.position.set(0, -.15, 0);
  key.position.set(-.2, 1.8, .9);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = -1.65;
  key.shadow.camera.right = 1.65;
  key.shadow.camera.top = 1.15;
  key.shadow.camera.bottom = -1.15;
  key.shadow.camera.near = .1;
  key.shadow.camera.far = 5;
  key.shadow.normalBias = .0025;
  key.shadow.bias = -.0003;
  key.shadow.radius = 2;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#fff0dc', .51);
  fill.position.set(1, .25, 2);
  scene.add(fill);
}

export function createArchiveScene(image) {
  const scene = new THREE.Scene();
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  const covers = roomSurfaces(scene, texture);
  lighting(scene);

  const camera = new THREE.PerspectiveCamera(
    THREE.MathUtils.radToDeg(2 * Math.atan(photo.height / (2 * focal))),
    photo.width / photo.height, .05, 12
  );
  camera.setViewOffset(photo.width, photo.height, photo.width / 2 - principal.x, photo.height / 2 - principal.y, photo.width, photo.height);

  const drawers = cutouts.map(({ id, x, y, width, height }) => {
    const center = frontPoint(x + width / 2, y + height / 2);
    const model = createDrawer(scene, id, center, width * scale, height * scale);
    return {
      id,
      place(amount) {
        for (const cover of covers.get(id)) cover.visible = amount === 0;
        model.place(amount);
      },
      project() {
        const world = model.frontCorners();
        return {
          depth: world[0].distanceToSquared(camera.position),
          points: world.map(point => point.project(camera)).map(point => ({
            x: (point.x + 1) * photo.width / 2,
            y: (1 - point.y) * photo.height / 2
          }))
        };
      }
    };
  });

  const ray = new THREE.Vector3();
  const point = new THREE.Vector3();
  const viewDirection = new THREE.Vector3();
  const edgeCoordinates = [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1];
  const viewportEdges = edgeCoordinates.flatMap(edge => [[edge, -1], [edge, 1], [-1, edge], [1, edge]]);

  function capturesVisibleWalls() {
    for (const [x, y] of viewportEdges) {
      ray.set(x, y, .5).unproject(camera).sub(camera.position).normalize();
      const start = camera.position;
      if (ray.z >= 0) return false;
      const wall = Math.abs(ray.x) < 1e-8 ? Infinity : ((ray.x > 0 ? bounds.right : bounds.left) - start.x) / ray.x;
      const floorOrCeiling = Math.abs(ray.y) < 1e-8 ? Infinity : ((ray.y > 0 ? bounds.top : bounds.bottom) - start.y) / ray.y;
      const hit = Math.min(-start.z / ray.z, wall, floorOrCeiling);
      point.copy(start).addScaledVector(ray, hit);
      const photoDepth = distance - point.z;
      const sourceX = principal.x + point.x * focal / photoDepth;
      const sourceY = principal.y - point.y * focal / photoDepth;
      if (sourceX < -.02 || sourceX > photo.width + .02 || sourceY < -.02 || sourceY > photo.height + .02) return false;
    }
    return true;
  }

  function view(yaw, lift) {
    // Looking along the banks moves the eye through the room as well as turning
    // it. The translation reveals parallax between the floor and cabinet walls.
    const signedLift = lift >= 0 ? lift : lift * .78;
    camera.position.set(-yaw * .50, signedLift * .83, distance - Math.abs(yaw) * 2.45 - Math.abs(lift) * .43);
    viewDirection.set(Math.sin(yaw), -signedLift * .39, -Math.cos(yaw)).add(camera.position);
    camera.lookAt(viewDirection);
    camera.updateMatrixWorld(true);

    // A single source photograph covers a finite cone. Keep the view inside
    // the known texture instead of stretching the edges or inventing scenery.
    let low = 1;
    let high = 3;
    camera.zoom = low;
    camera.updateProjectionMatrix();
    if (!capturesVisibleWalls()) {
      for (let i = 0; i < 9; i++) {
        camera.zoom = (low + high) / 2;
        camera.updateProjectionMatrix();
        if (capturesVisibleWalls()) high = camera.zoom;
        else low = camera.zoom;
      }
      camera.zoom = high;
      camera.updateProjectionMatrix();
    }
  }
  view(defaultView.yaw, defaultView.lift);
  return { scene, camera, drawers, view, capturesVisibleWalls };
}
