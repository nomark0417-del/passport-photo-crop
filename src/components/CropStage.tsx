import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ScanSearch, Focus } from 'lucide-react';
import type { CropRect, DetectedRegion, LoadedSource, PresetId } from '../types/photo';
import { PassportGuideOverlay } from './PassportGuideOverlay';

interface CropStageProps {
  source: LoadedSource;
  crop: CropRect;
  rotationDeg: number;
  aspectRatio: number; // width / height
  presetId: PresetId;
  showGuide: boolean;
  regions: DetectedRegion[];
  activeRegionId: string | null;
  onCropChange: (next: CropRect) => void;
  onSelectRegion: (region: DetectedRegion) => void;
  onAutoDetectAgain: () => void;
  onPdfPageChange?: (page: number) => void;
  isPageLoading?: boolean;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export function CropStage({
  source,
  crop,
  rotationDeg,
  aspectRatio,
  presetId,
  showGuide,
  regions,
  activeRegionId,
  onCropChange,
  onSelectRegion,
  onAutoDetectAgain,
  onPdfPageChange,
  isPageLoading = false,
}: CropStageProps) {
  const stageCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
    boxW: number;
    boxH: number;
  } | null>(null);

  // Draw source canvas onto visible display canvas
  useEffect(() => {
    const el = stageCanvasRef.current;
    if (!el) return;
    el.width = source.width;
    el.height = source.height;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(source.canvas, 0, 0);
  }, [source]);

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const overlay = overlayRef.current;
    if (!overlay) return;
    const rect = overlay.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      boxW: rect.width,
      boxH: rect.height,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    e.preventDefault();

    const dx = (e.clientX - dragState.startX) / dragState.boxW;
    const dy = (e.clientY - dragState.startY) / dragState.boxH;
    const { mode, startCrop } = dragState;
    const imgAspect = source.width / source.height;
    // Normalized height corresponding to normalized width w: h = w * imgAspect / aspectRatio
    const normHFromW = (w: number) => (w * imgAspect) / aspectRatio;
    const minW = Math.max(0.08, (0.08 * aspectRatio) / imgAspect);

    if (mode === 'move') {
      const x = Math.min(Math.max(0, startCrop.x + dx), 1 - startCrop.width);
      const y = Math.min(Math.max(0, startCrop.y + dy), 1 - startCrop.height);
      onCropChange({ ...startCrop, x, y });
      return;
    }

    // Corner resize preserving exact preset aspect ratio
    let nextW = startCrop.width;
    if (mode === 'se' || mode === 'ne') {
      nextW = startCrop.width + dx;
    } else {
      nextW = startCrop.width - dx;
    }

    // Also allow vertical drag to influence size smoothly
    const verticalDeltaW = ((mode === 'se' || mode === 'sw' ? dy : -dy) * aspectRatio) / imgAspect;
    if (Math.abs(verticalDeltaW) > Math.abs(dx)) {
      nextW = startCrop.width + verticalDeltaW;
    }

    nextW = Math.max(minW, nextW);
    let nextH = normHFromW(nextW);

    let nextX = startCrop.x;
    let nextY = startCrop.y;

    // Anchor opposite corner
    const right = startCrop.x + startCrop.width;
    const bottom = startCrop.y + startCrop.height;

    if (mode === 'nw') {
      nextX = right - nextW;
      nextY = bottom - nextH;
    } else if (mode === 'ne') {
      nextX = startCrop.x;
      nextY = bottom - nextH;
    } else if (mode === 'sw') {
      nextX = right - nextW;
      nextY = startCrop.y;
    } else {
      nextX = startCrop.x;
      nextY = startCrop.y;
    }

    // Clamp within [0, 1] while preserving exact aspect ratio
    if (nextX < 0) {
      nextW = right;
      nextH = normHFromW(nextW);
      nextX = 0;
      if (mode === 'nw') nextY = bottom - nextH;
    }
    if (nextY < 0) {
      nextH = bottom;
      nextW = (nextH * aspectRatio) / imgAspect;
      nextY = 0;
      if (mode === 'nw') nextX = right - nextW;
    }
    if (nextX + nextW > 1) {
      nextW = 1 - nextX;
      nextH = normHFromW(nextW);
      if (mode === 'ne') nextY = bottom - nextH;
    }
    if (nextY + nextH > 1) {
      nextH = 1 - nextY;
      nextW = (nextH * aspectRatio) / imgAspect;
      if (mode === 'sw') nextX = right - nextW;
    }

