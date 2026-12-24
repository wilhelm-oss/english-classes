// Everything that talks to Firebase lives here.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './config.js';

const app = initializeApp(firebaseConfig), auth = A.getAuth(app), fs = F.getFirestore(app);
const back = () => { let j; try { j = localStorage.getItem('join'); } catch { /* private window */ } return { url: location.origin + location.pathname + (j ? '#/join/' + j : '') }; };
const read = async ref => { const s = await F.getDoc(ref); return s.exists() ? { id: s.id, ...s.data() } : null; };
const all = async q => (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
const student = e => F.doc(fs, 'students', e), workDoc = (e, t) => F.doc(fs, 'students', e, 'work', t);
const plain = x => JSON.parse(JSON.stringify(x));

export const session = {
  watch: cb => A.onAuthStateChanged(auth, u => cb(u && { email: (u.email || '').toLowerCase(), name: u.displayName || '', verified: u.emailVerified })),
  google: () => { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return A.signInWithPopup(auth, p); },
  signIn: (e, p) => A.signInWithEmailAndPassword(auth, e, p),
  signUp: async (e, p) => { const c = await A.createUserWithEmailAndPassword(auth, e, p); await A.sendEmailVerification(c.user, back()); },
  sendCheck: () => A.sendEmailVerification(auth.currentUser, back()),
  recheck: async () => { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return auth.currentUser.emailVerified; },
  reset: e => A.sendPasswordResetEmail(auth, e, back()),
  signOut: () => A.signOut(auth),
  // Before a sign-in is deleted, Google asks for proof that it is really this person, if they signed in some time ago.
  fresh: () => Date.now() - Date.parse(auth.currentUser.metadata.lastSignInTime) < 24e4,
  byGoogle: () => auth.currentUser.providerData.some(p => p.providerId === 'google.com'),
  needsPassword: () => !session.fresh() && !session.byGoogle(),
  prove: async pw => {
    if (session.fresh()) return; const u = auth.currentUser;
    if (session.byGoogle()) { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ login_hint: u.email }); return A.reauthenticateWithPopup(u, p); }
    return A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, pw || ''));
  },
  erase: () => A.deleteUser(auth.currentUser),
};

/** Permission from the teacher's own Google account, asked only when a button needs it. Kept in memory for under an hour. */
const G = 'https://www.googleapis.com/auth/', passes = {};
export const SCOPE = { sheet: G + 'drive.file', mail: G + 'gmail.send', accounts: G + 'identitytoolkit' };
export async function googleKey(...need) {
  for (const [k, p] of Object.entries(passes)) if (p.until < Date.now()) delete passes[k];
  const has = Object.values(passes).find(p => need.every(n => p.scopes.includes(n))); if (has) return has.token;
  const pr = new A.GoogleAuthProvider(); need.forEach(n => pr.addScope(n)); pr.setCustomParameters({ login_hint: auth.currentUser.email });
  const r = await A.reauthenticateWithPopup(auth.currentUser, pr), token = A.GoogleAuthProvider.credentialFromResult(r).accessToken;
  const i = await (await fetch('https://oauth2.googleapis.com/tokeninfo', { method: 'POST', body: new URLSearchParams({ access_token: token }) })).json(), scopes = String(i.scope || '').split(' ');
  if (!need.every(n => scopes.includes(n))) throw { code: 'google/permission' };
  passes[need.join()] = { token, scopes, until: Date.now() + 50 * 6e4 }; return token;
}
export const project = firebaseConfig.projectId;

