// Marks typed answers and speaking transcripts. Runs in the browser; no server needed.

const PRONOUNS = 'he|she|it|that|there|who|what|where|here|this|how|when|why|everyone|everybody|someone|somebody|nobody';

function clean(s) {
  return String(s ?? '').toLowerCase()
    .replace(/[\u2018\u2019\u02BC`´]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2010-\u2015]/g, '-')
    .replace(/[^\p{L}\p{N}'\- ]+/gu, ' ').replace(/(^|\s)(?!'(?:ll|m|re|ve|d|s)\b)[-']+|[-']+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function spelling(s) { // British and American spelling count as the same
  return s.replace(/is(e|ed|es|ing|ation)\b/g, 'iz$1').replace(/yz(e|ed|es|ing)\b/g, 'ys$1')
    .replace(/\b(col|fav|neighb|hum|lab|hon|behavi)our/g, '$1or').replace(/\btravell/g, 'travel')
    .replace(/\blearnt\b/g, 'learned').replace(/\bgotten\b/g, 'got').replace(/\b(theat|cent)re\b/g, '$1er');
}
/** All full forms of a text: "he's" may be "he is" or "he has". */
export function variants(s) {
  let t = clean(s).replace(/\bcan't\b|\bcan not\b/g, 'cannot').replace(/\bwon't\b/g, 'will not').replace(/\bshan't\b/g, 'shall not')
    .replace(/n't\b/g, ' not').replace(/\blet's\b/g, 'let us').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are')
    .replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will');
  let out = [t];
  const split = (re, a, b) => { out = out.flatMap(x => re.test(x) ? [x.replace(re, a), x.replace(re, b)] : [x]); };
  split(new RegExp(`\\b(${PRONOUNS})'s\\b`, 'g'), '$1 is', '$1 has');
  split(/\b(\w+)'d\b/g, '$1 had', '$1 would');
  return out.map(x => spelling(x.replace(/\s+/g, ' ').trim()));
}
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const same = (a, b) => { const B = variants(b); return variants(a).some(x => B.includes(x)); };

/** Longest common run of words. Returns the matched indexes of a. */
function align(a, b, eq = (x, y) => x === y) {
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Set();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (eq(a[i], b[j])) { hit.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return hit;
}
const similarity = (a, b) => { const x = variants(a)[0].split(' '), y = variants(b)[0].split(' '); return 2 * align(x, y).size / (x.length + y.length); };

function markGap(given, accept) {
  if (!clean(given)) return { score: 0, state: 'empty' };
  if (accept.some(a => same(given, a))) return { score: 1, state: 'right' };
  const g = variants(given)[0];
  for (const a of accept) for (const v of variants(a)) {
    if (v.replace(/-/g, ' ') === g.replace(/-/g, ' ') || v.replace(/-/g, '') === g.replace(/-/g, '')) return { score: .5, state: 'close', note: 'Check the hyphen.' };
    if (v.length >= 6 && !v.startsWith(g) && !g.startsWith(v) && v.replace(/s\b/g, '') !== g.replace(/s\b/g, '') && distance(v, g) === 1) return { score: .5, state: 'close', note: 'Very close. Check the form and the spelling.' };
  }
  return { score: 0, state: 'wrong' };
}
function markRewrite(given, accept, from) {
  if (!clean(given)) return { score: 0, state: 'empty' };
  if (accept.some(a => same(given, a))) return { score: 1, state: 'right' };
  if (from && same(given, from)) return { score: 0, state: 'wrong', note: 'This is the original sentence. Look for the part to change.' };
  const best = accept.map(a => [similarity(given, a), a]).sort((x, y) => y[0] - x[0])[0];
  const g = variants(given)[0], typo = accept.some(a => variants(a).some(v => distance(v, g) <= 2 && v.split(' ').length === g.split(' ').length && v.split(' ').every((w, i) => w === g.split(' ')[i] || (w.length >= 6 && distance(w, g.split(' ')[i]) <= 1 && !w.startsWith(g.split(' ')[i])))));
  if (typo) return { score: .5, state: 'close', note: 'The grammar is right. Check your spelling.' };
  if (best[0] >= .8 && (!from || best[0] > similarity(given, from))) return { score: .5, state: 'close', note: 'Almost right. Compare your sentence with the answer.' };
  return { score: 0, state: 'wrong' };
}

// Frequent errors, with the advice a teacher would give.
const ERRORS = [
  [/\bi am agree\b|\bi'm agree\b/i, 'Say “I agree”, without am.'],
  [/\bpeople is\b|\bpeople was\b|\bpeople has\b/i, 'People is plural: people are, people were, people have.'],
  [/\b(he|she|it) (don't|have|do|go|want|like|need|work|live|say|think|know|make)\b(?! to be)/i, 'With he, she and it, the present simple needs -s: she works, he has, it doesn’t.', /\b(can|will|would|should|could|must|might|may|did|does|do|let|make|made|see|saw|help|helped|if|that) (he|she|it) /i],
  [/\b(didn't|did not|doesn't|does not|don't) (went|saw|had|was|were|made|came|told|said|took|got|\w{2,}ed)\b/i, 'After didn’t, doesn’t and don’t, use the base verb: I didn’t go.', /\bneed\b/i],
  [/\b(can|could|will|would|should|must|might|may) to \w+/i, 'After a modal verb, do not use to: I can swim.'],
  [/\bmore (better|easier|bigger|cheaper|happier|worse|faster|older|younger|nicer)\b/i, 'Do not use more with a word that already ends in -er: better, easier.'],
  [/\bsince (one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}|many|a|some) (years?|months?|weeks?|days?|hours?)\b(?! ago)/i, 'Use for with a length of time: for five years.'],
  [/\bi have \d+ years\b(?! (of|in))|\bi have \w+ years old\b/i, 'For age, use be: I am thirty years old.'],
  [/\b(childs|childrens|womans|mans|peoples|informations|advices|furnitures|homeworks|equipments|knowledges)\b/i, 'Check the plural: children, women, men, people. Information, advice, homework and equipment have no plural.'],
  [/\bdepend(s)? of\b/i, 'Say “depend on”.'],
  [/\binterested (for|on|about)\b/i, 'Say “interested in”.'],
  [/\bmarried with\b/i, 'Say “married to”.'],
  [/\bexplain me\b|\bsuggest me\b/i, 'Say “explain it to me” or “suggest something to me”.'],
  [/\b(i|we|they|he|she) born\b/i, 'Say “I was born”.'],
  [/\bdiscuss about\b/i, 'Discuss takes no preposition: discuss the plan.'],
  [/\bin the (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bin (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, 'Use on with days: on Monday.'],
  [/\bif (i|you|he|she|we|they|it) would (have|be|had|go)\b/i, 'Do not use would straight after if: if I had, if I were.'],
  [/\bdon't \w+ (nothing|nobody|never)\b|\bdoesn't \w+ (nothing|nobody|never)\b/i, 'Use only one negative: I don’t know anything.'],
  [/\b(is|was|are|were) (depend|happen|belong)(s|ed)?\b/i, 'Do not add be before verbs such as depend, happen and belong.'],
  [/\bfor (learn|improve|get|find|have|make|speak)\b/i, 'To give a purpose, use to + verb: to learn, to improve.'],
  [/\bactually\b[^.!?,]{0,45}\b(now|today|these days)\b/i, 'Actually means in fact. For the present moment, use currently or now.'],
  [/\b(a) (hour|honest|university (?!)|apple|engineer|english|important|interesting|excellent|office|idea|hour|old|easy|open)\b/i, 'Use an before a vowel sound: an engineer, an hour.'],
];
export function commonErrors(text) {
  const t = String(text ?? '').replace(/[\u2018\u2019]/g, "'");
  return ERRORS.filter(([re, , not]) => re.test(t) && !(not && not.test(t))).map(([re, tip]) => ({ found: t.match(re)[0].trim(), tip }));
}
const words = s => clean(s).split(' ').filter(Boolean);
const hits = (re, s) => (String(s ?? '').replace(/[\u2018\u2019]/g, "'").match(new RegExp(re, 'gi')) || []).map(x => x.trim());

export function markFree(text, spec) {
  const n = words(text).length;
  if (!n) return { score: 0, state: 'empty', checks: [] };
  const uniq = [...new Set(words(text))].length;
  const found = hits(spec.re, text), sentences = String(text).split(/[.!?\n]+/).map(s => s.trim()).filter(Boolean);
  const neat = sentences.every(s => !/^\p{Ll}/u.test(s.replace(/^[^\p{L}]+/u, ''))) && /[.!?]["”)]?\s*$/.test(String(text).trim()) && !/\bi\b/.test(String(text).replace(/i\.e\.|i'/g, ''));
  const errs = commonErrors(text);
  const use = Math.min(1, found.length / spec.count), len = Math.min(1, n / spec.min);
  let score = (.6 * use + .25 * len + .15 * (neat ? 1 : 0)) * (len < .5 ? .6 : 1) - Math.min(.2, errs.length * .1);
  if (n > 8 && uniq / n < .35) score = Math.min(score, .3);
  score = Math.max(0, Math.round(score * 100) / 100);
  return {
    score, state: score >= .85 ? 'right' : score >= .5 ? 'close' : 'wrong', errors: errs,
    checks: [
      { ok: use >= 1, text: use >= 1 ? `You used ${spec.label}.` : `Use more ${spec.label}. I found ${found.length} of ${spec.count}.` },
      { ok: len >= 1, text: len >= 1 ? `Good length: ${n} words.` : `Write a little more: ${n} of at least ${spec.min} words.` },
      { ok: neat, text: neat ? 'Capital letters and punctuation are correct.' : 'Start each sentence with a capital letter, write I as a capital, and finish with a full stop.' },
    ],
  };
}

export const WEIGHT = { gap: 1, rewrite: 2, free: 5 };
/** Mark one set of typed answers. questions come from the lesson, keys from the answer key. */
export function markWriting(questions, keys, answers) {
  let got = 0, max = 0;
  const items = questions.map((q, i) => {
    const a = answers?.[i], k = keys?.[i] ?? {};
    let r;
    if (q.type === 'gap') {
      const parts = k.accept.map((acc, j) => markGap(Array.isArray(a) ? a[j] : a, acc.any));
      const score = parts.reduce((s, p) => s + p.score, 0) / parts.length;
      r = { score, state: score === 1 ? 'right' : parts.every(p => p.state === 'empty') ? 'empty' : score > 0 ? 'close' : 'wrong', note: parts.find(p => p.note)?.note, parts: parts.map(p => p.state), answer: k.accept.map(x => x.any[0]).join(' … ') };
    } else if (q.type === 'rewrite') r = { ...markRewrite(a, k.accept[0].any, q.from), answer: k.accept[0].any[0] };
    else r = markFree(a, q.spec);
    r.why = k.why; r.type = q.type; got += r.score * WEIGHT[q.type]; max += WEIGHT[q.type];
    return r;
  });
  return { items, percent: Math.round(100 * got / max) };
}

/** Mark the listening answers. Choices are compared by their text, so the order can change. */
export function markListening(questions, keys, answers) {
  const items = questions.map((q, i) => {
    const a = answers?.[i], k = keys?.[i] ?? {};
    const r = q.type === 'choice' ? (!a ? { score: 0, state: 'empty' } : a === k.answer ? { score: 1, state: 'right' } : { score: 0, state: 'wrong' }) : markGap(a, k.accept[0].any);
    return { ...r, type: q.type, why: k.why, answer: k.answer ?? k.accept[0].any[0] };
  });
  return { items, percent: items.length ? Math.round(100 * items.reduce((s, x) => s + x.score, 0) / items.length) : 0 };
}

const NUM = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 12: 'twelve', 20: 'twenty', 30: 'thirty', 40: 'forty' };
const spoken = s => variants(s)[0].replace(/-/g, ' ').replace(/'/g, '').split(' ').filter(Boolean).map(w => NUM[w] ?? w);
const SMALL = new Set('a an the and or but of to in on at for is are am was were be been it its he she we they i you my his her our their your that this with by as so do does did has have had not from'.split(' '));

/** Compare a spoken transcript with the text the learner read. */
export function markReading(passage, transcript, seconds) {
  const shown = passage.split(/\s+/), T = [], owner = [];
  shown.forEach((w, i) => spoken(w).forEach(x => { T.push(x); owner.push(i); }));
  const S = spoken(transcript);
  const near = (a, b) => a === b || (a.length >= 5 && b.length >= 4 && distance(a, b) <= 1);
  const hit = align(T, S, near), missedIdx = new Set(owner.filter((_, k) => !hit.has(k)));
  const accuracy = T.length ? hit.size / T.length : 0;
  const missed = [...new Set([...missedIdx].map(i => shown[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(w => w && !SMALL.has(w.toLowerCase())))];
  return { score: Math.min(missed.length ? 97 : 100, Math.round(100 * accuracy / .94)), accuracy: Math.round(100 * accuracy), missed, missedIdx: [...missedIdx], pace: pace(S.length, seconds) };
}
function pace(n, seconds) {
  const wpm = seconds > 3 ? Math.round(n / seconds * 60) : 0;
  return { wpm, tip: !wpm ? '' : wpm < 80 ? 'Your speech is slow, with long pauses. Read in groups of words, not word by word.' : wpm > 175 ? 'You speak very fast. Slow down a little and pause at commas and full stops.' : 'Your speed is comfortable to listen to.', ok: wpm >= 80 && wpm <= 175 };
}
/** Mark an open spoken answer. */
/** The speaking part is finished with two recordings, or with one typed answer. */
export const spokenDone = w => !!(w?.speaking?.typed || (w?.speaking?.reading && w?.speaking?.answer));
export function markSpoken(spec, transcript, seconds, typed) {
  const n = words(transcript).length, target = spec.words;
  if (!n) return { score: 0, checks: [], errors: [], pace: pace(0, 0), found: [] };
  const found = hits(spec.re, transcript), use = Math.min(1, found.length / spec.count), len = Math.min(1, n / target), p = pace(n, seconds), errors = commonErrors(transcript);
  const uniq = new Set(words(transcript)).size;
  let score = 45 * use + 40 * len + (p.ok || typed ? 15 : 7) * Math.min(1, len * 2) - Math.min(10, errors.length * 5);
  if (n > 12 && uniq / n < .35) score = Math.min(score, 30);
  return {
    score: Math.max(0, Math.round(score)), errors, pace: p, found: [...new Set(found.map(x => x.toLowerCase()))],
    checks: [
      { ok: use >= 1, text: use >= 1 ? `You used ${spec.label}.` : `Use more ${spec.label}. I found ${found.length} of ${spec.count}.` },
      { ok: len >= 1, text: len >= 1 ? `You gave a full answer: ${n} words.` : `Say more: ${n} of about ${target} words. Add a reason or an example.` },
      ...(p.tip ? [{ ok: p.ok, text: p.tip }] : []),
    ],
  };
}
export function grade(percent) {
  if (percent == null) return null;
  return percent >= 90 ? { letter: 'A', text: 'Excellent' } : percent >= 80 ? { letter: 'B', text: 'Very good' } : percent >= 70 ? { letter: 'C', text: 'Good' } : percent >= 60 ? { letter: 'D', text: 'Pass' } : { letter: 'E', text: 'Keep practising' };
}
/** Final result of a lesson: writing, listening and speaking count the same. A mark from the teacher replaces the automatic speaking mark. */
export function total(work) {
  const w = work?.writing?.percent ?? null, l = work?.listening?.percent ?? null, s = work?.teacher?.speaking ?? work?.speaking?.percent ?? null;
  return { writing: w, listening: l, speaking: s, percent: w == null || l == null || s == null ? null : Math.round((w + l + s) / 3) };
}
