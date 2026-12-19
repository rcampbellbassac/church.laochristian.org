// Lao Holland SDA Church — member area. Plain ES modules, no build step.
import { S, DUTIES, DUTY_LABEL, MONTHS_LO } from "./i18n.js";
import { openStore, LEADER_ROLES, MEMBER_ROLES } from "./store.js";
import { PROVIDERS } from "./config.js";

/* ---------------- basics ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const root = document.documentElement;
let lang = root.dataset.lang || "lo";
const t = k => (S[k] || [k, k])[lang === "lo" ? 0 : 1];
const both = k => { const [lo, en] = S[k] || [k, k]; return `<span class="pri">${lang === "lo" ? lo : en}</span><span class="sec">${lang === "lo" ? en : lo}</span>`; };
const pick = (lo, en) => (lang === "lo" ? lo || en : en || lo) || "";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = s => esc(s).replace(/\n/g, "<br>");
const linkify = s => nl(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
const dutyLabel = k => (DUTY_LABEL[k] || [k, k])[lang === "lo" ? 0 : 1];

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
function nextSabbath(from = today()) { const d = parse(from); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7)); return iso(d); }
function fmtDate(s, long = true) {
  if (!s) return "";
  const d = parse(s);
  if (lang === "lo") return `${long ? "ວັນເສົາ " : ""}${d.getDate()} ${MONTHS_LO[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString("en-US", long ? { weekday: "long", month: "long", day: "numeric", year: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}
function fmtAny(s) { // any weekday
  if (!s) return "";
  const d = parse(s);
  if (lang === "lo") return `${d.getDate()} ${MONTHS_LO[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2200);
}

/* ---------------- Sabbath School lesson (Adventech, Lao + English) ---------------- */
const SS_API = "https://sabbath-school.adventech.io/api/v2/";
const lessonCache = new Map();
const dmy = s => { const [d, m, y] = s.split("/"); return `${y}-${m}-${d}`; };
async function jget(u) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }
// The lesson discussed on a Sabbath is the one studied the week before: it ends the Friday before.
async function lessonFor(sabbath) {
  if (lessonCache.has(sabbath)) return lessonCache.get(sabbath);
  const p = (async () => {
    const friday = addDays(sabbath, -1);
    const qs = await jget(SS_API + "lo/quarterlies/index.json");
    const q = qs.filter(x => /^\d{4}-0\d$/.test(x.id)).find(x => dmy(x.start_date) <= friday && friday <= dmy(x.end_date));
    if (!q) return null;
    const { lessons } = await jget(SS_API + `lo/quarterlies/${q.id}/index.json`);
    const l = lessons.find(x => dmy(x.end_date) === friday) || lessons.find(x => dmy(x.start_date) <= friday && friday <= dmy(x.end_date));
    if (!l) return null;
    let en = null;
    try { en = (await jget(SS_API + `en/quarterlies/${q.id}/lessons/${l.id}/index.json`)).lesson; } catch {}
    return {
      quarter: q.id, n: Number(l.id), titleLo: l.title, titleEn: en?.title || "", quarterLo: q.title,
      study: `${dmy(l.start_date)} – ${dmy(l.end_date)}`,
      urlLo: `https://sabbath-school.adventech.io/lo/${q.id}/${l.id}`,
      urlEn: `https://sabbath-school.adventech.io/en/${q.id}/${l.id}`,
    };
  })().catch(() => null);
  lessonCache.set(sabbath, p);
  return p;
}
function lessonHTML(L, teacher) {
  if (!L) return "";
  return `<div class="lesson">
    <div class="k">${t("lesson")} ${L.n}</div>
    <div class="lt" lang="lo">${esc(L.titleLo)}</div>${L.titleEn ? `<div class="lt2" lang="en">${esc(L.titleEn)}</div>` : ""}
    <div class="row">
      <a class="btn sm" href="${L.urlLo}" target="_blank" rel="noopener">${t("openLesson")} · ${t("lessonLo")}</a>
      <a class="btn sm ghost" href="${L.urlEn}" target="_blank" rel="noopener">${t("lessonEn")}</a>
    </div>
    ${teacher ? `<p class="hint">${esc(t("teacherNote"))}</p>` : ""}
  </div>`;
}

/* ---------------- state ---------------- */
let store, user = null, me = null;
const can = {
  member: () => me && MEMBER_ROLES.includes(me.role),
  edit: () => me && LEADER_ROLES.includes(me.role),
  admin: () => me && me.role === "admin",
};
const cache = {};
async function all(col, force) {
  if (force || !cache[col]) cache[col] = await store.list(col);
  return cache[col];
}
const invalidate = col => delete cache[col];

