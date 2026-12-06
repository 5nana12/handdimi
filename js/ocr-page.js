import { saveUploadedFont } from "./file.js";

const dialog = document.querySelector("#ocr-dialog");
const form = document.querySelector("#ocr-form");
const fileField = document.querySelector("#ocr-file");
const status = document.querySelector("#ocr-status");
const review = document.querySelector("#ocr-review");
const grid = document.querySelector("#ocr-glyphs");
const scanButton = document.querySelector("#scan-handwriting");
const saveButton = document.querySelector("#save-ocr-font");
const closeButton = document.querySelector("#cancel-ocr");
let name;
let onSave;
let busy = false;
let candidates = [];

// 파일 처리 중 입력을 잠가 중복 분석과 저장을 막습니다.
function setBusy(value) {
  busy = value;
  fileField.disabled = scanButton.disabled = closeButton.disabled = value;
  review.disabled = value;
  saveButton.disabled = value || !candidates.some(({ checkbox }) => checkbox.checked);
}

function clearReview() {
  candidates = [];
  grid.replaceChildren();
  review.hidden = saveButton.hidden = true;
  status.textContent = "";
}

// 칸별 손글씨 미리보기를 표시하고, 체크를 해제해 저장할 글자를 고를 수 있게 했습니다.
function showReview(glyphs) {
  candidates = glyphs.map(glyph => {
    const item = document.createElement("label");
    item.className = "ocr-glyph";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    checkbox.addEventListener("change", () => setBusy(false));
    const caption = document.createElement("span");
    caption.textContent = glyph.character;
    const { imageData } = glyph.normalized;
    const canvas = document.createElement("canvas");
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext("2d").putImageData(imageData, 0, 0);
    canvas.setAttribute("aria-hidden", "true");
    item.append(checkbox, caption, canvas);
    grid.append(item);
    return { glyph, checkbox };
  });
  review.hidden = saveButton.hidden = false;
  status.textContent = `템플릿의 칸 라벨에 ${glyphs.length}자를 배정했습니다. 제외할 글자는 체크를 해제해 주세요.`;
}

export function openHandwritingUpload(fontName, handleSave) {
  name = fontName;
  onSave = handleSave;
  form.reset();
  clearReview();
  setBusy(false);
  dialog.showModal();
}

closeButton.addEventListener("click", () => dialog.close());
dialog.addEventListener("cancel", event => {
  if (busy) event.preventDefault();
});
fileField.addEventListener("change", clearReview);

// 작성한 템플릿을 분석한 뒤 저장 전에 칸별 미리보기를 엽니다.
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !fileField.files.length) return;
  clearReview();
  setBusy(true);
  status.textContent = "템플릿에서 글자를 분리하고 있습니다.";
  try {
    const { scanHandwriting } = await import("./ocr.js");
    showReview(await scanHandwriting(fileField.files[0]));
  } catch (error) {
    status.textContent = error.message || "파일을 읽지 못했습니다.";
  } finally {
    setBusy(false);
  }
});

// 선택한 글자를 같은 폰트로 저장하고 목록을 갱신합니다. OTF 다운로드는 글자 목록에서 실행합니다.
saveButton.addEventListener("click", async () => {
  if (busy) return;
  const glyphs = candidates.filter(({ checkbox }) => checkbox.checked).map(({ glyph }) => glyph);
  if (!glyphs.length) return;
  setBusy(true);
  status.textContent = "OTF 폰트를 만들고 있습니다.";
  try {
    const { createHandwritingFont } = await import("./ocr.js");
    const { buffer } = createHandwritingFont(name, glyphs);
    const project = {
      name, buffer, glyphCount: glyphs.length, characters: glyphs.map(({ character }) => character),
      savedAt: Date.now(),
    };
    const id = await saveUploadedFont(project);
    onSave({ ...project, id });
    dialog.close();
  } catch (error) {
    status.textContent = error.message || "폰트 생성 또는 저장에 실패했습니다.";
  } finally {
    setBusy(false);
  }
});
