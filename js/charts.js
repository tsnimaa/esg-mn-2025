// Interactive charts (Observable Plot + d3). Every function takes lang = "mn" | "en".
export const PAL = {
  sector: { "Bank": "#2a78d6", "Other financial": "#1baf7a", "Non-financial": "#eb6834" },
  cluster: { "Leaders": "#2a78d6", "Middle": "#eda100", "Weak": "#eb6834" },
  status: { yes: "#1baf7a", no: "#eb6834", num: "#8fb8ea", na: "#c9c6bd" },
  pillar: { MS: "#6250d6", E: "#1baf7a", S: "#eda100", G: "#2a78d6" }
};
const T = (lang, mn, en) => (lang === "mn" ? mn : en);
export const SECTOR_LABEL = {
  mn: { "Bank": "Банк", "Other financial": "Бусад санхүүгийн", "Non-financial": "Санхүүгийн бус" },
  en: { "Bank": "Bank", "Other financial": "Other financial", "Non-financial": "Non-financial" }
};
export const CLUSTER_LABEL = {
  mn: { Leaders: "Тэргүүлэгч", Middle: "Дунд", Weak: "Сул" },
  en: { Leaders: "Leaders", Middle: "Middle", Weak: "Weak" }
};
export const STATUS_LABEL = {
  mn: { yes: "Тийм", no: "Үгүй", num: "Тоо өгсөн", na: "Хариулаагүй" },
  en: { yes: "Yes", no: "No", num: "Number given", na: "Not answered" }
};
export const PILLAR_LABEL = {
  mn: { MS: "Удирдлагын систем", E: "Байгаль орчин", S: "Нийгэм", G: "Засаглал" },
  en: { MS: "Management system", E: "Environment", S: "Social", G: "Governance" }
};
const fmt = (x) => (x == null || Number.isNaN(x) ? "–" : `${Math.round(x)}%`);
const wrap = (s, n = 48) => {
  const words = String(s).split(" "); const out = []; let line = "";
  for (const w of words) { if ((line + " " + w).trim().length > n) { out.push(line.trim()); line = w; } else line += " " + w; }
  out.push(line.trim()); return out.join("\n");
};

// ---------- question groups: answered bar + Yes marker ----------
export function groupsHeatmap(Plot, groups, lang, width, questions = []) {
  const pilOf = new Map(questions.map(q => [q.group, q.pillar]));
  const g = groups.map(d => ({ ...d, lab: `${lang === "mn" ? d.group : d.group_en} (${d.n_q})`,
    pil: PILLAR_LABEL[lang][pilOf.get(d.group) || "MS"] }))
    .sort((a, b) => b.answered - a.answered);
  const tip = d => `${d.lab}\n${T(lang, "Хариулсан", "Answered")}: ${fmt(d.answered)}\n${T(lang, "Тийм (Тийм/Үгүй асуултаас)", "Yes (of Yes/No questions)")}: ${d.yes == null ? T(lang, "Тийм/Үгүй асуулт байхгүй", "no Yes/No questions") : fmt(d.yes)}\n${T(lang, "Хариулаагүй", "Not answered")}: ${fmt(d.na)}`;
  return Plot.plot({
    caption: T(lang, "Багана = хариулсан хувь · ◆ = «Тийм» гэсэн хувь (Тийм/Үгүй асуултаас)", "Bar = share answered · ◆ = share of Yes answers (Yes/No questions)"),
    width, height: 26 * g.length + 70, marginLeft: lang === "mn" ? 250 : 180, marginRight: 40,
    x: { domain: [0, 100], label: T(lang, "Хувь, % →", "Per cent →"), grid: true },
    y: { domain: g.map(d => d.lab), label: null, tickSize: 0 },
    color: { domain: Object.values(PILLAR_LABEL[lang]), range: Object.values(PAL.pillar), legend: true },
    marks: [
      Plot.barX(g, { x: 100, y: "lab", fill: "currentColor", fillOpacity: 0.06, rx: 4, insetTop: 4, insetBottom: 4 }),
      Plot.barX(g, { x: "answered", y: "lab", fill: "pil", fillOpacity: 0.85, rx: 4, insetTop: 4, insetBottom: 4 }),
      Plot.text(g, { x: "answered", y: "lab", text: d => fmt(d.answered), dx: -18, fill: "white", fontWeight: 700, fontSize: 11 }),
      Plot.dot(g.filter(d => d.yes != null), { x: "yes", y: "lab", r: 6, fill: "white", stroke: "#1f1f1f", strokeWidth: 2, symbol: "diamond" }),
      Plot.tip(g, Plot.pointerY({ x: "answered", y: "lab", title: tip }))
    ]
  });
}

