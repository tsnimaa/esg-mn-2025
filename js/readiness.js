// Charts for the IFRS S1/S2 readiness page (English only).
export const LEVELS = ["Very weak", "Weak", "Developing", "Good"];
export const LEVEL_COL = { "Very weak": "#eb6834", "Weak": "#eda100", "Developing": "#8fb8ea", "Good": "#2a78d6" };
export const SECTOR_COL = { "Bank": "#2a78d6", "Other financial": "#1baf7a", "Non-financial": "#eb6834" };
export const AREAS = ["Governance", "Strategy", "Risk management", "Metrics and targets"];
export const AREA_SHORT = { "Governance": "Gov", "Strategy": "Strat", "Risk management": "Risk", "Metrics and targets": "M&T" };
export const COHORT = { A: "A · Banks (2028)", B: "B · Large non-banks (2028/29)", C: "C · Others (2029)" };
const MATCH = { D: "Direct", M: "Mixed", P: "Proxy", G: "Gap" };
const MATCH_COL = { Direct: "#2a78d6", Mixed: "#5d97e0", Proxy: "#a9c8ef", Gap: "#eb6834" };
const r0 = (x) => Math.round(x);
const bands = (Plot, horizontal = true) => [0, 25, 50, 75].map((a, i) =>
  horizontal
    ? Plot.rectX([0], { x1: a, x2: a + 25, fill: LEVEL_COL[LEVELS[i]], fillOpacity: 0.07 })
    : Plot.rectY([0], { y1: a, y2: a + 25, fill: LEVEL_COL[LEVELS[i]], fillOpacity: 0.07 }));
const bandLabels = (Plot, y) => Plot.text(LEVELS.map((l, i) => ({ l, x: 12.5 + 25 * i })),
  { x: "x", frameAnchor: "top", text: "l", dy: -2, fontSize: 10, fill: (d) => LEVEL_COL[d.l], fontWeight: 600 });
export const levelName = (n) => LEVELS[n - 1];

// template coverage: requirements by match type, per standard x area
export function coverageChart(Plot, coverage, width) {
  const rows = [];
  for (const c of coverage) {
    const y = `${c.std} · ${c.area}`;
    for (const k of ["D", "M", "P", "G"]) if (c[k] > 0) rows.push({ y, k: MATCH[k], n: c[k], cov: c.coverage, std: c.std });
  }
  const order = ["S1", "S2"].flatMap(s => AREAS.map(a => `${s} · ${a}`));
  return Plot.plot({
    width, height: 330, marginLeft: 190, marginRight: 95,
    x: { label: "Number of requirements →", grid: true },
    y: { domain: order, label: null },
    color: { domain: Object.keys(MATCH_COL), range: Object.values(MATCH_COL), legend: true },
    marks: [
      Plot.barX(rows, Plot.stackX({ x: "n", y: "y", fill: "k", z: "k", order: ["Direct", "Mixed", "Proxy", "Gap"], insetTop: 4, insetBottom: 4, rx: 2 })),
      Plot.text(coverage, { x: d => d.n, y: d => `${d.std} · ${d.area}`, text: d => `${r0(d.coverage)}% covered`, dx: 8, textAnchor: "start", fontSize: 11 }),
      Plot.tip(rows, Plot.pointer(Plot.stackX({ x: "n", y: "y", z: "k", order: ["Direct", "Mixed", "Proxy", "Gap"],
        title: d => `${d.y}\n${d.k}: ${d.n} requirement${d.n > 1 ? "s" : ""}\nTemplate coverage: ${r0(d.cov)}%` })))
    ]
  });
}

