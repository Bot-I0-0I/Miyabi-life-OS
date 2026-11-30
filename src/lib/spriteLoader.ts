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

function floodClearBackground(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  bgMode: 'dark' | 'light'
) {
  const visited = new Uint8Array(w * h);
  const refR = data[0];
  const refG = data[1];
  const refB = data[2];

  const isBgPixel = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return true;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (bgMode === 'dark') {
      return lum < 28 || colorDistSq(r, g, b, refR, refG, refB) < 900;
    }
    return lum > 234 || colorDistSq(r, g, b, refR, refG, refB) < 1050;
  };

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
    data[p * 4 + 3] = 0;

    const x = p % w;
    const y = (p - x) / w;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      const touchingCleared =
        visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
      if (touchingCleared) {
        const idx = p * 4;
        const lum =
          0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (bgMode === 'dark' && lum < 56) {
          data[idx + 3] = Math.round(data[idx + 3] * 0.45);
        } else if (bgMode === 'light' && lum > 205) {
          data[idx + 3] = Math.round(data[idx + 3] * 0.45);
        }
      }
    }
  }
}

function processCell(
  img: HTMLImageElement,
  col: number,
  row: number,
  bgMode: 'dark' | 'light'
): string {
  const cellW = Math.floor(img.naturalWidth / 3);
  const cellH = Math.floor(img.naturalHeight / 3);
  if (cellW <= 8 || cellH <= 8) return '';
  const inset = Math.max(2, Math.floor(Math.min(cellW, cellH) * 0.025));
  const srcX = col * cellW + inset;
  const srcY = row * cellH + inset;
  const srcW = Math.max(1, cellW - inset * 2);
  const srcH = Math.max(1, cellH - inset * 2);
  const targetSize = 256;

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, targetSize, targetSize);

  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
  floodClearBackground(imageData.data, targetSize, targetSize, bgMode);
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

function findHorizontalWhiteBandCenter(
  data: Uint8ClampedArray,
  width: number,
  yStart: number,
  yEnd: number,
  fallbackY: number
): number {
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;

  for (let y = yStart; y <= yEnd; y++) {
    let nonWhite = 0;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 2) {
      const idx = rowOffset + x * 4;
      if (data[idx] < 242 || data[idx + 1] < 242 || data[idx + 2] < 242) {
        nonWhite++;
      }
    }
    if (nonWhite <= 2) {
      if (curStart === -1) curStart = y;
      const len = y - curStart + 1;
      if (len > bestLen) {
        bestLen = len;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
    }
  }

  if (bestStart !== -1 && bestLen >= 4) {
    return Math.round(bestStart + bestLen / 2);
  }
  return fallbackY;
}

/**
 * Slices the 2x3 Plushie Miyabi character sheet (with top "MIYABI" banner
 * and bottom pose text labels) into 6 centered 280x280 transparent PNG frames:
 * [0: Happy Wave, 1: Pointing, 2: Sleeping, 3: Sad/Worried, 4: Celebrating, 5: Sitting Neutral]
 */
