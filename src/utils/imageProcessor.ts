import type {
  ColorAdjustments,
  CropRect,
  ExportFormat,
  ExportResult,
  ResolutionMode,
} from '../types/photo';

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Computes output pixel dimensions based on resolution mode:
 * - 'original': keeps native cropped pixel resolution (1:1)
 * - 'upscale2x': 2x Catmull-Rom bicubic upscale (capped at 1400px width) to smooth pixelation
 * - 'preset': exact target preset dimensions
 */
export function resolveOutputDimensions(
  sourceWidth: number,
  sourceHeight: number,
  crop: CropRect,
  presetWidth: number,
  presetHeight: number,
  mode: ResolutionMode,
): { width: number; height: number; nativeWidth: number; nativeHeight: number; isUpscaled: boolean } {
  const nativeW = Math.max(1, Math.round(crop.width * sourceWidth));
  const nativeH = Math.max(1, Math.round(crop.height * sourceHeight));
  const aspect = presetWidth / presetHeight;

  if (mode === 'original') {
    const height = Math.max(1, Math.round(nativeW / aspect));
    return {
      width: nativeW,
      height,
      nativeWidth: nativeW,
      nativeHeight: nativeH,
      isUpscaled: false,
    };
  }

  if (mode === 'upscale2x') {
    const targetW = Math.min(1400, Math.max(nativeW, nativeW * 2));
    const targetH = Math.max(1, Math.round(targetW / aspect));
    return {
      width: targetW,
      height: targetH,
      nativeWidth: nativeW,
      nativeHeight: nativeH,
      isUpscaled: false,
    };
  }

  return {
    width: presetWidth,
    height: presetHeight,
    nativeWidth: nativeW,
    nativeHeight: nativeH,
    isUpscaled: nativeW < presetWidth * 0.92 || nativeH < presetHeight * 0.92,
  };
}

/** Catmull-Rom cubic interpolation weight */
function catmullRomWeight(t: number): number {
  const a = Math.abs(t);
  if (a <= 1) return 1.5 * a * a * a - 2.5 * a * a + 1;
  if (a < 2) return -0.5 * a * a * a + 2.5 * a * a - 4 * a + 2;
  return 0;
}

/**
 * Separable 2-pass Catmull-Rom Bicubic resampler.
 * Produces significantly cleaner, less blocky edges than browser bilinear drawImage when upscaling.
 */
