import { p5 } from "./main.js";
import { continueWork, decodeProjectFont, loadUploadedFont, saveUploadedWork } from "./file.js";
import { DIGITS, ENGLISH_LETTERS, HANDWRITING_CHARACTERS, LEGACY_PUNCTUATION, measureGuideLetter } from "./characters.js";
import { GLYPH_REFERENCE, referenceYToCanvas } from "./glyph-metrics.js";

const CANVAS_WIDTH = 1118;
const CANVAS_HEIGHT = 420;
const PEN_SIZE = 18;
const HISTORY_LIMIT = 50;

const CAP_Y = referenceYToCanvas(GLYPH_REFERENCE.capLine, CANVAS_HEIGHT);
const MID_Y = referenceYToCanvas(GLYPH_REFERENCE.midLine, CANVAS_HEIGHT);
const BASELINE_Y = referenceYToCanvas(GLYPH_REFERENCE.baseline, CANVAS_HEIGHT);
const BOTTOM_Y = referenceYToCanvas(GLYPH_REFERENCE.bottomLine, CANVAS_HEIGHT);
const GUIDE_LETTER_COLOR = "rgb(235 235 235)";
const GUIDE_LETTER_WEIGHT = 18;
const DRAW_LEFT = (CANVAS_WIDTH - CANVAS_HEIGHT + PEN_SIZE) / 2;
const DRAW_RIGHT = CANVAS_WIDTH - DRAW_LEFT;

// 목록에서 선택한 글자와 업로드 ID를 읽고, 전체 보기에서도 같은 폰트를 열도록 연결합니다.
const params = new URLSearchParams(location.search);
const uploadId = params.get("upload");
const OVERVIEW_PAGE = uploadId ? `./font.html?${new URLSearchParams({ upload: uploadId })}` : "./font.html";
const MY_FONTS_PAGE = "./file.html";

// 현재 템플릿의 84자를 그릴 수 있게 하고, 이전 저장본의 글자 번호를 해석할 순서를 남겼습니다.
const letters = HANDWRITING_CHARACTERS;
const legacyLetters = [...ENGLISH_LETTERS, ...LEGACY_PUNCTUATION, ...DIGITS];
let uploadedGlyphs = new Map();
let templateFont;
let clearedUploadedLetters = new Set();
let drawUploadedGlyph;
let currentIndex = 0;
let ready = false;
let letterStrokes = {};
let currentStroke = null;
const history = {};

letters.forEach((letter) => {
  letterStrokes[letter] = [];
  history[letter] = [];
});

function currentLetter() {
  return letters[currentIndex];
}

function remember() {
  const steps = history[currentLetter()];
  const letter = currentLetter();
  steps.push({ strokes: [...letterStrokes[letter]], cleared: clearedUploadedLetters.has(letter) });
  if (steps.length > HISTORY_LIMIT) steps.shift();
}

const sketch = (p) => {
  p.setup = () => {
    p.pixelDensity(2);
    const canvas = p.createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
    const box = document.getElementById("canvas-box");
    box.style.setProperty("--draw-cap-line", `${100 * CAP_Y / CANVAS_HEIGHT}%`);
    box.style.setProperty("--draw-mid-line", `${100 * MID_Y / CANVAS_HEIGHT}%`);
    box.style.setProperty("--draw-baseline", `${100 * BASELINE_Y / CANVAS_HEIGHT}%`);
    box.style.setProperty("--draw-bottom-line", `${100 * BOTTOM_Y / CANVAS_HEIGHT}%`);
    canvas.parent(box);
  };

  p.draw = () => {
    p.clear();
    drawGuideLetter(p);
    const original = visibleUpload();
    if (original) {
      drawUploadedGlyph(p.drawingContext, original, { width: CANVAS_WIDTH },
        { baseline: BASELINE_Y, capHeight: BASELINE_Y - CAP_Y });
    }

    p.stroke(34);
    p.strokeWeight(PEN_SIZE);
    p.strokeCap(p.ROUND);
    p.strokeJoin(p.ROUND);
    p.noFill();

    for (const stroke of letterStrokes[currentLetter()]) {
      drawStroke(p, stroke);
    }
  };

  p.mousePressed = () => {
    if (!isInsideCanvas()) return;

    remember();
    currentStroke = [];
    letterStrokes[currentLetter()].push(currentStroke);
    addPoint(p.mouseX, p.mouseY);
    updateButtons();
    return false;
  };

  p.mouseMoved = () => {
    p.cursor(isInsideCanvas() || !isOverCanvas() ? "default" : "not-allowed");
  };

  p.mouseDragged = () => {
    if (!currentStroke) return;

    addPoint(p.mouseX, p.mouseY);
    return false;
  };

  p.mouseReleased = () => {
    if (!currentStroke) return;
    currentStroke = null;
    saveWork();
  };

  function isOverCanvas() {
    return p.mouseX >= 0 && p.mouseX <= CANVAS_WIDTH
      && p.mouseY >= 0 && p.mouseY <= CANVAS_HEIGHT;
  }

  function isInsideCanvas() {
    return isOverCanvas() && p.mouseX >= DRAW_LEFT && p.mouseX <= DRAW_RIGHT;
  }

  function addPoint(x, y) {
    x = p.constrain(x, DRAW_LEFT, DRAW_RIGHT);
    y = p.constrain(y, PEN_SIZE / 2, CANVAS_HEIGHT - PEN_SIZE / 2);

    const last = currentStroke[currentStroke.length - 1];
    if (last && p.dist(last.x, last.y, x, y) < 2) return;

    currentStroke.push({ x: Math.round(x), y: Math.round(y) });
  }
};

