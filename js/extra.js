// Extra assignments: the teacher sends a PDF or a video with questions, and the site marks the answers.
import { learner, teacher } from './db.js';
import { markListening } from './marking.js';
import { listeningReport } from './lesson.js';
import { googleKey, SCOPE, sendMail } from './google.js';
import { letter } from './report.js';
import { esc, $, $$, app, toast, busy, day, thisPage, homeLink, twoStep, explain } from './ui.js';

export const MAX_PDF = 5e6;
const parse = s => ({ any: String(s).split('/').map(x => x.trim()).filter(Boolean) });
/** Everybody who gets an assignment: the learners of its groups, and the ones chosen by name. */
const sentTo = (x, list) => list.filter(s => x.courses.includes(s.course) || s.extras?.[x.id]);
const nameOf = s => s.name || s.email;
const mark = (x, key, a) => markListening(x.questions, key.items, a);
const dueDay = d => (d ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
const size = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');

// ---------- learner ----------
/** The box on the home page. New work comes first. */
export async function extraCard(email, course, profile) {
  const group = course.extras || [], own = Object.entries(profile.extras || {}).filter(([id, x]) => x.open && !group.some(g => g.id === id)).map(([id, x]) => ({ id, ...x })), list = [...group, ...own].sort((a, b) => a.id.localeCompare(b.id)); if (!list.length) return '';
  const done = Object.fromEntries((await learner.allExtra(email).catch(() => [])).map(d => [d.id, d])), rows = [...list].reverse().sort((a, b) => !!done[a.id]?.first - !!done[b.id]?.first), fresh = rows.filter(x => !done[x.id]?.first).length;
  return `<section class="extras"><h2>Extra assignments ${fresh ? `<span class="count" aria-label="${fresh} to do">${fresh}</span>` : ''}</h2><ul class="lessons">${rows.map(x => { const d = done[x.id]; return `<li><a href="#/extra/${x.id}"><span class="name">${esc(x.title)}${x.due && !d?.first ? `<em>Please finish by ${esc(dueDay(x.due))}</em>` : ''}</span><span class="state ${d?.first ? '' : 'part'}">${d?.first ? (d.percent == null ? 'Done' : d.percent + '%') : 'To do'}</span></a></li>`; }).join('')}</ul></section><h2 class="after">Your lessons</h2>`;
}
let urls = []; export const leaveExtra = () => { urls.forEach(URL.revokeObjectURL); urls = []; };

export async function extraPage({ email, id, header, preview, back }) {
  const live = thisPage(), [x, saved] = await Promise.all([learner.extra(id), preview ? null : learner.extraWork(email, id)]); live();
  if (!x) throw { code: 'permission-denied' };
  const dk = `draft:${email}:${id}`; let work = saved || {}, key;
  app().innerHTML = `${header}<main class="lesson">${preview ? `<p class="notice">Preview: this is what your learners see. Nothing you do here is saved.</p><p class="crumb home"><a class="btn ghost sm" href="${back}"><span aria-hidden="true">←</span> Back to extra assignments</a></p>` : homeLink()}
    <h1>${esc(x.title)}</h1>${x.due ? `<p class="small">Please finish by ${esc(dueDay(x.due))}.</p>` : ''}${x.note ? `<p class="ask note1">${esc(x.note)}</p>` : ''}
    ${x.video ? `<h2>Watch</h2><div class="video"><button type="button" id="play"><span aria-hidden="true">▶</span>Play the video</button></div><p class="small"><a href="https://www.youtube.com/watch?v=${encodeURIComponent(x.video)}" target="_blank" rel="noopener">Open on YouTube</a>. The video comes from YouTube, which receives information about your visit only when you press play.</p>` : ''}
    ${x.pdf ? `<h2>Read</h2><p><button type="button" class="btn ghost sm" id="save" disabled>Download the PDF</button> <span class="small">${esc(x.pdf.name)}, ${size(x.pdf.size)}</span></p><div class="pdf" id="pdf" tabindex="0" role="region" aria-label="The document"><p class="loading">Opening the document…</p></div>` : ''}
    <h2>Answer the questions</h2><section id="qs"></section></main>`;
  if (x.video) $('#play').onclick = () => { $('.video').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.video)}?rel=0&autoplay=1" title="${esc(x.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; };
  if (x.pdf) (async () => {
    const bytes = await learner.extraPdf(id, x.pdf.parts); live(); const b = $('#save'); b.disabled = false;
    b.onclick = () => { const u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = document.createElement('a'); urls.push(u); a.href = u; a.download = x.pdf.name; document.body.append(a); a.click(); a.remove(); };
    try { await (await import('./pdf.js')).pdfShow($('#pdf'), bytes, x.title); } catch (e) { console.error(e); live(); $('#pdf').innerHTML = '<p class="loading">This browser cannot show the document here. Press “Download the PDF” to read it.</p>'; }
  })().catch(e => { if (e?.stale) return; console.error(e); const p = $('#pdf'); if (p) p.innerHTML = `<p class="loading">The document did not open. ${esc(explain(e))}</p>`; });
  const show = async (a, practice) => {
    key ??= await learner.extraKey(id); const r = mark(x, key, a); live();
    $('#qs').innerHTML = `<div class="score"><strong>${r.percent}%</strong><div><h2>${practice ? 'Practice result' : 'Your result'}</h2><p>${r.percent >= 80 ? 'Very good work.' : r.percent >= 60 ? 'Good. Read the notes on what you missed.' : 'Go back to the text or the video, read the notes, and practise again.'}</p></div></div>${listeningReport({ listen: x }, a, r)}<p class="go">${preview ? '' : '<a class="btn" href="#/">Back to home page</a> '}<button class="btn ghost" id="again">Practise again</button></p>`;
    $('#again').onclick = () => { ask(true); $('#qs').scrollIntoView(); }; return r;
  };
  const ask = practice => {
    let d = {}; if (!practice && !preview) try { d = JSON.parse(localStorage.getItem(dk)) || {}; } catch { /* private window */ }
    $('#qs').innerHTML = `<p class="small">${practice ? 'This is extra practice. Your mark does not change.' : 'Your first answers count for your mark. You see the result straight away.'}</p><form id="x" novalidate>${x.questions.map((q, i) => (q.type === 'choice'
      ? `<fieldset class="q"><b aria-hidden="true">${i + 1}</b><div><legend>${esc(q.text)}</legend>${q.options.map(o => `<label class="opt"><input type="radio" name="h${i}" value="${esc(o)}" ${d[i] === o ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div></fieldset>`
      : `<div class="q"><b>${i + 1}</b><div><p class="gap">${esc(q.text).replace('___', `<input type="text" name="h${i}" value="${esc(d[i] || '')}" aria-label="Your answer, question ${i + 1}" autocomplete="off" autocapitalize="off" spellcheck="false">`)}</p></div></div>`)).join('')}<p class="go"><button class="btn">${practice ? 'Check my answers' : 'Hand in and see my result'}</button></p><p id="warn" class="warn" hidden></p></form>`;
    const form = $('#x'), read = () => { const f = new FormData(form); return Object.fromEntries(x.questions.map((_, i) => [i, String(f.get('h' + i) ?? '').trim()])); }; let warned = false;
    form.oninput = () => { if (!practice && !preview) try { localStorage.setItem(dk, JSON.stringify(read())); } catch { /* private window */ } };
    form.onsubmit = e => {
      e.preventDefault(); const a = read(), empty = Object.values(a).filter(v => !v).length;
      if (empty && !warned) { warned = true; const w = $('#warn'); w.hidden = false; w.textContent = `${empty === 1 ? 'One answer is' : empty + ' answers are'} empty. Finish ${empty === 1 ? 'it' : 'them'}, or press the button again to hand in as it is.`; return; }
      busy($('.btn', form), 'Marking…', async () => {
        const real = !practice && !preview; if (real && !work.first) { await learner.saveExtra(email, id, { first: a }); work.first = a; }
        const r = await show(a, practice); if (real) { await learner.saveExtra(email, id, { percent: r.percent }); try { localStorage.removeItem(dk); } catch { /* ignore */ } } $('#qs').scrollIntoView();
      });
    };
  };
  if (work.first) { const r = await show(work.first); if (work.percent == null) learner.saveExtra(email, id, { percent: r.percent }).catch(() => {}); } else ask(false);
}

// ---------- teacher ----------
/** Every learner's results in the extra assignments, marked again from their own first answers. */
export async function extraResults() {
  const [X, K, W] = await Promise.all([teacher.extras(), teacher.extraKeys(), teacher.everyExtra()]);
  return { X, K, rows: W.filter(w => w.first).map(w => { const x = X.find(y => y.id === w.id), k = K[w.id]; return { email: w.email, id: w.id, title: x?.title || 'Extra assignment', first: w.first, percent: x && k ? mark(x, k, w.first).percent : w.percent ?? null, at: w.updatedAt }; }) };
}
export async function extraTab(frame, courses, id, sub, header, students) {
  if (sub === 'preview') return extraPage({ email: 'preview', id, header, preview: true, back: '#/extra' });
  if (id) return sub === 'results' ? resultsOf(frame, courses, id, await students()) : editExtra(frame, courses, id, await students());
  const [{ X, rows }, list] = await Promise.all([extraResults(), students()]); X.sort((a, b) => (b.made || 0) - (a.made || 0));
  frame(`<div class="bar"><h1>Extra assignments</h1><a class="btn" href="#/extra/new">Send a new assignment</a></div><p>Send a PDF or a video to a group, or to the learners you choose. The site marks the answers, so you have nothing to mark.</p>
    ${X.length ? `<div class="scroll"><table class="people"><thead><tr><th>Assignment</th><th>Sent to</th><th>Handed in</th><th>Average</th><th>Actions</th></tr></thead><tbody>${X.map(x => { const who = sentTo(x, list).filter(s => s.active), own = list.filter(s => s.extras?.[x.id] && !x.courses.includes(s.course)), r = rows.filter(y => y.id === x.id), p = r.map(y => y.percent).filter(v => v != null); return `<tr data-x="${x.id}" class="${x.open ? '' : 'off'}"><td><strong>${esc(x.title)}</strong><br><span class="small">${[x.pdf && 'PDF', x.video && 'Video', `${x.questions.length} questions`].filter(Boolean).join(', ')}${x.open ? '' : '. Not visible to learners'}</span></td><td>${[...x.courses.map(c => esc(courses.find(y => y.id === c)?.name || c)), ...own.slice(0, 4).map(s => esc(nameOf(s))), ...(own.length > 4 ? [`and ${own.length - 4} more`] : [])].join('<br>') || 'Nobody'}</td><td>${r.filter(y => who.some(s => s.email === y.email)).length} of ${who.length}</td><td>${p.length ? Math.round(p.reduce((a, b) => a + b) / p.length) + '%' : '–'}</td><td><div class="acts"><a class="btn sm" href="#/extra/${x.id}/results">Results</a><a class="btn ghost sm" href="#/extra/${x.id}/preview">Preview</a><a class="btn ghost sm" href="#/extra/${x.id}">Edit</a><button class="btn ghost sm" data-a="open">${x.open ? 'Hide' : 'Show to learners'}</button><button class="btn ghost sm" data-a="del">Delete</button></div></td></tr>`; }).join('')}</tbody></table></div>` : '<p>You have not sent any extra assignment yet.</p>'}`);
  const again = () => extraTab(frame, courses, '', '', header, students);
  $$('[data-x]').forEach(tr => { const x = X.find(y => y.id === tr.dataset.x);
    $('[data-a=open]', tr).onclick = e => busy(e.target, 'Saving…', async () => { await teacher.openExtra(x, !x.open); await again(); });
    twoStep($('[data-a=del]', tr), 'Delete it and its answers?', async () => { await teacher.dropExtra(x); toast('The assignment and its answers are deleted.'); await again(); }); });
}
async function resultsOf(frame, courses, id, list) {
  const { X, K, rows } = await extraResults(), x = X.find(y => y.id === id); if (!x) { location.hash = '#/extra'; return; }
  const to = sentTo(x, list), who = list.filter(s => to.includes(s) || rows.some(r => r.id === id && r.email === s.email)).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)), of = s => rows.find(r => r.id === id && r.email === s.email);
  const hard = x.questions.map((q, i) => ({ q, n: rows.filter(r => r.id === id && mark(x, K[id], r.first).items[i].state !== 'right').length })).filter(h => h.n).sort((a, b) => b.n - a.n).slice(0, 3);
  frame(`<p class="crumb"><a href="#/extra">Extra assignments</a></p><h1>${esc(x.title)}</h1>${hard.length ? `<div class="key"><h3>Most missed</h3><ul>${hard.map(h => `<li>${esc(h.q.text)} (${h.n})</li>`).join('')}</ul></div>` : ''}
    ${who.map(s => { const r = of(s); return r ? `<details><summary>${esc(s.name || s.email)}: ${r.percent}%</summary><p class="small">${esc(s.email)}, ${day(r.at)}</p>${listeningReport({ listen: x }, r.first, mark(x, K[id], r.first))}</details>` : `<p class="wait1"><strong>${esc(s.name || s.email)}</strong>: not handed in yet</p>`; }).join('') || '<p>Nobody has this assignment yet.</p>'}`);
}

const card = (q, i) => { const tf = q.type === 'tf';
  return `<fieldset class="edit" data-i="${i}" data-t="${q.type}"><legend>${i + 1}. ${{ choice: 'Choose an answer', tf: 'True or false', gap: 'Type the missing word' }[q.type]}</legend><label>${{ choice: 'Question', tf: 'Sentence', gap: 'Sentence. Write ___ (three lines) where the answer goes' }[q.type]}<textarea class="text" rows="2">${esc(q.text)}</textarea></label>
  ${tf ? `<label>Correct answer<select class="answer"><option ${q.answer === 'True' ? 'selected' : ''}>True</option><option ${q.answer === 'False' ? 'selected' : ''}>False</option></select></label>` : q.type === 'gap' ? `<label>Correct answer. Use / between two answers that are both right<input class="answers" value="${esc(q.answers)}"></label>` : `<div class="cols"><label>Correct answer<input class="answer" value="${esc(q.answer)}"></label>${[...(q.options || []).filter(o => o !== q.answer), '', '', ''].slice(0, 3).map((o, n) => `<label>Wrong answer ${n + 1}<input class="wrong" value="${esc(o)}"></label>`).join('')}</div>`}
  <label>Explanation for the learner (optional)<input class="why" value="${esc(q.why)}"></label><button type="button" class="link" data-del>Remove this question</button></fieldset>`; };

async function editExtra(frame, courses, id, list) {
  const isNew = id === 'new', [all, keys, W] = await Promise.all([teacher.extras(), teacher.extraKeys(), isNew ? [] : teacher.everyExtra()]), x = isNew ? { title: '', note: '', courses: [], questions: [], open: false } : all.find(y => y.id === id); if (!x) { location.hash = '#/extra'; return; }
  const k = keys[id]?.items || [], locked = W.filter(w => w.id === id && w.first).length; let pdf = x.pdf || null, bytes = null, Q = x.questions.map((q, i) => (q.type === 'choice' ? { type: q.options.join() === 'True,False' ? 'tf' : 'choice', text: q.text, options: q.options, answer: k[i]?.answer || '', why: k[i]?.why || '' } : { type: 'gap', text: q.text, answers: k[i]?.accept?.[0]?.any.join(' / ') || '', why: k[i]?.why || '' }));
  const people = list.filter(s => s.active || (!isNew && s.extras?.[id])).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  frame(`<p class="crumb"><a href="#/extra">Extra assignments</a></p><h1>${isNew ? 'Send a new assignment' : `Edit: ${esc(x.title)}`}</h1><form id="ex" novalidate>
    <h2>1. The assignment</h2><label>Title<input id="xt" maxlength="120" value="${esc(x.title)}"></label><label>What should they do? (optional)<textarea id="xn" rows="3" maxlength="2000" placeholder="Read the article and answer the questions.">${esc(x.note)}</textarea></label>
    <h3>Send it to</h3><p class="small">Tick groups, individual learners, or both. Learners cannot see who else received it.</p>
    <fieldset class="edit" id="xc"><legend>Groups</legend>${courses.map(c => `<label class="opt"><input type="checkbox" value="${c.id}" ${x.courses.includes(c.id) ? 'checked' : ''}> ${esc(c.name)} <span class="small">(${(n => `${n} ${n === 1 ? 'learner' : 'learners'}`)(list.filter(s => s.active && s.course === c.id).length)})</span></label>`).join('')}</fieldset>
    <fieldset class="edit" id="xw"><legend>Individual learners</legend>${people.length ? `${people.length > 6 ? '<label>Find a learner<input id="xfind" type="search" placeholder="Name or email" autocomplete="off"></label>' : ''}<div class="pick">${people.map(s => `<label class="opt" data-c="${esc(s.course)}" data-f="${esc(`${s.name || ''} ${s.email}`.toLowerCase())}"><input type="checkbox" value="${esc(s.email)}" ${!isNew && s.extras?.[id] ? 'checked' : ''}> <span>${esc(nameOf(s))} <small>${s.name ? `${esc(s.email)}, ` : ''}${esc(courses.find(c => c.id === s.course)?.name || '')}</small></span></label>`).join('')}</div>` : '<p>There are no learners on the platform yet.</p>'}</fieldset><p id="xn2" role="status"><b></b></p>
    <label>Finish by (optional)<input id="xd" type="date" value="${esc(x.due || '')}"></label>
    <h2>2. The PDF or the video</h2><p>Use one of them, or both.</p><label>PDF from your computer or phone, up to 5 MB<input id="xf" type="file" accept="application/pdf,.pdf"></label><p id="xp" class="small" role="status"></p>
    <label>YouTube link<input id="xv" type="url" placeholder="https://www.youtube.com/watch?v=" value="${x.video ? `https://www.youtube.com/watch?v=${esc(x.video)}` : ''}"></label>
    <h2>3. The questions</h2>${locked ? `<p class="notice">${locked} ${locked === 1 ? 'learner has' : 'learners have'} handed this in, so the questions cannot change any more. You can still change everything else.</p>` : `<p>The site needs the questions and the right answers. Then it marks everybody by itself. It can write a first set for you from the words of the PDF. For a video, paste its text in the box.</p>
    <details id="xsrc"><summary>Text for the questions</summary><label class="sr" for="xs">Text for the questions</label><textarea id="xs" rows="8" placeholder="The words of your PDF appear here. For a video, paste the text here."></textarea></details>
    <div class="bar"><label class="inline">How many<select id="xq">${[5, 8, 10, 15].map(n => `<option ${n === 8 ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button type="button" class="btn ghost" id="xm">Write the questions for me</button></div><p id="xmsg" class="small" role="status"></p>`}
    <div id="xl"></div>${locked ? '' : '<p class="go"><button type="button" class="btn ghost sm" data-add="choice">Add: Choose an answer</button><button type="button" class="btn ghost sm" data-add="tf">Add: True or false</button><button type="button" class="btn ghost sm" data-add="gap">Add: Missing word</button></p>'}
    <h2>4. Send</h2><label class="opt"><input type="checkbox" id="xo" ${isNew || x.open ? 'checked' : ''}> Learners can see it now</label><label class="opt"><input type="checkbox" id="xe"> Also email these learners that it is there</label>
    <p class="err" role="alert"></p><p class="go"><button class="btn" id="xsave">${isNew ? 'Send the assignment' : 'Save'}</button> <a class="btn ghost" href="#/extra">Cancel</a></p></form>`);
  const groups = () => $$('#xc input:checked').map(c => c.value), single = () => $$('#xw input[type=checkbox]:checked').map(c => c.value), getsIt = () => list.filter(s => s.active && (groups().includes(s.course) || single().includes(s.email)));
  const tell = () => { const g = groups(), n = getsIt(); $$('#xw .opt').forEach(l => { const inGroup = g.includes(l.dataset.c); l.classList.toggle('ingroup', inGroup); }); $('#xn2 b').textContent = n.length ? `It goes to ${n.length} ${n.length === 1 ? 'learner' : 'learners'}${n.length <= 5 ? `: ${n.map(nameOf).join(', ')}` : ''}.` : g.length ? 'There are no learners in this group yet. New learners in the group will see it.' : ''; }; tell();
  $('#xc').onchange = $('#xw').onchange = tell; if ($('#xfind')) $('#xfind').oninput = e => { const q = e.target.value.trim().toLowerCase(); $$('#xw .opt').forEach(l => (l.hidden = !!q && !l.dataset.f.includes(q))); };
  const v = s => $(s).value.trim(), says = t => { $('#xp').innerHTML = t; };
  const pdfLine = () => { says(pdf ? `${esc(pdf.name)}, ${size(pdf.size)}. <button type="button" class="link" id="xr">Remove</button>` : ''); if ($('#xr')) $('#xr').onclick = () => { pdf = bytes = null; $('#xf').value = ''; pdfLine(); }; }; pdfLine();
  const read = () => $$('#xl .edit').map(b => { const g = c => $('.' + c, b)?.value.replace(/\s+/g, ' ').trim() ?? '', t = b.dataset.t, base = { type: t, text: g('text'), why: g('why') }; if (t === 'gap') return { ...base, answers: g('answers') }; if (t === 'tf') return { ...base, options: ['True', 'False'], answer: g('answer') }; const wrong = $$('.wrong', b).map(w => w.value.replace(/\s+/g, ' ').trim()).filter(Boolean), old = Q[+b.dataset.i], o = [...wrong], at = Math.max(0, (old?.options || []).indexOf(old?.answer)); o.splice(old?.answer ? at : Math.floor(Math.random() * (o.length + 1)), 0, g('answer')); return { ...base, options: o, answer: g('answer') }; });
  const draw = () => { $('#xl').innerHTML = Q.map(card).join(''); if (locked) $$('#xl input,#xl textarea,#xl select,#xl button').forEach(e => (e.disabled = true)); else $$('#xl [data-del]').forEach((b, i) => (b.onclick = () => { Q = read(); Q.splice(i, 1); draw(); })); }; draw();
  $$('[data-add]').forEach(b => (b.onclick = () => { Q = read(); Q.push({ type: b.dataset.add, text: '', options: [], answer: b.dataset.add === 'tf' ? 'True' : '', answers: '', why: '' }); draw(); $$('#xl .edit').at(-1).querySelector('textarea').focus(); }));
  $('#xf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; if (f.size > MAX_PDF) { e.target.value = ''; pdfLine(); return toast('This PDF is larger than 5 MB. Make it smaller, or send fewer pages.', true); }
    const b = new Uint8Array(await f.arrayBuffer()); if (!String.fromCharCode(...b.slice(0, 1024)).includes('%PDF')) { e.target.value = ''; return toast('This file is not a PDF.', true); }
    says('Reading the PDF…'); bytes = b; pdf = { name: f.name.replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').slice(0, 100) || 'assignment.pdf', size: b.length }; if (!v('#xt')) $('#xt').value = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    try { const t = await (await import('./pdf.js')).pdfText(b); pdfLine(); if ($('#xs')) { $('#xs').value = t.text.trim(); $('#xmsg').textContent = t.text.trim().length > 80 ? 'The PDF is ready. Press “Write the questions for me”, or add your own.' : 'This PDF is a picture of a page, so the site cannot read its words. Add your own questions, or paste the text.'; } }
    catch (x2) { console.error(x2); pdf = bytes = null; e.target.value = ''; says(''); toast('This PDF could not be opened. It may be protected with a password.', true); }
  };
  if ($('#xm')) $('#xm').onclick = async () => {
    const say = t => { $('#xmsg').textContent = t; }; if (!v('#xs') && pdf && !bytes) { say('Reading the PDF…'); try { $('#xs').value = (await (await import('./pdf.js')).pdfText(await learner.extraPdf(id, pdf.parts))).text.trim(); } catch (e) { console.error(e); } }
    if (!v('#xs')) { $('#xsrc').open = true; say('Choose a PDF first, or paste a text in the box above.'); $('#xs').focus(); return; }
    const made = (await import('./maker.js')).makeQuestions(v('#xs'), +v('#xq')); if (!made.length) return say('There are no full sentences in this text to make questions from. Please add your own questions.');
    Q = [...read().filter(q => q.text), ...made]; draw(); say(`${made.length} questions are ready below. Please read each one before you send it, and change or remove what you do not like.`);
  };
  const saved = { id: isNew ? null : id };
  $('#ex').onsubmit = e => {
    e.preventDefault(); if (!locked) Q = read().filter(q => q.text || q.answer || q.answers); const bad = m => { $('#ex .err').textContent = m; toast(m, true); }; $('#ex .err').textContent = '';
    const link = v('#xv'), vid = link.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/)?.[1], to = groups(), who = single(), open = $('#xo').checked, mail = $('#xe').checked;
    if (!v('#xt')) return bad('Write a title.'); if (!to.length && !who.length) return bad('Choose at least one group or one learner.'); if (link && !vid) return bad('Use the link of a YouTube video.'); if (!pdf && !vid) return bad('Choose a PDF, or paste the link of a YouTube video.'); if (!Q.length) return bad('Add at least one question, so that the site can mark it.'); if (mail && !open) return bad('To send the email, also tick “Learners can see it now”.');
    for (const [i, q] of Q.entries()) { const n = `Question ${i + 1}: `; if (!q.text) return bad(n + 'write the question.'); if (q.type === 'gap' && (q.text.split('___').length !== 2 || !parse(q.answers).any.length)) return bad(n + 'write ___ once, and the correct answer.'); if (q.type === 'choice' && (!q.answer || q.options.length < 2 || new Set(q.options.map(o => o.toLowerCase())).size < q.options.length)) return bad(n + 'write one correct answer and at least one different wrong answer.'); }
    const data = { title: v('#xt'), note: v('#xn'), courses: to, due: v('#xd'), video: vid || '', open, made: x.made || Date.now(), questions: Q.map(q => (q.type === 'gap' ? { type: 'gap', text: q.text } : { type: 'choice', text: q.text, options: q.options })) }, key = { items: Q.map(q => (q.type === 'gap' ? { accept: [parse(q.answers)], why: q.why } : { answer: q.answer, why: q.why })) };
    busy($('#xsave'), 'Saving…', async () => {
      let pass; if (mail) { $('#xsave').textContent = 'Waiting for Google…'; pass = await googleKey(SCOPE.mail); $('#xsave').textContent = 'Saving…'; }
      saved.id ??= `x_${Date.now().toString(36)}`; pdf = await teacher.saveExtra(saved.id, { ...data, pdf }, key, bytes, who); bytes = null;
      const failed = [], receivers = mail ? getsIt() : [];
      for (const [i, s] of receivers.entries()) { $('#xsave').textContent = `Sending email ${i + 1} of ${receivers.length}…`; const L = letter(s.name || '', [`You have an extra assignment: ${data.title}.`, ...(data.due ? [`Please finish it by ${dueDay(data.due)}.`] : []), 'Sign in and open it on your home page. You see your result straight away.'], location.origin + location.pathname); try { await sendMail(pass, s.email, `Extra assignment: ${data.title}`, L.text, L.html); } catch (y) { console.error(y); failed.push(s.email); } }
      toast(failed.length ? `Saved, but the email did not go to ${failed.join(', ')}.` : open ? `The assignment is ready for your learners${receivers.length ? `, and ${receivers.length} ${receivers.length === 1 ? 'email is' : 'emails are'} sent` : ''}.` : 'Saved. Learners cannot see it yet.', failed.length); location.hash = '#/extra';
    });
  };
}
