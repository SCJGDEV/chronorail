/* ChronoRail client app. Vanilla JS, hash routing, data from JSON.
   Routes: #  #categories  #c-<slug>  #l-<id>  #s-<stack>  #search  #about  #submit  #discover */
(() => {
"use strict";
const SITE = window.SITE || {};
const BRAND = SITE.name || "ChronoRail";
const main = document.getElementById("main");

/* ---------- helpers ---------- */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false || k === "raw") continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  // Keys get the title rule unless marked raw (filter chips show data values: tags, platforms, prices).
  const isKey = attrs && !attrs.raw && typeof attrs.class === "string" && /(^|\s)key(\s|$)/.test(attrs.class);
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    e.append(k.nodeType ? k : document.createTextNode(isKey ? titleCase(String(k)) : String(k)));
  }
  return e;
}
/* brand marks: Ink on light skins, Metal on dark (CSS swaps them) */
function cwLogo(hgt) { const st = "height:" + (hgt || 13) + "px;width:auto"; return h("span", { class: "cw-inline" }, h("span", { class: "vh" }, "ChronoWare"),
  h("img", { class: "logo-ink", src: "assets/brand/ChronoWare_Ink_NoTag.svg", alt: "", style: st }), h("img", { class: "logo-metal", src: "assets/brand/ChronoWare_Metal_NoTag.svg", alt: "", style: st })); }
function glyphChip() { return h("span", { class: "mid glyph-chip", "aria-hidden": "true" }, h("img", { src: "assets/brand/ChronoRail_Metal_Glyph.svg", alt: "" })); }
const arr = v => Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean)
  : String(v || "").split(/[;|,]/).map(s => s.trim()).filter(Boolean);
const bool = v => v === true || /^(true|yes|y|1)$/i.test(String(v == null ? "" : v).trim());
const str = v => String(v == null ? "" : v).trim();
const humanize = s => /^[a-z0-9]+(-[a-z0-9]+)+$/.test(s) ? s.replace(/-/g, " ").replace(/^./, c => c.toUpperCase()) : s;
const isUV = s => /UNVERIFIED/i.test(s || "");
const PRICE = {
  free: { label: "Free", led: "good" }, freemium: { label: "Free tier", led: "good" },
  paid: { label: "Paid", led: "warn" }, "one-time": { label: "One-time", led: "warn" },
  subscription: { label: "Subscription", led: "warn" }, varies: { label: "Varies", led: "warn" }, unknown: { label: "Unknown", led: "off" }
};
const priceOf = l => PRICE[l.price_type] || PRICE.unknown;
function fmtDate(s) {
  if (!s) return "";
  const d = new Date(s + (s.length === 10 ? "T12:00:00" : ""));
  return isNaN(d) ? s : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
const checked = l => l.last_checked ? "Checked " + fmtDate(l.last_checked) : "Not yet checked";
const verLed = l => l.verification_status === "verified" ? "active" : (l.verification_status === "rejected" ? "err" : "off");

/* ---------- data ---------- */
let L = [], C = [], ST = [];
const byId = {}, bySlug = {}, byStack = {};
let SAMPLE = false, UNCHECKED = false;

function normListing(r) {
  return {
    id: str(r.id).toLowerCase(), name: str(r.name), maker: str(r.maker),
    category: str(r.category).toLowerCase(), subcategory: str(r.subcategory),
    tags: arr(r.tags).map(t => t.toLowerCase()), short_description: str(r.short_description),
    who_its_for: str(r.who_its_for), platforms: arr(r.platforms), formats: arr(r.formats),
    price_type: str(r.price_type).toLowerCase() || "unknown", price_note: str(r.price_note), license: str(r.license),
    official_url: str(r.official_url), affiliate_ok: bool(r.affiliate_ok), affiliate_url: str(r.affiliate_url),
    featured: bool(r.featured), paid_placement: bool(r.paid_placement), scjg_owned: bool(r.scjg_owned),
    verification_status: str(r.verification_status).toLowerCase() || "unverified",
    last_checked: str(r.last_checked || r.last_verified), confidence: str(r.confidence), sample: bool(r.sample)
  };
}
function valid(l) {
  const bad = [];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(l.id)) bad.push("id");
  if (!l.name) bad.push("name");
  if (!/^https:\/\//.test(l.official_url)) bad.push("official_url");
  if (!bySlug[l.category]) bad.push("category");
  if (byId[l.id]) bad.push("duplicate id");
  if (bad.length) console.warn("[ChronoRail] skipped listing", l.id || "(no id)", bad.join(", "));
  return !bad.length;
}
async function getJSON(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}
async function load() {
  const [cj, lj, sj] = await Promise.all([getJSON(SITE.categoriesUrl), getJSON(SITE.dataUrl), getJSON(SITE.stacksUrl).catch(() => ({ stacks: [] }))]);
  C = (cj.categories || cj).map(c => ({ slug: str(c.slug), name: str(c.name), code: str(c.code) || "··", kind: str(c.kind), status: str(c.status) }));
  C.forEach(c => bySlug[c.slug] = c);
  const raw = Array.isArray(lj) ? lj : (lj.listings || []);
  SAMPLE = bool(lj.sample);
  raw.map(normListing).forEach(l => { if (valid(l)) { byId[l.id] = l; L.push(l); } if (l.sample) SAMPLE = true; });
  ST = (sj.stacks || sj || []).map(s => ({ id: str(s.id), code: str(s.code), name: str(s.name), summary: str(s.summary), ids: arr(s.listing_ids), sample: bool(s.sample) || bool(s.draft) }));
  ST.forEach(s => byStack[s.id] = s);
  UNCHECKED = L.filter(l => l.verification_status !== "verified").length;
  // module ID per listing: category code + position (by name) within category
  C.forEach(c => sortBy(L.filter(l => l.category === c.slug), "name").forEach((l, i) => l.mid = c.code + "-" + String(i + 1).padStart(2, "0")));
}

/* ---------- sort (never uses featured / paid fields) ---------- */
function sortBy(list, mode) {
  const out = list.slice();
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  if (mode === "recent") out.sort((a, b) => (b.last_checked || "").localeCompare(a.last_checked || "") || byName(a, b));
  else out.sort(byName);
  return out;
}

/* ---------- components ---------- */
function tile(l, big, quiet) {
  const initials = l.name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
  // per-listing "data serial": 5 of 9 dots from a hash of the id, so every tile reads slightly different
  let hsh = 2166136261; for (const ch of String(l.id || l.name)) hsh = Math.imul(hsh ^ ch.charCodeAt(0), 16777619) >>> 0;
  const dots = []; for (let i = 0; i < 9; i++) dots.push(h("i", { class: (hsh >>> i) & 1 ? "on" : null }));
  const el = h("div", { class: "tile well tile-fx" + (big ? " big" : ""), "aria-hidden": "true", title: quiet || big ? null : "Drag to your rack", "data-i": initials, style: "--d:" + (hsh % 7) * 0.9 + "s" },
    h("span", { class: "tl" }, initials),
    h("span", { class: "tscan" }), h("span", { class: "tcorn" }), h("span", { class: "tdots" }, dots));
  if (!quiet) TILEFX.watch(el);
  return el;
}
// Tile boot animation: letters decode once when the tile scrolls into view; card hover replays it.
const TILEFX = (() => {
  const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const G = "0123456789ABCDEF#/<>=+";
  function decode(el) {
    const t = el.querySelector(".tl"), fin = el.dataset.i; if (!t || el._busy) return;
    el._busy = true; el.classList.remove("boot"); void el.offsetWidth; el.classList.add("boot");
    let n = 0; const steps = 9;
    const tick = () => {
      n++;
      t.textContent = n >= steps ? fin : [...fin].map((c, i) => n > steps - 3 + i ? c : G[(Math.random() * G.length) | 0]).join("");
      if (n < steps) setTimeout(tick, 45); else el._busy = false;
    };
    tick();
  }
  const io = !RM && "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); decode(e.target); }
  }), { rootMargin: "0px 0px -10% 0px" }) : null;
  if (!RM) document.addEventListener("pointerover", e => {
    const card = e.target.closest && e.target.closest(".plate");
    if (!card || card.contains(e.relatedTarget)) return;
    const t = card.querySelector(".tile-fx"); if (t) decode(t);
  });
  return { watch: el => { if (io) io.observe(el); } };
})();
function labels(l) {
  const t = [];
  if (l.scjg_owned) t.push(h("span", { class: "tag own" }, "SCJG-owned"));
  if (l.featured) t.push(h("span", { class: "tag feat" }, "Featured"));
  if (l.paid_placement) t.push(h("span", { class: "tag paid" }, "Paid placement"));
  if (l.affiliate_url) t.push(h("span", { class: "tag aff" }, "Affiliate"));
  if (l.sample) t.push(h("span", { class: "tag" }, "Sample"));
  return t;
}
const joinOr = (a, empty) => a.length ? a.join(" · ") : empty;
const isHW = l => (bySlug[l.category] || {}).kind === "hardware";
const platText = (l, sep) => l.platforms.length ? l.platforms.join(sep || " · ") : (isHW(l) ? "N/A (hardware)" : "UNVERIFIED");
function plate(l) {
  const p = priceOf(l), c = bySlug[l.category];
  const lab = labels(l);
  const el = h("article", { class: "plate", "data-id": l.id, style: "--tick:var(--led-" + ({ good: "good", warn: "warn" }[p.led] || "off") + ")" },
    h("div", { class: "plate-top" },
      tile(l),
      h("div", { class: "np" },
        h("a", { class: "nm", href: "#l-" + l.id }, l.name),
        h("div", { class: "mk" }, l.maker || "Maker UNVERIFIED"),
        h("div", { class: "meta" }, [l.mid, p.label, platText(l)].join(" · ") + (l.scjg_owned ? " · SCJG-owned" : ""))),
      h("span", { class: "mid", title: c ? c.name : "" }, l.mid || "··")),
    lab.length ? h("div", { class: "tags" }, lab) : null,
    h("dl", { class: "ticks well" },
      h("dt", null, "PLAT"), h("dd", null, platText(l)),
      h("dt", null, "FMT"), h("dd", null, joinOr(l.formats, "—")),
      h("dt", null, "PRICE"), h("dd", null, h("span", { class: "led " + p.led, "aria-hidden": "true" }), p.label)),
    h("p", { class: "legend" }, l.short_description || "No description yet."),
    l.who_its_for ? h("p", { class: "who" }, "For: " + l.who_its_for) : null,
    h("div", { class: "plate-foot" },
      h("span", null, h("span", { class: "led " + verLed(l), "aria-hidden": "true" }), l.verification_status.toUpperCase()),
      h("span", null, checked(l)), rackBtn(l, true)));
  return el;
}
function rack(list) {
  if (!list.length) return h("div", { class: "msg" }, "No listings match. Clear a filter or try another search.");
  return h("div", { class: "rackgrid" }, list.map(plate));
}
/* Title rule: module titles, menu items and keys (buttons) capitalize every major word. Small words (articles,
   short conjunctions and prepositions) stay lowercase unless first, last or after "·" / ":". A particle in a
   phrasal verb is capitalized (Sign In, Set Up). Words that already contain a capital or a digit (DAWs, MIDI,
   iOS, 404) are left as written. Keep in sync with titleCase() in scripts/build-data.mjs. */
