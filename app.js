import { store, isDemo, COLLECTIONS } from "./store.js";
import { processPhoto, preloadAI } from "./image.js";

/* ============ basics ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $("#app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const data = { garments: [], outfits: [], lookbooks: [], trips: [] };
const ui = { query: "", tags: [], closetFilter: "all", outfitFilter: "all", form: false, lbEdit: false, loaded: new Set() };
const byId = (col, id) => data[col].find((x) => x.id === id);
const newest = (arr) => [...arr].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const go = (hash) => { location.hash = hash; };
const now = () => Date.now();

const TAG_GROUPS = [
  ["type", "Type"], ["fit", "Fit"], ["occasion", "Occasion"], ["season", "Season"], ["color", "Color"], ["other", "Other"],
];
const PRESETS = {
  type: ["Top", "T-shirt", "Blouse", "Shirt", "Sweater", "Cardigan", "Jacket", "Coat", "Dress", "Skirt", "Pants", "Jeans", "Shorts", "Shoes", "Bag", "Accessory"],
  fit: ["Relaxed", "Oversized", "Fitted", "Slim", "Cropped", "Regular", "Wide-leg", "Tailored"],
  occasion: ["Casual", "Work", "Brunch", "Date night", "Party", "Formal", "Travel", "Gym", "Lounge"],
  season: ["Spring", "Summer", "Fall", "Winter", "All year"],
  color: ["Black", "White", "Cream", "Beige", "Brown", "Gray", "Navy", "Blue", "Red", "Pink", "Green", "Yellow", "Pattern"],
  other: [],
};

const ICON = {
  heart: (on) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="${on ? "#C8102E" : "none"}" stroke="${on ? "#C8102E" : "#111"}" stroke-width="1.6" aria-hidden="true"><path d="M12 20s-7-4.4-9.3-8.6C1.2 8.6 2.8 5 6.3 5c2 0 3.2 1.1 3.7 2 .5-.9 1.7-2 3.7-2 3.5 0 5.1 3.6 3.6 6.4C19 15.6 12 20 12 20z"/></svg>`,
  back: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  search: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>`,
  gear: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  camera: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.4" aria-hidden="true"><path d="M4 7h3l2-2.5h6L17 7h3v12H4z"/><circle cx="12" cy="13" r="3.6"/></svg>`,
};

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2400);
}

/* ============ photos ============ */
const photoCache = new Map();
const photo = (id) => { if (!photoCache.has(id)) photoCache.set(id, store.getPhoto(id).catch(() => null)); return photoCache.get(id); };
function hydratePhotos(root = document) {
  $$("img[data-photo]", root).forEach((img) => {
    photo(img.dataset.photo).then((src) => { if (src) img.src = src; });
  });
}

/* ============ sheet ============ */
let sheetClose = null;
function openSheet(html, bind) {
  const s = $("#sheet");
  s.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`;
  s.hidden = false;
  return new Promise((resolve) => {
    sheetClose = (v) => { s.hidden = true; s.innerHTML = ""; sheetClose = null; resolve(v); };
    bind?.($(".panel", s), sheetClose);
  });
}
$("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") sheetClose?.(null); });

function ask(title, fields, submitLabel = "Save") {
  return openSheet(`
    <h2 class="it">${esc(title)}</h2>
    <form class="stack" id="askf">
      ${fields.map((f) => `<div class="field"><label for="f_${f.name}">${esc(f.label)}</label>
        <input id="f_${f.name}" name="${f.name}" type="${f.type || "text"}" value="${esc(f.value || "")}" ${f.required ? "required" : ""}></div>`).join("")}
      <div class="actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn red">${esc(submitLabel)}</button></div>
    </form>`, (p, close) => {
    $("[data-x]", p).onclick = () => close(null);
    $("#askf", p).onsubmit = (e) => { e.preventDefault(); close(Object.fromEntries(new FormData(e.target))); };
    setTimeout(() => $("input", p)?.focus(), 50);
  });
}

function pickItems({ title, items, selected = [], tall = false, card }) {
  const sel = new Set(selected);
  return openSheet(`
    <div class="between"><h2 class="it">${esc(title)}</h2><button class="btn red small" data-done>Done</button></div>
    <label class="search">${ICON.search}<span class="kicker" style="position:absolute;left:-9999px">Search</span><input type="search" placeholder="Search name or tag" data-q></label>
    <div class="grid three" data-list>${items.length ? items.map((it) => `
      <button type="button" class="card ${sel.has(it.id) ? "sel" : ""}" data-id="${it.id}" data-s="${esc(card(it).search)}">
        <span class="check">✓</span>
        ${it.thumb ? `<img class="ph ${tall ? "tall" : ""}" src="${it.thumb}" alt="">` : `<div class="ph placeholder">Photo</div>`}
        <span class="name">${esc(card(it).label)}</span>
      </button>`).join("") : `<p class="muted">Nothing here yet.</p>`}</div>`, (p, close) => {
    $("[data-list]", p).onclick = (e) => {
      const b = e.target.closest("[data-id]"); if (!b) return;
      sel.has(b.dataset.id) ? sel.delete(b.dataset.id) : sel.add(b.dataset.id);
      b.classList.toggle("sel");
    };
    $("[data-q]", p).oninput = (e) => {
      const q = e.target.value.toLowerCase();
      $$("[data-id]", p).forEach((b) => (b.hidden = q && !b.dataset.s.toLowerCase().includes(q)));
    };
    $("[data-done]", p).onclick = () => close([...sel]);
  });
}
const garmentLabel = (g) => ({ label: g.name || (g.tags?.type?.[0] ?? "Garment"), search: [g.name, g.brand, ...(g.allTags || [])].join(" ") });
const pickGarments = (title, selected, pool = data.garments) => pickItems({ title, items: newest(pool), selected, card: garmentLabel });
const pickOutfits = (title, selected) => pickItems({ title, items: newest(data.outfits), selected, tall: true, card: (o) => ({ label: o.name || (o.kind === "board" ? "Built outfit" : "Outfit photo"), search: o.name || "" }) });

/* ============ shared bits ============ */
const fmtDate = (s) => s ? new Date(s + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
const tripDates = (t) => t.start ? `${fmtDate(t.start)}${t.end && t.end !== t.start ? " – " + fmtDate(t.end) : ""}` : "No dates";
const isPast = (t) => t.end ? new Date(t.end + "T23:59:59") < new Date() : false;
const flatTags = (tags) => Object.values(tags || {}).flat().map((t) => t.toLowerCase());
const usedValues = (group) => [...new Set(data.garments.flatMap((g) => g.tags?.[group] || []))];
const allUsedTags = () => [...new Set(data.garments.flatMap((g) => Object.values(g.tags || {}).flat()))].sort((a, b) => a.localeCompare(b));
const garmentsOf = (ids = []) => ids.map((id) => byId("garments", id)).filter(Boolean);

function garmentCard(g) {
  const sub = [g.brand, g.tags?.fit?.[0]].filter(Boolean).join(" · ");
  return `<a class="card" href="#/g/${g.id}">
    ${g.thumb ? `<img class="ph" src="${g.thumb}" alt="" loading="lazy">` : `<div class="ph placeholder">Photo</div>`}
    ${g.favorite ? `<span class="heart">${ICON.heart(true)}</span>` : ""}
    <span class="name">${esc(g.name || g.tags?.type?.[0] || "Garment")}</span>
    ${sub ? `<span class="sub">${esc(sub)}</span>` : ""}
  </a>`;
}
function outfitCard(o, href = `#/o/${o.id}`, extra = "") {
  return `<a class="card" href="${href}" ${extra}>
    ${o.thumb ? `<img class="ph tall" src="${o.thumb}" alt="" loading="lazy">` : `<div class="ph tall placeholder">Photo</div>`}
    ${o.favorite ? `<span class="heart">${ICON.heart(true)}</span>` : ""}
    ${o.name ? `<span class="name">${esc(o.name)}</span>` : ""}
  </a>`;
}
const backBar = (center = "", right = "") => `<div class="topbar"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><span class="kicker">${center}</span>${right || '<span style="width:44px"></span>'}</div>`;
const pageTitle = (kicker, title) => `<div class="stack" style="gap:6px;margin-bottom:6px"><span class="kicker">${kicker}</span><h1 class="title">${title}<span class="dot">.</span></h1></div>`;

