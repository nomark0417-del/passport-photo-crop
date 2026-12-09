import {
  CheckCircle2,
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { PHOTO_PRESETS } from '../constants/presets';
import type {
  ColorAdjustments,
  ExportFormat,
  ExportResult,
  PhotoPreset,
  PresetId,
  ResolutionMode,
} from '../types/photo';
import { PassportGuideOverlay } from './PassportGuideOverlay';

interface EditorSidebarProps {
  preset: PhotoPreset;
  onPresetChange: (id: PresetId) => void;
  previewUrl: string | null;
  exportResult: ExportResult | null;
  nativeDims: { width: number; height: number } | null;
  isUpscaled: boolean;
  isExporting: boolean;
  showGuide: boolean;
  onToggleGuide: () => void;
  rotationDeg: number;
  onRotationChange: (deg: number) => void;
  onAutoLevel: () => void;
  onRotate90: (delta: -90 | 90) => void;
  adjustments: ColorAdjustments;
  onAdjustmentsChange: (next: ColorAdjustments) => void;
  onAutoEnhance: () => void;
  onResetAdjustments: () => void;
  format: ExportFormat;
  onFormatChange: (fmt: ExportFormat) => void;
  resolutionMode: ResolutionMode;
  onResolutionModeChange: (mode: ResolutionMode) => void;
  autoFitSize: boolean;
  onAutoFitSizeChange: (val: boolean) => void;
  fileName: string;
  onFileNameChange: (name: string) => void;
  onDownload: () => void;
}

export function EditorSidebar({
  preset,
  onPresetChange,
  previewUrl,
  exportResult,
  nativeDims,
  isUpscaled,
  isExporting,
  showGuide,
  onToggleGuide,
  rotationDeg,
  onRotationChange,
  onAutoLevel,
  onRotate90,
  adjustments,
  onAdjustmentsChange,
  onAutoEnhance,
  onResetAdjustments,
  format,
  onFormatChange,
  resolutionMode,
  onResolutionModeChange,
  autoFitSize,
  onAutoFitSizeChange,
  fileName,
  onFileNameChange,
  onDownload,
}: EditorSidebarProps) {
  const isAdjusted =
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 0 ||
    adjustments.warmth !== 0 ||
    adjustments.sharpness !== 0;

  const isLowResSource = nativeDims ? nativeDims.width < 320 : false;

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:h-full lg:w-[390px] lg:overflow-hidden lg:border-t-0 lg:border-l">
      <div className="min-h-0 flex-1 divide-y divide-slate-200 overflow-y-auto">
        {/* 1. Output Preset Selection */}
        <div className="p-4 sm:p-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500">1. 제출 규격 선택</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {preset.widthPx}×{preset.heightPx}px ({preset.sizeCm})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {PHOTO_PRESETS.map((item) => {
              const active = item.id === preset.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPresetChange(item.id)}
                  className={[
                    'flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all duration-150',
                    active
                      ? 'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                  ].join(' ')}
                >
                  <span className="text-sm font-semibold">{item.shortName}</span>
                  <span className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                    {item.sizeCm} · {item.widthPx}×{item.heightPx}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">{preset.description}</p>
        </div>

        {/* 2. Live Cropped Result Preview + Guide Toggle */}
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500">2. 규격 결과 미리보기</h2>
            <button
              type="button"
              onClick={onToggleGuide}
              className={[
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                showGuide
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              ].join(' ')}
            >
              {showGuide ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              규격 안내선 {showGuide ? '켜짐' : '꺼짐'}
            </button>
          </div>

          <div className="flex items-start gap-4">
            <div
              className="relative w-[132px] shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-sm"
              style={{ aspectRatio: `${preset.widthPx} / ${preset.heightPx}` }}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="최종 크롭 미리보기"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                  생성 중...
                </div>
              )}
              {showGuide && <PassportGuideOverlay presetId={preset.id} compact />}
            </div>

            <div className="flex flex-1 flex-col gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                {nativeDims && (
                  <div className="flex items-center justify-between text-slate-500">
                    <span>스캔 원본 크롭</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {nativeDims.width}×{nativeDims.height}px
                    </span>
                  </div>
                )}
                <div className="mt-1.5 flex items-center justify-between text-slate-500">
                  <span>출력 해상도</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {exportResult
                      ? `${exportResult.width}×${exportResult.height}px`
                      : `${preset.widthPx}×${preset.heightPx}px`}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-slate-500">
                  <span>예상 용량</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {isExporting || !exportResult ? '계산 중...' : `${exportResult.sizeKB} KB`}
                  </span>
                </div>
              </div>

              {exportResult && (
                <div
                  className={[
                    'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium',
                    isUpscaled || isLowResSource
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-emerald-50 text-emerald-800',
                  ].join(' ')}
                >
                  {isLowResSource ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>저해상도 스캔 · 2× 보정/선명도 권장</span>
                    </>
                  ) : isUpscaled ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>원본보다 확대됨 (2× 고화질 권장)</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>
                        {resolutionMode === 'upscale2x'
                          ? '2× 고화질 보간 적용됨'
                          : resolutionMode === 'original'
                            ? '원본 1:1 해상도 유지'
                            : '규격 해상도 적합'}
                      </span>
                    </>
                  )}
                </div>
              )}

              {preset.guideSpecText && (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {preset.guideSpecText}
                </p>
              )}
            </div>
          </div>

          {/* Resolution Preservation Mode Toggle */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onResolutionModeChange('upscale2x')}
              className={[
                'rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors',
                resolutionMode === 'upscale2x'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              ].join(' ')}
            >
              2× 고화질 (추천)
            </button>
            <button
              type="button"
              onClick={() => onResolutionModeChange('original')}
              className={[
                'rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors',
                resolutionMode === 'original'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              ].join(' ')}
            >
              원본 1:1
            </button>
            <button
              type="button"
              onClick={() => onResolutionModeChange('preset')}
              className={[
                'rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors',
                resolutionMode === 'preset'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              ].join(' ')}
            >
              규격 ({preset.widthPx}px)
            </button>
          </div>
        </div>

        {/* 3. Tilt / Rotation Controls */}
        <div className="p-4 sm:p-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500">3. 기울기·회전 보정</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onAutoLevel}
                className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" />
                자동 수평
              </button>
              <button
                type="button"
                onClick={() => onRotate90(-90)}
                title="왼쪽 90도 회전"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRotate90(90)}
                title="오른쪽 90도 회전"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              {rotationDeg !== 0 && (
                <button
                  type="button"
                  onClick={() => onRotationChange(0)}
                  className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100"
                >
                  0°
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label="기울기 미세 조절"
              min={-15}
              max={15}
              step={0.1}
              value={rotationDeg}
              onChange={(e) => onRotationChange(Number(e.target.value))}
              className="studio-slider flex-1"
            />
            <span className="w-12 text-right font-mono text-xs font-semibold tabular-nums text-slate-700">
              {rotationDeg > 0 ? `+${rotationDeg.toFixed(1)}°` : `${rotationDeg.toFixed(1)}°`}
            </span>
          </div>
        </div>

        {/* 4. Basic Tone / Color Correction */}
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              4. 밝기·색감·선명도 보정
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onAutoEnhance}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" />
                자동 보정
              </button>
              {isAdjusted && (
                <button
                  type="button"
                  onClick={onResetAdjustments}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                >
                  원본
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {(
              [
                { key: 'sharpness', label: '선명도', min: 0, max: 100 },
                { key: 'brightness', label: '밝기', min: -35, max: 35 },
                { key: 'contrast', label: '대비', min: -35, max: 35 },
                { key: 'saturation', label: '채도', min: -35, max: 35 },
                { key: 'warmth', label: '색온도', min: -25, max: 25 },
              ] as const
            ).map(({ key, label, min, max }) => (
              <div key={key} className="flex items-center gap-3">
                <span className="w-11 shrink-0 text-xs font-medium text-slate-600">{label}</span>
                <input
                  type="range"
                  aria-label={label}
                  min={min}
                  max={max}
                  step={1}
                  value={adjustments[key]}
                  onChange={(e) =>
                    onAdjustmentsChange({
                      ...adjustments,
                      [key]: Number(e.target.value),
                    })
                  }
                  className="studio-slider flex-1"
                />
                <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-600">
                  {adjustments[key] > 0 ? `+${adjustments[key]}` : adjustments[key]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky Export Footer */}
      <div className="border-t border-slate-200 bg-slate-50/90 p-4 sm:p-5">
        {/* Custom filename input */}
        <div className="mb-3">
          <label
            htmlFor="export-filename-input"
            className="mb-1 block text-[11px] font-semibold text-slate-500"
          >
            저장 파일명
          </label>
          <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
            <input
              id="export-filename-input"
              type="text"
              value={fileName}
              onChange={(e) => onFileNameChange(e.target.value)}
              placeholder="저장할 파일명 입력"
              className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400"
            />
            <span className="shrink-0 border-l border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-semibold text-slate-500">
              {format === 'image/png' ? '.png' : '.jpg'}
            </span>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => onFormatChange('image/jpeg')}
              className={[
                'rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                format === 'image/jpeg'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900',
              ].join(' ')}
            >
              JPG (권장)
            </button>
            <button
              type="button"
              onClick={() => onFormatChange('image/png')}
              className={[
                'rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                format === 'image/png'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900',
              ].join(' ')}
            >
              PNG
            </button>
          </div>

          {format === 'image/jpeg' && preset.maxFileSizeKB && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 select-none">
              <input
                type="checkbox"
                checked={autoFitSize}
                onChange={(e) => onAutoFitSizeChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              {preset.maxFileSizeKB}KB 이하 자동 맞춤
            </label>
          )}
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={!exportResult || isExporting}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>
            {preset.shortName} 다운로드
            {exportResult ? ` (${exportResult.sizeKB} KB)` : ''}
          </span>
        </button>
      </div>
    </aside>
  );
}