function titleCase(s) {
  if (typeof s !== "string") return s;
  const SMALL = titleCase.small || (titleCase.small = new Set("a an the and but or nor for so yet as at by in of off on per to up via vs with from into onto".split(" ")));
  const VERBS = titleCase.verbs || (titleCase.verbs = new Set("sign log set check back opt drop".split(" ")));
  const parts = s.split(/(\s+)/);
  const words = parts.map((p, i) => i % 2 ? null : p).filter(p => p && /[A-Za-z]/.test(p));
  const last = words[words.length - 1];
  let first = true, prev = "";
  return parts.map((p, i) => {
    if (i % 2 || !p) return p;
    if (!/[A-Za-z]/.test(p)) { if (/[·:—]$/.test(p)) first = true; return p; }
    const out = p.split("-").map((w, j) => {
      if (/[A-Z0-9]/.test(w) || !/^[a-z]/.test(w)) return w;
      const small = SMALL.has(w) && !first && p !== last && j === 0 && !VERBS.has(prev);
      return small ? w : w[0].toUpperCase() + w.slice(1);
    }).join("-");
    first = /:$/.test(p); prev = p.toLowerCase();
    return out;
  }).join("");
}
function unit(title, opts, ...body) {
  opts = opts || {};
  title = titleCase(title);
  const Tag = opts.h1 ? "h1" : "h2";
  return h("section", { class: "unit", "aria-label": opts.label || title },
    h("div", { class: "rail" }, opts.code ? h("span", { class: "mid" }, opts.code) : null, h(Tag, null, title), opts.cnt != null ? h("span", { class: "cnt" }, opts.cnt) : null),
    body);
}


/* ---------- My Rack: saved in this browser (localStorage "cr.rack"); accounts will sync this same shape ---------- */
const RACK = (() => {
  const K = "cr.rack";
  let d = { v: 1, items: {} };
  try { const x = JSON.parse(localStorage.getItem(K) || "null"); if (x && x.items) d = x; } catch (_) {}
  const subs = [];
  const save = () => { d.updated = new Date().toISOString(); try { localStorage.setItem(K, JSON.stringify(d)); } catch (_) {} subs.forEach(f => f()); };
  return {
    ids: () => Object.keys(d.items).filter(id => byId[id]).sort((a, b) => (d.items[b].t || "").localeCompare(d.items[a].t || "")),
    has: id => !!d.items[id],
    get: id => d.items[id],
    add: id => { if (!d.items[id]) { d.items[id] = { s: "", n: "", t: new Date().toISOString() }; save(); } },
    remove: id => { delete d.items[id]; save(); },
    toggle: id => RACK.has(id) ? RACK.remove(id) : RACK.add(id),
    set: (id, patch) => { if (d.items[id]) { Object.assign(d.items[id], patch); save(); } },
    clear: () => { d.items = {}; save(); },
    replace: x => { d = { v: 1, items: (x && x.items) || {} }; save(); },
    dump: () => JSON.parse(JSON.stringify(d)),
    on: f => subs.push(f)
  };
})();
const RSTAT = { own: "Own", want: "Want", tried: "Tried" };
function rackBtn(l, small) {
  const b = h("button", { class: "key rack-btn" + (small ? " sm" : ""), type: "button", "data-rid": l.id, "aria-pressed": RACK.has(l.id) ? "true" : "false", "aria-label": (RACK.has(l.id) ? "Remove " : "Add ") + l.name + (RACK.has(l.id) ? " from" : " to") + " my rack" },
    RACK.has(l.id) ? "In Rack" : "+ Rack");
  b.addEventListener("click", () => {
    if (!RACK.has(l.id)) DOCK.mark(l.id);
    RACK.toggle(l.id); const on = RACK.has(l.id);
    if (on) DOCK.fly(b, l);
    b.setAttribute("aria-pressed", on ? "true" : "false"); b.textContent = on ? "In Rack" : "+ Rack";
    b.setAttribute("aria-label", (on ? "Remove " : "Add ") + l.name + (on ? " from" : " to") + " my rack");
  });
  return b;
}
function rackBtnSync() {
  document.querySelectorAll(".rack-btn[data-rid]").forEach(b => {
    const l = byId[b.dataset.rid]; if (!l) return; const on = RACK.has(l.id);
    if ((b.getAttribute("aria-pressed") === "true") === on) return;
    b.setAttribute("aria-pressed", on ? "true" : "false"); b.textContent = on ? "In Rack" : "+ Rack";
    b.setAttribute("aria-label", (on ? "Remove " : "Add ") + l.name + (on ? " from" : " to") + " my rack");
  });
}
function rackCount() { document.querySelectorAll("[data-rack-n]").forEach(e => { const n = RACK.ids().length; e.textContent = n ? String(n) : ""; e.hidden = !n; }); }
const b64u = { enc: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))) };
function symbolArt(size) { return h("span", { class: "sym-art", "aria-hidden": "true" },
  h("img", { class: "logo-ink", src: "assets/brand/ChronoRail_Ink_Symbol.svg", alt: "", style: "width:" + size + "px;height:auto" }),
  h("img", { class: "logo-metal", src: "assets/brand/ChronoRail_Metal_Symbol.svg", alt: "", style: "width:" + size + "px;height:auto" })); }
