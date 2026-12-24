// Course reports: the same facts for the learner's page and for the email at the end of the course.
import { markWriting, markListening, spokenDone, total, grade } from './marking.js';
import { advice } from './lesson.js';
import { esc, chip } from './ui.js';

export const SKILLS = { writing: 'Writing', listening: 'Listening', speaking: 'Speaking' };
export const mean = a => { a = a.filter(x => x != null); return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; };
export const started = w => !!(w && (w.first || w.heard || w.speaking));
/** Marks are worked out again from the learner's own first answers, not taken from the learner's browser. */
export function check(w, topic, key, listenKey) {
  if (!topic) return { w, t: total(w) };
  const r = w.first && key ? markWriting(topic.questions, key.items, w.first) : null, h = w.heard && listenKey ? markListening(topic.listen?.questions || [], listenKey.items, w.heard) : null;
  return { w, r, h, t: total({ ...w, writing: r && { percent: r.percent }, listening: h && { percent: h.percent } }) };
}
const PRACTISE = { writing: 'Writing: watch the video again, then use “Practise again” and write without looking at the rule.', listening: 'Listening: play each conversation twice, then once more with the text.', speaking: 'Speaking: read the text aloud every day, then answer the question for one full minute.' };

// The same advice for the last email, when the site is closed for the learner.
const AFTER = { writing: 'Writing: write five sentences about your day, three times a week, and check each verb.', listening: 'Listening: play a short English recording twice, then once more with the text.', speaking: 'Speaking: read a short text aloud every day, then talk about it for one full minute.' };