export function loadPlushieMiyabiSheet(src: string): Promise<string[]> {
  const key = `plushie-miyabi-2x3::${src}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const promise = loadImage(src)
    .then((img) => {
      const fullW = img.naturalWidth;
      const fullH = img.naturalHeight;
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = fullW;
      fullCanvas.height = fullH;
      const fullCtx = fullCanvas.getContext('2d');
      if (!fullCtx) return [];
      fullCtx.drawImage(img, 0, 0);

      const fullData = fullCtx.getImageData(0, 0, fullW, fullH).data;

      // Detect white gap below the top "MIYABI" header & between Row 0 and Row 1
      const gridTop = findHorizontalWhiteBandCenter(
        fullData,
        fullW,
        Math.round(fullH * 0.09),
        Math.round(fullH * 0.18),
        Math.round(fullH * 0.132)
      );
      const rowSplitY = findHorizontalWhiteBandCenter(
        fullData,
        fullW,
        Math.round(fullH * 0.48),
        Math.round(fullH * 0.59),
        Math.round(fullH * 0.545)
      );

      const rowBounds = [
        { y0: gridTop, y1: rowSplitY },
        { y0: rowSplitY, y1: fullH },
      ];
      const colW = Math.floor(fullW / 3);
      const frames: string[] = [];

      for (let r = 0; r < 2; r++) {
        const { y0, y1 } = rowBounds[r];
        const cellH = Math.max(16, y1 - y0);

        for (let c = 0; c < 3; c++) {
          const x0 = c * colW;
          const cellCanvas = document.createElement('canvas');
          cellCanvas.width = colW;
          cellCanvas.height = cellH;
          const cellCtx = cellCanvas.getContext('2d');
          if (!cellCtx) {
            frames.push('');
            continue;
          }

          cellCtx.drawImage(img, x0, y0, colW, cellH, 0, 0, colW, cellH);
          const cellImg = cellCtx.getImageData(0, 0, colW, cellH);
          const cd = cellImg.data;

          // Count non-white pixels per row to isolate & strip bottom text caption
          const rowCounts = new Int32Array(cellH);
          for (let y = 0; y < cellH; y++) {
            let cnt = 0;
            const off = y * colW * 4;
            for (let x = 4; x < colW - 4; x++) {
              const idx = off + x * 4;
              if (cd[idx] < 238 || cd[idx + 1] < 238 || cd[idx + 2] < 238) {
                cnt++;
              }
            }
            rowCounts[y] = cnt;
          }

          // Walk upward from bottom to skip bottom margin -> caption text -> gap
          let y = cellH - 1;
          while (y > 0 && rowCounts[y] <= 2) y--;
          const captionBottom = y;
          while (y > 0 && rowCounts[y] > 2) y--;
          const captionTop = y + 1;
          const captionHeight = captionBottom - captionTop + 1;

          let charBottomY = cellH;
          if (
            captionHeight > 4 &&
            captionHeight <= Math.round(cellH * 0.16) &&
            captionTop > Math.round(cellH * 0.65)
          ) {
            let gapRows = 0;
            let scan = y;
            while (scan > Math.round(cellH * 0.55) && rowCounts[scan] <= 2) {
              gapRows++;
              scan--;
            }
            if (gapRows >= 5) {
              charBottomY = scan + 2;
            }
          }

          // Crop just the plushie figure above the caption gap & remove white background
          const subCanvas = document.createElement('canvas');
          subCanvas.width = colW;
          subCanvas.height = Math.max(16, charBottomY);
          const subCtx = subCanvas.getContext('2d');
          if (!subCtx) {
            frames.push('');
            continue;
          }
          subCtx.drawImage(
            cellCanvas,
            0,
            0,
            colW,
            subCanvas.height,
            0,
            0,
            colW,
            subCanvas.height
          );

          const subImg = subCtx.getImageData(
            0,
            0,
            subCanvas.width,
            subCanvas.height
          );
          floodClearBackground(
            subImg.data,
            subCanvas.width,
            subCanvas.height,
            'light'
          );
          subCtx.putImageData(subImg, 0, 0);

          // Tight bounding-box trim on alpha > 16
          let minX = subCanvas.width;
          let minY = subCanvas.height;
          let maxX = 0;
          let maxY = 0;
          const sd = subImg.data;
          for (let py = 0; py < subCanvas.height; py++) {
            for (let px = 0; px < subCanvas.width; px++) {
              if (sd[(py * subCanvas.width + px) * 4 + 3] > 16) {
                if (px < minX) minX = px;
                if (px > maxX) maxX = px;
                if (py < minY) minY = py;
                if (py > maxY) maxY = py;
              }
            }
          }

          const outSize = 280;
          const outCanvas = document.createElement('canvas');
          outCanvas.width = outSize;
          outCanvas.height = outSize;
          const outCtx = outCanvas.getContext('2d');
          if (!outCtx || maxX <= minX || maxY <= minY) {
            frames.push(subCanvas.toDataURL('image/png'));
            continue;
          }

          const trimW = maxX - minX + 1;
          const trimH = maxY - minY + 1;
          const pad = 10;
          const avail = outSize - pad * 2;
          const scale = Math.min(avail / trimW, avail / trimH);
          const drawW = Math.round(trimW * scale);
          const drawH = Math.round(trimH * scale);
          const dx = Math.round((outSize - drawW) / 2);
          const dy = Math.round((outSize - drawH) / 2);

          outCtx.drawImage(
            subCanvas,
            minX,
            minY,
            trimW,
            trimH,
            dx,
            dy,
            drawW,
            drawH
          );
          frames.push(outCanvas.toDataURL('image/png'));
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
