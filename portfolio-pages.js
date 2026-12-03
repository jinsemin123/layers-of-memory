import * as THREE from './vendor/three.module.min.js';
import { portfolios } from './portfolio-content.js';

const width = 1024;
const height = 1536;
const margin = 62;
const measure = width - 2 * margin;
const ink = '#382a22';
const note = '#664c37';
const rule = '#987853';
const serif = 'Georgia, "Noto Serif KR", serif';
const korean = '"Malgun Gothic", "Noto Sans KR", sans-serif';
const archiveIds = Object.keys(portfolios).map(Number);

function put(context, text, x, y, font, color = ink) {
  context.font = font;
  context.fillStyle = color;
  context.fillText(text, x, y);
}

function paragraph(context, text, x, y, maxWidth, size, font = korean, color = ink) {
  const lineHeight = Math.round(size * 1.5);
  const type = `${size}px ${font}`;
  context.font = type;
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > maxWidth) {
      put(context, line, x, y, type, color);
      y += lineHeight;
      line = word;
    } else {
      line = next;
    }
  }
  put(context, line, x, y, type, color);
  return y + lineHeight;
}

function horizontalRule(context, y) {
  context.fillStyle = rule;
  context.fillRect(margin, y, measure, 2);
}

function listFigures(block) {
  if (block.timeline) return block.timeline.map(([image]) => image);
  if (block.process) return block.process.map(([image]) => image);
  return block.images ?? [];
}

async function loadImage(file) {
  const image = new Image();
  image.src = new URL(`./assets/portfolio/print/${file}.png`, import.meta.url).href;
  await image.decode();
  return image;
}

function paintPage(portfolio, page, pageNumber, images) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  context.textBaseline = 'top';
  const links = [];

  function picture(figure, x, y, boxWidth, boxHeight, caption = true) {
    const image = images.get(figure.file);
    if (image) {
      const scale = Math.min(boxWidth / image.naturalWidth, boxHeight / image.naturalHeight);
      const imageWidth = image.naturalWidth * scale;
      const imageHeight = image.naturalHeight * scale;
      const left = x + (boxWidth - imageWidth) / 2;
      const top = y + (boxHeight - imageHeight) / 2;
      context.drawImage(image, left, top, imageWidth, imageHeight);
      if (figure.enlarge) {
        const src = new URL(`./assets/portfolio/${figure.file}.png`, import.meta.url).href;
        links.push({ src, caption: figure.caption, left, top, imageWidth, imageHeight });
      }
    }
    const label = figure.enlarge && image ? `${figure.caption}  ↗` : figure.caption;
    return caption ? paragraph(context, label, x, y + boxHeight + 12, boxWidth, 25, serif, note) : y + boxHeight;
  }

  put(context, `ARCHIVE ${portfolio.number} / ${portfolio.topic}`, margin, 67, `29px ${serif}`, note);
  context.textAlign = 'right';
  put(context, page.label, width - margin, 67, `25px ${serif}`, note);
  context.textAlign = 'left';
  horizontalRule(context, 117);
  let y = paragraph(context, page.title, margin, 148, measure, 52, serif) + 12;
  if (page.subtitle) y = paragraph(context, page.subtitle, margin, y, measure, 33, serif, note) + 12;

  for (const block of page.blocks) {
    if (block.timeline) {
      for (const [figure, heading, content] of block.timeline) {
        const imageEnd = picture(figure, margin, y, 292, 233, false);
        const copyStart = paragraph(context, heading, margin + 326, y + 9, measure - 326, 30, serif);
        const copyEnd = paragraph(context, content, margin + 326, copyStart + 12, measure - 326, 29);
        y = Math.max(imageEnd, copyEnd) + 32;
        horizontalRule(context, y - 16);
      }
    } else if (block.process) {
      const column = (measure - 26) / 2;
      for (let i = 0; i < block.process.length; i += 2) {
        const ends = block.process.slice(i, i + 2).map(([figure, content], j) => {
          const x = margin + j * (column + 26);
          const end = picture(figure, x, y, column, 198);
          return paragraph(context, content, x, end + 8, column, 29);
        });
        y = Math.max(...ends) + 32;
      }
    } else if (block.images) {
      const column = (measure - 24 * (block.images.length - 1)) / block.images.length;
      y = Math.max(...block.images.map((figure, index) =>
        picture(figure, margin + index * (column + 24), y, column, block.height))) + 21;
    } else {
      if (block.heading) y = paragraph(context, block.heading, margin, y, measure, 36, serif) + 7;
      for (const content of block.paragraphs) y = paragraph(context, content, margin, y, measure, 32) + 17;
    }
  }

  if (y > 1449) throw new Error(`Portfolio page ${pageNumber} exceeds its print area.`);
  horizontalRule(context, 1458);
  context.textAlign = 'right';
  put(context, `${String(pageNumber).padStart(2, '0')} / 08`, width - margin, 1480, `24px ${serif}`, note);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, links };
}

