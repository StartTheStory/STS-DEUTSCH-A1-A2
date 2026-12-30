// Google sign-in for the pages in dev/. index.html has the same choice in stAuth.signIn.
export const fullPage = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export function signIn(F, auth) {
  const page = () => { location.href = new URL("../login/?back=" + encodeURIComponent(location.href), import.meta.url).href; };
  if (fullPage) { page(); return Promise.resolve(); }
  const google = new F.GoogleAuthProvider();
  google.setCustomParameters({prompt: "select_account"});
  return F.signInWithPopup(auth, google).catch(e => { if (/popup-blocked/.test(e.code)) page(); else console.warn("login", e.code); });
}
