import { session, learner } from './db.js';
import { TEACHER_EMAIL } from './config.js';
import { total, grade, spokenDone } from './marking.js';
import { lessonPage, leaveLesson } from './lesson.js';
import { choicesPage, privacyPage, choicesOf, leaving } from './consent.js';
import { teacherPage } from './teacher.js';
import { gather, pageHtml } from './report.js';
import { learnerGuide } from './guide.js';
import { notesPage } from './notes.js';
import { aboutCard, aboutPage, forgetAbout } from './about.js';
import { extraCard, extraPage, leaveExtra } from './extra.js';
import { nextQuote } from './quotes.js';
import { esc, $, app, toast, explain, brand, chip, busy, newPage, homeLink, linkLive } from './ui.js';

let user, profile, course, run = 0;
// The code of a join link stays here until the learner has signed in and joined.
const join = { get code() { try { return localStorage.getItem('join') || ''; } catch { return this.kept || ''; } }, set code(v) { this.kept = v; try { v ? localStorage.setItem('join', v) : localStorage.removeItem('join'); } catch { /* private window */ } } };
const isTeacher = () => user?.verified && user.email === TEACHER_EMAIL;
const header = () => `<header class="top">${brand}<div class="who"><span>${esc(profile?.name || user.email)}</span>${profile?.active && !isTeacher() ? '<a class="link" href="#/guide">Guide</a>' : ''}${profile?.consent && !isTeacher() ? '<a class="link" href="#/choices">My choices</a>' : ''}<button class="link" id="out">Sign out</button></div></header>`;

session.watch(async u => {
  if (session.quiet && !u) { session.quiet = false; user = null; return; } // the goodbye page stays on the screen
  user = u; profile = course = null; forgetAbout();
  if (u?.verified && !isTeacher()) {
    try { profile = await learner.profile(u.email); if (profile?.active) { course = await learner.course(profile.course); if (choicesOf(profile).basic) learner.seen(u.email).catch(() => {}); } }
    catch (e) { console.error(e); if (e.code === 'unavailable') toast(explain(e), true); }
  }
  route();
});
addEventListener('hashchange', route);
document.addEventListener('click', e => { if (e.target.id === 'out') { history.replaceState(null, '', '#/'); session.signOut(); } });

