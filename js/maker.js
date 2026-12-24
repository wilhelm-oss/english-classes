// Makes questions from a text. It runs in the teacher's browser, without any AI service. The teacher checks the questions before sending them.
const STOP = new Set('about above after again against almost along already also although always another around because been before being below between both came come could does doing done down during each either else enough even ever every from give goes going gone have having here hers herself himself into itself just like made make many might more most much must myself neither never next none only other others ours over quite rather really same shall should since some something still such than that their theirs them themselves then there therefore these they this those though through thus together under until upon very want were what whatever when where whether which while whose will with within without would your yours yourself mister'.split(' '));
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function sentences(text) {
  const lines = String(text).replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').split('\n').map(l => l.trim()), long = Math.max(...lines.map(l => l.length), 1); let out = '', prev = '';
  for (const l of lines) {
    if (!l) { out += '\n'; prev = ''; continue; }
    const wraps = prev && !/[.!?:]["”’)]?$/.test(prev) && (/^[\p{Ll}(“"‘]/u.test(l) || prev.length > long * .6);
    out = /\p{L}-$/u.test(prev) && /^\p{Ll}/u.test(l) ? out.slice(0, -1) + l : out + (out && !out.endsWith('\n') ? (wraps || /[.!?]["”’)]?$/.test(prev) ? ' ' : '\n') : '') + l; prev = l;
  }
  const seen = new Set();
  return out.split('\n').flatMap(b => b.split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\d])/u)).map(s => s.replace(/^(\d+[.)]|[-•*–]|[a-z][.)])\s+/i, '').trim()).filter(s => {
    const n = s.split(' ').length, ok = n >= 7 && n <= 28 && /^["“‘]?\p{Lu}/u.test(s) && /[.!]["”’)]?$/.test(s) && !/_{2,}|\.{3}|…|https?:|www\.|@|[=|<>{}[\]]/.test(s) && (s.match(/\d/g) || []).length < 9 && !/(Mr|Mrs|Ms|Dr|e\.g|i\.e)\.$/.test(s) && !seen.has(s); seen.add(s); return ok;
  });
}
const kind = w => (/(ing|ed|ly|tion|sion|ment|ness|ity|ous|ful|able|ible|est|er|s)$/.exec(w)?.[1] || '-');
const pick = s => [...s.matchAll(/(?<![\p{L}'’-])\p{Ll}{4,14}(?![\p{L}'’-])/gu)].map(m => m[0]).filter((w, _, a) => !STOP.has(w) && a.filter(x => x === w).length === 1);
/** `n` questions, spread over the whole text: most with a choice of four words, some to type. */
export function makeQuestions(text, n = 8) {
  const S = sentences(text), all = [...new Set(S.flatMap(pick))], used = new Set(), out = [];
  if (!S.length) return [];
  const size = S.length / Math.min(n, S.length), order = []; for (let i = 0; i < Math.min(n, S.length); i++) order.push(S.slice(Math.floor(i * size), Math.max(Math.floor(i * size) + 1, Math.floor((i + 1) * size))));
  for (const group of order) {
    for (const s of mix(group)) {
      const c = mix(pick(s).filter(w => !used.has(w))).sort((a, b) => Math.min(b.length, 9) - Math.min(a.length, 9)), w = c[Math.floor(Math.random() * Math.min(3, c.length))]; if (!w) continue;
      used.add(w); const gap = s.replace(new RegExp(`(?<![\\p{L}'’-])${w}(?![\\p{L}'’-])`, 'u'), '___'), why = `The whole sentence is: “${s}”`;
      const near = mix(all.filter(x => x !== w && !s.includes(x) && x.slice(0, 5) !== w.slice(0, 5))).sort((a, b) => (kind(b) === kind(w)) - (kind(a) === kind(w)) || Math.abs(a.length - w.length) - Math.abs(b.length - w.length)).slice(0, 3);
      if (near.length < 3 || out.length % 4 === 3) out.push({ type: 'gap', text: `${gap} (starts with “${w[0]}”)`, answers: w, why });
      else out.push({ type: 'choice', text: `Choose the missing word: ${gap}`, options: mix([w, ...near]), answer: w, why });
      break;
    }
  }
  return out;
}
