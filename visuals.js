export function wave(canvas) {
  const ctx = canvas.getContext("2d");
  canvas.width = 1600;
  canvas.height = 600;
  ctx.scale(2, 2);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const frame = (t) => {
    ctx.clearRect(0, 0, 800, 300);
    for (let i = 0; i < 54; i++) {
      const v = i / 53;
      for (let x = i * 1.38; x < 800; x += 5.2) {
        const y =
          150 +
          (v - 0.5) * 100 +
          Math.sin(x / 88 - 1.8 + v * 3.1 + t * 0.5) * 65 +
          Math.sin(x / 60 + v * 2.5 + t * 0.24) * 19;
        ctx.fillStyle =
          "rgba(241,94,27," +
          Math.min(1, x / 240) * (0.45 + 0.53 * Math.sin(v * 3.14)) +
          ")";
        ctx.beginPath();
        ctx.arc(x, y, 1.01 + 0.32 * Math.sin(x / 85 + v * 4 + t * 0.9), 0, 7);
        ctx.fill();
      }
    }
  };
  let raf = 0;
  const loop = (now) => {
    if (!canvas.isConnected) return;
    frame(now / 1000);
    raf = requestAnimationFrame(loop);
  };
  const sync = (visible) => {
    const run = visible && !document.hidden && !still.matches;
    if (run && !raf) raf = requestAnimationFrame(loop);
    if ((!run || !canvas.isConnected) && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  frame(0);
  new IntersectionObserver(([e]) => sync(e.isIntersecting)).observe(canvas);
  document.addEventListener("visibilitychange", () =>
    sync(document.visibilityState === "visible"),
  );
  still.addEventListener?.("change", () => sync(!still.matches));
}
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const path = (d, fill = "none", attrs = "") =>
  `<path d="${d}" fill="${fill}" ${attrs}/>`;
const dot = (x, y, r = 3, fill = "currentColor") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const arrow = (x, y) => path(`M${x - 5} ${y - 4}l5 4 -5 4`);
function grid(x, y, w, h, n, m, transform = "") {
  return (
    `<g transform="translate(${x} ${y}) ${transform}">` +
    many(
      n * m,
      (i) =>
        `<rect x="${(i % n) * w}" y="${Math.floor(i / n) * h}" width="${w}" height="${h}" fill="currentColor" fill-opacity="${0.04 + ((i * 13 + i * i * 3) % 17) / 30}"/>`,
    ) +
    "</g>"
  );
}
function plane(x, y) {
  return (
    `<g transform="translate(${x} ${y}) skewY(-28)">` +
    path("M0 0h46v68H0Z", "white") +
    grid(0, 0, 11.5, 13.6, 4, 5) +
    "</g>"
  );
}
export function diagram(id) {
  let art;
  switch (id) {
    case "ssm":
      art =
        many(
          5,
          (i) =>
            path(
              `M38 ${67 + i * 12} L283 ${45 + i * 12}`,
              "none",
              'stroke-dasharray="3 4"',
            ) +
            dot(38, 67 + i * 12, 2) +
            dot(283, 45 + i * 12, 2),
        ) + many(3, (i) => plane(72 + i * 64, 68 - i * 6));
      break;
    case "rnn":
      art =
        path("M34 86H286") +
        arrow(286, 86) +
        many(3, (i) => {
          let x = 80 + i * 80;
          return (
            path(`M${x - 10} 69c-48 -56 68 -56 20 0m-1 -8 1 8 8 -3`) +
            dot(x, 86, 19, "white") +
            dot(x, 86, 15, "#d7e5ff") +
            dot(x, 86, 5) +
            path(`M${x} 133v-27m-4 6 4-6 4 6`) +
            dot(x, 134, 3) +
            arrow(x + 50, 86)
          );
        });
      break;
    case "linear":
      art =
        grid(49, 57, 11, 11, 3, 6) +
        grid(121, 41, 13, 13, 6, 6) +
        grid(240, 53, 12, 12, 1, 6) +
        path(
          "M93 78h17m100 0h18M65 50V31H160V41M160 119v12h86v-6",
          "none",
          'stroke-dasharray="3 3"',
        ) +
        arrow(110, 78) +
        arrow(228, 78) +
        dot(65, 31, 2) +
        dot(246, 131, 2);
      break;
    case "diffusion":
      art = many(32, (i) =>
        dot(
          69 + (i % 8) * 26,
          41 + Math.floor(i / 8) * 26,
          8,
          [1, 3, 4, 6, 7, 8, 12, 14, 17, 21].includes(i)
            ? "white"
            : "currentColor",
        ),
      );
      break;
    case "jepa":
      art =
        grid(55, 38, 12, 12, 4, 3) +
        grid(55, 97, 12, 12, 4, 3) +
        path("M106 56H151L206 83M106 115H151L206 88") +
        many(4, (i) => dot(129 + i * 12, 56, 4) + dot(129 + i * 12, 115, 4)) +
        dot(231, 85, 25, "white") +
        dot(225, 81, 4) +
        dot(235, 89, 4);
      break;
    default:
      let p = (i) => [
        65 + Math.floor(i / 4) * 63,
        42 + (i % 4) * 26 + (i % 3) * 4,
      ];
      art =
        many(12, (i) =>
          many(4, (j) =>
            path(
              "M" + p(i) + "L" + p(4 + 4 * Math.floor(i / 4) + j),
              "none",
              'opacity=".38"',
            ),
          ),
        ) + many(16, (i) => dot(...p(i), 6, i % 3 ? "white" : "currentColor"));
  }
  return `<svg viewBox="0 0 320 166" aria-hidden="true" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${staged(art)}</svg>`;
}
function staged(art) {
  let i = 0;
  return art
    .replace(
      /<path (?![^>]*stroke-dasharray)/g,
      () => `<path pathLength="1" style="--i:${i++}" `,
    )
    .replace(
      /<path (?=[^>]*stroke-dasharray)/g,
      () => `<path style="--i:${i++}" `,
    )
    .replace(/<circle /g, () => `<circle style="--i:${i++}" `)
    .replace(/<rect /g, () => `<rect style="--i:${i++}" `);
}
