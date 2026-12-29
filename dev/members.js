// Boss's page for memberships: price, requests, members and the upload of the member lessons.
// Nothing here is secret: firebase/firestore.rules only lets developers read or change this data.
import * as F from "../assets/firebase-13.5.1.js?v=2";

const FB_CONFIG = {apiKey:"AIzaSyAcxGGLLa-qwCuJRME41h_oHznGp8fQM4s",authDomain:"sts-deutsch.firebaseapp.com",projectId:"sts-deutsch",storageBucket:"sts-deutsch.firebasestorage.app",messagingSenderId:"42441929130",appId:"1:42441929130:web:d508bc74699f451a413bd3"}; // same value as FB_CONFIG in ../index.html
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const TEST = LOCAL && window.ST_FB_TEST || null; // Firebase emulators only
const CHUNK = 200000;                         // characters per document, the size the B2-C2 import uses
const view = document.getElementById("view");
const app = F.initializeApp(TEST ? TEST.config : FB_CONFIG), auth = F.getAuth(app), db = F.getFirestore(app);
if (TEST) {
  F.connectAuthEmulator(auth, TEST.auth, {disableWarnings: true});
  F.connectFirestoreEmulator(db, "127.0.0.1", TEST.fsPort);
}
const ref = (c, id) => F.doc(db, c, id);
const write = f => F.runTransaction(db, async tx => { await f(tx); });
const day = t => t ? t.toDate().toLocaleDateString("th-TH", {day: "numeric", month: "short", year: "numeric"}) : "";
const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), {textContent: text}, props);
const nav = () => { const p = el("p", ""); p.append(el("a", "← หน้าเว็บหลัก", {className: "btn", href: "../?stay"}), " ", el("a", "B2–C2", {className: "btn", href: "./"})); return p; };
function box(title, ...kids) { const b = el("div", "", {className: "box"}); b.append(el("h2", title), ...kids); return b; }
const show = (...kids) => view.replaceChildren(...kids, nav());

function button(label, job, main) {
  const b = el("button", label, {type: "button", className: main ? "btn main" : "btn"});
  b.onclick = async () => {
    b.disabled = true;
    try { await job(b); } catch (e) { console.warn("members", e); alertText("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง (" + reason(e) + ")"); }
    b.disabled = false;
  };
  return b;
}
let status;
function alertText(t) { if (status) status.textContent = t; }

// What learners can buy. A request stores the choice in front of the payment reference: "m6 · 12345".
const PLANS = [["w1", "1 สัปดาห์"], ["m1", "1 เดือน", 1], ["m6", "6 เดือน", 6], ["y1", "1 ปี", 12]];
const planName = k => (PLANS.find(p => p[0] === k) || [])[1];
function asked(ref) { const m = /^(w1|m1|m6|y1) · ([^]*)$/.exec(ref || ""); return m ? {plan: m[1], ref: m[2]} : {plan: "", ref: ref || ""}; }
// Adds the plan to today, or to the current end when the membership is still running
function until(plan, old) {
  const months = PLANS.find(p => p[0] === plan)[2];
  const now = new Date(), from = old && old.toMillis() > now.getTime() ? old.toDate() : now, d = new Date(from);
  if (!months) { d.setDate(d.getDate() + 7); return F.Timestamp.fromDate(d); }
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== from.getDate()) d.setDate(0);   // 31 Jan + 1 month = end of February
  return F.Timestamp.fromDate(d);
}
const approve = (uid, who, plan) => write(async tx => {
  const m = await tx.get(ref("members", uid)), old = m.exists() ? m.data() : {};
  tx.set(ref("members", uid), {name: who.name || "", email: who.email || "", ref: asked(who.ref).ref || old.ref || "", since: old.since || F.serverTimestamp(), until: old.until === null ? null : until(plan, old.until)});
  tx.delete(ref("requests", uid));
}).then(draw);

