// Figma 그리기 화면을 기준으로 각 화면과 생성 폰트의 글리프 좌표를 맞춥니다.
export const GLYPH_REFERENCE = Object.freeze({
  width: 1280,
  height: 480,
  capLine: 90,
  midLine: 190,
  baseline: 290,
  bottomLine: 390,
  capHeight: 200,
  descender: 100,
  unitsPerEm: 1000,
  capHeightUnits: 720,
  descenderUnits: 360,
});

export function referenceYToCanvas(y, canvasHeight) {
  return y * canvasHeight / GLYPH_REFERENCE.height;
}
