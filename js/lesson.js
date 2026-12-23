// One lesson: watch, write, listen, speak, result.
import { learner } from './db.js';
import { spokenDone, markWriting, markListening, markReading, markSpoken, total, grade } from './marking.js';
import { Take, say, act, hush, canListen, canRecord, MAX_SECONDS } from './speech.js';
import { advise } from './ai.js';
import { AI } from './config.js';
import { esc, $, $$, app, toast, chip, busy, day, thisPage } from './ui.js';

let take, urls = [];
export function leaveLesson() { take?.cancel(); take = null; hush(); urls.forEach(URL.revokeObjectURL); urls = []; }

export async function lessonPage({ email, topicId, number, step, header, preview, consent, name }) {
  const live = thisPage();
  const [topic, saved] = await Promise.all([learner.topic(topicId), preview ? null : learner.work(email, topicId)]);
  if (!topic) throw { code: 'permission-denied' };
  const S = { email, topicId, topic, work: saved || {}, preview, name, consent: preview ? { mic: true, keep: false, ai: AI.on } : consent || {}, key: null, practising: false, base: `#/${preview ? 'preview' : 'lesson'}/${topicId}` };
  live(); S.live = live; document.body.dataset.level = topic.level;
  const done = { watch: false, write: !!S.work.first, listen: !!S.work.heard, speak: spokenDone(S.work), result: total(S.work).percent != null };
  const T = [['watch', 'Watch'], ['write', 'Write'], ['listen', 'Listen'], ['speak', 'Speak'], ['result', 'Result']];
  app().innerHTML = `${header}<main class="lesson">
    ${preview ? '<p class="notice">Preview: this is what your learners see. Nothing you do here is saved.</p>' : ''}
    <p class="crumb"><a href="${preview ? '#/lessons' : '#/'}">${preview ? 'Lessons' : 'Assignments'}</a></p>
    <h1>${number ? `<span class="num">${number}</span>` : ''}${esc(topic.title)}</h1>
    <nav class="steps" aria-label="Steps">${T.map(([id, n]) => `<a href="${S.base}/${id}" ${id === step ? 'aria-current="step"' : ''} class="${done[id] ? 'done' : ''}">${n}</a>`).join('')}</nav>
    <section id="step"></section></main>`;
  ({ watch, write, listen, speak, result })[step](S);
}
const careful = S => (AI.on && S.consent.ai ? '<p class="small">AI advice is on. Do not write names, addresses or private details. You may invent them.</p>' : '');
const next = (S, to, label) => `<p class="go"><a class="btn" href="${S.base}/${to}">${label}</a></p>`;

function watch(S) {
  const v = S.topic.video;
  const m = S.topic.mission;
  $('#step').innerHTML = `${m ? `<div class="mission"><h2>${esc(m.title)}</h2><p>${esc(m.text)}</p></div>` : ''}<h2>Watch the video</h2>
    <p>Watch it once to understand the idea. Watch again and note one example you could use yourself.</p>
    <div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?rel=0" title="${esc(v.title)}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe></div>
    <p class="small">${esc(v.title)}, ${esc(v.channel)}, ${esc(v.length)}. <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}" target="_blank" rel="noopener">Open on YouTube</a></p>
    <div class="key"><h3>Remember</h3><p>${esc(S.topic.tip)}</p></div>
    ${next(S, 'write', 'Start the written activity')}`;
}

// ---------- write ----------
const draftKey = S => `draft:${S.email}:${S.topicId}`;
const loadDraft = S => { try { return JSON.parse(localStorage.getItem(draftKey(S))) || {}; } catch { return {}; } };
const saveDraft = (S, a) => { try { localStorage.setItem(draftKey(S), JSON.stringify(a)); } catch { /* private window */ } };

