export const drawerLabels = {
  1: { text: 'HISTORY', x: 512, y: 274, width: 37, height: 15 },
  7: { text: 'CONCEPT', x: 722, y: 529, width: 37, height: 15 },
  10: { text: 'PROCESS', x: 929, y: 402, width: 36, height: 15 },
  16: { text: 'ARCHITECTURE', x: 1138, y: 659, width: 37, height: 15 }
};

const inkCanvases = new Map();

export function labelInk(id) {
  if (inkCanvases.has(id)) return inkCanvases.get(id);
  const { text } = drawerLabels[id];
  const ink = document.createElement('canvas');
  ink.width = 512;
  ink.height = 192;
  const brush = ink.getContext('2d');
  brush.font = 'bold 132px Georgia, "Times New Roman", serif';
  brush.fillStyle = '#3c2b1c';
  brush.textAlign = 'center';
  brush.textBaseline = 'alphabetic';
  const metrics = brush.measureText(text);
  const fit = Math.min(1, 448 / metrics.width);
  brush.translate(256, 96 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) * .5);
  brush.scale(fit, 1);
  brush.fillText(text, 0, 0);
  inkCanvases.set(id, ink);
  return ink;
}

export function photographLabels(photo) {
  const layer = document.createElement('div');
  layer.className = 'photo-labels';
  layer.setAttribute('aria-hidden', 'true');
  const labels = Object.entries(drawerLabels).map(([id, position]) => {
    const ink = labelInk(id);
    const copy = document.createElement('canvas');
    copy.width = ink.width;
    copy.height = ink.height;
    copy.dataset.label = position.text;
    copy.style.left = `${position.x / photo.width * 100}%`;
    copy.style.top = `${position.y / photo.height * 100}%`;
    copy.style.width = `${position.width / photo.width * 100}%`;
    copy.style.height = `${position.height / photo.height * 100}%`;
    copy.getContext('2d').drawImage(ink, 0, 0);
    layer.append(copy);
    return { id: Number(id), copy };
  });
  return {
    layer,
    setOpen(activeId) {
      for (const { id, copy } of labels) copy.hidden = id === activeId;
    }
  };
}
