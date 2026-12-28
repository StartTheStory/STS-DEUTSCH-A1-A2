// Developer page: signs in with Google and loads unreleased levels from Firestore.
// The content itself is never in this repository. firebase/firestore.rules decides who may read it:
// only accounts that have a document in developers/{uid}.
import * as F from "../assets/firebase-13.5.1.js";

const FB_CONFIG = {apiKey:"AIzaSyAcxGGLLa-qwCuJRME41h_oHznGp8fQM4s",authDomain:"sts-deutsch.firebaseapp.com",projectId:"sts-deutsch",storageBucket:"sts-deutsch.firebasestorage.app",messagingSenderId:"42441929130",appId:"1:42441929130:web:d508bc74699f451a413bd3"}; // same value as FB_CONFIG in ../index.html
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const TEST = LOCAL && window.ST_FB_TEST || null; // Firebase emulators only
const CONFIG = TEST ? TEST.config : FB_CONFIG;
const CHUNK = 200000;                         // characters; a Firestore document holds at most 1 MiB

const view = document.getElementById("view");
const site = '<p><a class="btn" href="../">← กลับหน้าเว็บหลัก</a> <a class="btn" href="members.html">จัดการสมาชิก</a></p>';
let auth, db, started = false;

function show(title, text, extra = "") {
  view.innerHTML = `<div class="box"><h2></h2><p></p>${extra}</div>${site}`;
  view.querySelector("h2").textContent = title;
  view.querySelector("p").textContent = text;
}

const item = id => F.doc(db, "devContent", id);

// All reads happen in one transaction, so a new import can never be mixed with an old one.
function readContent() {
  return F.runTransaction(db, async tx => {
    const index = await tx.get(item("index"));
    if (!index.exists()) return null;
    const {version, parts} = index.data(), levels = {};
    for (const [level, n] of Object.entries(parts)) {
      const docs = await Promise.all(Array.from({length: n}, (_, i) => tx.get(item(`${level}-${i}`))));
      levels[level] = JSON.parse(docs.map(d => d.data().text).join(""));
    }
    return {version, levels};
  });
}

function writeContent({version, levels}) {
  return F.runTransaction(db, async tx => {
    const parts = {};
    for (const [level, data] of Object.entries(levels)) {
      const text = JSON.stringify(data);
      parts[level] = Math.ceil(text.length / CHUNK);
      for (let i = 0; i < parts[level]; i++) tx.set(item(`${level}-${i}`), {text: text.slice(i * CHUNK, (i + 1) * CHUNK)});
    }
    tx.set(item("index"), {version, parts, updatedAt: F.serverTimestamp()});
  });
}

function importBox() {
  const box = document.createElement("div");
  box.className = "box";
  box.innerHTML = '<h3>นำเข้าเนื้อหา</h3><p><label>เลือกไฟล์ st-deutsch-b2-c2.json<br><input type="file" accept=".json,application/json"></label></p><p role="status"></p>';
  const status = box.querySelector("[role=status]");
  box.querySelector("input").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    status.textContent = "กำลังบันทึก…";
    try {
      const content = JSON.parse(await file.text());
      if (!content.version || !content.levels || !Object.keys(content.levels).length) throw new Error("format");
      await writeContent(content);
      location.reload();
    } catch (err) {
      console.warn("import", err);
      status.textContent = err instanceof SyntaxError || err.message === "format" ? "ไฟล์นี้ใช้ไม่ได้ เลือกไฟล์ที่ชื่อ st-deutsch-b2-c2.json" : "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง";
    }
  };
  return box;
}

async function open() {
  show("กำลังโหลด…", "");
  let content;
  try {
    content = await readContent();
  } catch (err) {
    if (err.code === "permission-denied") {
      // The UID is what the owner enters in developers/{uid} to add this account.
      show("หน้านี้เฉพาะผู้พัฒนา", "บัญชีนี้ไม่มีสิทธิ์เปิดหน้านี้", '<p>รหัสบัญชี (UID): <code></code></p><button class="btn" type="button">คัดลอกรหัส</button>');
      const uid = auth.currentUser.uid, copy = view.querySelector("button");
      view.querySelector("code").textContent = uid;
      copy.onclick = () => navigator.clipboard.writeText(uid).then(() => { copy.textContent = "คัดลอกแล้ว"; });
    }
    else { console.warn("dev content", err); show("โหลดไม่สำเร็จ", "ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้านี้"); }
    return;
  }
  if (!content) {
    show("ยังไม่มีเนื้อหา", "นำเข้าไฟล์เนื้อหาครั้งแรกด้านล่าง");
    view.append(importBox());
    return;
  }
  started = true;
  window.LEVELS = content.levels;
  window.SITE_VERSION = content.version;
  window.STORE_KEY = "sts-dev-b2c2";          // sts- keys are saved to the account by the main site
  const app = document.createElement("script");
  app.src = "app.js";
  app.onload = () => {
    const tools = document.createElement("footer"), more = document.createElement("details");
    tools.style.cssText = "max-width:900px;margin:32px auto;padding:0 16px";
    more.innerHTML = "<summary>เครื่องมือผู้พัฒนา</summary>";
    more.append(importBox());
    tools.innerHTML = site;
    tools.append(more);
    view.after(tools);
  };
  document.body.append(app);
}

function askSignIn() {
  show("หน้านี้เฉพาะผู้พัฒนา", "ล็อกอินด้วยบัญชีผู้พัฒนาก่อน", '<button class="btn main" type="button">ล็อกอินด้วย Google</button>');
  view.querySelector("button").onclick = () => {
    const google = new F.GoogleAuthProvider();
    google.setCustomParameters({prompt: "select_account"});
    F.signInWithPopup(auth, google).catch(err => console.warn("login", err.code));
  };
}

if (!CONFIG) {
  show("ยังไม่เปิดใช้", "หน้านี้จะใช้ได้หลังเปิดระบบล็อกอิน Google");
} else {
  const app = F.initializeApp(CONFIG);
  auth = F.getAuth(app);
  db = F.getFirestore(app);
  if (TEST) {
    F.connectAuthEmulator(auth, TEST.auth, {disableWarnings: true});
    F.connectFirestoreEmulator(db, "127.0.0.1", TEST.fsPort);
  }
  F.onAuthStateChanged(auth, user => {
    if (started) location.reload();           // signed out or switched account in another tab
    else if (user) open();
    else askSignIn();
  });
}
