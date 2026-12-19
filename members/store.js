// Data layer. Firebase (Auth + Firestore) when configured; otherwise a demo store kept in this browser.
import { FIREBASE } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/12.6.0/";
const demoWanted = new URLSearchParams(location.search).has("demo") || !FIREBASE.apiKey;

export const LEADER_ROLES = ["editor", "admin"];
export const MEMBER_ROLES = ["member", "editor", "admin"];

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ---------------- demo store ---------------- */
function demoStore() {
  const K = "lc_demo_db", U = "lc_demo_user";
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const dump = db => localStorage.setItem(K, JSON.stringify(db));
  let listeners = [];
  const user = () => { try { return JSON.parse(localStorage.getItem(U)); } catch { return null; } };
  const emit = () => listeners.forEach(f => f(user()));
  return {
    demo: true,
    onAuth(cb) { listeners.push(cb); setTimeout(() => cb(user()), 0); },
    async signIn(provider) {
      const u = { uid: "demo-admin", name: "Demo Admin", email: "demo@example.org", photo: "", provider };
      localStorage.setItem(U, JSON.stringify(u));
      const db = load(); db.users = db.users || {};
      db.users[u.uid] = db.users[u.uid] || { name: u.name, email: u.email, role: "admin", person: "Brother Robert" };
      dump(db); emit();
    },
    async signOut() { localStorage.removeItem(U); emit(); },
    async get(col, id) { const v = (load()[col] || {})[id]; return v ? { id, ...v } : null; },
    async list(col) { return Object.entries(load()[col] || {}).map(([id, v]) => ({ id, ...v })); },
    async put(col, id, data) { const db = load(); (db[col] = db[col] || {})[id] = { ...data }; dump(db); return id; },
    async merge(col, id, data) { const db = load(); db[col] = db[col] || {}; db[col][id] = { ...(db[col][id] || {}), ...data }; dump(db); return id; },
    async add(col, data) { return this.put(col, newId(), data); },
    async del(col, id) { const db = load(); if (db[col]) delete db[col][id]; dump(db); },
    async ensureProfile(u) { return this.get("users", u.uid); },
  };
}

/* ---------------- Firebase store ---------------- */
async function firebaseStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js"),
  ]);
  const app = initializeApp(FIREBASE);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let role = null;
  const clean = d => JSON.parse(JSON.stringify(d)); // drop undefined
  return {
    demo: false,
    onAuth(cb) {
      A.onAuthStateChanged(auth, u => cb(u && { uid: u.uid, name: u.displayName || "", email: u.email || "", photo: u.photoURL || "" }));
    },
    async signIn(provider) {
      const p = provider === "facebook" ? new A.FacebookAuthProvider() : new A.GoogleAuthProvider();
      if (provider === "facebook") p.addScope("email");
      await A.signInWithPopup(auth, p);
    },
    async signOut() { role = null; await A.signOut(auth); },
    async get(col, id) { const s = await F.getDoc(F.doc(db, col, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    async list(col) {
      // Members may only read meeting notes marked for all members; Firestore needs the query to say so.
      let q = F.collection(db, col);
      if (col === "meetings" && !LEADER_ROLES.includes(role)) q = F.query(q, F.where("visibility", "==", "members"));
      const s = await F.getDocs(q);
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async put(col, id, data) { await F.setDoc(F.doc(db, col, id), clean(data)); return id; },
    async merge(col, id, data) { await F.setDoc(F.doc(db, col, id), clean(data), { merge: true }); return id; },
    async add(col, data) { const r = await F.addDoc(F.collection(db, col), clean(data)); return r.id; },
    async del(col, id) { await F.deleteDoc(F.doc(db, col, id)); },
    async ensureProfile(u) {
      // An admin may have invited this email address with a role (invites/<email>).
      let inv = null;
      const em = (u.email || "").trim().toLowerCase();
      if (em) { try { inv = await this.get("invites", em); } catch {} }
      let p = await this.get("users", u.uid);
      if (!p) {
        p = { name: u.name, email: em, photo: u.photo, role: inv?.role || "pending", created: new Date().toISOString() };
        if (inv?.person) p.person = inv.person;
        await this.put("users", u.uid, p);
        p.id = u.uid;
      } else if (p.role === "pending" && inv?.role) {
        await this.merge("users", u.uid, { role: inv.role, ...(inv.person && !p.person ? { person: inv.person } : {}) });
        p.role = inv.role;
      }
      role = p.role;
      return p;
    },
  };
}

export async function openStore() {
  if (demoWanted) return demoStore();
  return firebaseStore();
}
