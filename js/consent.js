// What each learner agrees to. Nothing is chosen for them, and every choice can be changed later.
import { learner } from './db.js';
import { AI, TEACHER_EMAIL } from './config.js';
import { esc, $, $$, app, toast, busy, twoStep, day, brand, thisPage } from './ui.js';

export const VERSION = 1; // raise this when the text below changes in meaning: everybody is asked again
export const NONE = { basic: false, mic: false, keep: false, ai: false };
export const choicesOf = p => (p?.consent?.v === VERSION ? { ...NONE, ...p.consent } : { ...NONE });

const ASK = [
  ['mic', 'May this site use my microphone to mark my speaking?',
    'Your browser turns your voice into text, and the site marks the text. The browser’s maker does this part, for example Google in Chrome or Apple in Safari, so your voice may be sent to them. The site itself saves only the text.',
    'Yes, use my microphone', 'No, I will type my answers'],
  ['keep', 'May the site keep my voice recordings, so that Wilhelm can listen?',
    'Your recordings are saved in the class database. Only you and Wilhelm can play them. If you say no, no recording is made.',
    'Yes, keep my recordings', 'No, do not record my voice'],
  ['ai', 'May Google’s AI read my answers and give me extra advice?',
    'We send only the text of your written and spoken answers. We never send your voice or your email, and the site takes out your name, emails and phone numbers when it recognises them. This is a free Google service: Google may use the text to improve its products, and people at Google may read it. So do not write private things. This advice never changes your grade.',
    'Yes, give me AI advice', 'No AI, thank you'],
];

export const consentLine = c => `${c.mic ? 'Microphone: yes' : 'Microphone: no'}. ${c.keep ? 'Recordings: kept for Wilhelm' : 'Recordings: not made'}. ${c.ai ? 'AI advice: yes' : 'AI advice: no'}.`;

export async function choicesPage({ email, profile, header, first, done }) {
  const now = choicesOf(profile), asks = ASK.filter(a => a[0] !== 'ai' || AI.on), live = thisPage();
  live(); app().innerHTML = `${header}<main class="narrow choices"><h1>${first ? 'Before you start' : 'My choices'}</h1>
    <p>${first ? `Your voice and your answers belong to you. Choose what this site may do. <strong>You can say no to every question below and still do all the lessons.</strong>` : `Change your mind at any time. You last chose on ${day(profile.consent?.at) || 'your first visit'}.`}</p>
    <form id="c" novalidate>
      <fieldset class="ask1"><legend>To use the site</legend><p>The site saves your name, your email, your answers and your marks. Wilhelm can see them, and nobody else in the class can. <a href="#/privacy">Read the full privacy notice</a>.</p>
        <label class="opt"><input type="checkbox" name="basic" ${now.basic ? 'checked disabled' : ''}> I am 18 or older, and I agree to this.</label></fieldset>
      ${asks.map(([k, q, text, yes, no]) => `<fieldset class="ask1" data-k="${k}"><legend>${q}</legend><p>${text}</p>
        <label class="opt"><input type="radio" name="${k}" value="yes" ${now.basic && now[k] ? 'checked' : ''}> ${yes}</label>
        <label class="opt"><input type="radio" name="${k}" value="no" ${now.basic && !now[k] ? 'checked' : ''}> ${no}</label>
        ${k === 'ai' ? `<label class="opt region" hidden><input type="checkbox" name="region" ${now.ai ? 'checked' : ''}> I do not live in the European Economic Area, the United Kingdom or Switzerland. (Google does not allow the free service there.)</label>` : ''}</fieldset>`).join('')}
      <p class="err" role="alert"></p><p class="go"><button class="btn">${first ? 'Save my choices and start' : 'Save my choices'}</button>${first ? '' : ' <a class="btn ghost" href="#/">Back to assignments</a>'}</p></form>
    ${first ? '' : `<h2>My recordings</h2><p>Delete every voice recording that the site has kept. Your marks stay.</p><p><button class="btn ghost" id="wipe">Delete my recordings</button></p><h2>My other information</h2><p>To see, correct or delete everything about you, write to Wilhelm: <a href="mailto:${TEACHER_EMAIL}">${TEACHER_EMAIL}</a>.</p>`}</main>`;
  const form = $('#c'), val = k => form.querySelector(`[name=${k}]:checked`)?.value;
  const sync = () => {
    const noMic = val('mic') === 'no', box = $('[data-k=keep]'); $$('input', box).forEach(i => (i.disabled = noMic)); box.classList.toggle('dim', noMic);
    if (noMic) form.querySelector('[name=keep][value=no]').checked = true;
    const r = $('.region'); if (r) r.hidden = val('ai') !== 'yes';
  };
  form.addEventListener('change', sync); sync();
  form.addEventListener('submit', e => {
    e.preventDefault(); const err = t => { $('.err').textContent = t; }; err('');
    if (!form.basic.checked) return err('This site is for adults. Tick the first box to continue, or sign out.');
    if (asks.some(([k]) => !val(k))) return err('Please answer every question. “No” is always fine.');
    if (val('ai') === 'yes' && !form.region.checked) return err('To use the AI, confirm where you live, or choose “No AI”.');
    const c = { basic: true, mic: val('mic') === 'yes', keep: val('mic') === 'yes' && val('keep') === 'yes', ai: val('ai') === 'yes', v: VERSION };
    busy($('#c .btn'), 'Saving…', async () => {
      await learner.consent(email, c);
      if (now.keep && !c.keep) await learner.wipeAudio(email); // a "no" also removes what was kept before
      toast(now.keep && !c.keep ? 'Saved. Your old recordings are deleted.' : 'Your choices are saved.'); done(c);
    });
  });
  const w = $('#wipe'); if (w) twoStep(w, 'Delete them all?', async () => { const n = await learner.wipeAudio(email); toast(n ? 'Your recordings are deleted.' : 'There were no recordings.'); });
}

