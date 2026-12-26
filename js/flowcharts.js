{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = p => p + Math.random().toString(36).slice(2, 9);
const TYPES = { chain: "Room chain", hub: "Large maze", start: "Start", finish: "Finish", note: "Note" };
// W is also .node's width in css/flowcharts.css: a multiple of GRID, so a block's middle is on the arrows' grid.
const GRID = 20, W = 240;
// The booths' own colours, from the picture of the phone boxes.
const BOOTHS = [["Teal", "#2eb6b5"], ["Pale sky", "#86c2df"], ["Sky", "#60aed2"], ["Azure", "#318fcb"], ["Navy", "#0d5093"], ["Plum", "#51324d"]];
const HEX = /^#[0-9a-f]{6}$/i;
const IDOK = /^[A-Za-z0-9_-]{1,40}$/;   // a block or arrow id the store keeps (ID in netlify/functions/flowcharts.js)

// ---- state
let maps = {}, mapId = null, map = null;   // map = {title, nodes:[], edges:[]}
let sel = new Set(), selEdge = null;
let view = { x: 60, y: 40, z: 1 };
let undo = [], redo = [], lastRev = null, saveT = 0, dirty = false, busy = false;
const stage = $("stage"), world = $("world"), nodesEl = $("nodes"), wg = $("wg"), side = $("side");

// ---- storage: the site's database (netlify/functions/flowcharts.js), signed in
// as the Warren that frames this page. Each save sends the whole map with the
// rev it was opened at; a save from somewhere else in between gets a 409 and
// the map is reloaded rather than overwritten.
const LS = "warrenFlowcharts";
const URL_ = "/.netlify/functions/flowcharts";
const host = (() => { try { return window.parent !== window && typeof window.parent.AdminToken === "function" ? window.parent : null; } catch (e) { return null; } })();
const token = () => { try { return host.AdminToken() || ""; } catch (e) { return ""; } };
/* A view-only account looks and changes nothing (18 Dec 2026, the bug scan):
   its changes were refused and then held the map open, so it couldn't switch
   to another. Who that is, the Warren says, as it does for its own panels
   (canWrite in js/admin-recent.js); the server's 403 is the real guard. */
let viewOnly = false;
function canEdit() {
  let r = "";
  try { r = typeof host.AdminRole === "function" ? String(host.AdminRole() || "") : ""; } catch (e) {}
  if (r) return r === "owner" || r === "admin";
  try { return !host.document.body.classList.contains("is-viewer"); } catch (e) { return true; }
}
function roleSeen() {
  const was = viewOnly; viewOnly = !!host && !canEdit();
  if (was === viewOnly) return;
  document.body.classList.toggle("view-only", viewOnly);
  document.querySelectorAll("[data-add],#newMap,#arrange").forEach(b => { b.disabled = viewOnly; });
  btns(); panel();
  if (map && !dirty && !saving) setSaved("Saved");
}
// As js/api.js _write does it: the token in x-admin-token, the error's words from the answer.
async function call(method, q, body, tok) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), method === "GET" ? 15000 : 20000);
  try {
    const res = await fetch(URL_ + (q || ""), { method, signal: ctl.signal, headers: { "Content-Type": "application/json", "x-admin-token": tok ?? token() }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || "Request failed: " + res.status); e.status = res.status; throw e; }
    return data;
  } catch (e) {
    if (e.name === "AbortError") { const x = new Error("The site took too long to answer"); x.status = 0; throw x; }
    throw e;
  } finally { clearTimeout(t); }
}
/* One save at a time, and always of the map that is open (16 Dec 2026, the
   bug scan): switching maps while a save was on its way used to let the
   queued retry save the NEW map, and the last edits to the old one were
   lost. Switching, New map and Delete now wait for the save (see leave). */
let saving = null;      // the save on its way (a promise), else null
let sendingBody = null; // what that save carries, for pagehide
let authWait = "";      // the token a save was refused with (signed out)
let authTimer = 0;
let refused = null;     // { status, message } of a save the store won't take however often it is sent
let lost = [];          // the saves since the last good one whose answer never came (they may have been kept)

// The list keeps titles and revs only; a map's blocks are read when it is opened.
const meta = m => ({ id: m.id, title: m.title || "Untitled map", rev: m.rev || null, updatedAt: m.updatedAt || "", updatedBy: m.updatedBy || "" });
function setSaved(t) { $("saved").textContent = viewOnly && t === "Saved" ? "View only" : t; }
function save() {
  if (!map || viewOnly) return;
  dirty = true; setSaved("Saving…"); retries = 0;
  clearTimeout(saveT);
  saveT = setTimeout(flush, 600);
}
function bodyOf(id) { return { id, title: map.title, nodes: map.nodes, edges: map.edges, _baseRev: (maps[id] && maps[id].rev) || null }; }
async function flush() {
  clearTimeout(saveT);
  await saved();
  if (!map || !dirty) return;
  if (authWait && token() === authWait) return;   // still signed out: watchAuth saves once signed back in
  const mine = saving = sendSave().catch(e => console.warn(e));
  try { await mine; } finally { if (saving === mine) { saving = null; sendingBody = null; } }
}
// Waits for whatever save is on its way (and any that follows it).
async function saved() { while (saving) await saving; }
/* What a map says, as the store keeps it (shape in netlify/functions/flowcharts.js),
   to tell whether the stored one is the one that was sent. */
function contentOf(m) {
  const s = v => String(v ?? "").replace(/\r\n?/g, "\n"), ids = new Set(m.nodes.map(n => n.id));
  return JSON.stringify([s(m.title).trim() || "Untitled map",
    m.nodes.map(n => [n.id, n.type, n.x, n.y, s(n.name), s(n.rooms), s(n.teleIn), s(n.teleOut), !!n.checked, s(n.notes), (n.color || "").toLowerCase()]),
    m.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => [e.id, e.from, e.to, s(e.label), e.via || []])]);
}
/* A 409 after a save whose answer was lost (18 Dec 2026, the bug scan): that
   save may be the very one in the way, and the map was reloaded over the edits
   made since. Only when the stored map is exactly one that was sent, one rev on
   from what it was sent over, is it ours. True: carry on from its rev. False:
   someone else's. Throws when it couldn't be read. */
async function wasOurs(id) {
  const mine = lost.filter(l => l.id === id);
  if (!mine.length) return false;
  let m;
  try { m = await fetchMap(id); } catch (e) { if (e.status === 404) return false; throw e; }
  if (id !== mapId || !Array.isArray(m.nodes) || !Array.isArray(m.edges)) return false;
  const now = contentOf(m);
  if (!mine.some(l => m.rev === l.rev + 1 && l.text === now)) return false;
  maps[id] = meta(m); lastRev = m.rev; lost = [];
  return true;
}
async function sendSave() {
  const id = mapId, body = bodyOf(id), tok = token(), text = contentOf(body);
  dirty = false; sendingBody = body; refused = null;
  try {
    const got = await call("PUT", "", body, tok);
    authWait = ""; lost = []; retries = 0;
    maps[id] = meta(got);
    if (id === mapId) lastRev = got.rev;
    if (!dirty) setSaved("Saved");
  } catch (e) {
    if (e.status === 409) {
      let ours;
      try { ours = await wasOurs(id); } catch (er) { retryLater(); return; }
      if (ours) return sendSave();
      lost = [];
      setSaved("Changed somewhere else, so reloaded");
      saving = null; sendingBody = null;   // pull's own open mustn't wait on this save
      await pull(true);
    } else if (e.status === 401) {
      /* The session ran out (16 Dec 2026, the bug scan): only small text
         said so, and after signing back in the map wasn't saved until the
         next change. Now the Warren's own sign-in box comes up, and the
         edits are sent as soon as there is a new session. */
      dirty = true; authWait = tok;
      setSaved("Signed out: sign in again and this map saves itself");
      try { if (host && typeof host.AdminLockOut === "function" && token() === tok) host.AdminLockOut(); } catch (er) {}
      watchAuth();
    } else if (e.status === 403) {
      dirty = true; refused = { status: 403, message: e.message || "This account can't change maps" }; setSaved(refused.message);
    } else if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
      /* Too many blocks or arrows, say: the store's own words, and no retry
         until the next change (18 Dec 2026, the bug scan). It used to say
         "Not saved, retrying…" for ever. */
      dirty = true; refused = { status: e.status, message: "Not saved. " + e.message }; setSaved(refused.message);
    } else {
      if (e.status !== 429) lost.push({ id, rev: body._baseRev || 0, text });
      if (lost.length > 20) lost.shift();
      retryLater();
    }
  }
}
/* Backs off, 3 seconds and then twice as long each time up to a minute (26 Dec
   2026, the second scan): a store that is struggling was asked every 3 for as
   long as it took. An edit, or leaving the map, saves at once and starts the
   wait again. It goes on while the page is hidden: someone else saving this map
   before these edits land would replace them, so the sooner they go the better. */
let retries = 0;
function retryLater() {
  dirty = true; setSaved("Not saved, retrying…");
  clearTimeout(saveT); saveT = setTimeout(flush, Math.min(60000, 3000 * 2 ** retries++));
}
function watchAuth() {
  if (authTimer) return;
  authTimer = setInterval(() => {
    const t = token();
    if (!authWait) { clearInterval(authTimer); authTimer = 0; return; }
    if (t && t !== authWait) { authWait = ""; clearInterval(authTimer); authTimer = 0; if (dirty) { setSaved("Saving…"); flush(); } }
  }, 1500);
}
/* Leaving with a save still waiting or on its way. A keepalive request is
   refused above 64KB, so a big map's last edits were lost when the Warren's
   tab closed within 0.6s of them (16 Dec 2026, the bug scan). Hiding the page
   or this section now saves straight away (see shown), and as the page goes
   the edits are also kept in this browser; the next opening sends them if the
   map hasn't changed since. */
