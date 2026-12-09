import { continueWork, downloadFont, loadUploadedFont } from "./file.js";
import { exportNamedFont, getClearedUploadedLetters, getDrawnGlyphs, getGlyphs, readUploadedGlyphs, registerGlyphs } from "./font.js";
import { CHARACTER_GROUPS, HANDWRITING_CHARACTERS } from "./characters.js";

const grid = document.querySelector("#glyph-grid");
const filters = document.querySelector("#glyph-filters");
const count = document.querySelector("#glyph-count");
const uploadId = new URLSearchParams(location.search).get("upload");
let uploadedGlyphs = new Map();
let projectLoaded = false;
// 전체목록·대문자·소문자·특수기호·숫자를 골라 볼 수 있게 했습니다.
let selectedGroup = { label: "전체목록", characters: HANDWRITING_CHARACTERS };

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
const name = document.querySelector("#family-name");
const download = document.querySelector("#download-font");
const write = document.querySelector("#write-letter");
const status = document.querySelector("#font-status");

// 이 화면에서 업로드 원본과 추가 획을 합친 OTF를 다운로드합니다.
download.addEventListener("click", () => {
  if (!name.reportValidity()) return;
  try {
    const displayName = name.value.trim() || "나의 첫 손글씨";
    const result = exportNamedFont(displayName, undefined, uploadedGlyphs);
    downloadFont(result, displayName);
    status.textContent = `설치 후 폰트 이름: ${result.familyName}`;
  } catch (error) {
    status.textContent = error.message;
  }
});

// 작성된 글자와 빈 칸을 함께 표시하고, 각 칸을 해당 글자의 그리기 화면에 연결합니다.
function renderGlyphs() {
  const records = new Map(getGlyphs().map(record => [record.character, record]));
  let readyCount = 0;
  const cells = Array.from(selectedGroup.characters, character => {
    const record = records.get(character);
    const original = uploadedGlyphs.get(character);
    const ready = Boolean(record || original);
    const item = document.createElement("div");
    item.setAttribute("role", "listitem");
    const cell = document.createElement(projectLoaded ? "a" : "span");
    cell.className = "letter-cell";
    cell.dataset.letter = character;
    cell.textContent = character;
    if (projectLoaded) {
      const params = new URLSearchParams({ letter: character });
      if (uploadId) params.set("upload", uploadId);
      cell.href = `./draw.html?${params}`;
      cell.setAttribute("aria-label", `${character} ${ready ? "이어 그리기" : "그리기"}`);
    }
    if (ready) {
      readyCount += 1;
      const canvas = document.createElement("canvas");
      if (record) {
        const { imageData } = record.normalized;
        canvas.width = imageData.width;
        canvas.height = imageData.height;
        canvas.getContext("2d").putImageData(imageData, 0, 0);
      } else {
        const { x1, y1, x2, y2 } = original.getBoundingBox();
        const scale = 100 / Math.max(1, x2 - x1, y2 - y1);
        canvas.width = Math.ceil((x2 - x1) * scale) + 4;
        canvas.height = Math.ceil((y2 - y1) * scale) + 4;
        original.draw(canvas.getContext("2d"), 2 - x1 * scale, 2 + y2 * scale, 1000 * scale);
      }
      canvas.setAttribute("aria-hidden", "true");
      cell.append(canvas);
    }
    item.append(cell);
    return item;
  });
  grid.setAttribute("aria-label", selectedGroup.label);
  grid.replaceChildren(...cells);
  count.textContent = `${readyCount} / ${selectedGroup.characters.length}`;
  download.disabled = write.disabled = records.size === 0 && uploadedGlyphs.size === 0;
  document.querySelector("#continue-drawing-hint").hidden = !projectLoaded;
}

write.addEventListener("click", () => {
  if (!name.reportValidity()) return;
  try {
    const familyName = name.value.trim() || "나의 첫 손글씨";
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

// 업로드 폰트에서는 원본과 추가 획을 함께 불러오고, 일반 작업에서는 현재 그리기 기록을 읽습니다.
try {
  let data;
  if (uploadId) {
    const back = document.querySelector("#overview-return");
    back.href = "./file.html";
    back.textContent = "내 폰트 목록";
    const project = await loadUploadedFont(uploadId);
    if (!project) throw new Error("업로드한 폰트를 찾지 못했습니다.");
    name.value = project.name;
    data = project.data;
    uploadedGlyphs = readUploadedGlyphs(project.buffer);
    for (const letter of getClearedUploadedLetters(data, uploadedGlyphs.keys())) uploadedGlyphs.delete(letter);
  } else {
    name.value = localStorage.getItem("handdimi-active-name") || name.value;
    data = (await continueWork("load"))?.data;
  }
  const glyphs = getDrawnGlyphs(data, uploadedGlyphs);
  projectLoaded = true;
  if (glyphs.length) registerGlyphs(glyphs);
  else renderGlyphs();
} catch {
  projectLoaded = false;
  renderGlyphs();
  status.textContent = "저장된 손글씨를 불러오지 못했습니다.";
}
