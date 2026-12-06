// 손글씨 입력 Canvas 및 좌표 수집
import p5 from "https://esm.sh/p5@1.11.3";
// Canvas 이미지의 벡터 윤곽선 추출
import ImageTracer from "https://esm.sh/imagetracerjs@1.2.6";
// 글리프 및 OTF 폰트 파일 생성
import * as opentype from "https://esm.sh/opentype.js@1.3.4";

// 업로드한 템플릿 PDF는 파일을 선택했을 때 불러옵니다.
const pdfBase = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38";

// PDF 업로드 시 PDF.js와 같은 버전의 워커를 불러오도록 CDN 주소를 모았습니다.
export async function loadPdfRenderer() {
  const { getDocument, GlobalWorkerOptions } = await import(`${pdfBase}/build/pdf.min.mjs`);
  GlobalWorkerOptions.workerSrc = `${pdfBase}/build/pdf.worker.min.mjs`;
  return { getDocument, standardFontDataUrl: `${pdfBase}/standard_fonts/` };
}

// 편지의 기본 폰트 CDN 주소
export async function loadLetterStyles() {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = "https://fonts.googleapis.com/css2?family=Caveat&family=Gochi+Hand&family=Indie+Flower&family=Patrick+Hand&display=swap";
  await new Promise(resolve => {
    stylesheet.onload = stylesheet.onerror = resolve;
    document.head.append(stylesheet);
  });
}

export { p5, ImageTracer, opentype };
