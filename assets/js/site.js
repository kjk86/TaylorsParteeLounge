/* Taylor's Partee Lounge: page behaviour (lineup, packages, bay finder, quote). No dependencies. */
(() => {
"use strict";

/* ── Business details: replace with Taylor's real ones before launch ────── */
const BUSINESS = {
  phoneDisplay: "(555) 010-0199",
  phoneDigits: "5550100199",
  email: "bookings@example.com",
  area: "Serving events across the region"
};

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

/* ── Packages: four tiers, no à la carte extras (Taylor owns 6 highboys today) ─ */
const TIERS = {
  clubhouse:  { name:"Clubhouse", tag:"The bay, the clubs, the setup", icon:"flag", base:null, zone:null,
                adds:["Your choice of bay","TaylorMade clubs, right- and left-handed","Taylor's ParTee headcovers on every bag","Delivery, setup and takedown"] },
  lounge:     { name:"Lounge", tag:"A black-tie lounge beside the bay", icon:"sofa", base:"clubhouse", zone:[10,10],
                adds:["Loveseat and two lounge chairs in black covers","3 highboy tables in fitted black covers"] },
  fullParTee: { name:"Full ParTee", tag:"The whole experience, hosted", icon:"star", base:"lounge", zone:[10,12],
                adds:["6 highboy tables in place of 3","Par 6 golf pong","Closest-to-the-pin contest with a live leaderboard","An attendant to host the bay","Taylor's ParTee logo golf balls and tees for guests"] },
  exhibitor:  { name:"Exhibitor", tag:"Built for trade show booths", icon:"store", base:null, zone:null, bay:"sig12",
                adds:["SIG12 trade show bay","Booth Mode: branded leaderboard, iPad sign-up, lead export","TaylorMade clubs, right- and left-handed","2 highboy tables in fitted black covers","Logo golf balls and tees to give away","An attendant to run the contest"] }
};

const EVENTS = {
  party:     { label:"Party",      full:"Party",           tier:"lounge",     order:["one-piece","modular","sig12"] },
  corporate: { label:"Corporate",  full:"Corporate event", tier:"fullParTee", order:["modular","one-piece","sig12"] },
  tradeShow: { label:"Trade show", full:"Trade show",      tier:"exhibitor",  order:["sig12","one-piece","modular"] },
  other:     { label:"Other",      full:"Something else",  tier:"lounge",     order:["modular","one-piece","sig12"] }
};
const BOOTHS = [["10′ × 10′",10,10],["10′ × 20′",20,10],["20′ × 20′",20,20],["20′ × 30′",30,20]];

/* ── Helpers ────────────────────────────────────────────────────────────── */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon = (id, cls = "i") => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
const ft = x => Math.round(x) + "′";
const fp = b => `${ft(b.w)} × ${ft(b.d)}`;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Bay plus the lounge set beside it, in feet. */
function floorOf(b, tierId){
  const z = TIERS[tierId].zone;
  return z ? { w: b.w + z[0], d: Math.max(b.d, z[1]), lounge: true } : { w: b.w, d: b.d, lounge: false };
}
const fpT = (b, tierId) => { const f = floorOf(b, tierId); return `${ft(f.w)} × ${ft(f.d)}${f.lounge ? " with lounge" : ""}`; };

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
        <div class="price"><b>Priced on request</b><a class="btn btn-gold btn-sm" href="#quote" data-quote="${id}">Get a quote</a></div>
      </div></article>`;
  }).join("");
}

/* ── Packages ───────────────────────────────────────────────────────────── */
function renderTiers(){
  $("#tiers").innerHTML = Object.entries(TIERS).map(([id, t]) => {
    const ev = id === "exhibitor" ? "tradeShow" : id === "fullParTee" ? "corporate" : "party";
    return `<article class="card tier${id === "lounge" ? " featured" : ""}" data-reveal>
      <span class="ico">${icon(t.icon)}</span>
      <h3>${esc(t.name)}</h3>
      <div class="tl">${esc(t.tag)}</div>
      ${t.base ? `<div class="base">Everything in ${esc(TIERS[t.base].name)}, plus</div>` : ""}
      <ul>${t.adds.map(a => `<li>${esc(a)}</li>`).join("")}</ul>
      ${t.zone ? `<div class="zone">Lounge needs about ${t.zone[0]}′ × ${t.zone[1]}′ beside the bay</div>` : ""}
      <div class="price"><b>Priced on request</b><a class="btn btn-gold btn-sm" href="#quote" data-quote="${t.bay || "one-piece"}" data-ev="${ev}" data-tier="${id}">Get a quote</a></div>
    </article>`;
  }).join("");
}

/* ── Bay finder ─────────────────────────────────────────────────────────── */
const state = { event:"party", tier:"lounge", space:"room", booth:2, w:20, l:24, knowC:false, c:10 };

function evaluate(b){
  const [W, L] = state.space === "booth" ? BOOTHS[state.booth].slice(1) : [state.w, state.l];
  const f = floorOf(b, state.tier);
  const long = Math.max(W, L), short = Math.min(W, L), nL = Math.max(f.w, f.d), nS = Math.min(f.w, f.d);
  let v = 2; const reasons = [];
  if (long < nL || short < nS) { v = 0; reasons.push(`Needs ${fpT(b, state.tier)} of clear floor`); }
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
  pressed("#tierSeg button", "tierpick", state.tier);
  pressed("#boothSeg button", "booth", state.booth);
  pressed("#spaceSeg button", "space", state.space);
  $("#roomInputs").hidden = state.space !== "room";
  $("#boothInputs").hidden = state.space !== "booth";
  $("#ceilRow").hidden = !state.knowC;
  const tz = TIERS[state.tier];
  $("#tierNote").textContent = tz.zone ? `Leaves about ${tz.zone[0]}′ × ${tz.zone[1]}′ beside the bay for the lounge.`
    : tz.bay ? "Exhibitor comes with the SIG12. Highboys fit inside the booth." : "Bay and clubs only. No lounge space needed.";

  const matches = [];
  for (const id of tz.bay ? [tz.bay] : ["one-piece","modular","sig12"]) {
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
        <div class="need">Needs ${fpT(b, state.tier)} · ${b.ceilTxt} ceiling</div>
        <ul>${reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
        ${m.v > 0 ? `<a class="btn btn-gold" href="#quote" data-quote="${m.id}" data-ev="${state.event}" data-tier="${state.tier}">Get a quote</a>` : ""}
      </div></div>`;
  }).join("");
}

