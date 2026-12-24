// Teacher area: learners, results, lessons.
import { teacher, learner } from './db.js';
import { choicesOf, consentLine } from './consent.js';
import { spokenDone, grade } from './marking.js';
import { SKILLS, mean, started, check as recheck, gather, emailHtml, emailText, letter } from './report.js';
import { googleKey, SCOPE, fillSheet, sheetUrl, sendMail, deleteSignIn } from './google.js';
import { writingReport, listeningReport, script, speakingChecks, advice } from './lesson.js';
import { teacherGuide, jump } from './guide.js';
import { editPage } from './editor.js';
import { aboutTab } from './about.js';
import { extraTab, extraResults } from './extra.js';
import { esc, $, $$, app, toast, day, chip, busy, twoStep, thisPage, explain, LINK_HOURS, linkEnd } from './ui.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const site = () => location.origin + location.pathname;
let extraDone = []; // results in the extra assignments
const extrasOf = s => extraDone.filter(x => x.email === s.email);
let keys, listenKeys, topics, asking = 0, sheetId = null;
/** Everybody who is in a class. Requests that are still waiting are counted, and shown only on the Learners page. */
const classList = async () => { const all = await teacher.students(); asking = all.filter(isAsking).length; return all.filter(s => !isAsking(s)); };
const isAsking = s => !!s.pending && !s.active;
const load = async () => { extraDone = (await extraResults()).rows; keys ??= await teacher.keys(); listenKeys ??= await teacher.listenKeys(); topics ??= Object.fromEntries((await teacher.topics()).map(t => [t.id, t])); };

export async function teacherPage(page, id, sub, header) {
  const tabs = [['learners', 'Learners'], ['results', 'Results'], ['lessons', 'Lessons'], ['extra', 'Extra assignments'], ['about', 'About me'], ['guide', 'Guide']];
  const on = page === 'learner' || page === 'work' ? 'results' : page === 'edit' ? 'lessons' : page;
  const live = thisPage(), frame = body => { live(); app().innerHTML = `${header}<nav class="tabs" aria-label="Teacher area">${tabs.map(([k, n]) => `<a href="#/${k}" ${k === on ? 'aria-current="page"' : ''}>${n}${k === 'learners' && asking ? ` <span class="count" aria-label="${asking} waiting">${asking}</span>` : ''}</a>`).join('')}</nav><main class="wide">${body}</main>`; };
  frame('<p class="loading">Loading…</p>');
  if (page === 'guide') { frame(teacherGuide()); return jump(); }
  if (page === 'about') return aboutTab(frame);
  const [courses, linkedSheet] = await Promise.all([teacher.courses(), teacher.setting('sheet').catch(() => null)]); sheetId = linkedSheet?.fileId;
  if (page === 'lessons') return lessonsTab(frame, courses);
  if (!courses.length) return frame(`<h1>Welcome, Wilhelm</h1><p>Load your lessons first. It takes one minute and you do it only once.</p><p class="go"><a class="btn" href="#/lessons">Load the lessons</a></p>`);
  if (page === 'extra') return extraTab(frame, courses, id, sub, header, classList);
  if (page === 'edit') { keys = listenKeys = topics = null; return editPage(frame, courses, id, sub); }
  if (page === 'learner') return learnerPage(frame, courses, decodeURIComponent(id));
  if (page === 'results') return resultsTab(frame, courses, id);
  if (page === 'work') return workPage(frame, courses, decodeURIComponent(id), sub);
  return learnersTab(frame, courses);
}
const options = (courses, v) => courses.map(c => `<option value="${c.id}" ${c.id === v ? 'selected' : ''}>${esc(c.name)} (${c.lessons.length} lessons)</option>`).join('');

function progress(s, courses, works) {
  const c = courses.find(x => x.id === s.course), W = works.filter(w => w.email === s.email), n = c ? c.lessons.filter(l => { const w = W.find(x => x.id === l.id); return w && check(w).t.percent != null; }).length : 0;
  return { n, all: !!c && c.lessons.length > 0 && n === c.lessons.length, text: c ? `${n} of ${c.lessons.length}` : '–', any: W.some(started) || extrasOf(s).length > 0, of: c?.lessons.length };
}