// company ranking: S1 and S2 per company, with level bands
export function rankingChart(Plot, ri, version, width) {
  const k = version === "full" ? { s1: "S1_full", s2: "S2_full", c: "C_full" } : { s1: "S1", s2: "S2", c: "C" };
  const order = ri.slice().sort((a, b) => b[k.c] - a[k.c]).map(d => d.firm);
  const tip = d => `${d.firm} · ${d.sector} · cohort ${d.cohort}\n` +
    `S1: ${r0(d[k.s1])} (${levelName(d.L_S1)})\nS2: ${r0(d[k.s2])} (${levelName(d.L_S2)})\n` +
    `Combined: ${r0(d[k.c])} (${levelName(d.L_C)})` +
    (version === "full" ? "" : `\n90% interval: ${r0(d.lo)}–${r0(d.hi)}`) +
    (d.cap_S2 ? "\nS2 capped at Weak: missing GHG figure or climate risk assessment" : "") +
    (d.cap_S1 ? "\nS1 capped at Weak: no board oversight or no report" : "");
  return Plot.plot({
    width, height: 24 * ri.length + 80, marginLeft: 56, marginTop: 30,
    x: { domain: [0, 100], label: "Score (0–100) →", grid: true },
    y: { domain: order, label: null },
    marks: [
      ...bands(Plot), bandLabels(Plot),
      version === "full" ? null : Plot.ruleY(ri, { y: "firm", x1: "lo", x2: "hi", stroke: "currentColor", strokeOpacity: 0.25, strokeWidth: 8, strokeLinecap: "round" }),
      Plot.link(ri, { y1: "firm", y2: "firm", x1: k.s1, x2: k.s2, stroke: "currentColor", strokeOpacity: 0.35, strokeWidth: 1.5 }),
      Plot.dot(ri, { y: "firm", x: k.s1, r: 6, fill: "var(--bs-body-bg, white)", stroke: "#6250d6", strokeWidth: 2 }),
      Plot.dot(ri, { y: "firm", x: k.s2, r: 6, fill: "#1baf7a" }),
      Plot.tickX(ri, { y: "firm", x: k.c, stroke: "currentColor", strokeWidth: 2.5, insetTop: 3, insetBottom: 3 }),
      Plot.text(ri.filter(d => d.cap_S2), { y: "firm", x: 100, text: () => "S2 cap", dx: 4, textAnchor: "start", fontSize: 9.5, fill: "#eb6834" }),
      Plot.tip(ri, Plot.pointerY({ y: "firm", x: k.c, title: tip }))
    ]
  });
}

// heatmap: companies x 8 areas
export function areaHeatmap(Plot, area, ri, version, width) {
  const key = version === "full" ? "vf" : "v";
  const ck = version === "full" ? "C_full" : "C";
  const order = ri.slice().sort((a, b) => b[ck] - a[ck]).map(d => d.firm);
  const cols = ["S1", "S2"].flatMap(s => AREAS.map(a => `${s} ${AREA_SHORT[a]}`));
  const a = area.map(d => ({ ...d, col: `${d.std} ${AREA_SHORT[d.area]}`, val: d[key] }));
  return Plot.plot({
    width, height: 20 * order.length + 70, marginLeft: 56, marginTop: 40,
    x: { domain: cols, axis: "top", label: null, tickSize: 0 },
    y: { domain: order, label: null, tickSize: 0 },
    color: { type: "linear", domain: [0, 100], range: ["#fbe3d6", "#f5d27a", "#a9c8ef", "#2a78d6"], legend: true, label: "Area score" },
    marks: [
      Plot.cell(a, { x: "col", y: "firm", fill: "val", inset: 1, rx: 3 }),
      Plot.text(a, { x: "col", y: "firm", text: d => r0(d.val), fontSize: 10, fill: d => d.val > 80 ? "white" : "black" }),
      Plot.tip(a, Plot.pointer({ x: "col", y: "firm", title: d => `${d.firm}\nIFRS ${d.std} · ${d.area}\nScore: ${r0(d.val)}` }))
    ]
  });
}

// mean score by area, S1 vs S2
export function areaMeans(Plot, area, version, width) {
  const key = version === "full" ? "vf" : "v";
  const rows = [];
  for (const s of ["S1", "S2"]) for (const a of AREAS) {
    const f = area.filter(d => d.std === s && d.area === a);
    rows.push({ std: `IFRS ${s}`, area: a, m: f.reduce((t, d) => t + d[key], 0) / f.length,
      below: f.filter(d => d[key] < 50).length });
  }
  return Plot.plot({
    width, height: 300, marginBottom: 40,
    fx: { domain: AREAS, label: null },
    x: { axis: null, domain: ["IFRS S1", "IFRS S2"] },
    y: { domain: [0, 100], label: "↑ Average area score", grid: true },
    color: { domain: ["IFRS S1", "IFRS S2"], range: ["#6250d6", "#1baf7a"], legend: true },
    marks: [
      ...bands(Plot, false),
      Plot.barY(rows, { fx: "area", x: "std", y: "m", fill: "std", rx: 3 }),
      Plot.text(rows, { fx: "area", x: "std", y: "m", text: d => r0(d.m), dy: -8, fontSize: 11, fontWeight: 600 }),
      Plot.tip(rows, Plot.pointerX({ fx: "area", x: "std", y: "m",
        title: d => `${d.std} · ${d.area}\nAverage: ${r0(d.m)}\nCompanies below 50: ${d.below} of 23` })),
      Plot.ruleY([0])
    ]
  });
}