function buildFinderControls(){
  $("#eventSeg").innerHTML = Object.entries(EVENTS).map(([k, e]) => `<button type="button" data-ev="${k}">${e.label}</button>`).join("");
  $("#tierSeg").innerHTML = Object.entries(TIERS).map(([k, t]) => `<button type="button" data-tierpick="${k}">${t.name}</button>`).join("");
  $("#boothSeg").innerHTML = BOOTHS.map((b, i) => `<button type="button" data-booth="${i}">${b[0]}</button>`).join("");
  for (const [id, key] of [["w","w"],["l","l"],["c","c"]]) {
    $("#" + id).addEventListener("input", e => { state[key] = +e.target.value; $("#" + id + "o").textContent = e.target.value + "′"; renderFinder(); });
  }
  $("#knowC").addEventListener("change", e => { state.knowC = e.target.checked; renderFinder(); });
}

function setEvent(ev){
  state.event = ev;
  state.tier = EVENTS[ev].tier;
  state.space = ev === "tradeShow" ? "booth" : "room";
}

/* ── Quote ──────────────────────────────────────────────────────────────── */
const pad = n => String(n).padStart(2, "0");
const localISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseLocal = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const val = id => $("#" + id).value.trim();
const clampInt = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+$("#" + id).value || 0)));

function datesText(){
  const s = $("#qDate").value; if (!s) return "—";
  const days = Math.max(1, clampInt("qDays", 1, 14));
  const start = parseLocal(s), end = new Date(start); end.setDate(end.getDate() + days - 1);
  const f = d => d.toLocaleDateString(undefined, { month:"short", day:"numeric", year:"numeric" });
  return days === 1 ? f(start) : `${f(start)} – ${f(end)} (${days} days)`;
}