// ---------- Yes ratio of each Yes/No question ----------
export function questionBars(Plot, questions, lang, width) {
  const q = questions.filter(d => d.type === "Y/N").map(d => ({ ...d, pil: PILLAR_LABEL[lang][d.pillar] }));
  return Plot.plot({
    width, height: 15 * 31 + 70, marginLeft: 50, marginRight: 40, style: { fontSize: "10px" },
    x: { domain: [0, 100], label: T(lang, "«Тийм» гэж хариулсан компанийн хувь, % →", "Companies answering Yes, % →"), grid: true },
    y: { label: null, domain: q.slice().sort((a, b) => a.yes - b.yes).map(d => d.code).reverse() },
    color: { domain: Object.values(PILLAR_LABEL[lang]), range: Object.values(PAL.pillar), legend: true },
    marks: [
      Plot.barX(q, { x: "yes", y: "code", fill: "pil", rx: 2, insetTop: 1.5, insetBottom: 1.5 }),
      Plot.text(q, { x: "yes", y: "code", text: d => `${d.yes}%`, dx: 14, fontSize: 10 }),
      Plot.tip(q, Plot.pointerY({ x: "yes", y: "code",
        title: d => `${d.code} · ${lang === "mn" ? d.group : d.group_en}\n${lang === "mn" ? wrap(d.question) : ""}\n${T(lang, "Тийм", "Yes")}: ${d.yes}%` })),
      Plot.ruleX([0])
    ]
  });
}

// ---------- answered vs Yes for every company ----------
export function companyDumbbell(Plot, firms, lang, sectors, width) {
  const f = firms.filter(d => sectors.includes(d.sector));
  const order = f.slice().sort((a, b) => a.yes - b.yes).map(d => d.firm);
  return Plot.plot({
    width, height: Math.max(220, 26 * f.length + 60), marginLeft: 56,
    x: { domain: [35, 102], label: T(lang, "Хувь →", "Per cent →"), grid: true },
    y: { domain: order, label: null },
    color: { domain: Object.keys(PAL.sector), range: Object.values(PAL.sector) },
    marks: [
      Plot.link(f, { x1: "ans", x2: "yes", y1: "firm", y2: "firm", stroke: "currentColor", strokeOpacity: 0.18, strokeWidth: 3 }),
      Plot.dot(f, { x: "ans", y: "firm", r: 5.5, stroke: "currentColor", fill: "var(--bs-body-bg, white)", strokeWidth: 1.5 }),
      Plot.dot(f, { x: "yes", y: "firm", r: 6.5, fill: "sector" }),
      Plot.tip(f, Plot.pointerY({ x: "yes", y: "firm",
        title: d => `${d.firm} · ${SECTOR_LABEL[lang][d.sector]}\n${T(lang, "Хариулсан", "Answered")}: ${d.ans}%\n${T(lang, "Тийм", "Yes")}: ${d.yes}%` }))
    ]
  });
}

// ---------- listed companies vs national survey ----------
export function surveyChart(Plot, survey, lang, width) {
  const s = survey.map(d => ({ ...d, item: lang === "mn" ? d.item_mn : d.item_en }));
  return Plot.plot({
    width, height: 230, marginLeft: lang === "mn" ? 270 : 210,
    x: { domain: [0, 100], label: T(lang, "Байгууллагын хувь, % →", "Share of organisations, % →"), grid: true },
    y: { domain: s.map(d => d.item), label: null },
    marks: [
      Plot.link(s, { x1: "national", x2: "listed", y1: "item", y2: "item", stroke: "currentColor", strokeOpacity: 0.18, strokeWidth: 5, markerEnd: "arrow" }),
      Plot.dot(s, { x: "national", y: "item", r: 9, fill: "#bdb9ae" }),
      Plot.dot(s, { x: "listed", y: "item", r: 9, fill: "#2a78d6" }),
      Plot.text(s, { x: "national", y: "item", text: d => `${Math.round(d.national)}%`, dy: -17, fontSize: 12, fill: "#8a877e" }),
      Plot.text(s, { x: "listed", y: "item", text: d => `${Math.round(d.listed)}%`, dy: -17, fontSize: 12, fontWeight: 700, fill: "#2a78d6" })
    ]
  });
}

