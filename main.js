import { representation } from "./representation";
import {
  Search,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  LayoutGrid,
  List,
  createElement,
  Check,
} from "lucide";
import katex from "katex";
import "katex/dist/katex.min.css";
import "./style.css";
import { routes } from "./data";
import { experiment, track } from "./lab";
import { diagram, wave } from "./visuals";
const $ = (s) => document.querySelector(s);
const icon = (type, size = 18) =>
  createElement(type, { width: size, height: size, "stroke-width": 1.8 })
    .outerHTML;
const main = $("main"),
  dialog = $("dialog"),
  input = $("input");
let group = "全部路线",
  list = false,
  selected = routes.slice(0, 3);
const groups = [group, ...new Set(routes.map((r) => r.group))];
const num = (r) => String(routes.indexOf(r) + 1).padStart(2, "0");
const papers = [
  ...new Map(routes.flatMap((r) => r.papers).map((p) => [p[0], p])).values(),
].sort((a, b) => b[0].localeCompare(a[0]));
const related = (id) => routes.filter((r) => r.papers.some((p) => p[0] === id));
const paper = ([id, title, note]) =>
  `<article><small>20${id.slice(0, 2)}.${id.slice(2, 4)}</small><div><a href="https://arxiv.org/abs/${id}" target="_blank" rel="noopener">${title} ${icon(ArrowUpRight, 16)}</a><p>${note}</p></div><aside>${related(
    id,
  )
    .map((r) => `<a href="#${r.id}">${r.name}</a>`)
    .join("")}</aside></article>`;
$("#search").innerHTML =
  icon(Search) + "<span>搜索模型或论文</span><kbd>⌘ K</kbd>";
function cards(data) {
  return `<div class="cards ${list ? "list" : ""}">${data.map((r) => `<section class="card" style="--ink:${r.color}"><div class="art"><small>FIG. ${num(r)}</small>${diagram(r.id)}</div><div class="copy"><a href="#${r.id}"><h2>${r.name} ${icon(ArrowUpRight, 21)}</h2></a><p>${r.desc}</p><div class="tags">${r.models.map((m) => `<span>${m}</span>`).join("")}</div></div></section>`).join("")}</div>`;
}
function catalog() {
  const data = routes.filter((r) => r.group === group || group === groups[0]);
  $("#catalog").innerHTML =
    `<div class="bar"><div class="filters">${groups.map((g) => `<button class="${group === g ? "on" : ""}" data-group="${g}">${g}${g === groups[0] ? ` <b>${routes.length}</b>` : ""}</button>`).join("")}</div><div class="switch"><button aria-label="网格视图" data-view="grid" class="${!list ? "on" : ""}">${icon(LayoutGrid)}</button><button aria-label="列表视图" data-view="list" class="${list ? "on" : ""}">${icon(List)}</button></div></div>${cards(data)}`;
}
const heading = (en, title, sub) =>
  `<small class="label">${en}</small><h1>${title}</h1><p>${sub}</p>`;