async function write(S) {
  if (S.work.first && !S.practising) return showWriting(S, S.work.first, false);
  const d = S.practising || S.preview ? {} : loadDraft(S);
  let html = '', kind = '';
  S.topic.questions.forEach((q, i) => {
    if (q.type !== kind) html += `<h3>${{ gap: 'Complete the sentences', rewrite: 'Change the sentences', free: 'Write your own' }[kind = q.type]}</h3>`;
    const val = j => esc(Array.isArray(d[i]) ? d[i][j] : j ? '' : d[i]);
    if (q.type === 'gap') { let j = 0; html += `<div class="q"><b>${i + 1}</b><p>${esc(q.text).replace(/___/g, () => `<input data-q="${i}" type="text" aria-label="Question ${i + 1}, gap ${j + 1}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${val(j++)}">`)}</p></div>`; }
    else if (q.type === 'rewrite') html += `<div class="q"><b>${i + 1}</b><div><p>${esc(q.ask)}</p><p class="from">${esc(q.from)}</p><input class="wide" data-q="${i}" type="text" aria-label="Your sentence, question ${i + 1}" autocomplete="off" spellcheck="false" value="${val(0)}"></div></div>`;
    else html += `<div class="q"><b>${i + 1}</b><div><p>${esc(q.ask)}</p><textarea data-q="${i}" rows="6" aria-label="Your text, question ${i + 1}" spellcheck="false">${val(0)}</textarea><p class="small"><span id="count">0</span> words. Aim for ${q.spec.min} or more.</p></div></div>`;
  });
  $('#step').innerHTML = `<h2>${S.practising ? 'Practise again' : esc(S.topic.mission?.title || 'Written activity')}</h2>
    ${S.topic.mission && !S.practising ? `<p>${esc(S.topic.mission.text)}</p>` : ''}
    <p class="${S.topic.mission ? 'small' : ''}">${S.practising ? 'This is extra practice. Your grade does not change.' : 'Your first answers count for your grade, so check them before you hand them in. You can practise again afterwards.'}</p>
    ${careful(S)}<form id="w" novalidate>${html}<p class="go"><button class="btn">${S.practising ? 'Check my answers' : 'Hand in and see my result'}</button></p><p id="warn" class="warn" hidden></p></form>`;
  const form = $('#w');
  const collect = () => { const a = {}; S.topic.questions.forEach((q, i) => { const v = $$(`[data-q="${i}"]`, form).map(x => x.value.trim()); a[i] = v.length > 1 ? v : v[0]; }); return a; };
  const count = () => { $('#count').textContent = (($('textarea', form).value.match(/[\p{L}\p{N}'’-]+/gu)) || []).length; }; count();
  form.addEventListener('input', () => { count(); if (!S.practising && !S.preview) saveDraft(S, collect()); });
  let warned = false;
  form.addEventListener('submit', e => {
    e.preventDefault(); const a = collect(), empty = Object.values(a).flat().filter(x => !x).length;
    if (empty && !warned) { warned = true; const w = $('#warn'); w.hidden = false; w.textContent = `${empty === 1 ? 'One answer is' : empty + ' answers are'} empty. Fill ${empty === 1 ? 'it' : 'them'} in, or press the button again to hand in as it is.`; $$('[data-q]', form).find(x => !x.value.trim())?.focus(); return; }
    busy($('button', form), 'Marking…', async () => {
      if (!S.preview && !S.practising) { await learner.save(S.email, S.topicId, { first: a }); S.work.first = a; }
      const practising = S.practising, r = await mark(S, a);
      if (S.preview) { S.work = { ...S.work, first: a, writing: { percent: r.percent } }; return showWriting(S, a, practising); }
      if (practising) { const best = Math.max(r.percent, S.work.practice?.percent ?? 0); await learner.save(S.email, S.topicId, { practice: { percent: best } }); S.work.practice = { percent: best }; }
      else { await learner.save(S.email, S.topicId, { writing: { percent: r.percent } }); S.work.writing = { percent: r.percent }; try { localStorage.removeItem(draftKey(S)); } catch { /* ignore */ } }
      await showWriting(S, a, practising);
    });
  });
}
async function mark(S, answers) { S.key ??= await learner.key(S.topicId); return markWriting(S.topic.questions, S.key.items, answers); }

export function writingReport(topic, answers, r) {
  const icon = { right: '✓', close: '~', wrong: '✗', empty: '–' }, name = { right: 'Correct', close: 'Partly correct', wrong: 'Not correct', empty: 'No answer' };
  return topic.questions.map((q, i) => {
    const m = r.items[i], a = answers?.[i];
    const body = q.type === 'gap' ? (() => { let j = 0; return `<p>${esc(q.text).replace(/___/g, () => { const v = Array.isArray(a) ? a[j] : a; const st = m.parts[j++]; return `<mark class="${st}">${esc(v) || '…'}</mark>`; })}</p>`; })()
      : `<p class="small">${esc(q.ask)}${q.from ? ` <em>${esc(q.from)}</em>` : ''}</p><p class="mine">${esc(a) || '…'}</p>`;
    const extra = q.type === 'free' ? `<ul class="checks">${m.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${esc(c.text)}</li>`).join('')}${(m.errors || []).map(e => `<li class="no">“${esc(e.found)}”: ${esc(e.tip)}</li>`).join('')}</ul>`
      : `${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}${m.state !== 'right' ? `<p class="ans">Answer: <strong>${esc(m.answer)}</strong></p>` : ''}<p class="why">${esc(m.why)}</p>`;
    return `<div class="q r-${m.state}"><b title="${name[m.state]}" aria-label="${name[m.state]}">${icon[m.state]}</b><div>${body}${extra}</div></div>`;
  }).join('');
}
async function showWriting(S, answers, practice) {
  const r = await mark(S, answers); S.live(); S.practising = false;
  $('#step').innerHTML = `<div class="score"><strong>${r.percent}%</strong><div><h2>${practice ? 'Practice result' : 'Your written activity'}</h2><p>${r.percent >= 80 ? 'Strong work. Read the notes on anything you missed.' : r.percent >= 60 ? 'A good base. Read the notes below, then practise again.' : 'Read each note, watch the video again, and then practise again.'}</p></div></div>
    ${writingReport(S.topic, answers, r)}
    <div id="ai-writing"></div>
    <p class="go"><a class="btn" href="${S.base}/listen">Go to the listening activity</a> <button class="btn ghost" id="again">Practise again</button></p>`;
  if (!practice) { const i = S.topic.questions.findIndex(q => q.type === 'free'); if (i >= 0) aiBox(S, 'writing', S.topic.questions[i].ask, answers?.[i]); }
  $('#again').onclick = () => { S.practising = true; write(S); scrollTo(0, 0); };
  scrollTo(0, 0);
  if (!practice && !S.preview && S.work.first && !S.work.writing) { S.work.writing = { percent: r.percent }; learner.save(S.email, S.topicId, { writing: { percent: r.percent } }).catch(() => {}); }
  return r;
}

// ---------- listen ----------
const markHeard = async (S, a) => { S.listenKey ??= await learner.listenKey(S.topicId); return markListening(S.topic.listen.questions, S.listenKey.items, a); };
function player(S) {
  const l = S.topic.listen;
  if (l.audio) return `<audio controls preload="metadata" src="${esc(l.audio)}">Your browser cannot play this recording.</audio>`;
  return '<p><button class="btn ghost" id="act" type="button">Play the conversation</button></p>';
}
function playable(S) { const b = $('#act'); if (b) b.onclick = () => { if (speechSynthesis?.speaking) return hush(); if (!act(S.topic.listen.script || [])) toast('This browser has no reading voice.', true); }; }
async function listen(S) {
  const l = S.topic.listen;
  if (!l?.questions?.length) { $('#step').innerHTML = `<h2>Listening activity</h2><p>This lesson has no listening activity yet.</p>${next(S, 'speak', 'Go to the speaking activity')}`; return; }
  if (S.work.heard) return showListening(S);
  $('#step').innerHTML = `<h2>Listening activity</h2><p>Read the questions first. Then listen twice: once for the story, once for the details.</p>${player(S)}
    <p class="small">Your first answers count for your grade.</p>
    <form id="h" novalidate>${l.questions.map((q, i) => q.type === 'choice'
      ? `<fieldset class="q"><b aria-hidden="true">${i + 1}</b><div><legend>${esc(q.text)}</legend>${q.options.map(o => `<label class="opt"><input type="radio" name="h${i}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</div></fieldset>`
      : `<div class="q"><b>${i + 1}</b><div><p class="small">Listen and write the missing word.</p><p class="gap">${esc(q.text).replace('___', `<input type="text" name="h${i}" aria-label="Missing word, question ${i + 1}" autocomplete="off" autocapitalize="off" spellcheck="false">`)}</p></div></div>`).join('')}
      <p class="go"><button class="btn">Hand in and see my result</button></p><p id="warn" class="warn" hidden></p></form>`;
  playable(S);
  const form = $('#h'); let warned = false;
  form.addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(form), a = {}; l.questions.forEach((q, i) => { a[i] = String(f.get('h' + i) ?? '').trim(); });
    const empty = Object.values(a).filter(x => !x).length;
    if (empty && !warned) { warned = true; const w = $('#warn'); w.hidden = false; w.textContent = `${empty === 1 ? 'One answer is' : empty + ' answers are'} empty. Finish ${empty === 1 ? 'it' : 'them'}, or press the button again to hand in as it is.`; return; }
    busy($('button.btn:not(#act)', form), 'Marking…', async () => {
      hush(); if (!S.preview) await learner.save(S.email, S.topicId, { heard: a });
      S.work.heard = a; const r = await markHeard(S, a); S.work.listening = { percent: r.percent };
      if (!S.preview) await learner.save(S.email, S.topicId, { listening: { percent: r.percent } });
      S.live(); await showListening(S); scrollTo(0, 0);
    });
  });
}
export function listeningReport(topic, answers, r) {
  const icon = { right: '✓', close: '~', wrong: '✗', empty: '–' }, name = { right: 'Correct', close: 'Partly correct', wrong: 'Not correct', empty: 'No answer' };
  return topic.listen.questions.map((q, i) => { const m = r.items[i]; if (!m) return ''; return `<div class="q r-${m.state}"><b aria-label="${name[m.state]}">${icon[m.state]}</b><div><p>${q.type === 'gap' ? esc(q.text).replace('___', `<mark class="${m.state}">${esc(answers?.[i]) || '…'}</mark>`) : esc(q.text)}</p>${q.type === 'choice' ? `<p class="mine">${esc(answers?.[i]) || '…'}</p>` : ''}${m.state !== 'right' ? `<p class="ans">Answer: <strong>${esc(m.answer)}</strong></p>` : ''}<p class="why">${esc(m.why)}</p></div></div>`; }).join('');
}
export const script = lines => `<div class="script">${(lines || []).map(l => { const m = l.match(/^([^:]{1,20}): (.+)$/); return m ? `<p><b>${esc(m[1])}</b> ${esc(m[2])}</p>` : `<p>${esc(l)}</p>`; }).join('')}</div>`;
async function showListening(S) {
  const r = await markHeard(S, S.work.heard); S.live();
  if (!S.work.listening && !S.preview) { S.work.listening = { percent: r.percent }; learner.save(S.email, S.topicId, { listening: { percent: r.percent } }).catch(() => {}); }
  $('#step').innerHTML = `<div class="score"><strong>${r.percent}%</strong><div><h2>Your listening activity</h2><p>${r.percent >= 80 ? 'You understood it very well.' : 'Listen again and read the text at the same time. It trains your ear.'}</p></div></div>
    ${player(S)}<details><summary>Read what they say</summary>${script(S.listenKey.script)}</details>
    ${listeningReport(S.topic, S.work.heard, r)}${next(S, 'speak', 'Go to the speaking activity')}`;
  playable(S);
}

// ---------- speak ----------
const PARTS = { reading: 'Read the text aloud', answer: 'Answer in your own words' };
function speak(S) {
  const s = S.work.speaking || {}, c = S.consent;
  if (S.typing ?? (!c.mic || s.typed || !(canListen || (canRecord && c.keep)))) return typed(S);
  $('#step').innerHTML = `<h2>Speaking activity</h2>
    <p>${canListen ? 'Press Record, speak clearly, and press Stop. You get your mark straight away. You can record again; your best result counts.' : canRecord ? 'This browser cannot mark speech. Open the site in Chrome, Edge or Safari for an instant mark, or record here and Wilhelm will listen and mark it.' : 'This browser cannot record. Please open the site in Chrome, Edge or Safari.'}</p>
    <p class="small">${canListen ? 'Your browser’s speech service (for example Google in Chrome) turns your voice into text. ' : ''}${c.keep ? 'Your recording is kept for Wilhelm, as you chose.' : 'No recording is made, as you chose.'} ${S.preview ? '' : '<a href="#/choices">Change my choices</a>'}</p>
    ${careful(S)}<p><button type="button" class="link" id="type">I do not want to use my voice today. Let me type.</button></p>
    <div class="part" id="p-reading"><h3>1. ${PARTS.reading}</h3><p class="passage">${esc(S.topic.passage)}</p>${panel('reading')}</div>
    <div class="part" id="p-answer"><h3>2. ${PARTS.answer}</h3><p class="ask">${esc(S.topic.speaking.ask)}</p><p class="small">Speak for 30 to 60 seconds. Try to use ${esc(S.topic.speaking.spec.label)}.</p>${panel('answer')}</div>
    <div id="ai-speaking"></div><div id="after"></div>`;
  $('#type').onclick = () => { leaveLesson(); S.typing = true; speak(S); };
  if (s.answer?.transcript) aiBox(S, 'speaking', S.topic.speaking.ask, s.answer.transcript, false);
  for (const p of Object.keys(PARTS)) { wire(S, p); if (s[p]) report(S, p, s[p], true); }
  after(S);
}
const panel = p => `<div class="rec"><button class="btn record" type="button" ${canRecord || canListen ? '' : 'disabled'}>Record</button>${p === 'reading' ? '<button class="btn ghost model" type="button">Listen to the text</button>' : ''}<span class="time" aria-live="off"></span></div><p class="live" aria-live="polite"></p><div class="report"></div>`;

function wire(S, p) {
  const box = $('#p-' + p), btn = $('.record', box), live = $('.live', box), time = $('.time', box);
  $('.model', box)?.addEventListener('click', e => { if (speechSynthesis?.speaking) return hush(); if (!say(S.topic.passage)) toast('This browser has no reading voice.', true); });
  const idle = () => { btn.textContent = 'Record again'; btn.classList.remove('on'); $$('.record').forEach(b => (b.disabled = false)); };
  btn.addEventListener('click', async () => {
    if (take) { btn.disabled = true; btn.textContent = 'Marking…'; return take.stop(); }
    hush(); live.textContent = ''; $('.report', box).innerHTML = '';
    take = new Take({
      keep: S.consent.keep,
      onText: (t, mid) => { live.innerHTML = `${esc(t)} <i>${esc(mid)}</i>`; },
      onTime: s => { time.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')} of ${MAX_SECONDS / 60}:00`; },
      onEnd: async out => { take = null; live.textContent = ''; time.textContent = ''; try { await finish(S, p, out); } catch (e) { console.error(e); toast('Your result could not be saved. Check your connection and record again.', true); } idle(); },
    });
    try { await take.start(); btn.textContent = 'Stop'; btn.classList.add('on'); $$('.record').forEach(b => b !== btn && (b.disabled = true)); live.textContent = 'Listening… start speaking.'; }
    catch (e) { take = null; idle(); toast(e?.name === 'NotAllowedError' ? 'Allow the microphone for this site, then try again.' : 'No microphone was found.', true); }
  });
}
const pct = s => { const a = s.reading?.score, b = s.answer?.score; return a == null || b == null ? null : Math.round((a + b) / 2); };

