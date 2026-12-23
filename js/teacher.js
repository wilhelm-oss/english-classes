// Teacher area: learners, results, lessons.
import { teacher, learner } from './db.js';
import { markWriting, total, grade } from './marking.js';
import { writingReport, speakingChecks, advice } from './lesson.js';
import { esc, $, $$, app, toast, day, chip, busy, twoStep, thisPage } from './ui.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const site = () => location.origin + location.pathname;
let keys, topics;
const load = async () => { keys ??= await teacher.keys(); topics ??= Object.fromEntries((await teacher.topics()).map(t => [t.id, t])); };

export async function teacherPage(page, id, sub, header) {
  const tabs = [['learners', 'Learners'], ['results', 'Results'], ['lessons', 'Lessons']];
  const on = page === 'learner' || page === 'work' ? 'results' : page;
  const live = thisPage(), frame = body => { live(); app().innerHTML = `${header}<nav class="tabs" aria-label="Teacher area">${tabs.map(([k, n]) => `<a href="#/${k}" ${k === on ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav><main class="wide">${body}</main>`; };
  frame('<p class="loading">Loading…</p>');
  const courses = await teacher.courses();
  if (page === 'lessons') return lessonsTab(frame, courses);
  if (!courses.length) return frame(`<h1>Welcome, Wilhelm</h1><p>Load your lessons first. It takes one minute and you do it only once.</p><p class="go"><a class="btn" href="#/lessons">Load the lessons</a></p>`);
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
      const text = `Hello${s.name ? ' ' + s.name.split(' ')[0] : ''},\n\nYour English assignments are ready. After each lesson you can watch a short video, do a written activity and record your voice. You see your result straight away.\n\n1. Open ${site()}\n2. Press “Continue with Google”, or “First time? Create your password”.\n3. Use this email: ${s.email}\n\nPlease use Chrome, Edge or Safari so that the microphone works.\n\nWilhelm`;
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into WhatsApp or an email.'); } catch { toast('The browser did not allow copying.', true); }
    };
  });
}

/** Marks are worked out again from the learner's own first answers, not taken from the learner's browser. */
function check(w) {
  const t = topics[w.id], k = keys[w.id]; if (!t || !k) return { w, t: total(w) };
  const r = w.first ? markWriting(t.questions, k.items, w.first) : null;
  return { w, r, t: total({ ...w, writing: r ? { percent: r.percent } : null }) };
}
async function resultsTab(frame, courses, id) {
  await load();
  const [students, works] = await Promise.all([teacher.students(), teacher.everyWork()]);
  const c = courses.find(x => x.id === id) || courses.find(x => students.some(s => s.course === x.id)) || courses[0];
  const mine = students.filter(s => s.course === c.id).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const W = {}; works.forEach(w => ((W[w.email] ??= {})[w.id] = check(w)));
  const row = s => { const cells = c.lessons.map(l => W[s.email]?.[l.id]), fin = cells.filter(x => x?.t.percent != null); return { s, cells, avg: fin.length ? Math.round(fin.reduce((a, x) => a + x.t.percent, 0) / fin.length) : null, n: fin.length }; };
  const rows = mine.map(row), wait = rows.flatMap(r => r.cells.map((x, i) => x && x.w.first && x.w.speaking?.reading && x.w.speaking?.answer && x.t.speaking == null ? { s: r.s, l: c.lessons[i] } : null).filter(Boolean));
  frame(`<div class="bar"><h1>Results</h1><label class="inline">Group<select id="g">${options(courses, c.id)}</select></label><button class="btn ghost" id="csv" ${rows.length ? '' : 'disabled'}>Download for Excel</button></div>
    ${wait.length ? `<div class="key"><h3>Recordings to mark</h3><ul>${wait.map(x => `<li><a href="#/work/${encodeURIComponent(x.s.email)}/${x.l.id}">${esc(x.s.name || x.s.email)}, ${esc(x.l.title)}</a></li>`).join('')}</ul></div>` : ''}
    ${rows.length ? `<p>Press a result to read the answers, hear the recordings and leave a note.</p><div class="scroll"><table class="grid"><thead><tr><th>Learner</th><th>Average</th>${c.lessons.map((l, i) => `<th title="${esc(l.title)}"><abbr title="${esc(l.title)}">${i + 1}</abbr></th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.s.name || r.s.email)}<span class="small">${r.n} of ${c.lessons.length}</span></th><td>${r.avg == null ? '–' : `${chip(grade(r.avg))} ${r.avg}%`}</td>${r.cells.map((x, i) => `<td>${x && (x.w.first || x.w.speaking) ? `<a href="#/work/${encodeURIComponent(r.s.email)}/${c.lessons[i].id}" aria-label="${esc(r.s.name || r.s.email)}, ${esc(c.lessons[i].title)}">${x.t.percent == null ? '<span class="grade part">…</span>' : chip(grade(x.t.percent))}<small>${x.t.percent == null ? 'open' : x.t.percent + '%'}</small></a>` : '<span class="none">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details><summary>Lesson numbers</summary><ol>${c.lessons.map(l => `<li>${esc(l.title)}</li>`).join('')}</ol></details>` : `<p>No learners in ${esc(c.name)} yet. <a href="#/learners">Add learners</a></p>`}`);
  $('#g').onchange = e => (location.hash = `#/results/${e.target.value}`);
  $('#csv').onclick = () => {
    const safe = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
    const out = [['Name', 'Email', 'Average %', ...c.lessons.flatMap((l, i) => [`${i + 1}. ${l.title}: writing`, `${i + 1}. speaking`, `${i + 1}. total`])], ...rows.map(r => [r.s.name, r.s.email, r.avg, ...r.cells.flatMap(x => [x?.t.writing, x?.t.speaking, x?.t.percent])])].map(l => l.map(safe).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out], { type: 'text/csv' })); a.download = `${c.name} results.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
}

async function workPage(frame, courses, email, topicId) {
  await load();
  const [s, w] = await Promise.all([learner.profile(email), learner.work(email, topicId)]), topic = topics[topicId];
  if (!s || !w || !topic) return frame('<h1>Nothing here yet</h1><p><a href="#/results">Back to results</a></p>');
  const { r, t } = check(w), g = grade(t.percent), sp = w.speaking || {}, tips = advice(topic, w, r);
  const part = (p, title) => sp[p] ? `<div class="part"><h3>${title}${sp[p].score != null ? `: ${sp[p].score}%` : ''}</h3>${sp[p].audio ? `<button class="btn ghost" data-play="${p}">Play the recording</button>` : '<p class="small">No recording was saved. Android phones send only the text.</p>'}${sp[p].transcript ? speakingChecks(topic, p, sp[p]) : ''}</div>` : `<p>${title}: not done yet.</p>`;
  frame(`<p class="crumb"><a href="#/results/${s.course}">Results</a></p><h1>${esc(s.name || s.email)}</h1><p>${esc(topic.title)}, ${topic.level}. Last change ${day(w.updatedAt)}.</p>
    <div class="final">${g ? chip(g) : ''}<div><h2>${t.percent == null ? 'Not finished' : t.percent + '%'}</h2><p>Writing ${t.writing ?? '–'}%, speaking ${t.speaking ?? '–'}%${w.practice ? `, best practice score ${w.practice.percent}%` : ''}</p></div></div>
    <form id="note" class="card"><h2>Your note</h2><label>Message to the learner<textarea id="msg" rows="3">${esc(w.teacher?.note)}</textarea></label>
      <label>Your own speaking mark, 0 to 100 (leave empty to keep the automatic mark)<input id="mk" type="number" min="0" max="100" value="${esc(w.teacher?.speaking ?? '')}"></label>
      <button class="btn">Save</button> <button type="button" class="btn ghost" id="reset">Let the learner start again</button></form>
    ${tips.length ? `<h2>What the system recommended</h2><ul class="tips">${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h2>Written activity</h2>${r ? writingReport(topic, w.first, r) : '<p>Not done yet.</p>'}
    <h2>Speaking activity</h2>${part('reading', 'Reading aloud')}${part('answer', 'Open answer')}`);
  $('#note').onsubmit = e => { e.preventDefault(); const v = $('#mk').value, n = v === '' ? null : Math.max(0, Math.min(100, Math.round(+v))); busy($('#note .btn'), 'Saving…', async () => { await teacher.note(email, topicId, { note: $('#msg').value.trim(), speaking: n }); toast('Saved. The learner sees it in the result.'); await workPage(frame, courses, email, topicId); }); };
  twoStep($('#reset'), 'Delete this work?', async () => { await teacher.resetWork(email, topicId); toast('Cleared. The learner can do it again.'); location.hash = `#/results/${s.course}`; });
  $$('[data-play]').forEach(b => (b.onclick = () => busy(b, 'Loading…', async () => { const a = await learner.audio(email, `${topicId}_${b.dataset.play}`); if (!a) return toast('This recording is not available.', true); const el = document.createElement('audio'); el.controls = true; el.src = URL.createObjectURL(a); b.replaceWith(el); el.play().catch(() => {}); })));
}

async function lessonsTab(frame, courses) {
  keys = topics = null; const list = courses.length ? Object.fromEntries((await teacher.topics()).map(t => [t.id, t])) : {};
  frame(`<h1>Lessons</h1>${courses.length ? '<p>Preview a lesson as a learner, or change its video.</p>' : '<p>Choose the file <strong>lessons-import.json</strong> to load all your lessons.</p>'}
    ${courses.map(c => `<details class="course" data-l="${c.level}"><summary>${esc(c.name)} <span class="small">${c.lessons.length} lessons</span></summary><ol class="mini">${c.lessons.map(l => { const t = list[l.id]; return `<li><span>${esc(l.title)}<br><span class="small">${esc(t?.video.title)}, ${esc(t?.video.length)}</span></span><span class="acts"><a class="btn ghost sm" href="#/preview/${l.id}/watch">Preview</a><button class="btn ghost sm" data-v="${l.id}">Change video</button></span></li>`; }).join('')}</ol></details>`).join('')}
    <div class="card"><h2>${courses.length ? 'Load a new lessons file' : 'Load the lessons'}</h2>${courses.length ? '<p>This replaces the lessons and videos. Learners and results stay.</p>' : ''}<label>Lessons file<input type="file" id="file" accept="application/json,.json"></label></div>`);
  $$('[data-v]').forEach(b => (b.onclick = () => {
    const li = b.closest('li'); if ($('form', li)) return $('form', li).remove();
    const f = document.createElement('form'); f.className = 'vid'; f.innerHTML = `<label>YouTube link<input type="url" required placeholder="https://www.youtube.com/watch?v=…"></label><label>Title<input class="ti" required></label><label>Length<input class="le" required placeholder="4:30" pattern="\\d{1,2}:\\d{2}"></label><button class="btn sm">Save</button>`; li.append(f); $('input', f).focus();
    f.onsubmit = e => { e.preventDefault(); const m = $('input', f).value.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/); if (!m) return toast('That is not a YouTube video link.', true); busy($('button', f), 'Saving…', async () => { await teacher.setVideo(b.dataset.v, { id: m[1], title: $('.ti', f).value.trim(), channel: 'YouTube', length: $('.le', f).value }); toast('Video changed.'); await lessonsTab(frame, courses); }); };
  }));
  $('#file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!d.courses || !d.topics || !d.keys) throw 0; toast('Loading the lessons…'); await teacher.importLessons(d); toast(`${Object.keys(d.topics).length} lessons loaded.`); await lessonsTab(frame, await teacher.courses()); }
    catch (x) { if (x?.stale) return; console.error(x); toast(x?.code ? 'The lessons could not be saved. Check that you are signed in as the teacher.' : 'This is not a lessons file.', true); }
  };
}
