/* Taylor's Partee Lounge: page behaviour (lineup, rates, bay finder, quote). No dependencies. */
(() => {
"use strict";

/* ── Business details: replace with Taylor's real ones before launch ────── */
const BUSINESS = {
  phoneDisplay: "(555) 010-0199",
  phoneDigits: "5550100199",
  email: "bookings@example.com",
  area: "Serving events across the region"
};

/* ── Introductory offer ───────────────────────────────────────────────────
   10% off the rental rate for the first 5 half-day and first 5 full-day rentals
   of EACH simulator. When a discounted rental books, lower the matching number
   by one and push to GitHub. At 0 that line shows as claimed; when all four are
   0 the offer disappears from the site. */
const INTRO = {
  percent: 10,
  of: 5,
  remaining: {
    r50: { half: 5, full: 5 },   // Pro Level
    r10: { half: 5, full: 5 }    // Casual Play
  }
};

/* ── Simulators and rates (from Taylor's rate sheets) ───────────────────── */
const SIMS = {
  r50: { name:"Pro Level", model:"Garmin R50", units:1, hourly:300, half:1375, full:2000, extra:200,
         blurb:"Garmin's flagship launch monitor, with full ball and club data. For corporate events, competitions and golfers who want every number." },
  r10: { name:"Casual Play", model:"Garmin R10", units:2, hourly:150, half:675, full:1000, extra:100,
         blurb:"Easy to pick up and quick between shots. Made for parties where everyone wants a turn." }
};
const LENGTHS = {
  hourly: { name:"Hourly", detail:"2-hour minimum" },
  half:   { name:"Half day", detail:"5 hours", hours:5 },
  full:   { name:"Full day", detail:"8 hours", hours:8 }
};
const ADDONS = {
  lounge: { name:"Inflatable lounge set", detail:"Loveseat + chair", price:100, icon:"sofa" },
  table:  { name:"High-top cocktail table", detail:"Fitted black cover", price:35, icon:"glass" },
  pong:   { name:"Par 6 golf pong", detail:"Chip into the cups", price:65, icon:"flag" },
  bundle: { name:"All three bundle", detail:"Lounge set, high-top table and golf pong", price:175, icon:"star" }
};
const LOUNGE_ZONE = [10, 10];   // feet beside the bay for the lounge set and tables

/* ── Bays (true footprint incl. swing space and nets, in feet; matches the app) ─ */
const BAYS = {
  "one-piece":   { name:"12′ × 16′ One-Piece", img:"assets/bay-one-piece.webp", size:[1061,770], w:12.0, d:16.0, ceil:10.17, ceilTxt:"10′ 2″",
                   tag:"All-in-one inflatable", best:"Parties & venues",
                   blurb:"A single inflatable bay: 6′ screen section and 10′ hitting section in one piece, with the logo header over the entry." },
  "modular":     { name:"16′ Modular", img:"assets/bay-modular-6.webp", size:[1072,756], w:15.98, d:15.81, ceil:10.17, ceilTxt:"10′ 2″",
                   tag:"6′ deep, or 16′ × 16′", best:"Ballrooms & big rooms",
                   blurb:"A 16′-wide screen module that sets up just 6′ deep. Add the 10′ extension for a full 16′ × 16′ bay." },
  "modular-ext": { name:"16′ Modular + 10′ Extension", img:"assets/bay-modular-16.webp", size:[1129,708], w:15.98, d:15.98, ceil:10.17, ceilTxt:"10′ 2″",
                   tag:"16′ × 16′ all together", best:"Ballrooms & big rooms",
                   blurb:"The 16′ screen module plus the 10′ extension with the logo header: a full 16′ × 16′ bay." },
  "sig12":       { name:"SIG12 Trade Show Bay", img:"assets/bay-sig12.webp", size:[1087,741], w:12.17, d:15.0, ceil:10.0, ceilTxt:"10′ 0″",
                   tag:"Built for booths", best:"Trade show booths",
                   blurb:"A compact pipe-frame bay with side barrier nets that pulls a crowd to your booth." }
};

const EVENTS = {
  party:     { label:"Party",      full:"Party",           order:["one-piece","modular","sig12"] },
  corporate: { label:"Corporate",  full:"Corporate event", order:["modular","one-piece","sig12"] },
  tradeShow: { label:"Trade show", full:"Trade show",      order:["sig12","one-piece","modular"] },
  other:     { label:"Other",      full:"Something else",  order:["modular","one-piece","sig12"] }
};
const BOOTHS = [["10′ × 10′",10,10],["10′ × 20′",20,10],["20′ × 20′",20,20],["20′ × 30′",30,20]];

/* ── Helpers ────────────────────────────────────────────────────────────── */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon = (id, cls = "i") => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
const ft = x => Math.round(x) + "′";
const fp = b => `${ft(b.w)} × ${ft(b.d)}`;
const money = n => n.toLocaleString("en-US", { style:"currency", currency:"USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const introLeft = (sim, len) => (INTRO.remaining[sim] && INTRO.remaining[sim][len]) || 0;
const introLive = () => Object.values(INTRO.remaining).some(r => r.half > 0 || r.full > 0);
const introPrice = n => Math.round(n * (100 - INTRO.percent)) / 100;

/** Bay plus the lounge set beside it, in feet. */
function floorOf(b, lounge){
  return lounge ? { w: b.w + LOUNGE_ZONE[0], d: Math.max(b.d, LOUNGE_ZONE[1]), lounge: true } : { w: b.w, d: b.d, lounge: false };
}
const fpL = (b, lounge) => { const f = floorOf(b, lounge); return `${ft(f.w)} × ${ft(f.d)}${f.lounge ? " with lounge" : ""}`; };

/* ── Lineup ─────────────────────────────────────────────────────────────── */
let modularExt = false;
function renderLineup(){
  const ids = ["one-piece", modularExt ? "modular-ext" : "modular", "sig12"];
  $("#lineup").innerHTML = ids.map(id => {
    const b = BAYS[id], isMod = id.startsWith("modular");
    return `<article class="card bay">
      <div class="spot"><span class="pill">${esc(b.best)}</span><img src="${b.img}" alt="${esc(b.name)}" width="${b.size[0]}" height="${b.size[1]}" loading="lazy"></div>
      <div class="body">
        <div class="eyebrow">${esc(b.tag)}</div>
        <h3>${esc(b.name)}</h3>
        <p class="blurb">${esc(b.blurb)}</p>
        <div class="specs"><span>${icon("floor")} Needs ${fp(b)}</span><span>${icon("ceiling")} ${b.ceilTxt} ceiling</span></div>
        ${isMod ? `<button type="button" class="ext" aria-pressed="${modularExt}" data-ext>${modularExt ? "✓ 10′ extension added · 16′ × 16′" : "+ Add the 10′ extension · 16′ × 16′"}</button>` : ""}
        <div class="price"><b>From ${money(SIMS.r10.hourly)}/hr</b><a class="btn btn-gold btn-sm" href="#quote" data-quote="${id}">Get a quote</a></div>
      </div></article>`;
  }).join("");
}

/* ── Rates ──────────────────────────────────────────────────────────────── */
function meter(left){
  return `<span class="meter" aria-hidden="true">${Array.from({ length: INTRO.of }, (_, i) => `<i class="${i < left ? "on" : ""}"></i>`).join("")}</span>`;
}
function renderRates(){
  const live = introLive();
  $("#introBanner").hidden = !live;
  if (live) $("#introBanner").innerHTML = `${icon("gift")}<div><b>Introductory offer: ${INTRO.percent}% off</b>
    <span>the first ${INTRO.of} half-day and first ${INTRO.of} full-day rentals of each simulator. Counters show what's left.</span></div>`;

  $("#sims").innerHTML = Object.entries(SIMS).map(([id, s]) => {
    const rows = Object.entries(LENGTHS).map(([len, L]) => {
      const price = len === "hourly" ? s.hourly : s[len];
      const left = len === "hourly" ? 0 : introLeft(id, len);
      const offer = len !== "hourly" && live;
      return `<li class="${left ? "has-intro" : ""}">
        <div class="rl"><b>${L.name}</b><small>${L.detail}</small></div>
        <div class="rp">${left
          ? `<s>${money(price)}</s><b>${money(introPrice(price))}</b>`
          : `<b>${money(price)}</b>${len === "hourly" ? "<small>/hr</small>" : ""}`}</div>
        ${offer ? `<div class="ri">${left ? `${meter(left)}<span><b>${left} of ${INTRO.of}</b> left at ${INTRO.percent}% off</span>` : `<span class="gone">Introductory offer claimed</span>`}</div>` : ""}
      </li>`;
    }).join("");
    return `<article class="card sim${id === "r50" ? " pro" : ""}" data-reveal>
      <div class="sim-top">
        <div class="eyebrow">${esc(s.model)}</div>
        <span class="units">${s.units === 1 ? "1 simulator" : `${s.units} simulators`}</span>
      </div>
      <h3>${esc(s.name)} <em>Simulator</em></h3>
      <p class="blurb">${esc(s.blurb)}</p>
      <ul class="rate-list">${rows}</ul>
      <p class="extra">${icon("clock")} Extra hours <b>+${money(s.extra)}</b> each</p>
      <a class="btn btn-gold" href="#quote" data-sim="${id}">Quote ${esc(s.name)}</a>
    </article>`;
  }).join("");

  const full = ADDONS.lounge.price + ADDONS.table.price + ADDONS.pong.price;
  $("#addons").innerHTML = Object.entries(ADDONS).map(([id, a]) => `
    <div class="card addon${id === "bundle" ? " is-bundle" : ""}" data-reveal>
      <span class="ico">${icon(a.icon)}</span>
      <div><b>${esc(a.name)}</b><small>${esc(a.detail)}</small></div>
      <div class="ap">${id === "bundle" ? `<s>${money(full)}</s>` : ""}<b>${money(a.price)}</b>${id === "table" ? "<small>each</small>" : ""}</div>
      ${id === "bundle" ? `<span class="tag">Best value</span>` : ""}
    </div>`).join("");
}

/* ── Bay finder ─────────────────────────────────────────────────────────── */
const state = { event:"party", lounge:true, space:"room", booth:2, w:20, l:24, knowC:false, c:10 };

function evaluate(b){
  const [W, L] = state.space === "booth" ? BOOTHS[state.booth].slice(1) : [state.w, state.l];
  const f = floorOf(b, state.lounge);
  const long = Math.max(W, L), short = Math.min(W, L), nL = Math.max(f.w, f.d), nS = Math.min(f.w, f.d);
  let v = 2; const reasons = [];
  if (long < nL || short < nS) { v = 0; reasons.push(`Needs ${fpL(b, state.lounge)} of clear floor`); }
  else if (long - nL < 1 || short - nS < 1) { v = 1; reasons.push("Fits with under a foot to spare"); }
  if (state.knowC) {
    if (state.c < b.ceil - 0.5) { v = 0; reasons.push(`Needs a ${b.ceilTxt} ceiling`); }
    else if (state.c < b.ceil) { v = Math.min(v, 1); reasons.push(`Ceiling is just under ${b.ceilTxt}`); }
  }
  if (!reasons.length) reasons.push("Room to spare");
  return { v, reasons };
}

const VERDICT = ['<span class="verdict v-bad">✕ Too small</span>', '<span class="verdict v-tight">! Tight fit</span>', '<span class="verdict v-fits">✓ Fits</span>'];

function renderFinder(){
  const pressed = (sel, attr, value) => document.querySelectorAll(sel).forEach(b => b.setAttribute("aria-pressed", b.dataset[attr] === String(value)));
  pressed("#eventSeg button", "ev", state.event);
  pressed("#boothSeg button", "booth", state.booth);
  pressed("#spaceSeg button", "space", state.space);
  $("#roomInputs").hidden = state.space !== "room";
  $("#boothInputs").hidden = state.space !== "booth";
  $("#ceilRow").hidden = !state.knowC;
  $("#loungeC").checked = state.lounge;
  $("#loungeNote").textContent = state.lounge ? `Leaves about ${LOUNGE_ZONE[0]}′ × ${LOUNGE_ZONE[1]}′ beside the bay for the lounge set and tables.` : "Bay only.";

  const matches = [];
  for (const id of ["one-piece","modular","sig12"]) {
    if (id === "modular") {
      const big = evaluate(BAYS["modular-ext"]);
      if (big.v > 0) matches.push({ id:"modular-ext", ...big, note:"Also runs 6′ deep without the extension" });
      else { const s = evaluate(BAYS.modular); matches.push({ id:"modular", ...s, note: s.v > 0 ? "Too tight for the 10′ extension here" : null }); }
    } else matches.push({ id, ...evaluate(BAYS[id]), note:null });
  }
  const order = EVENTS[state.event].order;
  const rank = id => order.indexOf(id.startsWith("modular") ? "modular" : id);
  matches.sort((a, b) => b.v - a.v || rank(a.id) - rank(b.id));
  const any = matches.some(m => m.v > 0);
  $("#resultsLabel").textContent = any ? "Your matches" : "Nothing fits that space yet";
  $("#results").innerHTML = matches.map((m, i) => {
    const b = BAYS[m.id];
    const reasons = m.note ? [...m.reasons, m.note] : m.reasons;
    return `<div class="card result${m.v === 0 ? " out" : ""}">
      <div class="spot">${i === 0 && m.v > 0 ? `<span class="best">★ Best for ${EVENTS[state.event].label.toLowerCase()}</span>` : ""}<img src="${b.img}" alt="${esc(b.name)}" width="${b.size[0]}" height="${b.size[1]}" loading="lazy"></div>
      <div>
        <div class="row"><h3>${esc(b.name)}</h3>${VERDICT[m.v]}</div>
        <div class="need">Needs ${fpL(b, state.lounge)} · ${b.ceilTxt} ceiling</div>
        <ul>${reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
        ${m.v > 0 ? `<a class="btn btn-gold" href="#quote" data-quote="${m.id}" data-ev="${state.event}" data-lounge="${state.lounge}">Get a quote</a>` : ""}
      </div></div>`;
  }).join("");
}

function buildFinderControls(){
  $("#eventSeg").innerHTML = Object.entries(EVENTS).map(([k, e]) => `<button type="button" data-ev="${k}">${e.label}</button>`).join("");
  $("#boothSeg").innerHTML = BOOTHS.map((b, i) => `<button type="button" data-booth="${i}">${b[0]}</button>`).join("");
  for (const [id, key] of [["w","w"],["l","l"],["c","c"]]) {
    $("#" + id).addEventListener("input", e => { state[key] = +e.target.value; $("#" + id + "o").textContent = e.target.value + "′"; renderFinder(); });
  }
  $("#knowC").addEventListener("change", e => { state.knowC = e.target.checked; renderFinder(); });
  $("#loungeC").addEventListener("change", e => { state.lounge = e.target.checked; renderFinder(); });
}

function setEvent(ev){
  state.event = ev;
  state.lounge = ev !== "tradeShow";
  state.space = ev === "tradeShow" ? "booth" : "room";
}

/* ── Quote ──────────────────────────────────────────────────────────────── */
const pad = n => String(n).padStart(2, "0");
const localISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseLocal = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const val = id => $("#" + id).value.trim();
const clampInt = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+$("#" + id).value || 0)));
const simId = () => (document.querySelector('input[name="qSim"]:checked') || {}).value || "r10";

function datesText(){
  const s = $("#qDate").value; if (!s) return "—";
  const days = clampInt("qDays", 1, 14);
  const start = parseLocal(s), end = new Date(start); end.setDate(end.getDate() + days - 1);
  const f = d => d.toLocaleDateString(undefined, { month:"short", day:"numeric", year:"numeric" });
  return days === 1 ? f(start) : `${f(start)} – ${f(end)} (${days} days)`;
}

/** Itemised estimate from the published rates. The intro discount is on the rental rate only. */
function estimate(){
  const id = simId(), sim = SIMS[id], len = val("qLength"), days = clampInt("qDays", 1, 14);
  const lines = [];
  let total = 0;
  if (len === "hourly") {
    const hrs = clampInt("qHours", 2, 12), amt = sim.hourly * hrs * days;
    lines.push([`${sim.name}, ${hrs} hours${days > 1 ? ` × ${days} days` : ""}`, amt]); total += amt;
  } else {
    const base = sim[len] * days;
    lines.push([`${sim.name}, ${LENGTHS[len].name.toLowerCase()}${days > 1 ? ` × ${days} days` : ""}`, base]); total += base;
    const extra = clampInt("qExtra", 0, 8);
    if (extra) { const amt = sim.extra * extra * days; lines.push([`${extra} extra hour${extra > 1 ? "s" : ""}${days > 1 ? ` × ${days} days` : ""}`, amt]); total += amt; }
    if (introLeft(id, len) > 0) { const off = Math.round(base * INTRO.percent) / 100; lines.push([`Introductory ${INTRO.percent}% off`, -off]); total -= off; }
  }
  const lounge = $("#qLounge").checked, pong = $("#qPong").checked, tables = clampInt("qTables", 0, 6);
  if (lounge && pong && tables >= 1) {
    lines.push(["All three bundle", ADDONS.bundle.price]); total += ADDONS.bundle.price;
    if (tables > 1) { const amt = ADDONS.table.price * (tables - 1); lines.push([`${tables - 1} more high-top table${tables > 2 ? "s" : ""}`, amt]); total += amt; }
  } else {
    if (lounge) { lines.push(["Lounge set", ADDONS.lounge.price]); total += ADDONS.lounge.price; }
    if (tables) { const amt = ADDONS.table.price * tables; lines.push([`${tables} high-top table${tables > 1 ? "s" : ""}`, amt]); total += amt; }
    if (pong) { lines.push(["Par 6 golf pong", ADDONS.pong.price]); total += ADDONS.pong.price; }
  }
  return { lines, total, lounge, pong, tables, bundle: lounge && pong && tables >= 1 };
}

function updateSummary(){
  const b = BAYS[$("#qBay").value], id = simId(), lefties = clampInt("qLefty", 0, 20), len = val("qLength");
  $("#hoursField").hidden = len !== "hourly";
  $("#extraField").hidden = len === "hourly";
  const est = estimate();
  $("#sSim").textContent = `${SIMS[id].name} (${SIMS[id].model})`;
  $("#sBay").textContent = b.name;
  $("#sEvent").textContent = EVENTS[$("#qEvent").value].full;
  $("#sDates").textContent = datesText();
  $("#sFloor").textContent = fpL(b, est.lounge || est.tables > 0);
  $("#sLeftRow").hidden = lefties === 0;
  $("#sLeft").textContent = `${lefties} players`;
  $("#estLines").innerHTML = est.lines.map(([k, v]) => `<div${v < 0 ? ' class="save"' : ""}><dt>${esc(k)}</dt><dd>${v < 0 ? "−" + money(-v) : money(v)}</dd></div>`).join("");
  $("#estTotal").textContent = money(est.total);
  const missing = [est.lounge, est.tables > 0, est.pong].filter(x => !x).length;
  $("#bundleNote").textContent = est.bundle ? `Bundle applied: you save ${money(ADDONS.lounge.price + ADDONS.table.price + ADDONS.pong.price - ADDONS.bundle.price)}.`
    : missing === 1 ? "Add the last one to get the all three bundle price." : `All three together: ${money(ADDONS.bundle.price)}.`;
}

function message(){
  const lefties = clampInt("qLefty", 0, 20), id = simId(), len = val("qLength"), est = estimate();
  const rental = len === "hourly" ? `${clampInt("qHours", 2, 12)} hours` : `${LENGTHS[len].name}${clampInt("qExtra", 0, 8) ? ` + ${clampInt("qExtra", 0, 8)} extra hours` : ""}`;
  const lines = [
    "Quote request from the website", "",
    `Simulator: ${SIMS[id].name} (${SIMS[id].model})`,
    `Bay: ${BAYS[val("qBay")].name}`,
    `Rental: ${rental}`,
    `Event: ${EVENTS[val("qEvent")].full}`,
    `Date: ${datesText()}`,
    `Venue: ${[val("qVenue"), val("qCity")].filter(Boolean).join(", ")}`,
    ...(lefties ? [`Left-handed players: ${lefties}`] : []),
    `Payment: ${val("qPay")}`, "",
    "Estimate (from published rates):",
    ...est.lines.map(([k, v]) => `  ${k}: ${v < 0 ? "−" + money(-v) : money(v)}`),
    `  Total: ${money(est.total)}`, "",
    `Contact: ${[val("qName"), val("qCompany")].filter(Boolean).join(", ")}`
  ];
  if (val("qEmail")) lines.push(`Email: ${val("qEmail")}`);
  if (val("qPhone")) lines.push(`Phone: ${val("qPhone")}`);
  if (val("qNotes")) lines.push("", `Notes: ${val("qNotes")}`);
  return lines.join("\n");
}

function setSim(id){ const r = document.querySelector(`input[name="qSim"][value="${id}"]`); if (r) r.checked = true; }

function prefillQuote({ bay, ev, sim, lounge } = {}){
  if (bay) $("#qBay").value = bay;
  if (ev) $("#qEvent").value = ev;
  if (sim) setSim(sim);
  if (lounge !== undefined) { $("#qLounge").checked = lounge; if (lounge && +$("#qTables").value === 0) $("#qTables").value = 1; }
  if ($("#qEvent").value === "tradeShow" && +$("#qDays").value < 3) { $("#qDays").value = 3; $("#qLength").value = "full"; }
  updateSummary();
}

function initQuote(){
  $("#qDate").min = localISO(new Date());
  $("#quoteForm").addEventListener("input", updateSummary);
  $("#quoteForm").addEventListener("change", updateSummary);
  $("#qEvent").addEventListener("change", () => prefillQuote({}));
  $("#quoteForm").addEventListener("submit", e => {
    e.preventDefault();
    const ok = val("qName") && (val("qEmail") || val("qPhone")) && val("qVenue") && $("#qDate").value;
    const hint = $("#formHint");
    hint.textContent = ok ? "" : "Add your name, an email or phone, the venue and a date.";
    hint.classList.toggle("warn", !ok);
    if (!ok) return;
    const subject = `Quote request: ${SIMS[simId()].name}, ${BAYS[val("qBay")].name}, ${datesText()}`;
    location.href = `mailto:${BUSINESS.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message())}`;
    $("#sent").classList.add("show");
  });
}

/* ── Contact ────────────────────────────────────────────────────────────── */
function initContact(){
  const hello = "Hi Taylor, I have a question about booking the Partee Lounge.";
  $("#callBtn").href = `tel:${BUSINESS.phoneDigits}`;
  $("#textBtn").href = `sms:${BUSINESS.phoneDigits}?&body=${encodeURIComponent(hello)}`;
  $("#mailBtn").href = `mailto:${BUSINESS.email}?subject=${encodeURIComponent("Question for Taylor's Partee Lounge")}&body=${encodeURIComponent(hello)}`;
  $("#area").textContent = BUSINESS.area;
  $("#footContact").innerHTML = `<a href="tel:${BUSINESS.phoneDigits}">${esc(BUSINESS.phoneDisplay)}</a><a href="mailto:${BUSINESS.email}">${esc(BUSINESS.email)}</a>`;
  $("#year").textContent = new Date().getFullYear();
}

/* ── One click handler for the whole page ───────────────────────────────── */
function onClick(e){
  const t = e.target;
  if (t.closest("[data-ext]")) { modularExt = !modularExt; renderLineup(); return; }
  const ev = t.closest("#eventSeg [data-ev]");
  if (ev) { setEvent(ev.dataset.ev); renderFinder(); return; }
  const sp = t.closest("[data-space]");
  if (sp) { state.space = sp.dataset.space; renderFinder(); return; }
  const bo = t.closest("[data-booth]");
  if (bo) { state.booth = +bo.dataset.booth; renderFinder(); return; }
  const path = t.closest(".path[data-event]");
  if (path) {
    setEvent(path.dataset.event); renderFinder();
    $("#finder").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    return;
  }
  const s = t.closest("[data-sim]");
  if (s) { prefillQuote({ sim: s.dataset.sim }); return; }
  const q = t.closest("[data-quote]");
  if (q) prefillQuote({ bay: q.dataset.quote, ev: q.dataset.ev, lounge: q.dataset.lounge ? q.dataset.lounge === "true" : undefined });
}

/* ── Polish: solid nav after the hero, reveal sections as they arrive ───── */
function initNav(){
  const nav = $("#nav");
  const set = () => nav.classList.toggle("solid", scrollY > 40);
  set(); addEventListener("scroll", set, { passive: true });
}

function initReveal(){
  const els = [...document.querySelectorAll("[data-reveal]")];
  const done = el => { el.classList.add("in"); setTimeout(() => { el.removeAttribute("data-reveal"); el.style.transitionDelay = ""; }, 1300); };
  if (reduceMotion || !("IntersectionObserver" in window)) { els.forEach(el => el.removeAttribute("data-reveal")); return; }
  // Anything already on screen shows straight away (no flash), the rest fades up on arrival.
  els.forEach(el => { if (el.getBoundingClientRect().top < innerHeight) done(el); });
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    const sibs = [...en.target.parentElement.children].filter(c => c.hasAttribute("data-reveal"));
    en.target.style.transitionDelay = `${Math.max(0, sibs.indexOf(en.target)) * 70}ms`;
    done(en.target); io.unobserve(en.target);
  }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach(el => { if (!el.classList.contains("in")) io.observe(el); });
  document.documentElement.classList.add("js");
}