/** Send a progress report by email to one learner or to several. Nothing is deleted. */
function mailProgress(people, courses, works) {
  const mine = s => works.filter(w => w.email === s.email), go = people.filter(s => s.active !== false && (mine(s).some(started) || extrasOf(s).length)), rest = people.length - go.length;
  if (!go.length) return toast(people.length === 1 ? 'There is no work to report yet.' : 'Nobody in this group has done an activity yet.', true);
  const one = go.length === 1 ? go[0] : null, box = document.createElement('dialog'); box.className = 'ask';
  box.innerHTML = `<form method="dialog"><h2>${one ? `Email a progress report to ${esc(one.name || one.email)}` : `Email progress reports to ${go.length} learners`}</h2>
    <p>${one ? `It goes to ${esc(one.email)}.` : 'Each learner gets only their own report.'}${rest && !one ? ` ${rest} ${rest === 1 ? 'learner has' : 'learners have'} no work yet or ${rest === 1 ? 'is' : 'are'} paused, and will not get an email.` : ''}</p>
    <label>Your message (you can leave this empty)<textarea id="note2" rows="3" maxlength="1500" placeholder="I can see good progress in your listening."></textarea></label>
    <fieldset><legend>Report</legend><label class="opt"><input type="radio" name="kind" value="simple" checked> Simple: marks and the main areas to strengthen</label><label class="opt"><input type="radio" name="kind" value="detailed"> Detailed: also corrections for every lesson</label></fieldset>
    <p><button type="button" class="link" id="see">Read ${one ? 'it' : 'the first one'} before it goes</button></p><iframe hidden title="Report" sandbox></iframe>
    <p class="err" role="alert"></p><p class="go"><button type="button" class="btn" id="yes">Send</button> <button class="btn ghost" id="no">Cancel</button></p></form>`;
  document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove()); addEventListener('hashchange', () => box.close(), { once: true });
  const kind = () => $('[name=kind]:checked', box).value === 'detailed', extra = () => ({ note: $('#note2', box).value.trim(), site: site() }), frame = $('iframe', box);
  const report = s => gather({ student: s, course: courses.find(c => c.id === s.course) || { name: 'English', lessons: [] }, works: mine(s), topics, keys, listenKeys, extras: extrasOf(s) });
  const show = () => { if (!frame.hidden) frame.srcdoc = emailHtml(report(go[0]), kind(), extra()); };
  $('#see', box).onclick = () => { frame.hidden = !frame.hidden; show(); }; $$('[name=kind]', box).forEach(r => (r.onchange = show)); $('#note2', box).onchange = show;
  let working = false; const left = [...go]; box.addEventListener('cancel', e => working && e.preventDefault());
  $('#yes', box).onclick = async e => {
    const b = e.target, off = v => { working = b.disabled = $('#no', box).disabled = v; }; off(true); $('.err', box).textContent = '';
    try {
      b.textContent = 'Waiting for Google…'; const key = await googleKey(SCOPE.mail);
      while (left.length) { const s = left[0], R = report(s); b.textContent = go.length > 1 ? `Sending ${go.length - left.length + 1} of ${go.length}…` : 'Sending…'; await sendMail(key, s.email, `Your English progress: ${R.group}`, emailText(R, extra()), emailHtml(R, kind(), extra())); left.shift(); await teacher.reported(s.email).catch(() => {}); }
      off(false); box.close(); toast(go.length === 1 ? 'The report is sent.' : `${go.length} reports are sent.`);
    } catch (x) { console.error(x); off(false); b.textContent = go.length > 1 ? `Send the other ${left.length}` : 'Try again'; const n = go.length - left.length; $('.err', box).textContent = `${n ? `${n} sent. ` : ''}${left.length && x.code === 'google/mail' ? `The email to ${left[0].email} could not be sent. Check the address.` : explain(x).replace(' Nothing was deleted.', '')}`; }
  };
}

const newCode = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(14))].map(x => A[x % A.length]).join(''); };
const joinUrl = code => `${site()}#/join/${code}`;
/** One join link for each group. A missing link is made here, and a link that is over is replaced by a new one. A group that was closed stays closed. */
const freshLink = async (c, on = true) => { const i = { id: newCode(), course: c.id, name: c.name, on, expires: new Date(Date.now() + LINK_HOURS * 36e5) }, { id, ...data } = i; await teacher.saveInvite(id, data); return i; };
const timeLeft = i => { const m = Math.max(0, Math.floor((linkEnd(i) - Date.now()) / 6e4)), h = Math.floor(m / 60); return h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : `${Math.max(1, m)} ${m <= 1 ? 'minute' : 'minutes'}`; };
const endText = i => new Date(linkEnd(i)).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
let renew;
async function joinLinks(courses) {
  const have = await teacher.invites();
  return Promise.all(courses.map(async c => {
    const mine = have.filter(x => x.course === c.id).sort((a, b) => linkEnd(b) - linkEnd(a)); let i = mine.find(x => linkEnd(x) > Date.now());
    if (!i) i = await freshLink(c, mine[0]?.on ?? true);
    await Promise.all(mine.filter(x => linkEnd(x) <= Date.now()).map(x => teacher.dropInvite(x.id)));
    return { ...i, name: c.name };
  }));
}
function wireLinks(links, again) {
  // The page can stay open for days: change the links when their time is over, but never while a window is open.
  clearTimeout(renew); const here = $('.links'), look = () => { if (!here.isConnected) return; if (links.some(i => linkEnd(i) <= Date.now()) && !$('dialog[open]') && !$('#who')?.value) return again(); renew = setTimeout(look, 6e4); }; renew = setTimeout(look, 6e4);
  const copy = async (t, done, i) => { if (linkEnd(i) <= Date.now()) { await again(); return toast('That link was over, so here is a new one. Press the button again.', true); } try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('The browser did not allow copying.', true); } };
  $$('[data-code]').forEach(li => {
    const i = links.find(x => x.id === li.dataset.code);
    $('[data-a=link]', li).onclick = () => copy(joinUrl(i.id), `The link for ${i.name} is copied. It works for ${timeLeft(i)} more.`, i);
    $('[data-a=msg]', li).onclick = () => copy(`Hello everyone,\n\nHere is the link to join our online English assignments for ${i.name}:\n${joinUrl(i.id)}\n\nPlease use it soon: the link stops working in ${timeLeft(i)}.\n\n1. Open the link and sign in with your own email.\n2. Write your name and press “Send my request”. I approve it, and you get an email.\n3. Open the site again and choose what it may do. You can read that page in Spanish. You decide whether to use your voice or type your answers.\n\nYou see your marks straight away after each activity.\n\nWilhelm`, 'The message is copied. Paste it into your chat group.', i);
    $('[data-a=on]', li).onclick = e => busy(e.target, 'Saving…', async () => { await teacher.saveInvite(i.id, { on: !i.on }); await again(); });
    twoStep($('[data-a=new]', li), 'Stop the old link?', async () => { await freshLink({ id: i.course, name: i.name }); await teacher.dropInvite(i.id); toast('There is a new link for the next 24 hours. The old one does not work any more.'); await again(); });
  });
}

