import { controls, jepaView } from "./jepa";
import { ssdView } from "./ssd";
import {
  defaults,
  kinds,
  matrixControls,
  memoryView,
  recall,
} from "./matrix-memory.js";
import { learnerView } from "./ttt.js";
import { contexts, predictionView } from "./denoiser.js";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Focus,
  Maximize,
  createElement,
} from "lucide";
import { inputs, trace, parameters, variants } from "./traces";
import { replay } from "./replay";
import { mechanism } from "./mechanism";
import { slugs } from "./lessons";
import { palette } from "./model-scenes";
import "./studio.css";
const glyph = (g) => createElement(g, { width: 17, height: 17 }).outerHTML;
const fmt = (v) => (typeof v === "number" ? String(+v.toFixed(4)) : v);
const vector = (vs) => vs.map(fmt).join("　");
const control = (action, icon, name) =>
  `<button data-action="${action}" aria-label="${name}" title="${name}">${glyph(icon)}</button>`;
export function mount(el, id, alt, cases) {
  const [param, start, max] =
      id === "jepa" && alt ? ["解码阈值", 0.5, 1] : parameters[id],
    kind = kinds[id]?.[+alt],
    ttt = id === "ttt",
    mask = id === "diffusion";
  let trained = !!kind,
    settings = defaults(),
    terrain = false,
    seed = id === "ssm" && alt ? 2 : 0,
    focus = 0,
    measured = false,
    component = 0,
    index =
      id === "jepa"
        ? alt
          ? 11
          : 3
        : trained
          ? 11
          : id === "ssm" && alt
            ? 10
            : 0,
    timer = null,
    p = start,
    mechanismMode = false,
    rates = inputs.map(() => start),
    xs = [...inputs],
    run = compute();
  function compute() {
    return trained
      ? recall(kind, xs, settings)
      : trace(id, ttt ? rates : p, alt, xs, seed);
  }
  const get = (s) => el.querySelector(s);
  el.innerHTML = `<div class="sceneTop"><b>计算空间</b><div>${variants[id].map((v, i) => `<a data-model="${i}" href="#${slugs[id][i]}" aria-current="${+alt === i}">${v}</a>`).join("")}</div><button data-action="mode"></button>${control("expand", Maximize, "切换全屏")}</div>
 <div class="viewport"><div class="mechanism"><div class="overview"></div><div class="stages"></div></div><div class="space">
 <div class="sceneLegend">正在加载三维场景…</div><div class="orbit"><canvas aria-label="三维计算图，拖动旋转，点选计算节点"></canvas><div class="captions"></div><div class="valueTip" hidden></div></div><div class="stageRail">
 ${palette.map((c, j) => `<button data-stage="${j}" style="--tone:${c}"></button>`).join("")}
 </div>
 <div class="camera"><span>拖动旋转 · 点选查看数值</span>${control("minus", Minus, "缩小")}${control("home", Focus, "复位视角")}${control("plus", Plus, "放大")}</div></div>
 <div class="inspect"><section class="caseSwitch" aria-label="对照实验">${cases.map(({ label }, i) => `<button data-case="${i}" aria-pressed="false">${i ? "B" : "A"} · ${label}</button>`).join("")}</section><div class="roundPick"></div><div class="detail" aria-live="polite"></div>
 <div class="tune">${id === "ssm" && !alt ? '<button data-action="replay">回放实测 · France → is</button>' : ""}<section class="params">${id === "jepa" ? controls(alt) : ""}${id === "ssm" && alt ? '<label>每块长度<select class="chunkSize"><option>1</option><option selected>2</option><option>4</option></select></label>' : ""}${kind ? matrixControls(settings) : ""}${ttt ? '<label>调节范围<select class="rateScope"><option value="all">全部位置</option><option value="step">只改当前步</option></select></label>' : ""}${mask ? `<label>初始序列<select class="context">${contexts[Number(alt)].map((c, i) => `<option value="${i}">${c}</option>`).join("")}</select></label>` : ""}<label class="parameter">${param}<input type="range" min="${mask ? 1 : 0}" step="${mask ? 1 : ttt ? 0.01 : 0.05}" max="${max}" value="${p}"><output></output></label>
 ${
   mask || id === "jepa"
     ? ""
     : `<div class="xs"><span>输入 x</span> ${xs
         .map(
           (x, i) =>
             `<select data-x="${i}" aria-label="第 ${i + 1} 项 x">${Array.from(
               { length: 21 },
               (_, k) => (k - 10) / 10,
             )
               .map((n) => `<option ${n === x ? "selected" : ""}>${n}</option>`)
               .join("")}</select>`,
         )
         .join("")}</div>`
 }
 ${ttt ? '<button data-action="terrain">查看损失曲面</button>' : ""}<button data-action="restore">恢复默认参数</button></section></div></div></div>
 <div class="transport">${control("reset", RotateCcw, "回到开头")}${control("back", ChevronLeft, "上一步")}<button data-action="play"></button>${control("next", ChevronRight, "下一步")}<div class="scrub"></div><code></code><select aria-label="播放速度"><option>0.5×</option><option selected>1×</option><option>1.5×</option><option>2×</option></select></div><div class="scope"></div>`;
  if (get("[data-action=replay]")) {
    get(".tune").insertAdjacentHTML(
      "afterbegin",
      `<label class="componentPick" hidden>实测状态分量<select>${Array.from({ length: 16 }, (_, i) => "<option>" + i + "</option>").join("")}</select></label>`,
    );
    get(".componentPick select").onchange = (e) => seek(index, +e.target.value);
  }
  let unavailable = false,
    scene,
    disposed = false;
  function fallback() {
    unavailable = true;
    get("[data-action=mode]").hidden = true;
    get(".space").hidden = true;
    mechanismMode = true;
    draw();
  }
  import("./spatial").then(
    ({ spatial }) => {
      if (disposed) return;
      scene = spatial(get("canvas"), seek, id, alt, fallback);
      if (scene) draw();
    },
    () => {
      if (!disposed) fallback();
    },
  );
  function draw() {
    const { frames, label, scope } = run,
      now = frames[index],
      step = index % 4;
    el.style.setProperty("--tone", palette[step]);
    get(".scope").textContent =
      (unavailable ? "当前浏览器无法加载 3D，已切换到原理图。" : "") +
      (measured || trained ? "" : "简化计算 · ") +
      scope;
    get(".params").hidden = measured;
    if (get(".componentPick")) {
      get(".componentPick").hidden = !measured;
      get(".componentPick select").value = component;
    }
    if (kind) {
      get(".parameter").hidden = trained;
      get(".lookupLabel").hidden = !trained;
      get(".records").hidden = !trained;
      get(".xs span").textContent = trained ? "值₁" : "输入 x";
      get(".params").classList.toggle("trained", trained);
    }
    if (get("[data-action=replay]"))
      get("[data-action=replay]").textContent = measured
        ? "返回可调参数演示"
        : "回放实测 · France → is";
    get("[data-action=mode]").hidden = unavailable;
    if (ttt) {
      get("[data-action=terrain]").hidden = unavailable;
      get("[data-action=terrain]").textContent =
        terrain && !mechanismMode ? "返回权重图" : "查看损失曲面";
    }
    const show = measured
      ? (vs) => vs.map((v) => v.toFixed(7)).join("　")
      : vector;
    if (ttt) {
      p = now.example.eta;
      get("input").value = p;
      el.querySelectorAll("[data-round]").forEach(
        (b, i) => (b.title = "η = " + rates[i]),
      );
    }
    get("output").textContent = p;
    get(".space").hidden = mechanismMode;
    get(".mechanism").hidden = !mechanismMode;
    get("[data-action=mode]").textContent = mechanismMode
      ? "查看 3D"
      : "原理图";
    if (mechanismMode) {
      get(".overview").innerHTML = mechanism(
        id,
        frames,
        index,
        alt,
        p,
        component,
      );
      get(".stages").innerHTML = frames
        .slice(0, 4)
        .map(
          (f, i) =>
            `<button data-phase="${i}" aria-current="${step === i}">${f.name}</button>`,
        )
        .join("");
    }
    el.querySelectorAll("[data-stage]").forEach((b, i) => {
      b.innerHTML = `<small>0${i + 1}</small>${frames[i].name}`;
      b.setAttribute("aria-current", i === step);
    });
    if (get(".scrub").childElementCount !== frames.length) {
      get(".roundPick").innerHTML = frames
        .filter((_, i) => i % 4 === 0)
        .map(
          (_, i) =>
            `<button data-round="${i}">${measured ? frames[i * 4].token : "T" + (i + 1)}</button>`,
        )
        .join("");
      get(".scrub").innerHTML = frames
        .map((_, i) => `<button data-frame="${i}"></button>`)
        .join("");
    }
    el.querySelectorAll("[data-round]").forEach((b, i) => {
      b.setAttribute("aria-current", i === now.round);
      if (kind)
        b.textContent =
          "T" + (i + 1) + (trained ? " " + settings.names[i] : "");
    });
    el.querySelectorAll("[data-frame]").forEach((b, i) => {
      b.setAttribute("aria-label", `第 ${i + 1} 步 ${frames[i].name}`);
      b.setAttribute("aria-current", i === index);
      b.classList.toggle("done", i <= index);
    });
    if (mask && now.before[focus] !== "□") focus = now.before.indexOf("□");
    get(".detail").innerHTML =
      `<h3>${now.name}</h3><code>${now.formula}</code><p>${now.explain}</p>
 ${now.jepa ? jepaView(now.jepa, step) : now.ssd ? ssdView(now, step) : trained ? memoryView(now, step, focus) : ttt ? learnerView(now, step, alt, focus) : mask ? predictionView(now, focus, step) : `<small>计算结果</small><div>${show(now.values)}</div><small>${label} · ${now.before === now.after ? "保持" : "写回"}</small><div>${show(now.before)}${now.before === now.after ? "" : " → " + show(now.after)}</div>`}`;
    get(".transport code").textContent = index + 1 + " / " + frames.length;
    get("[data-action=back]").disabled = index === 0;
    get("[data-action=next]").disabled = index === frames.length - 1;
    get("[data-action=play]").innerHTML = timer
      ? glyph(Pause) + "暂停"
      : glyph(Play) + (index === frames.length - 1 ? "重播" : "播放");
    if (!mechanismMode)
      scene?.update(frames, index, !!timer, p, focus, terrain);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function seek(i, j) {
    if ((ttt || mask || trained) && j !== undefined) focus = j;
    if (measured && j !== undefined) {
      component = j;
      run = replay(j);
    }
    stop();
    index = i;
    draw();
  }
  function play() {
    if (index === run.frames.length - 1) index = 0;
    timer = setInterval(
      () => {
        index++;
        if (index === run.frames.length - 1) stop();
        draw();
      },
      2400 / parseFloat(get(".transport select").value),
    );
    draw();
  }
  function reset(which) {
    const trial = cases[which];
    const mode = trial ? !trial.manual : trained;
    if (trial) {
      measured = false;
      mechanismMode = unavailable;
      index = trial.frame;
    }
    focus = trial?.focus ?? 0;
    p = trial?.p ?? start;
    seed = trial?.seed ?? (id === "ssm" && alt ? 2 : 0);
    xs = [...(trial?.xs ?? inputs)];
    get("input").value = p;
    el.querySelectorAll("[data-x]").forEach((b, i) => (b.value = xs[i]));
    if (kind) {
      trained = mode;
      settings = trial ? structuredClone(trial.settings) : defaults();
      get(".memoryMode").value = trained ? "trained" : "manual";
      get(".lookup").value = settings.lookup;
      el.querySelectorAll("[data-key]").forEach(
        (b, i) => (b.value = settings.names[i]),
      );
      el.querySelectorAll("[data-second]").forEach(
        (b, i) => (b.value = settings.second[i]),
      );
    }
    if (ttt) {
      rates = trial ? [...trial.rates] : inputs.map(() => start);
      get(".rateScope").value = trial && alt ? "step" : "all";
      terrain = false;
    }
    if (mask) {
      get(".context").value = seed;
      if (!trial) index = 0;
    }
    if (id === "jepa") {
      get(".viewInput").value = seed % 4;
      if (!alt) get(".pairMode").value = seed - (seed % 4);
    }
    if (get(".chunkSize")) get(".chunkSize").value = seed;
    recalc();
    if (trial)
      get('[data-case="' + which + '"]').setAttribute("aria-pressed", "true");
  }
  function clearCases() {
    el.querySelectorAll("[data-case]").forEach((b) =>
      b.setAttribute("aria-pressed", "false"),
    );
  }
  function recalc() {
    clearCases();

    run = compute();
    seek(Math.min(index, run.frames.length - 1));
  }
  el.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const { action, stage, round, phase, frame } = button.dataset;
    if (button.dataset.case !== undefined) return reset(+button.dataset.case);
    if (action === "expand")
      return document.fullscreenElement
        ? document.exitFullscreen()
        : el.requestFullscreen();
    if (["plus", "minus", "home"].includes(action))
      return scene?.camera(
        action === "home" ? 0 : action === "plus" ? 0.15 : -0.15,
      );
    if (action === "play") return timer ? seek(index) : play();
    if (action === "terrain" && !unavailable) {
      terrain = mechanismMode || !terrain;
      mechanismMode = false;
      return seek(index);
    }
    if (action === "mode") {
      mechanismMode = !mechanismMode;
      draw();
      return;
    }
    if (phase !== undefined) return seek(index - (index % 4) + Number(phase));
    if (action === "replay") {
      clearCases();
      measured = !measured;
      component = 0;
      run = measured ? replay(component) : trace(id, p, alt, xs);
      return seek(measured ? 18 : 0);
    }
    if (button.dataset.position !== undefined) {
      focus = +button.dataset.position;
      seek(index);
      get('[data-position="' + focus + '"]').focus({ preventScroll: true });
      return;
    }
    if (action === "restore") return reset();
    if (stage !== undefined) return seek(index - (index % 4) + Number(stage));
    if (round !== undefined) return seek(round * 4 + (index % 4));
    if (frame !== undefined) return seek(+frame);
    seek(action === "next" ? index + 1 : action === "back" ? index - 1 : 0);
  };
  if (!document.fullscreenEnabled) get("[data-action=expand]").hidden = true;
  el.querySelectorAll("[data-x]").forEach(
    (b) =>
      (b.onchange = () => {
        xs[b.dataset.x] = +b.value;
        recalc();
      }),
  );
  if (kind) {
    get(".memoryMode").onchange = ({ target }) => {
      trained = target.value === "trained";
      focus = 0;
      recalc();
    };
    get(".lookup").onchange = ({ target }) => {
      settings.lookup = target.value;
      index = index - (index % 4) + 3;
      recalc();
    };
    el.querySelectorAll("[data-key]").forEach(
      (b, i) =>
        (b.onchange = () => {
          settings.names[i] = b.value;
          recalc();
        }),
    );
    el.querySelectorAll("[data-second]").forEach(
      (b, i) =>
        (b.onchange = () => {
          settings.second[i] = +b.value;
          recalc();
        }),
    );
  }
  if (get(".chunkSize"))
    get(".chunkSize").onchange = (e) => {
      seed = +e.target.value;
      recalc();
    };
  if (id === "jepa")
    el.querySelectorAll(".viewInput,.pairMode").forEach(
      (select) =>
        (select.onchange = () => {
          seed = +get(".viewInput").value + (alt ? 0 : +get(".pairMode").value);
          recalc();
        }),
    );
  get(".transport select").onchange = () => {
    if (timer) {
      stop();
      play();
    }
  };
  if (mask)
    get(".context").onchange = ({ target }) => {
      seed = +target.value;
      index %= 4;
      recalc();
    };
  if (ttt) get(".rateScope").onchange = () => seek(index);
  get("input").oninput = (e) => {
    p = +e.target.value;
    if (ttt) {
      if (get(".rateScope").value === "step") rates[Math.floor(index / 4)] = p;
      else rates.fill(p);
    }
    recalc();
  };
  el.parentElement.querySelectorAll("[data-trial]").forEach((button) => {
    button.onclick = () => {
      const i = +button.dataset.trial;
      reset(i);
      get('[data-case="' + i + '"]').focus({ preventScroll: true });
      el.scrollIntoView({ block: "start" });
    };
  });
  const jump = el.parentElement.querySelector("[data-example]");
  if (jump)
    jump.onclick = () => {
      if (id === "ssm" && !alt) {
        mechanismMode = unavailable;
        if (!measured) get("[data-action=replay]").click();
        seek(18, 0);
      } else {
        if (kind) {
          trained = false;
          get(".memoryMode").value = "manual";
        }
        get("[data-action=restore]").click();
        mechanismMode = unavailable || !ttt;
        seek(Math.min(Number(jump.dataset.example), run.frames.length - 1));
      }
      el.scrollIntoView({ block: "start" });
    };
  draw();
  return () => {
    stop();
    disposed = true;
    scene?.destroy();
  };
}