function guideLayout() {
  const guide = { baseline: BASELINE_Y, capHeight: BASELINE_Y - CAP_Y };
  return measureGuideLetter(currentLetter(), guide);
}

// 기본 가이드 글자를 유지하고 업로드한 모양은 그 위에 검은 획으로 표시합니다.
function visibleUpload() {
  const letter = currentLetter();
  return clearedUploadedLetters.has(letter) ? undefined : uploadedGlyphs.get(letter);
}

function drawGuideLetter(p) {
  const context = p.drawingContext;
  const { width, path, unit, origin } = guideLayout();
  context.save();
  context.translate((CANVAS_WIDTH - width) / 2, origin);
  context.scale(unit, unit);
  context.lineWidth = GUIDE_LETTER_WEIGHT / unit;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = GUIDE_LETTER_COLOR;
  context.stroke(new Path2D(path));
  context.restore();
}

function drawStroke(p, stroke) {
  if (stroke.length === 1) {
    p.point(stroke[0].x, stroke[0].y);
    return;
  }

  p.beginShape();
  for (const point of stroke) {
    p.vertex(point.x, point.y);
  }
  p.endShape();
}

// 작업 위치를 문자로 저장하고, 업로드에 추가한 획은 해당 업로드 기록에 저장합니다.
async function saveWork() {
  try {
    const data = {
      letterStrokes,
      selectedLetter: currentLetter(),
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      baseline: BASELINE_Y,
      capHeight: BASELINE_Y - CAP_Y,
      strokeWidth: PEN_SIZE,
      originalCharacters: [...uploadedGlyphs.keys()],
      clearedUploadedLetters: [...clearedUploadedLetters],
    };
    if (uploadId) await saveUploadedWork(uploadId, data);
    else await continueWork("save", { ...data, templateFont });
    document.querySelector("#draw-status").textContent = "";
    return true;
  } catch (error) {
    document.querySelector("#draw-status").textContent = "작업을 저장하지 못했어요. 다시 시도해 주세요";
    console.error("임시저장 실패:", error);
    return false;
  }
}

// 직접 그린 폰트는 기존 임시저장에서, 업로드 폰트는 주소의 ID로 해당 기록에서 불러옵니다.
// 두 경우 모두 저장된 획을 복원하고, 업로드 폰트에서는 원본 글리프도 함께 불러옵니다.
async function loadWork() {
  const saved = uploadId ? await loadUploadedFont(uploadId) : await continueWork("load");
  if (uploadId && !saved) throw new Error("업로드한 폰트를 찾지 못했어요");
  const data = saved?.data;
  // 목록에서 연 업로드 폰트와 현재 작업에 추가한 템플릿을 같은 방식으로 표시합니다.
  templateFont = data?.templateFont;
  const buffer = saved?.buffer ?? decodeProjectFont(data);
  if (buffer) {
    const font = await import("./font.js");
    drawUploadedGlyph = font.drawUploadedGlyph;
    uploadedGlyphs = font.readUploadedGlyphs(buffer);
    clearedUploadedLetters = font.getClearedUploadedLetters(data, uploadedGlyphs.keys());
  }
  if (uploadId) {
    document.querySelector(".title").textContent = saved.name;
  }
  for (const letter of letters) letterStrokes[letter] = data?.letterStrokes?.[letter] ?? [];
  if (data?.capHeight && (data.capHeight !== BASELINE_Y - CAP_Y || data.baseline !== BASELINE_Y)) {
    const ratio = (BASELINE_Y - CAP_Y) / data.capHeight;
    for (const letter of letters) {
      letterStrokes[letter] = letterStrokes[letter].map(stroke => stroke.map(({ x, y }) => ({
        x: Math.round(CANVAS_WIDTH / 2 + (x - CANVAS_WIDTH / 2) * ratio),
        y: Math.round(BASELINE_Y + (y - data.baseline) * ratio),
      })));
    }
  }
  // 목록에서 누른 글자를 우선 엽니다. 지정된 글자가 없으면 마지막으로 작업한 글자를 엽니다.
  // 글자 번호만 저장한 이전 작업은 당시 문자 순서로 번호를 해석합니다.
  const legacyOrder = uploadId ? legacyLetters.filter(letter => !uploadedGlyphs.has(letter)) : legacyLetters;
  const target = params.get("letter") ?? data?.selectedLetter ?? legacyOrder[data?.currentIndex ?? 0];
  const requested = letters.indexOf(target);
  if (requested >= 0) currentIndex = requested;
}

