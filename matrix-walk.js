import { operations } from "./tensor-ops";
const fmt = (v) => Number(v.toPrecision(4));
export function walk(
  g,
  root,
  id,
  alt,
  frames,
  index,
  p,
  focus,
  redraw,
  aim,
  reduced,
) {
  const ops = operations(id, alt, frames, index, p);
  const lanes = [],
    bar = document.createElement("div");
  bar.className = "walk";
  bar.innerHTML =
    '<button data-walk="prev" aria-label="上一项">‹</button><button data-walk="run">逐项播放</button><button data-walk="next" aria-label="下一项">›</button><button data-walk="follow" aria-pressed="true">跟随</button>';
  const picker = document.createElement("select");
  picker.setAttribute("aria-label", "选择运算");
  picker.innerHTML = ops
    .map((op, i) => `<option value="${i}">${i + 1} · ${op.names[2]}</option>`)
    .join("");
  bar.prepend(picker);
  picker.onchange = () => {
    stop();
    lane = +picker.value;
    cell = k = 0;
    show();
  };
  root.append(bar);
  const legend = root.querySelector(".sceneLegend");
  let lane = Math.floor(((index % 4) * ops.length) / 4),
    cell = 0,
    k = 0,
    timer,
    follow = true,
    last = [],
    lastLane = -1;
  const colors = ["#55dcff", "#c3a0ff", "#57f2bc"];
  const spacing = ops.length === 4 ? 2.35 : 3.02;
  ops.forEach((op, l) => {
    const y = ((ops.length - 1) / 2 - l) * spacing;
    const panels = [op.a, op.b, op.result].map((m, h) => {
      const x = (h - 1) * 4.15,
        z = (l - 1) * 0.17;
      const rows = m.length,
        cols = m[0].length;
      const dx = Math.min(0.52, 3.35 / cols),
        dy = Math.min(0.42, (spacing - 0.84) / rows);
      const max = Math.max(1e-10, ...m.flat().map(Math.abs));
      const cells = m.flatMap((r, i) =>
        r.map((v, j) => ({
          pos: [
            x + (j - (cols - 1) / 2) * dx,
            y + ((rows - 1) / 2 - i) * dy,
            z,
          ],
          color: v < 0 ? "#ff789b" : colors[h],
          strength: 0.21 + 0.58 * Math.sqrt(Math.abs(v) / max),
          tip:
            op.names[h] +
            " [" +
            (i + 1) +
            "," +
            (j + 1) +
            "] = " +
            v.toPrecision(7),
          select: () => {
            stop();
            lane = l;
            const b = op.b[0].length;
            cell =
              h === 2 || op.operator !== "×"
                ? i * cols + j
                : h === 0
                  ? i * b
                  : j;
            k = op.operator === "×" ? (h === 0 ? j : h === 1 ? i : 0) : 0;
            show();
          },
        })),
      );
      g.cells(cells, [dx * 0.91, dy * 0.86, 0.23]);
      g.text(
        [x, y + (rows * dy) / 2 + 0.34, z],
        op.names[h] + " " + rows + "×" + cols,
        colors[h],
      );
      return cells;
    });
    g.text([-2.08, y, 0], op.operator, "#dbe9ff");
    g.text([2.08, y, 0], "=", "#dbe9ff");
    lanes.push({ panels, y });
  });
  function show() {
    picker.value = lane;
    last.forEach((c) => c.paint());
    const op = ops[lane],
      out = op.cells[cell],
      term = out.terms[k];
    const { panels, y } = lanes[lane];
    last = [panels[0][term.left], panels[1][term.right], panels[2][cell]];
    last.forEach((c, i) => c.paint(i === 2 ? "#ffb34c" : "#ffffff"));
    g.trace(last.map((c) => c.pos));
    const sum = out.terms.slice(0, k + 1).reduce((s, t) => s + t.value, 0);
    legend.textContent =
      op.names[2] +
      " [" +
      (out.r + 1) +
      "," +
      (out.c + 1) +
      "] · " +
      (k + 1) +
      "/" +
      out.terms.length +
      "　" +
      fmt(term.x) +
      (op.operator === "+" ? " + " : " × ") +
      "(" +
      fmt(term.y) +
      ")　" +
      (k === out.terms.length - 1 ? "结果 " : "累计 ") +
      fmt(sum);
    if (follow && lastLane !== lane) aim(y);
    lastLane = lane;
    redraw();
  }
  function next(d) {
    k += d;
    if (k < 0 || k >= ops[lane].cells[cell].terms.length) {
      cell += d;
      if (cell < 0 || cell >= ops[lane].cells.length) {
        lane = (lane + d + ops.length) % ops.length;
        cell = d > 0 ? 0 : ops[lane].cells.length - 1;
      }
      k = d > 0 ? 0 : ops[lane].cells[cell].terms.length - 1;
    }
    show();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    bar.querySelector('[data-walk="run"]').textContent = "逐项播放";
  }
  function manual() {
    follow = false;
    bar.lastElementChild.setAttribute("aria-pressed", "false");
  }
  bar.onclick = (e) => {
    e.stopPropagation();
    const a = e.target.dataset.walk;
    if (a === "follow") {
      if (follow) manual();
      else {
        follow = true;
        bar.lastElementChild.setAttribute("aria-pressed", "true");
        lastLane = -1;
        show();
      }
    } else if (a === "run") {
      if (timer) stop();
      else {
        timer = setInterval(() => next(1), reduced ? 1100 : 590);
        e.target.textContent = "暂停逐项";
      }
    } else if (a) {
      stop();
      next(a === "prev" ? -1 : 1);
    }
  };
  if (id === "jepa" && alt && lane === 3)
    cell = frames[index].round * 4 + Math.max(0, frames[index].round - 1);
  if (
    (id === "ssm" || id === "diffusion") &&
    ops[lane].result.length > frames[index].round
  ) {
    const r = id === "diffusion" ? focus : frames[index].round;
    cell = Math.min(ops[lane].cells.length - 1, r * ops[lane].result[0].length);
  }
  show();
  return {
    manual,
    stop,
    destroy() {
      stop();
      bar.remove();
    },
  };
}