function bicubicResizeCanvas(
  srcCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
): HTMLCanvasElement {
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  if (srcW === targetW && srcH === targetH) return srcCanvas;

  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return srcCanvas;
  const srcData = sctx.getImageData(0, 0, srcW, srcH).data;

  // Pass 1: Horizontal (srcW x srcH -> targetW x srcH)
  const tmp = new Float32Array(targetW * srcH * 4);
  const scaleX = srcW / targetW;

  for (let x = 0; x < targetW; x++) {
    const gx = (x + 0.5) * scaleX - 0.5;
    const ix = Math.floor(gx);
    const fx = gx - ix;
    const w0 = catmullRomWeight(fx + 1);
    const w1 = catmullRomWeight(fx);
    const w2 = catmullRomWeight(fx - 1);
    const w3 = catmullRomWeight(fx - 2);

    const x0 = Math.max(0, Math.min(srcW - 1, ix - 1));
    const x1 = Math.max(0, Math.min(srcW - 1, ix));
    const x2 = Math.max(0, Math.min(srcW - 1, ix + 1));
    const x3 = Math.max(0, Math.min(srcW - 1, ix + 2));

    for (let y = 0; y < srcH; y++) {
      const rowSrc = y * srcW;
      const i0 = (rowSrc + x0) * 4;
      const i1 = (rowSrc + x1) * 4;
      const i2 = (rowSrc + x2) * 4;
      const i3 = (rowSrc + x3) * 4;
      const dst = (y * targetW + x) * 4;

      tmp[dst] = srcData[i0] * w0 + srcData[i1] * w1 + srcData[i2] * w2 + srcData[i3] * w3;
      tmp[dst + 1] = srcData[i0 + 1] * w0 + srcData[i1 + 1] * w1 + srcData[i2 + 1] * w2 + srcData[i3 + 1] * w3;
      tmp[dst + 2] = srcData[i0 + 2] * w0 + srcData[i1 + 2] * w1 + srcData[i2 + 2] * w2 + srcData[i3 + 2] * w3;
      tmp[dst + 3] = 255;
    }
  }

  // Pass 2: Vertical (targetW x srcH -> targetW x targetH)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const octx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!octx) return srcCanvas;
  const outImg = octx.createImageData(targetW, targetH);
  const outData = outImg.data;
  const scaleY = srcH / targetH;

  for (let y = 0; y < targetH; y++) {
    const gy = (y + 0.5) * scaleY - 0.5;
    const iy = Math.floor(gy);
    const fy = gy - iy;
    const w0 = catmullRomWeight(fy + 1);
    const w1 = catmullRomWeight(fy);
    const w2 = catmullRomWeight(fy - 1);
    const w3 = catmullRomWeight(fy - 2);

    const y0 = Math.max(0, Math.min(srcH - 1, iy - 1)) * targetW;
    const y1 = Math.max(0, Math.min(srcH - 1, iy)) * targetW;
    const y2 = Math.max(0, Math.min(srcH - 1, iy + 1)) * targetW;
    const y3 = Math.max(0, Math.min(srcH - 1, iy + 2)) * targetW;
    const dstRow = y * targetW;

    for (let x = 0; x < targetW; x++) {
      const i0 = (y0 + x) * 4;
      const i1 = (y1 + x) * 4;
      const i2 = (y2 + x) * 4;
      const i3 = (y3 + x) * 4;
      const dst = (dstRow + x) * 4;

      outData[dst] = clampByte(tmp[i0] * w0 + tmp[i1] * w1 + tmp[i2] * w2 + tmp[i3] * w3);
      outData[dst + 1] = clampByte(tmp[i0 + 1] * w0 + tmp[i1 + 1] * w1 + tmp[i2 + 1] * w2 + tmp[i3 + 1] * w3);
      outData[dst + 2] = clampByte(tmp[i0 + 2] * w0 + tmp[i1 + 2] * w1 + tmp[i2 + 2] * w2 + tmp[i3 + 2] * w3);
      outData[dst + 3] = 255;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Thresholded Unsharp Mask (5-tap separable Gaussian [1,4,6,4,1]/16)
 * Enhances facial/edge crispness without amplifying paper background noise.
 */
function applyUnsharpMask(imgData: ImageData, sharpness: number): void {
  if (sharpness <= 0) return;
  const { width: w, height: h, data } = imgData;
  const amount = (sharpness / 100) * 1.15;
  const threshold = 4;

  const tmp = new Float32Array(w * h * 3);
  const blur = new Float32Array(w * h * 3);

  // Horizontal Gaussian pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const xm2 = Math.max(0, x - 2);
      const xm1 = Math.max(0, x - 1);
      const xp1 = Math.min(w - 1, x + 1);
      const xp2 = Math.min(w - 1, x + 2);

      const i0 = (row + xm2) * 4;
      const i1 = (row + xm1) * 4;
      const i2 = (row + x) * 4;
      const i3 = (row + xp1) * 4;
      const i4 = (row + xp2) * 4;
      const d = (row + x) * 3;

      tmp[d] = (data[i0] + 4 * data[i1] + 6 * data[i2] + 4 * data[i3] + data[i4]) * 0.0625;
      tmp[d + 1] = (data[i0 + 1] + 4 * data[i1 + 1] + 6 * data[i2 + 1] + 4 * data[i3 + 1] + data[i4 + 1]) * 0.0625;
      tmp[d + 2] = (data[i0 + 2] + 4 * data[i1 + 2] + 6 * data[i2 + 2] + 4 * data[i3 + 2] + data[i4 + 2]) * 0.0625;
    }
  }

  // Vertical Gaussian pass
  for (let y = 0; y < h; y++) {
    const ym2 = Math.max(0, y - 2) * w;
    const ym1 = Math.max(0, y - 1) * w;
    const y0 = y * w;
    const yp1 = Math.min(h - 1, y + 1) * w;
    const yp2 = Math.min(h - 1, y + 2) * w;

    for (let x = 0; x < w; x++) {
      const i0 = (ym2 + x) * 3;
      const i1 = (ym1 + x) * 3;
      const i2 = (y0 + x) * 3;
      const i3 = (yp1 + x) * 3;
      const i4 = (yp2 + x) * 3;
      const d = (y0 + x) * 3;

      blur[d] = (tmp[i0] + 4 * tmp[i1] + 6 * tmp[i2] + 4 * tmp[i3] + tmp[i4]) * 0.0625;
      blur[d + 1] = (tmp[i0 + 1] + 4 * tmp[i1 + 1] + 6 * tmp[i2 + 1] + 4 * tmp[i3 + 1] + tmp[i4 + 1]) * 0.0625;
      blur[d + 2] = (tmp[i0 + 2] + 4 * tmp[i1 + 2] + 6 * tmp[i2 + 2] + 4 * tmp[i3 + 2] + tmp[i4 + 2]) * 0.0625;
    }
  }

  // Blend sharpened detail with noise threshold
  for (let i = 0, b = 0; i < data.length; i += 4, b += 3) {
    const dr = data[i] - blur[b];
    const dg = data[i + 1] - blur[b + 1];
    const db = data[i + 2] - blur[b + 2];

    if (Math.abs(dr) > threshold) data[i] = clampByte(data[i] + dr * amount);
    if (Math.abs(dg) > threshold) data[i + 1] = clampByte(data[i + 1] + dg * amount);
    if (Math.abs(db) > threshold) data[i + 2] = clampByte(data[i + 2] + db * amount);
  }
}

/**
 * High-quality multi-step 2x downsampling to avoid aliasing/blur when shrinking high-res scans.
 */
function downscaleCanvasStepwise(
  src: HTMLCanvasElement,
  targetW: number,
  targetH: number,
): HTMLCanvasElement {
  let cur = src;
  while (cur.width > targetW * 1.9 && cur.height > targetH * 1.9) {
    const next = document.createElement('canvas');
    next.width = Math.max(targetW, Math.round(cur.width / 2));
    next.height = Math.max(targetH, Math.round(cur.height / 2));
    const nctx = next.getContext('2d');
    if (!nctx) break;
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
  }

  if (cur.width === targetW && cur.height === targetH) {
    return cur;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetW;
  finalCanvas.height = targetH;
  const fctx = finalCanvas.getContext('2d', { willReadFrequently: true });
  if (!fctx) return cur;
  fctx.imageSmoothingEnabled = true;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(cur, 0, 0, targetW, targetH);
  return finalCanvas;
}

/**
 * Renders the cropped, rotated, and color-adjusted photo onto an offscreen canvas
 * at exact target pixel dimensions while preserving maximum sharpness.
 */
export function renderCroppedPhoto(
  sourceCanvas: HTMLCanvasElement,
  crop: CropRect,
  rotationDeg: number,
  adjustments: ColorAdjustments,
  targetWidth: number,
  targetHeight: number,
): HTMLCanvasElement {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const cropPxX = crop.x * srcW;
  const cropPxY = crop.y * srcH;
  const cropPxW = Math.max(1, crop.width * srcW);
  const cropPxH = Math.max(1, crop.height * srcH);

  const cropCenterX = cropPxX + cropPxW / 2;
  const cropCenterY = cropPxY + cropPxH / 2;

  // Step 1: Extract at native crop resolution first (1:1 pixel fidelity, no premature blur)
  const nativeW = Math.max(1, Math.round(cropPxW));
  const nativeH = Math.max(1, Math.round(cropPxH));
  const needsStepwiseDownscale = nativeW > targetWidth * 1.9 && nativeH > targetHeight * 1.9;
  const needsBicubicUpscale = targetWidth > nativeW * 1.08 || targetHeight > nativeH * 1.08;

  const workW = needsStepwiseDownscale || needsBicubicUpscale ? nativeW : targetWidth;
  const workH = needsStepwiseDownscale || needsBicubicUpscale ? nativeH : targetHeight;

  const work = document.createElement('canvas');
  work.width = workW;
  work.height = workH;

  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('출력 캔버스를 생성할 수 없습니다.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, workW, workH);

  const scaleX = workW / cropPxW;
  const scaleY = workH / cropPxH;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.translate(workW / 2, workH / 2);
  ctx.scale(scaleX, scaleY);
  if (rotationDeg !== 0) {
    ctx.rotate((rotationDeg * Math.PI) / 180);
  }
  ctx.translate(-cropCenterX, -cropCenterY);
  ctx.drawImage(sourceCanvas, 0, 0);
  ctx.restore();

  let out: HTMLCanvasElement = work;
  if (needsStepwiseDownscale) {
    out = downscaleCanvasStepwise(work, targetWidth, targetHeight);
  } else if (needsBicubicUpscale) {
    out = bicubicResizeCanvas(work, targetWidth, targetHeight);
  }

  // Apply browser-consistent pixel adjustments & sharpening on final canvas
  const hasColorAdjustments =
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 0 ||
    adjustments.warmth !== 0;

  if (hasColorAdjustments || adjustments.sharpness > 0) {
    const outCtx = out.getContext('2d', { willReadFrequently: true });
    if (outCtx) {
      const imgData = outCtx.getImageData(0, 0, out.width, out.height);
      if (hasColorAdjustments) {
        applyColorAdjustments(imgData.data, adjustments);
      }
      if (adjustments.sharpness > 0) {
        applyUnsharpMask(imgData, adjustments.sharpness);
      }
      outCtx.putImageData(imgData, 0, 0);
    }
  }

  return out;
}

function applyColorAdjustments(data: Uint8ClampedArray, adj: ColorAdjustments): void {
  const brightnessOffset = adj.brightness * 1.9; // -76..+76
  const contrastFactor = Math.pow((adj.contrast + 100) / 100, 1.35);
  const satFactor = 1 + adj.saturation / 100;
  const warmthShift = adj.warmth * 0.75; // +warm adds R, reduces B

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // Brightness + Contrast
    r = (r - 128) * contrastFactor + 128 + brightnessOffset;
    g = (g - 128) * contrastFactor + 128 + brightnessOffset;
    b = (b - 128) * contrastFactor + 128 + brightnessOffset;

    // Warmth (gentle white-balance shift)
    if (warmthShift !== 0) {
      r += warmthShift;
      b -= warmthShift;
    }

    // Saturation
    if (satFactor !== 1) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }
}

/**
 * Computes conservative, passport-regulation-safe tone corrections
 * to fix dull/grayish flatbed scanner output without over-processing skin tones.
 */
export function computeAutoEnhance(
  sourceCanvas: HTMLCanvasElement,
  crop: CropRect,
  rotationDeg: number,
): ColorAdjustments {
  const sample = renderCroppedPhoto(
    sourceCanvas,
    crop,
    rotationDeg,
    { brightness: 0, contrast: 0, saturation: 0, warmth: 0, sharpness: 0 },
    160,
    200,
  );
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { brightness: 6, contrast: 8, saturation: 4, warmth: 0, sharpness: 25 };

  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  const hist = new Uint32Array(256);
  let rSum = 0;
  let bSum = 0;
  let highCount = 0;
  const total = sample.width * sample.height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
    hist[lum]++;
    if (lum > 180) {
      rSum += r;
      bSum += b;
      highCount++;
    }
  }

  let acc = 0;
  let p5 = 0;
  let p95 = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * 0.05 && p5 === 0) p5 = v;
    if (acc >= total * 0.95) {
      p95 = v;
      break;
    }
  }

  // Lift dull white highlights toward ~244, boost modest contrast if dynamic range is compressed
  const whiteGap = Math.max(0, 244 - p95);
  const brightness = Math.min(18, Math.max(-8, Math.round(whiteGap * 0.42)));
  const range = Math.max(40, p95 - p5);
  const contrast = Math.min(18, Math.max(0, Math.round((210 - range) * 0.14)));

  // Gentle white-balance correction if highlights have blue/yellow cast
  let warmth = 0;
  if (highCount > 40) {
    const avgDiff = (bSum - rSum) / highCount; // positive = bluish scan
    warmth = Math.min(10, Math.max(-10, Math.round(avgDiff * 0.35)));
  }

  return {
    brightness,
    contrast,
    saturation: 5,
    warmth,
    sharpness: 25,
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, format: ExportFormat, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('이미지 파일 인코딩에 실패했습니다.'));
      },
      format,
      quality,
    );
  });
}