// cohorts: one dot per company
export function cohortStrip(Plot, ri, metric, width) {
  const lab = { C: "Combined", S1: "IFRS S1", S2: "IFRS S2" }[metric];
  const means = ["A", "B", "C"].map(c => { const f = ri.filter(d => d.cohort === c);
    return { cohort: COHORT[c], m: f.reduce((t, d) => t + d[metric], 0) / f.length, n: f.length }; });
  return Plot.plot({
    width, height: 260, marginLeft: 200, marginTop: 30,
    x: { domain: [0, 100], label: `${lab} score →`, grid: true },
    y: { domain: Object.values(COHORT), label: null },
    color: { domain: Object.keys(SECTOR_COL), range: Object.values(SECTOR_COL), legend: true },
    marks: [
      ...bands(Plot), bandLabels(Plot),
      Plot.tickX(means, { x: "m", y: "cohort", stroke: "currentColor", strokeWidth: 3, insetTop: 6, insetBottom: 6 }),
      Plot.dot(ri, { x: metric, y: d => COHORT[d.cohort], r: 7, fill: "sector", stroke: "white", strokeWidth: 1.5 }),
      Plot.tip(ri, Plot.pointer({ x: metric, y: d => COHORT[d.cohort],
        title: d => `${d.firm} · ${d.sector}\n${lab}: ${r0(d[metric])}\nRevenue: MNT ${r0(d.revenue)} bn` })),
      Plot.text(means, { x: "m", y: "cohort", text: d => `avg ${r0(d.m)}`, dy: -20, fontSize: 10.5, fontWeight: 600 })
    ]
  });
}

// readiness vs size
export function sizeChart(Plot, ri, metric, width) {
  const lab = { C: "Combined", S1: "IFRS S1", S2: "IFRS S2" }[metric];
  const xs = ri.map(d => Math.log10(d.assets)), ys = ri.map(d => d[metric]);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const line = [Math.min(...xs) - 0.1, Math.max(...xs) + 0.1].map(x => ({ a: 10 ** x, v: my + b * (x - mx) }));
  const plot = Plot.plot({
    width, height: 420,
    x: { type: "log", label: "Total assets, MNT billion (log scale) →", grid: true },
    y: { domain: [0, 105], label: `↑ ${lab} score`, grid: true },
    color: { domain: Object.keys(SECTOR_COL), range: Object.values(SECTOR_COL), legend: true },
    marks: [
      ...bands(Plot, false),
      Plot.line(line, { x: "a", y: "v", stroke: "currentColor", strokeOpacity: 0.5, strokeDasharray: "6,4", strokeWidth: 2 }),
      Plot.dot(ri, { x: "assets", y: metric, r: 8, fill: "sector", stroke: "white", strokeWidth: 1.5 }),
      Plot.text(ri, { x: "assets", y: metric, text: "firm", dy: -14, fontSize: 10, fillOpacity: 0.7 }),
      Plot.dot(ri, Plot.pointer({ x: "assets", y: metric, r: 13, fill: "none", stroke: "sector", strokeWidth: 3 })),
      Plot.tip(ri, Plot.pointer({ x: "assets", y: metric,
        title: d => `${d.firm} · ${d.sector}\nTotal assets: MNT ${r0(d.assets).toLocaleString()} bn\n${lab}: ${r0(d[metric])}\nCohort ${d.cohort}` }))
    ]
  });
  return { plot, slope: b };
}

// one company: requirement scores
export function firmRequirements(Plot, reqs, firm, std, width) {
  const r = reqs.filter(d => d.firm === firm && d.std === std).map(d => ({ ...d, lab: d.name }));
  return Plot.plot({
    width, height: 22 * r.length + 60, marginLeft: Math.min(330, width * 0.5), marginRight: 40,
    x: { domain: [0, 100], label: "Requirement score →", grid: true },
    y: { domain: r.map(d => d.lab), label: null, tickSize: 0 },
    color: { domain: AREAS, range: ["#2a78d6", "#eda100", "#6250d6", "#1baf7a"], legend: true },
    marks: [
      Plot.barX(r, { x: 100, y: "lab", fill: "currentColor", fillOpacity: 0.06, rx: 3, insetTop: 3, insetBottom: 3 }),
      Plot.barX(r, { x: "v", y: "lab", fill: "area", rx: 3, insetTop: 3, insetBottom: 3 }),
      Plot.text(r, { x: "v", y: "lab", text: d => r0(d.v), dx: 12, fontSize: 10 }),
      Plot.tip(r, Plot.pointerY({ x: "v", y: "lab", title: d => `${d.area}\n${d.name}\nMatch: ${MATCH[d.match]}\nScore: ${r0(d.v)}` }))
    ]
  });
}

