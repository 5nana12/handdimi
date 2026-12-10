(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;

  const introUrl = new URL("../assets/img/handdimi-intro.svg?v=2", document.currentScript.src);
  document.documentElement.classList.add("has-start-intro");

  document.addEventListener("DOMContentLoaded", async () => {
    const intro = document.querySelector(".start-intro");
    const page = document.querySelector(".start-page");
    const controller = new AbortController();
    let frame;
    let hold;
    let finished = false;

    function revealPage() {
      if (finished) return;
      finished = true;
      clearTimeout(fallback);
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      controller.abort();
      motion.removeEventListener("change", onMotionChange);
      intro.hidden = true;
      page.classList.add("start-page-reveal");
      document.documentElement.classList.remove("has-start-intro");
    }

    function onMotionChange(event) {
      if (event.matches) revealPage();
    }

    // SVG를 불러오지 못하더라도 시작 버튼을 사용할 수 있게 합니다.
    const fallback = setTimeout(revealPage, 2400);
    motion.addEventListener("change", onMotionChange);
    intro.hidden = false;

    try {
      const response = await fetch(introUrl, { signal: controller.signal });
      if (!response.ok) throw new Error("Intro SVG unavailable");
      const markup = await response.text();
      if (finished) return;

      const asset = new DOMParser().parseFromString(markup, "image/svg+xml");
      if (asset.documentElement.namespaceURI !== "http://www.w3.org/2000/svg" ||
          asset.documentElement.localName !== "svg") {
        revealPage();
        return;
      }
      const icon = document.importNode(asset.documentElement, true);
      const trail = icon.querySelector("#curved-trail");
      const pencil = icon.querySelector("#pencil");
      intro.append(icon);
      if (!(trail instanceof SVGGeometryElement) || !(pencil instanceof SVGGElement)) {
        hold = setTimeout(revealPage, 200);
        return;
      }

      const length = trail.getTotalLength();
      const tip = trail.getPointAtLength(length);
      trail.style.strokeDasharray = `${length} ${length}`;

      // SVG의 연필 끝을 곡선을 따라 움직이면서 선을 드러냅니다.
      function draw(progress) {
        const distance = length * progress;
        const point = trail.getPointAtLength(distance);
        pencil.setAttribute("transform", `translate(${point.x - tip.x} ${point.y - tip.y})`);
        trail.style.strokeDashoffset = String(length - distance);
      }

      draw(0);
      let start;
      function animate(now) {
        start ??= now;
        const progress = Math.min((now - start) / 900, 1);
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(animate);
        else hold = setTimeout(revealPage, 200);
      }
      frame = requestAnimationFrame(animate);
    } catch {
      revealPage();
    }
  }, { once: true });
})();
