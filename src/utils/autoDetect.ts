import type { CropRect, DetectedRegion } from '../types/photo';

const ANALYSIS_MAX_DIM = 560;

function median(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Fits a raw bounding box to a target aspect ratio (width/height),
 * trimming a tiny edge margin (default 1.5%) to remove rough scan borders.
 */
export function fitBoxToAspectRatio(
  rawBox: CropRect,
  imageWidth: number,
  imageHeight: number,
  targetAspectRatio: number,
  inwardTrim = 0.015,
): CropRect {
  const trimX = rawBox.width * inwardTrim;
  const trimY = rawBox.height * inwardTrim;
  const boxW = Math.max(0.05, rawBox.width - trimX * 2);
  const boxH = Math.max(0.05, rawBox.height - trimY * 2);
  const cx = rawBox.x + rawBox.width / 2;
  const cy = rawBox.y + rawBox.height / 2;

  // Convert normalized box to pixel dimensions to apply exact aspect ratio
  const pxW = boxW * imageWidth;
  const pxH = boxH * imageHeight;
  const currentRatio = pxW / pxH;

  let fittedPxW = pxW;
  let fittedPxH = pxH;

  if (currentRatio > targetAspectRatio) {
    // Raw box is wider than target -> fit height, trim width
    fittedPxW = pxH * targetAspectRatio;
  } else {
    // Raw box is taller than target -> fit width, trim height
    fittedPxH = pxW / targetAspectRatio;
  }

  let normW = Math.min(1, fittedPxW / imageWidth);
  let normH = Math.min(1, fittedPxH / imageHeight);

  // If clamped by image boundary, recompute maintaining exact aspect ratio
  const imgAspect = imageWidth / imageHeight;
  if (normW / normH * imgAspect > targetAspectRatio + 0.001) {
    normW = (normH * targetAspectRatio) / imgAspect;
  } else if (normW / normH * imgAspect < targetAspectRatio - 0.001) {
    normH = (normW * imgAspect) / targetAspectRatio;
  }

  const x = Math.min(Math.max(0, cx - normW / 2), 1 - normW);
  const y = Math.min(Math.max(0, cy - normH / 2), 1 - normH);

  return { x, y, width: normW, height: normH };
}

/**
 * Detects one or more photo regions inside a scanned A4/paper canvas.
 * Uses border-estimated paper color distance + gradient edges + morphological closing
 * + connected component analysis, running 100% locally in < 60ms.
 */
export function detectPhotoRegions(sourceCanvas: HTMLCanvasElement): DetectedRegion[] {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  const scale = Math.min(1, ANALYSIS_MAX_DIM / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [fallbackFullRegion()];

  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // 1. Estimate scanner paper color from outer 2.5% border pixels
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  const marginX = Math.max(2, Math.floor(w * 0.025));
  const marginY = Math.max(2, Math.floor(h * 0.025));

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x < marginX || x >= w - marginX || y < marginY || y >= h - marginY) {
        const idx = (y * w + x) * 4;
        borderR.push(data[idx]);
        borderG.push(data[idx + 1]);
        borderB.push(data[idx + 2]);
      }
    }
  }

  const bgR = median(borderR);
  const bgG = median(borderG);
  const bgB = median(borderB);

  // Estimate noise floor of paper background
  let distSum = 0;
  for (let i = 0; i < borderR.length; i++) {
    const dr = borderR[i] - bgR;
    const dg = borderG[i] - bgG;
    const db = borderB[i] - bgB;
    distSum += Math.sqrt(dr * dr + dg * dg + db * db);
  }
  const avgPaperNoise = borderR.length > 0 ? distSum / borderR.length : 6;
  const colorThreshold = Math.min(48, Math.max(18, avgPaperNoise * 2.8 + 10));

  // Grayscale array for fast gradient edge check (catches white photo cut borders)
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }

  // 2. Build foreground mask (ignore 1.5% outer scanner bed rim shadow)
  const rimX = Math.max(2, Math.floor(w * 0.015));
  const rimY = Math.max(2, Math.floor(h * 0.015));
  const mask = new Uint8Array(w * h);

  for (let y = rimY; y < h - rimY; y++) {
    for (let x = rimX; x < w - rimX; x++) {
      const i = y * w + x;
      const p = i * 4;
      const dr = data[p] - bgR;
      const dg = data[p + 1] - bgG;
      const db = data[p + 2] - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      if (dist > colorThreshold) {
        mask[i] = 1;
        continue;
      }

      // Edge magnitude check for faint photo-paper border
      const gx = Math.abs(gray[i + 1] - gray[i - 1]);
      const gy = Math.abs(gray[i + w] - gray[i - w]);
      if (gx + gy > 24) {
        mask[i] = 1;
      }
    }
  }

  // 3. Morphological closing (dilate r=3 then erode r=2) to fill internal white areas
  const closed = morphErode(morphDilate(mask, w, h, 3), w, h, 2);

  // 4. Connected component labeling (BFS)
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const pageArea = w * h;

  interface Component {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixelCount: number;
    boxArea: number;
  }

  const components: Component[] = [];

  for (let y = rimY; y < h - rimY; y++) {
    for (let x = rimX; x < w - rimX; x++) {
      const start = y * w + x;
      if (!closed[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        count++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 4-connected neighbors
        if (cx > 0) {
          const n = cur - 1;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx < w - 1) {
          const n = cur + 1;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - w;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy < h - 1) {
          const n = cur + w;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const boxArea = bw * bh;

      // Filter out dust, tiny text, or thin scanner streaks
      const areaRatio = boxArea / pageArea;
      const aspect = bw / bh;
      const fillRatio = count / boxArea;

      if (
        areaRatio >= 0.015 &&
        bw >= w * 0.08 &&
        bh >= h * 0.08 &&
        aspect >= 0.35 &&
        aspect <= 2.4 &&
        fillRatio >= 0.25
      ) {
        components.push({ minX, minY, maxX, maxY, pixelCount: count, boxArea });
      }
    }
  }

  // If no valid regions found, or one region covers almost the entire image (already cropped photo)
  if (components.length === 0) {
    return [fallbackFullRegion()];
  }

  const largestRatio = Math.max(...components.map((c) => c.boxArea / pageArea));
  if (components.length === 1 && largestRatio > 0.82) {
    return [fallbackFullRegion()];
  }

  // Merge overlapping/nested components (e.g. disconnected head + shoulders)
  const merged = mergeNearbyComponents(components, w, h);

  // Keep up to 12 most prominent regions, ordered top-to-bottom then left-to-right
  const significant = merged
    .filter((c) => c.boxArea / pageArea >= 0.02)
    .sort((a, b) => b.boxArea - a.boxArea)
    .slice(0, 12)
    .sort((a, b) => {
      const rowDiff = Math.abs(a.minY - b.minY);
      if (rowDiff < h * 0.08) return a.minX - b.minX;
      return a.minY - b.minY;
    });

  if (significant.length === 0) {
    return [fallbackFullRegion()];
  }

  return significant.map((c, idx) => {
    const { rotationDeg, fittedBox } = estimateRegionSkewAndBox(closed, w, h, c);
    const fill = Math.min(1, c.pixelCount / c.boxArea);
    return {
      id: `region-${idx + 1}`,
      label: significant.length === 1 ? '자동 인식 사진' : `사진 ${idx + 1}`,
      rawBox: fittedBox,
      suggestedRotationDeg: rotationDeg,
      confidence: Number((0.6 + fill * 0.38).toFixed(2)),
    };
  });
}

/**
 * Estimates the straightening rotation angle (-15..+15 deg) for a detected photo cut
 * by finding the rotation that minimizes the bounding-box area of its foreground boundary pixels.
 */
function estimateRegionSkewAndBox(
  mask: Uint8Array,
  w: number,
  h: number,
  comp: { minX: number; minY: number; maxX: number; maxY: number },
): { rotationDeg: number; fittedBox: CropRect } {
  const cx = (comp.minX + comp.maxX) / 2;
  const cy = (comp.minY + comp.maxY) / 2;

  // Collect boundary pixels of the component (fast & accurate for rectangular cuts)
  const ptsX: number[] = [];
  const ptsY: number[] = [];
  for (let y = comp.minY; y <= comp.maxY; y++) {
    const row = y * w;
    for (let x = comp.minX; x <= comp.maxX; x++) {
      const idx = row + x;
      if (!mask[idx]) continue;
      const isEdge =
        x === comp.minX ||
        x === comp.maxX ||
        y === comp.minY ||
        y === comp.maxY ||
        !mask[idx - 1] ||
        !mask[idx + 1] ||
        !mask[idx - w] ||
        !mask[idx + w];
      if (isEdge) {
        ptsX.push(x - cx);
        ptsY.push(y - cy);
      }
    }
  }

  const fallbackBox: CropRect = {
    x: comp.minX / w,
    y: comp.minY / h,
    width: (comp.maxX - comp.minX + 1) / w,
    height: (comp.maxY - comp.minY + 1) / h,
  };

  if (ptsX.length < 20) {
    return { rotationDeg: 0, fittedBox: fallbackBox };
  }

  const evalAngle = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minRx = Infinity;
    let maxRx = -Infinity;
    let minRy = Infinity;
    let maxRy = -Infinity;
    for (let i = 0; i < ptsX.length; i++) {
      const rx = ptsX[i] * cos - ptsY[i] * sin;
      const ry = ptsX[i] * sin + ptsY[i] * cos;
      if (rx < minRx) minRx = rx;
      if (rx > maxRx) maxRx = rx;
      if (ry < minRy) minRy = ry;
      if (ry > maxRy) maxRy = ry;
    }
    const rw = maxRx - minRx + 1;
    const rh = maxRy - minRy + 1;
    return { area: rw * rh, rw, rh, midRx: (minRx + maxRx) / 2, midRy: (minRy + maxRy) / 2 };
  };

  // Coarse search: -15..+15 in 0.5 deg steps
  const zeroEval = evalAngle(0);
  let bestDeg = 0;
  let bestEval = zeroEval;

  for (let deg = -15; deg <= 15; deg += 0.5) {
    const res = evalAngle(deg);
    if (res.area < bestEval.area) {
      bestEval = res;
      bestDeg = deg;
    }
  }

  // Fine search around bestDeg in 0.1 deg steps
  const fineStart = Math.max(-15, bestDeg - 0.5);
  const fineEnd = Math.min(15, bestDeg + 0.5);
  for (let deg = fineStart; deg <= fineEnd + 0.001; deg += 0.1) {
    const rounded = Math.round(deg * 10) / 10;
    const res = evalAngle(rounded);
    if (res.area < bestEval.area) {
      bestEval = res;
      bestDeg = rounded;
    }
  }

  // Only apply skew correction if it meaningfully reduces bounding area (> 1.2%)
  // to avoid jitter on already-straight photos
  if (bestEval.area >= zeroEval.area * 0.988 || Math.abs(bestDeg) < 0.3) {
    return { rotationDeg: 0, fittedBox: fallbackBox };
  }

  // Map rotated center offset back to image coordinates
  const rad = (-bestDeg * Math.PI) / 180;
  const adjCx = cx + (bestEval.midRx * Math.cos(rad) - bestEval.midRy * Math.sin(rad));
  const adjCy = cy + (bestEval.midRx * Math.sin(rad) + bestEval.midRy * Math.cos(rad));

  const fittedBox: CropRect = {
    x: Math.max(0, (adjCx - bestEval.rw / 2) / w),
    y: Math.max(0, (adjCy - bestEval.rh / 2) / h),
    width: Math.min(1, bestEval.rw / w),
    height: Math.min(1, bestEval.rh / h),
  };

  return { rotationDeg: Number(bestDeg.toFixed(1)), fittedBox };
}

function fallbackFullRegion(): DetectedRegion {
  return {
    id: 'region-full',
    label: '전체 영역',
    rawBox: { x: 0, y: 0, width: 1, height: 1 },
    suggestedRotationDeg: 0,
    confidence: 0.5,
    isFullImage: true,
  };
}

function mergeNearbyComponents(
  items: { minX: number; minY: number; maxX: number; maxY: number; pixelCount: number; boxArea: number }[],
  w: number,
  h: number,
) {
  const list = items.map((item) => ({ ...item }));
  const padX = Math.max(2, Math.round(w * 0.008));
  const padY = Math.max(2, Math.round(h * 0.008));

  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlaps =
          a.minX - padX <= b.maxX &&
          a.maxX + padX >= b.minX &&
          a.minY - padY <= b.maxY &&
          a.maxY + padY >= b.minY;

        if (overlaps) {
          a.minX = Math.min(a.minX, b.minX);
          a.minY = Math.min(a.minY, b.minY);
          a.maxX = Math.max(a.maxX, b.maxX);
          a.maxY = Math.max(a.maxY, b.maxY);
          a.pixelCount += b.pixelCount;
          a.boxArea = (a.maxX - a.minX + 1) * (a.maxY - a.minY + 1);
          list.splice(j, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
  return list;
}

function morphDilate(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const start = Math.max(0, x - radius);
      const end = Math.min(w - 1, x + radius);
      for (let k = start; k <= end; k++) {
        if (src[row + k]) {
          tmp[row + x] = 1;
          break;
        }
      }
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    const start = Math.max(0, y - radius);
    const end = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      for (let k = start; k <= end; k++) {
        if (tmp[k * w + x]) {
          out[y * w + x] = 1;
          break;
        }
      }
    }
  }
  return out;
}

function morphErode(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let ok = 1;
      const start = Math.max(0, x - radius);
      const end = Math.min(w - 1, x + radius);
      for (let k = start; k <= end; k++) {
        if (!src[row + k]) {
          ok = 0;
          break;
        }
      }
      tmp[row + x] = ok;
    }
  }

  for (let y = 0; y < h; y++) {
    const start = Math.max(0, y - radius);
    const end = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let ok = 1;
      for (let k = start; k <= end; k++) {
        if (!tmp[k * w + x]) {
          ok = 0;
          break;
        }
      }
      out[y * w + x] = ok;
    }
  }
  return out;
}
