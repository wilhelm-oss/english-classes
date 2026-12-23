export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const app = () => $('#app');
/** A join link lives for 24 hours. A link without an end time is from before this rule, and is over. The database checks it too. */
export const LINK_HOURS = 24;
export const linkEnd = i => (i?.expires?.toMillis ? i.expires.toMillis() : Date.parse(i?.expires)) || 0;
export const linkLive = i => !!i?.on && linkEnd(i) > Date.now();
let timer;
export function toast(text, bad) { const t = $('#toast'); t.textContent = text; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(timer); timer = setTimeout(() => (t.className = ''), 4500); }
export const day = t => { const d = t?.toDate ? t.toDate() : t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
export const brand = `<a class="brand" href="#/"><img src="assets/logo.svg" alt="" width="34" height="34"><span>Wilhelm <small>Online English Classes</small></span></a>`;
export const chip = g => g ? `<span class="grade g-${g.letter}">${g.letter}</span>` : '';
/** The way back to the first page. It stays at the top while the learner scrolls. */
export const homeLink = es => `<p class="crumb home"><a class="btn ghost sm" href="#/"><span aria-hidden="true">←</span> ${es ? 'Volver a la página de inicio <small>(ver todas las tareas)</small>' : 'Back to home page <small>(see all assignments)</small>'}</a></p>`;
/** Stops a page that is still loading from drawing over the page that replaced it. */
let shown = 0;
export const newPage = () => { shown++; };
export const thisPage = () => { const mine = shown; return () => { if (mine !== shown) throw { stale: true }; }; };
/** Run an async action from a button: shows progress, reports errors, prevents double clicks. */
export async function busy(btn, label, fn) {
  const old = btn.innerHTML; btn.disabled = true; if (label) btn.textContent = label;
  try { return await fn(); } catch (e) { if (e?.stale) return; console.error(e); toast(explain(e), true); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}
/** Two-step button for actions that cannot be undone. */
export function twoStep(btn, question, fn) {
  let armed = false; const old = btn.textContent;
  btn.addEventListener('click', () => {
    if (armed) { armed = false; btn.classList.remove('danger'); btn.textContent = old; return busy(btn, 'Working…', fn); }
    armed = true; btn.classList.add('danger'); btn.textContent = question; setTimeout(() => { if (armed && btn.isConnected) { armed = false; btn.classList.remove('danger'); btn.textContent = old; } }, 5000);
  });
}
export function explain(e) {
  const c = e?.code || '';
  const M = {
    'auth/user-mismatch': 'Choose the same Google account that you use as the teacher here.',
    'google/permission': 'Google did not get every permission. Press the button again and tick all the boxes.',
    'google/off': 'This Google service is not switched on for the site yet.', 'google/limit': 'Google is busy or the daily email limit is reached. Nothing was deleted. Try again later.', 'google/mail': 'The email could not be sent, so nothing was deleted. Check the learner’s email address and try again.',
    'google/mail-only': 'The email could not be sent. Check the address and try again.',
    'auth/invalid-credential': 'That email and password do not match. Check them, or create your password first.',
    'auth/wrong-password': 'That email and password do not match.', 'auth/user-not-found': 'No password has been created for this email yet.',
    'auth/email-already-in-use': 'This email already has a password. Sign in, or choose “Forgot password”.',
    'auth/weak-password': 'Use at least 8 characters.', 'auth/password-does-not-meet-requirements': 'Use a stronger password, with at least 8 characters.', 'auth/invalid-email': 'Check the email address.',
    'auth/popup-closed-by-user': 'The Google window was closed before you signed in.', 'auth/cancelled-popup-request': 'The Google window was closed before you signed in.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/unauthorized-domain': 'This web address is not allowed in Firebase yet. Add it under Authentication, Settings, Authorised domains.',
    'auth/operation-not-allowed': 'This way of signing in is not switched on in Firebase yet.',
    'permission-denied': 'You do not have access to this. If you think you should, contact Wilhelm.', 'unavailable': 'No connection. Check your internet and try again.',
  };
  return M[c] || M[c.replace('firestore/', '')] || 'Something went wrong. Please try again.' + (c ? ` (${c})` : '');
}
