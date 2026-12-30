// Google sign-in as a full page instead of a pop-up. Used on iPhone and iPad, and when a pop-up is blocked.
// Firebase's own sign-in page is on firebaseapp.com and loses its state in Safari ("missing initial state"),
// so this page talks to Google directly and hands the ID token to Firebase.
// Google Cloud console > Clients > Web client must list REDIRECT under "Authorized redirect URIs".
const FB_CONFIG = {apiKey:"AIzaSyAcxGGLLa-qwCuJRME41h_oHznGp8fQM4s",authDomain:"sts-deutsch.firebaseapp.com",projectId:"sts-deutsch",storageBucket:"sts-deutsch.firebasestorage.app",messagingSenderId:"42441929130",appId:"1:42441929130:web:d508bc74699f451a413bd3"}; // same values as in index.html
const CLIENT = "42441929130-ku80298ar3c2hfs85kvdqa7ogbfu0j8g.apps.googleusercontent.com";
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const TEST = LOCAL && window.ST_FB_TEST || null; // Firebase emulators only
const REDIRECT = LOCAL ? location.origin + location.pathname : "https://startthestory.github.io/STS-DEUTSCH-A1-A2/login/";
const GOOGLE = TEST ? TEST.google : "https://accounts.google.com/o/oauth2/v2/auth";
const KEY = "stl-oauth", MAX_AGE = 15 * 60000;
const $ = id => document.getElementById(id);

// Only pages of this site: login/ sits one folder below the site's root
function safeBack(url) {
  const root = new URL("../", location.href);
  try {
    const u = new URL(url || "../", location.href);
    if (u.origin === root.origin && u.pathname.toLowerCase().startsWith(root.pathname.toLowerCase())) return u.href;
  } catch { }
  return root.href;
}
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, "0")).join("");
const payload = jwt => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));

function ask(text, back) {
  $("text").textContent = text;
  $("back").href = back;
  $("go").hidden = $("back").hidden = false;
  $("go").onclick = () => start(back);
}

function start(back) {
  const saved = {state: random(), nonce: random(), back, t: Date.now()};
  try { localStorage.setItem(KEY, JSON.stringify(saved)); }
  catch { ask("เบราว์เซอร์นี้ไม่ให้เก็บข้อมูล ลองปิดโหมดส่วนตัว · This browser blocks storage. Try without private mode.", back); return; }
  location.replace(GOOGLE + "?" + new URLSearchParams({client_id: CLIENT, redirect_uri: REDIRECT, response_type: "id_token", scope: "openid email profile", state: saved.state, nonce: saved.nonce, prompt: "select_account"}));
}

async function finish(answer) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch { }
  const back = safeBack(saved?.back);
  if (!saved || answer.get("state") !== saved.state || Date.now() - saved.t > MAX_AGE) { ask("การเข้าสู่ระบบหมดเวลา ลองใหม่อีกครั้ง · Sign-in expired. Please try again.", back); return; }
  if (answer.get("error") === "access_denied") { location.replace(back); return; }
  try {
    const token = answer.get("id_token");
    if (!token || payload(token).nonce !== saved.nonce) throw new Error(answer.get("error") || "nonce");
    const F = await import("../assets/firebase-13.5.1.js?v=3");
    const auth = F.getAuth(F.initializeApp(TEST ? TEST.config : FB_CONFIG));
    if (TEST) F.connectAuthEmulator(auth, TEST.auth, {disableWarnings: true});
    await F.signInWithCredential(auth, F.GoogleAuthProvider.credential(token));
    location.replace(back);
  } catch (e) {
    console.warn("login", e);
    ask("ล็อกอินไม่สำเร็จ ลองใหม่อีกครั้ง · Sign-in didn't work. Please try again. (" + (e.code || e.message) + ")", back);
  }
}

const answer = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
if (answer.has("state") || answer.has("error")) {
  history.replaceState(null, "", location.pathname);   // the token must not stay in the address bar
  finish(answer);
} else if (query.has("back")) start(safeBack(query.get("back")));
else ask("เข้าสู่ระบบ ST-Deutsch · Sign in to ST-Deutsch", safeBack());
