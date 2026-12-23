// What each learner agrees to. Nothing is chosen for them, and every choice can be changed later.
import { learner } from './db.js';
import { TEACHER_EMAIL } from './config.js';
import { esc, $, $$, app, toast, busy, twoStep, day, brand, thisPage } from './ui.js';

export const VERSION = 2; // raise this when the text below changes in meaning: everybody is asked again
export const NONE = { basic: false, mic: false, keep: false };
export const choicesOf = p => (p?.consent?.v === VERSION ? { ...NONE, ...p.consent } : { ...NONE });

const ASK = [
  ['mic', 'May this site use my microphone to mark my speaking?',
    'Your speech is turned into text and marked inside your own device. Your voice is never sent to a speech or AI service, and it is never used for training. The site saves the text and your mark. The first time, your device downloads the speech marker (about 65 MB, so use Wi-Fi).',
    'Yes, use my microphone', 'No, I will type my answers'],
  ['keep', 'May the site keep my voice recordings, so that Wilhelm can listen?',
    'Only you and Wilhelm can play them. They are used for nothing else, and they are deleted when your course is completed. If you say no, the sound is thrown away as soon as it is marked.',
    'Yes, keep my recordings', 'No, do not keep my voice'],
];

export const consentLine = c => `${c.mic ? 'Microphone: yes, marked on their own device' : 'Microphone: no, types the answers'}. ${c.keep ? 'Recordings: kept for you' : 'Recordings: not kept'}.`;

export async function choicesPage({ email, profile, header, first, done }) {
  const now = choicesOf(profile), asks = ASK, had = !!profile.consent?.keep, live = thisPage();
  live(); app().innerHTML = `${header}<main class="narrow choices"><h1>${first ? 'Before you start' : 'My choices'}</h1>
    <p>${first ? `Your voice and your answers belong to you. Nothing is used for training. <strong>You can say no to both voice questions and still do all the lessons.</strong>` : `Change your mind at any time. You last chose on ${day(profile.consent?.at) || 'your first visit'}.`}</p>
    <form id="c" novalidate>
      <fieldset class="ask1"><legend>To use the site</legend><p>The site saves your name, your email, your answers and your marks, so that you get your result and Wilhelm can help you. Wilhelm keeps the marks in his private Google Sheet. When he completes your course, your report is sent to your email and your data is deleted from the site. <a href="#/privacy">Read the full privacy notice</a>.</p>
        <label class="opt"><input type="checkbox" name="basic" ${now.basic ? 'checked disabled' : ''}> I am 18 or older, and I agree to this.</label></fieldset>
      ${asks.map(([k, q, text, yes, no]) => `<fieldset class="ask1" data-k="${k}"><legend>${q}</legend><p>${text}</p>
        <label class="opt"><input type="radio" name="${k}" value="yes" ${now.basic && now[k] ? 'checked' : ''}> ${yes}</label>
        <label class="opt"><input type="radio" name="${k}" value="no" ${now.basic && !now[k] ? 'checked' : ''}> ${no}</label></fieldset>`).join('')}
      <p class="err" role="alert"></p><p class="go"><button class="btn">${first ? 'Save my choices and start' : 'Save my choices'}</button>${first ? '' : ' <a class="btn ghost" href="#/">Back to assignments</a>'}</p></form>
    ${first ? '' : `<h2>My recordings</h2><p>Delete every voice recording that the site has kept. Your marks stay.</p><p><button class="btn ghost" id="wipe">Delete my recordings</button></p><h2>My other information</h2><p>To see, correct or delete everything about you, write to Wilhelm: <a href="mailto:${TEACHER_EMAIL}">${TEACHER_EMAIL}</a>.</p>`}</main>`;
  const form = $('#c'), val = k => form.querySelector(`[name=${k}]:checked`)?.value;
  const sync = () => {
    const noMic = val('mic') === 'no', box = $('[data-k=keep]'); $$('input', box).forEach(i => (i.disabled = noMic)); box.classList.toggle('dim', noMic);
    if (noMic) form.querySelector('[name=keep][value=no]').checked = true;
  };
  form.addEventListener('change', sync); sync();
  form.addEventListener('submit', e => {
    e.preventDefault(); const err = t => { $('.err').textContent = t; }; err('');
    if (!form.basic.checked) return err('This site is for adults. Tick the first box to continue, or sign out.');
    if (asks.some(([k]) => !val(k))) return err('Please answer every question. “No” is always fine.');
    const c = { basic: true, mic: val('mic') === 'yes', keep: val('mic') === 'yes' && val('keep') === 'yes', v: VERSION };
    busy($('#c .btn'), 'Saving…', async () => {
      await learner.consent(email, c);
      if (had && !c.keep) await learner.wipeAudio(email); // a "no" also removes what was kept before
      toast(had && !c.keep ? 'Saved. Your old recordings are deleted.' : 'Your choices are saved.'); done(c);
    });
  });
  const w = $('#wipe'); if (w) twoStep(w, 'Delete them all?', async () => { const n = await learner.wipeAudio(email); toast(n ? 'Your recordings are deleted.' : 'There were no recordings.'); });
}