/* ── Premium details ───────────────────────────────────────────────────── */

/** Gold hairline under the nav that fills as you read down the page. */
function initProgress(){
  const bar = $("#progress");
  let queued = false;
  const set = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(set); } }, { passive: true });
  set();
}

/** Cards catch a gold edge light where the cursor is; bay renders tilt toward it. */
function initPointerLight(){
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const GLOW = ".path, .bay, .sim, .addon, .step, .needs .card, .result";
  document.addEventListener("pointermove", e => {
    const card = e.target.closest(GLOW);
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    }
    if (reduceMotion) return;
    const spot = e.target.closest(".bay .spot");
    if (spot) {
      const r = spot.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      spot.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
      spot.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
      spot.style.setProperty("--gx", `${(x + 0.5) * 100}%`);
      spot.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
    }
  }, { passive: true });
  document.addEventListener("pointerout", e => {
    const spot = e.target.closest(".bay .spot");
    if (spot && !spot.contains(e.relatedTarget)) { spot.style.setProperty("--rx", "0deg"); spot.style.setProperty("--ry", "0deg"); }
  });
}

/** Big numbers in the hero count up the first time they're seen. */
function initCounters(){
  const els = [...document.querySelectorAll("[data-count]")];
  if (reduceMotion || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    const el = en.target, to = +el.dataset.count, t0 = performance.now(), dur = 1400;
    (function tick(now){
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = Math.round(to * e);
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }), { threshold: 0.6 });
  els.forEach(el => { el.textContent = "0"; io.observe(el); });
}

