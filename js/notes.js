// A short revision note for each lesson: read it here or download it as a PDF. The same text makes both.
import { esc, $, app, homeLink, thisPage } from './ui.js';

const NAMES = { p: 'What is it?', list: 'When do we use it?', table: 'How do we make it?', ex: 'Examples', wrong: 'Common mistakes', key: 'Remember', try: 'Check yourself' };
const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/(^|[\s(>])(-\p{L}+)/gu, '$1<span class="nb">$2</span>');
const gap = s => rich(s).replace(/_{3}/g, '<span class="blank" role="img" aria-label="gap"></span>');
const part = {
  p: r => r.map(x => `<p>${rich(x)}</p>`).join(''),
  list: r => `<ul>${r.map(x => `<li>${rich(x)}</li>`).join('')}</ul>`,
  key: r => `<ul>${r.map(x => `<li>${rich(x)}</li>`).join('')}</ul>`,
  table: ([h, ...r]) => `<div class="scroll"><table><thead><tr>${h.map(x => `<th scope="col">${rich(x)}</th>`).join('')}</tr></thead><tbody>${r.map(c => `<tr>${c.map(x => `<td>${rich(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  ex: r => `<ul class="nex">${r.map(([a, b]) => `<li><q>${rich(a)}</q> <span>${rich(b)}</span></li>`).join('')}</ul>`,
  wrong: r => `<ul class="nwrong">${r.map(([a, b, c]) => `<li><p class="no"><i aria-hidden="true">✗</i><span class="sr">Not: </span>${rich(a)}</p><p class="yes"><i aria-hidden="true">✓</i><span class="sr">But: </span>${rich(b)}</p><p class="why">${rich(c)}</p></li>`).join('')}</ul>`,
  try: r => `<ol>${r.map(([a]) => `<li>${gap(a)}</li>`).join('')}</ol>`,
};
const answers = r => r.map(([, b], i) => `${i + 1}. ${esc(b)}`).join('&ensp; ');
/** The body of a note. On paper the answers are printed at the end, on the screen they open with a press. */
export const noteHtml = (n, paper) => n.parts.map(x => `<section class="n-${x.type}"><h2>${esc(x.head || NAMES[x.type])}</h2>${part[x.type](x.rows)}${x.type === 'try' ? (paper ? `<p class="answers"><b>Answers</b>&ensp; ${answers(x.rows)}</p>` : `<details><summary>Show the answers</summary><p>${answers(x.rows)}</p></details>`) : ''}</section>`).join('');

let all;
const ours = async () => (all ??= await fetch('notes.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { all = null; return {}; }));
export const hasNote = async id => !!(await ours())[id];
const save = (id, n) => `href="notes/${id}.pdf" download="${esc(`${n.level} - ${n.title.replace(/[^\p{L}\p{N} ,.()-]+/gu, ' ').replace(/\s+/g, ' ')} - Lesson notes.pdf`)}"`;
/** The line in a lesson that leads to its note. */
export const noteLine = async id => { const n = (await ours())[id]; return n ? `<p class="noteline"><span>Lesson notes:</span> <a href="#/notes/${id}">Read</a> <a ${save(id, n)}>Download PDF</a></p>` : ''; };

export async function notesPage({ id, course, header, teacher }) {
  const live = thisPage(), N = await ours(); live();
  document.body.dataset.level = id ? N[id]?.level : course?.level;
  const back = id ? `<p class="crumb home">${teacher ? '' : `<a class="btn ghost sm" href="#/"><span aria-hidden="true">←</span> Back to home page <small>(see all assignments)</small></a> `}<a class="btn ghost sm" href="#/${teacher ? 'preview' : 'lesson'}/${id}">${teacher ? '<span aria-hidden="true">←</span> Back to the lesson' : 'Open the lesson'}</a>${teacher ? '' : ' <a class="btn ghost sm" href="#/notes">All notes</a>'}</p>` : homeLink();
  if (!id) {
    const has = course.lessons.map((l, i) => ({ ...l, i })).filter(l => N[l.id]);
    app().innerHTML = `${header}<main class="lesson">${back}<h1>Lesson notes</h1><p>${esc(course.name)}. A short note for every lesson. Read it here, or download it to revise without internet.</p>
      <ol class="lessons noteslist">${has.map(l => `<li><span class="num">${l.i + 1}</span><a class="name" href="#/notes/${l.id}">${esc(l.title)}</a><a class="btn ghost sm" ${save(l.id, N[l.id])} aria-label="Download the notes for ${esc(l.title)} as a PDF">Download PDF</a></li>`).join('')}</ol>${has.length ? '' : '<p>The notes could not be opened. Check your connection and try again.</p>'}</main>`;
    return;
  }
  const n = N[id]; if (!n || (course && !course.lessons.some(l => l.id === id))) { location.hash = teacher ? '#/lessons' : '#/notes'; return; }
  app().innerHTML = `${header}<main class="lesson">${back}<h1>${esc(n.title)}</h1><p>Lesson notes, level ${n.level}</p><p><a class="btn" ${save(id, n)}>Download PDF</a></p><article class="note">${noteHtml(n)}</article><p class="go"><a class="btn" ${save(id, n)}>Download PDF</a></p></main>`;
}
