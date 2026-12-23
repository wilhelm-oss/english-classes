// Teacher area: learners, results, lessons.
import { teacher, learner } from './db.js';
import { choicesOf, consentLine } from './consent.js';
import { spokenDone, markWriting, markListening, total, grade } from './marking.js';
import { writingReport, listeningReport, script, speakingChecks, aiReport, advice } from './lesson.js';
import { editPage } from './editor.js';
import { esc, $, $$, app, toast, day, chip, busy, twoStep, thisPage } from './ui.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const site = () => location.origin + location.pathname;
let keys, listenKeys, topics;
const load = async () => { keys ??= await teacher.keys(); listenKeys ??= await teacher.listenKeys(); topics ??= Object.fromEntries((await teacher.topics()).map(t => [t.id, t])); };

export async function teacherPage(page, id, sub, header) {
  const tabs = [['learners', 'Learners'], ['results', 'Results'], ['lessons', 'Lessons']];
  const on = page === 'learner' || page === 'work' ? 'results' : page === 'edit' ? 'lessons' : page;
  const live = thisPage(), frame = body => { live(); app().innerHTML = `${header}<nav class="tabs" aria-label="Teacher area">${tabs.map(([k, n]) => `<a href="#/${k}" ${k === on ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav><main class="wide">${body}</main>`; };
  frame('<p class="loading">Loading…</p>');
  const courses = await teacher.courses();
  if (page === 'lessons') return lessonsTab(frame, courses);
  if (!courses.length) return frame(`<h1>Welcome, Wilhelm</h1><p>Load your lessons first. It takes one minute and you do it only once.</p><p class="go"><a class="btn" href="#/lessons">Load the lessons</a></p>`);
  if (page === 'edit') { keys = listenKeys = topics = null; return editPage(frame, courses, id, sub); }
  if (page === 'learner') return learnerPage(frame, courses, decodeURIComponent(id));
  if (page === 'results') return resultsTab(frame, courses, id);
  if (page === 'work') return workPage(frame, courses, decodeURIComponent(id), sub);
  return learnersTab(frame, courses);
}
const options = (courses, v) => courses.map(c => `<option value="${c.id}" ${c.id === v ? 'selected' : ''}>${esc(c.name)} (${c.lessons.length} lessons)</option>`).join('');

async function learnersTab(frame, courses) {
  const list = (await teacher.students()).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  frame(`<h1>Learners</h1>
    <form id="add" class="card"><h2>Add learners</h2><p>Write one learner on each line: the email, or the name and the email.</p>
      <label>Learners<textarea id="who" rows="3" placeholder="Ana Pérez ana@example.com" required></textarea></label>
      <label>Group<select id="grp" required><option value="">Choose a group</option>${options(courses)}</select></label>
      <button class="btn">Add to the group</button><p class="err" role="alert"></p></form>
    <div class="bar"><h2>${list.length} ${list.length === 1 ? 'learner' : 'learners'}</h2>${list.length ? `<label class="inline">Show<select id="only"><option value="">All groups</option>${options(courses)}</select></label>` : ''}</div>
    ${list.length ? `<div class="scroll"><table class="people"><thead><tr><th>Learner</th><th>Group</th><th>Last visit</th><th>Actions</th></tr></thead><tbody>${list.map(s => `<tr data-e="${esc(s.email)}" data-c="${esc(s.course)}" class="${s.active ? '' : 'off'}"><td><strong>${esc(s.name || s.email)}</strong>${s.name ? `<br><span class="small">${esc(s.email)}</span>` : ''}${s.active ? '' : '<br><span class="small">Paused</span>'}</td><td><select aria-label="Group for ${esc(s.name || s.email)}">${options(courses, s.course)}</select></td><td>${day(s.lastSeen) || 'Not yet'}</td><td><div class="acts"><button class="btn ghost sm" data-a="invite">Copy invitation</button><button class="btn ghost sm" data-a="pause">${s.active ? 'Pause' : 'Open again'}</button><button class="btn ghost sm" data-a="del">Remove</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p>No learners yet. Add the first one above.</p>'}`);
  const again = () => learnersTab(frame, courses);
  $('#add').addEventListener('submit', e => {
    e.preventDefault(); const err = t => ($('#add .err').textContent = t); err('');
    const people = $('#who').value.split(/[\n;]+/).map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/[^\s<>,()]+@[^\s<>,()]+/); const email = (m?.[0] || '').toLowerCase(); return { line: l, email, name: m ? l.replace(m[0], '').replace(/[<>,()]/g, ' ').replace(/\s+/g, ' ').trim() : '' }; });
    const bad = people.filter(p => !EMAIL.test(p.email)), course = $('#grp').value;
    if (!people.length) return err('Write at least one email.'); if (bad.length) return err(`Check this line: ${bad[0].line}`); if (!course) return err('Choose a group.');
    busy($('#add .btn'), 'Adding…', async () => { for (const p of people) await teacher.addStudent(p.email, { course, active: true, ...(p.name && { name: p.name }) }); toast(`${people.length} added. Send them the invitation next.`); await again(); });
  });
  $('#only')?.addEventListener('change', e => $$('tbody tr').forEach(r => (r.hidden = e.target.value && r.dataset.c !== e.target.value)));
  $$('tbody tr').forEach(r => {
    const s = list.find(x => x.email === r.dataset.e);
    $('select', r).onchange = async e => { try { await teacher.updateStudent(s.email, { course: e.target.value }); s.course = r.dataset.c = e.target.value; toast(`${s.name || s.email} is now in ${courses.find(c => c.id === s.course).name}.`); } catch { toast('The group did not change. Try again.', true); e.target.value = s.course; } };
    $('[data-a=pause]', r).onclick = e => busy(e.target, 'Saving…', async () => { await teacher.updateStudent(s.email, { active: !s.active }); await again(); });
    twoStep($('[data-a=del]', r), 'Remove with all work?', async () => { await teacher.removeStudent(s.email); toast('Removed.'); await again(); });
    $('[data-a=invite]', r).onclick = async () => {
      const text = `Hello${s.name ? ' ' + s.name.split(' ')[0] : ''},\n\nYour English assignments are ready. After each lesson you can watch a short video, write, listen and record your voice. You see your result straight away.\n\n1. Open ${site()}\n2. Press “Continue with Google”, or “First time? Create your password”.\n3. Use this email: ${s.email}\n\nYou choose whether to use your voice or type your answers. For the microphone, please use Chrome, Edge or Safari.\n\nWilhelm`;
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into WhatsApp or an email.'); } catch { toast('The browser did not allow copying.', true); }
    };
  });
}