export function privacyPage(header) {
  app().innerHTML = `${header || `<header class="top">${brand}</header>`}<main class="lesson privacy"><p class="crumb"><a href="#/">Back</a></p><h1>Privacy notice</h1>
    <p>Wilhelm Osabutey runs Wilhelm Online English Classes and decides how your information is used. Questions, corrections and deletion: <a href="mailto:${TEACHER_EMAIL}">${TEACHER_EMAIL}</a>.</p>
    <h2>What the site saves</h2><ul><li><strong>Always:</strong> your name, email, group, answers, marks, last visit and your choices. This is needed to run your class.</li><li><strong>Text of your speaking:</strong> only if you say yes to the microphone, or type your answer.</li><li><strong>Voice recordings:</strong> only if you say yes to keeping them.</li></ul>
    <h2>Who can see it</h2><p>You and Wilhelm. Other learners cannot. The information is stored with Google Firebase in the United States, and the site is hosted by GitHub. Your information is not sold and is not used for advertising by this site.</p>
    <h2>Services that work only if you say yes</h2><ul><li><strong>Your browser’s speech service</strong> turns your voice into text. In Chrome that is Google; in Safari, Apple; in Edge, Microsoft.</li>${AI.on ? '<li><strong>Google’s free Gemini AI</strong> reads the text of your answers and gives advice. It never receives your voice or your email. Google may use the text to improve its products, and people at Google may read it. To block misuse, Google’s reCAPTCHA checks your browser when you use the AI.</li>' : ''}</ul>
    <h2>YouTube</h2><p>Each lesson has a YouTube video. When you open or play it, YouTube can receive information about your visit.</p>
    <h2>How long it is kept</h2><p>Until Wilhelm removes you from the class or you ask for it to be deleted. When he removes you, your answers, marks and recordings are deleted.</p>
    <h2>Your rights</h2><p>You can see your information, correct it, ask for it to be deleted, and change your choices at any time under “My choices”. Saying no never lowers your grade.</p>
    <p class="small">Version ${VERSION}, December 2026.</p></main>`;
}