async function finish(S, p, out) {
  const box = $('#p-' + p); if (!box) return;
  if (canListen && !out.transcript) {
    $('.report', box).innerHTML = `<p class="warn">${out.problem === 'network' ? 'The speech service did not answer. Check your connection and try again.' : 'I could not hear any words. Check your microphone, move closer and record again.'}</p>`;
    return;
  }
  let r;
  if (!out.transcript) r = { score: null, waiting: true, seconds: out.seconds };
  else if (p === 'reading') { const m = markReading(S.topic.passage, out.transcript, out.seconds); r = { score: m.score, accuracy: m.accuracy, missed: m.missed.slice(0, 20), wpm: m.pace.wpm }; }
  else r = { score: markSpoken(S.topic.speaking.spec, out.transcript, out.seconds).score };
  r = { ...r, transcript: out.transcript, seconds: out.seconds };
  const old = S.work.speaking?.[p], better = !old || (r.score ?? -1) >= (old.score ?? -1);
  report(S, p, r, false, out.blob);
  if (p === 'answer' && r.transcript && better) { if (S.work.ai) delete S.work.ai.speaking; aiBox(S, 'speaking', S.topic.speaking.ask, r.transcript); }
  if (S.preview) { S.work.speaking = { ...S.work.speaking, [p]: r }; S.work.speaking.percent = pct(S.work.speaking); return after(S); }
  if (!better) return toast(r.score == null ? `Your marked result, ${old.score}%, still counts.` : `You got ${r.score}% this time. Your best result, ${old.score}%, still counts.`);
  if (!out.blob && old?.audio) await learner.dropAudio(S.email, `${S.topicId}_${p}`).catch(() => {}); // the old recording no longer matches
  if (out.blob) {
    if (out.blob.size < 940000) { await learner.saveAudio(S.email, `${S.topicId}_${p}`, out.blob, out.seconds); r.audio = true; }
    else toast('Your mark is saved. The recording was too long to keep.');
  }
  r.audio ??= false; const sp = { ...S.work.speaking, [p]: r, typed: false }; sp.percent = pct(sp);
  await learner.save(S.email, S.topicId, { speaking: sp }); S.work.speaking = sp; after(S);
}
/** The speaking task without a voice: the learner types the answer. It counts exactly the same. */
function typed(S) {
  const s = S.work.speaking || {}, was = s.typed ? s.answer?.transcript : '', voice = S.consent.mic && (canListen || (canRecord && S.consent.keep));
  $('#step').innerHTML = `<h2>Speaking activity, without recording</h2><p>Nothing is recorded here. Your typed answer counts the same as a spoken one.</p>
    ${voice ? '<p><button type="button" class="link" id="voice">Use my voice instead</button></p>' : S.preview ? '' : '<p class="small">Would you like to use your voice? <a href="#/choices">Change my choices</a></p>'}
    <div class="part"><h3>1. Read aloud, only for you</h3><p class="passage">${esc(S.topic.passage)}</p><p><button type="button" class="btn ghost" id="model">Listen to the text</button></p><p class="small">Listen, then read it aloud. Nobody hears you, and it is not marked.</p></div>
    <div class="part"><h3>2. Type what you would say</h3><p class="ask">${esc(S.topic.speaking.ask)}</p><form id="t" novalidate><textarea rows="6" aria-label="Your answer" spellcheck="false">${esc(was)}</textarea><p class="small">Aim for about ${S.topic.speaking.spec.words} words. Try to use ${esc(S.topic.speaking.spec.label)}.</p>${careful(S)}<p class="go"><button class="btn">Mark my answer</button></p></form></div>
    <div class="report" id="tr"></div><div id="ai-speaking"></div><div id="after"></div>`;
  const show = r => { $('#tr').innerHTML = `<div class="score small"><strong>${r.score}%</strong><p>${r.score >= 85 ? 'Clear and strong.' : r.score >= 65 ? 'Good. The notes show what to improve.' : 'Keep going. Follow the notes and try again.'}</p></div>${speakingChecks(S.topic, 'answer', r)}`; };
  $('#model').onclick = () => { if (speechSynthesis?.speaking) return hush(); if (!say(S.topic.passage)) toast('This browser has no reading voice.', true); };
  $('#voice')?.addEventListener('click', () => { S.typing = false; speak(S); });
  if (was) { show(s.answer); aiBox(S, 'speaking', S.topic.speaking.ask, was, false); } after(S);
  $('#t').onsubmit = e => {
    e.preventDefault(); const text = $('#t textarea').value.trim(); if (!text) return toast('Write your answer first.', true);
    const r = { score: markSpoken(S.topic.speaking.spec, text, 0, true).score, transcript: text, typed: true, audio: false }, old = s.typed ? S.work.speaking.answer : null; show(r);
    if (old && r.score < old.score) return toast(`You got ${r.score}% this time. Your best result, ${old.score}%, still counts.`);
    busy($('#t .btn'), 'Marking…', async () => {
      const sp = { answer: r, typed: true, percent: r.score }; if (S.work.ai) delete S.work.ai.speaking;
      if (!S.preview) { if (S.work.speaking?.answer?.audio) await learner.dropAudio(S.email, `${S.topicId}_answer`).catch(() => {}); await learner.save(S.email, S.topicId, { speaking: sp }); }
      S.work.speaking = { ...S.work.speaking, ...sp }; after(S); aiBox(S, 'speaking', S.topic.speaking.ask, text);
    });
  };
}
export function aiReport(a) {
  const bar = (n, v) => `<li><span>${n}</span><b>${v}%</b></li>`;
  return `<div class="ai"><h3>AI advice <span class="small">${a.mark}%, not part of your grade</span></h3><ul class="aim">${bar('Task', a.task)}${bar('Grammar', a.grammar)}${bar('Vocabulary', a.vocabulary)}${bar('Flow', a.flow)}</ul>
    ${a.good ? `<p>${esc(a.good)}</p>` : ''}${a.fixes?.length ? `<ul class="fixes">${a.fixes.map(f => `<li><s>${esc(f.from)}</s> <strong>${esc(f.to)}</strong><br><span class="small">${esc(f.why)}</span></li>`).join('')}</ul>` : ''}${a.next ? `<p><strong>Practise next:</strong> ${esc(a.next)}</p>` : ''}
    <p class="small">Written by Google’s AI, which can make mistakes. If you are not sure, ask Wilhelm.</p></div>`;
}
/** Ask the AI about one answer, only if the learner said yes. The result is saved with the lesson. */
async function aiBox(S, part, task, answer, ask = true) {
  const box = $('#ai-' + part); if (!box) return;
  const have = S.work.ai?.[part]; if (have) { box.innerHTML = aiReport(have); return; }
  if (!AI.on || !S.consent.ai || (answer || '').trim().split(/\s+/).length < 4) return;
  const go = async () => {
    box.innerHTML = '<div class="ai"><p class="small">The AI is reading your answer…</p></div>';
    try {
      const a = await advise({ topic: S.topic.title, level: S.topic.level, task, answer, spoken: part === 'speaking' && !S.work.speaking?.typed, name: S.name || '' });
      S.work.ai = { ...S.work.ai, [part]: a }; if (box.isConnected) box.innerHTML = aiReport(a);
      if (!S.preview) await learner.save(S.email, S.topicId, { ai: { [part]: a } });
    } catch (e) { console.warn(e); if (!box.isConnected) return; box.innerHTML = '<div class="ai"><p>The free AI is busy or not available. Your mark is not affected.</p><p><button type="button" class="btn ghost sm">Ask the AI again</button></p></div>'; $('button', box).onclick = go; }
  };
  if (ask) return go();
  box.innerHTML = '<p><button type="button" class="btn ghost sm">Get AI advice on this answer</button></p>'; $('button', box).onclick = go;
}
export function speakingChecks(topic, p, r) {
  if (r.waiting) return `<p>Wilhelm will listen to this recording and give you a mark.</p>`;
  if (p === 'reading') {
    const m = markReading(topic.passage, r.transcript, r.seconds), miss = new Set(m.missedIdx);
    return `<p class="passage">${topic.passage.split(/\s+/).map((w, i) => miss.has(i) ? `<mark class="wrong">${esc(w)}</mark>` : esc(w)).join(' ')}</p>
      <ul class="checks"><li class="${m.accuracy >= 85 ? 'ok' : 'no'}">I understood ${m.accuracy}% of the words.</li>${m.pace.tip ? `<li class="${m.pace.ok ? 'ok' : 'no'}">${esc(m.pace.tip)} (${m.pace.wpm} words a minute)</li>` : ''}</ul>
      ${m.missed.length ? `<p>Practise these words. Press one to hear it, then say it.</p><p class="words">${m.missed.slice(0, 16).map(w => `<button type="button" data-say="${esc(w)}">${esc(w)}</button>`).join('')}</p>` : ''}`;
  }
  const m = markSpoken(topic.speaking.spec, r.transcript, r.seconds, r.typed);
  return `<p class="small">${r.typed ? 'Your typed answer' : 'What I heard'}</p><blockquote>${esc(r.transcript)}</blockquote>
    <ul class="checks">${m.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${esc(c.text)}</li>`).join('')}${m.errors.map(e => `<li class="no">“${esc(e.found)}”: ${esc(e.tip)}</li>`).join('')}</ul>`;
}
function report(S, p, r, saved, blob) {
  const box = $('#p-' + p); $('.record', box).textContent = 'Record again';
  let src = ''; if (blob) { src = URL.createObjectURL(blob); urls.push(src); }
  $('.report', box).innerHTML = `${r.score == null ? '' : `<div class="score small"><strong>${r.score}%</strong><p>${r.score >= 85 ? 'Clear and strong.' : r.score >= 65 ? 'Good. The notes show what to improve.' : 'Keep going. Follow the notes and record again.'}</p></div>`}
    ${src ? `<audio controls src="${src}"></audio>` : saved && r.audio ? '<button class="btn ghost play" type="button">Play my recording</button>' : ''}${speakingChecks(S.topic, p, r)}`;
  $$('[data-say]', box).forEach(b => (b.onclick = () => say(b.dataset.say, .8)));
  $('.play', box)?.addEventListener('click', e => busy(e.target, 'Loading…', async () => { const a = await learner.audio(S.email, `${S.topicId}_${p}`); if (!a) return toast('This recording is not available.', true); const u = URL.createObjectURL(a); urls.push(u); const el = document.createElement('audio'); el.controls = true; el.src = u; e.target.replaceWith(el); el.play(); }));
}
function after(S) { const s = S.work.speaking || {}, el = $('#after'); if (el) el.innerHTML = spokenDone(S.work) ? next(S, 'result', 'See my result') : ''; }

// ---------- result ----------
export function advice(topic, work, writing, heard) {
  const out = [], s = work.speaking || {};
  if (writing) {
    const lost = writing.items.filter(m => m.type !== 'free' && m.state !== 'right');
    lost.slice(0, 4).forEach(m => out.push(m.why));
    const free = writing.items.find(m => m.type === 'free');
    free?.checks?.filter(c => !c.ok).forEach(c => out.push(c.text)); free?.errors?.forEach(e => out.push(e.tip));
    if (writing.percent < 70) out.push(`Watch the video again. Then read this rule aloud: ${topic.tip}`);
  }
  if (heard && heard.percent < 80) out.push('Play the listening again and follow the text. Then listen once more without it.');
  if (s.reading?.transcript) { const m = markReading(topic.passage, s.reading.transcript, s.reading.seconds); if (m.missed.length) out.push(`Practise saying: ${m.missed.slice(0, 6).join(', ')}.`); if (!m.pace.ok && m.pace.tip) out.push(m.pace.tip); }
  if (s.answer?.transcript) { const m = markSpoken(topic.speaking.spec, s.answer.transcript, s.answer.seconds, s.answer.typed); m.checks.slice(0, 2).filter(c => !c.ok).forEach(c => out.push(c.text)); m.errors.forEach(e => out.push(e.tip)); }
  return [...new Set(out)].slice(0, 8);
}
async function result(S) {
  const w = S.work, t = total(w);
  if (w.first == null || !w.heard || !spokenDone(w)) {
    const todo = [w.first == null && ['write', 'Do the written activity'], !w.heard && ['listen', 'Do the listening activity'], !spokenDone(w) && ['speak', 'Do the speaking activity']].filter(Boolean);
    $('#step').innerHTML = `<h2>Your result</h2><p>You will see your grade here when everything is done.</p><ul class="todo">${todo.map(([h, x]) => `<li><a href="${S.base}/${h}">${x}</a></li>`).join('')}</ul>`; return;
  }
  const [r, h] = await Promise.all([mark(S, w.first), markHeard(S, w.heard)]); S.live(); const g = grade(t.percent), tips = advice(S.topic, w, r, h), n = w.teacher;
  $('#step').innerHTML = `${g ? `<div class="final">${chip(g)}<div><h2>${g.text}</h2><p>${t.percent}% for this lesson</p></div></div>` : '<h2>Your result</h2><p>Your grade appears when Wilhelm has marked your recording.</p>'}
    <dl class="bars"><dt>Writing</dt><dd><i style="width:${t.writing ?? 0}%"></i><span>${t.writing ?? '–'}%</span></dd><dt>Listening</dt><dd><i style="width:${t.listening ?? 0}%"></i><span>${t.listening ?? '–'}%</span></dd><dt>Speaking</dt><dd><i style="width:${t.speaking ?? 0}%"></i><span>${t.speaking == null ? 'waiting' : t.speaking + '%'}</span></dd></dl>
    ${n?.note ? `<div class="key"><h3>From Wilhelm</h3><p>${esc(n.note)}</p></div>` : ''}
    <h3>${tips.length ? 'What to work on' : 'Nothing to correct'}</h3>${tips.length ? `<ul class="tips">${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>You used the lesson well. Try the speaking task again with new examples.</p>'}
    ${w.practice ? `<p class="small">Best practice score: ${w.practice.percent}%.</p>` : ''}
    <p class="go"><a class="btn" href="${S.preview ? '#/lessons' : '#/'}">Back to ${S.preview ? 'lessons' : 'assignments'}</a> <a class="btn ghost" href="${S.base}/write">See my answers</a></p>`;
}
