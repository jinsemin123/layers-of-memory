import { Matrix4, Vector4 } from './vendor/three.module.min.js';
import { bounds, distance, focal, photo, principal } from './archive-scene.js';
import { photographLabels } from './archive-labels.js';

// Each photograph region is the footprint of a plane in the reference camera.
// The footprint boundaries meet at the same cabinet corners in every view.
const left = 210;
const right = 1462;
const top = 138;
const bottom = 770;
const boundaryY = (column, y, x) => principal.y + (y - principal.y) * (x - principal.x) / (column - principal.x);
const lt = boundaryY(left, top, 0);
const lb = boundaryY(left, bottom, 0);
const rt = boundaryY(right, top, photo.width);
const rb = boundaryY(right, bottom, photo.width);
const walls = [
  { plane: 'z', coordinate: 0, sign: -1, polygon: [[left, top], [right, top], [right, bottom], [left, bottom]] },
  { plane: 'x', coordinate: bounds.left, sign: -1, polygon: [[0, lt], [left, top], [left, bottom], [0, lb]] },
  { plane: 'x', coordinate: bounds.right, sign: 1, polygon: [[right, top], [photo.width, rt], [photo.width, rb], [right, bottom]] },
  { plane: 'y', coordinate: bounds.top, sign: 1, polygon: [[0, 0], [photo.width, 0], [photo.width, rt], [right, top], [left, top], [0, lt]] },
  { plane: 'y', coordinate: bounds.bottom, sign: -1, polygon: [[0, lb], [left, bottom], [right, bottom], [photo.width, rb], [photo.width, photo.height], [0, photo.height]] }
];

export async function createPhotoProjection(photograph, frame) {
  const homeLabels = photographLabels(photo);
  const projectedLabels = photographLabels(photo);
  const backdrop = document.createElement('div');
  backdrop.className = 'room-projection';
  backdrop.setAttribute('aria-hidden', 'true');
  const regions = walls.map(wall => {
    const { polygon } = wall;
    // Clip in image coordinates before perspective transforms are applied.
    const tile = document.createElement('div');
    tile.className = 'projection-tile';
    tile.style.width = `${photo.width}px`;
    tile.style.height = `${photo.height}px`;
    tile.style.clipPath = `polygon(${polygon.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
    const image = new Image();
    image.alt = '';
    image.src = photograph.currentSrc || photograph.src;
    tile.append(image);
    if (wall.plane === 'z') tile.append(projectedLabels.layer);
    backdrop.append(tile);
    return { ...wall, tile, image };
  });
  await Promise.all(regions.map(({ image }) => image.decode()));
  const sceneCanvas = frame.querySelector('#room-view');
  frame.insertBefore(homeLabels.layer, sceneCanvas);
  frame.insertBefore(backdrop, sceneCanvas);

  const viewProjection = new Matrix4();
  const ray = new Vector4();
  const origin = new Vector4();
  const xBasis = new Vector4();
  const yBasis = new Vector4();

  let openId = null;
  return {
    render(camera, width, height) {
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      for (const { plane, coordinate, sign, tile } of regions) {
        function project(x, y, target) {
          // Intersect the reference camera's ray with the plane in homogeneous
          // coordinates, then project with the exact camera used by WebGL.
          ray.set(x - principal.x, principal.y - y, -focal, 0);
          const denominator = ray[plane] * sign / focal;
          const numerator = (coordinate - (plane === 'z' ? distance : 0)) * sign / focal;
          ray.multiplyScalar(numerator);
          ray.z += distance * denominator;
          ray.w = denominator;
          target.copy(ray).applyMatrix4(viewProjection);
        }
        project(0, 0, origin);
        project(1, 0, xBasis);
        project(0, 1, yBasis);
        xBasis.sub(origin);
        yBasis.sub(origin);
        const column = value => [width * (value.x + value.w) / 2, height * (value.w - value.y) / 2, 0, value.w];
        tile.style.transform = `matrix3d(${[...column(xBasis), ...column(yBasis), 0, 0, 1, 0, ...column(origin)].join(',')})`;
      }
    },
    setOpen(id) {
      if (openId === id) return;
      openId = id;
      homeLabels.setOpen(id);
      projectedLabels.setOpen(id);
    },
    show(visible) {
      backdrop.classList.toggle('visible', visible);
      homeLabels.layer.hidden = visible;
    }
  };
}
