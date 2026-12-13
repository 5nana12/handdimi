import { afterPaint } from "./paint.js";
import { continueWork, decodeProjectFont, downloadFont, encodeProjectFont, loadUploadedFont, updateUploadedFont } from "./file.js";
import { exportNamedFont, getClearedUploadedLetters, getDrawnGlyphs, getGlyphs, readUploadedGlyphs, registerGlyphs } from "./font.js";
import { CHARACTER_GROUPS, HANDWRITING_CHARACTERS } from "./characters.js";
import { GLYPH_REFERENCE } from "./glyph-metrics.js";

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

let converting = false;
let hasGlyphs = false;

function setConverting(value) {
  converting = value;
  status.classList.toggle("is-loading", value);
  download.disabled = write.disabled = value || !hasGlyphs;
  uploadButton.disabled = value || !projectLoaded;
}

async function convertFont(useFont) {
  if (converting || !hasGlyphs) return;
  status.textContent = "폰트를 만들고 있어요";
  setConverting(true);
  try {
    await afterPaint();
    const name = fontName;
    const result = exportNamedFont(name, undefined, uploadedGlyphs);
    await useFont(result, name);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setConverting(false);
  }
}

download.addEventListener("click", () => convertFont((result, name) => {
  downloadFont(result, name);
  status.textContent = `설치하면 '${result.familyName}'로 표시돼요`;
}));

function createGlyphPreview(record, original) {
  const canvas = document.createElement("canvas");
  // 글자별로 꽉 채우면 c와 o처럼 키가 작은 글자의 획만 굵어 보입니다.
  const size = 200;
  // Figma 기준 글자 높이를 미리보기 캔버스에 맞춘 뒤 폰트 em 단위로 바꿉니다.
  const em = size * GLYPH_REFERENCE.capHeight / GLYPH_REFERENCE.height
    * GLYPH_REFERENCE.unitsPerEm / GLYPH_REFERENCE.capHeightUnits;
  const baselineY = size * GLYPH_REFERENCE.baseline / GLYPH_REFERENCE.height;
  canvas.width = canvas.height = size;
  canvas.classList.add("glyph-preview-at-scale");
  const context = canvas.getContext("2d");
  if (record) {
    const { imageData, baseline, fixedScale } = record.normalized;
    const source = document.createElement("canvas");
    source.width = imageData.width;
    source.height = imageData.height;
    source.getContext("2d").putImageData(imageData, 0, 0);
    const scale = fixedScale * em / 1000;
    context.drawImage(source, (size - source.width * scale) / 2, baselineY - baseline * scale,
      source.width * scale, source.height * scale);
  } else {
    const { x1, x2 } = original.getBoundingBox();
    original.draw(context, size / 2 - em * (x1 + x2) / 2000, baselineY, em);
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
  hasGlyphs = readyCount > 0;
  setConverting(converting);
}

write.addEventListener("click", () => convertFont(async ({ buffer }, familyName) => {
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error("편지에 사용할 폰트를 읽지 못했어요")));
    reader.readAsDataURL(new Blob([buffer], { type: "font/otf" }));
  });
  try {
    sessionStorage.setItem("handdimi-letter-font", JSON.stringify({ familyName, url }));
  } catch {
    throw new Error("편지에 사용할 폰트를 저장하지 못했어요");
  }
  const params = new URLSearchParams({ font: "custom" });
  if (uploadId) params.set("upload", uploadId);
  status.textContent = "";
  location.href = `./letter.html?${params}`;
}));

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
    const existing = new Set([...uploadedGlyphs.keys(), ...records.keys()]);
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
      status.textContent = `${selected.length}자를 가져왔어요`;
    });
  } catch {
    status.textContent = "템플릿 올리기 화면을 열지 못했어요";
  } finally {
    uploadButton.disabled = false;
  }
});

try {
  let buffer;
  if (uploadId) {
    const project = await loadUploadedFont(uploadId);
    if (!project) throw new Error("업로드한 폰트를 찾지 못했어요");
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
  status.textContent = "저장된 손글씨를 불러오지 못했어요";
}
