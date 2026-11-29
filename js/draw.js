import { p5 } from "./main.js";
import { continueWork } from "./file.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const CANVAS_WIDTH = 1118;
const CANVAS_HEIGHT = 420;
const PEN_SIZE = 18;
const HISTORY_LIMIT = 50;

const CAP_Y = 62;
const MIDDLE_Y = 178;
const BASELINE_Y = 299;
const DESCENDER_Y = 365;

const COMMON_LINE = { color: 150, weight: 2 };
const CASE_LINE = { color: 225, weight: 1 };

const GUIDE_LINES = [
  { y: CAP_Y, ...COMMON_LINE },
  { y: MIDDLE_Y, ...CASE_LINE },
  { y: BASELINE_Y, ...COMMON_LINE },
  { y: DESCENDER_Y, ...CASE_LINE },
];
const GUIDE_LINE_MARGIN = 31;
const GUIDE_LETTER_COLOR = [0, 0, 0, 13];
const GUIDE_LETTER_FONT = "Arial";

const OVERVIEW_PAGE = "./font.html";
const MY_FONTS_PAGE = "./file.html";

let currentIndex = 0;
let letterStrokes = {};
let currentStroke = null;
const history = {};

LETTERS.forEach((letter) => {
  letterStrokes[letter] = [];
  history[letter] = [];
});

function currentLetter() {
  return LETTERS[currentIndex];
}

function remember() {
  const steps = history[currentLetter()];
  steps.push([...letterStrokes[currentLetter()]]);
  if (steps.length > HISTORY_LIMIT) steps.shift();
}

let guideLetterSize = 0;
let showGuideLetter = true;

const sketch = (p) => {
  p.setup = () => {
    const canvas = p.createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
    canvas.parent("canvas-box");
    guideLetterSize = measureGuideLetterSize(p);
  };

  p.draw = () => {
    p.background(255);
    drawGuideLines(p);
    drawGuideLetter(p);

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

  p.mouseDragged = () => {
    if (!currentStroke) return;

    addPoint(p.mouseX, p.mouseY);
    return false;
  };

  p.mouseReleased = () => {
    currentStroke = null;
  };

  function isInsideCanvas() {
    return p.mouseX >= 0 && p.mouseX <= CANVAS_WIDTH
      && p.mouseY >= 0 && p.mouseY <= CANVAS_HEIGHT;
  }

  function addPoint(x, y) {
    x = p.constrain(x, 0, CANVAS_WIDTH);
    y = p.constrain(y, 0, CANVAS_HEIGHT);

    const last = currentStroke[currentStroke.length - 1];
    if (last && p.dist(last.x, last.y, x, y) < 2) return;

    currentStroke.push({ x: Math.round(x), y: Math.round(y) });
  }
};

function drawGuideLines(p) {
  for (const line of GUIDE_LINES) {
    p.stroke(line.color);
    p.strokeWeight(line.weight);
    p.line(GUIDE_LINE_MARGIN, line.y, CANVAS_WIDTH - GUIDE_LINE_MARGIN, line.y);
  }
}

function measureGuideLetterSize(p) {
  const sampleSize = 100;
  p.textFont(GUIDE_LETTER_FONT);
  p.textSize(sampleSize);
  const capHeight = p.drawingContext.measureText("H").actualBoundingBoxAscent;
  return sampleSize * (BASELINE_Y - CAP_Y) / capHeight;
}

function drawGuideLetter(p) {
  if (!showGuideLetter) return;

  p.noStroke();
  p.fill(...GUIDE_LETTER_COLOR);
  p.textFont(GUIDE_LETTER_FONT);
  p.textSize(guideLetterSize);
  p.textAlign(p.CENTER, p.BASELINE);
  p.text(currentLetter(), CANVAS_WIDTH / 2, BASELINE_Y);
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

async function saveWork() {
  try {
    await continueWork("save", {
      letterStrokes,
      currentIndex,
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      baseline: BASELINE_Y,
      strokeWidth: PEN_SIZE,
    });
  } catch (error) {
    console.error("임시저장 실패:", error);
  }
}

async function loadWork() {
  try {
    const saved = await continueWork("load");
    if (!saved || !saved.data || !saved.data.letterStrokes) return;

    for (const letter of LETTERS) {
      letterStrokes[letter] = saved.data.letterStrokes[letter] || [];
    }
    currentIndex = saved.data.currentIndex || 0;
    updateScreen();
  } catch (error) {
    console.error("이어하기 불러오기 실패:", error);
  }
}

const letterText = document.getElementById("current-letter");
const progressText = document.getElementById("progress");
const prevButton = document.getElementById("btn-prev");
const nextButton = document.getElementById("btn-next");
const undoButton = document.getElementById("btn-undo");
const clearButton = document.getElementById("btn-clear");
const guideButton = document.getElementById("btn-guide");

guideButton.addEventListener("click", () => {
  showGuideLetter = !showGuideLetter;
  guideButton.textContent = showGuideLetter ? "가이드 끄기" : "가이드 켜기";
});

function updateButtons() {
  undoButton.disabled = history[currentLetter()].length === 0;
  clearButton.disabled = letterStrokes[currentLetter()].length === 0;
}

function updateScreen() {
  letterText.textContent = currentLetter();
  progressText.textContent = `${currentIndex + 1} / ${LETTERS.length}`;

  prevButton.disabled = currentIndex === 0;

  const isLast = currentIndex === LETTERS.length - 1;
  nextButton.textContent = isLast ? "완성하기" : "다음 글자";

  updateButtons();
}

function undo() {
  const previous = history[currentLetter()].pop();
  if (!previous) return;
  letterStrokes[currentLetter()] = previous;
  updateButtons();
}

undoButton.addEventListener("click", undo);

clearButton.addEventListener("click", () => {
  if (letterStrokes[currentLetter()].length === 0) return;
  remember();
  letterStrokes[currentLetter()] = [];
  updateButtons();
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo();
  }
});

prevButton.addEventListener("click", async () => {
  if (currentIndex === 0) return;
  await saveWork();
  currentIndex--;
  updateScreen();
});

nextButton.addEventListener("click", async () => {
  await saveWork();

  if (currentIndex < LETTERS.length - 1) {
    currentIndex++;
    updateScreen();
  } else {
    location.href = OVERVIEW_PAGE;
  }
});

document.getElementById("btn-overview").addEventListener("click", async () => {
  await saveWork();
  location.href = OVERVIEW_PAGE;
});

document.getElementById("btn-my-fonts").addEventListener("click", async () => {
  await saveWork();
  location.href = MY_FONTS_PAGE;
});

await loadWork();
updateScreen();
document.querySelector(".info").removeAttribute("data-loading");
new p5(sketch);
