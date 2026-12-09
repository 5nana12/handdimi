import { loadLetterStyles } from "./main.js";
import { addHandwritingFont, initLetter } from "./letter.js";

const preview = document.querySelector("#preview");
const download = document.querySelector("#btn-download");
const params = new URLSearchParams(location.search);
const uploadId = params.get("upload");
const customFont = params.get("font") === "custom";
const textarea = document.querySelector("#letter-text");
// 같은 탭에서 편지를 다시 열면 초안을 복원하고, 다른 폰트의 초안과 섞이지 않도록 키를 나눕니다.
const draftKey = `handdimi-letter-draft:${uploadId ? `upload:${uploadId}` : customFont ? "active" : "default"}`;

if (uploadId) {
  // 전체 보기 링크가 기본 작업 대신 편지를 열었던 업로드 폰트로 돌아가도록 합니다.
  document.querySelector("#letter-overview").href = `./font.html?${new URLSearchParams({ upload: uploadId })}`;
}

const previewObserver = new MutationObserver(() => {
  if (preview.querySelector("canvas")) {
    download.disabled = false;
    previewObserver.disconnect();
  }
});
previewObserver.observe(preview, { childList: true });

// 공통 모듈에서 기본 손글씨 폰트 스타일을 불러온 뒤 편지를 초기화합니다.
await loadLetterStyles();
// 첫 미리보기부터 초안이 표시되도록 편지 화면을 초기화하기 전에 복원합니다.
try {
  const draft = sessionStorage.getItem(draftKey);
  if (draft !== null) textarea.value = draft;
} catch {
  // 저장소에 접근할 수 없어도 편지는 작성할 수 있습니다.
}
initLetter();

function saveDraft(event) {
  if (event.isComposing) return;
  try {
    sessionStorage.setItem(draftKey, textarea.value);
  } catch {
    // 저장소에 접근할 수 없어도 현재 편집은 계속합니다.
  }
}
// 입력 문자 검사가 끝난 값을 저장하도록 초기화 이후에 이벤트를 연결합니다.
textarea.addEventListener("input", saveDraft);
textarea.addEventListener("compositionend", saveDraft);

if (customFont) {
  try {
    const { familyName, url } = JSON.parse(sessionStorage.getItem("handdimi-letter-font"));
    await addHandwritingFont(url, familyName);
  } catch {
    document.querySelector("#letter-status").textContent = "내 폰트를 불러오지 못해 기본 폰트를 표시합니다.";
  }
}