// ======================= readiness ladder =======================
export const STEP_NAMES = ["Not started", "Foundations", "Climate basics", "Climate risk", "S2-aligned"];
export const STEP_COL = ["#c9c6bd", "#eda100", "#8fb8ea", "#2a78d6", "#1a4f9c"];
export const STEP_DESC = [
  "Missing board oversight or a sustainability report",
  "Board oversight of sustainability + a sustainability report",
  "+ a climate policy and a GHG emissions figure",
  "+ climate risks assessed and the financial effect identified",
  "+ reports under an international climate standard and quantifies climate finance"];

// Ladder vs Yes ratio: where a simple % misleads
export function yesVsStage(Plot, lad, width) {
  const hi = lad.filter(d => d.yes >= 75 && d.stage <= 1), lo = lad.filter(d => d.yes < 75 && d.stage >= 3);
  const flag = new Set([...hi, ...lo].map(d => d.firm));
  const jit = d => d.stage + ((d.firm.charCodeAt(0) + d.firm.charCodeAt(1)) % 5 - 2) * 0.09;
  return Plot.plot({
    width, height: 400, marginLeft: 120, marginRight: 30,
    x: { domain: [38, 102], label: "Yes ratio, % of Yes/No questions →", grid: true },
    y: { domain: [-0.5, 4.5], ticks: [0, 1, 2, 3, 4], tickFormat: k => `${k} ${STEP_NAMES[k]}`, label: "↑ Ladder step", grid: true },
    color: { domain: Object.keys(SECTOR_COL), range: Object.values(SECTOR_COL), legend: true },
    marks: [
      Plot.rect([{ x1: 75, x2: 102, y1: -0.5, y2: 1.5 }], { x1: "x1", x2: "x2", y1: "y1", y2: "y2", fill: "#eb6834", fillOpacity: 0.08 }),
      Plot.rect([{ x1: 38, x2: 75, y1: 2.5, y2: 4.5 }], { x1: "x1", x2: "x2", y1: "y1", y2: "y2", fill: "#1baf7a", fillOpacity: 0.08 }),
      Plot.text([{ x: 101, y: -0.35 }], { x: "x", y: "y", text: () => "High Yes ratio, but stuck low", textAnchor: "end", fontSize: 11, fontWeight: 600, fill: "#c4501f" }),
      Plot.text([{ x: 39, y: 4.35 }], { x: "x", y: "y", text: () => "Fewer Yes answers, but further up", textAnchor: "start", fontSize: 11, fontWeight: 600, fill: "#138a5f" }),
      Plot.dot(lad.filter(d => !flag.has(d.firm)), { x: "yes", y: jit, r: 7, fill: "sector", stroke: "white", strokeWidth: 1.5 }),
      Plot.dot(lad.filter(d => flag.has(d.firm)), { x: "yes", y: jit, r: 9, fill: "sector", stroke: "currentColor", strokeWidth: 2.5 }),
      Plot.text(lad, { x: "yes", y: jit, text: "firm", dy: -15, fontSize: 10.5, fontWeight: d => flag.has(d.firm) ? 700 : 400, fillOpacity: d => flag.has(d.firm) ? 1 : 0.6 }),
      Plot.tip(lad, Plot.pointer({ x: "yes", y: jit, title: d => `${d.firm} · ${d.sector}\nYes ratio: ${r0(d.yes)}%\nLadder: step ${d.stage}, ${STEP_NAMES[d.stage]}\nS2 essentials missing: ${d.n_missing} of 8` }))
    ]
  });
}