export const learner = {
  invite: code => read(F.doc(fs, 'invites', code)),
  /** Ask to join a group with a link. The database checks the link, and the learner sees no lesson until the teacher approves. */
  join: (e, name, inv) => F.setDoc(student(e), { email: e, name, course: inv.course, active: false, pending: true, via: inv.id, addedAt: F.serverTimestamp() }),
  profile: e => read(student(e)),
  /** Save the choices, and add a dated copy that nobody but the teacher can remove. */
  consent: async (e, c) => {
    const at = F.serverTimestamp(), b = F.writeBatch(fs);
    b.update(student(e), { consent: { ...c, at }, lastSeen: at }); b.set(F.doc(F.collection(fs, 'students', e, 'consents')), { ...c, at });
    await b.commit();
  },
  wipeAudio: async e => { const d = (await F.getDocs(F.collection(fs, 'students', e, 'audio'))).docs; for (const x of d) await F.deleteDoc(x.ref); return d.length; },
  /** Delete everything about yourself. The record is closed first, so that nothing can be added, and goes last. */
  leave: async e => {
    if (!(await read(student(e)))) return; // already gone: only the sign-in is left
    await F.updateDoc(student(e), { active: false, leaving: true });
    for (const part of ['audio', 'work', 'extra', 'consents']) for (const d of (await F.getDocs(F.collection(fs, 'students', e, part))).docs) await F.deleteDoc(d.ref);
    await F.deleteDoc(student(e));
  },
  dropAudio: (e, name) => F.deleteDoc(F.doc(fs, 'students', e, 'audio', name)),
  seen: e => F.updateDoc(student(e), { lastSeen: F.serverTimestamp() }),
  course: id => read(F.doc(fs, 'courses', id)),
  topic: id => read(F.doc(fs, 'topics', id)),
  key: id => read(F.doc(fs, 'keys', id)),
  listenKey: id => read(F.doc(fs, 'listenKeys', id)),
  page: id => read(F.doc(fs, 'pages', id)),
  extra: id => read(F.doc(fs, 'extras', id)),
  extraKey: id => read(F.doc(fs, 'extraKeys', id)),
  /** A PDF is kept in pieces, because one record can hold less than 1 MB. */
  extraPdf: async (id, parts) => { const got = (await Promise.all(Array.from({ length: parts }, (_, n) => read(F.doc(fs, 'extras', id, 'parts', String(n)))))).map(p => p.data.toUint8Array()), out = new Uint8Array(got.reduce((s, x) => s + x.length, 0)); let at = 0; for (const x of got) { out.set(x, at); at += x.length; } return out; },
  allExtra: e => all(F.collection(fs, 'students', e, 'extra')),
  extraWork: (e, id) => read(F.doc(fs, 'students', e, 'extra', id)),
  saveExtra: (e, id, data) => F.setDoc(F.doc(fs, 'students', e, 'extra', id), { ...plain(data), updatedAt: F.serverTimestamp() }, { merge: true }),
  allWork: e => all(F.collection(fs, 'students', e, 'work')),
  work: (e, t) => read(workDoc(e, t)),
  save: (e, t, data) => F.setDoc(workDoc(e, t), { ...plain(data), updatedAt: F.serverTimestamp() }, { merge: true }),
  saveAudio: async (e, name, blob, seconds) => F.setDoc(F.doc(fs, 'students', e, 'audio', name), {
    data: F.Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())), mime: blob.type, seconds, at: F.serverTimestamp(),
  }),
  audio: async (e, name) => { const a = await read(F.doc(fs, 'students', e, 'audio', name)); return a && new Blob([a.data.toUint8Array()], { type: a.mime }); },
};

