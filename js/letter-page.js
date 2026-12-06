import { loadLetterStyles } from "./main.js";
import { addHandwritingFont, initLetter } from "./letter.js";

const preview = document.querySelector("#preview");
const download = document.querySelector("#btn-download");

const previewObserver = new MutationObserver(() => {
  if (preview.querySelector("canvas")) {
    download.disabled = false;
    previewObserver.disconnect();
  }
});
previewObserver.observe(preview, { childList: true });

// 공통 모듈에서 기본 손글씨 폰트 스타일을 불러온 뒤 편지를 초기화합니다.
await loadLetterStyles();
initLetter();
if (new URLSearchParams(location.search).get("font") === "custom") {
  try {
    const { familyName, url } = JSON.parse(sessionStorage.getItem("handdimi-letter-font"));
    await addHandwritingFont(url, familyName);
  } catch {
    document.querySelector("#letter-status").textContent = "내 폰트를 불러오지 못해 기본 폰트를 표시합니다.";
  }
}
