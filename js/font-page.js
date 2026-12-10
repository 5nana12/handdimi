import { continueWork, decodeProjectFont, downloadFont, encodeProjectFont, loadUploadedFont, updateUploadedFont } from "./file.js";
import { exportNamedFont, getClearedUploadedLetters, getDrawnGlyphs, getGlyphs, readUploadedGlyphs, registerGlyphs } from "./font.js";
import { CHARACTER_GROUPS, HANDWRITING_CHARACTERS } from "./characters.js";

const grid = document.querySelector("#glyph-grid");
const filters = document.querySelector("#glyph-filters");
const count = document.querySelector("#glyph-count");
const uploadId = new URLSearchParams(location.search).get("upload");
const smallPunctuation = new Set([...".,:;'\"‘’“”"]);
let uploadedGlyphs = new Map();
let data;
let fontName = "나의 첫 손글씨";
const uploadButton = document.querySelector("#upload-template");
const progress = document.querySelector("#glyph-progress");
progress.max = HANDWRITING_CHARACTERS.length;
const back = document.querySelector("#overview-return");
if (uploadId) back.href = `./draw.html?${new URLSearchParams({ upload: uploadId })}`;
let projectLoaded = false;
// 전체목록·대문자·소문자·특수기호·숫자를 골라 볼 수 있게 했습니다.
let selectedGroup = { label: "전체", characters: HANDWRITING_CHARACTERS };

for (const group of [selectedGroup, ...CHARACTER_GROUPS]) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn";
  button.textContent = group.label;
  button.setAttribute("aria-controls", grid.id);
  button.setAttribute("aria-pressed", String(group === selectedGroup));
  button.addEventListener("click", () => {
    selectedGroup = group;
    for (const filter of filters.children) {
      filter.setAttribute("aria-pressed", String(filter === button));
    }
    renderGlyphs();
  });
  filters.append(button);
}
const download = document.querySelector("#download-font");
const write = document.querySelector("#write-letter");
const status = document.querySelector("#font-status");

// 이 화면에서 업로드 원본과 추가 획을 합친 OTF를 다운로드합니다.
download.addEventListener("click", () => {
  try {
    const displayName = fontName;
    const result = exportNamedFont(displayName, undefined, uploadedGlyphs);
    downloadFont(result, displayName);
    status.textContent = `설치 후 폰트 이름: ${result.familyName}`;
  } catch (error) {
    status.textContent = error.message;
  }
});

function createGlyphPreview(record, original) {
  const canvas = document.createElement("canvas");
  if (record) {
    const { imageData } = record.normalized;
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext("2d").putImageData(imageData, 0, 0);
  } else {
    // 글자별로 꽉 채우면 c와 o처럼 키가 작은 글자의 획만 굵어 보입니다.
    const { x1, x2 } = original.getBoundingBox();
    const size = 200;
    canvas.width = canvas.height = size;
    canvas.classList.add("glyph-preview-at-scale");
    original.draw(canvas.getContext("2d"), size * (0.5 - (x1 + x2) / 2000), size * 0.8, size);
  }
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

// 각 칸은 해당 글자의 그리기 화면으로 이동하는 링크입니다.
function renderGlyphs() {
  const records = new Map(getGlyphs().map(record => [record.character, record]));
  // 분류를 바꿔도 진행도는 전체 글자 기준으로 표시하고, 원본과 획이 모두 있는 글자는 한 번만 셉니다.
  const readyCount = new Set([...records.keys(), ...uploadedGlyphs.keys()]).size;
  const cells = Array.from(selectedGroup.characters, character => {
    const record = records.get(character);
    const original = uploadedGlyphs.get(character);
    const ready = Boolean(record || original);
    const item = document.createElement("div");
    item.setAttribute("role", "listitem");
    const cell = document.createElement(projectLoaded ? "a" : "span");
    cell.className = "letter-cell";
    // 마침표나 따옴표의 작은 윤곽이 일반 글자 크기까지 확대되지 않게 합니다.
    cell.classList.toggle("letter-cell-small-mark", smallPunctuation.has(character));
    cell.dataset.letter = character;
    cell.textContent = character;
    if (projectLoaded) {
      if (!readyCount && character === (data?.selectedLetter ?? HANDWRITING_CHARACTERS[0])) {
        cell.setAttribute("aria-current", "true");
      }
      const params = new URLSearchParams({ letter: character });
      if (uploadId) params.set("upload", uploadId);
      cell.href = `./draw.html?${params}`;
      cell.setAttribute("aria-label", `${character} ${ready ? "이어 그리기" : "그리기"}`);
    }
    if (ready) {
      cell.append(createGlyphPreview(record, original));
    }
    item.append(cell);
    return item;
  });
  grid.setAttribute("aria-label", selectedGroup.label);
  grid.replaceChildren(...cells);
  const completed = document.createElement("strong");
  completed.textContent = readyCount;
  count.replaceChildren(completed, ` / ${HANDWRITING_CHARACTERS.length}`);
  progress.value = readyCount;
  download.disabled = write.disabled = records.size === 0 && uploadedGlyphs.size === 0;
  uploadButton.disabled = !projectLoaded;
}

write.addEventListener("click", () => {
  try {
    const familyName = fontName;
    const { buffer } = exportNamedFont(familyName, undefined, uploadedGlyphs);
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      try {
        sessionStorage.setItem("handdimi-letter-font", JSON.stringify({ familyName, url: reader.result }));
        // 편지에서 전체 보기로 돌아갈 때 같은 업로드 폰트를 열 수 있도록 ID를 전달합니다.
        const params = new URLSearchParams({ font: "custom" });
        if (uploadId) params.set("upload", uploadId);
        location.href = `./letter.html?${params}`;
      } catch {
        status.textContent = "편지에 사용할 폰트를 저장하지 못했습니다.";
      }
    });
    reader.addEventListener("error", () => {
      status.textContent = "편지에 사용할 폰트를 읽지 못했습니다.";
    });
    reader.readAsDataURL(new Blob([buffer], { type: "font/otf" }));
  } catch (error) {
    status.textContent = error.message;
  }
});

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});

