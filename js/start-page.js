(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.addEventListener("DOMContentLoaded", async () => {
    const lineImage = document.querySelector(".start-line");
    if (!lineImage) return;

    try {
      const response = await fetch(lineImage.src);
      if (!response.ok) return;

      const markup = await response.text();
      const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
      if (svg.namespaceURI !== "http://www.w3.org/2000/svg" || svg.localName !== "svg") return;

      svg.setAttribute("class", "start-line is-drawing");
      svg.querySelector("path")?.setAttribute("pathLength", "1");
      lineImage.replaceWith(svg);
    } catch {
      // SVG를 불러오지 못하면 정적 이미지가 그대로 표시됩니다.
    }
  }, { once: true });
})();
