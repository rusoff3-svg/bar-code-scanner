// Prepares part of a label photo for the text reader. Bottles and cans bend lines of text, which makes the reader
// mix rows together, so the lines are straightened first.

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.round(width), height: Math.round(height) });

/** Finds the bend and tilt that make rows of text line up best. Both are fractions of the width. */
export function findBend(grey, w, h) {
  // Ink: how much each pixel differs from its surroundings, whether the text is dark or light.
  const r = Math.max(2, Math.round(w / 80));
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += grey[y * w + x];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
    }
  }
  const points = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [x0, x1, y0, y1] = [Math.max(0, x - r), Math.min(w, x + r + 1), Math.max(0, y - r), Math.min(h, y + r + 1)];
      const mean = (sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const ink = Math.min(60, Math.abs(grey[y * w + x] - mean));
      if (ink > 12) points.push([(x - w / 2) / (w / 2), y, ink]);
    }
  }
  let best = { score: -1, curve: 0, tilt: 0 };
  const pad = Math.ceil(w * 0.6);
  for (let c = -15; c <= 15; c += 1) {
    for (let t = -8; t <= 8; t += 1) {
      const [curve, tilt] = [c * 0.02, t * 0.03];
      const rows = new Float64Array(h + 2 * pad + 1);
      for (const [x, y, ink] of points) rows[Math.floor(y + w * (curve * x * x + tilt * x)) + pad] += ink;
      let score = 0;
      for (let i = 1; i < rows.length; i += 1) score += (rows[i] - rows[i - 1]) ** 2;
      if (score > best.score) best = { score, curve, tilt };
    }
  }
  return best;
}

// Even background, dark text: evens out shine and shadows, whichever way round the label is printed.
function flatten(px, w, h) {
  const r = Math.round(w / 45);
  const g = new Float32Array(w * h);
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      g[i] = 0.3 * px[4 * i] + 0.59 * px[4 * i + 1] + 0.11 * px[4 * i + 2];
      row += g[i];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
    }
  }
  const d = new Float32Array(w * h);
  let [light, dark] = [0, 0];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [x0, x1, y0, y1] = [Math.max(0, x - r), Math.min(w, x + r + 1), Math.max(0, y - r), Math.min(h, y + r + 1)];
      const mean = (sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = g[y * w + x] - mean;
      d[y * w + x] = v;
      if (v > 0) light += v * v; else dark += v * v; // text stands out more than its background
    }
  }
  const sign = light > dark ? 1 : -1;
  for (let i = 0; i < d.length; i += 1) {
    const v = 255 - Math.min(255, Math.max(0, (d[i] * sign - 8) * 4));
    px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = v;
  }
}

// Wipes marks that can't be letters: long lines, the edge of the bottle, tiny specks.
function wipe(px, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let start = 0; start < w * h; start += 1) {
    if (seen[start] || px[4 * start] > 170) continue;
    const blob = [];
    let [x0, x1, y0, y1] = [w, 0, h, 0];
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i - x) / w;
      blob.push(i);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const n = i + dy * w + dx;
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || seen[n] || px[4 * n] > 170) continue;
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (x1 - x0 > w * 0.35 || y1 - y0 > w * 0.18 || blob.length < 6) for (const i of blob) px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = 255;
  }
}

/** `box` is [left, top, width, height] as fractions of the photo. Returns two canvases with straightened lines to read. */
export function straighten(img, [left, top, width, height]) {
  const [sx, sy, sw, sh] = [left * img.naturalWidth, top * img.naturalHeight, width * img.naturalWidth, height * img.naturalHeight];
  const scale = Math.min(3, 1300 / sw, 2000 / sh);
  const crop = canvasOf(sw * scale, sh * scale);
  const pen = crop.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(img, sx, sy, sw, sh, 0, 0, crop.width, crop.height);

  const clean = canvasOf(crop.width, crop.height);
  const cleanPen = clean.getContext('2d');
  const image = pen.getImageData(0, 0, crop.width, crop.height);
  flatten(image.data, crop.width, crop.height);
  wipe(image.data, crop.width, crop.height);
  cleanPen.putImageData(image, 0, 0);

  const small = canvasOf(300, Math.max(1, (300 * sh) / sw));
  const smallPen = small.getContext('2d', { willReadFrequently: true });
  smallPen.imageSmoothingQuality = 'high';
  smallPen.drawImage(clean, 0, 0, small.width, small.height);
  const { data } = smallPen.getImageData(0, 0, small.width, small.height);
  const { curve, tilt } = findBend(Float32Array.from({ length: small.width * small.height }, (_, i) => data[4 * i]), small.width, small.height);

  const w = crop.width;
  const shifts = Array.from({ length: w }, (_, x) => { const u = (x - w / 2) / (w / 2); return w * (curve * u * u + tilt * u); });
  const low = Math.min(...shifts);
  return [clean, crop].map((from) => {
    const out = canvasOf(w, crop.height + Math.max(...shifts) - low);
    const outPen = out.getContext('2d');
    outPen.fillStyle = '#fff';
    outPen.fillRect(0, 0, out.width, out.height);
    for (let x = 0; x < w; x += 1) outPen.drawImage(from, x, 0, 1, crop.height, x, Math.round(shifts[x] - low), 1, crop.height);
    return out;
  });
}

/** Drops specks and shine read as stray marks at the ends of a line. `lines` is [[[word, confidence], ...], ...]. */
export function tidyLines(lines) {
  const stray = ([word, confidence]) => {
    const letters = word.replace(/[^\p{L}\p{N}]/gu, '').length;
    return !letters || (letters < 3 && confidence < 70);
  };
  // Only at the ends: a mark in the middle of a line may be a word that was misread.
  return lines.map((line) => {
    const from = line.findIndex((w) => !stray(w));
    return from < 0 ? [] : line.slice(from, line.findLastIndex((w) => !stray(w)) + 1);
  }).filter((line) => line.length);
}