/** The statement lights up word by word as it scrolls through the screen. */
function initManifesto(){
  const p = $("#manifesto");
  if (!p) return;
  const words = [];
  const wrap = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement("span"); w.className = "w"; w.textContent = part; words.push(w); frag.append(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) wrap(child);
    }
  };
  wrap(p);
  if (reduceMotion) { words.forEach(w => w.classList.add("lit")); return; }
  let queued = false;
  const update = () => {
    queued = false;
    const r = p.getBoundingClientRect();
    const k = Math.max(0, Math.min(1, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.4)));
    const n = Math.round(k * words.length);
    words.forEach((w, i) => w.classList.toggle("lit", i < n));
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

/** On phones, a "Get a quote" button rides along once you're past the hero (hidden at the form). */
function initDock(){
  const dock = $("#dock");
  if (!("IntersectionObserver" in window)) return;
  let pastHero = false, atQuote = false;
  const set = () => {
    dock.classList.toggle("show", pastHero && !atQuote);
    document.documentElement.classList.toggle("docked", pastHero && !atQuote);
  };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; set(); }).observe($(".hero"));
  new IntersectionObserver(([e]) => { atQuote = e.isIntersecting; set(); }, { rootMargin: "0px 0px -20% 0px" }).observe($("#quote"));
}

/* ── Boot ───────────────────────────────────────────────────────────────── */
renderLineup();
renderRates();
buildFinderControls();
renderFinder();
initQuote();
prefillQuote({ bay: "one-piece", ev: "party", sim: "r10" });
initContact();
document.addEventListener("click", onClick);
initNav();
initReveal();
initProgress();
initPointerLight();
initCounters();
initManifesto();
initDock();
})();