/** Exhibitor is the SIG12 package: keep bay and package in step. */
function syncTierBay(changed){
  const t = TIERS[$("#qTier").value];
  if (changed === "tier" && t.bay) $("#qBay").value = t.bay;
  if (changed === "bay" && t.bay && $("#qBay").value !== t.bay) $("#qTier").value = "fullParTee";
}

function updateSummary(){
  const b = BAYS[$("#qBay").value], tierId = $("#qTier").value, lefties = clampInt("qLefty", 0, 20);
  $("#sBay").textContent = b.name;
  $("#sTier").textContent = TIERS[tierId].name;
  $("#sEvent").textContent = EVENTS[$("#qEvent").value].full;
  $("#sDates").textContent = datesText();
  $("#sFloor").textContent = fpT(b, tierId);
  $("#sLeftRow").hidden = lefties === 0;
  $("#sLeft").textContent = `${lefties} players`;
}

function message(){
  const lefties = clampInt("qLefty", 0, 20);
  const lines = [
    "Quote request from the website", "",
    `Bay: ${BAYS[val("qBay")].name}`,
    `Package: ${TIERS[val("qTier")].name}`,
    `Event: ${EVENTS[val("qEvent")].full}`,
    `Date: ${datesText()}`,
    `Venue: ${[val("qVenue"), val("qCity")].filter(Boolean).join(", ")}`,
    ...(lefties ? [`Left-handed players: ${lefties}`] : []),
    `Payment: ${val("qPay")}`, "",
    `Contact: ${[val("qName"), val("qCompany")].filter(Boolean).join(", ")}`
  ];
  if (val("qEmail")) lines.push(`Email: ${val("qEmail")}`);
  if (val("qPhone")) lines.push(`Phone: ${val("qPhone")}`);
  if (val("qNotes")) lines.push("", `Notes: ${val("qNotes")}`);
  return lines.join("\n");
}

function prefillQuote(bay, ev, tier){
  $("#qBay").value = bay;
  if (ev) $("#qEvent").value = ev;
  $("#qTier").value = tier || EVENTS[$("#qEvent").value].tier;
  syncTierBay("tier");
  if ($("#qEvent").value === "tradeShow" && +$("#qDays").value < 3) $("#qDays").value = 3;
  updateSummary();
}

function initQuote(){
  $("#qDate").min = localISO(new Date());
  ["qBay","qEvent","qDate","qDays","qTier","qLefty"].forEach(id => $("#" + id).addEventListener("input", updateSummary));
  $("#qTier").addEventListener("change", () => { syncTierBay("tier"); updateSummary(); });
  $("#qBay").addEventListener("change", () => { syncTierBay("bay"); updateSummary(); });
  $("#qEvent").addEventListener("change", () => {
    if ($("#qEvent").value === "tradeShow" && +$("#qDays").value < 3) $("#qDays").value = 3;
    $("#qTier").value = EVENTS[$("#qEvent").value].tier;
    syncTierBay("tier"); updateSummary();
  });
  $("#quoteForm").addEventListener("submit", e => {
    e.preventDefault();
    const ok = val("qName") && (val("qEmail") || val("qPhone")) && val("qVenue") && $("#qDate").value;
    const hint = $("#formHint");
    hint.textContent = ok ? "" : "Add your name, an email or phone, the venue and a date.";
    hint.classList.toggle("warn", !ok);
    if (!ok) return;
    const subject = `Quote request: ${BAYS[val("qBay")].name}, ${datesText()}`;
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
  const tp = t.closest("[data-tierpick]");
  if (tp) { state.tier = tp.dataset.tierpick; renderFinder(); return; }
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
  const q = t.closest("[data-quote]");
  if (q) prefillQuote(q.dataset.quote, q.dataset.ev, q.dataset.tier);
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
  const GLOW = ".path, .bay, .tier, .step, .needs .card, .result";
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
renderTiers();
buildFinderControls();
renderFinder();
initQuote();
prefillQuote("one-piece", "party", "lounge");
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