const STASH = LS + ".unsaved";
function stashPut(body) {
  try {
    const all = JSON.parse(localStorage.getItem(STASH) || "{}") || {};
    all[body.id] = { ...body, at: Date.now() };
    localStorage.setItem(STASH, JSON.stringify(all));
  } catch (e) {}
}
addEventListener("pagehide", () => {
  if (!map || !host) return;
  const body = dirty ? bodyOf(mapId) : sendingBody;
  if (!body || (refused && refused.status === 403)) return;
  stashPut(body);
  try {
    const text = JSON.stringify(body);
    if (new TextEncoder().encode(text).length < 63000) fetch(URL_, { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json", "x-admin-token": token() }, body: text }).catch(() => {});
  } catch (e) {}
});
// At the next opening: edits kept as a page went, sent if the map is still as they found it.
async function sendStashed() {
  if (viewOnly) return;
  let all;
  try { all = JSON.parse(localStorage.getItem(STASH) || "null"); } catch (e) { all = null; }
  if (!all || typeof all !== "object") return;
  try { localStorage.removeItem(STASH); } catch (e) {}
  const keep = {};
  for (const id of Object.keys(all)) {
    const b = all[id];
    if (!b || b.id !== id || !IDOK.test(id) || !(Date.now() - b.at < 7 * 864e5)) continue;
    const now = maps[id], base = b._baseRev || null;
    if (base ? !(now && now.rev === base) : !!now) continue;   // saved after all, changed since, or gone
    try { const got = await call("PUT", "", { id, title: b.title, nodes: b.nodes, edges: b.edges, _baseRev: base }); maps[id] = meta(got); }
    catch (e) {
      /* Not sent (19 Dec 2026, the bug scan: only a 401 was kept, so one
         dropped connection lost the edits). Anything but a refusal goes back,
         and openMap opens the map on these edits, to save as any others. */
      if (![400, 403, 404, 409, 413].includes(e.status)) keep[id] = b;
    }
  }
  if (Object.keys(keep).length) try { localStorage.setItem(STASH, JSON.stringify(keep)); } catch (e) {}
}
// The kept edits for a map about to be opened, if it is still as they found it; taken out of the keeping.
function takeStashed(id, rev) {
  if (viewOnly) return null;
  try {
    const all = JSON.parse(localStorage.getItem(STASH) || "null");
    const b = all && all[id];
    if (!b) return null;
    delete all[id];
    if (Object.keys(all).length) localStorage.setItem(STASH, JSON.stringify(all)); else localStorage.removeItem(STASH);
    return b.id === id && b._baseRev === rev && Date.now() - b.at < 7 * 864e5 ? b : null;
  } catch (e) { return null; }
}

// ---- undo
function snap() { return JSON.stringify({ nodes: map.nodes, edges: map.edges }); }
function remember() { undo.push(snap()); if (undo.length > 200) undo.shift(); redo = []; btns(); }
function restore(s) { const o = JSON.parse(s); map.nodes = o.nodes; map.edges = o.edges; sel.clear(); selEdge = null; render(); save(); }
function doUndo() { if (viewOnly || !undo.length) return; redo.push(snap()); restore(undo.pop()); btns(); }
function doRedo() { if (viewOnly || !redo.length) return; undo.push(snap()); restore(redo.pop()); btns(); }
function btns() { $("undo").disabled = viewOnly || !undo.length; $("redo").disabled = viewOnly || !redo.length; }

// ---- graph facts
const nodeById = id => map.nodes.find(n => n.id === id);
// Which blocks have a way in and a way out, read once per drawing rather than once per block.
let linkIn = new Set(), linkOut = new Set();
function linkSets() {
  linkIn = new Set(); linkOut = new Set();
  if (map) for (const e of map.edges) { linkIn.add(e.to); linkOut.add(e.from); }
}
function looseOf(n) {
  if (n.type === "note") return [];
  const inn = linkIn.has(n.id), out = linkOut.has(n.id);
  const w = [];
  if (!inn && n.type !== "start") w.push("No way in");
  if (!out && n.type !== "finish") w.push("No exit");
  return w;
}

// ---- drawing
function applyView() { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; stage.style.backgroundSize = `${GRID * view.z}px ${GRID * view.z}px`; stage.style.backgroundPosition = `${view.x}px ${view.y}px`; }
function nodeHtml(n) {
  if (n.type === "note") return `<div class="n">${esc(n.notes || n.name || "Note")}</div>`;
  const w = looseOf(n);
  const tele = [n.teleIn ? "in " + n.teleIn : "", n.teleOut ? "out " + n.teleOut : ""].filter(Boolean).join(" · ");
  const chips = [
    ...w.map(t => `<span class="chip warn">${esc(t)}</span>`),
    n.type === "chain" ? `<span class="chip tick${n.checked ? " okc" : ""}" data-check title="${n.checked ? "Click to mark as not checked" : "Click once you've checked it in game"}"><i></i>${n.checked ? "Checked" : "Not checked"}</span>` : ""
  ].join("");
  return `<div class="k">${esc(TYPES[n.type] || "")}${n.rooms ? " · rooms " + esc(n.rooms) : ""}</div>
    <div class="t">${esc(n.name || "Untitled")}</div>
    ${tele ? `<div class="r">Teleport ${esc(tele)}</div>` : ""}
    ${n.notes ? `<div class="n">${esc(n.notes)}</div>` : ""}
    ${chips ? `<div class="chips">${chips}</div>` : ""}
    <div class="h right" data-h title="Drag to link, or drop on empty space to add the next block">+</div>
    <div class="h bottom" data-h title="Drag to link, or drop on empty space to add the next block">+</div>`;
}
function cls(n) {
  if (n.type === "note") return "note";
  if (n.type === "start" || n.type === "finish") return n.type;
  if (n.type === "hub") return looseOf(n).length ? "loose" : "hub";
  return looseOf(n).length ? "loose" : "ok";
}
let hlIds = new Set();
// Each block's element by its id, kept by render (a querySelector per block per arrow was most of a big map's routing).
const els = new Map();
function render() {
  linkSets();
  if (!map) { nodesEl.innerHTML = ""; els.clear(); wg.innerHTML = ""; wiresHtml = ""; panel(); return; }
  const have = new Map([...nodesEl.children].map(el => [el.dataset.id, el]));
  els.clear();
  for (const n of map.nodes) {
    let el = have.get(n.id);
    if (!el) { el = document.createElement("div"); el.dataset.id = n.id; nodesEl.appendChild(el); }
    have.delete(n.id); els.set(n.id, el);
    el.className = "node " + cls(n) + (sel.has(n.id) ? " on" : "") + (hlIds.has(n.id) ? " hl" : "");
    el.style.left = n.x + "px"; el.style.top = n.y + "px";
    el.style.borderColor = n.color || "";
    el.style.background = n.color ? `color-mix(in srgb, ${n.color} 26%, var(--bg))` : "";
    const h = nodeHtml(n);
    if (el._h !== h) { el.innerHTML = h; el._h = h; el._tall = 0; }
  }
  have.forEach(el => el.remove());
  /* Heights in whole steps of the grid (18 Dec 2026), so an arrow can meet the
     middle of a side exactly. All read, then all set: one layout, not one a block. */
  const grow = [...els.values()].filter(el => !el._tall);
  grow.forEach(el => { el.style.minHeight = ""; });
  grow.map(el => el.offsetHeight).forEach((h, k) => { if (h) { grow[k]._tall = Math.ceil(h / GRID) * GRID; grow[k].style.minHeight = grow[k]._tall + "px"; } });
  wires();
  $("empty").style.display = map.nodes.length ? "none" : "flex";
  if (!map.nodes.length) $("empty").innerHTML = `<div><b>An empty map</b>Press <b style="display:inline;font-size:inherit">+ Room chain</b>, or double-click the canvas, to add your first block.</div>`;
  panel();
}
function box(id, node) {
  const n = node || nodeById(id), el = els.get(id);
  return { x: n.x, y: n.y, w: W, h: el && el.isConnected ? el.offsetHeight : 80 };
}
function route(a, b) {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = bc.x - ac.x, dy = bc.y - ac.y;
  let p1, p2, c1, c2;
  if (Math.abs(dy) * 1.4 >= Math.abs(dx) || Math.abs(dx) < (a.w + b.w) / 2 + 20) {
    const down = dy >= 0;
    p1 = { x: ac.x, y: down ? a.y + a.h : a.y }; p2 = { x: bc.x, y: down ? b.y - 4 : b.y + b.h + 4 };
    const k = Math.max(40, Math.abs(p2.y - p1.y) / 2) * (down ? 1 : -1);
    c1 = { x: p1.x, y: p1.y + k }; c2 = { x: p2.x, y: p2.y - k };
  } else {
    const right = dx >= 0;
    p1 = { x: right ? a.x + a.w : a.x, y: ac.y }; p2 = { x: right ? b.x - 4 : b.x + b.w + 4, y: bc.y };
    const k = Math.max(40, Math.abs(p2.x - p1.x) / 2) * (right ? 1 : -1);
    c1 = { x: p1.x + k, y: p1.y }; c2 = { x: p2.x - k, y: p2.y };
  }
  const d = `M${p1.x} ${p1.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`;
  const mid = { x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8, y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8 };
  return { d, mid };
}
// ---- arrow router: square paths on a 10px grid that go around blocks (with a margin),
// keep off each other's lines, and turn as little as they can.
/* Since 18 Dec 2026 (the owner's): an arrow leaves and arrives at the middle
   of a block's edge, only ever one of its four. Arrows into the same edge run
   into one line and share it to the arrowhead; arrows out of the same edge
   share their first stretch and branch off. A line is only shared where every
   arrow on it goes to (or comes from) the same block, so it can always be
   read. An arrow may also have a `via`: up to MAX_VIA points it was dragged
   through, which its route always passes (a point a block now covers is left
   out until the block moves off it). */
const RG = 10, RM = 14, BEND = 90, OVER = 400, CROSS = 25, NEAR = 6, OPP = 450, MAX_VIA = 12;
/* A line of its own (18 Dec 2026, the bug scan): an arrow could branch off one
   line and run straight into another, and so lie wholly on the two, or lose
   its last free stretch to arrows laid after it. Each now keeps OWN px that
   nobody shares: less costs SHORT a px, none at all HIDDEN, and a line already
   laid lends only what it can spare. A price and not a ban, so two blocks with
   no other way between them still get their arrow. */
const OWN = 60, SHORT = 5, HIDDEN = 3000, STUB = 20;
/* Big maps (16 Dec 2026, the bug scan): every keystroke and every frame of a
   drag routed every arrow from scratch, with fresh grids each time; a map of
   300 blocks and 600 arrows took about 150ms a keystroke and 200ms a frame.
   Now the grids are kept and reused, a change that leaves every block where
   it was and the same size draws the arrows it already had, and on a map
   whose full route is slow only the arrows that need it are routed again:
   those to or from a block that moved or changed size, new ones, and any
   whose line now runs through a block. A small map (full route under
   FULL_MS) is still routed whole on every change, as it always was. */
const FULL_MS = 25, DRAG_MS = 12;
const RT = { cap: 0 };          // the grids, grown when a map needs more
let routes = new Map();          // arrow id -> { sig, cells (grid points, world x,y pairs), start, end, own, P }
let fullMs = 0;                  // how long the open map's last full route took
const viaKey = e => (e.via && e.via.length ? e.via.join(";") : "");
const sigOf = (a, b, e) => `${a.x},${a.y},${a.h}|${b.x},${b.y},${b.h}|${viaKey(e)}`;
// Whether a point is inside a block or its margin, where no arrow can go.
const coveredBy = (bx, x, y) => { for (const b of bx.values()) if (x > b.x - RM && x < b.x + b.w + RM && y > b.y - RM && y < b.y + b.h + RM) return true; return false; };
/* The lines the arrows may run on, RG apart. A map over MAX_CELLS of them (some
   6,000 x 6,000px) used to get no routes at all, only loose curves (18 Dec
   2026, the bug scan); it now gets fewer lines: every block's middles and
   margins, every dragged point and every corner of the arrows kept as they
   are, with the rest near px apart by the blocks and far px apart elsewhere.
   xs, ys: each line's place; xi, yi: the line at each RG step, or -1. */
const MAX_CELLS = 400000, SPARSE = [[20, 20], [20, 80], [20, 320], [40, 320], [40, 1280], [80, 5120], [0, 20480]];
function gridLines(edges, bx, base, ox, oy, fc, fr) {
  if (!(fc > 0 && fr > 0) || fc > 250000 || fr > 250000) return null;
  const pack = (on, o) => { const at = [], ix = new Int32Array(on.length).fill(-1); on.forEach((v, k) => { if (v) { ix[k] = at.length; at.push(o + k * RG); } }); return [at, ix]; };
  const done = (X, Y) => { const [xs, xi] = pack(X, ox), [ys, yi] = pack(Y, oy); return { xs, ys, xi, yi }; };
  if (fc * fr <= MAX_CELLS) return done(new Uint8Array(fc).fill(1), new Uint8Array(fr).fill(1));
  const every = (on, o, gap, a, b) => { for (let k = Math.max(0, Math.ceil((Math.ceil(a / gap) * gap - o) / RG)); k < on.length && o + k * RG <= b; k += gap / RG) on[k] = 1; };
  const some = on => { let n = 0; for (const v of on) n += v; return n; };
  for (const kept of base && base.size ? [true, false] : [false]) for (const margins of [true, false]) {
    const X0 = new Uint8Array(fc), Y0 = new Uint8Array(fr);
    const x = v => { X0[Math.round((v - ox) / RG)] = 1; }, y = v => { Y0[Math.round((v - oy) / RG)] = 1; };
    X0[0] = X0[fc - 1] = Y0[0] = Y0[fr - 1] = 1;
    bx.forEach(b => {
      x(b.x + b.w / 2); y(b.y + b.h / 2);
      if (margins) { X0[Math.floor((b.x - RM - ox) / RG)] = X0[Math.ceil((b.x + b.w + RM - ox) / RG)] = 1; Y0[Math.floor((b.y - RM - oy) / RG)] = Y0[Math.ceil((b.y + b.h + RM - oy) / RG)] = 1; }
    });
    for (const e of edges) {
      for (const v of e.via || []) { x(v[0]); y(v[1]); }
      const old = kept && base.get(e.id);
      if (old) for (let k = 1; k < old.P.length - 1; k++) { x(old.P[k].x); y(old.P[k].y); }
    }
    if (some(X0) * some(Y0) > MAX_CELLS) continue;
    // A quarter of the most first: those arrows are long, and each is searched for over the whole map.
    for (const most of [MAX_CELLS / 4, MAX_CELLS]) for (const [near, far] of SPARSE) {
      const X = X0.slice(), Y = Y0.slice();
      every(X, ox, far, ox, Infinity); every(Y, oy, far, oy, Infinity);
      if (near) bx.forEach(b => { every(X, ox, near, b.x - 60, b.x + b.w + 60); every(Y, oy, near, b.y - 60, b.y + b.h + 60); });
      if (some(X) * some(Y) <= most) return done(X, Y);
    }
  }
  return null;
}
/* edges: the live arrows; bx: block id -> box. base: the routes to keep where
   they still fit (null routes everything); budget: ms, after which the rest
   keep their old line or a plain curve (a drag's frame). Returns
   { P: id -> points, cache: id -> route } or null (a map too big to grid). */
function routeAll(edges, bx, base, budget) {
  const t0 = performance.now();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  bx.forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  for (const e of edges) for (const [x, y] of e.via || []) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const ox = Math.floor((x0 - 120) / RG) * RG, oy = Math.floor((y0 - 120) / RG) * RG;
  const lines = gridLines(edges, bx, base, ox, oy, Math.ceil((x1 + 120 - ox) / RG) + 1, Math.ceil((y1 + 120 - oy) / RG) + 1);
  if (!lines) return null;
  const { xs, ys, xi, yi } = lines, C = xs.length, R = ys.length, N = C * R;
  // The last line at or before an RG step, and the first at or past it.
  const lineTo = (ix, k) => { while (k >= 0 && ix[k] < 0) k--; return k < 0 ? -1 : ix[k]; };
  const lineFrom = (ix, k) => { while (k < ix.length && ix[k] < 0) k++; return k < ix.length ? ix[k] : Infinity; };
  if (RT.cap < N) {
    RT.cap = N; RT.blocked = new Uint8Array(N); RT.useH = new Uint8Array(N); RT.useV = new Uint8Array(N);
    RT.segF = new Int32Array(N * 2); RT.segT = new Int32Array(N * 2); RT.segN = new Uint16Array(N * 2);
    RT.g = new Float64Array(N * 4); RT.from = new Int32Array(N * 4); RT.seen = new Uint32Array(N * 4); RT.stamp = 0;
  } else { RT.blocked.fill(0); RT.useH.fill(0); RT.useV.fill(0); RT.segF.fill(0); RT.segT.fill(0); RT.segN.fill(0); }
  // segF and segT: for each step between two grid points, the one block its arrows come from or go to (-1: several); segN: how many there are.
  const { blocked, useH, useV, segF, segT, segN, g, from, seen } = RT;
  bx.forEach(b => {
    const i0 = lineFrom(xi, Math.max(0, Math.floor((b.x - RM - ox) / RG) + 1)), i1 = lineTo(xi, Math.min(xi.length - 1, Math.ceil((b.x + b.w + RM - ox) / RG) - 1));
    const j0 = lineFrom(yi, Math.max(0, Math.floor((b.y - RM - oy) / RG) + 1)), j1 = lineTo(yi, Math.min(yi.length - 1, Math.ceil((b.y + b.h + RM - oy) / RG) - 1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[j * C + i] = 1;
  });
  const num = new Map(); let nn = 0; bx.forEach((b, id) => num.set(id, ++nn));
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];   // 0 right, 1 down, 2 left, 3 up
  const STEP = [1, C, -1, -C];
  const dirOf = (p, q) => (q === p + 1 ? 0 : q === p + C ? 1 : q === p - 1 ? 2 : 3);
  const gap = (p, q) => Math.abs(xs[q % C] - xs[p % C]) + Math.abs(ys[(q / C) | 0] - ys[(p / C) | 0]);   // px between two grid points
  const segOf = (p, q) => Math.min(p, q) * 2 + (Math.abs(q - p) === 1 ? 0 : 1);
  const portUse = new Map();                     // "block|edge" -> "out", "in" or "both"
  const outOf = new Map(), into = new Map();     // block id -> the routes already laid from / to it
  // The middle of each of a block's four edges: the grid point just outside its margin, and the edge itself.
  function ports(id, b, way) {
    const il = lineTo(xi, Math.floor((b.x - RM - ox) / RG)), ir = lineFrom(xi, Math.ceil((b.x + b.w + RM - ox) / RG));
    const jt = lineTo(yi, Math.floor((b.y - RM - oy) / RG)), jb = lineFrom(yi, Math.ceil((b.y + b.h + RM - oy) / RG));
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, ic = xi[Math.round((cx - ox) / RG)], jc = yi[Math.round((cy - oy) / RG)];
    return [{ i: ir, j: jc, d: 0, sx: b.x + b.w, sy: cy }, { i: ic, j: jb, d: 1, sx: cx, sy: b.y + b.h }, { i: il, j: jc, d: 2, sx: b.x, sy: cy }, { i: ic, j: jt, d: 3, sx: cx, sy: b.y }]
      .filter(p => p.i >= 0 && p.j >= 0 && p.i < C && p.j < R && !blocked[p.j * C + p.i])
      .map(p => { const u = portUse.get(id + "|" + p.d), cell = p.j * C + p.i; return { ...p, cell, free: u ? 0 : STUB, cost: (u && u !== way ? OPP : 0) + (!u && (useH[cell] || useV[cell]) ? CROSS : 0) }; });
  }
  // The longest stretch a laid route has to itself: from cell lo to cell hi.
  function alone(Q) {
    const c = Q.cells, at = Q.at; let lo = 0, hi = 0, a = 0;
    for (let k = 1; k < c.length; k++) { if (segN[segOf(c[k - 1], c[k])] > 1) a = k; else if (at[k] - at[a] > at[hi] - at[lo]) { lo = a; hi = k; } }
    return { lo, hi };
  }
  const price = own => (own >= OWN ? 0 : own > 0 ? (OWN - own) * SHORT : HIDDEN);
  let stamp = RT.stamp;
  /* One stretch: from the seeds ({ s: grid point * 4 + direction, cost, cells
     so far, start, own, free: px it has to itself so far }) to the block's ports and its arrows' lines, or to
     one grid point (`stop`), where the best way in from each side is returned
     so the next stretch can turn as little as possible. */
  function stretch(seeds, goal, stop) {
    stamp = RT.stamp = (RT.stamp + 1) >>> 0;
    if (!stamp) { seen.fill(0); stamp = RT.stamp = 1; }
    // a binary heap in two flat arrays (kept between searches)
    let hn = 0; const hf = RT.hf || (RT.hf = []), hs = RT.hs || (RT.hs = []);
    const push = (f, s) => { let k = hn++; while (k) { const p = (k - 1) >> 1; if (hf[p] <= f) break; hf[k] = hf[p]; hs[k] = hs[p]; k = p; } hf[k] = f; hs[k] = s; };
    let popF = 0, popS = 0;
    const pop = () => { popF = hf[0]; popS = hs[0]; hn--; if (hn) { const f = hf[hn], s = hs[hn]; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k, mf = f; if (l < hn && hf[l] < mf) { m = l; mf = hf[l]; } if (r < hn && hf[r] < mf) m = r; if (m === k) break; hf[k] = hf[m]; hs[k] = hs[m]; k = m; } hf[k] = f; hs[k] = s; } };
    let tx0, tx1, ty0, ty1;
    if (goal) { const b = goal.b; tx0 = b.x - RM; tx1 = b.x + b.w + RM; ty0 = b.y - RM; ty1 = b.y + b.h + RM; }
    else { tx0 = tx1 = xs[stop % C]; ty0 = ty1 = ys[(stop / C) | 0]; }
    const hh = p => { const x = xs[p % C], y = ys[(p / C) | 0]; return Math.max(0, tx0 - x, x - tx1) + Math.max(0, ty0 - y, y - ty1); };
    const set = (s, v, f) => { if (seen[s] !== stamp || v < g[s]) { seen[s] = stamp; g[s] = v; from[s] = f; push(v + hh((s / 4) | 0), s); return true; } return false; };
    const root = new Map();
    for (const q of seeds) if (set(q.s, q.cost, -1)) root.set(q.s, q);
    // The px of its own an arrow has had by the time it gets to s, up to OWN.
    const ownTo = (s, l) => { let r = s; while (l < OWN && from[r] >= 0) { const p = (r / 4) | 0, u = (from[r] / 4) | 0; if (!segN[segOf(u, p)]) l += gap(u, p); r = from[r]; } return l >= OWN ? OWN : Math.min(OWN, l + root.get(r).free); };
    const goals = goal ? goal.ports : new Map(), joins = goal ? goal.joins : new Map();
    const found = [];
    let best = null, bestCost = Infinity;
    while (hn) {
      pop(); const f = popF, s = popS;
      if (f >= bestCost) break;
      if (found.length && f > found[0].cost + 3 * BEND) break;
      if (seen[s] === stamp && f - hh((s / 4) | 0) > g[s] + 1e-9) continue;
      const p = (s / 4) | 0, d = s & 3;
      if (!goal && p === stop) { if (!found.some(x => x.s === s)) { found.push({ s, cost: g[s] }); if (found.length === 4) break; } continue; }
      const t = goals.get(p);
      if (t && d !== t.d) { let c = g[s] + t.cost + (d === (t.d + 2) % 4 ? 0 : BEND); if (c < bestCost && (c += price(ownTo(s, t.free))) < bestCost) { bestCost = c; best = { s, end: t }; } }
      if (from[s] === -1) { const jn = joins.get(p); if (jn) for (const o of jn) if (d !== (o.d + 2) % 4) { let c = g[s] + o.rem + (d === o.d ? 0 : BEND); if (c < bestCost && (c += price(ownTo(s, 0))) < bestCost) { bestCost = c; best = { s, join: o }; } } }
      const i = p % C, j = (p / C) | 0;
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (d + 2) % 4) continue;
        const ni = i + DX[nd], nj = j + DY[nd];
        if (ni < 0 || nj < 0 || ni >= C || nj >= R) continue;
        const q = p + STEP[nd];
        if (blocked[q]) continue;
        const far = nd === 0 ? xs[ni] - xs[i] : nd === 2 ? xs[i] - xs[ni] : nd === 1 ? ys[nj] - ys[j] : ys[j] - ys[nj];
        const step = g[s] + far + (nd !== d ? BEND : 0);
        // Running into a line that already goes to the same block: the rest of the way is that line's.
        const jn = joins.get(q);
        if (jn && !segF[segOf(p, q)]) for (const o of jn) if (nd !== (o.d + 2) % 4) { let c = step + o.rem + (nd === o.d ? 0 : BEND); if (c < bestCost && (c += price(ownTo(s, far))) < bestCost) { bestCost = c; best = { s, q, join: o }; } }
        const horiz = nd % 2 === 0, same = horiz ? useH[q] : useV[q], other = horiz ? useV[q] : useH[q];
        let c = step + (same ? OVER * Math.min(4, far / RG) : 0) + (other ? CROSS : 0);
        // keep a little air between neighbouring lines
        const side1 = horiz ? q - C : q - 1, side2 = horiz ? q + C : q + 1;
        if ((horiz ? useH[side1] || useH[side2] : useV[side1] || useV[side2])) c += NEAR;
        set(q * 4 + nd, c, s);
      }
    }
    const trace = s => { const back = []; let r = s; for (; from[r] >= 0; r = from[r]) back.push((r / 4) | 0); const q = root.get(r); return { cells: q.cells.concat(back.reverse()), start: q.start, own: q.own }; };
    if (!goal) return found.map(x => ({ s: x.s, cost: x.cost, free: ownTo(x.s, 0), ...trace(x.s) }));
    if (!best) return null;
    const r = trace(best.s);
    if (best.q != null) r.cells.push(best.q);
    r.own1 = r.cells.length - 1;
    if (best.join) { const { Q, k } = best.join; r.cells = r.cells.concat(Q.cells.slice(k + 1)); r.end = Q.end; }
    else r.end = best.end;
    return r;
  }
  function search(e, a, b) {
    const A = num.get(e.from), B = num.get(e.to);
    // Out: from the four edges, or branching off a line that already leaves this block.
    let seeds = ports(e.from, a, "out").map(p => ({ s: p.cell * 4 + p.d, cost: p.cost, cells: [p.cell], start: p, own: 0, free: p.free }));
    for (const Q of outOf.get(e.from) || []) {
      const { lo, hi } = alone(Q);
      for (let k = 1; k < Q.cells.length - 1; k++) {
        if (segF[segOf(Q.cells[k - 1], Q.cells[k])] !== A || (k > lo && Q.at[hi] - Q.at[k] < OWN)) break;
        seeds.push({ s: Q.cells[k] * 4 + dirOf(Q.cells[k - 1], Q.cells[k]), cost: Q.at[k], cells: Q.cells.slice(0, k + 1), start: Q.start, own: k, free: 0 });
      }
    }
    if (!seeds.length) return null;
    for (const [x, y] of e.via || []) {
      const i = xi[Math.round((x - ox) / RG)], j = yi[Math.round((y - oy) / RG)], cell = j * C + i;
      if (blocked[cell]) continue;
      const on = stretch(seeds, null, cell);
      if (on.length) seeds = on;
    }
    // In: to the four edges, or into a line that already arrives at this block.
    const gp = ports(e.to, b, "in"), goals = new Map(gp.map(p => [p.cell, p])), joins = new Map();
    for (const Q of into.get(e.to) || []) {
      const m = Q.cells.length - 1, { lo, hi } = alone(Q);
      for (let k = m; k >= 1; k--) {
        if (k < m && (segT[segOf(Q.cells[k], Q.cells[k + 1])] !== B || (k < hi && Q.at[k] - Q.at[lo] < OWN))) break;
        const o = { Q, k, rem: Q.at[m] - Q.at[k], d: k === m ? (Q.end.d + 2) % 4 : dirOf(Q.cells[k], Q.cells[k + 1]) };
        const l = joins.get(Q.cells[k]); if (l) { if (!l.some(v => v.d === o.d)) l.push(o); } else joins.set(Q.cells[k], [o]);
      }
    }
    return stretch(seeds, { b, ports: goals, joins }, null);
  }
  // Puts a route on the grids, for the ones after it to keep off, join or branch from.
  function lay(e, Q) {
    const c = Q.cells, A = num.get(e.from), B = num.get(e.to);
    Q.at = [0];   // px along it to each of its grid points
    for (let k = 1; k < c.length; k++) {
      Q.at.push(Q.at[k - 1] + gap(c[k - 1], c[k]));
      const h = Math.abs(c[k] - c[k - 1]) === 1, u = h ? useH : useV, s = segOf(c[k - 1], c[k]);
      u[c[k - 1]] = u[c[k]] = 1; segN[s]++;
      segF[s] = segF[s] && segF[s] !== A ? -1 : A; segT[s] = segT[s] && segT[s] !== B ? -1 : B;
    }
    (Q.start.d % 2 ? useV : useH)[c[0]] = 1; (Q.end.d % 2 ? useV : useH)[c[c.length - 1]] = 1;
    for (const [id, d, way] of [[e.from, Q.start.d, "out"], [e.to, Q.end.d, "in"]]) { const k = id + "|" + d, u = portUse.get(k); portUse.set(k, u && u !== way ? "both" : way); }
    const add = (m, id) => { const l = m.get(id); if (l) l.push(Q); else m.set(id, [Q]); };
    add(outOf, e.from); add(into, e.to);
  }
  const out = new Map(), cache = new Map(), todo = [], laid = new Map();
  // Routes kept from base: same ends, every grid point still on the grid and clear of every block.
  for (const e of edges) {
    const a = bx.get(e.from), b = bx.get(e.to), sig = sigOf(a, b, e), old = base && base.get(e.id);
    let cells = null;
    if (old && old.sig === sig) {
      cells = [];
      for (let k = 0; k < old.cells.length; k += 2) {
        const u = (old.cells[k] - ox) / RG, v = (old.cells[k + 1] - oy) / RG;
        if (u < 0 || v < 0 || u >= xi.length || v >= yi.length) { cells = null; break; }
        const i = xi[u], j = yi[v];
        if (i < 0 || j < 0) continue;   // between two lines of a big map's grid
        if (blocked[j * C + i]) { cells = null; break; }
        cells.push(j * C + i);
      }
    }
    if (cells) { const Q = { cells, start: old.start, end: old.end }; lay(e, Q); laid.set(e, Q); out.set(e.id, old.P); cache.set(e.id, old); }
    else todo.push({ e, a, b, sig, len: Math.abs(a.x - b.x) + Math.abs(a.y - b.y), old: old && old.sig === sig ? old : null });
  }
  // Those dragged into place first, then the shortest; in a drag's frame, the moved ones before any they now cross.
  const hand = t => (t.e.via && t.e.via.length ? 0 : 1);
  todo.sort((u, v) => (budget != null ? (u.old ? 1 : 0) - (v.old ? 1 : 0) : 0) || hand(u) - hand(v) || u.len - v.len);
  for (const { e, a, b, sig, old } of todo) {
    if (budget != null && performance.now() - t0 > budget) { if (old) out.set(e.id, old.P); continue; }
    const r = search(e, a, b);
    if (r) { lay(e, r); keep(e, sig, r); }
  }
  /* The few still left with nothing of their own, on a crowded map: each is
     taken off and routed once more, now that the others are down. */
  if (budget == null) for (const [e, Q] of [...laid]) {
    const c = Q.cells, { lo, hi } = alone(Q);
    if (hi > lo || c.length < 4) continue;
    for (let k = 1; k < c.length; k++) segN[segOf(c[k - 1], c[k])]--;
    for (const l of [outOf.get(e.from), into.get(e.to)]) l.splice(l.indexOf(Q), 1);
    const a = bx.get(e.from), b = bx.get(e.to), r = search(e, a, b);
    lay(e, r || Q);
    if (r) keep(e, sigOf(a, b, e), r);
  }
  return { P: out, cache };
  function keep(e, sig, r) {
    laid.set(e, r);
    const xy = p => ({ x: xs[p % C], y: ys[(p / C) | 0] });
    const cells = [];
    for (const p of r.cells) {
      const q = xy(p);   // every RG px along the line, however far apart the grid's lines are
      for (let n = cells.length, x = cells[n - 2], y = cells[n - 1]; n && Math.abs(q.x - x) + Math.abs(q.y - y) > RG;) cells.push(x += Math.sign(q.x - x) * RG, y += Math.sign(q.y - y) * RG);
      cells.push(q.x, q.y);
    }
    const end = { x: r.end.sx, y: r.end.sy };
    if (r.end.d === 0) end.x += 3; else if (r.end.d === 2) end.x -= 3; else if (r.end.d === 1) end.y += 3; else end.y -= 3;
    const first = { x: r.start.sx, y: r.start.sy };
    const P = corners([first, ...r.cells.map(xy), end]);
    // The label goes on the stretch that is this arrow's alone.
    const own = r.cells.slice(r.own, r.own1 + 1).map(xy);
    if (!r.own) own.unshift(first);
    if (r.own1 === r.cells.length - 1) own.push(end);
    P.mid = midOf(own.length > 1 ? corners(own) : P);
    out.set(e.id, P);
    cache.set(e.id, { sig, cells, start: r.start, end: r.end, P });
  }
}
// A line's corners only: the points along a straight run left out.
function corners(raw) {
  const P = [raw[0]];
  for (let k = 1; k < raw.length - 1; k++) {
    const u = P[P.length - 1], v = raw[k], w = raw[k + 1];
    if ((u.x === v.x && v.x === w.x) || (u.y === v.y && v.y === w.y)) continue;
    P.push(v);
  }
  P.push(raw[raw.length - 1]);
  return P;
}
// The middle of the longest straight run, for the label.
function midOf(P) {
  let mid = P[0], best = -1;
  for (let k = 1; k < P.length; k++) { const l = Math.hypot(P[k].x - P[k - 1].x, P[k].y - P[k - 1].y); if (l > best) { best = l; mid = { x: (P[k].x + P[k - 1].x) / 2, y: (P[k].y + P[k - 1].y) / 2 }; } }
  return mid;
}
function pathOf(P) {
  let d = `M${P[0].x} ${P[0].y}`;
  for (let k = 1; k < P.length - 1; k++) {
    const u = P[k - 1], v = P[k], w = P[k + 1];
    const r = Math.min(10, Math.hypot(v.x - u.x, v.y - u.y) / 2, Math.hypot(w.x - v.x, w.y - v.y) / 2);
    const a = { x: v.x + Math.sign(u.x - v.x) * r, y: v.y + Math.sign(u.y - v.y) * r }, b = { x: v.x + Math.sign(w.x - v.x) * r, y: v.y + Math.sign(w.y - v.y) * r };
    d += `L${a.x} ${a.y}Q${v.x} ${v.y} ${b.x} ${b.y}`;
  }
  const z = P[P.length - 1];
  d += `L${z.x} ${z.y}`;
  return { d, mid: P.mid || midOf(P) };
}

