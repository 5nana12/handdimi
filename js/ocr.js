import { DIGITS, ENGLISH_LETTERS, HANDWRITING_CHARACTERS, LEGACY_PUNCTUATION } from "./characters.js";
import { CAP_LINE_UNITS, exportNamedFont, extractGlyphImageData, matchTemplateGlyphScale, traceImageDataToSvg } from "./font.js";
import { GLYPH_REFERENCE, glyphMetricsAtHeight } from "./glyph-metrics.js";
import { loadPdfRenderer } from "./main.js";

const pageWidth = 1654;
const pageHeight = 2339;
// 현재 템플릿의 글자 영역 높이를 공통 기준 비율로 OCR 좌표에 변환합니다.
const currentTemplateMetrics = glyphMetricsAtHeight(105);

// Pixel coordinates after rendering the full page at pageWidth × pageHeight.
// 현재 7열 × 12행 양식의 칸 경계와 라벨 위치를 지정했습니다.
const currentGrid = {
  characters: HANDWRITING_CHARACTERS,
  columns: [70, 286, 502, 718, 934, 1150, 1367, 1583],
  rows: [260, 423, 586, 749, 912, 1075, 1237, 1400, 1562, 1725, 1888, 2051, 2214],
  labels: [283, 447, 610, 773, 935, 1098, 1260, 1423, 1586, 1749, 1912, 2074],
  baselineOffset: currentTemplateMetrics.baselineOffset - 0.5,
  capHeight: currentTemplateMetrics.capHeight,
};
const previousGrid = {
  ...currentGrid,
  rows: [210, 373, 536, 699, 862, 1025, 1187, 1350, 1512, 1675, 1838, 2001, 2164],
  labels: [237, 401, 564, 727, 889, 1052, 1214, 1377, 1540, 1703, 1866, 2028],
};
// 이전에 내려받은 8열 템플릿도 읽을 수 있도록 좌표를 보관했습니다.
const legacyGrid = {
  characters: [...LEGACY_PUNCTUATION, ...ENGLISH_LETTERS],
  columns: [70, 259, 448, 637, 826, 1015, 1204, 1393, 1582],
  rows: [225, 457, 690, 923, 1155, 1388, 1620, 1853, 2086],
  labels: [261, 493, 726, 958, 1191, 1423, 1656, 1889],
  baselineOffset: 51,
};
const legacyDigits = {
  characters: DIGITS,
  columns: [70, 221, 372, 524, 675, 826, 977, 1128, 1280, 1431, 1582],
  rows: [2086, 2270],
  labels: [2122],
  baselineOffset: 40,
};
const fileLimit = 20 * 1024 * 1024;

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// PDF를 이미지 업로드와 같은 크기의 캔버스로 렌더링합니다.
async function renderPdf(file, canvas) {
  const { getDocument, standardFontDataUrl } = await loadPdfRenderer();
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    standardFontDataUrl,
  });

  try {
    const pdf = await task.promise;
    if (pdf.numPages !== 1) throw new Error("한 페이지 PDF를 선택해 주세요");
    const page = await pdf.getPage(1);
    const natural = page.getViewport({ scale: 1 });
    assertPageRatio(natural.width, natural.height);
    const viewport = page.getViewport({ scale: pageHeight / natural.height });
    await page.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: [pageWidth / viewport.width, 0, 0, 1, 0, 0],
      background: "white",
    }).promise;
  } finally {
    await task.destroy();
  }
}

function assertPageRatio(width, height) {
  if (Math.abs(width / height / (pageWidth / pageHeight) - 1) > 0.035) {
    throw new Error("템플릿 전체를 페이지 가장자리에 맞춰 세로로 스캔해 주세요");
  }
}

async function renderTemplate(file) {
  if (!file.size || file.size > fileLimit) {
    throw new Error("비어 있지 않은 20 MB 이하의 파일을 선택해 주세요");
  }
  const canvas = makeCanvas(pageWidth, pageHeight);
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    await renderPdf(file, canvas);
  } else {
    if (!/\.(png|jpe?g|webp)$/i.test(file.name) &&
        !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      throw new Error("PDF, PNG, JPG 또는 WebP 파일을 선택해 주세요");
    }
    const bitmap = await createImageBitmap(file);
    try {
      assertPageRatio(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, pageWidth, pageHeight);
      context.drawImage(bitmap, 0, 0, pageWidth, pageHeight);
    } finally {
      bitmap.close();
    }
  }
  return canvas.getContext("2d");
}

function brightness(pixels, offset) {
  return 0.2126 * pixels[offset] + 0.7152 * pixels[offset + 1] + 0.0722 * pixels[offset + 2];
}

