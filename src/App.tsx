import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ShieldCheck, Upload } from 'lucide-react';
import { DEFAULT_ADJUSTMENTS, PRESET_MAP } from './constants/presets';
import type {
  ColorAdjustments,
  CropRect,
  DetectedRegion,
  ExportFormat,
  ExportResult,
  LoadedSource,
  PresetId,
  ResolutionMode,
} from './types/photo';
import {
  createSampleScanSource,
  loadUploadedFile,
  renderPdfPageToCanvas,
} from './utils/documentLoader';
import { detectPhotoRegions, fitBoxToAspectRatio } from './utils/autoDetect';
import {
  computeAutoEnhance,
  exportOptimizedPhoto,
  renderCroppedPhoto,
  resolveOutputDimensions,
} from './utils/imageProcessor';
import { UploadScreen } from './components/UploadScreen';
import { CropStage } from './components/CropStage';
import { EditorSidebar } from './components/EditorSidebar';

function rotateCanvas90(sourceCanvas: HTMLCanvasElement, delta: -90 | 90): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.height;
  out.height = sourceCanvas.width;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((delta * Math.PI) / 180);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  return out;
}

export function App() {
  const [source, setSource] = useState<LoadedSource | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [presetId, setPresetId] = useState<PresetId>('passport-kr');
  const [regions, setRegions] = useState<DetectedRegion[]>([]);
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0.1, y: 0.1, width: 0.5, height: 0.6 });
  const [rotationDeg, setRotationDeg] = useState(0);
  const [adjustments, setAdjustments] = useState<ColorAdjustments>(DEFAULT_ADJUSTMENTS);
  const [showGuide, setShowGuide] = useState(true);

  const [format, setFormat] = useState<ExportFormat>('image/jpeg');
  const [resolutionMode, setResolutionMode] = useState<ResolutionMode>('upscale2x');
  const [autoFitSize, setAutoFitSize] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [nativeDims, setNativeDims] = useState<{ width: number; height: number } | null>(null);
  const [isUpscaled, setIsUpscaled] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [customFileName, setCustomFileName] = useState('');
  const [isFileNameEdited, setIsFileNameEdited] = useState(false);

  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const exportUrlRef = useRef<string | null>(null);
  const preset = PRESET_MAP[presetId];

  const buildDefaultFileName = useCallback(
    (sourceName: string, targetPresetId: PresetId) => {
      const targetPreset = PRESET_MAP[targetPresetId];
      const baseName = sourceName.replace(/\.[^.]+$/, '') || 'photo';
      const cleanPreset = targetPreset.shortName.replace(/\s+/g, '_');
      return `${baseName}_${cleanPreset}`;
    },
    [],
  );

  const applyDetectionToSource = useCallback(
    (loaded: LoadedSource, targetPresetId: PresetId) => {
      const targetPreset = PRESET_MAP[targetPresetId];
      const detected = detectPhotoRegions(loaded.canvas);
      const first = detected[0];
      const initialCrop = fitBoxToAspectRatio(
        first.rawBox,
        loaded.width,
        loaded.height,
        targetPreset.aspectRatio,
        first.isFullImage ? 0 : 0.015,
      );
      const initialRot = first.suggestedRotationDeg ?? 0;
      const autoAdj = computeAutoEnhance(loaded.canvas, initialCrop, initialRot);

      setRegions(detected);
      setActiveRegionId(first.id);
      setCrop(initialCrop);
      setRotationDeg(initialRot);
      setAdjustments(autoAdj);
    },
    [],
  );

  const handleFileSelect = async (file: File) => {
    setError(null);
    setIsLoading(true);
    try {
      const loaded = await loadUploadedFile(file);
      setSource(loaded);
      setCustomFileName(buildDefaultFileName(loaded.fileName, presetId));
      setIsFileNameEdited(false);
      applyDetectionToSource(loaded, presetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '파일을 처리하는 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadSample = () => {
    setError(null);
    const sample = createSampleScanSource();
    setSource(sample);
    setCustomFileName(buildDefaultFileName(sample.fileName, presetId));
    setIsFileNameEdited(false);
    applyDetectionToSource(sample, presetId);
  };

  const handlePdfPageChange = async (nextPage: number) => {
    if (!source || source.fileType !== 'pdf' || !source.pdfData) return;
    setIsPageLoading(true);
    setError(null);
    try {
      const { canvas, pageCount } = await renderPdfPageToCanvas(source.pdfData, nextPage);
      const updated: LoadedSource = {
        ...source,
        canvas,
        width: canvas.width,
        height: canvas.height,
        pageCount,
        currentPage: nextPage,
      };
      setSource(updated);
      applyDetectionToSource(updated, presetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF 페이지를 불러오지 못했습니다.');
    } finally {
      setIsPageLoading(false);
    }
  };

  const handlePresetChange = (nextId: PresetId) => {
    setPresetId(nextId);
    const nextPreset = PRESET_MAP[nextId];
    setShowGuide(nextPreset.showPassportGuide);
    if (!source) return;

    if (!isFileNameEdited) {
      setCustomFileName(buildDefaultFileName(source.fileName, nextId));
    }

    const activeRegion = regions.find((r) => r.id === activeRegionId);
    const baseBox = activeRegion ? activeRegion.rawBox : crop;
    const trim = activeRegion && !activeRegion.isFullImage ? 0.015 : 0;

    const refitted = fitBoxToAspectRatio(
      baseBox,
      source.width,
      source.height,
      nextPreset.aspectRatio,
      trim,
    );
    setCrop(refitted);
  };

  const handleSelectRegion = (region: DetectedRegion) => {
    if (!source) return;
    setActiveRegionId(region.id);
    const fitted = fitBoxToAspectRatio(
      region.rawBox,
      source.width,
      source.height,
      preset.aspectRatio,
      region.isFullImage ? 0 : 0.015,
    );
    const nextRot = region.suggestedRotationDeg ?? 0;
    const autoAdj = computeAutoEnhance(source.canvas, fitted, nextRot);
    setCrop(fitted);
    setRotationDeg(nextRot);
    setAdjustments(autoAdj);
  };

  const handleAutoLevel = () => {
    const active = regions.find((r) => r.id === activeRegionId);
    setRotationDeg(active?.suggestedRotationDeg ?? 0);
  };

  const handleAutoDetectAgain = () => {
    if (!source) return;
    applyDetectionToSource(source, presetId);
  };

  const handleRotate90 = (delta: -90 | 90) => {
    if (!source) return;
    const rotatedCanvas = rotateCanvas90(source.canvas, delta);
    const updated: LoadedSource = {
      ...source,
      canvas: rotatedCanvas,
      width: rotatedCanvas.width,
      height: rotatedCanvas.height,
    };
    setSource(updated);
    applyDetectionToSource(updated, presetId);
  };

  const handleAutoEnhance = () => {
    if (!source) return;
    const nextAdj = computeAutoEnhance(source.canvas, crop, rotationDeg);
    setAdjustments(nextAdj);
  };

  // Live debounced render + size optimization
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    setIsExporting(true);

    const timer = window.setTimeout(async () => {
      try {
        const dims = resolveOutputDimensions(
          source.width,
          source.height,
          crop,
          preset.widthPx,
          preset.heightPx,
          resolutionMode,
        );
        const rendered = renderCroppedPhoto(
          source.canvas,
          crop,
          rotationDeg,
          adjustments,
          dims.width,
          dims.height,
        );
        const result = await exportOptimizedPhoto(
          rendered,
          format,
          preset.maxFileSizeKB,
          autoFitSize,
        );
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        if (exportUrlRef.current) {
          URL.revokeObjectURL(exportUrlRef.current);
        }
        exportUrlRef.current = result.url;
        setNativeDims({ width: dims.nativeWidth, height: dims.nativeHeight });
        setIsUpscaled(dims.isUpscaled);
        setExportResult(result);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '미리보기 생성 중 오류가 발생했습니다.');
        }
      } finally {
        if (!cancelled) setIsExporting(false);
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, crop, rotationDeg, adjustments, preset, format, resolutionMode, autoFitSize]);

  useEffect(() => {
    return () => {
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    };
  }, []);

  const handleFileNameChange = (value: string) => {
    setCustomFileName(value);
    setIsFileNameEdited(true);
  };

  const handleDownload = () => {
    if (!exportResult) return;
    const ext = exportResult.format === 'image/png' ? 'png' : 'jpg';
    const fallbackName = buildDefaultFileName(source?.fileName || 'photo', presetId);
    const sanitized = customFileName
      .trim()
      .replace(/\.(jpe?g|png)$/i, '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim();
    const finalBase = sanitized || fallbackName;
    const filename = `${finalBase}.${ext}`;

    const a = document.createElement('a');
    a.href = exportResult.url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA] text-slate-900">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white">
            <Camera className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              여권·증명사진 스캔 크롭
            </span>
            {source && (
              <span className="ml-2 hidden text-xs text-slate-500 sm:inline">
                {source.fileName}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            로컬 처리 (서버 전송 없음)
          </span>

          {source && (
            <>
              <input
                ref={headerFileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => headerFileInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                다른 파일 열기
              </button>
            </>
          )}
        </div>
      </header>

      {!source ? (
        <UploadScreen
          isLoading={isLoading}
          error={error}
          onFileSelect={handleFileSelect}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <main className="flex flex-1 flex-col lg:h-[calc(100vh-56px)] lg:flex-row lg:overflow-hidden">
          <CropStage
            source={source}
            crop={crop}
            rotationDeg={rotationDeg}
            aspectRatio={preset.aspectRatio}
            presetId={presetId}
            showGuide={showGuide}
            regions={regions}
            activeRegionId={activeRegionId}
            onCropChange={setCrop}
            onSelectRegion={handleSelectRegion}
            onAutoDetectAgain={handleAutoDetectAgain}
            onPdfPageChange={handlePdfPageChange}
            isPageLoading={isPageLoading}
          />
          <EditorSidebar
            preset={preset}
            onPresetChange={handlePresetChange}
            previewUrl={exportResult?.url ?? null}
            exportResult={exportResult}
            nativeDims={nativeDims}
            isUpscaled={isUpscaled}
            isExporting={isExporting}
            showGuide={showGuide}
            onToggleGuide={() => setShowGuide((v) => !v)}
            rotationDeg={rotationDeg}
            onRotationChange={setRotationDeg}
            onAutoLevel={handleAutoLevel}
            onRotate90={handleRotate90}
            adjustments={adjustments}
            onAdjustmentsChange={setAdjustments}
            onAutoEnhance={handleAutoEnhance}
            onResetAdjustments={() => setAdjustments(DEFAULT_ADJUSTMENTS)}
            format={format}
            onFormatChange={setFormat}
            resolutionMode={resolutionMode}
            onResolutionModeChange={setResolutionMode}
            autoFitSize={autoFitSize}
            onAutoFitSizeChange={setAutoFitSize}
            fileName={customFileName}
            onFileNameChange={handleFileNameChange}
            onDownload={handleDownload}
          />
        </main>
      )}
    </div>
  );
}

export default App;