async function route() {
  leaveLesson(); leaveExtra(); newPage(); const mine = ++run; scrollTo(0, 0); delete document.body.dataset.level;
  if (user === undefined) return;
  const j = location.hash.match(/^#\/join\/([A-Za-z0-9]{8,40})$/); if (j) { join.code = j[1]; history.replaceState(null, '', '#/'); }
  if (location.hash === '#/privacy') return privacyPage(user ? header() : '');
  if (!user) return join.code ? joinDoor(mine) : signIn();
  if (!user.verified) return checkInbox();
  const [, page, id, step] = location.hash.split('/');
  try {
    if (isTeacher()) {
      if (join.code) { join.code = ''; toast('This is a link for learners. You are signed in as the teacher.'); }
      if (page === 'preview') return await lessonPage({ email: user.email, topicId: id, step: step || 'watch', header: header(), preview: true });
      if (page === 'notes' && id) return await notesPage({ id, header: header(), teacher: true });
      if (page === 'guide' && id === 'learner') return learnerGuide(header());
      return await teacherPage(page || 'learners', id, step, header());
    }
    if (join.code) {
      if (!profile) return await joinPage(mine);
      const inv = await learner.invite(join.code).catch(() => null); join.code = '';
      if (inv && !profile.pending && inv.course !== profile.course) toast(`You are already in ${course?.name || 'another group'}. Ask Wilhelm if you want to change.`);
    }
    if (profile?.leaving) { app().innerHTML = `${header()}<main class="narrow"><h1>Your data is not fully deleted yet</h1><p>The deletion stopped before the end. Press the button to finish it.</p><p class="go"><button class="btn" id="fin">Finish deleting my data</button></p></main>`; $('#fin').onclick = () => leaving(user.email); return; }
    if (profile?.pending && !profile.active) return await waiting(mine);
    if (!profile || !profile.active || !course) return noClass();
    if (page === 'guide') return learnerGuide(header());
    const consent = choicesOf(profile);
    if (!consent.basic || page === 'choices') return await choicesPage({ email: user.email, profile, header: header(), first: !consent.basic, done: c => { profile.consent = { ...c, at: new Date() }; if (location.hash === '#/' || !location.hash) route(); else location.hash = '#/'; } });
    if (page === 'lesson') { const n = course.lessons.findIndex(l => l.id === id); return await lessonPage({ email: user.email, topicId: id, number: n + 1, step: ['watch', 'words', 'write', 'listen', 'speak', 'result'].includes(step) ? step : 'watch', header: header(), consent, name: profile.name || '' }); }
    if (page === 'notes') return await notesPage({ id, course, header: header() });
    if (page === 'teacher') return await aboutPage(header());
    if (page === 'extra' && id) return await extraPage({ email: user.email, id, header: header() });
    if (page === 'report') return await report(mine);
    await home(mine);
  } catch (e) { if (e?.stale) return; console.error(e); if (mine === run) app().innerHTML = `${header()}<main><h1>This page did not open</h1><p>${esc(explain(e))}</p><p class="go"><a class="btn" href="#/">Go back</a></p></main>`; }
}

function signIn(mode = 'in', group = '') {
  const T = { in: ['Sign in', 'Sign in'], up: ['Create your password', 'Create password'], reset: ['Reset your password', 'Send me the link'] }[mode];
  app().innerHTML = `<div class="gate"><section class="intro">${brand}<div><h1>Wilhelm Online English Classes</h1><p>Practise after every lesson. Watch a short video, write, speak, and see your result straight away.</p></div><p class="small">Private and group classes for adults, levels B1, B2 and C. <a href="#/privacy">Privacy notice</a></p></section>
  <section class="door"><form id="f" novalidate><h2>${group && mode !== 'reset' ? `Join ${esc(group)}` : T[0]}</h2>${group && mode !== 'reset' ? '<p>Sign in with your own email. Then you can ask to join the class.</p>' : ''}
    ${mode === 'up' ? (group ? '' : '<p>Use the email address you gave to Wilhelm.</p>') : mode === 'reset' ? '<p>We will email you a link to choose a new password.</p>' : ''}
    ${mode !== 'reset' ? '<button type="button" class="btn ghost full" id="g"><svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9V13A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3L15 2.3A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"/></svg> Continue with Google</button><p class="or">' + (group && mode === 'up' ? 'or use your email and choose a password' : 'or use your email and a password') + '</p>' : ''}
    <label>Email<input id="e" type="email" autocomplete="email" required></label>
    ${mode !== 'reset' ? `<label>Password<input id="p" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="8" required></label>` : ''}
    <button class="btn full">${T[1]}</button><p class="err" role="alert"></p>
    <p class="alt">${mode === 'in' ? '<button type="button" class="link" data-m="up">First time? Create your password</button><button type="button" class="link" data-m="reset">Forgot password?</button>' : '<button type="button" class="link" data-m="in">' + (group && mode === 'up' ? 'I already have a password' : 'Back to sign in') + '</button>'}</p>
  </form></section></div>`;
  const keep = $('#e').value, err = t => ($('.err').textContent = t);
  document.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => { const v = $('#e').value; signIn(b.dataset.m, group); $('#e').value = v || keep; }));
  $('#g')?.addEventListener('click', async e => { e.target.disabled = true; try { await session.google(); } catch (x) { err(explain(x)); } e.target.disabled = false; });
  $('#f').addEventListener('submit', async ev => {
    ev.preventDefault(); err(''); const e = $('#e').value.trim().toLowerCase(), p = $('#p')?.value, b = $('#f .btn.full:not(#g)');
    if (!/^\S+@\S+\.\S+$/.test(e)) return err('Check the email address.');
    if (mode === 'up' && p.length < 8) return err('Use at least 8 characters.');
    b.disabled = true;
    try { if (mode === 'in') await session.signIn(e, p); else if (mode === 'up') await session.signUp(e, p); else { await session.reset(e); signIn('in', group); toast('If this email has an account, the link is on its way.'); return; } }
    catch (x) { err(explain(x)); }
    b.disabled = false;
  });
}
const deadLink = '<h1>This link does not work any more</h1><p>Each link to join works for 24 hours only. Ask Wilhelm for a new link. If you are already in a class, you do not need a link: just sign in.</p>';
/** Somebody opened a join link and is not signed in yet. */
async function joinDoor(mine) {
  let inv; try { inv = await learner.invite(join.code); } catch (e) { console.error(e); if (mine === run) { signIn('up'); toast(explain(e), true); } return; } if (mine !== run) return;
  if (linkLive(inv)) return signIn('up', inv.name);
  join.code = ''; app().innerHTML = `<header class="top">${brand}</header><main class="narrow">${deadLink}<p class="go"><a class="btn" href="#/" onclick="location.reload()">Sign in</a></p></main>`;
}
async function joinPage(mine) {
  const inv = await learner.invite(join.code); if (mine !== run) return;
  if (!linkLive(inv)) { join.code = ''; app().innerHTML = `${header()}<main class="narrow">${deadLink}</main>`; return; }
  app().innerHTML = `${header()}<main class="narrow"><h1>Join ${esc(inv.name)}</h1><p>Write your name and send your request. Wilhelm approves each new learner. You are signed in as <strong>${esc(user.email)}</strong>.</p>
    <form id="j" novalidate><label>Your name<input id="n" autocomplete="name" maxlength="80" value="${esc(user.name)}" required></label>
    <p class="small">Your name and email are saved so that Wilhelm can read your request. If he does not approve it, they are deleted. <a href="#/privacy">Privacy notice</a></p>
    <p class="err" role="alert"></p><p class="go"><button class="btn">Send my request</button> <button type="button" class="btn ghost" id="nj">Do not join</button></p></form></main>`;
  $('#nj').onclick = () => { join.code = ''; route(); };
  $('#j').onsubmit = e => {
    e.preventDefault(); const name = $('#n').value.replace(/\s+/g, ' ').trim(); if (!name) { $('#j .err').textContent = 'Write your name.'; return; }
    busy($('#j .btn'), 'Sending…', async () => { if (!linkLive(inv)) return route(); await learner.join(user.email, name, inv); join.code = ''; profile = await learner.profile(user.email); toast('Your request is sent.'); route(); });
  };
}
/** The request is sent, and the teacher has not answered yet. */
async function waiting(mine) {
  const inv = await learner.invite(profile.via).catch(() => null); if (mine !== run) return;
  app().innerHTML = `${header()}<main class="narrow"><h1>Your request is waiting</h1><p>You asked to join ${inv ? `<strong>${esc(inv.name)}</strong>` : 'the class'} as <strong>${esc(profile.name)}</strong>, with the email ${esc(user.email)}.</p><p>Wilhelm reads each request. You will get an email with his answer. Look in your spam folder too.</p>
    <p class="go"><button class="btn" id="chk">Check now</button> <button class="btn ghost" id="bye">Cancel my request</button></p></main>`;
  $('#chk').onclick = e => busy(e.target, 'Checking…', async () => { profile = await learner.profile(user.email); if (!profile?.active) { if (!profile) return route(); return toast('Not approved yet. Please try again later.'); } course = await learner.course(profile.course); toast(`Welcome to ${course.name}.`); route(); });
  $('#bye').onclick = () => leaving(user.email, true);
}
function checkInbox() {
  app().innerHTML = `${header()}<main class="narrow"><h1>Check your email</h1><p>We sent a link to <strong>${esc(user.email)}</strong>. Open it to confirm that the address is yours, then come back here. Look in your spam folder too.</p>
    <p class="go"><button class="btn" id="ok">I opened the link</button> <button class="btn ghost" id="again">Send it again</button></p></main>`;
  $('#ok').onclick = e => busy(e.target, 'Checking…', async () => { if (await session.recheck()) location.reload(); else toast('Not confirmed yet. Open the link in the email first.', true); });
  $('#again').onclick = e => busy(e.target, 'Sending…', async () => { await session.sendCheck(); toast('Sent. Check your inbox.'); });
}
function noClass() {
  try { Object.keys(localStorage).filter(k => k.startsWith('draft:')).forEach(k => localStorage.removeItem(k)); } catch { /* private window */ }
  app().innerHTML = `${header()}<main class="narrow"><h1>${profile && !profile.active ? 'Your access is paused' : 'You are not in a class yet'}</h1><p>You are signed in as <strong>${esc(user.email)}</strong>. ${profile && !profile.active ? 'Contact Wilhelm to open your class again.' : 'Ask Wilhelm to add this email to your class. If you gave him a different email, sign out and use that one.'}</p><p class="go"><button class="btn" onclick="location.reload()">Try again</button> <a class="btn ghost" href="#/privacy">Privacy notice</a> <button class="btn ghost" id="bye">Delete all my data</button></p></main>`;
  $('#bye').onclick = () => leaving(user.email);
}
async function home(mine) {
  document.body.dataset.level = course.level;
  [course, profile] = await Promise.all([learner.course(profile.course).then(c => c || course, () => course), learner.profile(user.email).then(p => p || profile, () => profile)]); // new assignments appear without signing in again
  const [list, about, extra] = await Promise.all([learner.allWork(user.email), aboutCard(), extraCard(user.email, course, profile)]), work = Object.fromEntries(list.map(w => [w.id, w])); if (mine !== run) return;
  const rows = course.lessons.map((l, i) => {
    const w = work[l.id], t = total(w), g = grade(t.percent), started = w?.first || w?.heard || w?.speaking;
    const next = !w?.first ? 'watch' : !w.heard ? 'listen' : !spokenDone(w) ? 'speak' : 'result';
    return { l, i, t, g, w, next, started, state: g ? `${t.percent}%` : started ? (!w.first ? 'Writing to do' : !w.heard ? 'Listening to do' : 'Speaking to do') : 'Not started' };
  });
  const done = rows.filter(r => r.g), avg = done.length ? Math.round(done.reduce((s, r) => s + r.t.percent, 0) / done.length) : null, todo = rows.find(r => r.next !== 'result');
  const q = nextQuote();
  app().innerHTML = `${header()}<main><figure class="quote" id="quote">${quoteHtml(q)}</figure>${rows.some(r => r.started) ? '' : '<div class="key start"><h3>New here?</h3><p>The guide shows you every step, with pictures. You can open it at any time from the top of the page. <span lang="es">También está en español.</span></p><p><a class="btn sm" href="#/guide">See how it works</a></p></div>'}${about}<div class="hello"><div><h1>Home page <small>All your assignments</small></h1><p>${esc(course.name)}. ${done.length} of ${rows.length} lessons finished${avg != null ? `, average ${avg}%` : ''}.</p></div>${todo ? `<a class="btn" href="#/lesson/${todo.l.id}/${todo.next}">${todo.started ? 'Continue' : 'Start'} lesson ${todo.i + 1}</a>` : ''}${rows.some(r => r.started) ? '<a class="btn ghost" href="#/report">My course report</a>' : ''}<a class="btn ghost" href="#/notes">Lesson notes</a></div>
    <div class="track" role="img" aria-label="${done.length} of ${rows.length} finished"><i style="width:${100 * done.length / rows.length}%"></i></div>${extra}
    <ol class="lessons">${rows.map(r => `<li><a href="#/lesson/${r.l.id}/${r.next}"><span class="num">${r.i + 1}</span><span class="name">${esc(r.l.title)}${r.w?.teacher?.note ? '<em>Wilhelm left you a note</em>' : ''}</span><span class="state ${r.started && !r.g ? 'part' : ''}">${r.state}</span>${chip(r.g)}</a></li>`).join('')}</ol></main>`;
  $('#quote').onclick = e => { if (e.target.id === 'more') { $('#quote').innerHTML = quoteHtml(nextQuote()); $('#more').focus(); } };
}
const quoteHtml = q => `<blockquote>${esc(q.text)}</blockquote><figcaption>${q.by ? `${esc(q.by)}${q.original ? `, <i>${esc(q.original)}</i>` : ''}` : ''} <button type="button" class="link" id="more">Show me another</button></figcaption>`;

/** The learner's own report on the whole course. It can be read at any time. */
async function report(mine) {
  const works = await learner.allWork(user.email), did = (await learner.allExtra(user.email)).filter(d => d.first), extras = did.map(d => ({ title: course.extras?.find(x => x.id === d.id)?.title || profile.extras?.[d.id]?.title || 'Extra assignment', percent: d.percent })), topics = {}, keys = {}, listenKeys = {};
  await Promise.all(works.map(async w => {
    if (!course.lessons.some(l => l.id === w.id)) return;
    [topics[w.id], keys[w.id], listenKeys[w.id]] = await Promise.all([learner.topic(w.id), w.first && learner.key(w.id), w.heard && learner.listenKey(w.id)]);
  }));
  if (mine !== run) return;
  app().innerHTML = `${header()}<main class="lesson">${homeLink()}${pageHtml(gather({ student: profile, course, works, topics, keys, listenKeys, extras }))}<p class="go noprint"><button class="btn ghost" onclick="print()">Print or save as PDF</button></p></main>`;
}