/** The end of a course: send the report, then delete everything about the learner. Nothing is deleted until the email has gone. */
async function complete(s, courses, works, done) {
  const P = progress(s, courses, works.map(w => ({ ...w, email: s.email }))), who = s.name || s.email, course = courses.find(c => c.id === s.course) || { name: 'English', lessons: [] }, mail = P.any && !s.reportSent, linked = !!(await teacher.setting('sheet'))?.fileId;
  const box = document.createElement('dialog'); box.className = 'ask';
  box.innerHTML = `<form method="dialog"><h2>Complete the course for ${esc(who)}?</h2>
    <p>${s.reportSent ? 'The report was already sent. This finishes the deletion.' : P.any ? `${esc(who)} finished ${P.text} lessons.${P.all ? '' : ' The course is not complete, but you can close it now.'}` : `${esc(who)} has not done any lesson, so no email is sent.`}</p>
    ${mail ? `<fieldset><legend>Report to ${esc(s.email)}</legend><label class="opt"><input type="radio" name="kind" value="detailed" checked> Detailed: marks, areas to strengthen, and corrections for every lesson</label><label class="opt"><input type="radio" name="kind" value="simple"> Simple: marks and the main areas to strengthen</label></fieldset><p><button type="button" class="link" id="see">Read the report before it goes</button></p><iframe hidden title="Report" sandbox></iframe>` : ''}
    <p>Then the site deletes the answers, marks, recordings, email and sign-in of ${esc(who)}. <strong>This cannot be undone.</strong></p>
    <p class="err" role="alert"></p><p class="go"><button type="button" class="btn danger" id="yes">${mail ? 'Send the report and delete the data' : 'Delete the data'}</button> <button class="btn ghost" id="no">Cancel</button></p></form>`;
  document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove());
  addEventListener('hashchange', () => box.close(), { once: true });
  const report = list => gather({ student: s, course, works: list, topics, keys, listenKeys, last: true, extras: extrasOf(s) }), kind = () => box.querySelector('[name=kind]:checked')?.value === 'detailed', frame = $('iframe', box);
  const show = () => { frame.srcdoc = emailHtml(report(works), kind()); };
  $('#see', box)?.addEventListener('click', () => { frame.hidden = !frame.hidden; show(); }); $$('[name=kind]', box).forEach(r => (r.onchange = show));
  let working = false; box.addEventListener('cancel', e => working && e.preventDefault());
  $('#yes', box).onclick = async e => {
    const b = e.target, say = t => { b.textContent = t; }, old = b.textContent; $('.err', box).textContent = ''; working = b.disabled = $('#no', box).disabled = true; let gone = false;
    try {
      say('Waiting for Google…'); const key = await googleKey(...(mail ? [SCOPE.mail] : []), SCOPE.accounts, ...(linked ? [SCOPE.sheet] : []));
      if (mail && !s.reportSent) { say('Sending the report…'); const R = report(await learner.allWork(s.email)); await sendMail(key, s.email, `Your English course report: ${course.name}`, emailText(R), emailHtml(R, kind())); s.reportSent = true; await teacher.updateStudent(s.email, { reportSent: true, active: false }); }
      say('Deleting the data…'); await teacher.removeStudent(s.email); await deleteSignIn(key, s.email); await teacher.removeRecord(s.email); gone = true;
      if (linked) { say('Updating the Google Sheet…'); await fillSheet(key, await tables(courses)); }
      working = false; box.close(); toast(`${who}: ${mail ? 'report sent and ' : ''}all data deleted.`); await done();
    } catch (x) {
      if (x?.stale) return; console.error(x); working = false;
      if (gone) { box.close(); toast('The learner’s data is deleted, but the Google Sheet was not updated. Press “Link to Google Sheet” in Results.', true); return done(); }
      b.disabled = $('#no', box).disabled = false; b.textContent = s.reportSent ? 'Finish deleting' : old;
      $('.err', box).textContent = (s.reportSent && mail ? 'The report was sent, but the deletion did not finish. Press the button again. ' : '') + explain(x);
    }
  };
}

/** A window with one question. `run` gets a function that shows the progress on the button; an error keeps the window open. */
function askFirst({ title, body, yes, danger, run }) {
  const box = document.createElement('dialog'); box.className = 'ask';
  box.innerHTML = `<form method="dialog"><h2>${title}</h2>${body}<p class="err" role="alert"></p><p class="go"><button type="button" class="btn ${danger ? 'danger' : ''}" id="yes">${yes}</button> <button class="btn ghost" id="no">Cancel</button></p></form>`;
  document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove()); addEventListener('hashchange', () => box.close(), { once: true });
  let working = false; box.addEventListener('cancel', e => working && e.preventDefault());
  $('#yes', box).onclick = async e => {
    const b = e.target, off = v => { working = b.disabled = $('#no', box).disabled = v; }; off(true); $('.err', box).textContent = '';
    try { const after = await run(t => { b.textContent = t; }, box); off(false); box.close(); await after?.(); } catch (x) { if (x?.stale) return; console.error(x); off(false); b.textContent = yes; $('.err', box).textContent = x.say || explain(x); }
  };
}
const mailBox = (label, on = true) => `<label class="opt"><input type="checkbox" id="tell" ${on ? 'checked' : ''}> ${label}</label>`;

/** Let one learner in, or several. The access opens first, then the emails go. */
function approve(people, courses, again) {
  const one = people.length === 1 ? people[0] : null; let left = [...people];
  askFirst({
    title: one ? `Approve ${esc(one.name || one.email)}?` : `Approve ${people.length} learners?`, yes: 'Approve',
    body: `${one ? `<p>${esc(one.email)}</p><label>Group<select id="to">${options(courses, one.course)}</select></label>` : `<ul>${people.map(s => `<li>${esc(s.name)}, ${esc(s.email)}: ${esc(courses.find(c => c.id === s.course)?.name || '')}</li>`).join('')}</ul>`}${mailBox(one ? 'Email this learner that the request is approved' : 'Email them that their requests are approved')}`,
    run: async (say, box) => {
      const tell = $('#tell', box).checked; let key; if (tell) { say('Waiting for Google…'); key = await googleKey(SCOPE.mail); }
      const failed = [];
      while (left.length) {
        const s = left[0], course = one ? $('#to', box).value : s.course, group = courses.find(c => c.id === course)?.name || 'your group'; say(one ? 'Approving…' : `Approving ${people.length - left.length + 1} of ${people.length}…`);
        await teacher.updateStudent(s.email, { active: true, pending: false, course }); left.shift();
        if (tell) { const L = letter(s.name || '', [`Your request to join ${group} is approved. Welcome to the class!`, `Sign in with this email address: ${s.email}. On your first visit, the site asks you to choose how you want to work. Then you can start your first lesson.`], site()); try { await sendMail(key, s.email, `You are approved: ${group}`, L.text, L.html); } catch (e) { console.error(e); failed.push(s.email); } }
      }
      return async () => { if (failed.length) toast(`Approved, but the email did not go to ${failed.join(', ')}. Please tell them yourself.`, true); else toast(one ? `${one.name || one.email} is approved${tell ? ', and the email is sent' : ''}.` : `${people.length} learners are approved.`); await again(); };
    },
  });
}
/** Take away the record, the work and the sign-in of one person. */
const erase = async (key, s) => { await teacher.removeStudent(s.email); await deleteSignIn(key, s.email); await teacher.removeRecord(s.email); };