function printDocument(sheet, texture, side) {
  const material = sheet.material.clone();
  material.customProgramCacheKey = () => 'archive-printed-document';
  material.onBeforeCompile = shader => {
    shader.uniforms.documentInk = { value: texture };
    shader.uniforms.printFace = { value: side };
    shader.vertexShader = `varying float paperFace;\n${shader.vertexShader}`.replace(
      '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\npaperFace = normal.z;'
    );
    shader.fragmentShader = `uniform sampler2D documentInk;\nuniform float printFace;\nvarying float paperFace;\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>', `#include <map_fragment>
      vec4 printed = texture2D(documentInk, vMapUv);
      diffuseColor.rgb = mix(diffuseColor.rgb, printed.rgb, printed.a * step(.65, paperFace * printFace));`
    );
  };
  sheet.material = material;
}

export function createPortfolioPages(schedule) {
  const editions = new Map();
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  function prepare(drawer) {
    if (!drawer || editions.has(drawer.id)) return;
    const portfolio = portfolios[drawer.id];
    const edition = { printed: [] };
    editions.set(drawer.id, edition);
    const figures = portfolio.pages.flatMap(page => page.blocks.flatMap(listFigures));
    Promise.allSettled(figures.map(figure => loadImage(figure.file))).then(results => {
      const images = new Map();
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') images.set(figures[index].file, result.value);
      });
      const firstPage = archiveIds.indexOf(drawer.id) * 2 + 1;
      const details = { ...portfolio, number: String(drawer.id).padStart(2, '0') };
      const pages = portfolio.pages.map((page, index) => paintPage(details, page, firstPage + index, images));
      pages.forEach(({ texture, links }, index) => {
        const sheet = drawer.documents[index];
        const side = index === 0 ? -1 : 1;
        printDocument(sheet, texture, side);
        edition.printed.push({ sheet, side, links });
      });
      schedule();
    }).catch(error => console.error(error));
  }

  function imageAt(drawer, camera, bounds, x, y) {
    const pages = editions.get(drawer.id)?.printed;
    if (!pages?.length) return null;
    mouse.set(2 * (x - bounds.left) / bounds.width - 1, 1 - 2 * (y - bounds.top) / bounds.height);
    ray.setFromCamera(mouse, camera);
    for (const { sheet, side, links } of pages) {
      const hit = ray.intersectObject(sheet).find(point => point.face.normal.z * side > .65);
      if (!hit) continue;
      const px = hit.uv.x * width;
      const py = (1 - hit.uv.y) * height;
      const figure = links.find(({ left, top, imageWidth, imageHeight }) =>
        px >= left && px <= left + imageWidth && py >= top && py <= top + imageHeight);
      if (figure) return figure;
    }
    return null;
  }

  return { prepare, imageAt };
}
