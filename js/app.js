import { session, learner } from './db.js';
import { TEACHER_EMAIL } from './config.js';
import { total, grade, spokenDone } from './marking.js';
import { lessonPage, leaveLesson } from './lesson.js';
import { choicesPage, privacyPage, choicesOf } from './consent.js';
import { teacherPage } from './teacher.js';
import { gather, pageHtml } from './report.js';
import { esc, $, app, toast, explain, brand, chip, busy, newPage } from './ui.js';

let user, profile, course, run = 0;
const isTeacher = () => user?.verified && user.email === TEACHER_EMAIL;
const header = () => `<header class="top">${brand}<div class="who"><span>${esc(profile?.name || user.email)}</span>${profile?.consent && !isTeacher() ? '<a class="link" href="#/choices">My choices</a>' : ''}<button class="link" id="out">Sign out</button></div></header>`;

session.watch(async u => {
  user = u; profile = course = null;
  if (u?.verified && !isTeacher()) {
    try { profile = await learner.profile(u.email); if (profile?.active) { course = await learner.course(profile.course); if (choicesOf(profile).basic) learner.seen(u.email).catch(() => {}); } }
    catch (e) { console.error(e); if (e.code === 'unavailable') toast(explain(e), true); }
  }
  route();
});
addEventListener('hashchange', route);
document.addEventListener('click', e => { if (e.target.id === 'out') { history.replaceState(null, '', '#/'); session.signOut(); } });

async function route() {
  leaveLesson(); newPage(); const mine = ++run; scrollTo(0, 0); delete document.body.dataset.level;
  if (user === undefined) return;
  if (location.hash === '#/privacy') return privacyPage(user ? header() : '');
  if (!user) return signIn();
  if (!user.verified) return checkInbox();
  const [, page, id, step] = location.hash.split('/');
  try {
    if (isTeacher()) {
      if (page === 'preview') return await lessonPage({ email: user.email, topicId: id, step: step || 'watch', header: header(), preview: true });
      return await teacherPage(page || 'learners', id, step, header());
    }
    if (!profile || !profile.active || !course) return noClass();
    const consent = choicesOf(profile);
    if (!consent.basic || page === 'choices') return await choicesPage({ email: user.email, profile, header: header(), first: !consent.basic, done: c => { profile.consent = { ...c, at: new Date() }; if (location.hash === '#/' || !location.hash) route(); else location.hash = '#/'; } });
    if (page === 'lesson') { const n = course.lessons.findIndex(l => l.id === id); return await lessonPage({ email: user.email, topicId: id, number: n + 1, step: ['watch', 'write', 'listen', 'speak', 'result'].includes(step) ? step : 'watch', header: header(), consent, name: profile.name || '' }); }
    if (page === 'report') return await report(mine);
    await home(mine);
  } catch (e) { if (e?.stale) return; console.error(e); if (mine === run) app().innerHTML = `${header()}<main><h1>This page did not open</h1><p>${esc(explain(e))}</p><p class="go"><a class="btn" href="#/">Go back</a></p></main>`; }
}

