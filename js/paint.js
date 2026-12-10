// 프레임을 한 번 표시한 뒤 동기 폰트 변환을 시작합니다.
export function afterPaint() {
  return new Promise(resolve => {
    // 백그라운드 탭에서 애니메이션 프레임이 멈춰도 변환은 진행됩니다.
    const timeout = setTimeout(resolve, 100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timeout);
      resolve();
    }));
  });
}
