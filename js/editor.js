// The teacher's lesson editor: every part of a lesson, in plain form fields.
import { teacher } from './db.js';
import { esc, $, $$, toast, busy } from './ui.js';
import { wordsOf } from './words.js';

const TYPES = { gap: 'Complete the sentence', rewrite: 'Change the sentence', free: 'Write a text' }, LTYPES = { choice: 'Choose an answer', gap: 'Missing word' };
const blank = { gap: { type: 'gap', text: '', answers: '', why: '' }, rewrite: { type: 'rewrite', ask: 'Correct the sentence.', from: '', answers: '', why: '' }, free: { type: 'free', ask: '', spec: null }, choice: { type: 'choice', text: '', options: ['', '', ''], answer: '', why: '' } };
const answers = acc => (acc || []).map(a => a.any.join(' / ')).join(' ; ');
const parse = s => s.split(';').map(p => ({ any: p.split('/').map(x => x.trim()).filter(Boolean) })).filter(a => a.any.length);
const rx = words => `\\b(${words.split(',').map(w => w.trim()).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`;
const f = (label, cls, value, more = '') => `<label>${label}<input class="${cls}" value="${esc(value)}" ${more}></label>`;
const area = (label, cls, value, rows = 3) => `<label>${label}<textarea class="${cls}" rows="${rows}">${esc(value)}</textarea></label>`;

/** The words that the marking looks for in a free text or a spoken answer. */
const target = (spec, speak) => `<div class="cols">${f('Words to look for, with commas', 'words', '', `placeholder="${esc(spec?.label ? 'Now: ' + spec.label : 'because, however, for example')}"`)}${f('How many times', 'count', spec?.count ?? 2, 'type="number" min="1" max="10"')}${f(speak ? 'Words in a full answer' : 'Words in a full text', 'min', (speak ? spec?.words : spec?.min) ?? (speak ? 40 : 15), 'type="number" min="3" max="200"')}</div>`;
const readTarget = (box, old, speak) => { const w = $('.words', box).value.trim(), n = +$('.min', box).value || 15; return { re: w ? rx(w) : old?.re || "[A-Za-z']{3,}", label: w ? `these words: ${w}` : old?.label || 'full sentences', count: +$('.count', box).value || 1, ...(speak ? { words: n } : { min: n }) }; };

const question = (q, i) => `<fieldset class="edit" data-i="${i}" data-t="${q.type}"><legend>${i + 1}. ${TYPES[q.type]}</legend>
  ${q.type === 'gap' ? f('Sentence. Write ___ for each gap', 'text', q.text) : q.type === 'rewrite' ? f('Instruction', 'ask', q.ask) + f('Sentence to change', 'from', q.from) : area('Task', 'ask', q.ask) + target(q.spec)}
  ${q.type === 'free' ? '' : f(q.type === 'gap' ? 'Correct answers. Use / between choices, and ; between gaps' : 'Correct sentences. Use / between choices', 'answers', q.answers) + f('Explanation for the learner', 'why', q.why)}
  <button type="button" class="link" data-del>Remove this question</button></fieldset>`;
const heard = (q, i) => `<fieldset class="edit" data-i="${i}" data-t="${q.type}"><legend>${i + 1}. ${LTYPES[q.type]}</legend>
  ${f(q.type === 'gap' ? 'Sentence from the script. Write ___ for the missing word' : 'Question', 'text', q.text)}
  ${q.type === 'gap' ? f('Correct word. Use / between choices', 'answers', q.answers) : f('Correct answer', 'answer', q.answer) + q.options.filter(o => o !== q.answer || !o).concat(['', '']).slice(0, 2).map((o, n) => f(`Wrong answer ${n + 1}`, 'wrong', o)).join('')}
  ${f('Explanation for the learner', 'why', q.why)}<button type="button" class="link" data-del>Remove this question</button></fieldset>`;