/** Everything a report needs, worked out once. */
export function gather({ student, course, works, topics, keys, listenKeys, last, extras = [] }) {
  const mine = works.filter(started), order = [...course.lessons, ...mine.filter(w => !course.lessons.some(l => l.id === w.id)).map(w => ({ id: w.id, title: topics[w.id]?.title || w.id }))];
  const rows = order.map(l => {
    const w = mine.find(x => x.id === l.id); if (!w) return { title: l.title, t: {}, tips: [], fixes: [] };
    const topic = topics[l.id], x = check(w, topic, keys[l.id], listenKeys[l.id]);
    const said = v => (Array.isArray(v) ? v.join(' … ') : v || '');
    const fixes = (x.r?.items || []).map((m, i) => (m.type !== 'free' && m.state !== 'right' ? { ask: (topic.questions[i].text || topic.questions[i].from).replace(/___/g, '…'), yours: said(w.first[i]), right: m.answer } : null)).filter(Boolean);
    const missing = Object.keys(SKILLS).filter(k => !{ writing: w.first, listening: w.heard, speaking: spokenDone(w) }[k]).map(k => SKILLS[k].toLowerCase());
    return { title: l.title, did: true, t: x.t, tips: topic ? advice(topic, w, x.r, x.h).filter(t => !last || !/^Play the listening/.test(t)).map(t => (last ? t.replace(/^Watch the video again\. Then read this rule aloud: /, 'Remember: ') : t)) : [], fixes, note: w.teacher?.note || '', missed: w.speaking?.reading?.missed || [], missing };
  });
  const done = rows.filter(r => r.did), fin = done.filter(r => r.t.percent != null), skill = Object.fromEntries(Object.keys(SKILLS).map(k => [k, mean(done.map(r => r.t[k]))]));
  const count = new Map(); done.forEach(r => r.tips.filter(t => !/^(Practise saying|Play the listening|Watch the video|Remember:)/.test(t)).forEach(t => count.set(t, (count.get(t) || 0) + 1)));
  const low = Object.keys(SKILLS).filter(k => skill[k] != null && skill[k] < 75).sort((a, b) => skill[a] - skill[b]).map(k => (last ? AFTER : PRACTISE)[k]);
  const again = fin.filter(r => r.t.percent < 70).sort((a, b) => a.t.percent - b.t.percent).slice(0, 3).map(r => `${last ? 'Review this topic' : 'Do this lesson again'}: ${r.title} (${r.t.percent}%).`);
  return {
    name: student.name || '', group: course.name, extras, rows, n: fin.length, begun: done.length, all: course.lessons.length, avg: mean(fin.map(r => r.t.percent)), skill,
    good: [...Object.keys(SKILLS).filter(k => skill[k] >= 80).map(k => `${SKILLS[k]}: ${skill[k]}%.`), ...fin.filter(r => r.t.percent >= 85).slice(0, 3).map(r => `${r.title}: ${r.t.percent}%.`)],
    grow: [...low, ...again, ...[...count].sort((a, b) => b[1] - a[1]).map(x => x[0])].slice(0, 8), words: [...new Set(done.flatMap(r => r.missed))].slice(0, 20),
  };
}
const list = (a, c = '') => `<ul class="${c}">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const p100 = v => (v == null ? '–' : v + '%');

export function pageHtml(R) {
  const g = grade(R.avg);
  return `<h1>My course report</h1><p>${esc(R.group)}. ${R.n} of ${R.all} lessons finished.</p>
    ${g ? `<div class="final">${chip(g)}<div><h2>${g.text}</h2><p>${R.avg}% on average</p></div></div>` : '<p>Your overall grade appears when you finish your first lesson.</p>'}
    ${R.extras.length ? `<h2>Extra assignments</h2>${list(R.extras.map(x => `${x.title}: ${p100(x.percent)}`))}` : ''}${R.begun ? `<dl class="bars">${Object.keys(SKILLS).map(k => `<dt>${SKILLS[k]}</dt><dd><i style="width:${R.skill[k] ?? 0}%"></i><span>${p100(R.skill[k])}</span></dd>`).join('')}</dl>
    ${R.good.length ? `<h2>What you do well</h2>${list(R.good, 'checks ok-all')}` : ''}<h2>Areas to strengthen</h2>${R.grow.length ? list(R.grow, 'tips') : '<p>Nothing special. Keep practising.</p>'}
    ${R.words.length ? `<h2>Words to practise aloud</h2><p>${R.words.map(esc).join(', ')}</p>` : ''}
    <h2>Lesson by lesson</h2>${R.rows.filter(r => r.did).map(r => `<section class="part"><h3>${esc(r.title)}: ${r.t.percent == null ? 'not finished' : r.t.percent + '%'}</h3><p class="small">Writing ${p100(r.t.writing)}, listening ${p100(r.t.listening)}, speaking ${p100(r.t.speaking)}</p>${r.note ? `<p><strong>From Wilhelm:</strong> ${esc(r.note)}</p>` : ''}${r.tips.length ? list(r.tips, 'tips') : ''}</section>`).join('')}` : R.extras.length ? '' : '<p>Do your first activity and your report starts here.</p>'}`;
}

/** The email at the end of a course. Styles are written inside, because mail programs need that. */
export function emailHtml(R, detailed, P) {
  const g = grade(R.avg), h = t => `<h2 style="font:700 19px Georgia,serif;color:#17273a;margin:28px 0 8px">${t}</h2>`, td = 'style="padding:8px 10px;border-bottom:1px solid #dfe5ea;font-size:15px"', ul = a => `<ul style="padding-left:20px;margin:6px 0">${a.map(x => `<li style="margin:5px 0">${esc(x)}</li>`).join('')}</ul>`;
  const did = R.rows.filter(r => r.did);
  return `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff;color:#17273a;font:16px/1.55 Arial,Helvetica,sans-serif"><div style="max-width:620px;margin:0 auto;padding:0 16px 32px">
