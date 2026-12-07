import { continueWork, listUploadedFonts } from "./file.js";
import { HANDWRITING_CHARACTERS as letters } from "./characters.js";

const nameKey = "handdimi-active-name";
const archiveKey = "handdimi-font-archive";
const status = document.querySelector("#library-status");
const dialog = document.querySelector("#new-font-dialog");
const form = document.querySelector("#new-font-form");
const nameField = document.querySelector("#new-font-name");
const newButton = document.querySelector("#new-font");
const rows = document.querySelector("#font-rows");
let active;
let archive;
let switching = false;

// 보관한 폰트를 선택하면 대상에 따라 글자 목록이나 그리기 화면을 엽니다.
async function openProject(project, nextArchive, destination = "./draw.html") {
  if (switching) return;
  switching = true;
  try {
    if (active) {
      localStorage.setItem(archiveKey, JSON.stringify([...archive, active]));
    }
    await continueWork("save", project.data);
    localStorage.setItem(archiveKey, JSON.stringify(nextArchive));
    localStorage.setItem(nameKey, project.name);
    location.href = destination;
  } catch {
    const error = dialog.open ? document.querySelector("#new-font-status") : status;
    error.textContent = "작업을 열 수 없습니다. 브라우저 저장 공간을 확인해 주세요.";
    switching = false;
  }
}

function writtenLetters(project) {
  return letters.filter(letter => project.data?.letterStrokes?.[letter]?.length);
}

// 첫 빈 글자부터 열고, 모두 채웠으면 마지막 글자부터 엽니다.
function nextLetter(written) {
  return letters.find(letter => !written.has(letter)) ?? letters.at(-1);
}

function makeAction(text, destination, handler) {
  const action = document.createElement(handler ? "button" : "a");
  action.className = "text-button";
  action.textContent = text;
  if (handler) {
    action.type = "button";
    action.addEventListener("click", handler);
  } else {
    action.href = destination;
  }
  return action;
}

// 직접 그린 폰트 행에 글자 목록과 이어 그리기 버튼을 표시합니다.
function appendProject(project, index) {
  const drawn = new Set(writtenLetters(project));
  const letter = nextLetter(drawn);
  const row = rows.insertRow();
  row.insertCell().textContent = project.name;
  row.insertCell().textContent = `${drawn.size} / ${letters.length}`;
  row.insertCell().textContent = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short",
  }).format(project.savedAt);
  const actions = document.createElement("div");
  actions.className = "library-actions";
  const destinations = [
    ["글자 목록 보기 →", "./font.html"],
    [`${letter}부터 이어 그리기 →`, `./draw.html?${new URLSearchParams({ letter })}`],
  ];
  for (const [text, destination] of destinations) {
    const activate = index === -1 ? null : () => openProject(project,
      [...archive.filter((_, i) => i !== index), ...(active ? [active] : [])], destination);
    actions.append(makeAction(text, destination, activate));
  }
  row.insertCell().append(actions);
}

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});

newButton.addEventListener("click", () => dialog.showModal());
document.querySelector("#cancel-new-font").addEventListener("click", () => dialog.close());
nameField.addEventListener("input", () => nameField.setCustomValidity(""));
function getProjectName() {
  const name = nameField.value.trim();
  if (!name) {
    nameField.setCustomValidity("폰트 이름을 입력해 주세요.");
    nameField.reportValidity();
    return null;
  }
  return name;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const name = getProjectName();
  if (!name) return;
  openProject({ name, data: { letterStrokes: {}, currentIndex: 0 } },
    active ? [...archive, active] : archive);
});

// 새 폰트 만들기에서 템플릿 업로드 창으로 연결합니다.
document.querySelector("#upload-handwriting").addEventListener("click", async event => {
  const name = getProjectName();
  if (!name || !nameField.reportValidity() || switching) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { openHandwritingUpload } = await import("./ocr-page.js");
    if (!dialog.open || switching) return;
    dialog.close();
    openHandwritingUpload(name, appendUploadedFont);
  } catch {
    document.querySelector("#new-font-status").textContent = "업로드 화면을 열지 못했습니다.";
  } finally {
    button.disabled = false;
  }
});

// 원본과 추가로 그린 글자를 합쳐 진행도를 표시하고, 해당 업로드로 연결합니다.
function appendUploadedFont(project) {
  const row = rows.insertRow(0);
  row.insertCell().textContent = project.name;
  const drawn = writtenLetters(project);
  const cleared = new Set(project.data?.clearedUploadedLetters);
  const original = project.characters ?? project.data?.originalCharacters;
  const written = new Set([...(original ?? []).filter(letter => !cleared.has(letter)), ...drawn]);
  const progress = row.insertCell();
  progress.textContent = `${Math.max(project.glyphCount, written.size)} / ${letters.length}`;
  row.insertCell().textContent = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short",
  }).format(project.savedAt);
  const overview = makeAction("글자 목록 보기 →", `./font.html?${new URLSearchParams({ upload: project.id })}`);
  const actions = document.createElement("div");
  actions.className = "library-actions";
  actions.append(overview);
  row.insertCell().append(actions);

  function addResumeLink() {
    const letter = nextLetter(written);
    progress.textContent = `${written.size} / ${letters.length}`;
    const destination = `./draw.html?${new URLSearchParams({ upload: project.id, letter })}`;
    actions.append(makeAction(`${letter}부터 이어 그리기 →`, destination));
  }

  if (original) {
    addResumeLink();
  } else {
    // 이전 업로드에는 문자 목록이 없어 OTF의 문자 매핑에서 복원합니다.
    import("./font.js").then(({ readUploadedGlyphs }) => {
      for (const character of readUploadedGlyphs(project.buffer).keys()) {
        if (!cleared.has(character)) written.add(character);
      }
      addResumeLink();
    }).catch(() => {
      status.textContent = "저장된 업로드 폰트의 글자 목록을 읽지 못했습니다.";
    });
  }
  document.querySelector("#empty-library").hidden = true;
  document.querySelector("#font-library").hidden = false;
}

try {
  const saved = await continueWork("load");
  active = saved && { ...saved, name: localStorage.getItem(nameKey) || "나의 첫 손글씨" };
  archive = JSON.parse(localStorage.getItem(archiveKey) || "[]");
  if (active) appendProject(active, -1);
  archive.forEach(appendProject);
  document.querySelector("#empty-library").hidden = Boolean(rows.rows.length);
  document.querySelector("#font-library").hidden = !rows.rows.length;
  newButton.disabled = false;
  const uploadedFonts = await listUploadedFonts();
  uploadedFonts.sort((a, b) => a.savedAt - b.savedAt).forEach(appendUploadedFont);
} catch {
  status.textContent = "저장된 폰트 목록을 불러오지 못했습니다.";
}