export async function editPage(frame, courses, id) {
  const isNew = id === 'new', [T, K, L] = await Promise.all([teacher.topics(), teacher.keys(), teacher.listenKeys()]);
  const t = isNew ? { level: 'B1', title: '', video: { id: '', title: '', channel: 'YouTube', length: '' }, tip: '', passage: '', speaking: { ask: '' }, questions: [], courses: [], listen: { questions: [] } } : T.find(x => x.id === id);
  if (!t) return frame('<h1>This lesson does not exist</h1><p><a href="#/lessons">Back to lessons</a></p>');
  const k = K[id]?.items || [], lk = L[id] || { items: [], script: [] };
  let Q = t.questions.map((q, i) => ({ ...q, answers: answers(k[i]?.accept), why: k[i]?.why || '' }));
  let H = (t.listen?.questions || []).map((q, i) => ({ ...q, answers: answers(lk.items[i]?.accept), answer: lk.items[i]?.answer || '', why: lk.items[i]?.why || '' }));
  if (isNew) { Q = [blank.gap, blank.gap, blank.rewrite, blank.free].map(x => ({ ...x })); H = [blank.choice, blank.choice, blank.gap].map(x => ({ ...x, options: x.options && [...x.options] })); }
  const said = (lk.script || []).join('\n'), W = isNew ? null : await wordsOf(id, t), wlist = (W?.items || []).map(x => `${x.word} = ${x.meaning} = ${x.gap}`).join('\n');
  frame(`<p class="crumb"><a href="#/lessons">Lessons</a></p><h1>${isNew ? 'Write a new lesson' : esc(t.title)}</h1>
    <form id="ed" novalidate>
      <h2>The lesson</h2><div class="cols">${f('Title', 'title', t.title)}<label>Level<select class="level">${['B1', 'B2', 'C'].map(x => `<option ${x === t.level ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      ${isNew ? `<fieldset class="edit"><legend>Groups that get this lesson</legend>${courses.map(c => `<label class="opt"><input type="checkbox" value="${c.id}"> ${esc(c.name)}</label>`).join('')}</fieldset>` : ''}
      <div class="cols">${f('Mission title', 'mt', t.mission?.title)}${f('Mission in one or two sentences', 'mx', t.mission?.text)}</div>${area('Rule to remember', 'tip', t.tip)}
      <div class="cols">${f('YouTube link', 'yt', t.video.id && `https://www.youtube.com/watch?v=${t.video.id}`, 'type="url"')}${f('Video title', 'vt', t.video.title)}${f('Length, such as 5:30', 'vl', t.video.length)}</div>
      <h2>New words</h2><p class="small">This part is optional. Put a star before and after each new word in the text, such as *journey*. Then write one line for each word: the word = the meaning = a sentence with ___ in place of the word.</p>${f('Title of the text', 'wt', W?.title)}${area('Text that is read to the learner', 'wx', W?.text, 7)}${area('Words, one on each line', 'wl', wlist, 7)}${W?.audio ? '<p class="small">This text has a recording. If you change the text, the learner’s browser reads the new one aloud instead.</p>' : ''}
      <h2>Writing</h2><div id="Q"></div><p class="go">${Object.entries(TYPES).map(([x, n]) => `<button type="button" class="btn ghost sm" data-add="${x}">Add: ${n}</button>`).join('')}</p>
      <h2>Listening</h2>${area('Script. One line for each person, such as “A: Hello!”', 'script', said, 8)}<p class="small">${t.listen?.audio ? 'This lesson has a recording. If you change the script, the learner’s browser reads the new one aloud instead.' : 'The learner’s browser reads this script aloud.'}</p>
      <div id="H"></div><p class="go">${Object.entries(LTYPES).map(([x, n]) => `<button type="button" class="btn ghost sm" data-addh="${x}">Add: ${n}</button>`).join('')}</p>
      <h2>Speaking</h2>${area('Text to read aloud', 'passage', t.passage, 5)}<div id="S">${area('Question for the open answer', 'ask', t.speaking.ask)}${target(t.speaking.spec, true)}</div>
      <p class="err" role="alert"></p><p class="go"><button class="btn">Save the lesson</button> ${isNew ? '' : `<a class="btn ghost" href="#/preview/${id}/watch">Preview</a>`}</p></form>`);
  const v = c => $('#ed .' + c).value.trim();
  const readQ = () => $$('#Q .edit').map((b, i) => { const g = c => $('.' + c, b)?.value.trim() ?? '', old = Q[i]; return old.type === 'gap' ? { type: 'gap', text: g('text'), answers: g('answers'), why: g('why') } : old.type === 'rewrite' ? { type: 'rewrite', ask: g('ask'), from: g('from'), answers: g('answers'), why: g('why') } : { type: 'free', ask: g('ask'), spec: readTarget(b, old.spec) }; });
  const readH = () => $$('#H .edit').map((b, i) => { const g = c => $('.' + c, b)?.value.trim() ?? '', old = H[i]; if (old.type === 'gap') return { type: 'gap', text: g('text'), answers: g('answers'), why: g('why') }; const wrong = $$('.wrong', b).map(x => x.value.trim()).filter(Boolean), at = Math.max(0, (old.options || []).indexOf(old.answer)) % (wrong.length + 1), options = [...wrong]; options.splice(old.answer ? at : i % (wrong.length + 1), 0, g('answer')); return { type: 'choice', text: g('text'), options, answer: g('answer'), why: g('why') }; });
  const draw = () => { $('#Q').innerHTML = Q.map(question).join(''); $('#H').innerHTML = H.map(heard).join(''); $$('#Q [data-del]').forEach((b, i) => (b.onclick = () => { Q = readQ(); H = readH(); Q.splice(i, 1); draw(); })); $$('#H [data-del]').forEach((b, i) => (b.onclick = () => { Q = readQ(); H = readH(); H.splice(i, 1); draw(); })); };
  draw();
  $$('[data-add]').forEach(b => (b.onclick = () => { Q = readQ(); H = readH(); Q.push({ ...blank[b.dataset.add] }); draw(); $$('#Q .edit').at(-1).querySelector('input,textarea').focus(); }));
  $$('[data-addh]').forEach(b => (b.onclick = () => { Q = readQ(); H = readH(); H.push(b.dataset.addh === 'gap' ? { ...blank.gap } : { ...blank.choice, options: ['', '', ''] }); draw(); $$('#H .edit').at(-1).querySelector('input').focus(); }));
  $('#ed').onsubmit = e => {
    e.preventDefault(); Q = readQ(); H = readH();
    const bad = m => { $('#ed .err').textContent = m; toast(m, true); }; $('#ed .err').textContent = '';
    const vid = v('yt').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/);
    if (!v('title')) return bad('Give the lesson a title.'); if (!vid) return bad('Paste the link of a YouTube video.');
    if (!Q.length) return bad('Add at least one writing question.');
    for (const [i, q] of Q.entries()) {
      if (q.type === 'gap' && q.text.split('___').length - 1 !== parse(q.answers).length) return bad(`Writing question ${i + 1}: the number of gaps (___) and answers is different.`);
      if (q.type !== 'gap' && !q.ask) return bad(`Writing question ${i + 1}: write the task.`); if (q.type === 'rewrite' && (!q.from || !parse(q.answers).length)) return bad(`Writing question ${i + 1}: write the sentence and the correct answer.`);
    }
    const lines = v('script').split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length || !H.length) return bad('The listening needs a script and at least one question.');
    for (const [i, q] of H.entries()) { if (!q.text) return bad(`Listening question ${i + 1} is empty.`); if (q.type === 'choice' && (!q.answer || q.options.length < 2 || new Set(q.options).size < q.options.length)) return bad(`Listening question ${i + 1}: write one correct answer and at least one different wrong answer.`); if (q.type === 'gap' && (q.text.split('___').length !== 2 || !parse(q.answers).length)) return bad(`Listening question ${i + 1}: write ___ once, and the missing word.`); }
    if (!v('passage') || !$('#S .ask').value.trim()) return bad('The speaking part needs a text to read and a question.');
    const items = v('wl').split('\n').map(x => x.trim()).filter(Boolean).map(x => x.split(/\s+=\s+/)).map(([word, meaning, gap]) => ({ word: (word || '').trim(), meaning: meaning || '', gap: gap || '' })), wtext = v('wx').replace(/\s+/g, ' ');
    if (wtext || items.length) {
      if (!wtext || items.length < 2) return bad('New words: write the text and at least two words, or leave both empty.');
      for (const x of items) { if (!x.word || !x.meaning || x.gap.split('___').length !== 2) return bad(`New words: check the line “${x.word || '…'}”. Write the word = the meaning = a sentence with ___ once.`); }
    }
    const sameWords = W && v('wt') === W.title && wtext === W.text.replace(/\s+/g, ' ') && v('wl') === wlist;
    const words = sameWords ? t.words : items.length ? { title: v('wt') || 'New words', text: wtext, items, ...(W?.audio && wtext === W.text.replace(/\s+/g, ' ') && { audio: W.audio }) } : null;
    const same = lines.join('\n') === said && t.listen?.audio, nid = isNew ? `t_${Date.now().toString(36)}` : id;
    const pick = isNew ? $$('#ed input[type=checkbox]:checked').map(x => x.value) : [];
    const topic = { title: v('title'), level: v('level'), video: { id: vid[1], title: v('vt') || v('title'), channel: vid[1] === t.video.id ? t.video.channel : 'YouTube', length: v('vl') || '' }, tip: v('tip'), passage: v('passage'), courses: t.courses || [],
      ...(v('mt') && { mission: { title: v('mt'), text: v('mx') } }), ...(words && { words }), questions: Q.map(q => (q.type === 'gap' ? { type: 'gap', text: q.text } : q.type === 'rewrite' ? { type: 'rewrite', ask: q.ask, from: q.from } : { type: 'free', ask: q.ask, spec: q.spec })),
      speaking: { ask: $('#S .ask').value.trim(), spec: readTarget($('#S'), t.speaking.spec, true) }, listen: { ...(same ? { audio: t.listen.audio } : { script: lines }), questions: H.map(q => (q.type === 'gap' ? { type: 'gap', text: q.text } : { type: 'choice', text: q.text, options: q.options })) } };
    const key = { items: Q.map(q => ({ accept: q.type === 'free' ? [] : q.type === 'rewrite' ? [{ any: q.answers.split('/').map(x => x.trim()).filter(Boolean) }] : parse(q.answers), why: q.why || '' })) }, lkey = { script: lines, items: H.map(q => (q.type === 'gap' ? { accept: parse(q.answers), why: q.why } : { answer: q.answer, why: q.why })) };
    busy($('#ed .go:last-of-type .btn') || $('#ed button.btn:not(.ghost)'), 'Saving…', async () => {
      await teacher.saveTopic(nid, topic, key, lkey, courses);
      for (const c of courses.filter(c => pick.includes(c.id))) await teacher.saveCourse(c, [...c.lessons, { id: nid, title: topic.title }]);
      toast(isNew ? 'Your new lesson is ready.' : 'Saved. Learners see it from now on.'); location.hash = isNew ? `#/edit/${nid}` : location.hash; if (!isNew) await editPage(frame, await teacher.courses(), id);
    });
  };
}
