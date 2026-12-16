import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  createElement,
} from "lucide";
import { trace, parameters, variants } from "./traces";
import "./studio.css";
import { geometry } from "./geometry";
const glyph = (g) => createElement(g, { width: 17, height: 17 }).outerHTML;
const fmt = (x) => (typeof x === "string" ? x : String(+x.toFixed(3)));
function cells(values, prev = []) {
  return values
    .map(
      (x, i) =>
        `<span class="${prev.length && prev[i] !== x ? "changed" : ""}" style="--shade:${typeof x === "number" ? Math.min(34, 5 + Math.abs(x) * 26) : x === "□" ? 0 : 22}%">${fmt(x)}</span>`,
    )
    .join("");
}
export function mount(el, id) {
  const [param, start, max] = parameters[id];
  let index = 0,
    timer = null,
    alt = false,
    p = start,
    run = trace(id, p);
  const get = (s) => el.querySelector(s);
  el.innerHTML = `<div class="studioHead"><h2>数据流演示</h2><div class="variants">${variants[id].map((v, i) => `<button data-model="${i}" ${variants[id].length === 1 ? "disabled" : ""}>${v}</button>`).join("")}</div></div>
<div class="scope"></div>
<div class="board"><div class="rounds"></div><div class="pipeline"></div>
<div class="memory"></div></div>
<div class="insight"><figure></figure><div class="explanation" aria-live="polite"></div></div>
<div class="adjust"><label>${param}<input type="range" min="${id === "diffusion" ? 1 : 0}" step="${id === "diffusion" ? 1 : 0.05}" max="${max}" value="${p}"><output></output></label><small>简化计算 · 显示至三位小数</small></div>
<div class="transport"><button aria-label="重置" data-action="reset">${glyph(RotateCcw)}</button><button aria-label="上一步" data-action="back">${glyph(ChevronLeft)}</button><button data-action="play"></button><button aria-label="下一步" data-action="next">${glyph(ChevronRight)}</button><div class="scrub" role="group" aria-label="步骤进度"></div><code></code><select aria-label="播放速度"><option>0.5×</option><option selected>1×</option><option>1.5×</option><option>2×</option></select></div>`;
  function draw() {
    const { frames, scope, label } = run;
    const now = frames[index],
      base = now.round * 4;
    get(".scope").textContent = scope;
    get("output").textContent = p;
    el.querySelectorAll("[data-model]").forEach((b, i) =>
      b.setAttribute("aria-pressed", i === Number(alt)),
    );
    get(".rounds").innerHTML = frames
      .filter((_, i) => i % 4 === 0)
      .map(
        (frame, i) =>
          `<button data-frame="${4 * i}" aria-current="${i === now.round}">${id === "diffusion" ? "第 " + (i + 1) + " 轮" : "t = " + (i + 1)}</button>`,
      )
      .join("");
    get(".pipeline").innerHTML = frames
      .slice(base, base + 4)
      .map((frame, i) => {
        const active = i === index % 4;
        return `<button data-frame="${base + i}" class="unit ${active ? "current" : base + i < index ? "past" : "future"}"><small>0${i + 1}</small><b>${frame.name}</b><div class="cells">${base + i <= index ? cells(frame.values) : frame.values.map(() => "<span>·</span>").join("")}</div></button>`;
      })
      .join("");
    get(".memory").innerHTML =
      `<b>${label}</b><div class="cells">${cells(now.before)}</div>${glyph(ArrowRight)}<div class="cells">${cells(now.after, now.before)}</div><small>${now.before === now.after ? "保持" : "写回"}</small>`;
    get("figure").innerHTML = geometry(id, frames, index, p);
    get(".explanation").innerHTML =
      `<div><b>${now.name}</b><code>${now.formula}</code></div><p>${now.explain}</p>`;
    get(".scrub").innerHTML = frames
      .map(
        (f, i) =>
          `<button aria-label="第 ${i + 1} 步 ${f.name}" data-frame="${i}" class="${i <= index ? "done" : ""}"></button>`,
      )
      .join("");
    get(".transport code").textContent = index + 1 + " / " + frames.length;
    get("[data-action=back]").disabled = index === 0;
    get("[data-action=next]").disabled = index === frames.length - 1;
    playLabel();
  }
  function playLabel() {
    get("[data-action=play]").innerHTML = timer
      ? glyph(Pause) + "暂停"
      : glyph(Play) + (index === run.frames.length - 1 ? "重播" : "播放");
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    playLabel();
  }
  function play() {
    if (index === run.frames.length - 1) index = 0;
    timer = setInterval(
      () => {
        index++;
        if (index === run.frames.length - 1) stop();
        draw();
      },
      2600 / parseFloat(get("select").value),
    );
    draw();
  }
  function recalc() {
    run = trace(id, p, alt);
    index = Math.min(index, run.frames.length - 1);
    draw();
  }
  el.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const { action, frame, model } = button.dataset;
    if (action === "play") return timer ? stop() : play();
    stop();
    if (model !== undefined) {
      alt = model === "1";
      return recalc();
    }
    if (frame !== undefined) index = +frame;
    if (action === "next") index++;
    if (action === "back") index--;
    if (action === "reset") index = 0;
    draw();
  };
  get("select").onchange = () => {
    if (timer) {
      stop();
      play();
    }
  };
  get("input").oninput = (e) => {
    stop();
    p = +e.target.value;
    recalc();
  };
  draw();
  return stop;
}