function person(uid, d, line, ...buttons) {
  const r = el("div", "", {className: "m-row"}), who = el("div", "");
  who.append(el("strong", d.name || "(ไม่มีชื่อ)"), el("small", d.email || uid), el("small", line));
  r.append(who, ...buttons);
  return r;
}
function twoStep(label, sure, job) {          // no browser dialogs: the first press asks, the second does it
  const b = el("button", label, {type: "button", className: "btn"});
  let armed = 0;
  b.onclick = async () => {
    if (!armed) { armed = setTimeout(() => { armed = 0; b.textContent = label; }, 5000); b.textContent = sure; return; }
    clearTimeout(armed); armed = 0; b.disabled = true;
    try { await job(); } catch (e) { console.warn("members", e); alertText("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง (" + reason(e) + ")"); b.disabled = false; }
  };
  return b;
}

async function pack(text) {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
const reason = e => [e.step, e.code || e.name, e.message].filter(Boolean).join(" · ").slice(0, 300);
// Runs one step of the upload, tries once more after a short wait, and remembers where it failed
async function step(name, job) {
  try { return await job(); } catch (first) {
    console.warn("upload", name, first);
    if (first.code !== "permission-denied") {
      await new Promise(r => setTimeout(r, 2000));
      try { return await job(); } catch (e) { e.step = name; throw e; }
    }
    first.step = name; throw first;
  }
}
async function upload(file, say) {
  const html = await step("read file", () => file.text()), version = (/window\.SITE_VERSION="([^"]+)"/.exec(html) || [])[1];
  if (!version || !html.includes("window.ST_MEMBER=1;")) throw new Error("format");
  const text = await step("pack", () => pack(html)), parts = Math.ceil(text.length / CHUNK);
  // One small request per part, under new names. Members keep the old lessons until the index is
  // written last, so a failed upload changes nothing for them.
  const stamp = Date.now(), page = "page-" + stamp + "-";
  const old = await step("list", () => F.getDocs(F.collection(db, "memberContent")));
  for (let i = 0; i < parts; i++) {
    say("กำลังบันทึก… " + (i + 1) + "/" + parts);
    await step("part " + (i + 1) + "/" + parts, () => write(tx => { tx.set(ref("memberContent", page + i), {text: text.slice(i * CHUNK, (i + 1) * CHUNK)}); }));
  }
  await step("index", () => write(tx => { tx.set(ref("memberContent", "index"), {version, parts, stamp, page}); }));
  for (const d of old.docs) if (d.id !== "index") await write(tx => { tx.delete(ref("memberContent", d.id)); }).catch(e => console.warn("old part", d.id, e));
}

