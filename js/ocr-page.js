import { afterPaint } from "./paint.js";
import { HANDWRITING_CHARACTERS } from "./characters.js";

const dialog = document.querySelector("#ocr-dialog");
const form = document.querySelector("#ocr-form");
const title = document.querySelector("#ocr-title");
const uploadFields = document.querySelector("#ocr-upload-fields");
const fileField = document.querySelector("#ocr-file");
const fileName = document.querySelector("#ocr-file-name");
const status = document.querySelector("#ocr-status");
const fileError = document.querySelector("#ocr-file-error");
const review = document.querySelector("#ocr-review");
const filters = document.querySelector("#ocr-filters");
const grid = document.querySelector("#ocr-glyphs");
const selection = document.querySelector("#ocr-selection");
const selectAllButton = document.querySelector("#ocr-select-all");
const scanButton = document.querySelector("#scan-handwriting");
const saveButton = document.querySelector("#save-ocr-font");
const closeButton = document.querySelector("#cancel-ocr");
let onSave;
let existing;
let busy = false;
let candidates = new Map();
let selected = new Set();
let visibleCandidates = [];

// 선택 여부는 탭을 바꿔도 유지하고, 선택 수는 현재 탭의 글자만 집계합니다.
function updateSelection() {
  const visibleSelected = visibleCandidates.filter(character => selected.has(character)).length;
  selection.textContent = `${visibleCandidates.length}자 중 ${visibleSelected}자 선택`;
  selectAllButton.hidden = !visibleCandidates.length;
  selectAllButton.textContent = visibleSelected === visibleCandidates.length ? "전체 해제" : "전체 선택";
  saveButton.textContent = selected.size ? `${selected.size}자 가져오기` : "가져오기";
  saveButton.disabled = busy || !selected.size;
}

function setBusy(value) {
  busy = value;
  status.classList.toggle("is-loading", value);
  fileField.disabled = scanButton.disabled = closeButton.disabled = value;
  uploadFields.inert = review.inert = value;
  updateSelection();
}

function showUpload() {
  candidates.clear();
  selected.clear();
  visibleCandidates = [];
  status.textContent = fileError.textContent = "";
  fileName.textContent = fileField.files[0]?.name ?? "선택된 파일 없음";
  title.textContent = "템플릿 올리기";
  closeButton.textContent = "취소";
  review.hidden = saveButton.hidden = true;
  uploadFields.hidden = scanButton.hidden = false;
}

function renderReview(filter) {
  for (const button of filters.children) {
    const group = button.dataset.filter;
    button.setAttribute("aria-pressed", String(group === filter));
  }
  const characters = filter === "all" ? HANDWRITING_CHARACTERS :
    [...candidates.keys()].filter(character => existing.has(character) === (filter === "existing"));
  visibleCandidates = characters.filter(character => candidates.has(character));
  grid.replaceChildren(...characters.map(character => {
    const candidate = candidates.get(character);
    const item = document.createElement(candidate ? "label" : "div");
    item.className = "ocr-glyph";
    const caption = document.createElement("span");
    caption.textContent = character;
    item.append(caption);
    const previous = existing.get(character);
    if (previous) {
      previous.classList.add("ocr-existing");
      item.append(previous);
    }
    if (candidate) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(character);
      checkbox.setAttribute("aria-label", `${character} ${existing.has(character) ? "덮어쓰기" : "추가"}`);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selected.add(character);
        else selected.delete(character);
        updateSelection();
      });
      const preview = document.createElement("img");
      preview.alt = "";
      preview.src = candidate.preview;
      item.append(checkbox, preview);
    }
    return item;
  }));
  if (!characters.length) {
    const empty = document.createElement("p");
    empty.className = "ocr-empty";
    empty.textContent = "이 분류에 가져올 글자가 없어요.";
    grid.append(empty);
  }
  grid.scrollTop = 0;
  updateSelection();
}

export function openHandwritingUpload(existingCharacters, handleSave) {
  existing = existingCharacters;
  onSave = handleSave;
  form.reset();
  showUpload();
  setBusy(false);
  dialog.showModal();
}

filters.addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (button) renderReview(button.dataset.filter);
});
selectAllButton.addEventListener("click", () => {
  const checked = visibleCandidates.some(character => !selected.has(character));
  for (const character of visibleCandidates) {
    if (checked) selected.add(character);
    else selected.delete(character);
  }
  for (const checkbox of grid.querySelectorAll("input")) checkbox.checked = checked;
  updateSelection();
});
closeButton.addEventListener("click", () => {
  if (review.hidden) dialog.close();
  else {
    showUpload();
    fileField.focus();
  }
});
dialog.addEventListener("cancel", event => {
  if (busy) event.preventDefault();
});
fileField.addEventListener("change", () => {
  fileName.textContent = fileField.files[0]?.name ?? "선택된 파일 없음";
  status.textContent = fileError.textContent = "";
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !review.hidden) return;
  if (!fileField.files.length) {
    fileField.focus();
    fileError.textContent = "작성한 템플릿 파일을 선택해 주세요";
    return;
  }
  setBusy(true);
  status.textContent = "글자를 나누고 있어요";
  try {
    await afterPaint();
    const { scanHandwriting, previewScannedGlyph } = await import("./ocr.js");
    for (const glyph of await scanHandwriting(fileField.files[0])) {
      candidates.set(glyph.character, {
        glyph,
        preview: `data:image/svg+xml,${encodeURIComponent(previewScannedGlyph(glyph))}`,
      });
    }
    selected = new Set([...candidates.keys()].filter(character => !existing.has(character)));
    status.textContent = "";
    title.textContent = "글자 확인하기";
    closeButton.textContent = "이전";
    uploadFields.hidden = scanButton.hidden = true;
    review.hidden = saveButton.hidden = false;
    renderReview("all");
  } catch (error) {
    status.textContent = error.message || "파일을 읽지 못했어요";
  } finally {
    setBusy(false);
    if (!review.hidden) filters.firstElementChild.focus();
  }
});

saveButton.addEventListener("click", async () => {
  if (busy || !selected.size) return;
  setBusy(true);
  status.textContent = "글자를 저장하고 있어요";
  try {
    await afterPaint();
    await onSave([...selected].map(character => candidates.get(character).glyph));
    dialog.close();
  } catch (error) {
    status.textContent = error.message || "글자를 저장하지 못했어요";
  } finally {
    setBusy(false);
  }
});
