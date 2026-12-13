// 템플릿 업로드, 그리기, 목록, 편지 입력에서 같은 84자와 분류를 사용하도록 문자 정의를 모았습니다.

import { GUIDE_GLYPHS } from "./guide-glyphs.js";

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
export function measureGuideLetter(character, { baseline, capHeight, strokeWidth }) {
  const [width, path, top = 0, bottom = 200] = GUIDE_GLYPHS[character];
  const unit = capHeight / 200;
  return {
    width: width * unit,
    path,
    unit,
    origin: baseline - capHeight,
    top: baseline + (top - 200) * unit - strokeWidth / 2,
    bottom: baseline + (bottom - 200) * unit + strokeWidth / 2,
  };
}