const letterText = document.getElementById("current-letter");
const progressText = document.getElementById("progress");
const prevButton = document.getElementById("btn-prev");
const nextButton = document.getElementById("btn-next");
const undoButton = document.getElementById("btn-undo");
const clearButton = document.getElementById("btn-clear");

function hasInk() {
  return Boolean(visibleUpload() || letterStrokes[currentLetter()].length);
}

function updateButtons() {
  undoButton.disabled = history[currentLetter()].length === 0;
  clearButton.disabled = !hasInk();
}

function updateScreen() {
  letterText.textContent = currentLetter();
  // 현재 글자 번호를 강조할 수 있도록 전체 글자 수와 별도로 표시합니다.
  progressText.textContent = currentIndex + 1;
  document.getElementById("progress-total").textContent = ` / ${letters.length}`;

  prevButton.disabled = currentIndex === 0;

  const isLast = currentIndex === letters.length - 1;
  nextButton.textContent = isLast ? "완성하기" : "다음 글자";

  updateButtons();
}

function undo() {
  const previous = history[currentLetter()].pop();
  if (!previous) return;
  const letter = currentLetter();
  letterStrokes[letter] = previous.strokes;
  if (previous.cleared) clearedUploadedLetters.add(letter);
  else clearedUploadedLetters.delete(letter);
  updateButtons();
  saveWork();
}

undoButton.addEventListener("click", undo);

clearButton.addEventListener("click", () => {
  if (!hasInk()) return;
  remember();
  if (uploadedGlyphs.has(currentLetter())) clearedUploadedLetters.add(currentLetter());
  letterStrokes[currentLetter()] = [];
  updateButtons();
  saveWork();
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo();
  }
});

function goToLetter(index) {
  currentStroke = null;
  currentIndex = index;
  updateScreen();
  return saveWork();
}

prevButton.addEventListener("click", () => {
  if (currentIndex > 0) goToLetter(currentIndex - 1);
});

// 전체 보기나 폰트 목록으로 이동하기 전에 작업 중인 획을 저장합니다.
async function openPage(page) {
  if (ready && await saveWork()) location.href = page;
}

nextButton.addEventListener("click", () => {
  if (currentIndex < letters.length - 1) goToLetter(currentIndex + 1);
  else openPage(OVERVIEW_PAGE);
});

document.getElementById("btn-overview").addEventListener("click", () => openPage(OVERVIEW_PAGE));
document.getElementById("btn-my-fonts").addEventListener("click", () => openPage(MY_FONTS_PAGE));

try {
  await loadWork();
  if (!letters.length) {
    location.replace(OVERVIEW_PAGE);
  } else {
    updateScreen();
    ready = true;
    document.querySelector(".info").removeAttribute("data-loading");
    new p5(sketch);
  }
} catch (error) {
  // 불러오기에 실패하면 화면에 오류를 표시하고, 빈 캔버스가 기존 작업을 덮어쓰지 않도록
  // 그리기 화면을 시작하지 않습니다. 전체 보기와 폰트 목록으로는 돌아갈 수 있습니다.
  document.querySelector("#draw-status").textContent = "이 폰트의 그리기 작업을 열지 못했어요";
  document.querySelector("footer").hidden = true;
  document.querySelector(".draw-guides").hidden = true;
  document.getElementById("btn-overview").onclick = () => location.href = OVERVIEW_PAGE;
  document.getElementById("btn-my-fonts").onclick = () => location.href = MY_FONTS_PAGE;
  console.error(error);
}