// ---------- metric vs total assets (log scale) with a fitted line ----------
export function sizeScatter(Plot, firms, lang, metric, sectors, width, highlight = null) {
  const f = firms.filter(d => sectors.includes(d.sector));
  const lab = { yes: T(lang, "«Тийм» харьцаа, %", "Yes ratio, %"), ans: T(lang, "Хариулсан харьцаа, %", "Answered ratio, %"),
                qans: T(lang, "Тоон асуултад хариулсан, %", "Number questions answered, %") }[metric];
  let line = [], slope = null;
  if (f.length > 2) {
    const xs = f.map(d => Math.log10(d.assets)), ys = f.map(d => d[metric]);
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const lo = Math.min(...xs) - 0.1, hi = Math.max(...xs) + 0.1;
    line = [lo, hi].map(x => ({ a: 10 ** x, v: my + slope * (x - mx) }));
  }
  const plot = Plot.plot({
    width, height: 470, marginRight: 30,
    x: { type: "log", label: T(lang, "Нийт хөрөнгө, тэрбум ₮ (лог шкал) →", "Total assets, MNT billion (log scale) →"), grid: true },
    y: { domain: [30, 105], label: `↑ ${lab}`, grid: true },
    color: { domain: Object.keys(PAL.sector), range: Object.values(PAL.sector) },
    marks: [
      Plot.line(line, { x: "a", y: "v", stroke: "currentColor", strokeOpacity: 0.55, strokeWidth: 2, strokeDasharray: "6,4" }),
      Plot.dot(f, { x: "assets", y: metric, r: 8, fill: "sector", stroke: "var(--bs-body-bg, white)", strokeWidth: 1.5 }),
      Plot.dot(f.filter(d => d.firm === highlight), { x: "assets", y: metric, r: 15, stroke: "currentColor", strokeWidth: 2.5, fill: "none" }),
      Plot.text(f, { x: "assets", y: metric, text: "firm", dy: -14, fontSize: 10.5, fill: "currentColor", fillOpacity: 0.7 }),
      Plot.dot(f, Plot.pointer({ x: "assets", y: metric, r: 13, fill: "none", stroke: "sector", strokeWidth: 3 })),
      Plot.tip(f, Plot.pointer({ x: "assets", y: metric, fontSize: 12,
        title: d => `${d.firm} · ${SECTOR_LABEL[lang][d.sector]}\n` +
          `${T(lang, "Нийт хөрөнгө", "Total assets")}: ${Math.round(d.assets).toLocaleString()} ${T(lang, "тэрбум ₮", "bn MNT")}\n` +
          `${T(lang, "«Тийм» харьцаа", "Yes ratio")}: ${d.yes}%\n${T(lang, "Хариулсан", "Answered")}: ${d.ans}%\n` +
          `${T(lang, "Тоон асуултад хариулсан", "Number questions answered")}: ${d.qans}%\n` +
          `${T(lang, "Бүлэг", "Group")}: ${CLUSTER_LABEL[lang][d.cluster]}` }))
    ]
  });
  return { plot, slope };
}

