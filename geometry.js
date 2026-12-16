const line = (x, y, u, v, attrs = "") =>
  `<path d="M${x} ${y}L${u} ${v}" ${attrs}/>`;
const text = (x, y, s) =>
  `<text x="${x}" y="${y}" stroke="none" fill="currentColor" text-anchor="middle" font-size="11">${s}</text>`;
const point = (x, y, r = 3) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;
const box = (x, y, w, h, alpha = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="currentColor" fill-opacity="${alpha}"/>`;
const faint = 'opacity=".32" stroke-dasharray="3 3"';
const arrow = 'marker-end="url(#tip)" class="flowLine"';
export function geometry(id, frames, index, p) {
  const { round: t, after, before } = frames[index],
    j = index % 4,
    at = (step) => frames[4 * t + step].values;
  let g = "",
    caption = "";
  if (id === "linear" || id === "rnn") {
    const c = id === "linear" ? p : 0.6,
      s = Math.sqrt(1 - c * c);
    g =
      line(30, 82, 137, 82, arrow) +
      line(30, 82, 30 + 76 * c, 82 - 76 * s, arrow) +
      point(30, 82) +
      text(141, 74, "A") +
      text(19 + 76 * c, Math.max(11, 76 - 76 * s), "B");
    g += text(224, 16, "记忆行 · 两个分量") + line(218, 24, 218, 87, faint);
    after.slice(0, 2).forEach((v, i) => {
      const scale = 39,
        b = before[i],
        y = 30 + 32 * i;
      g +=
        box(218 + Math.min(0, b * scale), y, Math.abs(b) * scale, 8, 0.1) +
        box(218 + Math.min(0, v * scale), y + 10, Math.abs(v) * scale, 8, 0.6);
    });
    caption = `键夹角 ${Math.round((Math.acos(c) * 180) / Math.PI)}° · 浅色为更新前，深色为更新后`;
  } else if (id === "diffusion") {
    after.forEach((w, i) => {
      const x = 24 + 50 * i;
      if (w === "□" && j < 3)
        before.forEach((v, k) => {
          if (v !== "□")
            g += line(24 + 50 * k, 31, x, 63, 'class="flowLine" opacity=".55"');
        });
      g +=
        box(x - 15, 5, 30, 26, 0.06) +
        text(x, 22, before[i]) +
        box(x - 15, 63, 30, 26, w === "□" ? 0.02 : 0.26) +
        text(x, 80, j === 1 && w === "□" ? at(1)[i] : w);
      if (j === 2 && at(2)[i])
        g += text(x, 52, Math.round(at(2)[i] * 100) + "%");
    });
    caption = [
      "已知词为所有空位提供上下文",
      "下排展示候选词，尚未写回",
      "各空位独立评分",
      "下排为本轮提交的结果",
    ][j];
  } else if (id === "jepa") {
    const theta = after[0];
    g =
      line(98, 88, 187, 88, arrow) +
      text(218, 91, "目标") +
      line(
        98,
        88,
        98 + 73 * Math.cos(theta),
        88 - 73 * Math.sin(theta),
        arrow,
      ) +
      text(78, 17, "预测");
    caption = "预测与目标的夹角 " + Math.round((theta * 180) / Math.PI) + "°";
  } else if (id === "ttt") {
    const target = at(0)[1],
      pred = at(0)[0],
      next = at(3)[0];
    const pos = (x) => 150 + x * 88,
      loss = (x) => 83 - 14 * (x - target) ** 2;
    for (let i = -1.5; i < 1.5; i += 0.05)
      g += line(pos(i), loss(i), pos(i + 0.05), loss(i + 0.05));
    g += point(pos(pred), loss(pred), 4) + text(pos(target), 96, "目标");
    if (j >= 2)
      g +=
        line(pos(pred), loss(pred), pos(next), loss(next), arrow) +
        point(pos(next), loss(next), 5);
    caption = "横轴为预测值 · 沿平方损失曲线观察一次梯度更新";
  } else {
    const names = ["h₁", "h₂"];
    g = line(18, 50, 285, 50, faint);
    names.forEach((name, i) => {
      const x = 54 + i * 135,
        v = after[i],
        b = before[i],
        scale = 27;
      g +=
        text(x + 28, 95, name) +
        box(x, 50 - Math.max(b * scale, 0), 21, Math.abs(b) * scale, 0.1) +
        box(
          x + 33,
          50 - Math.max(v * scale, 0),
          21,
          Math.abs(v) * scale,
          0.54,
        ) +
        line(x + 10, 50 - b * scale, x + 44, 50 - v * scale, arrow);
    });
    caption = "虚线为零 · 浅柱为旧值，深柱为当前值";
  }
  return `<svg aria-label="${caption}" viewBox="0 0 300 100" stroke="currentColor" fill="none" stroke-width="1.3"><defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="currentColor" stroke="none"/></marker></defs>${g}</svg><figcaption>${caption}</figcaption>`;
}