function decline(s, courses, again) {
  const group = courses.find(c => c.id === s.course)?.name || 'the class', who = s.name || s.email; let sent = false;
  askFirst({
    title: `Decline ${esc(who)}?`, yes: 'Decline', danger: true,
    body: `<p>${esc(s.email)}, for ${esc(group)}.</p>${mailBox('Email this person that they have not been added')}<p>Then the name, email and sign-in are deleted from the site.</p>`,
    run: async (say, box) => {
      const tell = $('#tell', box).checked && !sent; say('Waiting for Google…'); const key = await googleKey(...(tell ? [SCOPE.mail] : []), SCOPE.accounts);
      if (tell) { say('Sending the email…'); const L = letter(s.name || '', [`Thank you for your request to join ${group}. You have not been added to this class.`, 'Your name, email address and sign-in are now being deleted from the site, so there is nothing more for you to do.']); await sendMail(key, s.email, `Your request to join ${group}`, L.text, L.html); sent = true; }
      say('Deleting…'); await erase(key, s); return async () => { toast(`${who} is declined${sent ? ', and the email is sent' : ''}.`); await again(); };
    },
  });
}
function remove(s, worked, courses, again) {
  const who = s.name || s.email, group = courses.find(c => c.id === s.course)?.name || 'the class'; let sent = false;
  askFirst({
    title: `Remove ${esc(who)} from the class?`, yes: 'Remove and delete the data', danger: true,
    body: `<p>${esc(who)} can no longer enter. The answers, marks, recordings, email and sign-in are deleted. <strong>This cannot be undone.</strong></p>${worked ? '<p>This learner has done some work. To send a last report first, press Cancel and use “Force complete”.</p>' : ''}${mailBox('Email this learner that they have been removed', false)}`,
    run: async (say, box) => {
      const tell = $('#tell', box).checked && !sent, linked = !!sheetId; say('Waiting for Google…'); const key = await googleKey(...(tell ? [SCOPE.mail] : []), SCOPE.accounts, ...(linked ? [SCOPE.sheet] : []));
      if (tell) { say('Sending the email…'); const L = letter(s.name || '', [`You are no longer in ${group}, so you cannot open the lessons on the site any more.`, 'Your answers, marks, recordings, email address and sign-in are now being deleted from the site.']); await sendMail(key, s.email, `Your place in ${group}`, L.text, L.html); sent = true; }
      say('Deleting the data…'); await erase(key, s); let old = false;
      if (linked) { say('Updating the Google Sheet…'); try { await fillSheet(key, await tables(courses)); } catch (e) { console.error(e); old = true; } }
      return async () => { toast(old ? `${who} is removed, but the Google Sheet was not updated. Press “Link to Google Sheet” in Results.` : `${who} is removed, and all the data is deleted.`, old); await again(); };
    },
  });
}

/** The tables for the Google Sheet: one overview, and one tab for each group. */
async function tables(courses) {
  await load(); const [students, works] = await Promise.all([classList(), teacher.everyWork()]), W = {}; works.forEach(w => ((W[w.email] ??= {})[w.id] = check(w)));
  const stamp = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }), all = [];
  const groups = courses.map(c => { const rows = students.filter(s => s.course === c.id).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)).map(s => summary(s, c.lessons, W[s.email])); rows.forEach(r => all.push([c, r]));
    return { title: c.name, rows: [['Name', 'Email', 'Average %', ...c.lessons.flatMap((l, i) => [`${i + 1}. ${l.title}: writing`, `${i + 1}. Listening`, `${i + 1}. Speaking`, `${i + 1}. Total`])], ...rows.map(r => [r.s.name, r.s.email, r.avg, ...r.cells.flatMap(x => [x?.t.writing, x?.t.listening, x?.t.speaking, x?.t.percent])])] }; });
  return [{ title: 'Overview', rows: [['Name', 'Email', 'Group', 'Lessons finished', 'Lessons in course', 'Average %', 'Writing %', 'Listening %', 'Speaking %', 'Last visit', 'Needs support', `Updated ${stamp}`], ...all.map(([c, r]) => [r.s.name, r.s.email, c.name, r.n, c.lessons.length, r.avg, r.skill.writing, r.skill.listening, r.skill.speaking, day(r.s.lastSeen) || 'Not yet', r.why.join('. ')])] }, ...groups];
}

