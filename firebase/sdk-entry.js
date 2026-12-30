// Source of assets/firebase-13.5.1.js (only the parts of Firebase the site uses).
// Rebuild: npm i firebase@13.5.1 esbuild && npx esbuild firebase/sdk-entry.js --bundle --minify --format=esm --outfile=assets/firebase-13.5.1.js
export { initializeApp } from "firebase/app";
export { getAuth, onAuthStateChanged, signInWithPopup, signInWithCredential, signOut, GoogleAuthProvider, connectAuthEmulator } from "firebase/auth";
export { getFirestore, doc, runTransaction, serverTimestamp, connectFirestoreEmulator } from "firebase/firestore/lite";
// Used by dev/members.html only
export { collection, getDocs, Timestamp } from "firebase/firestore/lite";