/* ============ CLOSET ============ */
function closetMatches() {
  const q = ui.query.trim().toLowerCase();
  return newest(data.garments).filter((g) => {
    const tags = g.allTags || flatTags(g.tags);
    if (ui.closetFilter === "fav" && !g.favorite) return false;
    if (ui.closetFilter.startsWith("type:") && !(g.tags?.type || []).includes(ui.closetFilter.slice(5))) return false;
    if (!ui.tags.every((t) => tags.includes(t.toLowerCase()))) return false;
    if (q && ![g.name, g.brand, ...tags].some((v) => (v || "").toLowerCase().includes(q))) return false;
    return true;
  });
}
function closetResults() {
  const q = ui.query.trim().toLowerCase();
  const sugg = q ? allUsedTags().filter((t) => t.toLowerCase().includes(q) && !ui.tags.includes(t)).slice(0, 10) : [];
  const list = closetMatches();
  const filtering = q || ui.tags.length || ui.closetFilter !== "all";
  let feature = "";
  if (!filtering && data.garments.length) {
    const pool = data.garments.filter((g) => g.favorite).length ? data.garments.filter((g) => g.favorite) : data.garments;
    const day = Math.floor(now() / 864e5);
    const f = pool[day % pool.length];
    feature = `<div class="between" style="margin:16px 0 10px"><span class="kicker red">The Edit</span><span class="kicker">Today's pick</span></div>
      <a class="feature" href="#/g/${f.id}"><img data-photo="${f.id}" src="${f.thumb}" alt="${esc(f.name)}"></a>
      <div class="stack" style="gap:4px;margin:10px 0 4px"><h2 class="it">${esc(f.name || "Untitled")}</h2>
      <span class="kicker">${esc([f.brand, ...(f.tags?.fit || []), ...(f.tags?.occasion || []).slice(0, 1), ...(f.tags?.season || []).slice(0, 1)].filter(Boolean).join(" · "))}</span></div>`;
  }
  return `
    ${sugg.length ? `<div class="chips wrap" aria-label="Matching tags">${sugg.map((t) => `<button class="chip ghost" data-act="tagAdd" data-tag="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div>` : ""}
    ${ui.tags.length ? `<div class="chips wrap" aria-label="Active tag filters">${ui.tags.map((t) => `<button class="chip on" data-act="tagRemove" data-tag="${esc(t)}">${esc(t)} ✕</button>`).join("")}<button class="link" data-act="tagClear">Clear</button></div>` : ""}
    ${feature}
    ${filtering ? `<div class="kicker" style="margin:14px 0 10px">${list.length} ${list.length === 1 ? "piece" : "pieces"}</div>` : `<div class="section-h"><span class="kicker red">Everything</span><span class="kicker">${list.length}</span></div>`}
    ${data.garments.length === 0 ? `<div class="empty"><h2 class="it">Your closet is empty</h2><p>Lay a piece on the floor, snap a photo, and the app cleans it up on white.</p><a class="btn red" href="#/add/garment">Add first garment</a></div>`
      : list.length ? `<div class="grid">${list.map(garmentCard).join("")}</div>` : `<p class="muted">No pieces match.</p>`}`;
}
function viewCloset() {
  const types = [...new Set(data.garments.flatMap((g) => g.tags?.type || []))].sort();
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  app.innerHTML = `
    ${isDemo ? `<div class="banner">Demo mode — saved on this device only. Add your Firebase settings to sync.</div>` : ""}
    <div class="between"><span class="kicker">${date}</span><div class="row"><span class="kicker">${data.garments.length} ${data.garments.length === 1 ? "piece" : "pieces"}</span><button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></div></div>
    <div class="masthead"><h1>CLOSET<span class="dot">.</span></h1></div>
    <label class="search">${ICON.search}<span style="position:absolute;left:-9999px">Search tags</span>
      <input id="q" type="search" placeholder="Search tags — relaxed, brunch, fall…" value="${esc(ui.query)}" autocomplete="off"></label>
    <div class="chips">
      <button class="chip ${ui.closetFilter === "all" ? "on" : ""}" data-act="closetFilter" data-v="all">All</button>
      <button class="chip ${ui.closetFilter === "fav" ? "on" : ""}" data-act="closetFilter" data-v="fav">Favorites</button>
      ${types.map((t) => `<button class="chip ${ui.closetFilter === "type:" + t ? "on" : ""}" data-act="closetFilter" data-v="type:${esc(t)}">${esc(t)}</button>`).join("")}
    </div>
    <div id="results">${closetResults()}</div>`;
  $("#q").addEventListener("input", (e) => { ui.query = e.target.value; $("#results").innerHTML = closetResults(); hydratePhotos($("#results")); });
  $("#q").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const first = $("[data-act=tagAdd]"); if (first) { first.click(); } e.target.blur(); }
  });
}

/* ============ GARMENT DETAIL ============ */
function viewGarment(id) {
  const g = byId("garments", id);
  if (!g) { app.innerHTML = backBar() + `<p class="muted">This piece was removed.</p>`; return; }
  const worn = newest(data.outfits.filter((o) => (o.garmentIds || []).includes(id)));
  const slides = 1 + worn.length;
  app.innerHTML = `
    ${backBar(esc(g.tags?.type?.[0] || "Garment"), `<button class="icon-btn" data-act="favG" data-id="${id}" aria-label="${g.favorite ? "Remove from favorites" : "Add to favorites"}" aria-pressed="${!!g.favorite}">${ICON.heart(g.favorite)}</button>`)}
    <div class="carousel" id="car">
      <div><img data-photo="${id}" src="${g.thumb}" alt="${esc(g.name)} flat lay"></div>
      ${worn.map((o) => `<a href="#/o/${o.id}"><img data-photo="${o.id}" src="${o.thumb}" alt="Outfit with ${esc(g.name)}"></a>`).join("")}
    </div>
    ${slides > 1 ? `<div class="dots" id="dots">${Array.from({ length: slides }, (_, i) => `<span class="${i ? "" : "on"}"></span>`).join("")}</div>` : ""}
    <div class="between" style="margin-top:8px"><span class="kicker" id="slideLbl" style="color:#111;font-weight:600">Flat lay</span>
      <span class="kicker">${worn.length ? `Swipe · Worn in ${worn.length}` : "Not in an outfit yet"}</span></div>
    <div class="stack" style="gap:4px;margin-top:16px">
      <h2 class="it" style="font-size:32px">${esc(g.name || "Untitled")}</h2>
      ${g.brand ? `<span class="muted">${esc(g.brand)}</span>` : ""}
    </div>
    <div class="specs">${TAG_GROUPS.filter(([k]) => g.tags?.[k]?.length).map(([k, label]) =>
      `<div><span class="lbl">${label}</span><span>${g.tags[k].map((t) => `<a href="#/" data-act="tagJump" data-tag="${esc(t)}" style="text-decoration:none">${esc(t)}</a>`).join(", ")}</span></div>`).join("") || `<div><span class="lbl">Tags</span><span class="muted">None yet</span></div>`}</div>
    <div class="actions"><button class="btn red" data-act="toTrip" data-id="${id}">Add to suitcase</button><a class="btn" href="#/g/${id}/edit">Edit</a></div>
    <a class="btn block" style="margin-top:10px" href="#/build?g=${id}">Build an outfit with this</a>`;
  const car = $("#car");
  car.addEventListener("scroll", () => {
    const i = Math.round(car.scrollLeft / car.clientWidth);
    $$("#dots span").forEach((d, j) => d.classList.toggle("on", i === j));
    $("#slideLbl").textContent = i === 0 ? "Flat lay" : `Outfit ${i} of ${worn.length}`;
  }, { passive: true });
}

/* ============ GARMENT FORM ============ */
function viewGarmentForm(id) {
  ui.form = true;
  const g = id ? byId("garments", id) : null;
  if (id && !g) { app.innerHTML = backBar() + `<p class="muted">Not found.</p>`; return; }
  const st = { file: null, result: null, removeBg: true, fixLight: true, busy: false, tags: structuredClone(g?.tags || {}) };
  app.innerHTML = `
    ${backBar(id ? "Edit piece" : "New piece")}
    <div id="photoArea">${g ? `<div class="preview"><img data-photo="${id}" src="${g.thumb}" alt=""></div>` : ""}</div>
    <label class="btn block" style="margin-top:10px;position:relative">${g ? "Replace photo" : "Take or choose photo"}
      <input type="file" accept="image/*" id="file" style="position:absolute;opacity:0;width:1px;height:1px"></label>
    <div id="opts" ${g ? "hidden" : ""} style="margin-top:6px">
      <label class="toggle">Remove background (AI) <input type="checkbox" id="optBg" checked></label>
      <label class="toggle">Fix lighting &amp; soften wrinkles <input type="checkbox" id="optLight" checked></label>
    </div>
    <form id="gf" class="stack" style="margin-top:14px">
      <div class="field"><label for="name">Name</label><input id="name" value="${esc(g?.name || "")}" placeholder="e.g. Cable-knit crewneck"></div>
      <div class="field"><label for="brand">Brand</label><input id="brand" value="${esc(g?.brand || "")}" placeholder="Optional"></div>
      ${TAG_GROUPS.map(([k, label]) => {
        const opts = [...new Set([...PRESETS[k], ...usedValues(k), ...(st.tags[k] || [])])];
        return `<div class="tag-group" data-group="${k}"><span class="lbl">${label}</span>
          <div class="chips wrap">${opts.map((t) => `<button type="button" class="chip ${(st.tags[k] || []).includes(t) ? "on" : ""}" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
          <div class="tag-add"><input placeholder="Add your own ${label.toLowerCase()} tag" aria-label="New ${label} tag"><button type="button" class="btn small" data-addtag>Add</button></div></div>`;
      }).join("")}
      <button class="btn red block" id="save">${id ? "Save changes" : "Save to closet"}</button>
      ${id ? "" : `<button type="button" class="btn block" id="saveMore">Save &amp; add another</button>`}
      ${id ? `<button type="button" class="link" id="del" style="align-self:center">Delete this piece</button>` : ""}
    </form>`;
  if (!g) {
    $("#photoArea").innerHTML = `<label class="pick-photo" for="file">${ICON.camera}<span class="kicker">Tap to add a photo</span><span class="muted" style="font-size:13px">Lay it flat, shoot from above, good light</span></label>`;
    preloadAI();
  }
  const run = async () => {
    if (!st.file) return;
    st.busy = true;
    $("#photoArea").innerHTML = `<div class="preview"><img id="pv" alt="Preview" src="${URL.createObjectURL(st.file)}"><div class="status" id="pst">Working…</div></div>`;
    try {
      st.result = await processPhoto(st.file, { kind: "garment", removeBg: st.removeBg, fixLight: st.fixLight, onStatus: (s) => { const el = $("#pst"); if (el) el.textContent = s; } });
      $("#pv").src = st.result.image; $("#pst")?.remove();
      if (st.removeBg && !st.result.bgRemoved) toast("AI cutout unavailable right now — saved the photo as is.");
    } catch (e) { console.error(e); toast("Couldn't read that photo."); $("#pst")?.remove(); }
    st.busy = false;
  };
  $("#file").onchange = (e) => { st.file = e.target.files[0]; $("#opts").hidden = false; run(); };
  $("#optBg").onchange = (e) => { st.removeBg = e.target.checked; run(); };
  $("#optLight").onchange = (e) => { st.fixLight = e.target.checked; run(); };
  $$(".tag-group").forEach((grp) => {
    const k = grp.dataset.group, box = $(".chips", grp), input = $("input", grp);
    box.onclick = (e) => {
      const b = e.target.closest("[data-t]"); if (!b) return;
      const arr = (st.tags[k] ||= []); const t = b.dataset.t;
      arr.includes(t) ? arr.splice(arr.indexOf(t), 1) : arr.push(t);
      b.classList.toggle("on");
    };
    const add = () => {
      const t = input.value.trim(); if (!t) return;
      const arr = (st.tags[k] ||= []); if (!arr.includes(t)) arr.push(t);
      if (![...box.children].some((c) => c.dataset.t === t)) box.insertAdjacentHTML("beforeend", `<button type="button" class="chip on" data-t="${esc(t)}">${esc(t)}</button>`);
      else [...box.children].find((c) => c.dataset.t === t).classList.add("on");
      input.value = "";
    };
    $("[data-addtag]", grp).onclick = add;
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  });
  const save = async (another) => {
    if (st.busy) return toast("Still processing the photo…");
    if (!g && !st.result) return toast("Add a photo first.");
    const tags = Object.fromEntries(Object.entries(st.tags).filter(([, v]) => v.length));
    const doc = { name: $("#name").value.trim(), brand: $("#brand").value.trim(), tags, allTags: flatTags(tags) };
    let gid = id;
    if (st.result) doc.thumb = st.result.thumb;
    if (g) store.update("garments", id, doc);
    else gid = await store.add("garments", { ...doc, favorite: false, createdAt: now() });
    if (st.result) { photoCache.set(gid, Promise.resolve(st.result.image)); await store.putPhoto(gid, st.result.image); }
    toast(g ? "Saved" : "Added to your closet");
    if (another) { ui.form = false; viewGarmentForm(); window.scrollTo(0, 0); } else go(`#/g/${gid}`);
  };
  $("#gf").onsubmit = (e) => { e.preventDefault(); save(false); };
  $("#saveMore")?.addEventListener("click", () => save(true));
  $("#del")?.addEventListener("click", async () => {
    if (!confirm("Delete this piece? It will also be removed from trips.")) return;
    store.remove("garments", id); store.removePhoto(id);
    data.trips.filter((t) => (t.garmentIds || []).includes(id)).forEach((t) => store.update("trips", t.id, { garmentIds: t.garmentIds.filter((x) => x !== id) }));
    toast("Deleted"); go("#/");
  });
}

/* ============ OUTFITS ============ */
function viewOutfits() {
  const f = ui.outfitFilter;
  const list = newest(data.outfits).filter((o) => f === "all" || (f === "fav" && o.favorite) || (f === "photo" && o.kind !== "board") || (f === "board" && o.kind === "board"));
  app.innerHTML = `${pageTitle("Your looks", "Outfits")}
    <div class="chips">${[["all", "All"], ["fav", "Favorites"], ["photo", "On me"], ["board", "Built"]].map(([v, l]) => `<button class="chip ${f === v ? "on" : ""}" data-act="outfitFilter" data-v="${v}">${l}</button>`).join("")}</div>
    <div class="actions" style="margin:10px 0 18px"><a class="btn" href="#/add/outfit">Upload photo</a><a class="btn red" href="#/build">Build outfit</a></div>
    ${data.outfits.length === 0 ? `<div class="empty"><h2 class="it">No outfits yet</h2><p>Upload a photo of you wearing a look, or build one from your closet.</p></div>`
      : list.length ? `<div class="grid">${list.map((o) => outfitCard(o)).join("")}</div>` : `<p class="muted">Nothing here.</p>`}`;
}

function viewOutfit(id) {
  const o = byId("outfits", id);
  if (!o) { app.innerHTML = backBar() + `<p class="muted">This outfit was removed.</p>`; return; }
  const gs = garmentsOf(o.garmentIds);
  const lbs = data.lookbooks.filter((l) => (l.outfitIds || []).includes(id));
  app.innerHTML = `
    ${backBar(o.kind === "board" ? "Built outfit" : "Outfit", `<button class="icon-btn" data-act="favO" data-id="${id}" aria-label="${o.favorite ? "Remove from favorites" : "Add to favorites"}" aria-pressed="${!!o.favorite}">${ICON.heart(o.favorite)}</button>`)}
    <img class="outfit-img" data-photo="${id}" src="${o.thumb}" alt="Outfit">
    ${o.name ? `<h2 class="it" style="margin-top:14px">${esc(o.name)}</h2>` : ""}
    <div class="section-h"><span class="kicker red">In this outfit</span><button class="link" data-act="tagOutfit" data-id="${id}">${gs.length ? "Edit" : "Tag pieces"}</button></div>
    ${gs.length ? `<div class="grid three">${gs.map(garmentCard).join("")}</div>` : `<p class="muted">Tag the pieces you're wearing so this photo shows up when you swipe on them.</p>`}
    <div class="section-h"><span class="kicker red">Lookbooks</span><button class="link" data-act="toLookbook" data-id="${id}">+ Add</button></div>
    ${lbs.length ? `<div class="chips wrap">${lbs.map((l) => `<a class="chip" href="#/l/${l.id}">${esc(l.name)}</a>`).join("")}</div>` : `<p class="muted">Not in a lookbook yet.</p>`}
    <div class="actions">
      ${o.kind === "board" ? `<a class="btn" href="#/build/${id}">Edit board</a>` : ""}
      <button class="btn" data-act="renameOutfit" data-id="${id}">${o.name ? "Rename" : "Name it"}</button>
    </div>
    <button class="link" data-act="delOutfit" data-id="${id}" style="display:block;margin:14px auto 0">Delete outfit</button>`;
}

function viewOutfitForm(params) {
  ui.form = true;
  const st = { file: null, result: null, removeBg: true, busy: false, garmentIds: [], lb: params.get("lb") || "" };
  app.innerHTML = `
    ${backBar("New outfit photo")}
    <div id="photoArea"><label class="pick-photo" for="file" style="aspect-ratio:4/5">${ICON.camera}<span class="kicker">Tap to add a photo of you</span><span class="muted" style="font-size:13px">Full length, plain wall if you can</span></label></div>
    <label class="btn block" style="margin-top:10px;position:relative">Take or choose photo<input type="file" accept="image/*" id="file" style="position:absolute;opacity:0;width:1px;height:1px"></label>
    <label class="toggle" style="margin-top:6px">Put me on a white background (AI) <input type="checkbox" id="optBg" checked></label>
    <div class="section-h"><span class="kicker red">Pieces you're wearing</span><button class="link" id="tagBtn">Choose</button></div>
    <div id="tagged"><p class="muted">Optional — tag them so this photo appears when you swipe on each piece.</p></div>
    <div class="field" style="margin-top:18px"><label for="lb">Add to lookbook</label>
      <select id="lb"><option value="">None</option>${data.lookbooks.map((l) => `<option value="${l.id}" ${l.id === st.lb ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
    <button class="btn red block" id="save" style="margin-top:18px">Save outfit</button>`;
  preloadAI();
  const run = async () => {
    if (!st.file) return;
    st.busy = true;
    $("#photoArea").innerHTML = `<div class="preview tall"><img id="pv" alt="Preview" src="${URL.createObjectURL(st.file)}"><div class="status" id="pst">Working…</div></div>`;
    try {
      st.result = await processPhoto(st.file, { kind: "outfit", removeBg: st.removeBg, fixLight: true, onStatus: (s) => { const el = $("#pst"); if (el) el.textContent = s; } });
      $("#pv").src = st.result.image; $("#pst")?.remove();
    } catch (e) { console.error(e); toast("Couldn't read that photo."); }
    st.busy = false;
  };
  $("#file").onchange = (e) => { st.file = e.target.files[0]; run(); };
  $("#optBg").onchange = (e) => { st.removeBg = e.target.checked; run(); };
  const drawTagged = () => { const gs = garmentsOf(st.garmentIds); $("#tagged").innerHTML = gs.length ? `<div class="grid three">${gs.map(garmentCard).join("")}</div>` : `<p class="muted">None tagged.</p>`; };
  $("#tagBtn").onclick = async () => { const ids = await pickGarments("What are you wearing?", st.garmentIds); if (ids) { st.garmentIds = ids; drawTagged(); } };
  $("#save").onclick = async () => {
    if (st.busy) return toast("Still processing…");
    if (!st.result) return toast("Add a photo first.");
    const oid = await store.add("outfits", { kind: "photo", garmentIds: st.garmentIds, favorite: false, thumb: st.result.thumb, createdAt: now() });
    photoCache.set(oid, Promise.resolve(st.result.image));
    await store.putPhoto(oid, st.result.image);
    const lb = $("#lb").value;
    if (lb) { const l = byId("lookbooks", lb); store.update("lookbooks", lb, { outfitIds: [...(l.outfitIds || []), oid] }); }
    toast("Outfit saved"); go(lb ? `#/l/${lb}` : `#/o/${oid}`);
  };
}

/* ============ OUTFIT BUILDER ============ */
function viewBuilder(editId, params) {
  ui.form = true;
  const existing = editId ? byId("outfits", editId) : null;
  const trip = params.get("trip") ? byId("trips", params.get("trip")) : null;
  const lbParam = params.get("lb") || "";
  let items = existing?.layout ? structuredClone(existing.layout) : [];
  let sel = null;
  app.innerHTML = `
    ${backBar(existing ? "Edit outfit" : trip ? `Build · ${esc(trip.name)}` : "Build an outfit")}
    <div class="board" id="board"><div class="hint" id="hint">Add pieces, then drag to arrange.<br>Tap a piece to resize it.</div></div>
    <div class="tools">
      <button class="btn small red" id="addP">+ Add pieces</button>
      <label class="row" style="flex:1;min-width:160px"><span class="kicker">Size</span><input type="range" id="size" min="15" max="95" value="45" disabled aria-label="Size of selected piece"></label>
      <button class="btn small" id="front" disabled>Front</button>
      <button class="btn small" id="rem" disabled>Remove</button>
    </div>
    <div class="field" style="margin-top:16px"><label for="oname">Name (optional)</label><input id="oname" value="${esc(existing?.name || "")}" placeholder="e.g. Sunday brunch"></div>
    ${existing ? "" : `<div class="field" style="margin-top:12px"><label for="lb">Add to lookbook</label>
      <select id="lb"><option value="">None</option>${data.lookbooks.map((l) => `<option value="${l.id}" ${l.id === lbParam ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>`}
    <button class="btn red block" id="save" style="margin-top:18px">${existing ? "Save changes" : "Save outfit"}</button>`;
  const board = $("#board");
  const srcs = new Map();
  const draw = () => {
    $$(".item", board).forEach((n) => n.remove());
    $("#hint").hidden = items.length > 0;
    items.forEach((it, i) => {
      const g = byId("garments", it.id);
      const el = document.createElement("div");
      el.className = "item" + (sel === i ? " sel" : "");
      el.style.cssText = `left:${it.x}%;top:${it.y}%;width:${it.w}%;z-index:${i + 1}`;
      el.dataset.i = i;
      el.innerHTML = `<img alt="${esc(g?.name || "")}" src="${srcs.get(it.id) || g?.thumb || ""}">`;
      board.appendChild(el);
      if (!srcs.has(it.id)) photo(it.id).then((s) => { if (s) { srcs.set(it.id, s); const im = $(`.item[data-i="${i}"] img`, board); if (im) im.src = s; } });
    });
    const on = sel !== null;
    $("#size").disabled = $("#front").disabled = $("#rem").disabled = !on;
    if (on) $("#size").value = items[sel].w;
  };
  const addIds = (ids) => {
    const have = new Set(items.map((i) => i.id));
    ids.filter((id) => !have.has(id)).forEach((id) => {
      const n = items.length;
      items.push({ id, x: 30 + (n % 2) * 40, y: 22 + (Math.floor(n / 2) % 3) * 28, w: 45 });
    });
    items = items.filter((i) => ids.includes(i.id));
    sel = null; draw();
  };
  if (params.get("g") && !existing) addIds([params.get("g")]);
  draw();
  // drag
  let drag = null;
  board.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".item");
    if (!el) { sel = null; draw(); return; }
    const i = +el.dataset.i; sel = i;
    const r = board.getBoundingClientRect();
    drag = { i, r, sx: e.clientX, sy: e.clientY, ox: items[i].x, oy: items[i].y };
    board.setPointerCapture(e.pointerId);
    draw();
  });
  board.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const it = items[drag.i];
    it.x = Math.min(100, Math.max(0, drag.ox + ((e.clientX - drag.sx) / drag.r.width) * 100));
    it.y = Math.min(100, Math.max(0, drag.oy + ((e.clientY - drag.sy) / drag.r.height) * 100));
    const el = $(`.item[data-i="${drag.i}"]`, board); if (el) { el.style.left = it.x + "%"; el.style.top = it.y + "%"; }
  });
  const end = () => { drag = null; };
  board.addEventListener("pointerup", end); board.addEventListener("pointercancel", end);
  $("#size").oninput = (e) => { if (sel === null) return; items[sel].w = +e.target.value; const el = $(`.item[data-i="${sel}"]`, board); if (el) el.style.width = items[sel].w + "%"; };
  $("#front").onclick = () => { if (sel === null) return; items.push(items.splice(sel, 1)[0]); sel = items.length - 1; draw(); };
  $("#rem").onclick = () => { if (sel === null) return; items.splice(sel, 1); sel = null; draw(); };
  $("#addP").onclick = async () => {
    const pool = trip ? garmentsOf(trip.garmentIds) : data.garments;
    const ids = await pickGarments(trip ? `From your ${trip.name} suitcase` : "Choose pieces", items.map((i) => i.id), pool);
    if (ids) addIds(ids);
  };
  $("#save").onclick = async () => {
    if (!items.length) return toast("Add some pieces first.");
    $("#save").disabled = true; $("#save").textContent = "Saving…";
    const W = 1000, H = 1250, c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "multiply";
    for (const it of items) {
      const src = srcs.get(it.id) || (await photo(it.id)) || byId("garments", it.id)?.thumb;
      if (!src) continue;
      const img = new Image(); img.src = src; await img.decode().catch(() => {});
      const w = (it.w / 100) * W, h = w * (img.naturalHeight / img.naturalWidth || 1);
      ctx.drawImage(img, (it.x / 100) * W - w / 2, (it.y / 100) * H - h / 2, w, h);
    }
    const image = c.toDataURL("image/jpeg", 0.85);
    const t = document.createElement("canvas"); t.width = 360; t.height = 450; t.getContext("2d").drawImage(c, 0, 0, 360, 450);
    const doc = { kind: "board", garmentIds: items.map((i) => i.id), layout: items, thumb: t.toDataURL("image/jpeg", 0.8), name: $("#oname").value.trim() };
    let oid = editId;
    if (existing) store.update("outfits", editId, doc);
    else oid = await store.add("outfits", { ...doc, favorite: false, createdAt: now() });
    photoCache.set(oid, Promise.resolve(image));
    await store.putPhoto(oid, image);
    const lb = $("#lb")?.value;
    if (lb) { const l = byId("lookbooks", lb); store.update("lookbooks", lb, { outfitIds: [...(l.outfitIds || []), oid] }); }
    toast("Outfit saved"); go(lb ? `#/l/${lb}` : `#/o/${oid}`);
  };
}

/* ============ LOOKBOOKS ============ */
function viewLookbooks() {
  const list = newest(data.lookbooks);
  app.innerHTML = `${pageTitle("Memories", "Lookbooks")}
    <div class="between" style="margin:8px 0 16px"><span class="kicker">${list.length} ${list.length === 1 ? "lookbook" : "lookbooks"}</span><button class="btn red small" data-act="newLookbook">+ New lookbook</button></div>
    ${list.length ? `<div class="grid">${list.map((l) => {
      const cover = (l.outfitIds || []).map((id) => byId("outfits", id)).find(Boolean);
      return `<a class="card" href="#/l/${l.id}">${cover ? `<img class="ph tall" src="${cover.thumb}" alt="">` : `<div class="ph tall placeholder">No outfits yet</div>`}
        <span class="it" style="font-size:20px;line-height:1.1">${esc(l.name)}</span>
        <span class="sub">${((n) => `${n} ${n === 1 ? "outfit" : "outfits"}`)((l.outfitIds || []).filter((id) => byId("outfits", id)).length)}</span></a>`;
    }).join("")}</div>` : `<div class="empty"><h2 class="it">No lookbooks yet</h2><p>Make one for a trip — like “Europe Trip” — and add your outfit photos.</p></div>`}`;
}

function viewLookbook(id) {
  const l = byId("lookbooks", id);
  if (!l) { app.innerHTML = backBar() + `<p class="muted">This lookbook was removed.</p>`; return; }
  const outs = (l.outfitIds || []).map((x) => byId("outfits", x)).filter(Boolean);
  const trip = l.tripId ? byId("trips", l.tripId) : null;
  app.innerHTML = `
    ${backBar("Lookbook", `<button class="link" data-act="lbEdit" style="padding:12px 8px">${ui.lbEdit ? "Done" : "Edit"}</button>`)}
    <h1 class="it" style="font-size:40px;margin:6px 0 4px;line-height:1.05">${esc(l.name)}</h1>
    <span class="kicker">${outs.length} ${outs.length === 1 ? "outfit" : "outfits"}${trip ? ` · <a href="#/t/${trip.id}" style="color:inherit">${esc(tripDates(trip))}</a>` : ""}</span>
    ${ui.lbEdit ? `<div class="actions"><button class="btn" data-act="renameLb" data-id="${id}">Rename</button><button class="btn" data-act="delLb" data-id="${id}">Delete lookbook</button></div>
      <p class="muted" style="font-size:13px">Tap an outfit to take it out of this lookbook.</p>`
    : `<div class="actions"><a class="btn" href="#/add/outfit?lb=${id}">Upload</a><a class="btn" href="#/build?lb=${id}">Build</a><button class="btn red" data-act="lbAddExisting" data-id="${id}">Add</button></div>`}
    <div style="margin-top:18px">${outs.length ? `<div class="grid">${outs.map((o) => ui.lbEdit
      ? `<button class="card" data-act="lbRemove" data-id="${id}" data-o="${o.id}"><img class="ph tall" src="${o.thumb}" alt="Remove outfit"><span class="sub" style="color:var(--red)">✕ Remove</span></button>`
      : outfitCard(o)).join("")}</div>` : `<div class="empty"><p>Upload outfit photos from the trip, or add outfits you already have.</p></div>`}</div>`;
}

/* ============ TRIPS ============ */
function tripCard(t) {
  const gs = garmentsOf(t.garmentIds);
  return `<a class="trip ${isPast(t) ? "past" : ""}" href="#/t/${t.id}">
    <div class="between"><span class="kicker" style="color:inherit;font-weight:600">${isPast(t) ? "Past trip" : "Upcoming · Suitcase"}</span><span style="font-size:12px">${esc(tripDates(t))}</span></div>
    <h2>${esc(t.name)}</h2>
    <div class="thumbs">${gs.slice(0, 4).map((g) => `<img src="${g.thumb}" alt="">`).join("")}${gs.length > 4 ? `<span style="font-size:13px;margin-left:4px">+${gs.length - 4}</span>` : ""}${gs.length ? "" : `<span style="font-size:13px">Nothing packed yet</span>`}</div>
    <div class="foot"><span>${gs.length} ${gs.length === 1 ? "piece" : "pieces"} packed</span><span>Open →</span></div></a>`;
}
function viewTrips() {
  const up = data.trips.filter((t) => !isPast(t)).sort((a, b) => (a.start || "9").localeCompare(b.start || "9"));
  const past = data.trips.filter(isPast).sort((a, b) => (b.start || "").localeCompare(a.start || ""));
  app.innerHTML = `${pageTitle("Travel", "Suitcase")}
    <div class="between" style="margin:8px 0 16px"><span class="kicker">Plan what you're packing</span><button class="btn red small" data-act="newTrip">+ New trip</button></div>
    ${data.trips.length ? "" : `<div class="empty"><h2 class="it">No trips yet</h2><p>Going to New York? Make a trip and pick the pieces you're bringing.</p></div>`}
    <div class="stack" style="gap:14px">${up.map(tripCard).join("")}</div>
    ${past.length ? `<div class="section-h"><span class="kicker red">Past trips</span></div><div class="stack" style="gap:14px">${past.map(tripCard).join("")}</div>` : ""}`;
}
function viewTrip(id) {
  const t = byId("trips", id);
  if (!t) { app.innerHTML = backBar() + `<p class="muted">This trip was removed.</p>`; return; }
  const gs = garmentsOf(t.garmentIds);
  const lb = t.lookbookId ? byId("lookbooks", t.lookbookId) : null;
  const byType = {};
  gs.forEach((g) => (byType[g.tags?.type?.[0] || "Other"] ||= []).push(g));
  app.innerHTML = `
    ${backBar(esc(tripDates(t)), `<button class="link" data-act="editTrip" data-id="${id}" style="padding:12px 8px">Edit</button>`)}
    <h1 class="it" style="font-size:44px;margin:6px 0 4px;line-height:1">${esc(t.name)}</h1>
    <span class="kicker">${gs.length} ${gs.length === 1 ? "piece" : "pieces"} packed</span>
    <div class="actions"><button class="btn red" data-act="packTrip" data-id="${id}">Add pieces</button><a class="btn" href="#/build?trip=${id}">Build outfit</a></div>
    ${lb ? `<a class="btn block" style="margin-top:10px" href="#/l/${lb.id}">Open “${esc(lb.name)}” lookbook</a>`
         : `<button class="btn block" style="margin-top:10px" data-act="tripToLb" data-id="${id}">Turn into a lookbook</button>`}
    ${gs.length ? Object.entries(byType).sort().map(([type, list]) => `
      <div class="section-h"><span class="kicker red">${esc(type)}</span><span class="kicker">${list.length}</span></div>
      <div class="grid three">${list.map(garmentCard).join("")}</div>`).join("")
    : `<div class="empty" style="margin-top:18px"><p>Nothing packed yet.</p></div>`}`;
}

/* ============ actions ============ */
const ACT = {
  back: () => (history.length > 1 ? history.back() : go("#/")),
  addMenu: () => openSheet(`
    <h2 class="it">Add</h2>
    <button class="menu-item" data-to="#/add/garment"><strong>A garment</strong><span>Photo of a piece laid flat — cleaned up on white</span></button>
    <button class="menu-item" data-to="#/add/outfit"><strong>An outfit photo</strong><span>A picture of you wearing a look</span></button>
    <button class="menu-item" data-to="#/build"><strong>Build an outfit</strong><span>Put pieces from your closet together on one board</span></button>`,
    (p, close) => p.addEventListener("click", (e) => { const b = e.target.closest("[data-to]"); if (b) { close(); go(b.dataset.to); } })),
  closetFilter: (d) => { ui.closetFilter = d.v; render(); },
  outfitFilter: (d) => { ui.outfitFilter = d.v; render(); },
  tagAdd: (d) => { if (!ui.tags.includes(d.tag)) ui.tags.push(d.tag); ui.query = ""; render(); },
  tagRemove: (d) => { ui.tags = ui.tags.filter((t) => t !== d.tag); render(); },
  tagClear: () => { ui.tags = []; render(); },
  tagJump: (d) => { ui.tags = [d.tag]; ui.query = ""; ui.closetFilter = "all"; go("#/"); },
  favG: (d) => { const g = byId("garments", d.id); store.update("garments", d.id, { favorite: !g.favorite }); },
  favO: (d) => { const o = byId("outfits", d.id); store.update("outfits", d.id, { favorite: !o.favorite }); },
  toTrip: async (d) => {
    const trips = data.trips.filter((t) => !isPast(t));
    const res = await openSheet(`
      <h2 class="it">Add to suitcase</h2>
      ${trips.map((t) => { const on = (t.garmentIds || []).includes(d.id); return `<button class="menu-item" data-t="${t.id}"><strong>${on ? "✓ " : ""}${esc(t.name)}</strong><span>${esc(tripDates(t))} · ${on ? "Packed — tap to unpack" : "Tap to pack"}</span></button>`; }).join("")}
      <button class="btn block" data-new>+ New trip</button>`, (p, close) => {
      p.addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) close(b.dataset.t); if (e.target.closest("[data-new]")) close("__new"); });
    });
    if (!res) return;
    let tid = res;
    if (res === "__new") { tid = await createTrip(); if (!tid) return; }
    const t = byId("trips", tid); const ids = t?.garmentIds || [];
    const on = ids.includes(d.id);
    store.update("trips", tid, { garmentIds: on ? ids.filter((x) => x !== d.id) : [...ids, d.id] });
    toast(on ? `Unpacked from ${t?.name || "trip"}` : `Packed for ${t?.name || "your trip"}`);
  },
  tagOutfit: async (d) => { const o = byId("outfits", d.id); const ids = await pickGarments("Pieces in this outfit", o.garmentIds || []); if (ids) store.update("outfits", d.id, { garmentIds: ids }); },
  toLookbook: async (d) => {
    const res = await openSheet(`<h2 class="it">Add to lookbook</h2>
      ${newest(data.lookbooks).map((l) => { const on = (l.outfitIds || []).includes(d.id); return `<button class="menu-item" data-l="${l.id}"><strong>${on ? "✓ " : ""}${esc(l.name)}</strong><span>${on ? "Included — tap to remove" : "Tap to add"}</span></button>`; }).join("")}
      <button class="btn block" data-new>+ New lookbook</button>`, (p, close) => {
      p.addEventListener("click", (e) => { const b = e.target.closest("[data-l]"); if (b) close(b.dataset.l); if (e.target.closest("[data-new]")) close("__new"); });
    });
    if (!res) return;
    let lid = res;
    if (res === "__new") { lid = await createLookbook(); if (!lid) return; }
    const l = byId("lookbooks", lid); const ids = l?.outfitIds || [];
    store.update("lookbooks", lid, { outfitIds: ids.includes(d.id) ? ids.filter((x) => x !== d.id) : [...ids, d.id] });
  },
  renameOutfit: async (d) => { const o = byId("outfits", d.id); const v = await ask("Name this outfit", [{ name: "name", label: "Name", value: o.name }]); if (v) store.update("outfits", d.id, { name: v.name.trim() }); },
  delOutfit: (d) => {
    if (!confirm("Delete this outfit?")) return;
    store.remove("outfits", d.id); store.removePhoto(d.id);
    data.lookbooks.filter((l) => (l.outfitIds || []).includes(d.id)).forEach((l) => store.update("lookbooks", l.id, { outfitIds: l.outfitIds.filter((x) => x !== d.id) }));
    toast("Deleted"); go("#/outfits");
  },
  newLookbook: async () => { const id = await createLookbook(); if (id) go(`#/l/${id}`); },
  lbEdit: () => { ui.lbEdit = !ui.lbEdit; render(); },
  renameLb: async (d) => { const l = byId("lookbooks", d.id); const v = await ask("Rename lookbook", [{ name: "name", label: "Name", value: l.name, required: true }]); if (v?.name.trim()) store.update("lookbooks", d.id, { name: v.name.trim() }); },
  delLb: (d) => {
    if (!confirm("Delete this lookbook? Your outfits stay in Outfits.")) return;
    store.remove("lookbooks", d.id);
    data.trips.filter((t) => t.lookbookId === d.id).forEach((t) => store.update("trips", t.id, { lookbookId: null }));
    ui.lbEdit = false; go("#/lookbooks");
  },
  lbRemove: (d) => { const l = byId("lookbooks", d.id); store.update("lookbooks", d.id, { outfitIds: l.outfitIds.filter((x) => x !== d.o) }); },
  lbAddExisting: async (d) => { const l = byId("lookbooks", d.id); const ids = await pickOutfits("Outfits in this lookbook", l.outfitIds || []); if (ids) store.update("lookbooks", d.id, { outfitIds: ids }); },
  newTrip: async () => { const id = await createTrip(); if (id) go(`#/t/${id}`); },
  editTrip: async (d) => {
    const t = byId("trips", d.id);
    const v = await openSheet(`<h2 class="it">Edit trip</h2>
      <form class="stack" id="tf">
        <div class="field"><label for="tn">Trip name</label><input id="tn" name="name" value="${esc(t.name)}" required></div>
        <div class="row"><div class="field" style="flex:1"><label for="ts">From</label><input id="ts" name="start" type="date" value="${esc(t.start || "")}"></div>
        <div class="field" style="flex:1"><label for="te">To</label><input id="te" name="end" type="date" value="${esc(t.end || "")}"></div></div>
        <div class="actions"><button type="button" class="btn" data-del>Delete trip</button><button class="btn red">Save</button></div>
      </form>`, (p, close) => {
      $("#tf", p).onsubmit = (e) => { e.preventDefault(); close(Object.fromEntries(new FormData(e.target))); };
      $("[data-del]", p).onclick = () => close("__del");
    });
    if (v === "__del") { if (confirm("Delete this trip? Your pieces stay in your closet.")) { store.remove("trips", d.id); go("#/trips"); } return; }
    if (v) store.update("trips", d.id, { name: v.name.trim() || t.name, start: v.start, end: v.end });
  },
  packTrip: async (d) => { const t = byId("trips", d.id); const ids = await pickGarments(`Packing for ${t.name}`, t.garmentIds || []); if (ids) store.update("trips", d.id, { garmentIds: ids }); },
  tripToLb: async (d) => {
    const t = byId("trips", d.id);
    const lid = await store.add("lookbooks", { name: t.name, outfitIds: [], tripId: t.id, createdAt: now() });
    store.update("trips", d.id, { lookbookId: lid });
    toast("Lookbook created — add your outfit photos"); go(`#/l/${lid}`);
  },
  settings: () => openSheet(`
    <h2 class="it">Settings</h2>
    <p class="muted" style="margin:0">${isDemo ? "Demo mode: data is saved on this device only." : "Signed in — your closet syncs between your phone and laptop."}</p>
    <button class="menu-item" data-x="export"><strong>Download a backup</strong><span>Every piece, outfit and photo in one file</span></button>
    ${isDemo ? "" : `<button class="menu-item" data-x="out"><strong>Sign out</strong><span>You'll need your email and password to get back in</span></button>`}`,
    (p, close) => p.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-x]"); if (!b) return;
      close();
      if (b.dataset.x === "out") store.signOut();
      if (b.dataset.x === "export") exportBackup();
    })),
};

async function createLookbook() {
  const v = await ask("New lookbook", [{ name: "name", label: "Name", value: "", required: true }], "Create");
  if (!v?.name.trim()) return null;
  return store.add("lookbooks", { name: v.name.trim(), outfitIds: [], createdAt: now() });
}
async function createTrip() {
  const v = await ask("New trip", [
    { name: "name", label: "Where to?", value: "", required: true },
    { name: "start", label: "From", type: "date" },
    { name: "end", label: "To", type: "date" },
  ], "Create");
  if (!v?.name.trim()) return null;
  return store.add("trips", { name: v.name.trim(), start: v.start, end: v.end || v.start, garmentIds: [], createdAt: now() });
}
async function exportBackup() {
  toast("Preparing backup…");
  const photos = {};
  for (const c of ["garments", "outfits"]) for (const x of data[c]) photos[x.id] = await photo(x.id);
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...data, photos })], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `closet-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
}

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || !ACT[el.dataset.act]) return;
  e.preventDefault();
  ACT[el.dataset.act](el.dataset, el);
});

/* ============ router ============ */
function render(fresh) {
  const [path, qs] = (location.hash.slice(1) || "/").split("?");
  const p = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  const tab = { "": "closet", g: "closet", outfits: "outfits", o: "outfits", build: "outfits", lookbooks: "lookbooks", l: "lookbooks", trips: "trips", t: "trips", add: p[1] === "garment" ? "closet" : "outfits" }[p[0] || ""];
  $$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  if (p[0] !== "l") ui.lbEdit = false;
  ui.form = false;
  if (!p.length) viewCloset();
  else if (p[0] === "g" && p[2] === "edit") viewGarmentForm(p[1]);
  else if (p[0] === "g") viewGarment(p[1]);
  else if (p[0] === "add" && p[1] === "garment") viewGarmentForm();
  else if (p[0] === "add" && p[1] === "outfit") viewOutfitForm(params);
  else if (p[0] === "outfits") viewOutfits();
  else if (p[0] === "o") viewOutfit(p[1]);
  else if (p[0] === "build") viewBuilder(p[1], params);
  else if (p[0] === "lookbooks") viewLookbooks();
  else if (p[0] === "l") viewLookbook(p[1]);
  else if (p[0] === "trips") viewTrips();
  else if (p[0] === "t") viewTrip(p[1]);
  else viewCloset();
  hydratePhotos(app);
  if (fresh) window.scrollTo(0, 0);
}

function showLogin(signIn) {
  app.innerHTML = `<form class="login" id="lf">
    <div class="masthead"><h1>CLOSET<span class="dot">.</span></h1></div>
    <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required></div>
    <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>
    <button class="btn red block">Sign in</button><p class="err" id="lerr" role="alert"></p></form>`;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault(); $("#lerr").textContent = "";
    try { await signIn($("#em").value.trim(), $("#pw").value); }
    catch { $("#lerr").textContent = "That email or password didn't work."; }
  };
}

async function start() {
  app.innerHTML = `<div class="login"><div class="masthead"><h1>CLOSET<span class="dot">.</span></h1></div></div>`;
  try { await store.init(showLogin); }
  catch (e) { console.error(e); app.innerHTML = `<div class="login"><h2 class="it">Couldn't connect</h2><p class="muted">Check your internet connection and the settings in config.js, then reload.</p></div>`; return; }
  $("#tabs").hidden = false;
  for (const c of COLLECTIONS) store.subscribe(c, (docs) => {
    data[c] = docs;
    if (!ui.form && !sheetClose) render();
  });
  window.addEventListener("hashchange", () => { sheetClose?.(null); render(true); });
  render(true);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
