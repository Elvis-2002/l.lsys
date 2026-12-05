// Cloud sync for the ledger: Firebase sign-in, staff roles and Firestore with offline saving.
// Paste your web app config from the Firebase console (Project settings > Your apps).
// These values are not secrets; the Firestore rules protect the data.
const CONFIG = {
  apiKey: "AIzaSyAiv6m8gBi033mC_edSpOY0747bMqOSlCY",
  authDomain: "l-l-sys.firebaseapp.com",
  projectId: "l-l-sys",
  appId: "1:485891874975:web:615501ee240afa9fb302aa"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { writesFor, deletesFor, mergeAll } from "./sync-logic.js";

const box = document.getElementById("cloud");
const say = (html) => { box.innerHTML = html; };
const BASE = "shops/main/";
const SEEN = "ll_cloud_seen_v1";
const LOCK_KEY = "ll_login_guard_v1";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const lock = (on) => document.body.classList.toggle("locked", on);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function getGuard() {
  try { return JSON.parse(sessionStorage.getItem(LOCK_KEY)) || { fails: 0, until: 0 }; }
  catch (e) { return { fails: 0, until: 0 }; }
}
function setGuard(g) {
  try { sessionStorage.setItem(LOCK_KEY, JSON.stringify(g)); } catch (e) {}
}
function resetGuard() {
  try { sessionStorage.removeItem(LOCK_KEY); } catch (e) {}
}

if (!CONFIG.apiKey || CONFIG.apiKey.startsWith("PASTE")) {
  say('<div class="status-pill"><span class="dot ok"></span><i class="bi bi-phone"></i><span>Offline mode · Saving on this device</span></div>');
} else {
  lock(true);
  const app = initializeApp(CONFIG);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  let role = null, who = "", raw = {}, unsubs = [], loaded = {}, need = [], pending = false, lockTimer = null;
  const A = () => window.LLApp;
  const fail = () => say('<div class="status-pill warn"><span class="dot bad"></span><i class="bi bi-wifi-off"></i><span>Could not sync right now. Saved on phone.</span></div>');

  window.LLCloud = {
    put(c, o) { if (role) writesFor(c, o, role).forEach(([p, d, opt]) => setDoc(doc(db, BASE + p), d, opt || {}).catch(fail)); },
    del(c, id) { if (role === "admin") deletesFor(c, id).forEach(p => deleteDoc(doc(db, BASE + p)).catch(() => {})); },
    logout() { doSignOut(); }
  };

  function doSignOut() {
    const App = A();
    if (App && App.flushPending) App.flushPending();
    if (App && App.clearLocal) App.clearLocal();
    try { localStorage.removeItem(SEEN); } catch (e) {}
    window.LLWho = "";
    signOut(auth);
  }

  function formView() {
    lock(true);
    clearInterval(lockTimer);
    say(
      '<div class="login-card">' +
        '<div class="login-logo"><img src="icon.svg" alt="" width="64" height="64"></div>' +
        '<h2>L.L Bicycle Center</h2>' +
        '<p class="note">Sign in to open the shop book</p>' +
        '<form id="cform" class="login-form" novalidate>' +
          '<label>Email<div class="inp-ico"><i class="bi bi-envelope"></i><input id="cm" type="email" maxlength="120" placeholder="Enter email" autocomplete="username" required></div></label>' +
          '<label>Password<div class="pw-wrap"><div class="inp-ico" style="flex:1"><i class="bi bi-lock"></i><input id="cp" type="password" maxlength="128" placeholder="Enter password" autocomplete="current-password" required></div><button type="button" class="btn icon-btn" id="cpw" aria-label="Show password"><i class="bi bi-eye"></i></button></div></label>' +
          '<button type="submit" class="btn pri big-btn" id="cin"><i class="bi bi-box-arrow-in-right"></i> Sign In</button>' +
          '<div id="cerr" class="low" style="text-align:center" role="alert"></div>' +
        '</form>' +
      '</div>'
    );
    const emailEl = document.getElementById("cm");
    const pw = document.getElementById("cp");
    const btn = document.getElementById("cin");
    const err = document.getElementById("cerr");

    function updateLockout() {
      const g = getGuard();
      const left = Math.ceil((g.until - Date.now()) / 1000);
      if (left > 0) {
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-shield-lock"></i> Wait ' + left + 's';
        err.textContent = "Too many failed attempts. Please wait " + left + " seconds.";
        return true;
      }
      clearInterval(lockTimer);
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> Sign In';
      return false;
    }

    if (updateLockout()) {
      lockTimer = setInterval(updateLockout, 1000);
    }

    document.getElementById("cpw").onclick = () => {
      const show = pw.type === "password";
      pw.type = show ? "text" : "password";
      document.getElementById("cpw").innerHTML = show ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    };

    document.getElementById("cform").onsubmit = async (ev) => {
      ev.preventDefault();
      if (updateLockout()) return;
      err.textContent = "";
      const em = emailEl.value.trim();
      const pass = pw.value;
      if (!EMAIL_RE.test(em)) {
        err.textContent = "Please enter a valid email address.";
        emailEl.focus();
        return;
      }
      if (pass.length < 6) {
        err.textContent = "Please enter your password.";
        pw.focus();
        return;
      }
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Signing in…';
      try {
        await signInWithEmailAndPassword(auth, em, pass);
        pw.value = "";
        resetGuard();
      } catch (e) {
        pw.value = "";
        const g = getGuard();
        g.fails = (g.fails || 0) + 1;
        const code = e && e.code ? e.code : "";
        if (code === "auth/too-many-requests" || g.fails >= 5) {
          const waitSec = g.fails >= 8 ? 60 : 30;
          g.until = Date.now() + waitSec * 1000;
          setGuard(g);
          updateLockout();
          lockTimer = setInterval(updateLockout, 1000);
        } else {
          setGuard(g);
          err.textContent = code === "auth/network-request-failed"
            ? "No internet connection. Connect once to sign in."
            : "Wrong email or password. Please try again.";
          btn.disabled = false;
          btn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> Sign In';
        }
      }
    };
  }

  function status() {
    const u = auth.currentUser; if (!u || !role) return;
    const dotCls = !navigator.onLine ? "bad" : pending ? "wait" : "ok";
    const txt = !navigator.onLine ? "Offline (saved on phone)" : pending ? "Saving…" : "Online";
    const label = who || u.email;
    const rTag = role === "admin" ? "Owner" : "Staff";
    say(
      '<div class="status-pill"><span class="dot ' + dotCls + '"></span><span><b>' + esc(txt) + '</b> · ' + esc(label) + ' (' + rTag + ')</span></div>' +
      '<button class="btn sm-btn" id="cout"><i class="bi bi-box-arrow-right"></i> Sign out</button>'
    );
    document.getElementById("cout").onclick = doSignOut;
  }
  addEventListener("online", status);
  addEventListener("offline", status);

  function firstUpload() {
    if (role !== "admin" || localStorage.getItem(SEEN)) return;
    const App = A(), ids = (arr) => new Set((arr || []).map(x => String(x.id)));
    const have = {
      products: ids(raw.products),
      bikes: ids(raw.bikes),
      entries: new Set([...ids(raw.entries), ...ids(raw.expenses)])
    };
    ["products", "bikes", "entries"].forEach(c => (App.S[c] || []).forEach(x => { if (!have[c].has(String(x.id))) window.LLCloud.put(c, x); }));
    (App.S.voided || []).forEach(x => { if (!have.entries.has(String(x.id))) window.LLCloud.put("entries", x); });
    localStorage.setItem(SEEN, "1");
  }

  function apply() {
    const App = A(); if (!App) return;
    const m = mergeAll(raw);
    App.S.products = m.products;
    App.S.bikes = m.bikes;
    App.S.entries = m.entries;
    App.S.voided = m.voided;
    if (App.sanitizeAll) App.sanitizeAll();
    App.save(); App.saveV(); App.saveP(); App.saveB();
    status();
    const ae = document.activeElement;
    if (!(ae && ae.closest && ae.closest("#view") && /INPUT|SELECT|TEXTAREA/.test(ae.tagName))) App.render();
  }

  function watch(c) {
    return onSnapshot(collection(db, BASE + c), snap => {
      raw[c] = snap.docs.map(d => d.data());
      pending = snap.metadata.hasPendingWrites;
      if (!loaded[c]) { loaded[c] = true; if (!need.every(n => loaded[n])) return; firstUpload(); }
      else if (!need.every(n => loaded[n])) return;
      apply();
    }, fail);
  }

  onAuthStateChanged(auth, async user => {
    unsubs.forEach(f => f()); unsubs = []; role = null; who = ""; window.LLWho = ""; raw = {}; loaded = {};
    if (!user) {
      const App = A();
      if (App && App.clearMemory) App.clearMemory();
      formView();
      return;
    }
    say('<div class="status-pill"><span class="dot wait"></span><span>Opening your account…</span></div>');
    const RK = "ll_role_v1";
    const cachedRole = uid => {
      try {
        const r = JSON.parse(localStorage.getItem(RK) || "null");
        return r && r.uid === uid && (r.role === "admin" || r.role === "attendant") ? r.role : null;
      } catch (e) { return null; }
    };
    const denied = e => !!e && e.code === "permission-denied";
    try {
      // Only the two emails listed in the Firebase rules can read these two placeholder documents.
      await getDoc(doc(db, BASE + "meta/ping"));
      role = "attendant";
      try {
        await getDoc(doc(db, BASE + "ownermeta/ping"));
        role = "admin";
      } catch (e) {
        if (!denied(e)) role = cachedRole(user.uid) || "attendant"; // offline: trust what this phone saw last time
      }
    } catch (e) {
      role = denied(e) ? null : cachedRole(user.uid);
    }
    try {
      if (role) localStorage.setItem(RK, JSON.stringify({ uid: user.uid, role }));
      else localStorage.removeItem(RK);
    } catch (e) {}
    if (role) who = (user.displayName || (user.email || "").split("@")[0] || (role === "admin" ? "Owner" : "Staff")).slice(0, 80);
    if (!role) {
      lock(true);
      say(
        '<div class="login-card">' +
          '<div class="modal-ico" style="color:var(--warn)"><i class="bi bi-shield-exclamation"></i></div>' +
          '<h2>Not allowed</h2>' +
          '<p class="note">This email is not set up for this shop. Ask the shop owner.</p>' +
          '<button class="btn pri big-btn" id="cout"><i class="bi bi-box-arrow-right"></i> Sign Out</button>' +
        '</div>'
      );
      document.getElementById("cout").onclick = doSignOut;
      return;
    }
    window.LLWho = who;
    lock(false);
    A().setRole(role);
    need = ["products", "bikes", "entries"].concat(role === "admin" ? ["costs", "expenses"] : []);
    say('<div class="status-pill"><span class="dot wait"></span><span>Loading shop data…</span></div>');
    unsubs = need.map(watch);
  });
}