async function draw() {
  let cfg, content, requests, members;
  try {
    [cfg, content, requests, members] = await Promise.all([
      F.runTransaction(db, tx => tx.get(ref("settings", "membership"))),
      F.runTransaction(db, tx => tx.get(ref("memberContent", "index"))),
      F.getDocs(F.collection(db, "requests")), F.getDocs(F.collection(db, "members"))]);
  } catch (e) {
    console.warn("members", e);
    show(box(e.code === "permission-denied" ? "หน้านี้เฉพาะผู้พัฒนา" : "โหลดไม่สำเร็จ", el("p", e.code === "permission-denied" ? "บัญชีนี้ไม่มีสิทธิ์เปิดหน้านี้ หรือกฎใน Firebase ยังเป็นชุดเก่า" : "ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้านี้"),
      el("p", "บัญชี: " + (auth.currentUser.email || "")), button("เปลี่ยนบัญชี", () => F.signOut(auth))));
    return;
  }
  status = el("p", ""); status.setAttribute("role", "status");
  const now = Date.now(), c = cfg.exists() ? cfg.data() : {open: false, prices: {}, pay: ""};

  const rq = box("คำขอสมัคร (" + requests.docs.length + ")");
  if (!requests.docs.length) rq.append(el("p", "ยังไม่มีคำขอ"));
  requests.docs.map(d => [d.id, d.data()]).sort((a, b) => a[1].createdAt.toMillis() - b[1].createdAt.toMillis()).forEach(([uid, d]) => rq.append(person(uid, d, "ขอ: " + (planName(asked(d.ref).plan) || "ไม่ได้ระบุ") + " · อ้างอิง: " + asked(d.ref).ref + " · " + day(d.createdAt),
    ...PLANS.map(([k, name]) => button("อนุมัติ " + name, () => approve(uid, d, k), k === asked(d.ref).plan)),
    twoStep("ปฏิเสธ", "กดอีกครั้งเพื่อปฏิเสธ", () => write(tx => { tx.delete(ref("requests", uid)); }).then(draw)))));

  const mb = box("สมาชิก (" + members.docs.length + ")");
  if (!members.docs.length) mb.append(el("p", "ยังไม่มีสมาชิก"));
  members.docs.map(d => [d.id, d.data()]).forEach(([uid, d]) => mb.append(person(uid, d,
    !d.until ? "ตลอดชีพ" : (d.until.toMillis() > now ? "ถึง " : "หมดอายุ ") + day(d.until),
    ...(d.until ? PLANS.map(([k, name]) => button("+" + name, () => approve(uid, d, k))) : []),
    twoStep("ยกเลิกสมาชิก", "กดอีกครั้งเพื่อยกเลิก", () => write(tx => { tx.delete(ref("members", uid)); }).then(draw)))));

  const prices = PLANS.map(([k, name]) => [k, name, el("input", "", {type: "text", value: (c.prices || {})[k] || "", maxLength: 100})]), pay = el("textarea", "", {value: c.pay, rows: 4, maxLength: 2000}), open = el("input", "", {type: "checkbox", checked: !!c.open});
  const label = (t, i) => { const l = el("label", t); l.append(i); return l; };
  const st = box("ราคาและการรับสมัคร", el("p", "ใส่ราคาพร้อมสกุลเงิน ช่องที่เว้นว่างจะไม่แสดงให้ผู้เรียนเลือก"), ...prices.map(([, name, i]) => label("ราคา " + name, i)), label("วิธีชำระเงินที่แสดงในเว็บ", pay), label("เปิดรับสมัคร ", open),
    button("บันทึก", async () => {
      const set = {};
      for (const [k, , i] of prices) if (i.value.trim()) set[k] = i.value.trim();
      if (open.checked && (!Object.keys(set).length || !pay.value.trim())) { alertText("ใส่ราคาอย่างน้อยหนึ่งแบบและวิธีชำระเงินก่อนเปิดรับสมัคร"); return; }
      await write(tx => { tx.set(ref("settings", "membership"), {open: open.checked, prices: set, pay: pay.value.trim()}); });
      alertText("บันทึกแล้ว");
    }, true), status);

  const file = el("input", "", {type: "file", accept: ".html,text/html"}), up = el("p", ""); up.setAttribute("role", "status");
  file.onchange = async () => {
    if (!file.files[0]) return;
    up.textContent = "กำลังบันทึก…"; file.disabled = true;
    try { await upload(file.files[0], t => { up.textContent = t; }); await draw(); } catch (e) { console.warn("upload", e); up.textContent = e.message === "format" ? "ไฟล์นี้ใช้ไม่ได้ เลือกไฟล์ที่ชื่อขึ้นต้นด้วย member" : "บันทึกไม่สำเร็จ ส่งภาพหน้าจอนี้ให้ Claude: " + reason(e); file.disabled = false; }
  };
  const ct = box("บทเรียนสมาชิก (A1–B1)", el("p", content.exists() ? "เวอร์ชันในระบบ: " + content.data().version : "ยังไม่มีบทเรียนในระบบ"), label("เลือกไฟล์ member", file), up);
  show(rq, mb, st, ct);
}

F.onAuthStateChanged(auth, user => {
  if (user) { show(box("กำลังโหลด…")); draw(); return; }
  show(box("หน้านี้เฉพาะผู้พัฒนา", el("p", "ล็อกอินด้วยบัญชีผู้พัฒนาก่อน"), button("ล็อกอินด้วย Google", () => {
    const g = new F.GoogleAuthProvider(); g.setCustomParameters({prompt: "select_account"});
    return F.signInWithPopup(auth, g).catch(e => console.warn("login", e.code));
  }, true)));
});