function matchesGrid(data, { columns, rows, labels }) {
  const alignedColumns = columns.filter(edge => {
    let hits = 0;
    for (let y = 280; y < 2050; y += 17) {
      for (let x = edge - 5; x <= edge + 5; x += 1) {
        if (brightness(data, (y * pageWidth + x) * 4) >= 210) continue;
        hits += 1;
        break;
      }
    }
    return hits >= 68;
  });
  return alignedColumns.length >= columns.length - 2 &&
    rows.filter(edge => hasHorizontalLine(data, edge)).length >= rows.length - 2 &&
    labels.filter(edge => hasHorizontalLine(data, edge)).length >= labels.length - 2;
}

function hasHorizontalLine(data, edge) {
  let hits = 0;
  for (let x = 100; x < 1550; x += 17) {
    for (let y = edge - 5; y <= edge + 5; y += 1) {
      if (brightness(data, (y * pageWidth + x) * 4) >= 210) continue;
      hits += 1;
      break;
    }
  }
  return hits >= 55;
}

// A칸에 B 모양을 써도 A로 저장되도록 칸 위치로 문자를 배정합니다.
function readGrid(context, { characters, columns, rows, labels, baselineOffset, capHeight }) {
  const fixedScale = capHeight ? CAP_LINE_UNITS / capHeight : undefined;
  const columnCount = columns.length - 1;
  return characters.flatMap((character, index) => {
    const row = Math.floor(index / columnCount);
    const column = index % columnCount;
    const bottom = rows[row + 1];
    return readCell(context, character, columns[column], columns[column + 1],
      labels[row], bottom, bottom - baselineOffset, fixedScale);
  });
}

// 표의 선 위치로 양식을 구분하고, 이전 버전의 숫자 행도 확인합니다.
function readCells(context) {
  const { data } = context.getImageData(0, 0, pageWidth, pageHeight);
  const grid = [currentGrid, previousGrid].find(candidate => matchesGrid(data, candidate));
  if (grid) return readGrid(context, grid);
  if (!matchesGrid(data, legacyGrid)) {
    throw new Error("템플릿의 표를 찾지 못했어요. 페이지 전체가 보이게 올려 주세요");
  }

  const glyphs = readGrid(context, legacyGrid);
  if (hasHorizontalLine(data, legacyDigits.labels[0]) && hasHorizontalLine(data, legacyDigits.rows[1])) {
    glyphs.push(...readGrid(context, legacyDigits));
  }
  return glyphs;
}

function eraseEdgeLines({ data, width, height }, threshold) {
  const erase = offsets => {
    const dark = offsets.filter(offset => brightness(data, offset) < threshold).length;
    if (dark > offsets.length * 0.6) {
      for (const offset of offsets) data[offset] = data[offset + 1] = data[offset + 2] = 255;
    }
  };
  for (let edge = 0; edge < 6; edge += 1) {
    for (const y of [edge, height - 1 - edge]) erase(Array.from({ length: width }, (_, x) => (y * width + x) * 4));
    for (const x of [edge, width - 1 - edge]) erase(Array.from({ length: height }, (_, y) => (y * width + x) * 4));
  }
}

// 인쇄된 라벨과 테두리를 제외하고 실제 획이 있는 칸만 추출합니다.
function readCell(context, character, left, right, top, bottom, baseline, fixedScale) {
  const margin = 3;
  const y = top + margin;
  const end = fixedScale ? bottom : bottom - margin;
  const imageData = context.getImageData(left + margin, y, right - left - 2 * margin, end - y);
  const threshold = 155;
  eraseEdgeLines(imageData, threshold);
  let ink = 0;
  for (let offset = 0; offset < imageData.data.length; offset += 4) {
    if (brightness(imageData.data, offset) < threshold) ink += 1;
  }
  if (ink < 12) return [];

  const normalized = extractGlyphImageData(imageData, {
    baseline: baseline - y, threshold, padding: 8, maximumScale: 7, fixedScale, preserveEdges: true,
  });
  return [{ character, normalized }];
}

export function previewScannedGlyph(glyph) {
  const { imageData, baseline, maximumScale, fixedScale } = glyph.normalized;
  const svg = traceImageDataToSvg(imageData, glyph.normalized);
  // 모든 미리보기에서 같은 크기의 칸과 기준선을 사용합니다.
  const size = fixedScale
    ? GLYPH_REFERENCE.height * GLYPH_REFERENCE.capHeightUnits / GLYPH_REFERENCE.capHeight / fixedScale
    : 1000 / maximumScale;
  const left = (imageData.width - size) / 2;
  const top = baseline - (fixedScale ? GLYPH_REFERENCE.baseline / GLYPH_REFERENCE.height : 0.8) * size;
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${left} ${top} ${size} ${size}"`);
}

export async function scanHandwriting(file) {
  const glyphs = readCells(await renderTemplate(file));
  if (!glyphs.length) throw new Error("손글씨를 찾지 못했어요. 라벨 아래에 검은색으로 써 주세요");
  matchTemplateGlyphScale(glyphs);
  return glyphs;
}

export function createHandwritingFont(name, glyphs) {
  return exportNamedFont(name, glyphs);
}
