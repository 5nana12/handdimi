import { continueWork, deleteActiveWork, deleteUploadedFont, listUploadedFonts, updateUploadedFont } from "./file.js";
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
    // 기존 작업을 보관할 공간이 있는지 먼저 확인하고, 작업 저장이 실패하면 목록과 이름을 복원합니다.
    const previousArchive = localStorage.getItem(archiveKey);
    const previousName = localStorage.getItem(nameKey);
    try {
      localStorage.setItem(archiveKey, JSON.stringify(nextArchive));
      localStorage.setItem(nameKey, project.name);
      await continueWork("save", project.data);
    } catch (error) {
      if (previousArchive === null) localStorage.removeItem(archiveKey);
      else localStorage.setItem(archiveKey, previousArchive);
      if (previousName === null) localStorage.removeItem(nameKey);
      else localStorage.setItem(nameKey, previousName);
      throw error;
    }
    location.href = destination;
  } catch {
    const error = dialog.open ? document.querySelector("#new-font-status") : status;
    error.textContent = "작업을 열 수 없어요. 브라우저 저장 공간을 확인해 주세요";
    switching = false;
  }
}

// 진행도에는 템플릿에서 가져온 글자와 직접 그린 글자가 모두 포함됩니다.
function writtenLetters(project) {
  const original = project.characters ?? project.data?.originalCharacters ?? [];
  const cleared = new Set(project.data?.clearedUploadedLetters);
  return letters.filter(letter => project.data?.letterStrokes?.[letter]?.length ||
    (original.includes(letter) && !cleared.has(letter)));
}

const projectDialog = document.querySelector("#project-dialog");
const projectForm = document.querySelector("#project-form");
const renameField = document.querySelector("#rename-field");
const renameInput = document.querySelector("#rename-font");
const confirmButton = document.querySelector("#confirm-project");
let pendingAction;
let openMenu;

function promptProjectAction(project, index, action) {
  const rename = action === "rename";
  pendingAction = { project, index, rename };
  document.querySelector("#project-title").textContent = rename ? "이름 바꾸기" : `${project.name}를 삭제할까요?`;
  document.querySelector("#project-status").textContent = "";
  renameField.hidden = renameInput.disabled = !rename;
  renameInput.required = rename;
  renameInput.value = project.name;
  confirmButton.textContent = rename ? "저장" : "삭제";
  projectDialog.showModal();
}

document.querySelector("#cancel-project").addEventListener("click", () => projectDialog.close());
projectDialog.addEventListener("cancel", event => {
  if (switching) event.preventDefault();
});
// 같은 확인 창에서 이름 변경과 삭제를 처리하고, 폰트가 저장된 위치에 변경 사항을 반영합니다.
projectForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (switching) return;
  const { project, index, rename } = pendingAction;
  const name = renameInput.value.trim();
  if (rename && !name) {
    renameInput.focus();
    document.querySelector("#project-status").textContent = "폰트 이름을 입력해 주세요";
    return;
  }
  switching = confirmButton.disabled = true;
  document.querySelector("#cancel-project").disabled = true;
  try {
    if (project.id) {
      if (rename) await updateUploadedFont(project.id, { name });
      else await deleteUploadedFont(project.id);
    } else if (index === -1) {
      if (rename) localStorage.setItem(nameKey, name);
      else {
        await deleteActiveWork();
        localStorage.removeItem(nameKey);
      }
    } else {
      const next = rename ? archive.map((item, i) => i === index ? { ...item, name } : item) :
        archive.filter((_, i) => i !== index);
      localStorage.setItem(archiveKey, JSON.stringify(next));
    }
    location.reload();
  } catch {
    document.querySelector("#project-status").textContent = "변경 사항을 저장하지 못했어요";
    switching = confirmButton.disabled = false;
    document.querySelector("#cancel-project").disabled = false;
  }
});

document.addEventListener("click", event => {
  if (openMenu && !openMenu.contains(event.target)) openMenu.open = false;
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && openMenu?.open && !projectDialog.open) {
    openMenu.open = false;
    openMenu.querySelector("summary").focus();
  }
});