/* DRAGGING AN ARROW'S LINE (18 Dec 2026, the owner's). Where it is taken hold
   of becomes a point the arrow passes through, snapped to the grid, and to
   the middle of either block when close. Points already on the straight run
   that was grabbed give way to the new one, so the whole run moves. */
function bendStart(e, at) {
  const r = routes.get(e.id), P = (routedNow && routedNow.get(e.id)) || null, via = (e.via || []).map(v => v.slice());
  if (!r || !P) return { before: via, after: [] };
  // the run under the pointer
  let k0 = 1, best = Infinity;
  for (let k = 1; k < P.length; k++) {
    const u = P[k - 1], v = P[k], x = Math.max(Math.min(u.x, v.x), Math.min(Math.max(u.x, v.x), at.x)), y = Math.max(Math.min(u.y, v.y), Math.min(Math.max(u.y, v.y), at.y));
    const l = Math.hypot(at.x - x, at.y - y); if (l < best - 1e-6) { best = l; k0 = k; }
  }
  const u = P[k0 - 1], v = P[k0];
  // where each point, and the pointer, come along the line
  const near = (x, y, i0) => { let b = Infinity, at_ = i0; for (let i = i0; i < r.cells.length; i += 2) { const l = Math.abs(r.cells[i] - x) + Math.abs(r.cells[i + 1] - y); if (l < b) { b = l; at_ = i; } } return [at_, b]; };
  const grab = near(at.x, at.y, 0)[0], before = [], after = [];
  let i = 0;
  for (const p of via) {
    const [n, off] = near(p[0], p[1], i);
    if (off < 1) {
      i = n;
      if (p[0] >= Math.min(u.x, v.x) && p[0] <= Math.max(u.x, v.x) && p[1] >= Math.min(u.y, v.y) && p[1] <= Math.max(u.y, v.y)) continue;
    }
    (i < grab ? before : after).push(p);
  }
  return { before, after };
}
function bendTo(d, p) {
  const e = map.edges.find(x => x.id === d.id); if (!e) return false;
  const bx = new Map(map.nodes.map(n => [n.id, box(n.id, n)])), ends = [bx.get(e.from), bx.get(e.to)].filter(Boolean);
  let x = Math.round(p.x / RG) * RG, y = Math.round(p.y / RG) * RG;
  for (const b of ends) { const cx = b.x + b.w / 2, cy = b.y + b.h / 2; if (Math.abs(p.x - cx) <= 12) x = cx; if (Math.abs(p.y - cy) <= 12) y = cy; }
  if (coveredBy(bx, x, y)) return false;   // over a block: stays where it last fitted
  const via = [...d.before, [x, y], ...d.after];
  if (via.length > MAX_VIA || String(via) === String(e.via || [])) return false;
  e.via = via;
  return true;
}
let wireQueued = false;
function wires() {
  if (drag && (drag.kind === "move" || drag.kind === "bend")) { if (!wireQueued) { wireQueued = true; requestAnimationFrame(() => { wireQueued = false; drawWires(); }); } return; }
  drawWires();
}
let geoKey = "", routedNow = null, wiresHtml = "";
// A new map (or Auto-arrange) starts its arrows afresh.
function resetRoutes() { routes = new Map(); fullMs = 0; geoKey = ""; routedNow = null; }
function drawWires() {
  if (!map) return;
  const bx = new Map(map.nodes.map(n => [n.id, box(n.id, n)]));
  const live = map.edges.filter(e => bx.has(e.from) && bx.has(e.to) && e.from !== e.to);
  const key = map.nodes.map(n => { const b = bx.get(n.id); return `${n.id},${b.x},${b.y},${b.h}`; }).join(";") + "|" + live.map(e => `${e.id},${e.from},${e.to},${viaKey(e)}`).join(";");
  const dragging = !!(drag && (drag.kind === "move" || drag.kind === "bend") && drag.moved);
  if (key !== geoKey) {
    let res = null;
    const full = !routes.size || fullMs < FULL_MS;
    try {
      const t = performance.now();
      res = routeAll(live, bx, full ? null : routes, dragging && !full ? DRAG_MS : null);
      if (full && res) fullMs = performance.now() - t;
    } catch (er) { console.warn(er); }
    routedNow = res ? res.P : null;
    // A drag's frames route from where the arrows were before it, and its drop from there too.
    if (dragging) geoKey = "";
    else { routes = res ? res.cache : new Map(); geoKey = key; }
  }
  // Only the arrows whose drawing changed are touched (one innerHTML of 600 arrows was most of a drag's frame).
  if (!wiresHtml) { wg.innerHTML = ""; wgEls.clear(); wiresHtml = "drawn"; }
  const left = new Set(wgEls.keys());
  let prev = null;
  // The selected arrow last, so its colour shows on a stretch it shares.
  const order = selEdge ? [...live.filter(e => e.id !== selEdge), ...live.filter(e => e.id === selEdge)] : live;
  for (const e of order) {
    const P = routedNow && routedNow.get(e.id);
    const r = P ? pathOf(P) : route(bx.get(e.from), bx.get(e.to));
    const inner = `<path class="w" d="${r.d}" marker-end="url(#ah)"/><path class="hit" d="${r.d}"/>${e.label ? `<text x="${r.mid.x}" y="${r.mid.y}" text-anchor="middle" dominant-baseline="central">${esc(e.label)}</text>` : ""}${selEdge === e.id ? (e.via || []).map((v, k) => `<circle class="via" data-v="${k}" cx="${v[0]}" cy="${v[1]}" r="6"><title>Drag to move, double-click to remove</title></circle>`).join("") : ""}`;
    const cl = selEdge === e.id ? "on" : "";
    let it = wgEls.get(e.id);
    if (!it) { const g = document.createElementNS("http://www.w3.org/2000/svg", "g"); g.dataset.e = e.id; it = { g, inner: null, cl: null }; wgEls.set(e.id, it); }
    left.delete(e.id);
    if (it.inner !== inner) { it.g.innerHTML = inner; it.inner = inner; }
    if (it.cl !== cl) { it.g.setAttribute("class", cl); it.cl = cl; }
    const want = prev ? prev.nextSibling : wg.firstChild;
    if (want !== it.g) wg.insertBefore(it.g, want);
    prev = it.g;
  }
  left.forEach(id => { wgEls.get(id).g.remove(); wgEls.delete(id); });
}
const wgEls = new Map();   // arrow id -> { g, inner, cl }