<div style="background:#17273a;color:#ffffff;padding:18px 20px;border-radius:0 0 10px 10px;font:700 20px Georgia,serif">Wilhelm <span style="font:14px Arial,sans-serif">Online English Classes</span></div>
<p style="margin-top:24px">Dear ${esc(R.name.split(' ')[0] || 'learner')},</p>
${P ? `<p>Here is a report on your progress in ${esc(R.group)}.</p>${P.note ? `<p style="white-space:pre-wrap;background:#eef6f6;border-radius:8px;padding:12px 16px">${esc(P.note)}</p>` : ''}` : `<p>${R.n >= R.all ? `Congratulations on finishing every lesson of your ${esc(R.group)} course. This is your report.` : `Your ${esc(R.group)} course is now closed. This is your report on the work you did.`}</p>`}
<p style="font-size:18px">${g ? `<strong style="font:700 30px Georgia,serif;color:#0f6b6f">${R.avg}%</strong> &nbsp;Grade ${g.letter}, ${g.text.toLowerCase()}<br>` : ''}<span style="font-size:15px;color:#51606e">${R.n} of ${R.all} lessons finished</span></p>
<table role="presentation" style="border-collapse:collapse;width:100%"><tr>${Object.keys(SKILLS).map(k => `<td ${td}>${SKILLS[k]}<br><strong>${p100(R.skill[k])}</strong></td>`).join('')}</tr></table>
${R.good.length ? h('What you do well') + ul(R.good) : ''}${R.grow.length ? h('Areas to strengthen') + ul(detailed ? R.grow : R.grow.slice(0, 5)) : ''}${detailed && R.words.length ? `${h('Words to practise aloud')}<p>${R.words.map(esc).join(', ')}</p>` : ''}
${R.extras.length ? h('Extra assignments') + ul(R.extras.map(x => `${x.title}: ${p100(x.percent)}`)) : ''}${h('Your lessons')}<table style="border-collapse:collapse;width:100%"><tr>${['Lesson', 'Writing', 'Listening', 'Speaking', 'Total'].map(x => `<th align="left" ${td}>${x}</th>`).join('')}</tr>${did.map(r => `<tr><td ${td}>${esc(r.title)}</td>${Object.keys(SKILLS).map(k => `<td ${td}>${p100(r.t[k])}</td>`).join('')}<td ${td}><strong>${p100(r.t.percent)}</strong></td></tr>`).join('')}</table>
${detailed ? did.map(r => `${h(esc(r.title))}${r.note ? `<p><strong>From Wilhelm:</strong> ${esc(r.note)}</p>` : ''}${r.missing.length ? `<p>Not done: ${r.missing.join(', ')}.</p>` : ''}${r.tips.length ? ul(r.tips) : '<p>Well done. There was nothing to correct.</p>'}${r.fixes.length ? `<table style="border-collapse:collapse;width:100%"><tr>${['Question', 'You wrote', 'Correct answer'].map(x => `<th align="left" ${td}>${x}</th>`).join('')}</tr>${r.fixes.map(f => `<tr><td ${td}>${esc(f.ask)}</td><td ${td}>${esc(f.yours) || '–'}</td><td ${td}><strong>${esc(f.right)}</strong></td></tr>`).join('')}</table>` : ''}`).join('') : ''}
${P ? `<p style="margin-top:28px">Keep going. Your lessons are here: <a href="${esc(P.site)}" style="color:#0f6b6f">${esc(P.site)}</a></p>` : `<p style="margin-top:28px">Thank you for learning with me. Please keep this email. Your answers, marks, recordings, email and sign-in are now being deleted from the site, so you will not find your report there any more.</p>`}<p>Wilhelm</p></div></body></html>`;
}
export function emailText(R, P) {
  const g = grade(R.avg);
  return [`Dear ${R.name.split(' ')[0] || 'learner'},`, '', `This is your ${P ? 'progress ' : ''}report for ${R.group}.`, ...(P?.note ? ['', P.note, ''] : []), `${R.n} of ${R.all} lessons finished.${g ? ` Average ${R.avg}%, grade ${g.letter}.` : ''}`, ...Object.keys(SKILLS).map(k => `${SKILLS[k]}: ${p100(R.skill[k])}`), '', ...(R.grow.length ? ['Areas to strengthen:', ...R.grow.map(x => '- ' + x), ''] : []), ...(R.extras.length ? ['Extra assignments:', ...R.extras.map(x => `- ${x.title}: ${p100(x.percent)}`), ''] : []), 'Lessons:', ...R.rows.filter(r => r.did).map(r => `- ${r.title}: ${p100(r.t.percent)}`), '', P ? `Your lessons are here: ${P.site}` : 'Please keep this email. Your data is now being deleted from the site, so you will not find your report there any more.', '', 'Wilhelm'].join('\n');
}

/** A short letter by email: approved, not approved, or removed from the class. */
export function letter(name, paras, link) {
  const hi = `Dear ${name.split(' ')[0] || 'learner'},`;
  return { text: [hi, '', ...paras.flatMap(p => [p, '']), ...(link ? [`Open the site: ${link}`, ''] : []), 'Wilhelm', 'Wilhelm Online English Classes'].join('\n'),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff;color:#17273a;font:16px/1.55 Arial,Helvetica,sans-serif"><div style="max-width:620px;margin:0 auto;padding:0 16px 32px"><div style="background:#17273a;color:#ffffff;padding:18px 20px;border-radius:0 0 10px 10px;font:700 20px Georgia,serif">Wilhelm <span style="font:14px Arial,sans-serif">Online English Classes</span></div><p style="margin-top:24px">${esc(hi)}</p>${paras.map(p => `<p>${esc(p)}</p>`).join('')}${link ? `<p style="margin:24px 0"><a href="${esc(link)}" style="background:#0e6f79;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700">Open the site</a></p>` : ''}<p>Wilhelm</p></div></body></html>` };
}