function compare() {
  main.innerHTML =
    heading(
      "COMPARE",
      "架构对比",
      "选择 2 至 4 条路线，横向比较机制与实验前提。",
    ) +
    `<div class="choices">${routes.map((r) => `<button data-pick="${r.id}" class="${selected.includes(r) ? "on" : ""}" ${selected.includes(r) ? (selected.length === 2 ? "disabled" : "") : selected.length === 4 ? "disabled" : ""}>${selected.includes(r) ? icon(Check, 15) : ""}${r.name}</button>`).join("")}</div><div class="scroll"><table>${Object.entries(
      {
        name: "技术路线",
        method: "核心机制",
        models: "代表模型",
        pro: "优势",
        con: "局限",
        condition: "兑现前提",
        test: "验证实验",
      },
    )
      .map(
        ([key, title]) =>
          `<tr><th>${title}</th>${selected.map((r) => `<td>${key === "name" ? `<a href="#${r.id}">${r.name} ↗</a>` : key === "models" ? r.models.join(" · ") : r[key]}</td>`).join("")}</tr>`,
      )
      .join("")}</table></div>`;
}
import { mount } from "./studio";
import { probe } from "./probe";
let stopStudio;
function lesson(r) {
  main.innerHTML = `<div class="lesson" style="--ink:${r.color}"><a class="back" href="#">${icon(ArrowLeft)} 路线图谱</a><div class="lead"><div>${heading("FIG. " + num(r) + "　" + r.en, r.name, r.desc)}</div><div class="art">${diagram(r.id)}</div></div>${r.id === "ssm" ? '<section class="probe"></section>' : ""}<section class="studio"></section><div class="reader"><h2>01　${r.method}</h2><p>${r.intro}</p><ol>${r.steps
    .split("|")
    .map((s) => "<li>" + s + "</li>")
    .join(
      "",
    )}</ol><div class="math">${katex.renderToString(r.formula)}</div><h2>02　参数实验</h2><p>${r.note}</p><section class="lab"><label>${r.param}<input type="range" min="0" max="1" step="0.01" value="${r.start}"><output></output></label><div id="chart"></div><small>简化数值示例 · 非模型实测</small></section><h2>03　优势与局限</h2><p><strong>优势　</strong>${r.pro}</p><p><strong>局限　</strong>${r.con}</p><h2>04　潜力兑现前提</h2><p>${r.condition}</p><p><strong>建议实验　</strong>${r.test}</p><h2>05　关键论文</h2>${r.papers.map(paper).join("")}${track(r)}<a class="next" href="#${routes[(routes.indexOf(r) + 1) % routes.length].id}">下一篇　${routes[(routes.indexOf(r) + 1) % routes.length].name} ${icon(ArrowRight)}</a></div></div>`;
  const stopDemo = mount($(".studio"), r.id);
  const stopProbe = r.id === "ssm" ? probe($(".probe")) : null;
  stopStudio = () => {
    stopDemo();
    stopProbe?.();
  };
  const slider = $(".lab input");
  slider.oninput = () => {
    const v = +slider.value;
    $(".lab output").textContent = v.toFixed(2);
    $("#chart").innerHTML = experiment(r, v);
  };
  slider.oninput();
}
function render() {
  stopStudio?.();
  stopStudio = null;
  const id = location.hash.slice(1),
    r = routes.find((r) => r.id === id);
  document
    .querySelectorAll("header a")
    .forEach((a) =>
      a.classList.toggle("active", a.hash === (r ? "" : location.hash)),
    );
  if (r) lesson(r);
  else if (id === "representation") representation(main);
  else if (id === "compare") compare();
  else if (id === "papers")
    main.innerHTML =
      heading(
        "PAPER INDEX",
        "论文库",
        papers.length +
          " 篇精选论文，按首次提交月份倒序排列。点击路线可在 arXiv 追踪最新提交。",
      ) +
      '<div class="choices">' +
      routes.map((r) => track(r, true)).join("") +
      '</div><div class="papers">' +
      papers.map(paper).join("") +
      "</div>";
  else {
    main.innerHTML = `<div class="hero"><canvas aria-hidden="true"></canvas><div>${heading("ARCHITECTURE ATLAS", "非 Transformer 技术图谱", "探索下一代语言模型的架构、原理与关键论文。")}</div></div><div id="catalog"></div>`;
    wave($("canvas"));
    catalog();
  }
  document.title = $("h1").textContent + " · Beyond Transformer";
}
main.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { group: g, view, pick } = b.dataset;
  if (g || view) {
    if (g) group = g;
    else list = view === "list";
    catalog();
    $(".filters").scrollLeft =
      $(".filters .on").offsetLeft - $(".filters").offsetLeft - 12;
  }
  if (pick) {
    const r = routes.find((r) => r.id === pick);
    selected = selected.includes(r)
      ? selected.filter((x) => x !== r)
      : [...selected, r];
    compare();
  }
};
input.oninput = () => {
  const q = input.value.trim().toLowerCase();
  const result = routes.filter((r) =>
    [r.name, r.en, r.group, r.models, r.method, r.desc, r.papers, r.id]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
  $("dialog section").innerHTML =
    result
      .map(
        (r) =>
          `<a href="#${r.id}">${r.name}<span>${r.models.join(" · ")}</span></a>`,
      )
      .join("") +
      (q &&
      "矩阵的表达力够吗 表示 硬件 向量符号 vsa hdc xor matmul 研究笔记".includes(
        q,
      )
        ? '<a href="#representation">矩阵的表达力够吗？<span>研究笔记</span></a>'
        : "") +
      (q
        ? papers
            .filter((p) => p.join(" ").toLowerCase().includes(q))
            .map(
              (p) =>
                `<a href="https://arxiv.org/abs/${p[0]}" target="_blank">${p[1]} ↗</a>`,
            )
            .join("")
        : "") || "<p>没有匹配结果，试试 Mamba 或记忆</p>";
};
$("#search").onclick = () => {
  input.value = "";
  input.oninput();
  dialog.showModal();
  input.focus();
};
dialog.onclick = (e) => {
  if (e.target === dialog || e.target.closest("a")) dialog.close();
};
document.onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("#search").click();
  }
  if (dialog.open && e.key === "Enter" && e.target === input) {
    e.preventDefault();
    $("dialog a")?.click();
  }
};
window.onhashchange = () => {
  render();
  scrollTo(0, 0);
};
render();