    if (nextW >= minW && nextH >= 0.08 && nextX >= -0.001 && nextY >= -0.001) {
      onCropChange({
        x: Math.max(0, Math.min(1 - nextW, nextX)),
        y: Math.max(0, Math.min(1 - nextH, nextY)),
        width: nextW,
        height: nextH,
      });
    }
  };

  const handlePointerUp = () => {
    if (dragState) setDragState(null);
  };

  const multiCut = regions.length > 1;

  return (
    <section
      aria-label="스캔 이미지 크롭 영역"
      className="flex flex-1 flex-col overflow-hidden bg-[#1B1F26]"
    >
      {/* Top Stage Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#15181E] px-4 py-2.5 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
            <ScanSearch className="h-3.5 w-3.5 text-blue-400" />
            {regions.length === 1 && regions[0].isFullImage
              ? '전체 영역 기준 선택됨'
              : `사진 영역 ${regions.length}개 자동 인식`}
          </span>

          {multiCut && (
            <div className="flex flex-wrap items-center gap-1">
              {regions.map((reg) => {
                const active = reg.id === activeRegionId;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => onSelectRegion(reg)}
                    className={[
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white',
                    ].join(' ')}
                  >
                    {reg.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {source.fileType === 'pdf' && source.pageCount > 1 && onPdfPageChange && (
            <div className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5">
              <button
                type="button"
                disabled={isPageLoading || source.currentPage <= 1}
                onClick={() => onPdfPageChange(source.currentPage - 1)}
                aria-label="이전 PDF 페이지"
                className="rounded p-1 text-slate-300 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1.5 font-mono text-[11px] tabular-nums text-slate-200">
                {source.currentPage} / {source.pageCount}쪽
              </span>
              <button
                type="button"
                disabled={isPageLoading || source.currentPage >= source.pageCount}
                onClick={() => onPdfPageChange(source.currentPage + 1)}
                aria-label="다음 PDF 페이지"
                className="rounded p-1 text-slate-300 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onAutoDetectAgain}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/15"
          >
            <Focus className="h-3.5 w-3.5" />
            자동 위치 재맞춤
          </button>
        </div>
      </div>

      {/* Main Canvas Workspace */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-6">
        {isPageLoading && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-[1px]">
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
              PDF 페이지 불러오는 중...
            </div>
          </div>
        )}

        <div
          ref={overlayRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative inline-block max-h-[68vh] max-w-full select-none shadow-2xl lg:max-h-[calc(100vh-148px)]"
          style={{ aspectRatio: `${source.width} / ${source.height}` }}
        >
          <canvas
            ref={stageCanvasRef}
            className="block h-full w-full max-h-[68vh] object-contain lg:max-h-[calc(100vh-148px)]"
          />

          {/* Dimming mask outside active crop box */}
          <div className="pointer-events-none absolute inset-0 bg-black/45" />

          {/* Other detected cut badges (clickable on multi-cut sheets) */}
          {multiCut &&
            regions.map((reg) => {
              if (reg.id === activeRegionId) return null;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => onSelectRegion(reg)}
                  style={{
                    left: `${reg.rawBox.x * 100}%`,
                    top: `${reg.rawBox.y * 100}%`,
                    width: `${reg.rawBox.width * 100}%`,
                    height: `${reg.rawBox.height * 100}%`,
                  }}
                  className="absolute z-10 flex items-start justify-start border border-dashed border-white/60 bg-white/10 p-1.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-500/20"
                >
                  <span className="rounded bg-slate-900/85 px-1.5 py-0.5 text-[11px] font-medium text-white shadow">
                    {reg.label} 선택
                  </span>
                </button>
              );
            })}

          {/* Interactive Crop Box */}
          <div
            role="application"
            aria-label="사진 크롭 영역 조절 상자"
            onPointerDown={(e) => startDrag('move', e)}
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
              transform: rotationDeg !== 0 ? `rotate(${-rotationDeg}deg)` : undefined,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.32)',
            }}
            className="touch-none absolute z-20 cursor-move border-2 border-blue-400 bg-transparent transition-shadow"
          >
            {/* Subtle passport guide inside stage crop box */}
            {showGuide && <PassportGuideOverlay presetId={presetId} compact />}

            {/* 4 Corner Handles (44px touch target around crisp visual corner) */}
            {(
              [
                { mode: 'nw', pos: '-top-3 -left-3', cursor: 'cursor-nwse-resize', corner: 'border-t-[3px] border-l-[3px]' },
                { mode: 'ne', pos: '-top-3 -right-3', cursor: 'cursor-nesw-resize', corner: 'border-t-[3px] border-r-[3px]' },
                { mode: 'sw', pos: '-bottom-3 -left-3', cursor: 'cursor-nesw-resize', corner: 'border-b-[3px] border-l-[3px]' },
                { mode: 'se', pos: '-bottom-3 -right-3', cursor: 'cursor-nwse-resize', corner: 'border-b-[3px] border-r-[3px]' },
              ] as const
            ).map((h) => (
              <div
                key={h.mode}
                onPointerDown={(e) => startDrag(h.mode, e)}
                className={`touch-none absolute ${h.pos} ${h.cursor} flex h-7 w-7 items-center justify-center`}
              >
                <span className={`h-3.5 w-3.5 border-white bg-blue-600/90 shadow-sm ${h.corner}`} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Hint Bar */}
      <div className="border-t border-white/10 bg-[#15181E] px-4 py-2 text-center text-[11px] text-slate-400">
        파란 테두리를 끌어 위치를 이동하거나 모서리를 당겨 크기를 조절하세요 · 규격 비율이 자동 유지됩니다
      </div>
    </section>
  );
}
