// The new words of each lesson: a short text read aloud, the meanings, and a practice that is checked at once.
import { say, hush } from './speech.js';
import { esc, $, $$, toast } from './ui.js';

let all;
const ours = async () => (all ??= await fetch('words.json').then(r => (r.ok ? r.json() : {})).catch(() => { all = null; return {}; }));
/** The teacher's own version, written in the lesson editor, goes before the one that came with the site. */
export const wordsOf = async (id, topic) => topic?.words || (await ours())[id] || null;
const done = id => { try { return (JSON.parse(localStorage.getItem('words')) || []).includes(id); } catch { return false; } };
const keep = id => { try { localStorage.setItem('words', JSON.stringify([...new Set([...(JSON.parse(localStorage.getItem('words')) || []), id])])); } catch { /* private window */ } };
export const wordsDone = done;

export function wordsStep(S, W, next) {
  const text = esc(W.text).replace(/\*([^*]+)\*/g, '<mark class="new">$1</mark>'), options = [...W.items].sort((a, b) => a.word.localeCompare(b.word));
  $('#step').innerHTML = `<h2>New words</h2><p>Listen to the text and read it at the same time. The new words are marked. This part does not change your grade.</p>
    <h3>${esc(W.title)}</h3>
    ${W.audio ? `<audio controls preload="metadata" src="${esc(W.audio)}">Your browser cannot play this recording.</audio>` : '<p><button type="button" class="btn ghost" id="read">Read the text to me</button></p>'}
    <p class="passage">${text}</p>
    <h3>What the words mean</h3><p>Press a word to hear it. Then say it aloud.</p>
    <dl class="vocab">${W.items.map((x, i) => `<div><dt><button type="button" data-say="${i}"><span aria-hidden="true">▶</span> ${esc(x.word)}</button></dt><dd>${esc(x.meaning)}</dd></div>`).join('')}</dl>
    <h3>Use the new words</h3><p>Choose the right word for each sentence.</p>
    <form id="v" novalidate>${W.items.map((x, i) => `<div class="q"><b>${i + 1}</b><div><p class="gap">${esc(x.gap).replace('___', `<select data-v="${i}" aria-label="Word for sentence ${i + 1}"><option value="">Choose a word</option>${options.map(o => `<option>${esc(o.word)}</option>`).join('')}</select>`)}</p><p class="why" data-r="${i}" role="status"></p></div></div>`).join('')}
      <p class="go"><button class="btn ghost">Check my answers</button></p><p id="vs" class="ask" role="status"></p></form>${next}`;
  if ($('#read')) $('#read').onclick = () => { if (window.speechSynthesis?.speaking) return hush(); if (!say(W.text.replace(/\*/g, ''))) toast('This browser has no reading voice.', true); };
  $$('[data-say]').forEach(b => (b.onclick = () => { $('#step audio')?.pause(); if (!say(W.items[b.dataset.say].word, .8)) toast('This browser has no reading voice.', true); }));
  $('#v').onsubmit = e => {
    e.preventDefault(); let n = 0;
    W.items.forEach((x, i) => { const v = $(`[data-v="${i}"]`).value, ok = v === x.word, r = $(`[data-r="${i}"]`); n += ok; r.closest('.q').className = `q r-${ok ? 'right' : v ? 'wrong' : 'empty'}`; r.textContent = ok ? 'Correct.' : v ? `Not this one. Look for a word that means: ${x.meaning}.` : 'Choose a word.'; });
    $('#vs').textContent = n === W.items.length ? 'All correct. You know the new words.' : `${n} of ${W.items.length} correct. Change the others and check again.`;
    if (n === W.items.length && !S.preview) { keep(S.topicId); $('.steps a[href$="/words"]')?.classList.add('done'); }
  };
}