async function learnersTab(frame, courses) {
  const [everyone, works, , links] = await Promise.all([teacher.students(), teacher.everyWork(), load(), joinLinks(courses)]), asks = everyone.filter(isAsking).sort((a, b) => (a.addedAt?.seconds ?? a.addedAt ?? 0) - (b.addedAt?.seconds ?? b.addedAt ?? 0)), list = everyone.filter(s => !isAsking(s)).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)); asking = asks.length;
  const ready = list.filter(s => progress(s, courses, works).all);
  frame(`<h1>Learners</h1>
    ${asks.length ? `<section class="card asks" id="asks"><div class="bar"><h2>${asks.length} ${asks.length === 1 ? 'request' : 'requests'} to join</h2>${asks.length > 1 ? '<button class="btn ghost sm" id="yesall">Approve all</button>' : ''}</div><p>Check each name and email. Nobody can see a lesson before you approve.</p><ul>${asks.map(s => `<li data-ask="${esc(s.email)}"><div><strong>${esc(s.name)}</strong><br>${esc(s.email)}<br><span class="small">${esc(courses.find(c => c.id === s.course)?.name || 'Unknown group')}, asked on ${day(s.addedAt)}</span></div><div class="acts"><button class="btn sm" data-a="yes">Approve</button><button class="btn ghost sm" data-a="no">Decline</button></div></li>`).join('')}</ul></section>` : ''}
    ${ready.length ? `<div class="key" id="ready"><h3>Finished every lesson</h3><p>Send the last report. Then all their data is deleted.</p><div class="acts">${ready.map(s => `<button class="btn sm" data-ready="${esc(s.email)}">Complete ${esc(s.name || s.email)}</button>`).join('')}</div></div>` : ''}
    <section class="card links"><h2>Join links</h2><p>Copy the link of a group and post it in your chat. Learners open it, sign in with their own email and ask to join that group. You approve or decline each request at the top of this page.</p><p><b>Each link works for 24 hours.</b> Then it stops, and a new one is ready here when you open this page. Learners who are already in the class are not affected.</p>
      <ul>${links.map(i => `<li data-code="${i.id}" class="${i.on ? '' : 'off'}"><strong>${esc(i.name)}</strong><code>${esc(joinUrl(i.id))}</code>${i.on ? '' : '<span class="small">Closed: nobody can ask to join with it.</span>'}${i.on ? `<span class="small">Works until ${endText(i)} (${timeLeft(i)} left)</span>` : ''}<div class="acts"><button class="btn sm" data-a="link">Copy link</button><button class="btn ghost sm" data-a="msg">Copy message</button><button class="btn ghost sm" data-a="on">${i.on ? 'Close' : 'Open again'}</button><button class="btn ghost sm" data-a="new">New link</button></div></li>`).join('')}</ul></section>
    <form id="add" class="card"><h2>Add learners yourself</h2><p>Write one learner on each line: the email, or the name and the email.</p>
      <label>Learners<textarea id="who" rows="3" placeholder="Ana Pérez ana@example.com" required></textarea></label>
      <label>Group<select id="grp" required><option value="">Choose a group</option>${options(courses)}</select></label>
      <button class="btn">Add to the group</button><p class="err" role="alert"></p></form>
    <div class="bar"><h2>${list.length} ${list.length === 1 ? 'learner' : 'learners'}</h2>${list.length ? `<label class="inline">Show<select id="only"><option value="">All groups</option>${options(courses)}</select></label>` : ''}</div>
    ${list.length ? `<div class="scroll"><table class="people"><thead><tr><th>Learner</th><th>Group</th><th>Finished</th><th>Last visit</th><th>Actions</th></tr></thead><tbody>${list.map(s => `<tr data-e="${esc(s.email)}" data-c="${esc(s.course)}" class="${s.active ? '' : 'off'}"><td><strong>${esc(s.name || s.email)}</strong>${s.name ? `<br><span class="small">${esc(s.email)}</span>` : ''}${s.via ? `<br><span class="small">Asked with the link, ${day(s.addedAt)}</span>` : ''}${s.active ? '' : '<br><span class="small">Paused</span>'}</td><td><select aria-label="Group for ${esc(s.name || s.email)}">${options(courses, s.course)}</select></td><td>${progress(s, courses, works).text}</td><td>${day(s.lastSeen) || 'Not yet'}</td><td><div class="acts"><button class="btn ghost sm" data-a="mail">Email progress</button>${s.lastSeen ? '' : '<button class="btn ghost sm" data-a="invite">Copy invitation</button>'}<button class="btn ghost sm" data-a="pause">${s.active ? 'Pause' : 'Open again'}</button><button class="btn ${progress(s, courses, works).all ? '' : 'ghost'} sm" data-a="end">${progress(s, courses, works).all ? 'Mark as completed' : 'Force complete'}</button><button class="btn ghost sm" data-a="remove">Remove</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p>No learners yet. Add the first one above.</p>'}`);
  const again = () => learnersTab(frame, courses); wireLinks(links, again);
  $$('[data-ask]').forEach(li => { const s = asks.find(x => x.email === li.dataset.ask); $('[data-a=yes]', li).onclick = () => approve([s], courses, again); $('[data-a=no]', li).onclick = () => decline(s, courses, again); });
  if ($('#yesall')) $('#yesall').onclick = () => approve(asks, courses, again); $$('[data-ready]').forEach(b => { const s = list.find(x => x.email === b.dataset.ready); b.onclick = () => complete(s, courses, works.filter(w => w.email === s.email), again); });
  $('#add').addEventListener('submit', e => {
    e.preventDefault(); const err = t => ($('#add .err').textContent = t); err('');
    const people = $('#who').value.split(/[\n;]+/).map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/[^\s<>,()]+@[^\s<>,()]+/); const email = (m?.[0] || '').toLowerCase(); return { line: l, email, name: m ? l.replace(m[0], '').replace(/[<>,()]/g, ' ').replace(/\s+/g, ' ').trim() : '' }; });
    const bad = people.filter(p => !EMAIL.test(p.email)), course = $('#grp').value;
    if (!people.length) return err('Write at least one email.'); if (bad.length) return err(`Check this line: ${bad[0].line}`); if (!course) return err('Choose a group.');
    busy($('#add .btn'), 'Adding…', async () => { for (const p of people) await teacher.addStudent(p.email, { course, active: true, pending: false, ...(p.name && { name: p.name }) }); toast(`${people.length} added. Send them the invitation next.`); await again(); });
  });
  $('#only')?.addEventListener('change', e => $$('tbody tr').forEach(r => (r.hidden = e.target.value && r.dataset.c !== e.target.value)));
  $$('tbody tr').forEach(r => {
    const s = list.find(x => x.email === r.dataset.e);
    $('select', r).onchange = async e => { try { await teacher.updateStudent(s.email, { course: e.target.value }); s.course = r.dataset.c = e.target.value; toast(`${s.name || s.email} is now in ${courses.find(c => c.id === s.course).name}.`); } catch { toast('The group did not change. Try again.', true); e.target.value = s.course; } };
    $('[data-a=pause]', r).onclick = e => busy(e.target, 'Saving…', async () => { await teacher.updateStudent(s.email, { active: !s.active }); await again(); });
    $('[data-a=end]', r).onclick = () => complete(s, courses, works.filter(w => w.email === s.email), again);
    $('[data-a=remove]', r).onclick = () => remove(s, works.some(w => w.email === s.email && started(w)), courses, again);
    $('[data-a=mail]', r).onclick = () => mailProgress([s], courses, works);
    if ($('[data-a=invite]', r)) $('[data-a=invite]', r).onclick = async () => {
      const text = `Hello${s.name ? ' ' + s.name.split(' ')[0] : ''},\n\nYour English assignments are ready. After each lesson you can watch a short video, write, listen and speak. You see your result straight away.\n\n1. Open ${site()}\n2. Press “Continue with Google”, or “First time? Create your password”.\n3. Use this email: ${s.email}\n\nThe site asks for your permission first. You choose whether to use your voice or type your answers.\n\nWilhelm`;
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into WhatsApp or an email.'); } catch { toast('The browser did not allow copying.', true); }
    };
  });
}