// ---- side panel
function field(label, key, n, kind) {
  const v = esc(n[key] ?? "");
  if (kind === "area") return `<label for="f-${key}">${label}</label><textarea id="f-${key}" data-k="${key}">${v}</textarea>`;
  return `<label for="f-${key}">${label}</label><input id="f-${key}" data-k="${key}" value="${v}" autocomplete="off">`;
}
function panel() {
  if (panelSkip) return;
  drawPanel();
  if (viewOnly) side.querySelectorAll("input,textarea,button:not([data-go],[data-edge],#copyMap)").forEach(el => { el.disabled = true; });
}
function drawPanel() {
  linkSets();
  if (!map) { side.innerHTML = `<h2>No map open</h2><p>Make a map with <b>New map</b>.</p>`; return; }
  const one = sel.size === 1 ? nodeById([...sel][0]) : null;
  if (one) {
    const n = one, w = looseOf(n);
    side.innerHTML = `<h2>${esc(TYPES[n.type])}</h2>
      <div class="seg" role="group" aria-label="Block type">${Object.keys(TYPES).map(t => `<button type="button" data-type="${t}" class="${n.type === t ? "on" : ""}">${t === "chain" ? "Chain" : t === "hub" ? "Large" : TYPES[t]}</button>`).join("")}</div>
      ${n.type === "chain" ? `<label class="tickrow"><input type="checkbox" id="f-checked" data-k="checked" ${n.checked ? "checked" : ""}>Checked in game</label>` : ""}
      ${n.type === "note" ? field("Note", "notes", n, "area") : `
      ${field("Name", "name", n)}
      ${field("Rooms", "rooms", n)}
      <div class="row"><div>${field("Teleport in", "teleIn", n)}</div><div>${field("Teleport out", "teleOut", n)}</div></div>
      ${field("Notes", "notes", n, "area")}`}
      ${w.length ? `<p><b style="color:var(--ink)">${esc(w.join(" and "))}.</b> Drag from its blue + to link it.</p>` : ""}
      <h3>Colour</h3>${colourPick(n.color || "")}
      <h3>Links</h3>${linksOf(n)}
      <div class="acts"><button type="button" id="dup">Duplicate</button><button type="button" class="bad" id="del">Delete block</button></div>`;
    return;
  }
  if (sel.size > 1) {
    const cs = [...new Set(map.nodes.filter(n => sel.has(n.id)).map(n => n.color || ""))];
    side.innerHTML = `<h2>${sel.size} blocks selected</h2><p>Drag any of them to move them together.</p>
      ${map.nodes.some(n => sel.has(n.id) && n.type === "chain") ? `<div class="acts"><button type="button" data-checkall="1">Mark as checked</button><button type="button" data-checkall="">Mark as not checked</button></div>` : ""}
      <h3>Colour</h3>${colourPick(cs.length === 1 ? cs[0] : null)}
      <div class="acts"><button type="button" id="alignRow">Line up in a row</button><button type="button" id="alignCol">Line up in a column</button><button type="button" id="dup">Duplicate</button><button type="button" class="bad" id="del">Delete ${sel.size} blocks</button></div>`;
    return;
  }
  if (selEdge) {
    const e = map.edges.find(x => x.id === selEdge);
    if (e) {
      side.innerHTML = `<h2>Link</h2><p>${esc(nodeById(e.from)?.name || "?")} → ${esc(nodeById(e.to)?.name || "?")}</p>
        <label for="f-label">Label</label><input id="f-label" value="${esc(e.label || "")}" placeholder="e.g. teleport 8" autocomplete="off">
        <p>Drag the arrow to move its route. Double-click a dot on it to take that bend out.</p>
        <div class="acts">${e.via && e.via.length ? `<button type="button" id="unbend">Reset route</button>` : ""}<button type="button" id="rev">Reverse</button><button type="button" class="bad" id="delE">Delete link</button></div>`;
      return;
    }
  }
  const loose = map.nodes.filter(n => looseOf(n).length);
  const chains = map.nodes.filter(n => n.type === "chain");
  side.innerHTML = `<h2>${esc(map.title)}</h2>
    <div class="stats"><div><b>${chains.length}</b><span>chains</span></div><div><b>${chains.filter(n => n.checked).length}</b><span>checked</span></div><div><b>${loose.length}</b><span>loose ends</span></div></div>
    <h3>Loose ends</h3>
    <div class="list">${loose.length ? loose.map(n => `<button type="button" data-go="${esc(n.id)}"><span>${esc(n.name || "Untitled")}</span><span>${esc(looseOf(n).join(", "))}</span></button>`).join("") : `<p>None: every block is linked in and out.</p>`}</div>
    <h3>Key</h3>
    <div class="key"><i style="border-color:var(--green);background:var(--greenf)"></i>Linked in and out
      <i style="border-color:var(--amber);background:var(--amberf)"></i>Loose end
      <i style="border-color:var(--grey);background:var(--greyf)"></i>Large maze
      <i style="border-color:var(--blue);background:var(--bluef);border-radius:9px"></i>Start or finish</div>
    <p>Pick a block and choose a colour under Colour to override these; loose ends still show their amber label.</p>
    <h3>How to</h3>
    <p><b style="color:var(--ink)">Add:</b> the + buttons above, or double-click the canvas.</p>
    <p><b style="color:var(--ink)">Link:</b> hover a block and drag its blue + onto another. Drop it on empty space to add the next block, already linked.</p>
    <p><b style="color:var(--ink)">Route:</b> drag an arrow to move its line. Arrows into the same edge merge by themselves.</p>
    <p><b style="color:var(--ink)">Check:</b> click “Not checked” on a room chain. Shift-drag over several to mark them together.</p>
    <p><b style="color:var(--ink)">Move:</b> drag blocks. Drag the canvas to pan, scroll to zoom, Shift-drag to select several.</p>
    <p><kbd>Delete</kbd> removes, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes, <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicates.</p>
    <div class="acts"><button type="button" id="renMap">Rename map</button><button type="button" id="copyMap">Copy as text</button><button type="button" id="importMap">Paste in</button><button type="button" class="bad" id="delMap">Delete map</button></div>`;
}
function linksOf(n) {
  const ins = map.edges.filter(e => e.to === n.id), outs = map.edges.filter(e => e.from === n.id);
  const li = (e, other, dir) => `<button type="button" data-edge="${esc(e.id)}"><span>${dir} ${esc(nodeById(other)?.name || "?")}</span><span>${esc(e.label || "")}</span></button>`;
  const rows = [...ins.map(e => li(e, e.from, "From")), ...outs.map(e => li(e, e.to, "To"))];
  return rows.length ? `<div class="list">${rows.join("")}</div>` : `<p>None yet.</p>`;
}