const PIECE = 900000;
/** Keep the list of extra assignments of each group in step. Learners read the list with their group. */
async function listExtra(b, id, x) {
  for (const c of await all(F.collection(fs, 'courses'))) { const old = c.extras || [], rest = old.filter(e => e.id !== id), row = x?.open && x.courses.includes(c.id) ? { id, title: x.title, due: x.due || '' } : null, at = old.findIndex(e => e.id === id); if (!row && at < 0) continue; const now = [...rest]; if (row) now.splice(at < 0 ? now.length : at, 0, row); b.update(F.doc(fs, 'courses', c.id), { extras: now }); }
}
/** The same for single learners. The assignment is written in their own record, which only they and the teacher can read. */
async function listPeople(b, id, x, people) {
  for (const s of await all(F.collection(fs, 'students'))) { const has = !!s.extras?.[id], want = x && (people ? people.includes(s.email) : has); if (!has && !want) continue; b.update(student(s.email), { ['extras.' + id]: want ? { title: x.title, due: x.due || '', open: !!x.open } : F.deleteField() }); }
}
export const teacher = {
  page: id => read(F.doc(fs, 'pages', id)),
  savePage: (id, data) => F.setDoc(F.doc(fs, 'pages', id), { ...data, updatedAt: F.serverTimestamp() }),
  extras: () => all(F.collection(fs, 'extras')),
  extraKeys: async () => Object.fromEntries((await all(F.collection(fs, 'extraKeys'))).map(k => [k.id, k])),
  everyExtra: async () => (await F.getDocs(F.collectionGroup(fs, 'extra'))).docs.map(d => ({ id: d.id, email: d.ref.parent.parent.id, ...d.data() })),
  /** Save one extra assignment. A new PDF is stored first, so learners never open half a document. */
  saveExtra: async (id, x, key, bytes, people) => {
    let pdf = x.pdf || null; const old = (await F.getDocs(F.collection(fs, 'extras', id, 'parts'))).docs;
    if (bytes) { const parts = Math.ceil(bytes.length / PIECE); for (let n = 0; n < parts; n++) await F.setDoc(F.doc(fs, 'extras', id, 'parts', String(n)), { data: F.Bytes.fromUint8Array(bytes.slice(n * PIECE, (n + 1) * PIECE)) }); pdf = { name: pdf.name, size: bytes.length, parts }; }
    const b = F.writeBatch(fs); b.set(F.doc(fs, 'extras', id), { ...x, pdf }); b.set(F.doc(fs, 'extraKeys', id), key); await listExtra(b, id, x); await listPeople(b, id, x, people);
    for (const d of old) if (+d.id >= (pdf?.parts || 0)) b.delete(d.ref);
    await b.commit(); return pdf;
  },
  openExtra: async (x, open) => { const b = F.writeBatch(fs); b.update(F.doc(fs, 'extras', x.id), { open }); await listExtra(b, x.id, { ...x, open }); await listPeople(b, x.id, { ...x, open }); await b.commit(); },
  dropExtra: async x => {
    const b = F.writeBatch(fs); await listExtra(b, x.id, null); await listPeople(b, x.id, null); b.update(F.doc(fs, 'extras', x.id), { open: false }); await b.commit();
    for (const d of (await F.getDocs(F.collectionGroup(fs, 'extra'))).docs) if (d.id === x.id) await F.deleteDoc(d.ref);
    for (const d of (await F.getDocs(F.collection(fs, 'extras', x.id, 'parts'))).docs) await F.deleteDoc(d.ref);
    await F.deleteDoc(F.doc(fs, 'extraKeys', x.id)); await F.deleteDoc(F.doc(fs, 'extras', x.id));
  },
  invites: () => all(F.collection(fs, 'invites')),
  saveInvite: (code, data) => F.setDoc(F.doc(fs, 'invites', code), data, { merge: true }),
  dropInvite: code => F.deleteDoc(F.doc(fs, 'invites', code)),
  students: () => all(F.collection(fs, 'students')),
  courses: async () => (await all(F.collection(fs, 'courses'))).sort((a, b) => a.order - b.order),
  topics: () => all(F.collection(fs, 'topics')),
  keys: async () => Object.fromEntries((await all(F.collection(fs, 'keys'))).map(k => [k.id, k])),
  listenKeys: async () => Object.fromEntries((await all(F.collection(fs, 'listenKeys'))).map(k => [k.id, k])),
  everyWork: async () => (await F.getDocs(F.collectionGroup(fs, 'work'))).docs.map(d => ({ id: d.id, email: d.ref.parent.parent.id, ...d.data() })),
  addStudent: (e, data) => F.setDoc(student(e), { email: e, active: true, addedAt: F.serverTimestamp(), ...data }, { merge: true }),
  reported: e => F.updateDoc(student(e), { mailedAt: F.serverTimestamp() }),
  updateStudent: (e, data) => F.updateDoc(student(e), data),
  /** Delete everything the database holds about one learner. The learner's own record goes last, so it can be tried again. */
  removeStudent: async e => {
    await F.updateDoc(student(e), { active: false });
    for (const part of ['audio', 'work', 'extra', 'consents']) for (const d of (await F.getDocs(F.collection(fs, 'students', e, part))).docs) await F.deleteDoc(d.ref);
  },
  removeRecord: e => F.deleteDoc(student(e)),
  setting: k => read(F.doc(fs, 'settings', k)),
  saveSetting: (k, data) => F.setDoc(F.doc(fs, 'settings', k), data, { merge: true }),
  note: (e, t, data) => F.setDoc(workDoc(e, t), { teacher: { ...data, at: F.serverTimestamp() } }, { merge: true }),
  resetWork: async (e, t) => { for (const n of ['reading', 'answer']) await F.deleteDoc(F.doc(fs, 'students', e, 'audio', `${t}_${n}`)); await F.deleteDoc(workDoc(e, t)); },
  setVideo: (id, video) => F.updateDoc(F.doc(fs, 'topics', id), { video }),
  /** Save one lesson with its answers. Its title is kept the same in every group that uses it. */
  saveTopic: async (id, topic, key, listenKey, courses) => {
    const b = F.writeBatch(fs);
    b.set(F.doc(fs, 'topics', id), topic); b.set(F.doc(fs, 'keys', id), key); b.set(F.doc(fs, 'listenKeys', id), listenKey);
    for (const c of courses.filter(c => c.lessons.some(l => l.id === id && l.title !== topic.title))) b.update(F.doc(fs, 'courses', c.id), { lessons: c.lessons.map(l => (l.id === id ? { id, title: topic.title } : l)) });
    await b.commit();
  },
  /** Set the lessons of one group, and keep each lesson's list of groups in step. */
  saveCourse: async (course, lessons) => {
    const b = F.writeBatch(fs), now = lessons.map(l => l.id), before = course.lessons.map(l => l.id);
    b.update(F.doc(fs, 'courses', course.id), { lessons });
    for (const id of now.filter(x => !before.includes(x))) b.update(F.doc(fs, 'topics', id), { courses: F.arrayUnion(course.id) });
    for (const id of before.filter(x => !now.includes(x))) b.update(F.doc(fs, 'topics', id), { courses: F.arrayRemove(course.id) });
    await b.commit();
  },
  importLessons: async file => {
    const b = F.writeBatch(fs);
    for (const part of ['courses', 'topics', 'keys', 'listenKeys']) for (const [id, v] of Object.entries(file[part])) b.set(F.doc(fs, part, id), v);
    await b.commit();
  },
};