function signIn(mode = 'in') {
  const T = { in: ['Sign in', 'Sign in'], up: ['Create your password', 'Create password'], reset: ['Reset your password', 'Send me the link'] }[mode];
  app().innerHTML = `<div class="gate"><section class="intro">${brand}<div><h1>Wilhelm Online English Classes</h1><p>Practise after every lesson. Watch a short video, write, speak, and see your result straight away.</p></div><p class="small">Private and group classes for adults, levels B1, B2 and C. <a href="#/privacy">Privacy notice</a></p></section>
  <section class="door"><form id="f" novalidate><h2>${T[0]}</h2>
    ${mode === 'up' ? '<p>Use the email address you gave to Wilhelm.</p>' : mode === 'reset' ? '<p>We will email you a link to choose a new password.</p>' : ''}
    ${mode !== 'reset' ? '<button type="button" class="btn ghost full" id="g"><svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9V13A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3L15 2.3A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"/></svg> Continue with Google</button><p class="or">or use your email and a password</p>' : ''}
    <label>Email<input id="e" type="email" autocomplete="email" required></label>
    ${mode !== 'reset' ? `<label>Password<input id="p" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="8" required></label>` : ''}
    <button class="btn full">${T[1]}</button><p class="err" role="alert"></p>
    <p class="alt">${mode === 'in' ? '<button type="button" class="link" data-m="up">First time? Create your password</button><button type="button" class="link" data-m="reset">Forgot password?</button>' : '<button type="button" class="link" data-m="in">Back to sign in</button>'}</p>
  </form></section></div>`;
  const keep = $('#e').value, err = t => ($('.err').textContent = t);
  document.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => { const v = $('#e').value; signIn(b.dataset.m); $('#e').value = v || keep; }));
  $('#g')?.addEventListener('click', async e => { e.target.disabled = true; try { await session.google(); } catch (x) { err(explain(x)); } e.target.disabled = false; });
  $('#f').addEventListener('submit', async ev => {
    ev.preventDefault(); err(''); const e = $('#e').value.trim().toLowerCase(), p = $('#p')?.value, b = $('#f .btn.full:not(#g)');
    if (!/^\S+@\S+\.\S+$/.test(e)) return err('Check the email address.');
    if (mode === 'up' && p.length < 8) return err('Use at least 8 characters.');
    b.disabled = true;
    try { if (mode === 'in') await session.signIn(e, p); else if (mode === 'up') await session.signUp(e, p); else { await session.reset(e); signIn(); toast('If this email has an account, the link is on its way.'); return; } }
    catch (x) { err(explain(x)); }
    b.disabled = false;
  });
}
function checkInbox() {
  app().innerHTML = `${header()}<main class="narrow"><h1>Check your email</h1><p>We sent a link to <strong>${esc(user.email)}</strong>. Open it to confirm that the address is yours, then come back here. Look in your spam folder too.</p>
    <p class="go"><button class="btn" id="ok">I opened the link</button> <button class="btn ghost" id="again">Send it again</button></p></main>`;
  $('#ok').onclick = e => busy(e.target, 'Checking…', async () => { if (await session.recheck()) location.reload(); else toast('Not confirmed yet. Open the link in the email first.', true); });
  $('#again').onclick = e => busy(e.target, 'Sending…', async () => { await session.sendCheck(); toast('Sent. Check your inbox.'); });
}
function noClass() {
  try { Object.keys(localStorage).filter(k => k.startsWith('draft:')).forEach(k => localStorage.removeItem(k)); } catch { /* private window */ }
  app().innerHTML = `${header()}<main class="narrow"><h1>${profile && !profile.active ? 'Your access is paused' : 'You are not in a class yet'}</h1><p>You are signed in as <strong>${esc(user.email)}</strong>. ${profile && !profile.active ? 'Contact Wilhelm to open your class again.' : 'Ask Wilhelm to add this email to your class. If you gave him a different email, sign out and use that one.'}</p><p class="go"><button class="btn" onclick="location.reload()">Try again</button> <a class="btn ghost" href="#/privacy">Privacy notice</a></p></main>`;
}
async function home(mine) {
  document.body.dataset.level = course.level;
  const work = Object.fromEntries((await learner.allWork(user.email)).map(w => [w.id, w])); if (mine !== run) return;
  const rows = course.lessons.map((l, i) => {
    const w = work[l.id], t = total(w), g = grade(t.percent), started = w?.first || w?.heard || w?.speaking;
    const next = !w?.first ? 'watch' : !w.heard ? 'listen' : !spokenDone(w) ? 'speak' : 'result';
    return { l, i, t, g, w, next, started, state: g ? `${t.percent}%` : started ? (!w.first ? 'Writing to do' : !w.heard ? 'Listening to do' : 'Speaking to do') : 'Not started' };
  });
  const done = rows.filter(r => r.g), avg = done.length ? Math.round(done.reduce((s, r) => s + r.t.percent, 0) / done.length) : null, todo = rows.find(r => r.next !== 'result');
  app().innerHTML = `${header()}<main><div class="hello"><div><h1>Assignments</h1><p>${esc(course.name)}. ${done.length} of ${rows.length} lessons finished${avg != null ? `, average ${avg}%` : ''}.</p></div>${todo ? `<a class="btn" href="#/lesson/${todo.l.id}/${todo.next}">${todo.started ? 'Continue' : 'Start'} lesson ${todo.i + 1}</a>` : ''}${rows.some(r => r.started) ? '<a class="btn ghost" href="#/report">My course report</a>' : ''}</div>
    <div class="track" role="img" aria-label="${done.length} of ${rows.length} finished"><i style="width:${100 * done.length / rows.length}%"></i></div>
    <ol class="lessons">${rows.map(r => `<li><a href="#/lesson/${r.l.id}/${r.next}"><span class="num">${r.i + 1}</span><span class="name">${esc(r.l.title)}${r.w?.teacher?.note ? '<em>Wilhelm left you a note</em>' : ''}</span><span class="state ${r.started && !r.g ? 'part' : ''}">${r.state}</span>${chip(r.g)}</a></li>`).join('')}</ol></main>`;
}

/** The learner's own report on the whole course. It can be read at any time. */
async function report(mine) {
  const works = await learner.allWork(user.email), topics = {}, keys = {}, listenKeys = {};
  await Promise.all(works.map(async w => {
    if (!course.lessons.some(l => l.id === w.id)) return;
    [topics[w.id], keys[w.id], listenKeys[w.id]] = await Promise.all([learner.topic(w.id), w.first && learner.key(w.id), w.heard && learner.listenKey(w.id)]);
  }));
  if (mine !== run) return;
  app().innerHTML = `${header()}<main class="lesson"><p class="crumb"><a href="#/">Assignments</a></p>${pageHtml(gather({ student: profile, course, works, topics, keys, listenKeys }))}<p class="go noprint"><button class="btn ghost" onclick="print()">Print or save as PDF</button></p></main>`;
}
