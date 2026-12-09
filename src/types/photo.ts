export type PresetId = 'passport-kr' | 'half-card' | 'visa-us' | 'id-card';

export interface PhotoPreset {
  id: PresetId;
  name: string;
  shortName: string;
  sizeCm: string;
  widthPx: number;
  heightPx: number;
  aspectRatio: number; // width / height
  maxFileSizeKB: number | null;
  recommendedFormat: ExportFormat;
  showPassportGuide: boolean;
  description: string;
  guideSpecText?: string;
}

export interface CropRect {
  /** Normalized 0..1 coordinates relative to source canvas */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedRegion {
  id: string;
  label: string;
  /** Raw detected bounding box in normalized 0..1 coordinates */
  rawBox: CropRect;
  /** Estimated straightening rotation in degrees (-15..+15) */
  suggestedRotationDeg: number;
  /** Confidence score 0..1 */
  confidence: number;
  /** Whether the entire image appeared to be an already-cropped photo */
  isFullImage?: boolean;
}

export type ResolutionMode = 'original' | 'upscale2x' | 'preset';

export interface ColorAdjustments {
  brightness: number; // -40 to +40
  contrast: number;   // -40 to +40
  saturation: number; // -40 to +40
  warmth: number;     // -30 to +30
  sharpness: number;  // 0 to 100
}

export type ExportFormat = 'image/jpeg' | 'image/png';

export interface ExportResult {
  blob: Blob;
  url: string;
  sizeBytes: number;
  sizeKB: number;
  quality: number; // 0..1 (1 for PNG)
  width: number;
  height: number;
  format: ExportFormat;
  withinLimit: boolean;
}

export interface LoadedSource {
  fileName: string;
  fileType: 'image' | 'pdf' | 'sample';
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  pageCount: number;
  currentPage: number;
  pdfData?: ArrayBuffer;
}
