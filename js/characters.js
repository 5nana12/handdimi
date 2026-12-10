// 템플릿 업로드, 그리기, 목록, 편지 입력에서 같은 84자와 분류를 사용하도록 문자 정의를 모았습니다.

export const UPPERCASE_LETTERS = Object.freeze([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]);
export const LOWERCASE_LETTERS = Object.freeze([..."abcdefghijklmnopqrstuvwxyz"]);
export const ENGLISH_LETTERS = Object.freeze([...UPPERCASE_LETTERS, ...LOWERCASE_LETTERS]);
export const DIGITS = Object.freeze([..."0123456789"]);
// 이전 기호 목록을 남기고 새 템플릿의 기호를 추가했습니다.
export const LEGACY_PUNCTUATION = `!"',.:;?“”‘’`;
export const HANDWRITING_PUNCTUATION = `${LEGACY_PUNCTUATION}-()~/&@%+=`;
// 글자 목록의 필터에서 공통으로 사용할 분류를 정의했습니다.
export const CHARACTER_GROUPS = Object.freeze([
  { label: "대문자", characters: UPPERCASE_LETTERS },
  { label: "소문자", characters: LOWERCASE_LETTERS },
  { label: "특수기호", characters: HANDWRITING_PUNCTUATION },
  { label: "숫자", characters: DIGITS },
]);
// 대문자·소문자·숫자·기호를 현재 템플릿의 칸 순서로 합쳤습니다.
export const HANDWRITING_CHARACTERS = Object.freeze([...ENGLISH_LETTERS, ...DIGITS, ...HANDWRITING_PUNCTUATION]);


// 회색 가이드와 업로드 글자를 같은 글자별 기준으로 배치합니다.
export const GUIDE_LETTER_FONT = "Arial";

export function measureGuideLetter(context, character, { baseline, capHeight }, font = GUIDE_LETTER_FONT) {
  const sampleSize = 100;
  context.save();
  context.font = `${sampleSize}px ${font}`;
  context.textBaseline = "alphabetic";
  const capMetrics = context.measureText("H");
  const metrics = context.measureText(character);
  context.restore();

  const capTop = baseline - capHeight;
  const capScale = capHeight / capMetrics.actualBoundingBoxAscent;
  const isLowercase = LOWERCASE_LETTERS.includes(character);
  if (font === GUIDE_LETTER_FONT && !isLowercase && !HANDWRITING_PUNCTUATION.includes(character)) {
    return { size: sampleSize * capScale, y: baseline, top: capTop, bottom: baseline };
  }

  // 소문자와 기호는 회색 가이드의 실제 높이와 위치를 사용합니다.
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = metrics;
  const fitScale = capHeight / Math.max(1, ascent + descent);
  const scale = isLowercase ? fitScale : Math.min(capScale, fitScale);
  const y = Math.min(baseline - descent * scale, Math.max(capTop + ascent * scale, baseline));
  return { size: sampleSize * scale, y, top: y - ascent * scale, bottom: y + descent * scale };
}