/* ---------------- shell ---------------- */
const NAV = [
  ["home", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  ["schedule", "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"],
  ["announcements", "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6"],
  ["meetings", "M6 4h9l4 4v12H6zM9 12h7M9 16h7M9 8h3"],
  ["files", "M4 7h6l2 2h8v10H4z"],
  ["people", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M17 15c2 .4 4 2 4 5"],
  ["admin", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
];
function shell() {
  const navItems = can.member() ? NAV.filter(([k]) => k !== "admin" || can.admin()) : [];
  $("#nav").innerHTML = navItems.map(([k, d]) =>
    `<a href="#/${k}" data-k="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg><span class="l">${t(k)}</span><span class="s">${t("nav_" + k)}</span></a>`).join("");
  $("#who").innerHTML = user ? `<a href="#/profile" class="me">${user.photo ? `<img src="${esc(user.photo)}" alt="">` : `<span class="av">${esc((me?.name || user.name || "?")[0])}</span>`}<span>${esc(me?.person || me?.name || user.name)}</span></a>` : "";
  $("#demo").hidden = !store.demo;
  $("#demo").textContent = t("demo");
}
function setLang(l) {
  lang = l; root.dataset.lang = l; root.lang = l;
  try { localStorage.setItem("lc_lang", l); } catch {}
  document.querySelectorAll(".lang button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.l === l)));
  if (!store) return;
  if (user) shell();
  route();
}

/* ---------------- router ---------------- */
async function route() {
  const main = $("#main");
  if (!user) return signInView(main);
  if (!can.member()) return pendingView(main);
  const [, view = "home", arg, arg2] = location.hash.split("/");
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.k === view));
  const views = { home: homeView, schedule: scheduleView, week: weekView, rotation: rotationView, announcements: annView, announcement: annEdit,
    meetings: meetingsView, meeting: meetingView, files: filesView, people: peopleView, person: personEdit, admin: adminView, profile: profileView };
  const fn = views[view] || homeView;
  main.innerHTML = `<div class="loading"></div>`;
  try { await fn(main, arg && decodeURIComponent(arg), arg2); }
  catch (e) { console.error(e); main.innerHTML = `<div class="card err"><h2>${t("error")}</h2><p>${esc(e.message || e)}</p></div>`; }
  window.scrollTo(0, 0);
}

/* ---------------- views ---------------- */
function signInView(main) {
  main.innerHTML = `<section class="signin">
    <picture class="mark"><source srcset="../assets/img/mark-dark.png" media="(prefers-color-scheme: dark)"><img src="../assets/img/mark-light.png" alt=""></picture>
    <h1 class="bi">${both("appName")}</h1>
    <p class="lead">${t("signInLead")}</p>
    ${store.demo || PROVIDERS.includes("facebook") ? `<button class="btn fb" data-signin="facebook"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3c-2.8 0-4 1.7-4 4.3V10H7v4h3v8h4v-8h3l1-4h-4V8.6c0-.4.3-.6.6-.6z"/></svg>${t("withFacebook")}</button>` : ""}
    <button class="btn ghost" data-signin="google"><svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 0 1-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z"/><path fill="#34A853" d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.8V7.1H2.7a10 10 0 0 0 0 8.9z"/><path fill="#EA4335" d="M12 6c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.7 7.1l3.5 2.7C7 7.8 9.3 6 12 6z"/></svg>${t("withGoogle")}</button>
    ${store.demo ? `<p class="hint">${t("demo")}</p>` : ""}
    <p class="hint"><a href="../">church.laochristian.org</a> · <a href="../privacy.html">Privacy</a> · <a href="guide.pdf" target="_blank" rel="noopener">${t("guide")}</a></p>
  </section>`;
}
function pendingView(main) {
  main.innerHTML = `<section class="signin"><picture class="mark"><source srcset="../assets/img/mark-dark.png" media="(prefers-color-scheme: dark)"><img src="../assets/img/mark-light.png" alt=""></picture>
    <h1 class="bi">${both("appName")}</h1><p class="lead">${t("pending")}</p><p class="hint">${t("pendingSub")}</p>
    <button class="btn ghost" id="so">${t("signOut")}</button></section>`;
  $("#so").onclick = () => store.signOut();
}

function partsList(w, keys) {
  return keys.filter(k => w[k]).map(k => `<div class="pr"><span>${dutyLabel(k)}</span><b>${esc(w[k])}</b></div>`).join("");
}
async function homeView(main) {
  const sab = nextSabbath();
  const [sched, anns, meets] = await Promise.all([all("schedule"), all("announcements"), all("meetings")]);
  const byId = Object.fromEntries(sched.map(w => [w.id, w]));
  const w = byId[sab] || {};
  const L = await lessonFor(sab);
  const now = today();
  const curAnn = anns.filter(a => (!a.start || a.start <= now) && (!a.end || a.end >= now))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.start).localeCompare(String(a.start)));
  // My duties: weeks ahead where my schedule name appears.
  const mine = [];
  const name = (me.person || "").trim().toLowerCase();
  if (name) for (let i = 0; i < 8; i++) {
    const d = addDays(sab, i * 7), x = byId[d];
    if (!x) continue;
    for (const g of DUTIES) for (const [k] of g.items) if ((x[k] || "").toLowerCase().includes(name)) mine.push([d, k]);
  }
  const lastMeet = meets.filter(m => m.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const sermonT = pick(w.sermonTitleLo, w.sermonTitleEn);
  main.innerHTML = `
  <header class="ph"><div class="eyebrow">${fmtDate(sab)}</div><h1 class="bi">${both("thisSabbath")}</h1></header>
  <div class="grid2">
    <article class="card feature">
      ${sermonT ? `<div class="k">${dutyLabel("sermon")}</div><h2 class="st">${esc(sermonT)}</h2>` : ""}
      ${w.sermon ? `<p class="by">${t("preacher")}: <b>${esc(w.sermon)}</b>${w.scriptureRef ? ` · ${esc(w.scriptureRef)}` : ""}</p>` : ""}
      <div class="parts">${partsList(w, DUTIES[1].items.map(x => x[0]).filter(k => k !== "sermon"))}</div>
      ${!Object.keys(w).length ? `<p class="muted">${t("empty")}</p>` : ""}
      <div class="row">${can.edit() ? `<a class="btn sm" href="#/week/${sab}">${t("edit")}</a>` : `<a class="btn sm ghost" href="#/week/${sab}">${t("readMore")}</a>`}</div>
    </article>
    <div class="stack">
      <article class="card">
        <h3 class="bi sm">${both("sabbathSchool")}</h3>
        <div class="parts">${partsList(w, ["ssLead", "ssTeacher"])}</div>
        ${lessonHTML(L, false)}
      </article>
      <article class="card">
        <h3 class="bi sm">${both("myDuties")}</h3>
        ${!name ? `<p class="muted"><a href="#/profile">${t("setName")}</a></p>` : mine.length ? `<ul class="duties">${mine.map(([d, k]) =>
          `<li><a href="#/week/${d}"><span class="d">${fmtDate(d, false)}</span><b>${dutyLabel(k)}</b></a>${k === "ssTeacher" ? `<span class="tag">${t("studyLesson")}</span>` : ""}${byId[d]?.draft ? ` <span class="tag draft">${t("draft")}</span>` : ""}</li>`).join("")}</ul>` : `<p class="muted">${t("noDuties")}</p>`}
      </article>
      ${partsList(w, ["cleaning", "greeters", "av", "lunch"]) ? `<article class="card"><h3 class="bi sm">${both("support")}</h3><div class="parts">${partsList(w, ["cleaning", "greeters", "av", "lunch"])}</div></article>` : ""}
    </div>
  </div>
  <section class="blk"><div class="sh"><h2 class="bi">${both("announcements")}</h2>${can.edit() ? `<a class="btn sm" href="#/announcement/new">${t("new")}</a>` : ""}</div>
    ${curAnn.length ? `<div class="cards">${curAnn.map(annCard).join("")}</div>` : `<p class="muted">${t("empty")}</p>`}</section>
  ${lastMeet ? `<section class="blk"><div class="sh"><h2 class="bi">${both("nextMeeting")}</h2></div>${meetCard(lastMeet)}</section>` : ""}
  ${can.admin() && !sched.length ? `<section class="card seed"><h3>${t("importSeed")}</h3><p class="muted">${t("importSeedHelp")}</p><button class="btn" id="seed">${t("importSeed")}</button></section>` : ""}`;
  const sb = $("#seed");
  if (sb) sb.onclick = async () => {
    sb.disabled = true;
    // seed.js holds members' names, so it is kept out of the public repository; import from a local copy.
    let seed;
    try { seed = await import("./seed.js"); } catch { sb.disabled = false; return toast("seed.js: local copy only"); }
    const { SEED_SCHEDULE, SEED_PEOPLE, SEED_TEAMS, SEED_ANNOUNCEMENTS } = seed;
    for (const [d, x] of Object.entries(SEED_SCHEDULE)) await saveWeek(d, x, true);
    for (const n of SEED_PEOPLE) await store.add("people", { name: n });
    for (const n of SEED_TEAMS) await store.add("people", { name: n, team: true });
    for (const a of SEED_ANNOUNCEMENTS) await store.add("announcements", { ...a, author: me.name || "" });
    ["schedule", "people", "announcements"].forEach(invalidate);
    toast(t("saved")); route();
  };
}

function annCard(a) {
  const body = pick(a.bodyLo, a.bodyEn);
  return `<article class="card ann${a.pinned ? " pin" : ""}">
    <div class="meta">${a.start ? fmtAny(a.start) : ""}${a.end ? " – " + fmtAny(a.end) : ""}${a.public ? ` · <span class="tag">www</span>` : ""}</div>
    <h3>${esc(pick(a.titleLo, a.titleEn))}</h3>
    ${lang === "lo" && a.titleEn && a.titleLo ? `<div class="sec2">${esc(a.titleEn)}</div>` : lang === "en" && a.titleLo && a.titleEn ? `<div class="sec2" lang="lo">${esc(a.titleLo)}</div>` : ""}
    <p>${linkify(body)}</p>
    ${can.edit() ? `<a class="lnk" href="#/announcement/${a.id}">${t("edit")}</a>` : ""}
  </article>`;
}

/* ----- schedule ----- */
async function scheduleView(main, which) {
  const sched = await all("schedule");
  const byId = Object.fromEntries(sched.map(w => [w.id, w]));
  const sab = nextSabbath();
  let dates;
  if (which === "past") dates = sched.map(w => w.id).filter(d => d < sab).sort().reverse();
  else dates = Array.from({ length: 16 }, (_, i) => addDays(sab, i * 7));
  main.innerHTML = `
  <header class="ph"><h1 class="bi">${both("schedule")}</h1>
    <div class="tabs"><a href="#/schedule" class="${which !== "past" ? "on" : ""}">${t("upcoming")}</a><a href="#/schedule/past" class="${which === "past" ? "on" : ""}">${t("past")}</a>
    ${can.edit() ? `<a class="btn sm" href="#/rotation">${t("fillRotation")}</a>` : ""}
    ${can.edit() && which !== "past" && dates.some(d => byId[d]?.draft) ? `<button class="btn sm ghost" id="approveAll">${t("approveDrafts")}</button>` : ""}</div></header>
  ${dates.some(d => byId[d]?.draft) ? `<p class="hint">${t("draftHelp")}</p>` : ""}
  <div class="table-wrap"><table class="sched">
    <thead><tr><th>${t("date")}</th><th>${dutyLabel("sermon")}</th><th>${dutyLabel("ssTeacher")}</th><th>${dutyLabel("welcome")}</th><th>${dutyLabel("scripture")}</th><th>${dutyLabel("cleaning")}</th><th></th></tr></thead>
    <tbody>${dates.map(d => { const w = byId[d] || {}; const st = pick(w.sermonTitleLo, w.sermonTitleEn); return `<tr data-d="${d}" class="${d === sab ? "now" : ""}">
      <td class="dt"><a href="#/week/${d}">${fmtDate(d, false)}</a></td>
      <td><b>${esc(w.sermon || "")}</b>${st ? `<div class="sm">${esc(st)}</div>` : ""}</td>
      <td>${esc(w.ssTeacher || "")}</td><td>${esc(w.welcome || "")}</td><td>${esc(w.scripture || "")}</td><td>${esc(w.cleaning || "")}</td>
      <td>${w.draft ? `<span class="tag draft">${t("draft")}</span>` : ""}${w.live?.approved ? `<span class="tag live">LIVE ✓</span>` : ""}</td></tr>`; }).join("")}</tbody>
  </table></div>`;
  main.querySelectorAll("tr[data-d]").forEach(tr => tr.onclick = e => { if (!e.target.closest("a")) location.hash = "#/week/" + tr.dataset.d; });
  const ap = $("#approveAll");
  if (ap) ap.onclick = async () => {
    // two clicks: the first asks, the second approves every draft week shown
    if (!ap.dataset.sure) { ap.dataset.sure = 1; ap.textContent = t("confirmAgain"); return; }
    ap.disabled = true;
    for (const d of dates) { const w = byId[d]; if (!w?.draft) continue; const x = { ...w }; delete x.id; delete x.draft; await saveWeek(d, x, true); }
    invalidate("schedule"); toast(t("saved")); scheduleView(main, which);
  };
}

function liveDefaults(w) {
  const lo = w.sermonTitleLo ? `ການນະມັດສະການວັນສະບາໂຕ · ${w.sermonTitleLo}` : "ການນະມັດສະການວັນສະບາໂຕ";
  const en = w.sermonTitleEn ? `Sabbath Worship · ${w.sermonTitleEn}` : "Sabbath Worship";
  return { titleLo: lo, titleEn: en };
}
// Save a week, and the public summary used by the public website and the livestream computer.
async function saveWeek(d, w, seed) {
  w = { ...w, updated: new Date().toISOString(), updatedBy: me?.name || "" };
  await store.put("schedule", d, w);
  const live = w.live || {};
  const pub = {
    date: d, sermon: w.sermon || "", sermonTitleLo: w.sermonTitleLo || "", sermonTitleEn: w.sermonTitleEn || "",
    scriptureRef: w.scriptureRef || "", notesPublic: w.notesPublic || "",
    liveApproved: !!live.approved, liveTitleLo: live.approved ? live.titleLo || "" : "", liveTitleEn: live.approved ? live.titleEn || "" : "",
    updated: w.updated,
  };
  if (!seed || w.sermonTitleLo || w.sermonTitleEn) await store.put("publicSchedule", d, pub);
}

async function weekView(main, d) {
  if (!d) d = nextSabbath();
  const [w0, people] = await Promise.all([store.get("schedule", d), all("people")]);
  const w = w0 || {};
  const L = await lessonFor(d);
  const ed = can.edit();
  const live = { ...liveDefaults(w), ...(w.live || {}) };
  const field = (k, ph = "") => ed
    ? `<label class="f"><span>${dutyLabel(k)}<small>${(DUTY_LABEL[k] || [])[lang === "lo" ? 1 : 0] || ""}</small></span><input name="${k}" value="${esc(w[k] || "")}" list="ppl" placeholder="${esc(ph)}" autocomplete="off"></label>`
    : (w[k] ? `<div class="pr"><span>${dutyLabel(k)}</span><b>${esc(w[k])}</b></div>` : "");
  const txt = (k, label, v = w[k]) => ed ? `<label class="f"><span>${label}</span><input name="${k}" value="${esc(v || "")}"></label>` : (v ? `<div class="pr"><span>${label}</span><b>${esc(v)}</b></div>` : "");
  main.innerHTML = `
  <header class="ph"><a class="back" href="#/schedule">← ${t("schedule")}</a>
    <div class="eyebrow">${t("schedule")}</div><h1>${fmtDate(d)}</h1>
    <div class="tabs"><a class="btn sm ghost" href="#/week/${addDays(d, -7)}">‹</a><a class="btn sm ghost" href="#/week/${addDays(d, 7)}">›</a>
      <button class="btn sm ghost" id="copy">${t("copyProgram")}</button><button class="btn sm ghost" onclick="print()">${t("print")}</button></div></header>
  <form id="wk" class="week ${ed ? "editing" : ""}">
    ${ed ? `<label class="chk draftbox"><input type="checkbox" name="draft" ${w.draft ? "checked" : ""}> <span class="tag draft">${t("draft")}</span> ${t("draftHelp")}</label>`
      : w.draft ? `<p class="card draftbox"><span class="tag draft">${t("draft")}</span> ${t("draftHelp")}</p>` : ""}
    <datalist id="ppl">${people.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
    <section class="card"><h3 class="bi sm">${both("sabbathSchool")}</h3>
      <div class="fields">${field("ssLead")}${field("ssTeacher")}</div>${lessonHTML(L, true)}</section>
    <section class="card"><h3 class="bi sm">${both("divineService")}</h3>
      <div class="fields">
        ${DUTIES[1].items.map(([k]) => field(k)).join("")}
        ${txt("scriptureRef", lang === "lo" ? "ຂໍ້ພຣະຄຳພີ" : "Scripture passage")}
        ${txt("sermonTitleLo", lang === "lo" ? "ຫົວຂໍ້ເທດສະໜາ (ລາວ)" : "Sermon title (Lao)")}
        ${txt("sermonTitleEn", lang === "lo" ? "ຫົວຂໍ້ເທດສະໜາ (ອັງກິດ)" : "Sermon title (English)")}
      </div></section>
    <section class="card"><h3 class="bi sm">${both("support")}</h3><div class="fields">${DUTIES[2].items.map(([k]) => field(k)).join("")}</div></section>
    <section class="card"><h3 class="bi sm">${both("livestream")}</h3>
      ${ed ? `<div class="fields">
        <label class="f wide"><span>${t("titleLo")}</span><input name="live.titleLo" value="${esc(live.titleLo)}"></label>
        <label class="f wide"><span>${t("titleEn")}</span><input name="live.titleEn" value="${esc(live.titleEn)}"></label>
        <label class="chk wide"><input type="checkbox" name="live.approved" ${live.approved ? "checked" : ""}> ${t("approved")}</label>
        <p class="hint wide">${t("liveHelp")}</p></div>`
      : `<div class="pr"><span>YouTube · Facebook</span><b>${esc(live.titleLo)} · ${esc(live.titleEn)}</b></div>${live.approved ? `<span class="tag live">LIVE ✓</span>` : ""}`}
    </section>
    <section class="card"><h3 class="bi sm">${both("notes")}</h3>
      ${ed ? `<textarea name="notes" rows="3">${esc(w.notes || "")}</textarea>` : `<p>${linkify(w.notes || "") || `<span class="muted">—</span>`}</p>`}</section>
    ${ed ? `<div class="savebar"><span class="muted sm">${w.updated ? `${esc(w.updatedBy || "")} · ${new Date(w.updated).toLocaleString()}` : ""}</span><button class="btn" type="submit">${t("save")}</button></div>` : ""}
  </form>`;
  // keep the livestream title in step with the sermon title until someone edits it by hand
  const f = $("#wk");
  if (ed) {
    const tl = f.elements["live.titleLo"], te = f.elements["live.titleEn"];
    let autoLo = !w.live?.titleLo, autoEn = !w.live?.titleEn;
    tl.oninput = () => (autoLo = false); te.oninput = () => (autoEn = false);
    f.elements.sermonTitleLo.oninput = f.elements.sermonTitleEn.oninput = () => {
      const dft = liveDefaults({ sermonTitleLo: f.elements.sermonTitleLo.value, sermonTitleEn: f.elements.sermonTitleEn.value });
      if (autoLo) tl.value = dft.titleLo; if (autoEn) te.value = dft.titleEn;
    };
    f.onsubmit = async e => {
      e.preventDefault();
      const x = {};
      for (const el of f.elements) {
        if (!el.name) continue;
        const v = el.type === "checkbox" ? el.checked : el.value.trim();
        if (el.name.startsWith("live.")) { (x.live = x.live || {})[el.name.slice(5)] = v; }
        else if (v) x[el.name] = v;
      }
      await saveWeek(d, x);
      invalidate("schedule"); toast(t("saved"));
    };
  }
  $("#copy").onclick = async () => {
    const cur = ed ? Object.fromEntries([...f.elements].filter(el => el.name && el.name !== "draft" && !el.name.startsWith("live.")).map(el => [el.name, el.value.trim()])) : w;
    const lines = DUTIES[1].items.filter(([k]) => k !== "offeringHelpers" && k !== "interpreter").map(([k, lo, en], i) => {
      let v = cur[k] || "";
      if (k === "offering" && cur.offeringHelpers) v += ` | ${cur.offeringHelpers}`;
      if (k === "scripture" && cur.scriptureRef) v += `\n   ${cur.scriptureRef}`;
      if (k === "sermon") v += `\n   ນາຍແປພາສາ (Interpreter): ${cur.interpreter || ""}`;
      return `${i + 1}. ${lo} (${en.toUpperCase()}) .......... ${v}`;
    });
    const head = `SABBATH SERVICE | ${parse(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "2-digit", year: "numeric" }).toUpperCase()} | 11AM-12:30PM\nລາຍການວັນສະບາໂຕ\n`;
    await navigator.clipboard.writeText(head + lines.join("\n"));
    toast(t("copied"));
  };
}

async function rotationView(main) {
  if (!can.edit()) return (main.innerHTML = `<p class="card">${t("noAccess")}</p>`);
  const keys = DUTIES.flatMap(g => g.items.map(x => x[0]));
  main.innerHTML = `<header class="ph"><a class="back" href="#/schedule">← ${t("schedule")}</a><h1 class="bi">${both("fillRotation")}</h1></header>
  <form id="rot" class="card narrow">
    <label class="f"><span>${t("duty")}</span><select name="k">${keys.map(k => `<option value="${k}" ${k === "cleaning" ? "selected" : ""}>${dutyLabel(k)}</option>`).join("")}</select></label>
    <label class="f"><span>${t("names")}</span><textarea name="names" rows="6" placeholder="Tu Lamphai &amp; family&#10;Uncle Olay &amp; Auntie Yod&#10;Youth"></textarea><small class="hint">${t("fillHelp")}</small></label>
    <div class="fields">
      <label class="f"><span>${t("startDate")}</span><input type="date" name="start" value="${nextSabbath()}"></label>
      <label class="f"><span>${t("weeks")}</span><input type="number" name="n" value="12" min="1" max="52"></label>
    </div>
    <label class="chk"><input type="checkbox" name="only" checked> ${t("onlyEmpty")}</label>
    <div class="row"><button class="btn">${t("fill")}</button></div>
    <div id="prev"></div>
  </form>`;
  const f = $("#rot");
  f.onsubmit = async e => {
    e.preventDefault();
    const names = f.names.value.split("\n").map(s => s.trim()).filter(Boolean);
    if (!names.length) return;
    const k = f.k.value, start = nextSabbath(f.start.value), n = +f.n.value, only = f.only.checked;
    const sched = await all("schedule", true), byId = Object.fromEntries(sched.map(w => [w.id, w]));
    const done = [];
    for (let i = 0, j = 0; i < n; i++) {
      const d = addDays(start, i * 7), w = { ...(byId[d] || {}) };
      if (only && w[k]) continue;
      delete w.id; w[k] = names[j++ % names.length];
      await saveWeek(d, w, true); done.push(`${fmtDate(d, false)} — ${w[k]}`);
    }
    invalidate("schedule");
    $("#prev").innerHTML = `<ul class="duties">${done.map(s => `<li>${esc(s)}</li>`).join("")}</ul>`;
    toast(t("saved"));
  };
}

/* ----- announcements ----- */
async function annView(main) {
  const anns = (await all("announcements")).sort((a, b) => String(b.start || "").localeCompare(String(a.start || "")));
  const now = today();
  const cur = anns.filter(a => !a.end || a.end >= now), old = anns.filter(a => a.end && a.end < now);
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("announcements")}</h1>${can.edit() ? `<div class="tabs"><a class="btn sm" href="#/announcement/new">${t("new")}</a></div>` : ""}</header>
    ${cur.length ? `<div class="cards">${cur.map(annCard).join("")}</div>` : `<p class="muted">${t("empty")}</p>`}
    ${old.length ? `<details class="blk"><summary>${t("past")} (${old.length})</summary><div class="cards">${old.map(annCard).join("")}</div></details>` : ""}`;
}
async function annEdit(main, id) {
  if (!can.edit()) return (main.innerHTML = `<p class="card">${t("noAccess")}</p>`);
  const a = id && id !== "new" ? (await store.get("announcements", id)) || {} : { start: today() };
  main.innerHTML = `<header class="ph"><a class="back" href="#/announcements">← ${t("announcements")}</a><h1>${t(id === "new" ? "new" : "edit")}</h1></header>
  <form id="af" class="card narrow">
    <label class="f"><span>${t("titleLo")}</span><input name="titleLo" lang="lo" value="${esc(a.titleLo || "")}"></label>
    <label class="f"><span>${t("titleEn")}</span><input name="titleEn" value="${esc(a.titleEn || "")}"></label>
    <label class="f"><span>${t("bodyLo")}</span><textarea name="bodyLo" lang="lo" rows="4">${esc(a.bodyLo || "")}</textarea></label>
    <label class="f"><span>${t("bodyEn")}</span><textarea name="bodyEn" rows="4">${esc(a.bodyEn || "")}</textarea></label>
    <div class="fields"><label class="f"><span>${t("showFrom")}</span><input type="date" name="start" value="${esc(a.start || "")}"></label>
      <label class="f"><span>${t("showUntil")}</span><input type="date" name="end" value="${esc(a.end || "")}"></label></div>
    <label class="chk"><input type="checkbox" name="pinned" ${a.pinned ? "checked" : ""}> ${t("pinned")}</label>
    <label class="chk"><input type="checkbox" name="public" ${a.public ? "checked" : ""}> ${t("publicToo")}</label>
    <div class="row"><button class="btn">${t("save")}</button>${a.id ? `<button type="button" class="btn ghost danger" id="del">${t("del")}</button>` : ""}</div>
  </form>`;
  const f = $("#af");
  f.onsubmit = async e => {
    e.preventDefault();
    const x = { titleLo: f.titleLo.value.trim(), titleEn: f.titleEn.value.trim(), bodyLo: f.bodyLo.value.trim(), bodyEn: f.bodyEn.value.trim(),
      start: f.start.value, end: f.end.value, pinned: f.pinned.checked, public: f.public.checked, author: a.author || me.name || "", updated: new Date().toISOString() };
    if (!x.titleLo && !x.titleEn) return f.titleLo.focus();
    if (a.id) await store.put("announcements", a.id, x); else await store.add("announcements", x);
    invalidate("announcements"); toast(t("saved")); location.hash = "#/announcements";
  };
  const del = $("#del"); if (del) del.onclick = async () => { if (confirm(t("confirmDel"))) { await store.del("announcements", a.id); invalidate("announcements"); location.hash = "#/announcements"; } };
}

/* ----- meetings ----- */
const MTYPES = { board: "mtBoard", business: "mtBusiness", ministry: "mtMinistry", other: "mtOther" };
function meetCard(m) {
  const acts = (m.actions || "").split("\n").filter(s => s.trim());
  const open = acts.filter(s => !/^\s*\[x\]/i.test(s)).length;
  return `<a class="card meet" href="#/meeting/${m.id}"><div class="meta">${fmtAny(m.date)} · ${t(MTYPES[m.kind] || "mtOther")}${m.visibility === "leaders" ? ` · <span class="tag">${t("visLeaders")}</span>` : ""}</div>
    <h3>${esc(m.title || t(MTYPES[m.kind] || "mtOther"))}</h3>${acts.length ? `<div class="muted sm">${t("actions")}: ${open} / ${acts.length}</div>` : ""}</a>`;
}
async function meetingsView(main) {
  const ms = (await all("meetings")).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("meetings")}</h1>${can.edit() ? `<div class="tabs"><a class="btn sm" href="#/meeting/new">${t("new")}</a></div>` : ""}</header>
    ${ms.length ? `<div class="cards">${ms.map(meetCard).join("")}</div>` : `<p class="muted">${t("empty")}</p>`}`;
}
function actionsHTML(s) {
  return `<ul class="acts">${(s || "").split("\n").filter(x => x.trim()).map(x => {
    const done = /^\s*\[x\]/i.test(x); return `<li class="${done ? "done" : ""}"><span class="box">${done ? "✓" : ""}</span>${esc(x.replace(/^\s*\[[x ]?\]\s*/i, ""))}</li>`; }).join("")}</ul>`;
}
async function meetingView(main, id, mode) {
  const m = id && id !== "new" ? (await store.get("meetings", id)) || {} : { date: today(), kind: "board", visibility: "members" };
  const ed = can.edit() && (id === "new" || mode === "edit");
  if (!ed) {
    main.innerHTML = `<header class="ph"><a class="back" href="#/meetings">← ${t("meetings")}</a><div class="eyebrow">${fmtAny(m.date)} · ${t(MTYPES[m.kind] || "mtOther")}</div><h1>${esc(m.title || "")}</h1>
      ${can.edit() ? `<div class="tabs"><a class="btn sm" href="#/meeting/${id}/edit">${t("edit")}</a></div>` : ""}</header>
      <div class="doc card">
        ${m.attendees ? `<h4>${t("attendees")}</h4><p>${nl(m.attendees)}</p>` : ""}
        ${m.agenda ? `<h4>${t("agenda")}</h4><p>${linkify(m.agenda)}</p>` : ""}
        ${m.notes ? `<h4>${t("minutes")}</h4><p>${linkify(m.notes)}</p>` : ""}
        ${m.decisions ? `<h4>${t("decisions")}</h4><p>${linkify(m.decisions)}</p>` : ""}
        ${m.actions ? `<h4>${t("actions")}</h4>${actionsHTML(m.actions)}` : ""}
      </div>`;
    return;
  }
  const area = (k, label, rows = 5, help = "") => `<label class="f"><span>${label}</span><textarea name="${k}" rows="${rows}">${esc(m[k] || "")}</textarea>${help ? `<small class="hint">${help}</small>` : ""}</label>`;
  main.innerHTML = `<header class="ph"><a class="back" href="#/meetings">← ${t("meetings")}</a><h1>${t(id === "new" ? "new" : "edit")}</h1></header>
  <form id="mf" class="card narrow">
    <div class="fields"><label class="f"><span>${t("date")}</span><input type="date" name="date" value="${esc(m.date || "")}"></label>
      <label class="f"><span>${t("kind")}</span><select name="kind">${Object.entries(MTYPES).map(([k, s]) => `<option value="${k}" ${m.kind === k ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label></div>
    <label class="f"><span>${t("title")}</span><input name="title" value="${esc(m.title || "")}"></label>
    <label class="f"><span>${t("visibility")}</span><select name="visibility"><option value="members">${t("visMembers")}</option><option value="leaders" ${m.visibility === "leaders" ? "selected" : ""}>${t("visLeaders")}</option></select></label>
    ${area("attendees", t("attendees"), 2)}${area("agenda", t("agenda"), 5)}${area("notes", t("minutes"), 8)}${area("decisions", t("decisions"), 4)}${area("actions", t("actions"), 4, t("actionsHelp"))}
    <div class="row"><button class="btn">${t("save")}</button>${m.id ? `<button type="button" class="btn ghost danger" id="del">${t("del")}</button>` : ""}</div>
  </form>`;
  const f = $("#mf");
  f.onsubmit = async e => {
    e.preventDefault();
    const x = Object.fromEntries(["date", "kind", "title", "visibility", "attendees", "agenda", "notes", "decisions", "actions"].map(k => [k, f[k].value.trim()]));
    x.author = m.author || me.name || ""; x.updated = new Date().toISOString();
    const nid = m.id ? (await store.put("meetings", m.id, x), m.id) : await store.add("meetings", x);
    invalidate("meetings"); toast(t("saved")); location.hash = "#/meeting/" + nid;
  };
  const del = $("#del"); if (del) del.onclick = async () => { if (confirm(t("confirmDel"))) { await store.del("meetings", m.id); invalidate("meetings"); location.hash = "#/meetings"; } };
}

/* ----- files & links ----- */
const FKINDS = { slides: "fkSlides", video: "fkVideo", music: "fkMusic", photos: "fkPhotos", doc: "fkDoc", other: "fkOther" };
async function filesView(main, filter) {
  const fs = (await all("resources")).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const shown = filter && FKINDS[filter] ? fs.filter(x => x.kind === filter) : fs;
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("files")}</h1>
    <div class="tabs"><a href="#/files" class="${!filter ? "on" : ""}">${t("all")}</a>${Object.entries(FKINDS).map(([k, s]) => `<a href="#/files/${k}" class="${filter === k ? "on" : ""}">${t(s)}</a>`).join("")}</div></header>
  <form id="ff" class="card addrow">
    <input name="title" placeholder="${t("title")}" required>
    <input name="url" type="url" placeholder="https://…" required>
    <select name="kind">${Object.entries(FKINDS).map(([k, s]) => `<option value="${k}">${t(s)}</option>`).join("")}</select>
    <input name="date" type="date" value="${nextSabbath()}">
    <button class="btn">${t("add")}</button>
    <small class="hint">${t("urlHelp")}</small>
  </form>
  ${shown.length ? `<ul class="files">${shown.map(x => `<li><span class="tag">${t(FKINDS[x.kind] || "fkOther")}</span>
    <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><span class="muted sm">${fmtAny(x.date)} · ${esc(x.addedByName || "")}</span>
    ${can.edit() || x.addedBy === user.uid ? `<button class="x" data-del="${x.id}" aria-label="${t("del")}">×</button>` : ""}</li>`).join("")}</ul>` : `<p class="muted">${t("empty")}</p>`}`;
  const f = $("#ff");
  f.onsubmit = async e => {
    e.preventDefault();
    if (!/^https?:\/\//.test(f.url.value)) return f.url.focus();
    await store.add("resources", { title: f.title.value.trim(), url: f.url.value.trim(), kind: f.kind.value, date: f.date.value, addedBy: user.uid, addedByName: me.person || me.name || "", created: new Date().toISOString() });
    invalidate("resources"); toast(t("saved")); route();
  };
  main.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (confirm(t("confirmDel"))) { await store.del("resources", b.dataset.del); invalidate("resources"); route(); } });
}

/* ----- people ----- */
async function peopleView(main) {
  const ps = (await all("people")).sort((a, b) => (a.team ? 1 : 0) - (b.team ? 1 : 0) || a.name.localeCompare(b.name));
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("people")}</h1>${can.edit() ? `<div class="tabs"><a class="btn sm" href="#/person/new">${t("add")}</a></div>` : ""}</header>
    <input class="search" id="q" placeholder="${t("search")}…">
    <div class="people">${ps.map(p => `<a class="card person" ${can.edit() ? `href="#/person/${p.id}"` : ""} data-s="${esc((p.name + " " + (p.nameLo || "") + " " + (p.ministries || "")).toLowerCase())}">
      <span class="av">${esc((p.name || "?")[0])}</span><div><b>${esc(p.name)}</b>${p.nameLo ? ` <span lang="lo">${esc(p.nameLo)}</span>` : ""}
      ${p.ministries ? `<div class="sm muted">${esc(p.ministries)}</div>` : ""}
      ${p.phone ? `<div class="sm"><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a></div>` : ""}</div></a>`).join("")}</div>`;
  $("#q").oninput = e => { const q = e.target.value.toLowerCase(); main.querySelectorAll(".person").forEach(el => el.hidden = !el.dataset.s.includes(q)); };
}
async function personEdit(main, id) {
  if (!can.edit()) return (main.innerHTML = `<p class="card">${t("noAccess")}</p>`);
  const p = id !== "new" ? (await store.get("people", id)) || {} : {};
  main.innerHTML = `<header class="ph"><a class="back" href="#/people">← ${t("people")}</a><h1>${esc(p.name || t("new"))}</h1></header>
  <form id="pf" class="card narrow">
    ${["name", "nameLo", "phone", "email", "ministries"].map(k => `<label class="f"><span>${t(k)}</span><input name="${k}" value="${esc(p[k] || "")}"></label>`).join("")}
    <label class="f"><span>${t("notes")}</span><textarea name="notes" rows="3">${esc(p.notes || "")}</textarea></label>
    <div class="row"><button class="btn">${t("save")}</button>${p.id ? `<button type="button" class="btn ghost danger" id="del">${t("del")}</button>` : ""}</div></form>`;
  const f = $("#pf");
  f.onsubmit = async e => {
    e.preventDefault();
    const x = { ...p, ...Object.fromEntries(["name", "nameLo", "phone", "email", "ministries", "notes"].map(k => [k, f[k].value.trim()])) }; delete x.id;
    if (!x.name) return f.name.focus();
    if (p.id) await store.put("people", p.id, x); else await store.add("people", x);
    invalidate("people"); toast(t("saved")); location.hash = "#/people";
  };
  const del = $("#del"); if (del) del.onclick = async () => { if (confirm(t("confirmDel"))) { await store.del("people", p.id); invalidate("people"); location.hash = "#/people"; } };
}

/* ----- users (admin) ----- */
async function adminView(main) {
  if (!can.admin()) return (main.innerHTML = `<p class="card">${t("noAccess")}</p>`);
  const [us0, invs] = await Promise.all([store.list("users"), store.list("invites")]);
  const us = us0.sort((a, b) => (a.role === "pending" ? -1 : 0) - (b.role === "pending" ? -1 : 0) || String(a.name).localeCompare(String(b.name)));
  const roles = [["pending", "rPending"], ["member", "rMember"], ["editor", "rEditor"], ["admin", "rAdmin"]];
  const signed = new Set(us.map(u => (u.email || "").toLowerCase()));
  const opts = sel => roles.filter(([r]) => r !== "pending").map(([r, s]) => `<option value="${r}" ${sel === r ? "selected" : ""}>${t(s)}</option>`).join("");
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("admin")}</h1></header><p class="hint">${t("roleHelp")}</p>
    <div class="cards">${us.map(u => `<div class="card user ${u.role === "pending" ? "pend" : ""}">
      ${u.photo ? `<img src="${esc(u.photo)}" alt="">` : `<span class="av">${esc((u.name || "?")[0])}</span>`}
      <div><b>${esc(u.name || "")}</b><div class="sm muted">${esc(u.email || "")}${u.person ? ` · ${esc(u.person)}` : ""}</div></div>
      <select data-uid="${u.id}" ${u.id === user.uid ? "disabled" : ""}>${roles.map(([r, s]) => `<option value="${r}" ${u.role === r ? "selected" : ""}>${t(s)}</option>`).join("")}</select></div>`).join("")}</div>
    <section class="blk"><div class="sh"><h2 class="bi">${both("invites")}</h2></div><p class="hint">${t("invitesHelp")}</p>
      <form id="inv" class="card addrow">
        <input name="email" type="email" placeholder="${t("email")}" required>
        <input name="person" list="ppl3" placeholder="${t("scheduleName")}">
        <select name="role">${opts("member")}</select><span></span>
        <button class="btn">${t("add")}</button>
      </form>
      <datalist id="ppl3">${(await all("people")).map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
      <ul class="files">${invs.map(i => `<li><b>${esc(i.id)}</b><span class="muted sm">${esc(i.person || "")} · ${t({ member: "rMember", editor: "rEditor", admin: "rAdmin" }[i.role] || "rMember")}</span>
        ${signed.has(i.id) ? `<span class="tag">✓</span>` : ""}<button class="x" data-inv="${esc(i.id)}" aria-label="${t("del")}">×</button></li>`).join("")}</ul>
    </section>`;
  main.querySelectorAll("select[data-uid]").forEach(s => s.onchange = async () => { await store.merge("users", s.dataset.uid, { role: s.value }); toast(t("saved")); });
  const f = $("#inv");
  f.onsubmit = async e => {
    e.preventDefault();
    const em = f.email.value.trim().toLowerCase();
    await store.put("invites", em, { role: f.role.value, person: f.person.value.trim(), by: me.name || "", created: new Date().toISOString() });
    // already signed in and waiting? approve now
    const u = us.find(x => (x.email || "").toLowerCase() === em && x.role === "pending");
    if (u) await store.merge("users", u.id, { role: f.role.value });
    toast(t("saved")); route();
  };
  main.querySelectorAll("[data-inv]").forEach(b => b.onclick = async () => { if (confirm(t("confirmDel"))) { await store.del("invites", b.dataset.inv); route(); } });
}

/* ----- profile ----- */
async function profileView(main) {
  const ps = await all("people");
  main.innerHTML = `<header class="ph"><h1 class="bi">${both("profile")}</h1></header>
  <form id="prf" class="card narrow">
    <div class="me big">${user.photo ? `<img src="${esc(user.photo)}" alt="">` : ""}<div><b>${esc(user.name)}</b><div class="muted sm">${esc(user.email)} · ${t({ pending: "rPending", member: "rMember", editor: "rEditor", admin: "rAdmin" }[me.role])}</div></div></div>
    <label class="f"><span>${t("scheduleName")}</span><input name="person" list="ppl2" value="${esc(me.person || "")}"><small class="hint">${t("scheduleNameHelp")}</small></label>
    <datalist id="ppl2">${ps.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
    <div class="row"><button class="btn">${t("save")}</button><button type="button" class="btn ghost" id="so">${t("signOut")}</button></div>
  </form>
  <p class="card narrow"><a href="guide.pdf" target="_blank" rel="noopener">📘 ${t("guide")}</a> <span class="muted sm">· PDF</span></p>`;
  const f = $("#prf");
  f.onsubmit = async e => { e.preventDefault(); me.person = f.person.value.trim(); await store.merge("users", user.uid, { person: me.person }); shell(); toast(t("saved")); };
  $("#so").onclick = () => store.signOut();
}

/* ---------------- start ---------------- */
document.addEventListener("click", e => {
  const b = e.target.closest(".lang button"); if (b) return setLang(b.dataset.l);
  const s = e.target.closest("[data-signin]");
  if (s) store.signIn(s.dataset.signin).catch(err => toast(err.code === "auth/popup-closed-by-user" ? "" : (err.message || String(err))));
});
window.addEventListener("hashchange", route);
setLang(lang);
store = await openStore();
store.onAuth(async u => {
  user = u; me = null;
  Object.keys(cache).forEach(invalidate);
  if (u) { try { me = await store.ensureProfile(u); } catch (e) { console.error(e); toast(e.message); } }
  shell(); route();
});
