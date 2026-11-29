const spriteCache = new Map<string, Promise<string[]>>();

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function processCell(
  img: HTMLImageElement,
  col: number,
  row: number,
  bgMode: 'dark' | 'light'
): string {
  const cellW = Math.floor(img.naturalWidth / 3);
  const cellH = Math.floor(img.naturalHeight / 3);
  if (cellW <= 0 || cellH <= 0) return '';
  const targetSize = 256;

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(
    img,
    col * cellW,
    row * cellH,
    cellW,
    cellH,
    0,
    0,
    targetSize,
    targetSize
  );

  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
  const data = imageData.data;
  const w = targetSize;
  const h = targetSize;
  const visited = new Uint8Array(w * h);

  // Sample corner pixel to detect exact matte background color
  const refR = data[0];
  const refG = data[1];
  const refB = data[2];

  const isBgPixel = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return true;
    if (bgMode === 'dark') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      return lum < 28 || colorDistSq(r, g, b, refR, refG, refB) < 900;
    }
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum > 234 || colorDistSq(r, g, b, refR, refG, refB) < 1100;
  };

  // BFS flood-fill from all 4 outer edges of the cell
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (isBgPixel(p * 4)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    data[idx + 3] = 0;

    const x = p % w;
    const y = (p - x) / w;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  // Soft 1px edge feathering for pixels adjacent to cleared background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      const touchingCleared =
        visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
      if (touchingCleared) {
        const idx = p * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (bgMode === 'dark' && lum < 56) {
          data[idx + 3] = Math.round(data[idx + 3] * 0.45);
        } else if (bgMode === 'light' && lum > 205) {
          data[idx + 3] = Math.round(data[idx + 3] * 0.45);
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

export function loadSpriteSheet(
  src: string,
  bgMode: 'dark' | 'light'
): Promise<string[]> {
  const key = `${src}::${bgMode}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const promise = loadImage(src)
    .then((img) => {
      const frames: string[] = [];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          frames.push(processCell(img, col, row, bgMode));
        }
      }
      return frames;
    })
    .catch((err) => {
      spriteCache.delete(key);
      throw err;
    });

  spriteCache.set(key, promise);
  return promise;
}