function myRack() {
  setTitle("My rack"); navCurrent("rack");
  const f = filters.rack || (filters.rack = { s: "" });
  const all = RACK.ids().map(id => byId[id]);
  const list = f.s ? all.filter(l => (RACK.get(l.id).s || "") === f.s) : all;
  const seg = h("div", { class: "chips", role: "group", "aria-label": "Filter by status" },
    [["", "All"], ["own", "Own"], ["want", "Want"], ["tried", "Tried"]].map(([k, t]) => {
      const n = k ? all.filter(l => RACK.get(l.id).s === k).length : all.length;
      return h("button", { class: "key sm", type: "button", "aria-pressed": f.s === k ? "true" : "false", onclick: () => { f.s = k; myRack(); } }, t + " " + n);
    }));
  const msg = h("span", { class: "wl-msg", "aria-live": "polite" });
  const share = () => {
    const url = location.origin + location.pathname + "#shared-" + b64u.enc(all.map(l => l.id).join(","));
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => msg.textContent = "Share link copied. It lists tool names only, no notes.",
      () => { msg.textContent = url; });
  };
  const exp = () => {
    const blob = new Blob([JSON.stringify(RACK.dump(), null, 2)], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: "chronorail-rack.json" }); document.body.append(a); a.click(); a.remove();
  };
  const card = l => {
    const it = RACK.get(l.id);
    const st = h("div", { class: "chips rack-stat", role: "group", "aria-label": "Status for " + l.name },
      Object.entries(RSTAT).map(([k, t]) => h("button", { class: "key sm", type: "button", "aria-pressed": it.s === k ? "true" : "false",
        onclick: () => { RACK.set(l.id, { s: it.s === k ? "" : k }); myRack(); } }, t)));
    const note = h("textarea", { class: "rack-note", rows: "2", maxlength: "500", placeholder: ACCT.user ? "Private note (only you can see it)" : "Private note (stays in this browser)", "aria-label": "Note for " + l.name });
    note.value = it.n || "";
    note.addEventListener("change", () => RACK.set(l.id, { n: note.value.slice(0, 500) }));
    const el = plate(l); el.append(h("div", { class: "rack-tools" }, st, note));
    return el;
  };
  render(
    h("section", { class: "unit", "aria-label": "My Rack" },
      h("div", { class: "rail" }, glyphChip(), h("h1", null, "My Rack"), h("span", { class: "cnt" }, all.length + " MODULES")),
      h("div", { class: "body rack-intro" },
        h("p", { style: "margin:0" }, ACCT.user ? "Tools you save sync to your account." : (ACCT.on ? ["Tools you save live in this browser. ", h("a", { href: "#account" }, "Sign in"), " to sync them across devices."] : "Tools you save live here, in this browser only. Sign-in to sync across devices is coming.")),
        all.length ? h("div", { class: "acts", style: "margin:10px 0 0" }, seg) : null,
        all.length ? h("div", { class: "acts", style: "margin:6px 0 0" },
          h("button", { class: "key sm", type: "button", onclick: share }, "Copy share link"),
          h("button", { class: "key sm", type: "button", onclick: exp }, "Export JSON"),
          h("button", { class: "key sm", type: "button", onclick: () => { if (msg.dataset.arm) { RACK.clear(); myRack(); } else { msg.dataset.arm = "1"; msg.textContent = "Press Clear rack again to remove everything."; } } }, "Clear rack"),
          msg) : null),
      all.length ? (list.length ? h("div", { class: "rackgrid" }, list.map(card)) : h("div", { class: "msg" }, "Nothing marked " + RSTAT[f.s] + " yet."))
        : h("div", { class: "empty-rack" }, symbolArt(84), h("p", null, "Your rack is empty."), h("p", { class: "who" }, "Press + Rack on any listing to save it here."),
            h("div", { class: "acts" }, h("button", { class: "key prim", type: "button", onclick: discover }, "Discover a tool"), h("a", { class: "key", href: "#categories" }, "Browse categories")))));
}
/* ---------- Rack dock: footer drawer. Drag cards in (or press + Rack); tools file into their categories. ---------- */
const DOCK = (() => {
  const K = "cr.dock", RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let st = { open: false, shut: [] };
  try { const x = JSON.parse(localStorage.getItem(K) || "null"); if (x) st = Object.assign(st, x); } catch (_) {}
  const keep = () => { try { localStorage.setItem(K, JSON.stringify(st)); } catch (_) {} };
  let root, tab, panel, body, live, lastAdded = null, dragging = false;
  const catName = l => (bySlug[l.category] || {}).name || "Other";
  function groups() {
    const g = {};
    RACK.ids().forEach(id => { const l = byId[id]; (g[l.category] = g[l.category] || []).push(l); });
    const order = Object.keys(bySlug);
    return Object.keys(g).sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)).map(k => [k, g[k].sort((x, y) => x.name.localeCompare(y.name))]);
  }
  function row(l) {
    const it = RACK.get(l.id) || {};
    const r = h("li", { class: "dk-row" + (lastAdded === l.id ? " landed" : ""), "data-id": l.id },
      tile(l, false, true),
      h("a", { class: "dk-nm", href: "#l-" + l.id }, l.name),
      h("div", { class: "dk-st", role: "group", "aria-label": "Status for " + l.name },
        Object.entries(RSTAT).map(([k, t]) => h("button", { class: "dk-s", type: "button", "aria-pressed": it.s === k ? "true" : "false",
          onclick: () => RACK.set(l.id, { s: it.s === k ? "" : k }) }, t))),
      h("button", { class: "dk-x", type: "button", "aria-label": "Remove " + l.name + " from my rack", onclick: () => { RACK.remove(l.id); say("Removed " + l.name + "."); } }, "×"));
    return r;
  }
  function draw() {
    if (!root) return;
    const ids = RACK.ids(), gs = groups();
    tab.querySelector(".dk-n").textContent = ids.length ? ids.length + (ids.length === 1 ? " tool" : " tools") : "empty";
    tab.setAttribute("aria-expanded", st.open ? "true" : "false");
    root.classList.toggle("open", !!st.open);
    body.replaceChildren(
      ids.length ? h("div", { class: "dk-groups" }, gs.map(([slug, ls]) => {
        const d = h("details", { class: "dk-g", open: !st.shut.includes(slug) },
          h("summary", null, h("span", { class: "dk-gn" }, (bySlug[slug] || {}).name || "Other"), h("span", { class: "dk-gc" }, String(ls.length))),
          h("ul", { class: "dk-list" }, ls.map(row)));
        d.addEventListener("toggle", () => { st.shut = st.shut.filter(x => x !== slug); if (!d.open) st.shut.push(slug); keep(); });
        return d;
      })) : h("div", { class: "dk-empty" }, h("p", null, "Drag any tool card here, or press + Rack."), h("p", { class: "who" }, "Tools file into their category automatically.")),
      h("div", { class: "dk-foot" },
        h("a", { class: "key sm", href: "#rack" }, "Open full rack"),
        ACCT.user ? h("span", { class: "dk-sync" }, "Synced to your account") : (ACCT.on ? h("a", { class: "dk-sync", href: "#account" }, "Sign in to sync across devices") : null)));
    lastAdded = null;
  }
  function say(t) { if (live) { live.textContent = ""; setTimeout(() => live.textContent = t, 30); } }
  function setOpen(v) { st.open = v; keep(); draw(); if (v) panel.focus({ preventScroll: true }); }
  function add(id) {
    const l = byId[id]; if (!l) return;
    const had = RACK.has(id);
    if (st.shut.includes(l.category)) { st.shut = st.shut.filter(x => x !== l.category); keep(); }
    lastAdded = id;
    if (!had) RACK.add(id); else draw();
    say(had ? l.name + " is already in your rack." : "Saved " + l.name + " to " + catName(l) + ".");
    root.classList.remove("pulse"); void root.offsetWidth; root.classList.add("pulse");
  }
  function mount() {
    live = h("span", { class: "sr-only", "aria-live": "polite" });
    tab = h("button", { class: "dk-tab", type: "button", "aria-controls": "rackDock", onclick: () => setOpen(!st.open) },
      glyphChip(), h("span", { class: "dk-t" }, "RACK"), h("span", { class: "dk-n" }), h("span", { class: "dk-car", "aria-hidden": "true" }, "▴"));
    body = h("div", { class: "dk-body" });
    panel = h("div", { class: "dk-panel", id: "rackDock", role: "region", "aria-label": "My rack drawer", tabindex: "-1" },
      h("div", { class: "dk-head" }, h("span", { class: "dk-h" }, "My rack"), h("span", { class: "dk-hint" }, "Drop tools here"),
        h("button", { class: "dk-close", type: "button", "aria-label": "Close rack drawer", onclick: () => { setOpen(false); tab.focus(); } }, "×")),
      body);
    root = h("aside", { class: "dock", "aria-label": "Rack drawer" }, panel, tab, live);
    document.body.append(root); document.body.classList.add("has-dock");
    document.addEventListener("keydown", e => { if (e.key === "Escape" && st.open && !e.defaultPrevented) { setOpen(false); if (root.contains(document.activeElement) || document.activeElement === document.body) tab.focus(); } });
    // drag from the tile (the gripper): pointer-based, so mouse, pen and touch all work
    let drag = null;
    const overDock = (x, y) => { const r1 = panel.getBoundingClientRect(), r2 = tab.getBoundingClientRect();
      const inR = r => r.width && x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12;
      return (st.open && inR(r1)) || inR(r2); };
    document.addEventListener("pointerdown", e => {
      const t = e.target.closest && e.target.closest(".plate[data-id] .tile-fx");
      if (!t || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag = { id: t.closest(".plate").dataset.id, t, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId, g: null };
      e.preventDefault();
    });
    document.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.on = true; root.classList.add("drag"); document.body.classList.add("dk-dragging");
        const r = drag.t.getBoundingClientRect();
        drag.g = h("div", { class: "dk-fly dk-ghost", "aria-hidden": "true" }, drag.t.dataset.i || "");
        drag.ox = e.clientX - r.left - r.width / 2; drag.oy = e.clientY - r.top - r.height / 2;
        document.body.append(drag.g);
      }
      drag.g.style.left = e.clientX - 18 + "px"; drag.g.style.top = e.clientY - 18 + "px";
      root.classList.toggle("over", overDock(e.clientX, e.clientY));
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.pid) return;
      const d = drag; drag = null;
      root.classList.remove("drag"); document.body.classList.remove("dk-dragging");
      if (!d.on) { if (e.type === "pointerup") location.hash = "l-" + d.id; return; }
      const hit = e.type === "pointerup" && overDock(e.clientX, e.clientY);
      root.classList.remove("over");
      if (hit) { d.g.remove(); if (!st.open) { st.open = true; keep(); } add(d.id); }
      else if (d.g.animate) { const r = d.t.getBoundingClientRect();
        d.g.animate([{ left: d.g.style.left, top: d.g.style.top, opacity: 1 }, { left: r.left + r.width / 2 - 18 + "px", top: r.top + r.height / 2 - 18 + "px", opacity: 0 }], { duration: 220 }).onfinish = () => d.g.remove(); }
      else d.g.remove();
    };
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
    RACK.on(draw); draw();
  }
  function fly(fromEl, l) {
    if (!root) return;
    if (st.shut.includes(l.category)) { st.shut = st.shut.filter(x => x !== l.category); keep(); draw(); }
    say("Saved " + l.name + " to " + catName(l) + ".");
    root.classList.remove("pulse"); void root.offsetWidth; root.classList.add("pulse");
    if (RM) return;
    const a = fromEl.getBoundingClientRect(), b = tab.getBoundingClientRect();
    const g = h("div", { class: "dk-fly", "aria-hidden": "true" }, l.name.slice(0, 2).toUpperCase());
    g.style.left = a.left + a.width / 2 - 18 + "px"; g.style.top = a.top + a.height / 2 - 18 + "px";
    document.body.append(g);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    g.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * .6}px,${dy * .6 - 40}px) scale(.8)`, opacity: 1, offset: .55 },
      { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: .2 }], { duration: 520, easing: "cubic-bezier(.4,0,.2,1)" }).onfinish = () => g.remove();
  }
  return { mount, fly, add, draw, mark: id => { lastAdded = id; } };
})();

function sharedRack(code) {
  let ids = [];
  try { ids = b64u.dec(code).split(",").filter(id => byId[id]); } catch (_) {}
  setTitle("Shared rack"); navCurrent("");
  if (!ids.length) return notFound();
  const items = ids.map(id => byId[id]);
  const msg = h("span", { class: "wl-msg", "aria-live": "polite" });
  render(h("section", { class: "unit", "aria-label": "Shared Rack" },
    h("div", { class: "rail" }, glyphChip(), h("h1", null, "Shared Rack"), h("span", { class: "cnt" }, items.length + " MODULES")),
    h("div", { class: "body" }, h("p", { style: "margin:0" }, "Someone shared these tools with you. Nothing about them is stored here."),
      h("div", { class: "acts", style: "margin:10px 0 0" }, h("button", { class: "key prim", type: "button", onclick: () => { ids.forEach(RACK.add); msg.textContent = "Added " + ids.length + " to your rack."; } }, "Save all to my rack"), msg)),
    rack(items)));
}


/* ---------- Accounts (ChronoWare ID): shown only when /api/status says accounts are live ---------- */
const ACCT = { on: false, google: false, email: false, user: null, syncing: false };
async function api(path, opts) {
  const r = await fetch(path, Object.assign({ credentials: "same-origin", headers: { "content-type": "application/json" } }, opts || {}));
  let body = null; try { body = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, body };
}
function mergeRacks(a, b) {   // per-tool newest wins; union of both
  const out = { v: 1, items: Object.assign({}, a.items || {}) };
  for (const [id, it] of Object.entries((b && b.items) || {})) if (!out.items[id] || (it.t || "") > (out.items[id].t || "")) out.items[id] = it;
  return out;
}
let pushT = 0;
function pushRack() { if (!ACCT.user || ACCT.syncing) return; clearTimeout(pushT);
  pushT = setTimeout(() => api("/api/rack", { method: "PUT", body: JSON.stringify(RACK.dump()) }), 800); }
async function syncRack() {
  ACCT.syncing = true;
  const r = await api("/api/rack");
  if (r.ok) { const m = mergeRacks(RACK.dump(), r.body); RACK.replace(m); await api("/api/rack", { method: "PUT", body: JSON.stringify(m) }); }
  ACCT.syncing = false;
}
function acctNav() {
  if (typeof DOCK !== "undefined") DOCK.draw();
  const nav = document.querySelector(".nav"); if (!nav || !ACCT.on) return;
  let a = nav.querySelector("[data-nav=account]");
  if (!a) { a = h("a", { href: "#account", "data-nav": "account" }); nav.insertBefore(a, nav.querySelector("[data-discover]")); }
  a.textContent = ACCT.user ? "Account" : "Sign In";
}
async function initAccounts() {
  const st = await api("/api/status").catch(() => null);
  if (!st || !st.ok || !st.body || !st.body.accounts) return;
  Object.assign(ACCT, { on: true, google: !!st.body.google, email: !!st.body.email });
  const s = await api("/api/auth/get-session");
  ACCT.user = s.ok && s.body && s.body.user ? s.body.user : null;
  acctNav();
  if (ACCT.user) { await syncRack(); RACK.on(pushRack); }
  if (/^#(account|rack)$/.test(location.hash)) route();
}
function account() {
  setTitle(ACCT.user ? "Account" : "Sign in"); navCurrent("account");
  if (!ACCT.on) return render(unit("Accounts", { h1: true, cnt: "SOON" }, h("div", { class: "body" }, h("p", { style: "margin:0" }, "Accounts aren't live yet. Your rack is saved in this browser."))));
  const msg = h("p", { class: "wl-msg", "aria-live": "polite", style: "margin:8px 0 0" });
  if (ACCT.user) {
    const del = h("button", { class: "key sm", type: "button" }, "Delete account");
    del.addEventListener("click", async () => {
      if (!del.dataset.arm) { del.dataset.arm = "1"; del.textContent = "Press Again to Delete"; msg.textContent = "This deletes your account and synced rack. The copy in this browser stays."; return; }
      const r = await api("/api/auth/delete-user", { method: "POST", body: "{}" });
      if (r.ok) { ACCT.user = null; acctNav(); msg.textContent = "Account deleted."; go("rack"); } else msg.textContent = "Couldn't delete the account. Try again.";
    });
    return render(unit("Account", { h1: true, cnt: "SIGNED IN" }, h("div", { class: "body" },
      h("p", { style: "margin:0" }, "Signed in as ", h("strong", null, ACCT.user.email), "."),
      h("p", { class: "who", style: "margin:6px 0 0" }, "Your rack syncs to this account. ", RACK.ids().length + (RACK.ids().length === 1 ? " tool" : " tools") + " saved."),
      h("div", { class: "acts" },
        h("a", { class: "key prim", href: "#rack" }, "Open my rack"),
        h("button", { class: "key sm", type: "button", onclick: async () => { await api("/api/auth/sign-out", { method: "POST", body: "{}" }); ACCT.user = null; acctNav(); go("rack"); } }, "Sign out"),
        del),
      msg, h("p", { class: "who", style: "margin:12px 0 0" }, h("a", { href: "#privacy" }, "Privacy"), " · ", h("a", { href: "#terms" }, "Terms")))));
  }
  const cb = location.origin + "/#rack";
  const google = ACCT.google ? h("button", { class: "key prim", type: "button", onclick: async () => {
    const r = await api("/api/auth/sign-in/social", { method: "POST", body: JSON.stringify({ provider: "google", callbackURL: cb }) });
    if (r.ok && r.body && r.body.url) location.href = r.body.url; else msg.textContent = "Google sign-in didn't start. Try again.";
  } }, "Continue with Google") : null;
  let email = null;
  if (ACCT.email) {
    const inp = h("input", { id: "siEmail", type: "email", autocomplete: "email", required: true, placeholder: "you@example.com" });
    email = h("form", { class: "frow signin-mail", novalidate: true },
      h("label", { class: "lab", for: "siEmail" }, "Email me a sign-in link"), inp, h("button", { class: "key", type: "submit" }, "Send link"));
    email.addEventListener("submit", async e => {
      e.preventDefault();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inp.value.trim())) { msg.textContent = "Enter a valid email address."; inp.focus(); return; }
      const r = await api("/api/auth/sign-in/magic-link", { method: "POST", body: JSON.stringify({ email: inp.value.trim(), callbackURL: cb }) });
      msg.textContent = r.ok ? "Check your inbox. The link works once and expires in 10 minutes." : (r.status === 429 ? "Too many requests. Wait a few minutes and try again." : "Couldn't send the link. Try again.");
    });
  }
  render(unit("Sign In", { h1: true, cnt: "CHRONOWARE ID" }, h("div", { class: "body signin" },
    h("p", { style: "margin:0" }, "Sign in to sync your rack across devices. One ChronoWare account, no password."),
    h("div", { class: "acts" }, google), email, msg,
    h("p", { class: "who", style: "margin:12px 0 0" }, "By signing in you agree to the ", h("a", { href: "#terms" }, "Terms"), " and ", h("a", { href: "#privacy" }, "Privacy notice"), "."))));
}



/* ---------- Feedback: bug / idea / suggestion, stored privately for the team and its agents ---------- */
let fbFrom = "";
function feedbackPage() {
  setTitle("Feedback"); navCurrent("feedback");
  const f = { kind: "bug" };
  const msg = h("p", { class: "wl-msg", "aria-live": "polite", style: "margin:8px 0 0" });
  const kinds = h("div", { class: "chips", role: "radiogroup", "aria-label": "Feedback type" },
    [["bug", "Bug"], ["idea", "Idea"], ["suggestion", "Suggestion"]].map(([k, t]) => {
      const b = h("button", { class: "key", type: "button", role: "radio", "aria-checked": k === f.kind ? "true" : "false", "aria-pressed": k === f.kind ? "true" : "false" }, t);
      b.addEventListener("click", () => { f.kind = k; kinds.querySelectorAll("button").forEach(x => { const on = x === b; x.setAttribute("aria-checked", on); x.setAttribute("aria-pressed", on); }); });
      return b;
    }));
  const ta = h("textarea", { id: "fbMsg", class: "rack-note fb-msg", rows: "6", maxlength: "2000", required: true,
    placeholder: "What happened, or what would make ChronoRail better? For bugs: what you pressed, what you expected, what you saw." });
  const hp = h("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", class: "hp" });
  const send = h("button", { class: "key prim", type: "submit" }, "Send feedback");
  const form = h("form", { class: "fb-form", novalidate: true },
    h("p", { class: "lab-line" }, "Type"), kinds,
    h("label", { class: "lab-line", for: "fbMsg" }, "Message"), ta, hp,
    h("p", { class: "who", style: "margin:6px 0 0" }, "Please don't include personal information. We save your message, the page you came from (",
      h("code", null, fbFrom || "#"), ") and your display skin. Nothing else. See ", h("a", { href: "#privacy" }, "Privacy"), "."),
    h("div", { class: "acts" }, send, fbFrom ? h("a", { class: "key", href: fbFrom }, "Back") : null), msg);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const text = ta.value.trim();
    if (text.length < 5) { msg.textContent = "Add a few words so we know what to look at."; ta.focus(); return; }
    send.disabled = true; msg.textContent = "Sending…";
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: f.kind, message: text, page: fbFrom || "#", skin: (document.documentElement.dataset.skin || "") + "|" + (document.documentElement.dataset.tone || document.documentElement.dataset.glass || ""), website: hp.value }) });
      if (r.ok) { ta.value = ""; msg.textContent = "Thanks. It's in the queue; the team reviews new feedback daily."; }
      else msg.textContent = r.status === 429 ? "That's a lot of feedback in an hour. Try again later." : "Couldn't send it. Try again, or email io@scjg.cc.";
    } catch (_) { msg.textContent = "Couldn't send it. Check your connection and try again."; }
    send.disabled = false;
  });
  render(unit("Feedback", { h1: true, cnt: "BUG · IDEA · SUGGESTION" }, h("div", { class: "body" },
    h("p", { style: "margin:0 0 12px" }, "Found a bug, or have an idea for ChronoRail? Tell us here. Every message is read and triaged."), form)));
}

/* ---------- Terms + Privacy (content in assets/legal.js) ---------- */
function legal(kind) {
  const L = window.LEGAL, doc = L && L[kind];
  if (!doc) return notFound();
  setTitle(doc.title); navCurrent("");
  render(unit(doc.title, { h1: true, cnt: doc.updated || L.meta.updated }, h("div", { class: "body legal" },
    h("p", { class: "lead" }, doc.intro),
    doc.sections.map(([hd, parts]) => h("section", null, h("h2", null, hd),
      parts.map(x => Array.isArray(x) ? h("ul", null, x.map(li => h("li", null, li))) : h("p", null, x)))),
    h("p", { class: "who" }, L.meta.owner + " · " + L.meta.place + " · ", h("a", { href: "mailto:" + L.meta.contact }, L.meta.contact)),
    h("p", { class: "who" }, h("a", { href: kind === "terms" ? "#privacy" : "#terms" }, kind === "terms" ? "Privacy notice" : "Terms of use")))));
}

/* ---------- filter panel ---------- */
function filterPanel(base, opts, onChange) {
  const f = opts.state;
  const facet = key => {
    const m = new Map();
    base.forEach(l => (key === "price_type" ? [l.price_type] : l[key]).forEach(v => m.set(v, (m.get(v) || 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, key === "tags" ? 18 : 12);
  };
  const row = (label, key) => {
    const vals = facet(key);
    if (!vals.length) return null;
    return h("div", { class: "frow", role: "group", "aria-label": label },
      h("span", { class: "lab" }, label),
      h("div", { class: "chips" }, vals.map(([v, n]) => {
        const on = f[key].has(v);
        const txt = key === "price_type" ? (PRICE[v] || PRICE.unknown).label : v;
        return h("button", { class: "key", type: "button", raw: true, "aria-pressed": on ? "true" : "false",
          onclick: () => { on ? f[key].delete(v) : f[key].add(v); onChange(); } }, txt + " " + n);
      })));
  };
  const active = (f.category ? 1 : 0) + f.platforms.size + f.formats.size + f.price_type.size + f.tags.size;
  const wide = !window.matchMedia || window.matchMedia("(min-width: 721px)").matches;
  if (f.open == null) f.open = wide;
  const panel = h("details", { class: "filters", open: f.open ? true : null, ontoggle: e => { f.open = e.currentTarget.open; } },
    h("summary", { class: "lab" }, "Filters & sort" + (active ? " · " + active + " active" : "") + (f.sort === "recent" ? " · recently checked" : "")),
    opts.category ? h("div", { class: "frow" }, h("label", { class: "lab", for: "fcat" }, "Category"),
      (() => { const s = h("select", { id: "fcat", class: "fsel" }, h("option", { value: "" }, "All categories"),
        C.filter(c => base.some(l => l.category === c.slug)).map(c => h("option", { value: c.slug }, c.code + " · " + c.name)));
        s.value = f.category; s.addEventListener("change", () => { f.category = s.value; onChange(); }); return s; })()) : null,
    row("Platform", "platforms"), row("Format", "formats"), row("Price", "price_type"), row("Tags", "tags"),
    h("div", { class: "frow", role: "group", "aria-label": "Sort" },
      h("span", { class: "lab" }, "Sort"),
      h("div", { class: "chips" },
        [["name", "Name A–Z"], ["recent", "Recently checked"]].map(([k, t]) =>
          h("button", { class: "key", type: "button", "aria-pressed": f.sort === k ? "true" : "false", onclick: () => { f.sort = k; onChange(); } }, t))),
      h("span", { class: "sortnote" }, "Featured or paid placement never changes order."),
      anyFilter(f) ? h("button", { class: "key sm", type: "button", onclick: () => { clearFilter(f); onChange(); } }, "Clear filters") : null));
  return panel;
}
function newFilter() { return { category: "", platforms: new Set(), formats: new Set(), price_type: new Set(), tags: new Set(), sort: "name" }; }
function anyFilter(f) { return !!(f.category || f.platforms.size || f.formats.size || f.price_type.size || f.tags.size); }
function clearFilter(f) { f.category = ""; ["platforms", "formats", "price_type", "tags"].forEach(k => f[k].clear()); }
function applyFilter(list, f) {
  const hasAll = (set, vals) => [...set].every(v => vals.includes(v));
  return sortBy(list.filter(l =>
    (!f.category || l.category === f.category) &&
    hasAll(f.platforms, l.platforms) && hasAll(f.formats, l.formats) &&
    (!f.price_type.size || f.price_type.has(l.price_type)) && hasAll(f.tags, l.tags)), f.sort);
}

/* ---------- views ---------- */
const filters = {};   // per-view filter state, kept while navigating
let query = "";

function setTitle(t) { document.title = t ? t + " · " + BRAND : BRAND + " · Music-production tool directory"; }
function navCurrent(key) {
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === key ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
function setLD(obj) {
  clearLD();
  if (!obj) return;
  const s = document.createElement("script"); s.type = "application/ld+json"; s.id = "ld"; s.textContent = JSON.stringify(obj, null, 2);
  document.head.append(s);
}
function clearLD() { const o = document.getElementById("ld"); if (o) o.remove(); }
function render(...nodes) { main.textContent = ""; main.append(...nodes.flat(Infinity).filter(n => n != null && n !== false)); }

function searchForm(id, value, onSubmit) {
  const inp = h("input", { id, type: "search", placeholder: "Search tools, makers, tags…", value: value || "", autocomplete: "off", "aria-label": "Search the directory" });
  const f = h("form", { class: "searchbox", role: "search", onsubmit: e => { e.preventDefault(); onSubmit(inp.value); } },
    inp, h("button", { class: "key prim", type: "submit" }, "Search"));
  return { form: f, input: inp };
}

function home() {
  setTitle(""); navCurrent("");
  const sf = searchForm("hq", query, v => { query = v; go("search"); });
  const owned = L.filter(l => l.scjg_owned).length;
  const counts = {}; L.forEach(l => counts[l.category] = (counts[l.category] || 0) + 1);
  render(
    h("section", { class: "unit", "aria-label": "Introduction" },
      h("div", { class: "rail" }, glyphChip(), h("h2", { class: "fam" }, "Directory · ", cwLogo()), h("span", { class: "cnt" }, SAMPLE ? "SAMPLE DATA" : (UNCHECKED ? "UNVERIFIED SEED" : "LIVE DATA"))),
      h("div", { class: "hero" },
        h("div", null,
          h("span", { class: "lab" }, "Free · curated · AI-readable"),
          h("h1", { class: "hero-logo" }, h("span", { class: "vh" }, BRAND + " · Temporal Tool Directory"),
            h("img", { class: "logo-ink", src: "assets/brand/ChronoRail_Ink_Full.svg", alt: "", width: "520", height: "95" }),
            h("img", { class: "logo-metal", src: "assets/brand/ChronoRail_Metal_Full.svg", alt: "", width: "520", height: "96" })),
          h("p", null, SITE.tagline + " Listings are structured data, checked by people, and sorted by name or check date only."),
          sf.form,
          h("div", { class: "hero-acts" },
            h("button", { class: "key", type: "button", onclick: discover }, "Discover a tool"),
            h("a", { class: "key", href: "#categories" }, "Browse categories"))),
        h("div", { class: "readout well", "aria-label": "Directory counts" },
          h("div", null, h("div", { class: "n" }, L.length), h("div", { class: "k" }, "Listings")),
          h("div", null, h("div", { class: "n" }, Object.keys(counts).length), h("div", { class: "k" }, "Active categories")),
          h("div", null, h("div", { class: "n" }, L.filter(l => l.verification_status === "verified").length), h("div", { class: "k" }, "Verified")),
          h("div", { class: "full" }, h("span", { class: "led " + (SAMPLE || UNCHECKED ? "warn" : "active"), "aria-hidden": "true" }),
            SAMPLE ? "Prototype seed. Not human-verified." : (UNCHECKED ? "AI-assisted seed. Human check pending." : "Human-curated data."), owned ? " " + owned + " SCJG-owned, labeled." : "")))),
    unit("Category Bay", { cnt: C.length + " MODULES" }, bay(counts)),
    unit("Stacks", { cnt: ST.length + " STACKS" }, stacksGrid()));
}
function bay(counts) {
  return h("div", { class: "bay" }, C.map(c => {
    const n = counts[c.slug] || 0;
    return h("a", { href: "#c-" + c.slug, class: n ? "" : "empty", "aria-label": c.name + ", " + n + " listings" },
      h("div", { class: "top" }, h("span", { class: "mid" }, c.code), h("span", { class: "led " + (n ? "active" : "off"), "aria-hidden": "true" })),
      h("span", { class: "cn" }, c.name),
      h("span", { class: "ct" }, n + (n === 1 ? " listing" : " listings")));
  }));
}
function stacksGrid() {
  if (!ST.length) return h("div", { class: "msg" }, "No stacks yet.");
  return h("div", { class: "stacks" }, ST.map(s => h("a", { class: "plate stack", href: "#s-" + s.id },
    h("div", { class: "top", style: "display:flex;gap:8px;align-items:center" }, h("span", { class: "mid" }, s.code || "ST"), s.sample ? h("span", { class: "tag" }, "Draft") : null),
    h("h3", null, titleCase(s.name)), h("p", null, s.summary),
    h("span", { class: "lab" }, s.ids.filter(i => byId[i]).length + " modules"))));
}

function categories() {
  setTitle("Categories"); navCurrent("categories");
  const counts = {}; L.forEach(l => counts[l.category] = (counts[l.category] || 0) + 1);
  render(unit("All Categories", { h1: true, cnt: C.length + " MODULES" }, bay(counts)));
}

function category(slug) {
  const c = bySlug[slug];
  setTitle(c.name); navCurrent("categories");
  const base = L.filter(l => l.category === slug);
  const f = filters["c-" + slug] || (filters["c-" + slug] = newFilter());
  const draw = () => {
    const res = applyFilter(base, f);
    render(
      h("div", { class: "crumbs" }, h("a", { href: "#categories" }, "Categories"), " / ", c.name),
      h("section", { class: "unit", "aria-label": c.name },
        h("div", { class: "rail" }, h("span", { class: "mid" }, c.code), h("h1", null, titleCase(c.name)), h("span", { class: "cnt" }, res.length + " / " + base.length)),
        base.length ? filterPanel(base, { state: f }, draw) : null,
        base.length ? rack(res) : h("div", { class: "msg" }, "No listings in this category yet. Know a tool that belongs here? ", h("a", { href: "#submit" }, "Submit it."))));
  };
  draw();
}

function listing(id) {
  const l = byId[id], c = bySlug[l.category], p = priceOf(l);
  setTitle(l.name); navCurrent("");
  const uv = s => s ? (isUV(s) ? h("span", { class: "uv" }, s) : s) : h("span", { class: "uv" }, "UNVERIFIED");
  const row = (k, v) => h("tr", null, h("th", { scope: "row" }, k), h("td", null, v));
  const related = sortBy(L.filter(x => x.category === l.category && x.id !== l.id), "name").slice(0, 6);
  const inStacks = ST.filter(s => s.ids.includes(l.id));
  render(
    h("div", { class: "crumbs" }, h("a", { href: "#categories" }, "Categories"), " / ", h("a", { href: "#c-" + l.category }, c.name), " / ", l.name),
    h("section", { class: "unit", "aria-label": l.name },
      h("div", { class: "rail" }, h("span", { class: "mid" }, l.mid), h("h2", null, "Module Faceplate"), h("span", { class: "cnt" }, l.verification_status.toUpperCase())),
      h("div", { class: "detail" },
        h("div", null,
          h("div", { class: "plate-top" }, tile(l, true), h("div", { class: "np" }, h("h1", null, l.name), h("div", { class: "mk" }, l.maker || "Maker UNVERIFIED")), null),
          h("div", { class: "tags", style: "padding:0 0 10px" }, labels(l)),
          h("p", { class: "legend", style: "margin:0;font-size:15px" }, l.short_description || "No description yet."),
          h("p", { class: "who", style: "margin:8px 0 0;font-size:14px" }, h("strong", null, "Who it's for: "), l.who_its_for || "UNVERIFIED"),
          h("div", { class: "acts" },
            h("a", { class: "key prim", href: l.official_url, target: "_blank", rel: "noopener noreferrer" }, "Official site ↗"),
            l.affiliate_url ? h("a", { class: "key", href: l.affiliate_url, target: "_blank", rel: "noopener noreferrer sponsored" }, "Affiliate link ↗") : null,
            rackBtn(l),
            h("button", { class: "key", type: "button", onclick: discover }, "Discover another")),
          h("p", { class: "who", style: "margin:10px 0 0;font-size:12px" }, "Official site opens in a new tab: " + l.official_url.replace(/^https:\/\//, "")),
          l.affiliate_url ? h("p", { class: "who", style: "margin:4px 0 0;font-size:12px" }, "Affiliate disclosure: SCJG may earn a commission from the affiliate link. It does not affect order or placement.") : null),
        h("div", { class: "spec well" },
          h("table", null, h("tbody", null,
            row("Category", c.code + " · " + c.name + (l.subcategory ? " / " + humanize(l.subcategory) : "")),
            row("Platforms", l.platforms.length || isHW(l) ? platText(l, ", ") : uv("")),
            row("Formats", l.formats.length ? l.formats.join(", ") : "—"),
            row("Price", h("span", null, h("span", { class: "led " + p.led, "aria-hidden": "true", style: "margin-right:6px" }), p.label, l.price_note && l.price_note.toLowerCase() !== p.label.toLowerCase() ? h("span", null, " · ", uv(l.price_note)) : null)),
            row("License", uv(l.license)),
            row("Tags", l.tags.join(", ") || "—"),
            row("Verification", h("span", null, h("span", { class: "led " + verLed(l), "aria-hidden": "true", style: "margin-right:6px" }), l.verification_status)),
            row("Last checked", l.last_checked ? fmtDate(l.last_checked) : h("span", { class: "uv" }, "Not yet checked")),
            row("Confidence", l.confidence || "—"),
            row("Listing ID", l.id)))))),
    inStacks.length ? unit("In Stacks", {}, h("div", { class: "stacks" }, inStacks.map(s => h("a", { class: "plate stack", href: "#s-" + s.id }, h("span", { class: "mid", style: "align-self:flex-start" }, s.code), h("h3", null, titleCase(s.name)))))) : null,
    related.length ? unit("More in " + c.name, { code: c.code }, rack(related)) : null);
  setLD(jsonLD(l, c));
}
function jsonLD(l, c) {
  const hw = c.kind === "hardware", svc = c.kind === "service";
  const o = { "@context": "https://schema.org", "@type": hw ? "Product" : (svc ? "WebApplication" : "SoftwareApplication"),
    name: l.name, url: l.official_url, description: l.short_description, identifier: l.id };
  if (l.maker) o[hw ? "brand" : "publisher"] = { "@type": "Organization", name: l.maker };
  if (!hw) { o.applicationCategory = "MultimediaApplication"; if (l.platforms.length) o.operatingSystem = l.platforms.join(", "); }
  if (l.license && !isUV(l.license)) o.license = l.license;
  if (l.tags.length) o.keywords = l.tags.join(", ");
  if (l.last_checked) o.dateModified = l.last_checked;
  if (l.price_type === "free" && !hw) o.offers = { "@type": "Offer", price: "0", priceCurrency: "USD" };
  o.isAccessibleForFree = l.price_type === "free" || l.price_type === "freemium" ? true : undefined;
  return o;
}

function stack(id) {
  const s = byStack[id];
  setTitle(s.name); navCurrent("");
  const items = s.ids.map(i => byId[i]).filter(Boolean);
  const missing = s.ids.filter(i => !byId[i]);
  render(
    h("div", { class: "crumbs" }, h("a", { href: "#" }, "Home"), " / Stacks / ", s.name),
    h("section", { class: "unit", "aria-label": s.name },
      h("div", { class: "rail" }, h("span", { class: "mid" }, s.code || "ST"), h("h1", null, titleCase(s.name)), h("span", { class: "cnt" }, items.length + " MODULES")),
      h("div", { class: "body" }, h("p", { style: "margin:0" }, s.summary), s.sample ? h("p", { class: "who", style: "margin:6px 0 0" }, "Draft stack: a starting point, not a recommendation yet.") : null,
        missing.length ? h("p", { class: "who uv", style: "margin:6px 0 0" }, "Missing IDs: " + missing.join(", ")) : null),
      rack(items)));
}

function search() {
  setTitle("Search"); navCurrent("search");
  const f = filters.search || (filters.search = newFilter());
  let sf;
  const draw = (focus) => {
    const q = query.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const hits = !words.length ? L : L.filter(l => {
      const c = bySlug[l.category];
      const hay = [l.name, l.maker, l.short_description, l.who_its_for, l.subcategory, c.name, c.code, l.tags.join(" "), l.platforms.join(" "), l.formats.join(" ")].join(" ").toLowerCase();
      return words.every(w => hay.includes(w));
    });
    const res = applyFilter(hits, f);
    sf = searchForm("sq", query, v => { query = v; draw(true); });
    sf.input.addEventListener("input", () => { query = sf.input.value; clearTimeout(draw._t); draw._t = setTimeout(() => draw(true), 180); });
    render(h("section", { class: "unit", "aria-label": "Search" },
      h("div", { class: "rail" }, h("h1", null, "Search"), h("span", { class: "cnt" }, res.length + " RESULTS")),
      h("div", { class: "body" }, sf.form),
      hits.length ? filterPanel(hits, { state: f, category: true }, () => draw(false)) : null,
      h("div", { class: "resbar", "aria-live": "polite" }, h("span", null, res.length + " of " + L.length + " listings" + (q ? " for “" + query.trim() + "”" : "")), h("span", null, "Sort: " + (f.sort === "recent" ? "recently checked" : "name"))),
      rack(res)));
    if (focus) { sf.input.focus(); const n = sf.input.value.length; try { sf.input.setSelectionRange(n, n); } catch (_) {} }
  };
  draw(true);
}

function about() {
  setTitle("About"); navCurrent("about");
  const P = (...t) => h("p", null, ...t);
  render(unit("About · How Listings Are Verified", { h1: true, cnt: "DRAFT" },
    h("div", { class: "prose" },
      h("span", { class: "draft" }, h("span", { class: "led warn", "aria-hidden": "true" }), "DRAFT · pending SCJG review"),
      h("h2", null, "What This Is"),
      P(BRAND + " is a free directory of music-production tools: DAWs, plugins, sample packs, hardware, AI music tools, learning, distribution and related services. It is built and curated by " + (SITE.maker || "SCJG") + " as part of " + (SITE.family || "ChronoWare") + "."),
      h("h2", null, "How a Listing Gets In"),
      h("ul", null,
        h("li", null, "Anyone can suggest a tool through the submit form. Suggestions start as unverified."),
        h("li", null, "Each listing is checked against the maker's official site for platforms, formats, price type and license, and the check date is shown. Checks are AI-assisted and reviewed by SCJG."),
        h("li", null, "Descriptions are short, factual and written by us. We do not copy vendor marketing or scrape sites."),
        h("li", null, "Listings not yet checked are marked unverified and show no check date."),
        h("li", null, "Anything we could not confirm is marked UNVERIFIED instead of guessed.")),
      h("h2", null, "Status Lights"),
      h("ul", null,
        h("li", null, h("span", { class: "led active" }), " Cyan: checked against the official site."),
        h("li", null, h("span", { class: "led good" }), " Green: free or free tier."),
        h("li", null, h("span", { class: "led warn" }), " Amber: paid, one-time or subscription."),
        h("li", null, h("span", { class: "led off" }), " Grey: unverified or unknown.")),
      h("h2", null, "Ranking and Disclosure"),
      P("Lists sort by name or by most recent check. Featured, paid or affiliate status never changes order or default sort. When any of these apply, the listing is labeled Featured, Paid placement or Affiliate."),
      P("Products made by SCJG (for example ChronoStudio, ChronoRack and Lava Lava) are labeled SCJG-owned."),
      h("h2", null, "Images"),
      P("We do not show vendor logos or screenshots unless the maker gives permission. Listings use an initial tile instead."),
      h("h2", null, "For Machines"),
      P("The full dataset is published at ", h("a", { href: SITE.feedUrl }, "/feed/listings.json"), " and summarized in ", h("a", { href: "llms.txt" }, "/llms.txt"), ". Listing pages include schema.org JSON-LD."),
      h("h2", null, "Corrections"),
      P("Spot something wrong? Use the submit form with the listing ID. Planned contact: " + (SITE.contact || "") + " (not yet live)."))));

}

/* ---------- submit ---------- */
function submit() {
  setTitle("Submit a listing"); navCurrent("submit");
  const F = [
    ["name", "Tool name", "text", { req: true }],
    ["maker", "Maker", "text", { req: true }],
    ["official_url", "Official URL", "url", { req: true, hint: "https:// link to the maker's own page" }],
    ["category", "Category", "select", { req: true }],
    ["subcategory", "Subcategory", "text"],
    ["price_type", "Price type", "select", { opts: ["unknown", "free", "freemium", "paid", "one-time", "subscription"] }],
    ["price_note", "Price note", "text", { hint: "e.g. intro price, tiers. Leave blank if unsure." }],
    ["platforms", "Platforms", "text", { hint: "Separate with ; e.g. Windows; macOS; Linux; iOS; Web" }],
    ["formats", "Formats", "text", { hint: "Plugins only: VST3; AU; CLAP; AAX; Standalone" }],
    ["license", "License", "text", { hint: "Proprietary, GPL-3.0, MIT… or blank" }],
    ["tags", "Tags", "text", { hint: "3–6 short tags separated by ;" }],
    ["short_description", "Short description", "area", { wide: true, max: 200, hint: "One factual sentence in your own words. No marketing copy." }],
    ["who_its_for", "Who it's for", "text", { wide: true }],
    ["submitter_relation", "Your relation to the tool", "select", { opts: ["user", "maker / employee", "affiliate", "other"] }],
    ["submitter_contact", "Your email (optional)", "email", { hint: "Only used to ask follow-up questions." }]
  ];
  const vals = filters.submit || (filters.submit = { price_type: "unknown", submitter_relation: "user" });
  const pre = h("pre", { class: "json well", "aria-live": "polite", "aria-label": "JSON payload preview" });
  const errBox = h("ul", { class: "errs", "aria-live": "polite" });
  const fieldEls = {};
  const payload = () => {
    const id = (vals.name || "").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
    return {
      id, name: str(vals.name), maker: str(vals.maker), category: str(vals.category), subcategory: str(vals.subcategory),
      tags: arr(vals.tags).map(t => t.toLowerCase()), short_description: str(vals.short_description), who_its_for: str(vals.who_its_for),
      platforms: arr(vals.platforms), formats: arr(vals.formats), price_type: str(vals.price_type) || "unknown", price_note: str(vals.price_note),
      license: str(vals.license), official_url: str(vals.official_url), affiliate_ok: false, scjg_owned: false,
      verification_status: "unverified", last_checked: "", confidence: "submitted",
      _submission: { relation: str(vals.submitter_relation), contact: str(vals.submitter_contact), submitted_at: new Date().toISOString(), source: "chronorail-submit-form" }
    };
  };
  const check = p => {
    const e = [];
    if (!p.name) e.push(["name", "Tool name is required."]);
    if (!p.maker) e.push(["maker", "Maker is required."]);
    if (!/^https:\/\/[^\s.]+\.[^\s]+$/.test(p.official_url)) e.push(["official_url", "Official URL must start with https://"]);
    if (!bySlug[p.category]) e.push(["category", "Pick a category."]);
    if (p.short_description.length > 200) e.push(["short_description", "Keep the description under 200 characters."]);
    if (p._submission.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p._submission.contact)) e.push(["submitter_contact", "That email doesn't look right."]);
    return e;
  };
  let tried = false;
  const update = () => {
    const p = payload(); const e = check(p);
    pre.textContent = JSON.stringify(p, null, 2);
    Object.values(fieldEls).forEach(w => w.classList.remove("bad"));
    errBox.textContent = "";
    if (tried) e.forEach(([k, m]) => { fieldEls[k] && fieldEls[k].classList.add("bad"); errBox.append(h("li", null, m)); });
    return e;
  };
  const fields = F.map(([k, label, type, o]) => {
    o = o || {};
    let inp;
    const id = "sf-" + k;
    if (type === "select") {
      const opts = k === "category" ? [["", "Choose…"]].concat(C.map(c => [c.slug, c.code + " · " + c.name])) : o.opts.map(v => [v, v]);
      inp = h("select", { id, name: k }, opts.map(([v, t]) => h("option", { value: v }, t)));
    } else if (type === "area") inp = h("textarea", { id, name: k, maxlength: o.max || 600, rows: 3 });
    else inp = h("input", { id, name: k, type, autocomplete: type === "email" ? "email" : "off", inputmode: type === "url" ? "url" : null });
    inp.value = vals[k] || "";
    inp.addEventListener("input", () => { vals[k] = inp.value; update(); });
    inp.addEventListener("change", () => { vals[k] = inp.value; update(); });
    const w = h("div", { class: "f" + (o.wide ? " wide" : "") }, h("label", { class: "lab", for: id }, label + (o.req ? " *" : "")), inp, o.hint ? h("small", null, o.hint) : null);
    fieldEls[k] = w;
    return w;
  });
  const status = h("p", { class: "who", "aria-live": "polite", style: "margin:0" });
  const copyBtn = h("button", { class: "key", type: "button", onclick: async () => {
    try { await navigator.clipboard.writeText(pre.textContent); status.textContent = "JSON copied."; }
    catch (_) { status.textContent = "Copy was blocked here. Select the JSON and copy it by hand."; }
  } }, "Copy JSON");
  const form = h("form", { class: "form", novalidate: true, onsubmit: async ev => {
    ev.preventDefault(); tried = true;
    const e = update();
    if (e.length) { status.textContent = "Fix the highlighted fields."; const first = fieldEls[e[0][0]]; first && first.querySelector("input,select,textarea").focus(); return; }
    if (!SITE.submitEndpoint) { status.textContent = "Preview only: no endpoint is configured, so nothing was sent. The JSON on the right is the exact payload."; return; }
    try {
      const r = await fetch(SITE.submitEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload()) });
      status.textContent = r.ok ? "Received. A person will review it before anything is published." : "The endpoint answered " + r.status + ". Nothing was confirmed.";
    } catch (_) { status.textContent = "Couldn't reach the endpoint. Nothing was sent."; }
  } },
    h("div", null,
      h("div", { class: "fields" }, fields),
      h("div", { style: "margin-top:14px;display:flex;flex-direction:column;gap:10px" }, errBox,
        h("div", { class: "acts", style: "margin:0" }, h("button", { class: "key prim", type: "submit" }, SITE.submitEndpoint ? "Send for review" : "Check submission"), copyBtn), status)),
    h("div", null, h("span", { class: "lab" }, "Payload preview"), h("div", { style: "height:6px" }), pre,
      h("p", { class: "who", style: "margin:8px 0 0" }, SITE.submitEndpoint ? "This JSON is sent to the review queue." : "No endpoint configured. Submissions are previewed, not sent.")));
  render(unit("Submit a Listing", { h1: true, cnt: SITE.submitEndpoint ? "LIVE" : "PREVIEW ONLY" },
    h("div", { class: "body", style: "padding-bottom:0" }, h("p", { style: "margin:0;color:var(--legend-dim)" }, "Suggest a tool for the directory. Every submission starts unverified and is checked by a person before it appears.")),
    form));
  update();
}

function notFound() {
  setTitle("Not found"); navCurrent("");
  render(unit("404 · Module Not Found", { h1: true, code: "ERR" },
    h("div", { class: "body" }, h("p", { style: "margin:0 0 12px" }, h("span", { class: "led err", "aria-hidden": "true" }), " That page or listing isn't in the rack."),
      h("div", { class: "acts" }, h("a", { class: "key prim", href: "#" }, "Home"), h("a", { class: "key", href: "#search" }, "Search"), h("button", { class: "key", type: "button", onclick: discover }, "Discover")))));
}

/* ---------- discover / routing ---------- */
function discover() {
  if (!L.length) return;
  const cur = (location.hash.match(/^#l-(.+)$/) || [])[1];
  const pool = L.filter(l => l.id !== cur);
  const pick = pool[Math.floor(Math.random() * pool.length)] || L[0];
  go("l-" + pick.id);
}
function go(hash) { if (location.hash.slice(1) === hash) route(); else location.hash = hash; }
function route() {
  const k = decodeURIComponent(location.hash.slice(1));
  let m;
  if (k !== "feedback") fbFrom = location.hash || "#";   // remember where feedback was opened from
  clearLD();
  if (!k) home();
  else if (k === "categories") categories();
  else if ((m = k.match(/^c-([a-z0-9-]+)$/)) && bySlug[m[1]]) category(m[1]);
  else if ((m = k.match(/^l-([a-z0-9-]+)$/)) && byId[m[1]]) listing(m[1]);
  else if ((m = k.match(/^s-([a-z0-9-]+)$/)) && byStack[m[1]]) stack(m[1]);
  else if (k === "rack") myRack();
  else if (k === "feedback") feedbackPage();
  else if (k === "account") account();
  else if (k === "terms") legal("terms");
  else if (k === "privacy") legal("privacy");
  else if ((m = k.match(/^shared-([A-Za-z0-9_-]+)$/))) sharedRack(m[1]);
  else if (k === "search") search();
  else if (k === "about") about();
  else if (k === "submit") submit();
  else if (k === "discover") { discover(); return; }
  else if (k === "main") return;
  else notFound();
  window.scrollTo(0, 0);
  if (route.started) main.focus({ preventScroll: true });
  route.started = true;
}

/* ---------- shell ---------- */
function shell() {
  document.querySelectorAll("[data-brand]").forEach(e => e.textContent = BRAND.toUpperCase());
  document.querySelectorAll("[data-brand-plain]").forEach(e => e.textContent = BRAND);
  
  document.querySelectorAll("[data-maker]").forEach(e => e.textContent = SITE.maker || "SCJG");
  document.querySelectorAll("[data-discover]").forEach(b => b.addEventListener("click", discover));
  /* skins (CORE L default, PRO D / PRO L / CORE D, HC, TRACES) live in assets/skin.js */
  const wl = document.getElementById("waitlist");
  wl.addEventListener("submit", e => { e.preventDefault(); document.getElementById("wlMsg").textContent = "The weekly email isn't live yet. Nothing was saved or sent."; });
}

shell();
load().then(() => {
  const strip = document.getElementById("sampleStrip");
  strip.hidden = !(SAMPLE || UNCHECKED);
  if (!SAMPLE && UNCHECKED) strip.lastChild.textContent = "UNVERIFIED SEED · " + UNCHECKED + " of " + L.length + " listings come from an AI-assisted research pass and have not been checked yet. Prices and specs may be wrong.";
  window.addEventListener("hashchange", route);
  RACK.on(rackCount); RACK.on(rackBtnSync); rackCount();
  DOCK.mount();
  initAccounts();
  window.addEventListener("storage", e => { if (e.key === "cr.rack") { rackCount(); DOCK.draw(); } });
  route();
}).catch(err => {
  console.error(err);
  render(unit("Data Unavailable", { code: "ERR" }, h("div", { class: "msg" }, "Couldn't load the listings data (" + err.message + "). If you opened index.html from disk, serve the folder instead: see README.")));
});

/* offline cache: optional, ignored where service workers aren't allowed */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  try { navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (_) {}
}
})();
