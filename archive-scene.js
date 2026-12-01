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

function roomSurfaces(scene, texture, openDrawers) {
  const common = {
    artwork: { value: texture },
    cutouts: { value: cutouts.map(({ x, y, width, height }) => new THREE.Vector4(x, y, x + width, y + height)) },
    opening: { value: openDrawers }
  };
  function surface(vertices, front = false, drawOrder = 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...common, isFront: { value: front } },
      vertexShader: `
        varying vec3 roomPoint;
        void main() {
          roomPoint = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D artwork;
        uniform vec4 cutouts[4];
        uniform vec4 opening;
        uniform bool isFront;
        varying vec3 roomPoint;
        void main() {
          // Project from the reference photograph's reconstructed camera.
          vec2 pixel = vec2(836.0, 435.0) + vec2(roomPoint.x, -roomPoint.y) * 1380.0 / (3.22 - roomPoint.z);
          if (isFront) {
            for (int i = 0; i < 4; i++) {
              vec4 rect = cutouts[i];
              if (opening[i] > 0.0 && all(greaterThanEqual(pixel, rect.xy)) && all(lessThanEqual(pixel, rect.zw))) discard;
            }
          }
          vec2 uv = vec2(pixel.x / 1672.0, 1.0 - pixel.y / 941.0);
          gl_FragColor = texture2D(artwork, clamp(uv, vec2(0.0), vec2(1.0)));
          #include <colorspace_fragment>
        }`
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = drawOrder;
    scene.add(mesh);
  }

  const { left, right, bottom, top } = bounds;
  const z = distanceFromSource;
  surface([[left, bottom, 0], [right, bottom, 0], [right, top, 0], [left, top, 0]], true);
  surface([[left, bottom, 0], [left, bottom, z], [left, top, z], [left, top, 0]]);
  surface([[right, bottom, z], [right, bottom, 0], [right, top, 0], [right, top, z]]);
  surface([[left, bottom, z], [right, bottom, z], [right, bottom, 0], [left, bottom, 0]]);
  surface([[left, top, 0], [right, top, 0], [right, top, z], [left, top, z]]);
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
  const openings = new THREE.Vector4();
  roomSurfaces(scene, texture, openings);
  lighting(scene);

  const camera = new THREE.PerspectiveCamera(
    THREE.MathUtils.radToDeg(2 * Math.atan(photo.height / (2 * focal))),
    photo.width / photo.height, .05, 12
  );
  camera.setViewOffset(photo.width, photo.height, photo.width / 2 - principal.x, photo.height / 2 - principal.y, photo.width, photo.height);

  const drawers = cutouts.map(({ id, x, y, width, height }, i) => {
    const center = frontPoint(x + width / 2, y + height / 2);
    const model = createDrawer(scene, id, center, width * scale, height * scale);
    return {
      id,
      place(amount) {
        openings.setComponent(i, amount);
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