function setProgress(cell, count) {
  const text = document.createElement("span");
  const completed = document.createElement("strong");
  completed.textContent = count;
  text.append(completed, ` / ${letters.length}`);
  const bar = document.createElement("progress");
  bar.max = letters.length;
  bar.value = count;
  bar.setAttribute("aria-label", "폰트 진행도");
  const item = document.createElement("div");
  item.className = "library-progress";
  item.append(text, bar);
  cell.replaceChildren(item);
}

function appendProject(project, index) {
  const row = rows.insertRow();
  const link = document.createElement("a");
  const written = writtenLetters(project);
  row.insertCell().append(link);
  const progressCell = row.insertCell();
  let completed = written.length;
  if (project.id && !project.characters && !project.data?.originalCharacters) {
    completed = Math.max(completed, project.glyphCount || 0);
    import("./font.js").then(({ readUploadedGlyphs, getClearedUploadedLetters }) => {
      const original = [...readUploadedGlyphs(project.buffer).keys()];
      const cleared = getClearedUploadedLetters(project.data, original);
      setProgress(progressCell, new Set([...written, ...original.filter(letter => !cleared.has(letter))]).size);
    }).catch(() => {
      status.textContent = "저장된 업로드 폰트의 글자 목록을 읽지 못했어요";
    });
  }
  setProgress(progressCell, completed);
  row.insertCell().textContent = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short",
  }).format(project.savedAt);

  const destination = project.id ? `./font.html?${new URLSearchParams({ upload: project.id })}` : "./font.html";
  link.href = destination;
  link.textContent = project.name;
  if (!project.id && index !== -1) {
    link.addEventListener("click", event => {
      event.preventDefault();
      openProject(project, [...archive.filter((_, i) => i !== index), ...(active ? [active] : [])], destination);
    });
  }

  const menu = document.createElement("details");
  menu.className = "library-menu";
  const trigger = document.createElement("summary");
  const icon = document.createElement("img");
  icon.src = "./assets/img/figma-more.svg";
  icon.alt = "";
  trigger.append(icon);
  trigger.setAttribute("aria-label", `${project.name} 더보기`);
  const actions = document.createElement("div");
  actions.className = "library-menu-actions";
  for (const [action, label] of [["rename", "이름 바꾸기"], ["delete", "삭제"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      menu.open = false;
      trigger.focus();
      promptProjectAction(project, index, action);
    });
    actions.append(button);
  }
  menu.addEventListener("toggle", () => {
    if (!menu.open) return;
    if (openMenu && openMenu !== menu) openMenu.open = false;
    openMenu = menu;
  });
  menu.append(trigger, actions);
  row.insertCell().append(menu);
  row.addEventListener("click", event => {
    if (event.defaultPrevented || event.target.closest("a, .library-menu")) return;
    link.click();
  });
}

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});

  // 이전에 취소했던 이름과 오류를 지워, 창을 열 때마다 placeholder만 표시합니다.
newButton.addEventListener("click", () => {
  form.reset();
  document.querySelector("#new-font-status").textContent = "";
  dialog.showModal();
});
document.querySelector("#cancel-new-font").addEventListener("click", () => dialog.close());
nameField.addEventListener("input", () => document.querySelector("#new-font-status").textContent = "");
renameInput.addEventListener("input", () => document.querySelector("#project-status").textContent = "");
function getProjectName() {
  const name = nameField.value.trim();
  if (!name) {
    nameField.focus();
    document.querySelector("#new-font-status").textContent = "폰트 이름을 입력해 주세요";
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

try {
  const saved = await continueWork("load");
  active = saved && { ...saved, name: localStorage.getItem(nameKey) || "나의 첫 손글씨" };
  archive = JSON.parse(localStorage.getItem(archiveKey) || "[]");
  const uploadedFonts = await listUploadedFonts();
  const projects = [
    ...(active ? [{ project: active, index: -1 }] : []),
    ...archive.map((project, index) => ({ project, index })),
    ...uploadedFonts.map(project => ({ project })),
  ];
  projects.sort((left, right) => right.project.savedAt - left.project.savedAt);
  for (const { project, index } of projects) appendProject(project, index);
  document.querySelector("#empty-library").hidden = Boolean(rows.rows.length);
  document.querySelector("#font-library").hidden = false;
  newButton.disabled = false;
} catch {
  status.textContent = "저장된 폰트 목록을 불러오지 못했어요";
}
