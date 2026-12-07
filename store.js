// Data layer. Two backends with the same API:
//  - Firebase (Firestore + email sign-in) when config.js is filled in
//  - Local (IndexedDB on this device) in demo mode
import { firebaseConfig } from "./config.js";

export const COLLECTIONS = ["garments", "outfits", "lookbooks", "trips"];
export const isDemo = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("PASTE");

const FB = "https://www.gstatic.com/firebasejs/11.0.0/";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------------- Local (IndexedDB) ---------------- */
function localBackend() {
  let dbp;
  const open = () => (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open("closet", 1);
    r.onupgradeneeded = () => {
      for (const c of [...COLLECTIONS, "photos"]) r.result.createObjectStore(c, { keyPath: "id" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (col, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(col, mode);
      const out = fn(t.objectStore(col));
      t.oncomplete = () => res(out?.result ?? out);
      t.onerror = () => rej(t.error);
    });
  };
  const listeners = {};
  const emit = async (col) => {
    const all = await tx(col, "readonly", (s) => s.getAll());
    (listeners[col] || []).forEach((cb) => cb(all));
  };
  return {
    async init() { return { user: { email: "Demo mode" } }; },
    subscribe(col, cb) { (listeners[col] ??= []).push(cb); emit(col); },
    async add(col, data) { const id = newId(); await tx(col, "readwrite", (s) => s.put({ ...data, id })); emit(col); return id; },
    async update(col, id, patch) {
      const cur = await tx(col, "readonly", (s) => s.get(id));
      await tx(col, "readwrite", (s) => s.put({ ...cur, ...patch, id })); emit(col);
    },
    async remove(col, id) { await tx(col, "readwrite", (s) => s.delete(id)); emit(col); },
    async putPhoto(id, data) { await tx("photos", "readwrite", (s) => s.put({ id, data })); },
    async getPhoto(id) { return (await tx("photos", "readonly", (s) => s.get(id)))?.data; },
    async removePhoto(id) { await tx("photos", "readwrite", (s) => s.delete(id)); },
    async signOut() {},
  };
}

/* ---------------- Firebase ---------------- */
function firebaseBackend() {
  let fs, db, auth, uid, authMod;
  const col = (c) => fs.collection(db, "users", uid, c);
  const ref = (c, id) => fs.doc(db, "users", uid, c, id);
  return {
    async init(showLogin) {
      const { initializeApp } = await import(FB + "firebase-app.js");
      authMod = await import(FB + "firebase-auth.js");
      fs = await import(FB + "firebase-firestore.js");
      const app = initializeApp(firebaseConfig);
      try {
        db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      } catch { db = fs.getFirestore(app); }
      auth = authMod.getAuth(app);
      const user = await new Promise((res) => {
        const stop = authMod.onAuthStateChanged(auth, (u) => { if (u) { stop(); res(u); } else showLogin(async (email, pw) => {
          await authMod.signInWithEmailAndPassword(auth, email, pw);
        }); });
      });
      uid = user.uid;
      return { user };
    },
    subscribe(c, cb) { fs.onSnapshot(col(c), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id })))); },
    async add(c, data) { const id = newId(); fs.setDoc(ref(c, id), data).catch(console.error); return id; },
    async update(c, id, patch) { fs.updateDoc(ref(c, id), patch).catch(console.error); },
    async remove(c, id) { fs.deleteDoc(ref(c, id)).catch(console.error); },
    async putPhoto(id, data) { fs.setDoc(ref("photos", id), { data }).catch(console.error); },
    async getPhoto(id) { const s = await fs.getDoc(ref("photos", id)); return s.exists() ? s.data().data : null; },
    async removePhoto(id) { fs.deleteDoc(ref("photos", id)).catch(console.error); },
    async signOut() { await authMod.signOut(auth); location.reload(); },
  };
}

export const store = isDemo ? localBackend() : firebaseBackend();
