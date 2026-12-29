// Member page: signs in with the saved Google login and loads the full site from Firestore.
// The A2–B1 content is not in this repository. firebase/firestore.rules decides who may read it:
// accounts with a running membership in members/{uid}, and developers.
import * as F from "../assets/firebase-13.5.1.js";

const FB_CONFIG = {apiKey:"AIzaSyAcxGGLLa-qwCuJRME41h_oHznGp8fQM4s",authDomain:"sts-deutsch.firebaseapp.com",projectId:"sts-deutsch",storageBucket:"sts-deutsch.firebasestorage.app",messagingSenderId:"42441929130",appId:"1:42441929130:web:d508bc74699f451a413bd3"}; // same value as FB_CONFIG in ../index.html
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const TEST = LOCAL && window.ST_FB_TEST || null; // Firebase emulators only
const CACHE = "st-member-page";
const box = document.getElementById("box");

const leave = () => { try { localStorage.removeItem("stl-member"); } catch { } location.replace("../?stay"); };
const wipe = () => window.caches ? caches.delete(CACHE).catch(() => { }) : Promise.resolve();
function fail(text) {
  box.innerHTML = '<p></p><button type="button">ลองใหม่ · Try again</button><a href="../?stay">หน้าเว็บฟรี · Free site</a>';
  box.querySelector("p").textContent = text;
  box.querySelector("button").onclick = () => location.reload();
}

async function unpack(text) {
  const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

// The index is always read from the server, so an expired membership is noticed on every visit.
// The page itself comes from the browser's cache while the version is the same.
async function page(db) {
  const ref = id => F.doc(db, "memberContent", id);
  const index = await F.runTransaction(db, tx => tx.get(ref("index")));
  if (!index.exists()) return null;
  const {version, parts, stamp, page: name} = index.data(), key = new URL("cache/" + encodeURIComponent(version + "-" + stamp), location.href).href;
  const cache = window.caches ? await caches.open(CACHE).catch(() => null) : null;
  const hit = cache && await cache.match(key);
  if (hit) return hit.text();
  const docs = await F.runTransaction(db, async tx => {
    const now = await tx.get(ref("index"));
    if (now.data().stamp !== stamp) throw new Error("changed");
    return Promise.all(Array.from({length: parts}, (_, i) => tx.get(ref(name + i))));
  });
  const html = await unpack(docs.map(d => d.data().text).join(""));
  if (cache) { await wipe(); await caches.open(CACHE).then(c => c.put(key, new Response(html))).catch(() => { }); }
  return html;
}

const app = F.initializeApp(TEST ? TEST.config : FB_CONFIG), auth = F.getAuth(app), db = F.getFirestore(app);
if (TEST) {
  F.connectAuthEmulator(auth, TEST.auth, {disableWarnings: true});
  F.connectFirestoreEmulator(db, "127.0.0.1", TEST.fsPort);
}
const stop = F.onAuthStateChanged(auth, async user => {
  stop();
  if (!user) { await wipe(); leave(); return; }
  try {
    const html = await page(db);
    if (!html) { fail("ยังไม่มีบทเรียนสมาชิกในระบบ · The member lessons are not uploaded yet."); return; }
    document.open(); document.write(html); document.close();
  } catch (e) {
    console.warn("member page", e && e.code || e);
    if (e && e.code === "permission-denied") { await wipe(); leave(); }
    else fail("เปิดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่ · Could not load. Check your internet.");
  }
});