// panel events
let editing = null, fresh = false, panelSkip = false;
side.addEventListener("focusin", e => { if (e.target.matches("[data-k],#f-label,#colWheel,#colHex")) { editing = e.target.id; fresh = true; } });
side.addEventListener("focusout", () => { editing = null; });
side.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "colWheel" || t.id === "colHex") {
    let v = t.value.trim().toLowerCase(); if (v && v[0] !== "#") v = "#" + v;
    if (!HEX.test(v)) return;
    if (fresh) { remember(); fresh = false; }
    setColour(v);
    const other = $(t.id === "colWheel" ? "colHex" : "colWheel"); if (other) other.value = v;
    side.querySelectorAll(".sw button").forEach(x => x.classList.toggle("on", x.dataset.col === v));
    return;
  }
  if (fresh || t.type === "checkbox") { remember(); fresh = false; }
  if (t.id === "f-label") { const ed = map.edges.find(x => x.id === selEdge); if (ed) { ed.label = t.value.slice(0, 40); wires(); save(); } return; }
  const k = t.dataset.k; if (!k) return;
  const n = nodeById([...sel][0]); if (!n) return;
  // The store's own limits (cleanNode in netlify/functions/flowcharts.js): a teleport is 20, so a longer one came back cut.
  n[k] = t.type === "checkbox" ? t.checked : t.value.slice(0, k === "notes" ? 1000 : k === "teleIn" || k === "teleOut" ? 20 : 80);
  renderKeepPanel(); save();
});
side.addEventListener("change", e => { if (e.target.type === "checkbox") panel(); });
function renderKeepPanel() { panelSkip = true; render(); panelSkip = false; }
side.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.hasAttribute("data-col")) { remember(); setColour(b.dataset.col); panel(); return; }
  if (b.dataset.type) { remember(); const n = nodeById([...sel][0]); n.type = b.dataset.type; render(); save(); return; }
  if (b.hasAttribute("data-checkall")) { remember(); map.nodes.forEach(n => { if (sel.has(n.id) && n.type === "chain") n.checked = !!b.dataset.checkall; }); render(); save(); return; }
  if (b.dataset.go) { focusNode(b.dataset.go); return; }
  if (b.dataset.edge) { sel.clear(); selEdge = b.dataset.edge; render(); return; }
  const id = b.id;
  if (id === "del") delSel();
  else if (id === "dup") dupSel();
  else if (id === "alignRow" || id === "alignCol") {
    remember();
    const ns = map.nodes.filter(n => sel.has(n.id)).sort((a, b) => id === "alignRow" ? a.x - b.x : a.y - b.y);
    const x0 = ns[0].x, y0 = ns[0].y;
    ns.forEach((n, i) => { if (id === "alignRow") { n.y = y0; n.x = x0 + i * (W + 60); } else { n.x = x0; n.y = y0 + i * 160; } });
    render(); save();
  }
  else if (id === "rev") { const ed = map.edges.find(x => x.id === selEdge); if (!ed) return; remember(); [ed.from, ed.to] = [ed.to, ed.from]; if (ed.via) ed.via.reverse(); render(); save(); }
  else if (id === "unbend") { const ed = map.edges.find(x => x.id === selEdge); if (!ed) return; remember(); delete ed.via; render(); save(); }
  else if (id === "delE") { remember(); map.edges = map.edges.filter(x => x.id !== selEdge); selEdge = null; render(); save(); }
  else if (id === "renMap") ask("Rename map", `<input id="dlgIn" value="${esc(map.title)}" maxlength="60">`, "Rename", () => { const v = $("dlgIn").value.trim(); if (v) { map.title = v.slice(0, 60); if (maps[mapId]) maps[mapId].title = map.title; save(); fillMaps(); panel(); } });
  else if (id === "delMap") ask("Delete this map?", `<p>“${esc(map.title)}” and all its blocks go for good.</p>`, "Delete map", deleteMap, true);
  else if (id === "copyMap") copyText();
  else if (id === "importMap") ask("Paste in a map", `<p>Paste text copied with “Copy as text”. It replaces this map's blocks (Undo brings them back).</p><textarea id="dlgIn"></textarea>`, "Replace blocks", () => {
    try {
      const o = JSON.parse($("dlgIn").value); if (!o || !Array.isArray(o.nodes) || !Array.isArray(o.edges)) throw 0;
      /* Ids the store takes (16 Dec 2026, the bug scan): it keeps only ids of
         its own shape, once each, and silently left out any other block, and
         every arrow to it, on the next save. Others get new ids, arrows follow. */
      const ids = new Map(), seenIds = new Set();
      const nodes = o.nodes.map(clean).filter(Boolean).map(n => {
        const was = n.id;
        if (!IDOK.test(n.id) || seenIds.has(n.id)) n.id = uid("n");
        seenIds.add(n.id); if (!ids.has(was)) ids.set(was, n.id);
        return n;
      });
      const eids = new Set();
      const edges = o.edges.filter(x => x && x.from && x.to && ids.has(String(x.from)) && ids.has(String(x.to))).map(x => {
        let id = String(x.id || ""); if (!IDOK.test(id) || eids.has(id)) id = uid("e"); eids.add(id);
        return { id, from: ids.get(String(x.from)), to: ids.get(String(x.to)), label: String(x.label || "").slice(0, 40), ...viaOf(x) };
      });
      remember(); map.nodes = nodes; map.edges = edges; sel.clear(); resetRoutes(); render(); fit(); save();
    } catch (er) { setSaved("That text isn't a map"); }
  });
});