for (const event of ["handdimi:glyphs-registered", "handdimi:glyph-registered", "handdimi:glyphs-changed"]) {
  window.addEventListener(event, renderGlyphs);
}

renderGlyphs();

// 가져온 OTF와 직접 그린 획을 다시 읽어 화면, 다운로드, 편지에 같은 글자를 사용합니다.
function showProject(buffer) {
  uploadedGlyphs = buffer ? readUploadedGlyphs(buffer) : new Map();
  for (const letter of getClearedUploadedLetters(data, uploadedGlyphs.keys())) {
    uploadedGlyphs.delete(letter);
  }
  registerGlyphs(getDrawnGlyphs(data, uploadedGlyphs), { replace: true });
}

uploadButton.addEventListener("click", async () => {
  uploadButton.disabled = true;
  try {
    const { openHandwritingUpload } = await import("./ocr-page.js");
    const records = new Map(getGlyphs().map(record => [record.character, record]));
    const existing = new Map([...new Set([...uploadedGlyphs.keys(), ...records.keys()])]
      .map(character => [character, createGlyphPreview(records.get(character), uploadedGlyphs.get(character))]));
    openHandwritingUpload(existing, async selected => {
      // 선택한 글자만 원본 OTF에 병합합니다. 같은 글자의 기존 획도 비워야 새 글자가 그대로 표시됩니다.
      const { buffer } = exportNamedFont(fontName, selected, uploadedGlyphs);
      const selectedLetters = new Set(selected.map(({ character }) => character));
      const letterStrokes = Object.fromEntries(Object.entries(data?.letterStrokes ?? {})
        .filter(([character]) => !selectedLetters.has(character)));
      const characters = [...readUploadedGlyphs(buffer).keys()];
      const nextData = { ...data, letterStrokes, originalCharacters: characters, clearedUploadedLetters: [] };
      if (uploadId) {
        await updateUploadedFont(uploadId, { buffer, data: nextData, characters, glyphCount: characters.length });
      } else {
        nextData.templateFont = encodeProjectFont(buffer);
        await continueWork("save", nextData);
      }
      data = nextData;
      showProject(buffer);
      status.textContent = `${selected.length}자를 가져왔습니다.`;
    });
  } catch {
    status.textContent = "템플릿 올리기 화면을 열지 못했습니다.";
  } finally {
    uploadButton.disabled = false;
  }
});

try {
  let buffer;
  if (uploadId) {
    const project = await loadUploadedFont(uploadId);
    if (!project) throw new Error("업로드한 폰트를 찾지 못했습니다.");
    fontName = project.name;
    data = project.data;
    buffer = project.buffer;
  } else {
    fontName = localStorage.getItem("handdimi-active-name") || fontName;
    data = (await continueWork("load"))?.data;
    buffer = decodeProjectFont(data);
  }
  projectLoaded = true;
  showProject(buffer);
} catch {
  projectLoaded = false;
  renderGlyphs();
  status.textContent = "저장된 손글씨를 불러오지 못했습니다.";
}