// ---------- what-if: predicted probability of a Yes answer ----------
export function probYes(model, assetsBn, sector) {
  const z = model.b0 + model.b_size * (Math.log10(assetsBn * 1e9) - model.mean_log)
    + (sector === "Bank" ? model.b_bank : sector === "Other financial" ? model.b_other : 0);
  return 1 / (1 + Math.exp(-z));
}
export function whatIfCurve(Plot, model, lang, assetsBn, sector, width) {
  const grid = Array.from({ length: 80 }, (_, i) => 10 ** (0.6 + i * (4.5 - 0.6) / 79));
  const curve = grid.map(a => ({ a, p: 100 * probYes(model, a, sector) }));
  const p = 100 * probYes(model, assetsBn, sector);
  return Plot.plot({
    width, height: 300,
    x: { type: "log", label: T(lang, "Нийт хөрөнгө, тэрбум ₮ →", "Total assets, MNT billion →"), grid: true },
    y: { domain: [40, 100], label: T(lang, "↑ «Тийм» гэж хариулах магадлал, %", "↑ Probability of a Yes answer, %"), grid: true },
    marks: [
      Plot.areaY(curve, { x: "a", y1: 40, y2: "p", fill: PAL.sector[sector], fillOpacity: 0.12 }),
      Plot.line(curve, { x: "a", y: "p", stroke: PAL.sector[sector], strokeWidth: 3 }),
      Plot.ruleX([assetsBn], { stroke: "currentColor", strokeOpacity: 0.35, strokeDasharray: "4,4" }),
      Plot.dot([{ a: assetsBn, p }], { x: "a", y: "p", r: 9, fill: PAL.sector[sector], stroke: "white", strokeWidth: 2 }),
      Plot.text([{ a: assetsBn, p }], { x: "a", y: "p", text: d => `${d.p.toFixed(0)}%`, dy: -20, fontSize: 16, fontWeight: 700 })
    ]
  });
}

// ---------- company x question matrix ----------
export function firmQuestionHeatmap(Plot, answers, firms, questions, lang, sectors, width) {
  const keep = new Set(firms.filter(d => sectors.includes(d.sector)).map(d => d.firm));
  const order = firms.filter(d => keep.has(d.firm)).sort((a, b) => b.yes - a.yes).map(d => d.firm);
  const qmap = new Map(questions.map(q => [q.code, q]));
  const a = answers.filter(d => keep.has(d.firm)).map(d => ({ ...d, st: STATUS_LABEL[lang][d.status], q: qmap.get(d.code) }));
  return Plot.plot({
    width, height: Math.max(200, 17 * order.length + 90), marginLeft: 50, marginBottom: 46, marginTop: 10,
    x: { domain: questions.map(q => q.code), label: null, tickRotate: -90, tickSize: 0 },
    y: { domain: order, label: null, tickSize: 0 },
    color: { domain: Object.values(STATUS_LABEL[lang]), range: Object.values(PAL.status), legend: true },
    style: { fontSize: "9px" },
    marks: [
      Plot.cell(a, { x: "code", y: "firm", fill: "st", inset: 0.6, rx: 1.5 }),
      Plot.tip(a, Plot.pointer({ x: "code", y: "firm",
        title: d => `${d.firm} · ${d.code}\n${lang === "mn" ? wrap(d.q.question) : (d.q.group_en || "")}\n→ ${d.st}` }))
    ]
  });
}

// ---------- cluster profiles ----------
export function clusterBars(Plot, firms, lang, width) {
  const rows = [];
  for (const c of ["Leaders", "Middle", "Weak"]) {
    const f = firms.filter(d => d.cluster === c);
    for (const p of ["MS", "E", "S", "G"]) {
      rows.push({ c: CLUSTER_LABEL[lang][c], p: PILLAR_LABEL[lang][p], v: f.reduce((s, d) => s + d[`yes_${p}`], 0) / f.length, n: f.length });
    }
  }
  return Plot.plot({
    width, height: 340,
    fx: { domain: Object.values(PILLAR_LABEL[lang]), label: null },
    x: { axis: null, domain: Object.values(CLUSTER_LABEL[lang]) },
    y: { domain: [0, 105], label: T(lang, "↑ «Тийм» харьцаа, %", "↑ Yes ratio, %"), grid: true },
    color: { domain: Object.values(CLUSTER_LABEL[lang]), range: Object.values(PAL.cluster), legend: true },
    marks: [
      Plot.barY(rows, { fx: "p", x: "c", y: "v", fill: "c", rx: 3 }),
      Plot.text(rows, { fx: "p", x: "c", y: "v", text: d => Math.round(d.v), dy: -8, fontSize: 11 }),
      Plot.tip(rows, Plot.pointerX({ fx: "p", x: "c", y: "v", title: d => `${d.c} (${d.n})\n${d.p}: ${Math.round(d.v)}%` })),
      Plot.ruleY([0])
    ]
  });
}

