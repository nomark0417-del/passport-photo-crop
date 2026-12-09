import { useRef, useState } from 'react';
import { FileImage, ShieldCheck, Sparkles, Upload, CheckCircle2 } from 'lucide-react';

interface UploadScreenProps {
  isLoading: boolean;
  error: string | null;
  onFileSelect: (file: File) => void;
  onLoadSample: () => void;
}

export function UploadScreen({
  isLoading,
  error,
  onFileSelect,
  onLoadSample,
}: UploadScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelect(file);
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-8 text-center">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          100% 브라우저 로컬 처리 · 얼굴 사진 외부 서버 전송 없음
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          스캔한 여권·증명사진,
          <span className="text-blue-700"> 여백 없이 규격대로</span> 바로 저장
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
          A4 스캔본(JPG·PNG·PDF)을 올리면 사진 영역만 자동 인식해 자르고, 기울기·밝기 보정 후
          정부24 온라인 제출 규격(413×531px, 500KB 이하)으로 즉시 저장합니다.
        </p>
      </div>

      {/* Primary Dropzone */}
      <div
        role="button"
        tabIndex={0}
        aria-label="스캔 이미지 또는 PDF 파일 업로드"
        onClick={() => !isLoading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={[
          'group relative flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white px-6 py-10 text-center transition-all duration-150',
          isDragging
            ? 'border-blue-600 bg-blue-50/60 ring-4 ring-blue-100'
            : 'border-slate-300 hover:border-blue-500 hover:bg-slate-50/60',
          isLoading ? 'pointer-events-none opacity-70' : '',
        ].join(' ')}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelect(file);
            e.target.value = '';
          }}
        />

        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 transition-transform duration-150 group-hover:scale-105">
          {isLoading ? (
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-700 border-t-transparent" />
          ) : (
            <Upload className="h-6 w-6" />
          )}
        </div>

        <p className="text-base font-semibold text-slate-900 sm:text-lg">
          {isLoading ? '스캔 파일을 불러와 사진 영역을 분석 중입니다...' : '여기에 스캔 파일을 끌어다 놓거나 클릭해 선택하세요'}
        </p>
        <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
          지원 형식: JPG, PNG, WebP, 스캔 PDF (단일 사진·다중 컷 인화지 모두 지원)
        </p>

        <div className="mt-6 flex items-center justify-center">
          <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors group-hover:bg-blue-800">
            <FileImage className="h-4 w-4" />
            파일 선택하기
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center">
        <button
          type="button"
          onClick={onLoadSample}
          disabled={isLoading}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 sm:text-sm"
        >
          <Sparkles className="h-4 w-4 text-blue-600" />
          파일이 없으신가요? 샘플 A4 스캔본으로 바로 체험
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Compact workflow & spec summary without card-soup */}
      <div className="mt-8 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <div>
            <p className="text-sm font-semibold text-slate-900">A4 여백 자동 제거</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              단일 사진은 물론 여러 컷이 찍힌 스캔본에서도 사진 영역을 자동 감지합니다.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <div>
            <p className="text-sm font-semibold text-slate-900">규정 준수 경량 보정</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              기울기(0.1° 단위)와 스캔 칙칙함을 자연스럽게 다듬고 여권 안내선으로 비율을 확인합니다.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <div>
            <p className="text-sm font-semibold text-slate-900">온라인 제출 규격 자동 맞춤</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              한국 여권(413×531px·500KB 이하), 반명함, 비자 규격에 맞춰 바로 다운로드합니다.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