function colourPick(c) {
  const v = c && HEX.test(c) ? c.toLowerCase() : "";
  return `<div class="sw" role="group" aria-label="Colour">
    <button type="button" class="auto${c === "" ? " on" : ""}" data-col="" title="Colour by status: green linked, amber loose end">Auto</button>
    ${BOOTHS.map(([name, hex]) => `<button type="button" data-col="${hex}" title="${name}" aria-label="${name}" style="background:${hex}" class="${v === hex ? "on" : ""}"></button>`).join("")}
  </div>
  <div class="pick"><input type="color" id="colWheel" value="${v || "#318fcb"}" aria-label="Pick any colour"><input type="text" id="colHex" value="${v}" placeholder="#hex" maxlength="7" autocomplete="off" spellcheck="false" aria-label="Hex code"></div>`;
}
function setColour(c) {
  const ids = sel.size ? sel : null; if (!ids) return;
  map.nodes.forEach(n => { if (ids.has(n.id)) { if (c) n.color = c; else delete n.color; } });
  renderKeepPanel(); save();
}
// The points an arrow was dragged through, as the store keeps them (cleanVia in netlify/functions/flowcharts.js).
function viaOf(e) {
  const via = (Array.isArray(e.via) ? e.via : []).filter(v => Array.isArray(v) && Number.isFinite(+v[0]) && Number.isFinite(+v[1])).slice(0, MAX_VIA).map(v => [Math.round(v[0] / RG) * RG, Math.round(v[1] / RG) * RG]);
  return via.length ? { via } : {};
}
function clean(n) {
  if (!n || typeof n !== "object") return null;
  return { id: String(n.id || uid("n")), type: TYPES[n.type] ? n.type : "chain", x: snapv(+n.x || 0), y: snapv(+n.y || 0),
    name: String(n.name || "").slice(0, 80), rooms: String(n.rooms || "").slice(0, 80), teleIn: String(n.teleIn || "").slice(0, 20),
    teleOut: String(n.teleOut || "").slice(0, 20), checked: !!n.checked, notes: String(n.notes || "").slice(0, 1000),
    ...(HEX.test(n.color || "") ? { color: String(n.color).toLowerCase() } : {}) };
}
async function copyText() {
  try { await navigator.clipboard.writeText(JSON.stringify({ title: map.title, nodes: map.nodes, edges: map.edges })); setSaved("Copied"); }
  catch (e) { ask("Copy this text", `<textarea id="dlgIn" readonly>${esc(JSON.stringify({ title: map.title, nodes: map.nodes, edges: map.edges }))}</textarea>`, "Done", () => {}); }
}

// ---- dialog
/* Tab stays inside the box while it is up, and focus goes back to the button
   that opened it when it closes (16 Dec 2026, the bug scan). The side panel
   is often drawn afresh meanwhile, so the opener is found again by its id. */
let dlgOk = null, dlgFrom = null, dlgFromId = "";
function ask(title, body, okText, ok, bad) {
  if ($("dlg").hidden) { dlgFrom = document.activeElement; dlgFromId = (dlgFrom && dlgFrom.id) || ""; }
  $("dlgForm").innerHTML = `<h2 id="dlgTitle">${esc(title)}</h2>${body}<div class="acts"><button type="button" id="dlgNo">Cancel</button><button type="submit" class="${bad ? "bad" : "go"}">${esc(okText)}</button></div>`;
  dlgOk = ok; $("dlg").hidden = false;
  setTimeout(() => { if (!$("dlg").hidden) ($("dlgIn") || $("dlgForm").querySelector("[type=submit]")).focus(); }, 0);
}
function closeDlg() {
  $("dlg").hidden = true; dlgOk = null;
  const back = dlgFrom && dlgFrom.isConnected ? dlgFrom : dlgFromId ? $(dlgFromId) : null;
  dlgFrom = null; dlgFromId = "";
  if ($("dlg").hidden && back && typeof back.focus === "function" && !back.disabled) back.focus();
}
function dlgStops() { return [...$("dlgForm").querySelectorAll("input,textarea,select,button,[tabindex]")].filter(el => !el.disabled && el.tabIndex >= 0); }
$("dlgForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = dlgOk; dlgOk = null; $("dlg").hidden = true;
  f && f();
  // f may open another box (Copy as text's fallback); the opener is kept for that one.
  if ($("dlg").hidden) closeDlg();
});
$("dlgForm").addEventListener("click", e => { if (e.target.id === "dlgNo") closeDlg(); });
$("dlg").addEventListener("click", e => { if (e.target.id === "dlg") closeDlg(); });
document.addEventListener("focusin", e => { if (!$("dlg").hidden && !$("dlg").contains(e.target)) { const s = dlgStops(); if (s.length) s[0].focus(); } });

// ---- editing actions
function toWorld(cx, cy) { const r = stage.getBoundingClientRect(); return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z }; }
const snapv = v => Math.round(v / GRID) * GRID;
function addNode(type, at) {
  if (!map || viewOnly) return null;
  remember();
  let p = at;
  if (!p) { const r = stage.getBoundingClientRect(); p = toWorld(r.left + r.width / 2, r.top + r.height / 2); p.x -= W / 2; p.y -= 40;
    while (map.nodes.some(n => Math.abs(n.x - p.x) < 40 && Math.abs(n.y - p.y) < 40)) { p.x += 30; p.y += 30; } }
  const n = clean({ id: uid("n"), type, x: snapv(p.x), y: snapv(p.y), name: type === "chain" ? "" : type === "hub" ? "Large maze" : type === "note" ? "" : TYPES[type] });
  map.nodes.push(n);
  sel = new Set([n.id]); selEdge = null;
  render(); save();
  const f = $(type === "note" ? "f-notes" : "f-name"); if (f) { f.focus(); if (f.select) f.select(); }
  return n;
}
function delSel() {
  if (!sel.size || viewOnly) return;
  remember();
  map.nodes = map.nodes.filter(n => !sel.has(n.id));
  map.edges = map.edges.filter(e => !sel.has(e.from) && !sel.has(e.to));
  sel.clear(); render(); save();
}
function dupSel() {
  if (!sel.size || viewOnly) return;
  remember();
  const ids = new Map();
  const ns = map.nodes.filter(n => sel.has(n.id)).map(n => { const c = { ...n, id: uid("n"), x: n.x + 40, y: n.y + 40 }; ids.set(n.id, c.id); return c; });
  const es = map.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => ({ ...e, id: uid("e"), from: ids.get(e.from), to: ids.get(e.to), ...(e.via ? { via: e.via.map(v => [v[0] + 40, v[1] + 40]) } : {}) }));
  map.nodes.push(...ns); map.edges.push(...es);
  sel = new Set(ns.map(n => n.id)); render(); save();
}
function link(a, b) {
  if (a === b || map.edges.some(e => e.from === a && e.to === b)) return;
  map.edges.push({ id: uid("e"), from: a, to: b, label: "" });
}
function focusNode(id) {
  const n = nodeById(id); if (!n) return;
  const r = stage.getBoundingClientRect();
  view.z = Math.max(view.z, .8);
  view.x = r.width / 2 - (n.x + W / 2) * view.z; view.y = r.height / 2 - (n.y + 50) * view.z;
  applyView(); sel = new Set([id]); selEdge = null; render();
}
/* Nothing can be measured while the section is hidden (18 Dec 2026, the bug
   scan): a map that arrived then was fitted to no width, and its arrows went
   through blocks of no height. Both are done again once it can be seen. */