// ---------- explorer: radar of 8 scores, company vs average ----------
export function radar(d3, firm, avg, lang, size = 360, other = null) {
  const keys = ["yes_MS", "yes_E", "yes_S", "yes_G", "ans_G", "ans_S", "ans_E", "ans_MS"];
  const lab = (k) => `${k.startsWith("yes") ? T(lang, "Тийм", "Yes") : T(lang, "Хариулсан", "Ans.")} ${k.split("_")[1]}`;
  const R = size / 2 - 60, cx = size / 2, cy = size / 2;
  const ang = (i) => (Math.PI * 2 * i) / keys.length - Math.PI / 2;
  const pt = (v, i) => [cx + (R * v / 100) * Math.cos(ang(i)), cy + (R * v / 100) * Math.sin(ang(i))];
  const svg = d3.create("svg").attr("viewBox", `0 0 ${size} ${size}`).attr("width", size).style("max-width", "100%").style("font", "11px sans-serif");
  for (const r of [25, 50, 75, 100]) {
    svg.append("polygon").attr("points", keys.map((_, i) => pt(r, i).join(",")).join(" "))
      .attr("fill", "none").attr("stroke", "currentColor").attr("stroke-opacity", 0.12);
  }
  keys.forEach((k, i) => {
    const [x, y] = pt(100, i), [lx, ly] = pt(122, i);
    svg.append("line").attr("x1", cx).attr("y1", cy).attr("x2", x).attr("y2", y).attr("stroke", "currentColor").attr("stroke-opacity", 0.12);
    svg.append("text").attr("x", lx).attr("y", ly).attr("text-anchor", "middle").attr("dominant-baseline", "middle")
      .attr("fill", "currentColor").text(lab(k));
  });
  const poly = (o, color, op, dash) => svg.append("polygon").attr("points", keys.map((k, i) => pt(o[k], i).join(",")).join(" "))
    .attr("fill", color).attr("fill-opacity", op).attr("stroke", color).attr("stroke-width", 2).attr("stroke-dasharray", dash);
  poly(avg, "#8a877e", 0.08, "5,4");
  if (other) poly(other, "#6250d6", 0.12, "2,3");
  poly(firm, PAL.sector[firm.sector], 0.25, null);
  keys.forEach((k, i) => { const [x, y] = pt(firm[k], i);
    svg.append("circle").attr("cx", x).attr("cy", y).attr("r", 3.5).attr("fill", PAL.sector[firm.sector])
      .append("title").text(`${lab(k)}: ${firm[k]}%`); });
  return svg.node();
}

// ---------- explorer: one company's answers, grouped by pillar ----------
export function firmGrid(Plot, answers, questions, firm, lang, width) {
  const qmap = new Map(questions.map(q => [q.code, q]));
  const a = answers.filter(d => d.firm === firm).map(d => {
    const q = qmap.get(d.code);
    const idx = questions.filter(x => x.pillar === q.pillar).findIndex(x => x.code === d.code);
    return { ...d, q, pil: PILLAR_LABEL[lang][q.pillar], idx, st: STATUS_LABEL[lang][d.status] };
  });
  return Plot.plot({
    width, height: 230, marginLeft: lang === "mn" ? 140 : 130,
    x: { axis: null }, y: { domain: Object.values(PILLAR_LABEL[lang]), label: null, tickSize: 0 },
    color: { domain: Object.values(STATUS_LABEL[lang]), range: Object.values(PAL.status), legend: true },
    marks: [
      Plot.cell(a, { x: "idx", y: "pil", fill: "st", inset: 2, rx: 4 }),
      Plot.text(a, { x: "idx", y: "pil", text: d => d.code.replace(/^[A-Z]+/, ""), fontSize: 8, fill: "white" }),
      Plot.tip(a, Plot.pointer({ x: "idx", y: "pil",
        title: d => `${d.code} · ${lang === "mn" ? d.q.group : d.q.group_en}\n${lang === "mn" ? wrap(d.q.question) : ""}\n→ ${d.st}` }))
    ]
  });
}