/**
 * Exports canvas as JPG or PNG. When format is JPEG and maxFileSizeKB is provided
 * with autoFit enabled, binary-searches JPEG quality for highest visual fidelity within limit.
 */
export async function exportOptimizedPhoto(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  maxFileSizeKB: number | null,
  autoFitSize = true,
): Promise<ExportResult> {
  const maxBytes = maxFileSizeKB ? maxFileSizeKB * 1024 : null;

  if (format === 'image/png') {
    const blob = await canvasToBlob(canvas, 'image/png');
    const sizeKB = Number((blob.size / 1024).toFixed(1));
    return {
      blob,
      url: URL.createObjectURL(blob),
      sizeBytes: blob.size,
      sizeKB,
      quality: 1,
      width: canvas.width,
      height: canvas.height,
      format,
      withinLimit: maxBytes ? blob.size <= maxBytes : true,
    };
  }

  // JPEG: start at near-lossless 0.96 quality for crisp output
  let bestQuality = 0.96;
  let bestBlob = await canvasToBlob(canvas, 'image/jpeg', bestQuality);

  if (autoFitSize && maxBytes && bestBlob.size > maxBytes) {
    let low = 0.45;
    let high = 0.93;
    let candidateBlob = await canvasToBlob(canvas, 'image/jpeg', low);
    let candidateQuality = low;

    for (let step = 0; step < 7; step++) {
      const mid = Number(((low + high) / 2).toFixed(3));
      const midBlob = await canvasToBlob(canvas, 'image/jpeg', mid);
      if (midBlob.size <= maxBytes) {
        candidateBlob = midBlob;
        candidateQuality = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    bestBlob = candidateBlob;
    bestQuality = candidateQuality;
  }

  const sizeKB = Number((bestBlob.size / 1024).toFixed(1));
  return {
    blob: bestBlob,
    url: URL.createObjectURL(bestBlob),
    sizeBytes: bestBlob.size,
    sizeKB,
    quality: bestQuality,
    width: canvas.width,
    height: canvas.height,
    format,
    withinLimit: maxBytes ? bestBlob.size <= maxBytes : true,
  };
}
