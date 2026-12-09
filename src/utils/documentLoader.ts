import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { LoadedSource } from '../types/photo';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Preserve full native resolution for uploaded images (only guard extreme >12000px canvases)
const MAX_CANVAS_EDGE = 12000;

function drawImageToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const scale = Math.min(1, MAX_CANVAS_EDGE / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('브라우저 캔버스 컨텍스트를 초기화할 수 없습니다.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

export async function loadImageFile(file: File): Promise<LoadedSource> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다. 손상되지 않은 JPG/PNG 파일인지 확인하세요.'));
      el.src = objectUrl;
    });

    const canvas = drawImageToCanvas(img);
    return {
      fileName: file.name,
      fileType: 'image',
      canvas,
      width: canvas.width,
      height: canvas.height,
      pageCount: 1,
      currentPage: 1,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function renderPdfPageToCanvas(
  pdfData: ArrayBuffer,
  pageNumber: number,
): Promise<{ canvas: HTMLCanvasElement; pageCount: number }> {
  // Clone buffer because pdf.js transfers/detaches ArrayBuffer to worker
  const cloned = pdfData.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(cloned) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const safePage = Math.min(Math.max(1, pageNumber), pageCount);
  const page = await pdf.getPage(safePage);

  const baseViewport = page.getViewport({ scale: 1 });
  // Render scanned PDFs at ultra-high resolution (~5000px long edge, ~450-600 DPI for A4)
  const desiredScale = Math.min(6.0, Math.max(2.5, 5000 / Math.max(baseViewport.width, baseViewport.height)));
  const viewport = page.getViewport({ scale: desiredScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PDF 렌더링용 캔버스를 생성할 수 없습니다.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  }).promise;

  await loadingTask.destroy();
  return { canvas, pageCount };
}

export async function loadPdfFile(file: File, pageNumber = 1): Promise<LoadedSource> {
  const buffer = await file.arrayBuffer();
  const { canvas, pageCount } = await renderPdfPageToCanvas(buffer, pageNumber);
  return {
    fileName: file.name,
    fileType: 'pdf',
    canvas,
    width: canvas.width,
    height: canvas.height,
    pageCount,
    currentPage: Math.min(Math.max(1, pageNumber), pageCount),
    pdfData: buffer,
  };
}

export async function loadUploadedFile(file: File): Promise<LoadedSource> {
  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp');

  if (isPdf) {
    return loadPdfFile(file, 1);
  }
  if (isImage) {
    return loadImageFile(file);
  }
  throw new Error('지원하지 않는 파일 형식입니다. JPG, PNG 또는 스캔 PDF 파일을 올려주세요.');
}

/**
 * Generates a realistic synthetic A4 scanned sheet with 2 passport photo cuts
 * (slightly tilted & slightly dull scan tone) so users can test the workflow instantly.
 */
export function createSampleScanSource(): LoadedSource {
  const width = 1240;
  const height = 1754; // A4 ratio
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('샘플 캔버스를 생성할 수 없습니다.');

  // Slight off-white A4 scanner bed background
  ctx.fillStyle = '#F2F3F5';
  ctx.fillRect(0, 0, width, height);

  // Subtle scanner vignette along outer edges
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(200,205,212,0.22)');
  grad.addColorStop(0.03, 'rgba(255,255,255,0)');
  grad.addColorStop(0.97, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(195,200,208,0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const drawPortraitCut = (cx: number, cy: number, w: number, h: number, angleDeg: number, jacketColor: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);

    // Subtle paper drop shadow around cut photo
    ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;

    // Photo paper background (slightly dull scanned white)
    ctx.fillStyle = '#E8ECF2';
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Reset shadow and clip inside photo frame
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();

    // Subtle backdrop gradient inside photo
    const bgGrad = ctx.createRadialGradient(0, -h * 0.12, w * 0.08, 0, 0, h * 0.65);
    bgGrad.addColorStop(0, '#EEF2F7');
    bgGrad.addColorStop(1, '#DCE2EB');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Shoulders & suit jacket
    ctx.fillStyle = jacketColor;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.52, w * 0.44, h * 0.28, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // White collar shirt
    ctx.fillStyle = '#EDF0F4';
    ctx.beginPath();
    ctx.moveTo(-w * 0.14, h * 0.25);
    ctx.lineTo(0, h * 0.44);
    ctx.lineTo(w * 0.14, h * 0.25);
    ctx.closePath();
    ctx.fill();

    // Neck
    ctx.fillStyle = '#D9B193';
    ctx.fillRect(-w * 0.09, h * 0.13, w * 0.18, h * 0.16);

    // Hair back
    ctx.fillStyle = '#2B292D';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.1, w * 0.255, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = '#DCBA9E';
    ctx.beginPath();
    ctx.ellipse(-w * 0.215, -h * 0.04, w * 0.035, h * 0.055, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.215, -h * 0.04, w * 0.035, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face oval (head height ~73% of photo height)
    ctx.fillStyle = '#E3C3A8';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.045, w * 0.21, h * 0.215, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair bangs / top
    ctx.fillStyle = '#262428';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.205, w * 0.22, h * 0.105, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Eyebrows
    ctx.strokeStyle = '#332E30';
    ctx.lineWidth = Math.max(2, w * 0.015);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.125, -h * 0.105);
    ctx.quadraticCurveTo(-w * 0.08, -h * 0.12, -w * 0.035, -h * 0.105);
    ctx.moveTo(w * 0.035, -h * 0.105);
    ctx.quadraticCurveTo(w * 0.08, -h * 0.12, w * 0.125, -h * 0.105);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#242124';
    ctx.beginPath();
    ctx.ellipse(-w * 0.08, -h * 0.068, w * 0.024, h * 0.014, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.08, -h * 0.068, w * 0.024, h * 0.014, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nose shadow
    ctx.strokeStyle = '#C49F84';
    ctx.lineWidth = Math.max(1.5, w * 0.009);
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.055);
    ctx.lineTo(-w * 0.012, h * 0.015);
    ctx.lineTo(w * 0.012, h * 0.022);
    ctx.stroke();

    // Neutral mouth
    ctx.strokeStyle = '#B8786C';
    ctx.lineWidth = Math.max(2, w * 0.013);
    ctx.beginPath();
    ctx.moveTo(-w * 0.058, h * 0.072);
    ctx.quadraticCurveTo(0, h * 0.082, w * 0.058, h * 0.072);
    ctx.stroke();

    // Faint cut border
    ctx.strokeStyle = 'rgba(130, 140, 155, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);

    ctx.restore();
  };

  // Two passport cuts on A4 scan sheet
  drawPortraitCut(370, 520, 350, 450, -2.1, '#253349');
  drawPortraitCut(840, 540, 350, 450, 1.4, '#363C47');

  return {
    fileName: '샘플_여권사진_A4스캔.jpg',
    fileType: 'sample',
    canvas,
    width,
    height,
    pageCount: 1,
    currentPage: 1,
  };
}