const check = w => recheck(w, topics[w.id], keys[w.id], listenKeys[w.id]);
const MEDIA = { writing: w => w.first, listening: w => w.heard, speaking: spokenDone };
const daysSince = t => { const d = t?.toDate ? t.toDate() : t ? new Date(t) : null; return d ? Math.floor((Date.now() - d) / 864e5) : null; };
/** What is still to do in one lesson, in words. */
const missing = w => Object.keys(SKILLS).filter(k => !(w && MEDIA[k](w))).map(k => SKILLS[k].toLowerCase());
function summary(s, lessons, W = {}) {
  const cells = lessons.map(l => W[l.id]), fin = cells.filter(x => x?.t.percent != null), skill = Object.fromEntries(Object.keys(SKILLS).map(k => [k, mean(cells.map(x => x?.t[k]))]));
  const avg = mean(fin.map(x => x.t.percent)), away = daysSince(s.lastSeen), added = daysSince(s.addedAt), why = [];
  if (s.active !== false) {
    if (avg != null && avg < 60) why.push(`Average ${avg}%`);
    for (const k in SKILLS) if (skill[k] != null && skill[k] < 60) why.push(`${SKILLS[k]} ${skill[k]}%`);
    cells.forEach((x, i) => { if (x?.t.percent != null && x.t.percent < 50) why.push(`${lessons[i].title}: ${x.t.percent}%`); });
    if (away == null && added >= 7) why.push('Has not signed in yet'); else if (away >= 10 && fin.length < lessons.length) why.push(`No visit for ${away} days`);
  }
  return { s, cells, avg, skill, n: fin.length, why };
}
async function resultsTab(frame, courses, id) {
  await load();
  const [students, works, link0] = await Promise.all([classList(), teacher.everyWork(), teacher.setting('sheet')]), sheet = link0?.fileId;
  const c = courses.find(x => x.id === id) || courses.find(x => students.some(s => s.course === x.id)) || courses[0];
  const mine = students.filter(s => s.course === c.id).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const W = {}; works.forEach(w => ((W[w.email] ??= {})[w.id] = check(w)));
  const rows = mine.map(x => summary(x, c.lessons, W[x.email])), help = rows.filter(x => x.why.length);
  const link = x => `<a href="#/learner/${encodeURIComponent(x.email)}">${esc(x.name || x.email)}</a>`;
  frame(`<div class="bar"><h1>Results</h1><label class="inline">Group<select id="g">${options(courses, c.id)}</select></label><button class="btn ghost" id="mail">Email progress reports</button><button class="btn" id="sheet">Link to Google Sheet</button></div><p class="small" id="where">${sheet ? `Press the button to update it. <a href="${sheetUrl(sheet)}" target="_blank" rel="noopener">Open the Google Sheet</a>` : 'Press the button to make a private Sheet in your Google Drive with the results of every group. Press it again at any time to update it.'}</p>
    ${help.length ? `<div class="help"><h3>Needs support</h3><ul>${help.map(x => `<li>${link(x.s)}: ${esc(x.why.slice(0, 3).join('. '))}.</li>`).join('')}</ul></div>` : ''}
    ${rows.length ? `<p>Press a name to see everything about a learner. Press a result to read the answers, hear the recordings and leave a note.</p><div class="scroll"><table class="grid"><thead><tr><th>Learner</th><th>Average</th><th>Still to do</th>${c.lessons.map((l, i) => `<th title="${esc(l.title)}"><abbr title="${esc(l.title)}">${i + 1}</abbr></th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${link(r.s)}<span class="small">${r.n} of ${c.lessons.length} finished</span></th><td>${r.avg == null ? '–' : `${chip(grade(r.avg))} ${r.avg}%`}</td><td>${c.lessons.length - r.n || '✓'}</td>${r.cells.map((x, i) => `<td>${x && (x.w.first || x.w.heard || x.w.speaking) ? `<a href="#/work/${encodeURIComponent(r.s.email)}/${c.lessons[i].id}" aria-label="${esc(r.s.name || r.s.email)}, ${esc(c.lessons[i].title)}">${x.t.percent == null ? '<span class="grade part">…</span>' : chip(grade(x.t.percent))}<small>${x.t.percent == null ? 'open' : x.t.percent + '%'}</small></a>` : '<span class="none">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details><summary>Lesson numbers</summary><ol>${c.lessons.map(l => `<li>${esc(l.title)}</li>`).join('')}</ol></details>` : `<p>No learners in ${esc(c.name)} yet. <a href="#/learners">Add learners</a></p>`}`);
  $('#g').onchange = e => (location.hash = `#/results/${e.target.value}`);
  $('#mail').onclick = () => mailProgress(mine, courses, works);
  $('#sheet').onclick = e => busy(e.target, 'Updating…', async () => {
    const key = await googleKey(SCOPE.sheet), id = await fillSheet(key, await tables(courses)), at = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if ($('#where')) $('#where').innerHTML = `Updated at ${at}. <a href="${sheetUrl(id)}" target="_blank" rel="noopener">Open the Google Sheet</a>`; toast('Your Google Sheet is up to date.');
  });
}

async function learnerPage(frame, courses, email) {
  await load();
  const [s, works] = await Promise.all([learner.profile(email), learner.allWork(email)]), c = courses.find(x => x.id === s?.course);
  if (!s || !c) return frame('<h1>This learner is not on the list</h1><p><a href="#/learners">Back to learners</a></p>');
  const r = summary(s, c.lessons, Object.fromEntries(works.map(w => [w.id, check(w)]))), pend = c.lessons.filter((l, i) => r.cells[i]?.t.percent == null);
  const weak = [...new Set(r.cells.flatMap(x => x?.r?.items.filter(m => m.type !== 'free' && (m.state === 'wrong')).map(m => m.why) || []))].slice(0, 8);
  const words = [...new Set(r.cells.flatMap(x => x?.w.speaking?.reading?.missed || []))].slice(0, 14);
  frame(`<p class="crumb"><a href="#/results/${c.id}">Results</a></p><h1>${esc(s.name || s.email)}</h1><p>${esc(c.name)}. ${r.n} of ${c.lessons.length} lessons finished. Last visit: ${day(s.lastSeen) || 'not yet'}.${s.mailedAt ? ` Last progress email: ${day(s.mailedAt)}.` : ''}</p>
    <p><button class="btn ghost" id="mail1">Email progress</button> <button class="btn ${r.n === c.lessons.length ? '' : 'ghost'}" id="end">${r.n === c.lessons.length ? 'Mark as completed' : 'Force complete'}</button> <button class="btn ghost" id="rem">Remove</button></p>
    <p class="notice">${choicesOf(s).basic ? `This learner’s choices (${day(s.consent.at)}): ${consentLine(choicesOf(s))}` : 'This learner has not answered the consent questions yet.'}</p>
    ${r.why.length ? `<div class="help"><h3>Needs support</h3><ul>${r.why.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <dl class="bars"><dt>Average</dt><dd><i style="width:${r.avg ?? 0}%"></i><span>${r.avg == null ? '–' : r.avg + '%'}</span></dd>${Object.keys(SKILLS).map(k => `<dt>${SKILLS[k]}</dt><dd><i style="width:${r.skill[k] ?? 0}%"></i><span>${r.skill[k] == null ? '–' : r.skill[k] + '%'}</span></dd>`).join('')}</dl>
    <h2>Still to do (${pend.length})</h2>${pend.length ? `<ul class="pend">${pend.map(l => { const x = r.cells[c.lessons.indexOf(l)], m = missing(x?.w); return `<li><strong>${esc(l.title)}</strong> <span class="small">${!x ? 'not started' : m.join(', ')}</span></li>`; }).join('')}</ul>` : '<p>Everything is finished.</p>'}
    <h2>Work handed in</h2>${r.cells.some(Boolean) ? `<div class="scroll"><table><thead><tr><th>Lesson</th><th>Writing</th><th>Listening</th><th>Speaking</th><th>Total</th></tr></thead><tbody>${c.lessons.map((l, i) => { const x = r.cells[i]; return x ? `<tr><td><a href="#/work/${encodeURIComponent(email)}/${l.id}">${esc(l.title)}</a></td>${Object.keys(SKILLS).map(k => `<td>${x.t[k] == null ? '–' : x.t[k] + '%'}</td>`).join('')}<td>${x.t.percent == null ? '–' : `${chip(grade(x.t.percent))} ${x.t.percent}%`}</td></tr>` : ''; }).join('')}</tbody></table></div>` : '<p>Nothing yet.</p>'}
    ${weak.length ? `<h2>Grammar to review together</h2><ul class="tips">${weak.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${words.length ? `<h2>Words to practise aloud</h2><p>${words.map(esc).join(', ')}</p>` : ''}`);
  $('#rem').onclick = () => remove(s, works.some(started), courses, () => { location.hash = '#/learners'; });
  $('#mail1').onclick = () => mailProgress([s], courses, works.map(w => ({ ...w, email: s.email })));
  $('#end').onclick = () => complete(s, courses, works, () => { location.hash = '#/learners'; });
}

async function workPage(frame, courses, email, topicId) {
  await load();
  const [s, w] = await Promise.all([learner.profile(email), learner.work(email, topicId)]), topic = topics[topicId];
  if (!s || !w || !topic) return frame('<h1>Nothing here yet</h1><p><a href="#/results">Back to results</a></p>');
  const { r, h, t } = check(w), g = grade(t.percent), sp = w.speaking || {}, tips = advice(topic, w, r, h);
  const part = (p, title) => sp[p] ? `<div class="part"><h3>${title}${sp[p].score != null ? `: ${sp[p].score}%` : ''}</h3>${sp[p].audio ? `<button class="btn ghost" data-play="${p}">Play the recording</button>` : `<p class="small">${sp[p].typed ? 'Typed answer. The learner did not use a voice.' : 'No recording: the learner chose not to keep one.'}</p>`}${sp[p].transcript ? speakingChecks(topic, p, sp[p]) : ''}</div>` : `<p>${title}: not done yet.</p>`;
  frame(`<p class="crumb"><a href="#/results/${s.course}">Results</a> / <a href="#/learner/${encodeURIComponent(email)}">${esc(s.name || s.email)}</a></p><h1>${esc(s.name || s.email)}</h1><p>${esc(topic.title)}, ${topic.level}. Last change ${day(w.updatedAt)}.</p>
    <div class="final">${g ? chip(g) : ''}<div><h2>${t.percent == null ? 'Not finished' : t.percent + '%'}</h2><p>Writing ${t.writing ?? '–'}%, listening ${t.listening ?? '–'}%, speaking ${t.speaking ?? '–'}%${w.practice ? `, best practice score ${w.practice.percent}%` : ''}</p></div></div>
    <form id="note" class="card"><h2>Your note</h2><label>Message to the learner<textarea id="msg" rows="3">${esc(w.teacher?.note)}</textarea></label>
      <label>Your own speaking mark, 0 to 100 (leave empty to keep the automatic mark)<input id="mk" type="number" min="0" max="100" value="${esc(w.teacher?.speaking ?? '')}"></label>
      <button class="btn">Save</button> <button type="button" class="btn ghost" id="reset">Let the learner start again</button></form>
    ${tips.length ? `<h2>What the system recommended</h2><ul class="tips">${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h2>Written activity</h2>${r ? writingReport(topic, w.first, r) : '<p>Not done yet.</p>'}
    <h2>Listening activity</h2>${h ? `${listeningReport(topic, w.heard, h)}<details><summary>Read the script</summary>${script(listenKeys[topicId].script)}</details>` : '<p>Not done yet.</p>'}
    <h2>Speaking activity</h2>${sp.typed ? part('answer', 'Open answer') : part('reading', 'Reading aloud') + part('answer', 'Open answer')}`);
  $('#note').onsubmit = e => { e.preventDefault(); const v = $('#mk').value, n = v === '' ? null : Math.max(0, Math.min(100, Math.round(+v))); busy($('#note .btn'), 'Saving…', async () => { await teacher.note(email, topicId, { note: $('#msg').value.trim(), speaking: n }); toast('Saved. The learner sees it in the result.'); await workPage(frame, courses, email, topicId); }); };
  twoStep($('#reset'), 'Delete this work?', async () => { await teacher.resetWork(email, topicId); toast('Cleared. The learner can do it again.'); location.hash = `#/results/${s.course}`; });
  $$('[data-play]').forEach(b => (b.onclick = () => busy(b, 'Loading…', async () => { const a = await learner.audio(email, `${topicId}_${b.dataset.play}`); if (!a) return toast('This recording is not available.', true); const el = document.createElement('audio'); el.controls = true; el.src = URL.createObjectURL(a); b.replaceWith(el); el.play().catch(() => {}); })));
}

async function lessonsTab(frame, courses, open) {
  keys = listenKeys = topics = null; const list = courses.length ? Object.fromEntries((await teacher.topics()).map(t => [t.id, t])) : {};
  frame(`<div class="bar"><h1>Lessons</h1>${courses.length ? '<a class="btn" href="#/edit/new">Write a new lesson</a>' : ''}</div>${courses.length ? '<p>Open a group to preview a lesson, edit it, change the order, or add another lesson.</p>' : '<p>Choose the file <strong>lessons-import.json</strong> to load all your lessons.</p>'}
    ${courses.map(c => { const rest = Object.values(list).filter(t => !c.lessons.some(l => l.id === t.id)).sort((a, b) => (a.level + a.title).localeCompare(b.level + b.title)); return `<details class="course" data-c="${c.id}" ${open === c.id ? 'open' : ''}><summary>${esc(c.name)} <span class="small">${c.lessons.length} lessons</span></summary><ol class="mini">${c.lessons.map((l, i) => { const t = list[l.id]; return `<li data-id="${l.id}"><span>${esc(l.title)}<br><span class="small">${esc(t?.mission?.title || t?.video?.title)}</span></span><span class="acts"><a class="btn ghost sm" href="#/preview/${l.id}/watch">Preview</a><a class="btn ghost sm" href="#/notes/${l.id}">Notes</a><a class="btn ghost sm" href="#/edit/${l.id}">Edit</a><button class="btn ghost sm" data-m="-1" aria-label="Move ${esc(l.title)} up" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost sm" data-m="1" aria-label="Move ${esc(l.title)} down" ${i < c.lessons.length - 1 ? '' : 'disabled'}>↓</button><button class="btn ghost sm" data-out>Take out</button></span></li>`; }).join('')}</ol>
      <form class="inline addl"><label>Add a lesson<select>${rest.map(t => `<option value="${t.id}">${esc(t.level)}: ${esc(t.title)}</option>`).join('')}</select></label><button class="btn sm" ${rest.length ? '' : 'disabled'}>Add</button></form></details>`; }).join('')}
    <details class="card"><summary>${courses.length ? 'Load a lessons file' : 'Load the lessons'}</summary>${courses.length ? '<p>This replaces all lessons and groups with the ones in the file. Your own edits to those lessons are lost. Learners and results stay.</p>' : ''}<label>Lessons file<input type="file" id="file" accept="application/json,.json"></label></details>`);
  if (!courses.length) $('details.card').open = true;
  $$('details.course').forEach(d => {
    const c = courses.find(x => x.id === d.dataset.c), put = async (lessons, text) => { await teacher.saveCourse(c, lessons); toast(text); await lessonsTab(frame, await teacher.courses(), c.id); };
    $$('li[data-id]', d).forEach((li, i) => {
      $$('[data-m]', li).forEach(b => (b.onclick = () => busy(b, '…', () => { const l = [...c.lessons], [x] = l.splice(i, 1); l.splice(i + +b.dataset.m, 0, x); return put(l, 'The order is saved.'); })));
      twoStep($('[data-out]', li), 'Take it out?', () => put(c.lessons.filter((_, j) => j !== i), 'Taken out of this group. The lesson itself is not deleted.'));
    });
    $('.addl', d).onsubmit = e => { e.preventDefault(); const t = list[$('select', d.querySelector('.addl')).value]; if (t) busy($('.addl button', d), 'Adding…', () => put([...c.lessons, { id: t.id, title: t.title }], `${t.title} is now in ${c.name}.`)); };
  });
  $('#file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!d.courses || !d.topics || !d.keys || !d.listenKeys) throw 0; toast('Loading the lessons…'); await teacher.importLessons(d); toast(`${Object.keys(d.topics).length} lessons loaded.`); await lessonsTab(frame, await teacher.courses()); }
    catch (x) { if (x?.stale) return; console.error(x); toast(x?.code ? 'The lessons could not be saved. Check that you are signed in as the teacher.' : 'This is not a lessons file.', true); }
  };
}