export function privacyPage(header) {
  app().innerHTML = `${header || `<header class="top">${brand}</header>`}<main class="lesson privacy"><p class="crumb"><a href="#/">Back</a></p><h1>Privacy notice</h1>
    <p>Wilhelm Osabutey runs Wilhelm Online English Classes and decides how your information is used. Questions, corrections and deletion: <a href="mailto:${TEACHER_EMAIL}">${TEACHER_EMAIL}</a>.</p>
    <h2>What the site saves</h2><ul><li><strong>Always:</strong> your name, email, group, answers, marks, notes from Wilhelm, last visit and your choices. This is needed to run your class.</li><li><strong>Text of your speaking:</strong> only if you say yes to the microphone, or type your answer.</li><li><strong>Voice recordings:</strong> only if you say yes to keeping them.</li></ul>
    <p>The reason is always the same: to mark your work, show you your results and help Wilhelm teach you. The legal basis is your consent.</p>
    <h2>Your voice</h2><p>Your voice is turned into text inside your own device. It is not sent to Google, Apple or any other speech or AI service. It is never used to train anything, and nobody makes a voice profile of you. If you say yes to keeping recordings, they are saved in the class database, where only you and Wilhelm can play them.</p>
    <h2>Your marks</h2><p>Marks are worked out automatically by fixed rules in this site, not by an AI service. Marks can be wrong. Write to Wilhelm and he can check your work and change your speaking mark.</p>
    <h2>Who can see your information</h2><p>You and Wilhelm. Other learners cannot. It is not sold, not used for advertising and not used for training.</p>
    <p>These companies carry or store it for the site:</p><ul><li><strong>Google Firebase</strong>, in the United States: sign-in, answers, marks and recordings.</li><li><strong>Google Sheets</strong>, in Wilhelm’s private account: names, emails and marks. No answers and no recordings.</li><li><strong>Gmail</strong>, Wilhelm’s account: sends your report when your course is completed.</li></ul>
    <p>These companies deliver parts of the site. They receive your internet address, as with any website, but not your answers or your voice: <strong>GitHub</strong> (the pages), <strong>jsDelivr</strong> and <strong>Hugging Face</strong> (the speech marker, only if you say yes to the microphone), and <strong>YouTube</strong> (the lesson video, only when you press play).</p>
    <h2>How long it is kept</h2><p>Until Wilhelm completes your course, removes you, or you ask for it to be deleted. Then your answers, marks, recordings, choices, email and sign-in are deleted from the site, and your rows leave the current Google Sheet. Copies can remain for a time in Google’s own backups and in the older versions of the Sheet, and the report stays in your inbox and in Wilhelm’s sent mail until it is deleted there.</p>
    <p>The site keeps unfinished answers in your browser, on your device, until you hand them in.</p>
    <h2>Your rights</h2><p>You can see your information and your reports, correct them, ask for a copy, ask for everything to be deleted, and take back any consent under “My choices”. Saying no never lowers your grade. You can also complain to the data protection office in your country. In Uganda this is the Personal Data Protection Office, <a href="https://www.pdpo.go.ug" rel="noopener">pdpo.go.ug</a>.</p>
    <h2>Age</h2><p>This site is for adults of 18 or older.</p>
    <p class="small">Version ${VERSION}, December 2026.</p></main>`;
}
