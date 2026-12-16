import { notebook, isNote, searchNotes } from "./notes";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  LayoutGrid,
  List,
  createElement,
  Check,
} from "lucide";

import "katex/dist/katex.min.css";

import { routes } from "./data";
import { track } from "./lab";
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
$(".backTop").onclick = () => {
  $("header .logo").focus({ preventScroll: true });
  window.scrollTo({
    top: 0,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
};
const related = (id) => routes.filter((r) => r.papers.some((p) => p[0] === id));
const paper = ([id, title, note]) =>
  `<article data-reveal><small>20${id.slice(0, 2)}.${id.slice(2, 4)}</small><div><a href="https://arxiv.org/abs/${id}" target="_blank" rel="noopener">${title} ${icon(ArrowUpRight, 16)}</a><p>${note}</p></div><aside>${related(
    id,
  )
    .map((r) => `<a href="#${r.id}">${r.name}</a>`)
    .join("")}</aside></article>`;
function cards(data) {
  return `<div class="cards ${list ? "list" : ""}">${data.map((r, i) => `<section class="card" style="--ink:${r.color};--i:${i}"><div class="art"><small>FIG. ${num(r)}</small>${diagram(r.id)}</div><div class="copy"><a href="#${r.id}"><h2>${r.name} ${icon(ArrowUpRight, 21)}</h2></a><p>${r.desc}</p><div class="tags">${r.models.map((m, i) => `<a href="#${slugs[r.id][i]}">${m} ↗</a>`).join("")}</div></div></section>`).join("")}</div>`;
}
function catalog() {
  const data = routes.filter((r) => r.group === group || group === groups[0]);
  if (!$("#catalog .bar"))
    $("#catalog").innerHTML =
      `<div class="bar"><div class="filters">${groups.map((g) => `<button data-group="${g}">${g}${g === groups[0] ? ` <b>${routes.length}</b>` : ""}</button>`).join("")}</div><div class="switch"><button aria-label="网格视图" data-view="grid">${icon(LayoutGrid)}</button><button aria-label="列表视图" data-view="list">${icon(List)}</button></div></div><div class="cards"></div>`;
  document
    .querySelectorAll("#catalog [data-group]")
    .forEach((b) => b.classList.toggle("on", b.dataset.group === group));
  document
    .querySelectorAll("#catalog [data-view]")
    .forEach((b) =>
      b.classList.toggle("on", (b.dataset.view === "list") === list),
    );
  $("#catalog .cards").outerHTML = cards(data);
}

const heading = (en, title, sub) =>
  `<small class="label rise">${en}</small><h1 class="rise" style="--d:.07s">${title}</h1><p class="rise" style="--d:.14s">${sub}</p>`;
function compare() {
  main.innerHTML =
    heading(
      "COMPARE",
      "架构对比",
      "选择 2 至 4 条路线，横向比较机制与实验前提。",
    ) +
    `<div class="choices">${routes.map((r) => `<button data-pick="${r.id}" class="${selected.includes(r) ? "on" : ""}" ${selected.includes(r) ? (selected.length === 2 ? "disabled" : "") : selected.length === 4 ? "disabled" : ""}>${selected.includes(r) ? icon(Check, 15) : ""}${r.name}</button>`).join("")}</div><div class="scroll" data-reveal><table>${Object.entries(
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
import { experiment } from "./experiments";
import { mount } from "./studio";
import { article, slugs } from "./lessons";
let stopStudio;
function lesson(r, variant) {
  const key = slugs[r.id][variant];
  const model = r.models[variant];
  const trial = experiment(key, r.id, !!variant);
  const demo = {
    ssm: [18, 10],
    rnn: [7, 7],
    linear: [7, 14],
    ttt: [6, 6],
    diffusion: [2, 7],
    jepa: [3, 11],
  }[r.id][variant];

  const next = variant ? routes[(routes.indexOf(r) + 1) % routes.length] : r;
  const nextIndex = 1 - variant;
  const papersForModel = r.papers.length === 1 ? r.papers : [r.papers[variant]];
  main.innerHTML = `<div class="lesson" style="--ink:${r.color}"><a class="back" href="#">${icon(ArrowLeft)} 路线图谱</a><div class="lead"><div>${heading("FIG. " + num(r) + "　" + r.en, model, trial.lead)}</div></div><section class="studio"></section><div class="reader">${article(key)}<button data-example="${demo}">${key === "mamba" ? "回放 France → is 实测" : ["linear", "rnn"].includes(r.id) ? "切到手算模式并查看算例" : "恢复默认值并查看算例"} ↑</button>${trial.html}<h2>05　关键论文</h2>${papersForModel.map(paper).join("")}${track(r)}<a class="next" href="#${slugs[next.id][nextIndex]}">下一篇　${next.models[nextIndex]} ${icon(ArrowRight)}</a></div></div>`;
  stopStudio = mount($(".studio"), r.id, !!variant, trial.cases);
}
function render() {
  stopStudio?.();
  stopStudio = null;
  const id = location.hash.slice(1),
    r = routes.find((r) => r.id === id || slugs[r.id].includes(id));
  document
    .querySelectorAll("header a")
    .forEach((a) =>
      a.classList.toggle(
        "active",
        a.hash === (isNote(id) ? "#notes" : r ? "" : location.hash),
      ),
    );
  if (r) lesson(r, Math.max(0, slugs[r.id].indexOf(id)));
  else if (isNote(id)) notebook(main, id);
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
    main.innerHTML = `<div class="hero"><canvas aria-hidden="true"></canvas><div>${heading("ARCHITECTURE ATLAS", "下一代模型架构图谱", "探索超越标准 Transformer 的计算方式、训练目标与生成方法。")}</div></div><div id="catalog"></div>`;
    wave($("canvas"));
    catalog();
  }
  document.title = $("h1").textContent + " · Beyond Transformer";
  reveal();
}
const revealObserver = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        revealObserver.unobserve(e.target);
      }
    }),
  { rootMargin: "0px 0px -7%" },
);
function reveal() {
  revealObserver.disconnect();
  document.querySelectorAll("[data-reveal], .noteList a").forEach((el, i) => {
    el.style.setProperty("--d", Math.min(i % 6, 5) * 0.05 + "s");
    revealObserver.observe(el);
  });
}
const progress = $("#progress");
const onScroll = () => {
  document.body.classList.toggle("scrolled", scrollY > 6);
  const max = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
};
document.addEventListener("scroll", onScroll, { passive: true });
onScroll();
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
      .map((r) =>
        r.models
          .map(
            (m, i) =>
              `<a href="#${slugs[r.id][i]}">${m}<span>${r.name}</span></a>`,
          )
          .sort(
            (a, b) =>
              Number(b.toLowerCase().includes(">" + q)) -
              Number(a.toLowerCase().includes(">" + q)),
          )
          .join(""),
      )
      .join("") +
      searchNotes(q) +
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
$("#search").disabled = false;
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
  const keep = !!document.querySelector(
    ".sceneTop [href='" + CSS.escape(location.hash) + "']",
  );
  render();
  if (!keep) scrollTo(0, 0);
};
render();