let fitMissed = false;
function measureAgain() {
  if (!map || !stage.clientWidth) return;
  if ([...els.values()].some(el => !el._tall)) renderKeepPanel();
  if (fitMissed) fit();
}
addEventListener("resize", measureAgain);
function fit() {
  fitMissed = !stage.clientWidth;
  if (fitMissed) return;
  if (!map || !map.nodes.length) { view = { x: 60, y: 40, z: 1 }; applyView(); return; }
  const r = stage.getBoundingClientRect();
  const bs = map.nodes.map(n => box(n.id, n));
  const x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y)), x1 = Math.max(...bs.map(b => b.x + b.w)), y1 = Math.max(...bs.map(b => b.y + b.h));
  const z = Math.min(1.2, Math.max(.2, Math.min((r.width - 60) / (x1 - x0 || 1), (r.height - 60) / (y1 - y0 || 1))));
  view = { z, x: (r.width - (x1 - x0) * z) / 2 - x0 * z, y: (r.height - (y1 - y0) * z) / 2 - y0 * z };
  applyView();
}
function zoomAt(f, cx, cy) {
  const r = stage.getBoundingClientRect();
  if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
  const z = Math.min(2.5, Math.max(.15, view.z * f)), k = z / view.z;
  view.x = cx - r.left - (cx - r.left - view.x) * k; view.y = cy - r.top - (cy - r.top - view.y) * k; view.z = z;
  applyView();
}
function arrange() {
  if (!map || !map.nodes.length || viewOnly) return;
  remember();
  const flow = map.nodes.filter(n => n.type !== "note" && map.edges.some(e => e.from === n.id || e.to === n.id));
  const loneNodes = map.nodes.filter(n => !flow.includes(n));
  const layer = new Map(flow.map(n => [n.id, 0]));
  for (let pass = 0; pass < flow.length; pass++) {
    let moved = false;
    for (const e of map.edges) if (layer.has(e.from) && layer.has(e.to) && layer.get(e.to) < layer.get(e.from) + 1 && layer.get(e.from) + 1 <= flow.length) {
      // a loop stops growing once it passes every block
      if (layer.get(e.from) + 1 < flow.length) { layer.set(e.to, layer.get(e.from) + 1); moved = true; }
    }
    if (!moved) break;
  }
  const tiers = [];
  flow.forEach(n => { const l = layer.get(n.id); (tiers[l] = tiers[l] || []).push(n); });
  // Each block sits under the middle of what leads into it, nudged right to clear its neighbours.
  const xs = new Map(), GAP = W + 60;
  tiers.forEach((t, i) => {
    if (!t) return;
    const want = n => {
      const ps = map.edges.filter(e => e.to === n.id && xs.has(e.from)).map(e => xs.get(e.from));
      return ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : null;
    };
    const items = t.map((n, j) => ({ n, w: want(n), j }));
    const free = items.filter(o => o.w === null);
    const fixed = items.filter(o => o.w !== null).sort((p, q) => p.w - q.w);
    let x = fixed.length ? Math.min(...fixed.map(o => o.w)) - free.length * GAP : -(t.length - 1) * GAP / 2;
    if (!fixed.length) free.sort((p, q) => p.n.x - q.n.x);
    const order = [...free, ...fixed];
    let prev = -Infinity;
    order.forEach(o => { const at = Math.max(o.w === null ? x : o.w, prev + GAP); o.n.x = snapv(at); o.n.y = i * 180; xs.set(o.n.id, o.n.x); prev = o.n.x; x = prev + GAP; });
  });
  const right = flow.length ? Math.max(...flow.map(n => n.x)) + W + 140 : 0;
  loneNodes.forEach((n, i) => { n.x = right; n.y = i * 160; });
  map.edges.forEach(e => { delete e.via; });   // dragged routes belonged to where the blocks were
  resetRoutes(); render(); fit(); save();
}

// The dragged arrows with both ends among these blocks, and their points: they move with the blocks.
const viasWithin = ids => map.edges.filter(e => e.via && ids.has(e.from) && ids.has(e.to)).map(e => [e, e.via]);

// ---- pointer handling
let drag = null;
/* Only the pointer that began a drag moves or ends it (18 Dec 2026, the bug
   scan): a second finger took the drag over, and what it had moved wasn't
   saved. A drag whose pointer is no longer held missed its end: finished here. */
stage.addEventListener("pointerdown", e => {
  if (!map || e.button > 0) return;
  if (e.target.closest("#zoom")) return;   // its buttons: holding the pointer here sent their clicks to the stage
  if (drag) {
    let held = false;
    try { held = drag.pid !== e.pointerId && stage.hasPointerCapture(drag.pid); } catch (er) {}
    if (held || !e.isPrimary) return;
    dropDrag();
  }
  dragStart(e);
  if (drag) drag.pid = e.pointerId;
});
function dragStart(e) {
  const h = e.target.closest("[data-h]"), nodeEl = e.target.closest(".node"), edgeG = e.target.closest("g[data-e]");
  try { stage.setPointerCapture(e.pointerId); } catch (er) {}
  if (h && nodeEl && !viewOnly) { drag = { kind: "link", from: nodeEl.dataset.id }; return; }
  if (nodeEl) {
    const id = nodeEl.dataset.id;
    if (e.shiftKey) { sel.has(id) ? sel.delete(id) : sel.add(id); selEdge = null; render(); drag = null; return; }
    if (!sel.has(id)) { sel = new Set([id]); selEdge = null; render(); }
    if (viewOnly) return;
    const start = toWorld(e.clientX, e.clientY);
    drag = { kind: "move", start, orig: map.nodes.filter(n => sel.has(n.id)).map(n => [n, n.x, n.y]), moved: false, vias: viasWithin(sel), check: e.target.closest("[data-check]") ? id : null };
    return;
  }
  if (edgeG) {
    const id = edgeG.dataset.e; sel.clear(); selEdge = id; render();
    if (viewOnly) return;
    drag = { kind: "bend", id, start: toWorld(e.clientX, e.clientY), moved: false };
    return;
  }
  if (e.shiftKey) { drag = { kind: "lasso", sx: e.clientX, sy: e.clientY }; return; }
  drag = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
  stage.classList.add("panning");
}
stage.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (drag.kind === "pan") {
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    view.x = drag.vx + dx; view.y = drag.vy + dy; applyView();
  } else if (drag.kind === "move") {
    const p = toWorld(e.clientX, e.clientY);
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3 / view.z) return;
    if (!drag.moved) { remember(); drag.moved = true; }
    drag.orig.forEach(([n, x, y]) => { n.x = snapv(x + dx); n.y = snapv(y + dy); });
    if (drag.vias.length) { const [n, x, y] = drag.orig[0]; drag.vias.forEach(([ed, via]) => { ed.via = via.map(v => [v[0] + n.x - x, v[1] + n.y - y]); }); }
    for (const [n] of drag.orig) { const el = els.get(n.id); if (el) { el.style.left = n.x + "px"; el.style.top = n.y + "px"; } }
    wires();
  } else if (drag.kind === "bend") {
    const p = toWorld(e.clientX, e.clientY);
    if (!drag.moved) {
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 5 / view.z) return;
      const ed = map.edges.find(x => x.id === drag.id); if (!ed) { drag = null; return; }
      // A loose curve has no route to bend, and points put on it were saved but never shown (18 Dec 2026, the bug scan).
      if (!routedNow || !routedNow.get(ed.id)) { drag = null; setSaved(routedNow ? "That arrow has no clear way round the blocks, so it can't be bent" : "The blocks are too far apart for arrows to be bent"); return; }
      Object.assign(drag, bendStart(ed, drag.start), { snap: snap() });
      if (drag.before.length + drag.after.length >= MAX_VIA) { drag = null; setSaved("That arrow has as many bends as it can hold"); return; }
      drag.moved = true; stage.classList.add("bending");
    }
    if (bendTo(drag, p)) { drag.bent = true; wires(); }
  } else if (drag.kind === "link") {
    const a = box(drag.from), p = toWorld(e.clientX, e.clientY);
    const r = route(a, { x: p.x - 1, y: p.y - 1, w: 2, h: 2 });
    $("temp").setAttribute("d", r.d);
  } else if (drag.kind === "lasso") {
    const l = $("lasso"), r = stage.getBoundingClientRect();
    const x = Math.min(e.clientX, drag.sx) - r.left, y = Math.min(e.clientY, drag.sy) - r.top;
    Object.assign(l.style, { display: "block", left: x + "px", top: y + "px", width: Math.abs(e.clientX - drag.sx) + "px", height: Math.abs(e.clientY - drag.sy) + "px" });
    drag.ex = e.clientX; drag.ey = e.clientY;
  }
});
stage.addEventListener("pointerup", e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag; drag = null;
  stage.classList.remove("panning", "bending");
  if (d.kind === "pan" && !d.moved) { if (sel.size || selEdge) { sel.clear(); selEdge = null; render(); } }
  else if (d.kind === "move" && d.moved) { render(); save(); }
  else if (d.kind === "move" && d.check) { const n = nodeById(d.check); if (n) { remember(); n.checked = !n.checked; render(); save(); } }
  else if (d.kind === "bend" && d.bent) { undo.push(d.snap); if (undo.length > 200) undo.shift(); redo = []; btns(); render(); save(); }
  else if (d.kind === "link") {
    $("temp").setAttribute("d", "");
    const under = document.elementFromPoint(e.clientX, e.clientY), target = under && under.closest(".node");
    if (target && target.dataset.id !== d.from) { remember(); link(d.from, target.dataset.id); render(); save(); }
    // On the canvas only: let go over the side panel or the toolbar, it added a block out of sight (18 Dec 2026).
    else if (!target && under && stage.contains(under) && !under.closest("#zoom")) {
      const p = toWorld(e.clientX, e.clientY);
      const src = nodeById(d.from);
      const n = addNode("chain", { x: p.x - W / 2, y: p.y - 20 });
      if (n) { link(src.id, n.id); render(); save(); const f = $("f-name"); if (f) f.focus(); }
    }
  } else if (d.kind === "lasso") {
    $("lasso").style.display = "none";
    if (d.ex != null) {
      const a = toWorld(Math.min(d.sx, d.ex), Math.min(d.sy, d.ey)), b = toWorld(Math.max(d.sx, d.ex), Math.max(d.sy, d.ey));
      map.nodes.forEach(n => { const bx = box(n.id, n); if (bx.x < b.x && bx.x + bx.w > a.x && bx.y < b.y && bx.y + bx.h > a.y) sel.add(n.id); });
      selEdge = null; render();
    }
  }
});
stage.addEventListener("pointercancel", e => { if (drag && e.pointerId === drag.pid) dropDrag(); });
// Ends a drag where it stands: a move or a bend is kept, anything else is let go.
function dropDrag() { const d = drag; drag = null; if (d && (d.bent || (d.kind === "move" && d.moved))) { if (d.bent) { undo.push(d.snap); redo = []; btns(); } render(); save(); } stage.classList.remove("panning", "bending"); $("temp").setAttribute("d", ""); $("lasso").style.display = "none"; }
stage.addEventListener("dblclick", e => {
  if (!map || viewOnly) return;
  // What is under the pointer, not e.target: the stage holds the pointer from the press, so the event is the stage's.
  const under = document.elementFromPoint(e.clientX, e.clientY) || e.target;
  if (!stage.contains(under) || under.closest("#zoom") || under.closest("[data-check]")) return;
  const dot = under.closest("[data-v]"), edgeG = under.closest("g[data-e]");
  if (edgeG) {
    const ed = map.edges.find(x => x.id === edgeG.dataset.e); if (!ed) return;
    if (dot && ed.via) { remember(); ed.via = ed.via.filter((v, k) => k !== +dot.dataset.v); if (!ed.via.length) delete ed.via; render(); save(); }
    else { const f = $("f-label"); if (f) { f.focus(); f.select(); } }
    return;
  }
  const nodeEl = under.closest(".node");
  if (nodeEl) { const f = $("f-name") || $("f-notes"); if (f) { f.focus(); f.select && f.select(); } return; }
  const p = toWorld(e.clientX, e.clientY);
  addNode("chain", { x: p.x - W / 2, y: p.y - 30 });
});
stage.addEventListener("wheel", e => {
  e.preventDefault();
  if (e.ctrlKey || Math.abs(e.deltaY) > 0 && !e.shiftKey && Math.abs(e.deltaX) < 1 && e.deltaMode === 0 && Math.abs(e.deltaY) >= 40) zoomAt(Math.exp(-e.deltaY * .0015), e.clientX, e.clientY);
  else { view.x -= e.deltaX; view.y -= e.deltaY; applyView(); }
}, { passive: false });

