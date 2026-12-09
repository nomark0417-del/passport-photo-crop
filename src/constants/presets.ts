import type { ColorAdjustments, PhotoPreset, PresetId } from '../types/photo';

export const PHOTO_PRESETS: PhotoPreset[] = [
  {
    id: 'passport-kr',
    name: '한국 여권사진 (정부24 온라인)',
    shortName: '여권사진',
    sizeCm: '3.5×4.5cm',
    widthPx: 413,
    heightPx: 531,
    aspectRatio: 413 / 531,
    maxFileSizeKB: 500,
    recommendedFormat: 'image/jpeg',
    showPassportGuide: true,
    description: '정부24 온라인 여권 재발급 표준 규격(413×531px, 500KB 이하)',
    guideSpecText: '정수리~턱 길이 3.2~3.6cm(사진 세로의 71~80%) 권장',
  },
  {
    id: 'half-card',
    name: '반명함판 (이력서·자격증)',
    shortName: '반명함',
    sizeCm: '3.0×4.0cm',
    widthPx: 354,
    heightPx: 472,
    aspectRatio: 3 / 4,
    maxFileSizeKB: 500,
    recommendedFormat: 'image/jpeg',
    showPassportGuide: false,
    description: '온라인 원서·이력서·자격증 제출용(354×472px)',
  },
  {
    id: 'visa-us',
    name: '비자 사진 (정사각형)',
    shortName: '비자 5×5',
    sizeCm: '5.0×5.0cm',
    widthPx: 600,
    heightPx: 600,
    aspectRatio: 1,
    maxFileSizeKB: 240,
    recommendedFormat: 'image/jpeg',
    showPassportGuide: true,
    description: '미국 등 온라인 비자 제출 규격(600×600px, 240KB 이하)',
    guideSpecText: '머리 길이 2.5~3.5cm(사진 세로의 50~69%) 권장',
  },
  {
    id: 'id-card',
    name: '주민등록증·운전면허증',
    shortName: '신분증',
    sizeCm: '3.5×4.5cm',
    widthPx: 413,
    heightPx: 531,
    aspectRatio: 413 / 531,
    maxFileSizeKB: 500,
    recommendedFormat: 'image/jpeg',
    showPassportGuide: true,
    description: '정부24·안전운전 통합민원 온라인 제출용(413×531px)',
    guideSpecText: '정수리~턱 길이 3.2~3.6cm 권장',
  },
];

export const PRESET_MAP: Record<PresetId, PhotoPreset> = PHOTO_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<PresetId, PhotoPreset>,
);

export const DEFAULT_ADJUSTMENTS: ColorAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  sharpness: 0,
};
