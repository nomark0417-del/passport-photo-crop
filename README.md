# 여권·증명사진 스캔 자동 크롭 스튜디오

스캔한 여권·증명사진 파일(JPG/PNG/WebP/PDF)을 업로드하면 브라우저 내에서 100% 로컬 처리로 사진 영역을 자동 인식·추출하고, 기울기·밝기·선명도 보정 후 고화질 또는 온라인 제출 규격으로 저장하는 정적 웹앱입니다.

## 주요 기능

- **100% 브라우저 로컬 처리**: 얼굴 사진이 외부 서버로 전송되지 않습니다.
- **이미지·스캔 PDF 지원**: JPG, PNG, WebP 및 다중 페이지 스캔 PDF 지원(`pdfjs-dist` 로컬 워커).
- **자동 사진 영역 탐지 및 다중 컷 전환**: A4 여백 제거, 단일·다중 컷 자동 분리 및 수동 미세 조절.
- **자동 수평·색감·선명도 보정**: 최소 외접 사각형 기반 기울기 자동 추정(`-15°~+15°`), 밝기·대비·채도·색온도·선명도(Unsharp Mask) 보정.
- **화질 보존 및 규격 출력**: 2× 3차 회선(Bicubic) 고화질 확대, 원본 1:1 유지, 표준 픽셀 규격(여권 `413×531px`, 반명함, 비자 `600×600px`, 신분증) 및 파일명 직접 지정 다운로드.

## 로컬 실행 및 배포

```bash
npm install
npm run dev
```

```bash
npm run build
npm run deploy
```

## GitHub Actions 자동 배포 설정

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 자동으로 빌드 및 Cloudflare 배포를 실행합니다.

1. Cloudflare 대시보드(`My Profile` → `API Tokens` → `Create Token`)에서 **Edit Cloudflare Workers** 템플릿으로 API 토큰을 발급합니다.
2. GitHub 저장소(`Settings` → `Secrets and variables` → `Actions` → `New repository secret`)에 아래 시크릿을 등록합니다.
   - Name: `CLOUDFLARE_API_TOKEN`
   - Secret: 발급받은 Cloudflare API 토큰
3. 이후 `git push` 또는 GitHub `Actions` 탭의 **Run workflow**로 자동 배포가 실행됩니다.
