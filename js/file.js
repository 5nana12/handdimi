// file.js

/*
각 함수 호출 법(타 화면에서 호출되어야함)

-------------------------------------------------
1. otf 파일 다운로드

//파일상단 file.js 파일 임포트
import { downloadFont } from "./file.js";

downloadButton.addEventListener("click", () => {
  downloadFont(result); //result는 변환 완료된 폰트객체
});

-------------------------------------------------

2. 임시저장
import { continueWork } from "./file.js";

await continueWork("save", glyphs);


-------------------------------------------------

3. 이어하기
import { continueWork } from "./file.js";
const saved = await continueWork("load");

if (saved) {
  const glyphs = saved.data;
  // 기존 그리기 화면에 데이터 복원
}

*/

// 변환된 OTF 폰트 파일 다운로드
export function downloadFont(result, fileName = result?.familyName ?? "Handdimi") {
  const buffer = result instanceof ArrayBuffer ? result : result?.buffer;

  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 4) {
    throw new Error("다운로드할 폰트 데이터가 없습니다.");
  }

  const header = new Uint8Array(buffer, 0, 4);

  if (String.fromCharCode(...header) !== "OTTO") {
    throw new Error("올바른 OTF 폰트 파일이 아닙니다.");
  }

  const name = String(fileName)
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")
    .trim()
    .replace(/\.otf$/i, "") || "Handdimi";

  const blob = new Blob([buffer], { type: "font/otf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${name}.otf`;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// 이어하기: 현재 작업 저장 또는 이전 작업 불러오기
// continueWork("save", 작업데이터), continueWork("load")
export async function continueWork(action = "load", data) {
  if (action !== "save" && action !== "load") {
    throw new Error("save 또는 load를 지정해 주세요.");
  }

  if (action === "save" && (data === undefined || data === null)) {
    throw new Error("저장할 작업 데이터가 없습니다.");
  }

  const db = await openFileDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "projects",
        action === "save" ? "readwrite" : "readonly"
      );

      const store = transaction.objectStore("projects");
      let result = null;

      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(
        transaction.error ?? new Error("작업 저장소 접근이 중단되었습니다.")
      );

      if (action === "save") {
        // ImageData, 획 좌표 배열, ArrayBuffer 등 저장 가능
        // Canvas나 DOM 요소는 ImageData 등으로 변환한 뒤 전달해야 함
        result = { data, savedAt: Date.now() };
        store.put(result, "latest");
      } else {
        const request = store.get("latest");

        request.onsuccess = () => {
          result = request.result ?? null;
        };
      }
    });
  } finally {
    db.close();
  }
}

// 기존 그리기 작업을 보존하면서 업로드 폰트용 IndexedDB 저장소를 추가했습니다.
async function openFileDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("handdimi-file", 2);

    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) request.result.createObjectStore("projects");
      request.result.createObjectStore("uploaded-fonts");
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function accessUploadedFonts(mode, operation) {
  const db = await openFileDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("uploaded-fonts", mode);
      const result = operation(transaction.objectStore("uploaded-fonts"));
      transaction.oncomplete = () => resolve(result());
      transaction.onabort = () => reject(transaction.error ?? new Error("업로드한 폰트 저장소에 접근하지 못했습니다."));
    });
  } finally {
    db.close();
  }
}

// 각 업로드에 고유 키를 부여해 목록과 그리기 화면이 같은 폰트를 열 수 있게 했습니다.
export function saveUploadedFont(font) {
  return accessUploadedFonts("readwrite", store => {
    const request = store.add(font, crypto.randomUUID());
    return () => request.result;
  });
}

// 기존 업로드도 열 수 있도록 저장소 키를 목록 데이터에 포함합니다.
export function listUploadedFonts() {
  return accessUploadedFonts("readonly", store => {
    const values = store.getAll();
    const keys = store.getAllKeys();
    return () => values.result.map((font, index) => ({ ...font, id: keys.result[index] }));
  });
}


export function loadUploadedFont(id) {
  return accessUploadedFonts("readonly", store => {
    const request = store.get(id);
    return () => request.result;
  });
}

// 원본 OTF를 보존하고, 이어 그린 획은 같은 업로드 기록에 따로 저장합니다.
export function saveUploadedWork(id, data) {
  return updateUploadedFont(id, { data });
}

export async function deleteActiveWork() {
  const db = await openFileDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("projects", "readwrite");
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore("projects").delete("latest");
    });
  } finally {
    db.close();
  }
}

export function deleteUploadedFont(id) {
  return accessUploadedFonts("readwrite", store => {
    store.delete(id);
    return () => undefined;
  });
}

// 이름, 원본 OTF, 그리기 기록 중 변경한 항목만 같은 업로드 기록에 저장합니다.
export function updateUploadedFont(id, changes) {
  return accessUploadedFonts("readwrite", store => {
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) {
        store.transaction.abort();
        return;
      }
      store.put({ ...request.result, ...changes, savedAt: Date.now() }, id);
    };
    return () => undefined;
  });
}

// 일반 작업은 보관 목록에서도 JSON으로 저장되므로 원본 OTF를 Base64로 보관합니다.
export function encodeProjectFont(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export function decodeProjectFont(data) {
  if (!data?.templateFont) return undefined;
  return Uint8Array.from(atob(data.templateFont), character => character.charCodeAt(0)).buffer;
}
