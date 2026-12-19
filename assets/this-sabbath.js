// "This Sabbath" on the public page: sermon (from the member area's public summary),
// public announcements, and this week's Sabbath School lesson in Lao and English.
import { FIREBASE } from "../members/config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const now = new Date(), today = iso(now);
const sab = new Date(now); sab.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7));
const sabIso = iso(sab), fri = new Date(sab); fri.setDate(sab.getDate() - 1);
const friIso = iso(fri);
const MONTHS_LO = ["ມັງກອນ","ກຸມພາ","ມີນາ","ເມສາ","ພຶດສະພາ","ມິຖຸນາ","ກໍລະກົດ","ສິງຫາ","ກັນຍາ","ຕຸລາ","ພະຈິກ","ທັນວາ"];
const bi = (lo, en) => `<span lang="lo">${esc(lo || en)}</span><span lang="en">${esc(en || lo)}</span>`;

const FS = `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents`;
const key = FIREBASE.apiKey ? `key=${FIREBASE.apiKey}` : "";
const val = v => v == null ? null : "stringValue" in v ? v.stringValue : "booleanValue" in v ? v.booleanValue : null;
const flat = doc => Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)]));

async function week() {
  if (!FIREBASE.apiKey) return null;
  const r = await fetch(`${FS}/publicSchedule/${sabIso}?${key}`);
  return r.ok ? flat(await r.json()) : null;
}
async function announcements() {
  if (!FIREBASE.apiKey) return [];
  const r = await fetch(`${FS}:runQuery?${key}`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "announcements" }],
      where: { fieldFilter: { field: { fieldPath: "public" }, op: "EQUAL", value: { booleanValue: true } } } } }) });
  if (!r.ok) return [];
  return (await r.json()).filter(x => x.document).map(x => flat(x.document))
    .filter(a => (!a.start || a.start <= today) && (!a.end || a.end >= today));
}
const dmy = s => { const [d, m, y] = s.split("/"); return `${y}-${m}-${d}`; };
async function lesson() {
  const api = "https://sabbath-school.adventech.io/api/v2/";
  const qs = await (await fetch(api + "lo/quarterlies/index.json")).json();
  const q = qs.filter(x => /^\d{4}-0\d$/.test(x.id)).find(x => dmy(x.start_date) <= friIso && friIso <= dmy(x.end_date));
  if (!q) return null;
  const { lessons } = await (await fetch(api + `lo/quarterlies/${q.id}/index.json`)).json();
  const l = lessons.find(x => dmy(x.end_date) === friIso);
  if (!l) return null;
  let en = "";
  try { en = (await (await fetch(api + `en/quarterlies/${q.id}/lessons/${l.id}/index.json`)).json()).lesson.title; } catch {}
  return { n: l.id, lo: l.title, en, q: q.id };
}

const [w, anns, L] = await Promise.all([week().catch(() => null), announcements().catch(() => []), lesson().catch(() => null)]);
const cards = [];
if (w && (w.sermonTitleLo || w.sermonTitleEn)) cards.push(`<div class="card"><div class="body">
  <span class="chip t">${bi("ເທດສະໜາ", "Sermon")} · 11:00</span><h3>${bi(w.sermonTitleLo, w.sermonTitleEn)}</h3>
  ${w.sermon ? `<p>${esc(w.sermon)}</p>` : ""}${w.scriptureRef ? `<p>${esc(w.scriptureRef)}</p>` : ""}
  <a class="more t" href="https://www.youtube.com/@LaoHollandSDAChurch/streams">${bi("ເບິ່ງສົດ →", "Watch live →")}</a></div></div>`);
if (L) cards.push(`<div class="card"><div class="body">
  <span class="chip t">${bi("ໂຮງຮຽນວັນສະບາໂຕ", "Sabbath School")} · 10:00</span>
  <h3 class="t">${bi(`ບົດທີ ${+L.n}: ${L.lo}`, `Lesson ${+L.n}: ${L.en || L.lo}`)}</h3>
  <p class="t">${bi("ອ່ານ ແລະ ສຶກສາບົດຮຽນກ່ອນວັນສະບາໂຕ.", "Read and study the lesson before Sabbath.")}</p>
  <a class="more t" href="https://sabbath-school.adventech.io/lo/${L.q}/${L.n}">${bi("ອ່ານບົດຮຽນ (ລາວ) →", "Read the lesson (Lao) →")}</a>
  <a class="more t" href="https://sabbath-school.adventech.io/en/${L.q}/${L.n}">${bi("ອ່ານບົດຮຽນ (ອັງກິດ) →", "Read the lesson (English) →")}</a></div></div>`);
for (const a of anns) cards.push(`<div class="card"><div class="body"><span class="chip t">${bi("ປະກາດ", "Announcement")}</span>
  <h3 class="t">${bi(a.titleLo, a.titleEn)}</h3><p class="t">${bi(a.bodyLo, a.bodyEn)}</p></div></div>`);

if (cards.length) {
  document.getElementById("sab-date").innerHTML =
    `<span lang="lo">ວັນເສົາທີ ${sab.getDate()} ${MONTHS_LO[sab.getMonth()]} ${sab.getFullYear()}</span><span lang="en">${esc(sab.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))}</span>`;
  const box = document.getElementById("sab-cards");
  box.innerHTML = cards.join("");
  box.classList.add("t");
  document.getElementById("sabbath").hidden = false;
}