// Funnel: companies reaching each step
export function ladderFunnel(Plot, funnel, blockers, width) {
  const f = funnel.filter(d => d.step > 0).map(d => ({ ...d, lab: `${d.step} · ${d.name}`, share: d.at_or_above / 23 }));
  const blk = (k) => blockers.filter(b => b.step === k && b.missing > 0).map(b => `${b.cond.toLowerCase()} (${b.missing})`).join(", ");
  return Plot.plot({
    width, height: 260, marginLeft: 140, marginRight: 20,
    x: { domain: [0, 23], label: "Companies at this step or higher →", grid: true },
    y: { domain: f.map(d => d.lab), label: null, tickSize: 0 },
    marks: [
      Plot.barX(f, { x: 23, y: "lab", fill: "currentColor", fillOpacity: 0.05, rx: 4, insetTop: 6, insetBottom: 6 }),
      Plot.barX(f, { x: "at_or_above", y: "lab", fill: d => STEP_COL[d.step], rx: 4, insetTop: 6, insetBottom: 6 }),
      Plot.text(f, { x: "at_or_above", y: "lab", text: d => `${d.at_or_above} (${r0(100 * d.share)}%)`, dx: 8, textAnchor: "start", fontSize: 12, fontWeight: 700 }),
      Plot.tip(f, Plot.pointerY({ x: "at_or_above", y: "lab", title: d => `Step ${d.step}: ${d.name}\n${d.at_or_above} of 23 companies reach it\nBlocks the companies one step below: ${blk(d.step) || "—"}` }))
    ]
  });
}

// To-do grid: companies x 8 essentials
export function todoGrid(Plot, lad, items, width) {
  const order = lad.slice().sort((a, b) => b.stage - a.stage || a.n_missing - b.n_missing || b.yes - a.yes).map(d => d.firm);
  const cells = lad.flatMap(d => items.map(it => ({ firm: d.firm, key: it.key, ok: d[it.key] === 1, it, stage: d.stage })));
  const xlab = Object.fromEntries(items.map(it => [it.key, it.key]));
  return Plot.plot({
    width, height: 22 * lad.length + 80, marginLeft: 100, marginTop: 36,
    x: { domain: items.map(it => it.key), axis: "top", label: null, tickSize: 0, tickFormat: k => `Step ${k}` },
    y: { domain: order, label: null, tickSize: 0, tickFormat: f => { const d = lad.find(x => x.firm === f); return `${f}  ${d.stage}`; } },
    marks: [
      Plot.cell(cells, { x: "key", y: "firm", fill: d => d.ok ? "#1baf7a" : "#eb6834", fillOpacity: d => d.ok ? 0.85 : 0.18, inset: 1.5, rx: 4 }),
      Plot.text(cells, { x: "key", y: "firm", text: d => d.ok ? "✓" : "✗", fill: d => d.ok ? "white" : "#c4501f", fontSize: 12, fontWeight: 700 }),
      Plot.tip(cells, Plot.pointer({ x: "key", y: "firm", title: d => `${d.firm} · now at step ${d.stage}\n${d.it.key} ${d.it.name}\nQuestions: ${d.it.codes} · ${d.it.para}\n${d.ok ? "✓ In place" : "✗ Missing"}` }))
    ]
  });
}

// Ladder step by cohort
export function cohortSteps(Plot, lad, width) {
  const rows = [];
  for (const c of ["A", "B", "C"]) for (let k = 0; k <= 4; k++) {
    const f = lad.filter(d => d.cohort === c && d.stage === k);
    if (f.length) rows.push({ cohort: COHORT[c], step: `${k} ${STEP_NAMES[k]}`, k, n: f.length, firms: f.map(d => d.firm).join(", "), tot: lad.filter(d => d.cohort === c).length });
  }
  return Plot.plot({
    width, height: 220, marginLeft: 200,
    x: { label: "Companies →", grid: true },
    y: { domain: Object.values(COHORT), label: null },
    color: { domain: STEP_NAMES.map((s, k) => `${k} ${s}`), range: STEP_COL, legend: true },
    marks: [
      Plot.barX(rows, Plot.stackX({ x: "n", y: "cohort", fill: "step", z: "step", order: "k", insetTop: 8, insetBottom: 8, rx: 3 })),
      Plot.text(rows, Plot.stackX({ x: "n", y: "cohort", z: "step", order: "k", text: d => d.n, fill: d => d.k >= 3 ? "white" : "black", fontWeight: 700 })),
      Plot.tip(rows, Plot.pointer(Plot.stackX({ x: "n", y: "cohort", z: "step", order: "k", title: d => `${d.cohort}\nStep ${d.step}: ${d.n} of ${d.tot}\n${d.firms}` })))
    ]
  });
}