/** Marks are worked out again from the learner's own first answers, not taken from the learner's browser. */
function check(w) {
  const t = topics[w.id], k = keys[w.id]; if (!t || !k) return { w, t: total(w) };
  const r = w.first ? markWriting(t.questions, k.items, w.first) : null, h = w.heard && listenKeys[w.id] ? markListening(t.listen?.questions || [], listenKeys[w.id].items, w.heard) : null;
  return { w, r, h, t: total({ ...w, writing: r && { percent: r.percent }, listening: h && { percent: h.percent } }) };
}
const SKILLS = { writing: 'Writing', listening: 'Listening', speaking: 'Speaking' }, MEDIA = { writing: w => w.first, listening: w => w.heard, speaking: spokenDone };
const mean = a => { a = a.filter(x => x != null); return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; };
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
  const [students, works] = await Promise.all([teacher.students(), teacher.everyWork()]);
  const c = courses.find(x => x.id === id) || courses.find(x => students.some(s => s.course === x.id)) || courses[0];
  const mine = students.filter(s => s.course === c.id).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const W = {}; works.forEach(w => ((W[w.email] ??= {})[w.id] = check(w)));
  const rows = mine.map(x => summary(x, c.lessons, W[x.email])), help = rows.filter(x => x.why.length), wait = rows.flatMap(r => r.cells.map((x, i) => x && spokenDone(x.w) && x.t.speaking == null ? { s: r.s, l: c.lessons[i] } : null).filter(Boolean));
  const link = x => `<a href="#/learner/${encodeURIComponent(x.email)}">${esc(x.name || x.email)}</a>`;
  frame(`<div class="bar"><h1>Results</h1><label class="inline">Group<select id="g">${options(courses, c.id)}</select></label><button class="btn ghost" id="csv" ${rows.length ? '' : 'disabled'}>Download for Excel</button></div>
    ${wait.length ? `<div class="key"><h3>Recordings to mark</h3><ul>${wait.map(x => `<li><a href="#/work/${encodeURIComponent(x.s.email)}/${x.l.id}">${esc(x.s.name || x.s.email)}, ${esc(x.l.title)}</a></li>`).join('')}</ul></div>` : ''}
    ${help.length ? `<div class="help"><h3>Needs support</h3><ul>${help.map(x => `<li>${link(x.s)}: ${esc(x.why.slice(0, 3).join('. '))}.</li>`).join('')}</ul></div>` : ''}
    ${rows.length ? `<p>Press a name to see everything about a learner. Press a result to read the answers, hear the recordings and leave a note.</p><div class="scroll"><table class="grid"><thead><tr><th>Learner</th><th>Average</th><th>Still to do</th>${c.lessons.map((l, i) => `<th title="${esc(l.title)}"><abbr title="${esc(l.title)}">${i + 1}</abbr></th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${link(r.s)}<span class="small">${r.n} of ${c.lessons.length} finished</span></th><td>${r.avg == null ? '–' : `${chip(grade(r.avg))} ${r.avg}%`}</td><td>${c.lessons.length - r.n || '✓'}</td>${r.cells.map((x, i) => `<td>${x && (x.w.first || x.w.heard || x.w.speaking) ? `<a href="#/work/${encodeURIComponent(r.s.email)}/${c.lessons[i].id}" aria-label="${esc(r.s.name || r.s.email)}, ${esc(c.lessons[i].title)}">${x.t.percent == null ? '<span class="grade part">…</span>' : chip(grade(x.t.percent))}<small>${x.t.percent == null ? 'open' : x.t.percent + '%'}</small></a>` : '<span class="none">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details><summary>Lesson numbers</summary><ol>${c.lessons.map(l => `<li>${esc(l.title)}</li>`).join('')}</ol></details>` : `<p>No learners in ${esc(c.name)} yet. <a href="#/learners">Add learners</a></p>`}`);
  $('#g').onchange = e => (location.hash = `#/results/${e.target.value}`);
  $('#csv').onclick = () => {
    const safe = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
    const out = [['Name', 'Email', 'Average %', ...c.lessons.flatMap((l, i) => [`${i + 1}. ${l.title}: writing`, `${i + 1}. listening`, `${i + 1}. speaking`, `${i + 1}. total`])], ...rows.map(r => [r.s.name, r.s.email, r.avg, ...r.cells.flatMap(x => [x?.t.writing, x?.t.listening, x?.t.speaking, x?.t.percent])])].map(l => l.map(safe).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out], { type: 'text/csv' })); a.download = `${c.name} results.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
}

async function learnerPage(frame, courses, email) {
  await load();
  const [s, works] = await Promise.all([learner.profile(email), learner.allWork(email)]), c = courses.find(x => x.id === s?.course);
  if (!s || !c) return frame('<h1>This learner is not on the list</h1><p><a href="#/learners">Back to learners</a></p>');
  const r = summary(s, c.lessons, Object.fromEntries(works.map(w => [w.id, check(w)]))), pend = c.lessons.filter((l, i) => r.cells[i]?.t.percent == null);
  const weak = [...new Set(r.cells.flatMap(x => x?.r?.items.filter(m => m.type !== 'free' && (m.state === 'wrong')).map(m => m.why) || []))].slice(0, 8);
  const words = [...new Set(r.cells.flatMap(x => x?.w.speaking?.reading?.missed || []))].slice(0, 14);
  frame(`<p class="crumb"><a href="#/results/${c.id}">Results</a></p><h1>${esc(s.name || s.email)}</h1><p>${esc(c.name)}. ${r.n} of ${c.lessons.length} lessons finished. Last visit: ${day(s.lastSeen) || 'not yet'}.</p>
    <p class="notice">${choicesOf(s).basic ? `This learner’s choices (${day(s.consent.at)}): ${consentLine(choicesOf(s))}` : 'This learner has not answered the consent questions yet.'}</p>
    ${r.why.length ? `<div class="help"><h3>Needs support</h3><ul>${r.why.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <dl class="bars"><dt>Average</dt><dd><i style="width:${r.avg ?? 0}%"></i><span>${r.avg == null ? '–' : r.avg + '%'}</span></dd>${Object.keys(SKILLS).map(k => `<dt>${SKILLS[k]}</dt><dd><i style="width:${r.skill[k] ?? 0}%"></i><span>${r.skill[k] == null ? '–' : r.skill[k] + '%'}</span></dd>`).join('')}</dl>
    <h2>Still to do (${pend.length})</h2>${pend.length ? `<ul class="pend">${pend.map(l => { const x = r.cells[c.lessons.indexOf(l)], m = missing(x?.w); return `<li><strong>${esc(l.title)}</strong> <span class="small">${!x ? 'not started' : m.length ? m.join(', ') : 'recording waiting for your mark'}</span></li>`; }).join('')}</ul>` : '<p>Everything is finished.</p>'}
    <h2>Work handed in</h2>${r.cells.some(Boolean) ? `<div class="scroll"><table><thead><tr><th>Lesson</th><th>Writing</th><th>Listening</th><th>Speaking</th><th>Total</th></tr></thead><tbody>${c.lessons.map((l, i) => { const x = r.cells[i]; return x ? `<tr><td><a href="#/work/${encodeURIComponent(email)}/${l.id}">${esc(l.title)}</a></td>${Object.keys(SKILLS).map(k => `<td>${x.t[k] == null ? '–' : x.t[k] + '%'}</td>`).join('')}<td>${x.t.percent == null ? '–' : `${chip(grade(x.t.percent))} ${x.t.percent}%`}</td></tr>` : ''; }).join('')}</tbody></table></div>` : '<p>Nothing yet.</p>'}
    ${weak.length ? `<h2>Grammar to review together</h2><ul class="tips">${weak.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${words.length ? `<h2>Words to practise aloud</h2><p>${words.map(esc).join(', ')}</p>` : ''}`);
}

async function workPage(frame, courses, email, topicId) {
  await load();
  const [s, w] = await Promise.all([learner.profile(email), learner.work(email, topicId)]), topic = topics[topicId];
  if (!s || !w || !topic) return frame('<h1>Nothing here yet</h1><p><a href="#/results">Back to results</a></p>');
  const { r, h, t } = check(w), g = grade(t.percent), sp = w.speaking || {}, tips = advice(topic, w, r, h);
  const part = (p, title) => sp[p] ? `<div class="part"><h3>${title}${sp[p].score != null ? `: ${sp[p].score}%` : ''}</h3>${sp[p].audio ? `<button class="btn ghost" data-play="${p}">Play the recording</button>` : `<p class="small">${sp[p].typed ? 'Typed answer. The learner did not use a voice.' : 'No recording: the learner chose not to keep one, or used an Android phone.'}</p>`}${sp[p].transcript ? speakingChecks(topic, p, sp[p]) : ''}</div>` : `<p>${title}: not done yet.</p>`;
  frame(`<p class="crumb"><a href="#/results/${s.course}">Results</a> / <a href="#/learner/${encodeURIComponent(email)}">${esc(s.name || s.email)}</a></p><h1>${esc(s.name || s.email)}</h1><p>${esc(topic.title)}, ${topic.level}. Last change ${day(w.updatedAt)}.</p>
    <div class="final">${g ? chip(g) : ''}<div><h2>${t.percent == null ? 'Not finished' : t.percent + '%'}</h2><p>Writing ${t.writing ?? '–'}%, listening ${t.listening ?? '–'}%, speaking ${t.speaking ?? '–'}%${w.practice ? `, best practice score ${w.practice.percent}%` : ''}</p></div></div>
    <form id="note" class="card"><h2>Your note</h2><label>Message to the learner<textarea id="msg" rows="3">${esc(w.teacher?.note)}</textarea></label>
      <label>Your own speaking mark, 0 to 100 (leave empty to keep the automatic mark)<input id="mk" type="number" min="0" max="100" value="${esc(w.teacher?.speaking ?? '')}"></label>
      <button class="btn">Save</button> <button type="button" class="btn ghost" id="reset">Let the learner start again</button></form>
    ${tips.length ? `<h2>What the system recommended</h2><ul class="tips">${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h2>Written activity</h2>${r ? writingReport(topic, w.first, r) : '<p>Not done yet.</p>'}
    <h2>Listening activity</h2>${h ? `${listeningReport(topic, w.heard, h)}<details><summary>Read the script</summary>${script(listenKeys[topicId].script)}</details>` : '<p>Not done yet.</p>'}
    <h2>Speaking activity</h2>${sp.typed ? part('answer', 'Open answer') : part('reading', 'Reading aloud') + part('answer', 'Open answer')}${w.ai ? `<h2>AI advice</h2>${w.ai.writing ? `<h3>On the text</h3>${aiReport(w.ai.writing)}` : ''}${w.ai.speaking ? `<h3>On the open answer</h3>${aiReport(w.ai.speaking)}` : ''}` : ''}`);
  $('#note').onsubmit = e => { e.preventDefault(); const v = $('#mk').value, n = v === '' ? null : Math.max(0, Math.min(100, Math.round(+v))); busy($('#note .btn'), 'Saving…', async () => { await teacher.note(email, topicId, { note: $('#msg').value.trim(), speaking: n }); toast('Saved. The learner sees it in the result.'); await workPage(frame, courses, email, topicId); }); };
  twoStep($('#reset'), 'Delete this work?', async () => { await teacher.resetWork(email, topicId); toast('Cleared. The learner can do it again.'); location.hash = `#/results/${s.course}`; });
  $$('[data-play]').forEach(b => (b.onclick = () => busy(b, 'Loading…', async () => { const a = await learner.audio(email, `${topicId}_${b.dataset.play}`); if (!a) return toast('This recording is not available.', true); const el = document.createElement('audio'); el.controls = true; el.src = URL.createObjectURL(a); b.replaceWith(el); el.play().catch(() => {}); })));
}

async function lessonsTab(frame, courses, open) {
  keys = listenKeys = topics = null; const list = courses.length ? Object.fromEntries((await teacher.topics()).map(t => [t.id, t])) : {};
  frame(`<div class="bar"><h1>Lessons</h1>${courses.length ? '<a class="btn" href="#/edit/new">Write a new lesson</a>' : ''}</div>${courses.length ? '<p>Open a group to preview a lesson, edit it, change the order, or add another lesson.</p>' : '<p>Choose the file <strong>lessons-import.json</strong> to load all your lessons.</p>'}
    ${courses.map(c => { const rest = Object.values(list).filter(t => !c.lessons.some(l => l.id === t.id)).sort((a, b) => (a.level + a.title).localeCompare(b.level + b.title)); return `<details class="course" data-c="${c.id}" ${open === c.id ? 'open' : ''}><summary>${esc(c.name)} <span class="small">${c.lessons.length} lessons</span></summary><ol class="mini">${c.lessons.map((l, i) => { const t = list[l.id]; return `<li data-id="${l.id}"><span>${esc(l.title)}<br><span class="small">${esc(t?.mission?.title || t?.video?.title)}</span></span><span class="acts"><a class="btn ghost sm" href="#/preview/${l.id}/watch">Preview</a><a class="btn ghost sm" href="#/edit/${l.id}">Edit</a><button class="btn ghost sm" data-m="-1" aria-label="Move ${esc(l.title)} up" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost sm" data-m="1" aria-label="Move ${esc(l.title)} down" ${i < c.lessons.length - 1 ? '' : 'disabled'}>↓</button><button class="btn ghost sm" data-out>Take out</button></span></li>`; }).join('')}</ol>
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