addEventListener("keydown", e => {
  if (!$("dlg").hidden) {
    if (e.key === "Escape") { e.preventDefault(); closeDlg(); }
    else if (e.key === "Tab") {
      const s = dlgStops(); if (!s.length) return;
      const i = s.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); s[s.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === s.length - 1)) { e.preventDefault(); s[0].focus(); }
    }
    return;
  }
  if (e.key === "Escape" && drag && drag.kind === "link") { e.preventDefault(); dropDrag(); return; }
  const typing = e.target.matches("input,textarea,select");
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
  if (mod && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); doRedo(); return; }
  if (typing) { if (e.key === "Escape") e.target.blur(); return; }
  if (!map) return;
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (sel.size) delSel(); else if (selEdge && !viewOnly) { remember(); map.edges = map.edges.filter(x => x.id !== selEdge); selEdge = null; render(); save(); } }
  else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); dupSel(); }
  else if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); sel = new Set(map.nodes.map(n => n.id)); render(); }
  else if (e.key === "Escape") { sel.clear(); selEdge = null; render(); }
  else if (e.key.startsWith("Arrow") && sel.size && !viewOnly) {
    e.preventDefault(); remember();
    const s = e.shiftKey ? GRID * 5 : GRID, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    map.nodes.forEach(n => { if (sel.has(n.id)) { n.x += d[0]; n.y += d[1]; } });
    viasWithin(sel).forEach(([ed, via]) => { ed.via = via.map(v => [v[0] + d[0], v[1] + d[1]]); }); render(); save();
  }
});

// ---- toolbar
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => addNode(b.dataset.add)));
$("undo").addEventListener("click", doUndo);
$("redo").addEventListener("click", doRedo);
$("arrange").addEventListener("click", arrange);
$("fit").addEventListener("click", fit);
$("zin").addEventListener("click", () => zoomAt(1.25));
$("zout").addEventListener("click", () => zoomAt(.8));
$("find").addEventListener("input", e => {
  const q = e.target.value.trim().toLowerCase();
  hlIds = new Set(q && map ? map.nodes.filter(n => [n.name, n.rooms, n.teleIn, n.teleOut, n.notes].join(" ").toLowerCase().includes(q)).map(n => n.id) : []);
  render();
});
$("find").addEventListener("keydown", e => { if (e.key === "Enter" && hlIds.size) focusNode([...hlIds][0]); });
$("newMap").addEventListener("click", () => ask("New map", `<label for="dlgIn">Name</label><input id="dlgIn" maxlength="60" placeholder="e.g. Christmas Duck Hunt">`, "Make map", () => {
  const t = $("dlgIn").value.trim().slice(0, 60) || "Untitled map";
  switchMap(async () => {
    const id = uid("m");
    maps[id] = { id, title: t, rev: null };
    open(id, { title: t, nodes: [], edges: [] }); dirty = true; flush();
  });
}));
$("mapSel").addEventListener("change", e => { const id = e.target.value; switchMap(() => openMap(id)); });

/* Leaving the open map (switching, New map, Delete): waits for the save on
   its way and sends any edits still waiting, and only goes when they are
   saved. Otherwise the map stays open and says why. */
let switching = false;
async function leave() {
  clearTimeout(saveT); retries = 0;
  if (dirty || saving) { setSaved("Saving…"); await flush(); }
  await saved();
  return !dirty || !!(refused && refused.status === 403);   // an account that may not save isn't kept here by what it can't save
}
async function switchMap(fn) {
  if (switching) return;
  switching = true; $("mapSel").disabled = true; $("newMap").disabled = true;
  try {
    if (!(await leave())) { setSaved(authWait ? "Sign in again first: this map isn't saved yet" : refused ? refused.message : "This map isn't saved yet, so it stays open"); return; }
    await fn();
  } finally { switching = false; $("newMap").disabled = viewOnly; fillMaps(); }
}

function fillMaps() {
  const ids = Object.keys(maps).sort((a, b) => (maps[a].title || "").localeCompare(maps[b].title || ""));
  $("mapSel").innerHTML = ids.length ? ids.map(id => `<option value="${esc(id)}"${id === mapId ? " selected" : ""}>${esc(maps[id].title || "Untitled map")}</option>`).join("") : `<option>No maps yet</option>`;
  $("mapSel").disabled = !ids.length || switching;
}
// Reads one map's blocks and opens it. False when it couldn't be read.
let openSeq = 0;
async function openMap(id) {
  if (!maps[id]) return false;
  const seq = ++openSeq;
  setSaved("Opening…");
  let m;
  try { m = await fetchMap(id); }
  catch (e) {
    if (seq !== openSeq) return false;
    if (e.status === 404) { delete maps[id]; fillMaps(); setSaved("That map has gone"); }
    else { lockOutOn(e); setSaved("Couldn't open that map: " + (e.message || "try again")); }
    if (!map) showNone();
    return false;
  }
  if (seq !== openSeq) return false;
  maps[id] = meta(m);
  const kept = takeStashed(id, m.rev);
  open(id, kept ? { ...m, title: kept.title, nodes: kept.nodes, edges: kept.edges } : m);
  if (kept) save(); else setSaved("Saved");
  return true;
}
function open(id, m, keepView) {
  if (!m) return;
  mapId = id;
  map = { title: m.title || "Untitled map", nodes: (m.nodes || []).map(clean).filter(Boolean), edges: (m.edges || []).filter(e => e && e.from && e.to).map(e => ({ id: String(e.id || uid("e")), from: String(e.from), to: String(e.to), label: String(e.label || ""), ...viaOf(e) })) };
  lastRev = m.rev || null;
  dirty = false; clearTimeout(saveT); refused = null; lost = [];
  sel.clear(); selEdge = null; undo = []; redo = []; btns();
  try { localStorage.setItem(LS + ".open", id); } catch (e) {}
  resetRoutes(); render(); if (!keepView) requestAnimationFrame(fit); fillMaps();
}
async function deleteMap() {
  if (switching || !mapId) return;
  switching = true; $("mapSel").disabled = true; $("newMap").disabled = true;
  try {
    const id = mapId;
    clearTimeout(saveT);
    await saved();
    if (id !== mapId) return;
    /* Edits not saved yet are still not saved if the delete is refused (24 Dec
       2026, the bug scan): they were forgotten, and never went. */
    const unsaved = dirty;
    dirty = false;
    if (maps[id] && maps[id].rev) {
      try { await call("DELETE", "?id=" + encodeURIComponent(id)); }
      catch (e) {
        if (e.status !== 404) {
          lockOutOn(e); setSaved(e.message || "Couldn't delete it");
          if (unsaved || dirty) { dirty = true; clearTimeout(saveT); if (!refused) saveT = setTimeout(flush, 3000); }
          return;
        }
      }
    }
    clearTimeout(saveT); dirty = false;
    delete maps[id]; map = null; mapId = null;
    render();
    const next = Object.keys(maps)[0];
    if (!next || !(await openMap(next))) { render(); showNone(); }
  } finally { switching = false; $("newMap").disabled = viewOnly; fillMaps(); }
}
function showNone() {
  if (map) return;
  $("empty").style.display = "flex";
  $("empty").innerHTML = `<div><b>No maps yet</b>Press <b style="display:inline;font-size:inherit">New map</b> to start one.</div>`;
}

// ---- boot
async function took(all) {
  maps = all;
  await sendStashed();
  fillMaps();
  const want = (() => { try { return localStorage.getItem(LS + ".open"); } catch (e) { return null; } })();
  if (mapId && maps[mapId]) return;
  const id = maps[want] ? want : Object.keys(maps)[0];
  if (!id || !(await openMap(id))) showNone();
}
/* The store sends titles and revs for the list, and one map's blocks when it
   is opened (16 Dec 2026, the bug scan): every map whole in one answer would
   pass Netlify's 6MB limit with a few big ones. */
async function fetchList() {
  const list = await call("GET", "?list=1");
  const all = {};
  (Array.isArray(list) ? list : []).forEach(m => { if (m && typeof m.id === "string" && IDOK.test(m.id)) all[m.id] = meta(m); });
  return all;
}
async function fetchMap(id) {
  const m = await call("GET", "?id=" + encodeURIComponent(id));
  if (!m || m.id !== id) { const e = new Error("That map has gone"); e.status = 404; throw e; }
  return m;
}
// A read refused for this session: the Warren's sign-in box, as for a save.
function lockOutOn(e) {
  if (!e || e.status !== 401 || !host) return;
  try { if (typeof host.AdminLockOut === "function") host.AdminLockOut(); } catch (er) {}
}
// Brings in maps changed elsewhere. The open one is only replaced when it
// isn't being worked on (or force: after a save was refused).
let pulling = false;
async function pull(force) {
  if (pulling && !force) return;
  pulling = true;
  try {
    const tok = token();
    let all;
    try { all = await fetchList(); } catch (e) { if (token() === tok) lockOutOn(e); return; }
    if (switching && !force) return;
    const id = mapId, mine = all[id];
    Object.keys(all).forEach(k => { if (k !== id) maps[k] = all[k]; });
    Object.keys(maps).forEach(k => { if (!all[k] && k !== id) delete maps[k]; });
    const idle = () => !dirty && !saving && !drag && !editing && !switching;
    if (mine && (force || (mine.rev !== lastRev && idle()))) {
      if (mine.rev !== lastRev || force) {
        let full;
        try { full = await fetchMap(id); } catch (e) { return; }
        if (id !== mapId || !(force || idle())) return;
        maps[id] = meta(full);
        open(id, full, true);   // not fitted: the view stays where it was (18 Dec 2026, the bug scan)
      }
    } else if (!mine && force && id) {
      delete maps[id]; map = null; mapId = null; dirty = false; render();
      const next = Object.keys(maps)[0];
      if (!next || !(await openMap(next))) showNone();
    }
    fillMaps();
    if (!mapId && !switching && Object.keys(maps).length) { if (!(await openMap(Object.keys(maps)[0]))) showNone(); }
  } finally { pulling = false; }
}

/* The Warren's own section (16 Dec 2026, the bug scan): a hidden section
   isn't a hidden page, so the 30-second re-read went on while the Warren
   showed something else. The frame watches its section's `hidden`, as the
   panels in files of their own do; hiding it also saves straight away. */
const section = (() => { try { return window.frameElement ? window.frameElement.closest(".admin-panel") : null; } catch (e) { return null; } })();
const shown = () => !document.hidden && !(section && section.closest("[hidden]"));
function onShownChange() {
  if (shown()) { requestAnimationFrame(measureAgain); pull(false); }
  else if (dirty) flush();
}
applyView(); btns(); render();
setSaved("");
(async () => {
  if (!host) {
    $("empty").innerHTML = `<div><b>Open this from the Warren</b>Flowcharts lives in the Warren's Flowcharts section, which signs it in.</div>`;
    return;
  }
  roleSeen();
  try { new (host.MutationObserver || MutationObserver)(roleSeen).observe(host.document.body, { attributes: true, attributeFilter: ["class"] }); } catch (e) {}
  try { await took(await fetchList()); if (map) setSaved("Saved"); setTimeout(() => { if (map) fit(); }, 300); }
  catch (e) { lockOutOn(e); $("empty").innerHTML = `<div><b>Couldn't load your maps</b>${esc(e.message || "")}</div>`; return; }
  setInterval(() => { if (shown()) pull(false); }, 30000);
  document.addEventListener("visibilitychange", onShownChange);
  if (section) {
    try { new (host.MutationObserver || MutationObserver)(onShownChange).observe(section, { attributes: true, attributeFilter: ["hidden"] }); } catch (e) {}
  }
})();
}
