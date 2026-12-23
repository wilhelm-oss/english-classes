// What each learner agrees to. Nothing is chosen for them, and every choice can be changed later.
import { learner, session } from './db.js';
import { esc, $, $$, app, toast, busy, twoStep, day, brand, thisPage, explain, homeLink } from './ui.js';

export const VERSION = 3; // raise this when the text below changes in meaning: everybody is asked again
export const NONE = { basic: false, mic: false, cloud: false, keep: false };
export const choicesOf = p => (p?.consent?.v === VERSION ? { ...NONE, ...p.consent } : { ...NONE });

// The page can be read in English or Spanish, so that nobody agrees to something they did not understand.
let lang = (() => { try { return localStorage.getItem('lang') || (/^es/i.test(navigator.language) ? 'es' : 'en'); } catch { return 'en'; } })();
export const language = () => lang;
export const switcher = '<p class="lang" role="group" aria-label="Language"><button type="button" class="link" data-lang="en">English</button><button type="button" class="link" data-lang="es">Español</button></p>';
export function wireLang(again) { $$('[data-lang]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.lang === lang); b.onclick = () => { lang = b.dataset.lang; try { localStorage.setItem('lang', lang); } catch { /* private window */ } again(); }; }); }

const TEXT = {
  en: {
    first: 'Before you start', later: 'My choices', lead: 'Your voice and your answers belong to you. <strong>You can say no to both voice questions and still do all the lessons.</strong>', changed: d => `Change your mind at any time. You last chose on ${d}.`,
    useT: 'To use the site', use: 'The site saves your name, your email, your answers and your marks, so that you get your result and Wilhelm can help you. He keeps the marks in his private Google Sheet and may email you a report on your progress. The data is stored by Google in the United States. When your course is completed, your last report is sent to your email and your data is deleted from the site.', full: 'Read the full privacy notice', agree: 'I am 18 or older, and I agree to this.',
    ask: [
      ['voice', 'How do you want to do the speaking activity?', 'Your mark is worked out in the same way with all three choices.', [
        ['device', 'With my voice, marked inside my own device', 'Your voice is not sent to any speech service. The first time, your device downloads the speech marker (about 65 MB, so use Wi-Fi). It takes a little longer.'],
        ['cloud', 'With my voice and the free speech service of my browser', 'It is faster and needs no download. I agree that my voice is sent to the company that makes my browser, for example Google in Chrome, Apple in Safari or Microsoft in Edge. That company handles it under its own privacy rules, and this site cannot control how long it keeps it or whether it uses it to improve its services.'],
        ['no', 'Without my voice. I will type my answers', 'The microphone is never used.']]],
      ['keep', 'May the site keep my voice recordings, so that Wilhelm can listen?', 'Only you and Wilhelm can play them. They are used for nothing else, and they are deleted when your course is completed.', [['yes', 'Yes, keep my recordings'], ['no', 'No, do not keep my voice']]]],
    saveFirst: 'Save my choices and start', save: 'Save my choices', back: 'Back to home page', adult: 'This site is for adults. Tick the first box to continue, or sign out.', every: 'Please answer both questions. “No” is always fine.',
    saved: 'Your choices are saved.', wiped: 'Saved. Your old recordings are deleted.', recT: 'My recordings', rec: 'Delete every voice recording that the site has kept. Your marks stay.', del: 'Delete my recordings', sure: 'Delete them all?', none: 'There were no recordings.', gone: 'Your recordings are deleted.', otherT: 'Delete all my data', other: 'You can leave at any time. This deletes your name, email, answers, marks, recordings, choices and sign-in from the site. To keep your results, save your course report first.', leave: 'Delete all my data', no: 'I do not accept',
    sureT: 'Delete everything?', sureText: 'Your name, email, answers, marks, recordings and sign-in are deleted from the site. This cannot be undone.', noText: 'Then you do not join the site. Your name, email and sign-in are deleted, and nothing else is saved.', pass: 'Your password, to confirm that it is you', yes: 'Yes, delete everything', cancel: 'Cancel', working: 'Deleting…', byeT: 'Your data is deleted', bye: 'Your name, email, answers, marks, recordings and sign-in are no longer on this site. You can close this page.', saving: 'Saving…',
  },
  es: {
    first: 'Antes de empezar', later: 'Mis opciones', lead: 'Su voz y sus respuestas le pertenecen. <strong>Puede decir que no a las dos preguntas sobre la voz y hacer igualmente todas las lecciones.</strong>', changed: d => `Puede cambiar de opinión cuando quiera. Su última elección fue el ${d}.`,
    useT: 'Para usar el sitio', use: 'El sitio guarda su nombre, su correo, sus respuestas y sus notas, para darle su resultado y para que Wilhelm pueda ayudarle. Él guarda las notas en su hoja privada de Google Sheets y puede enviarle por correo un informe de su progreso. Google almacena los datos en Estados Unidos. Cuando termina su curso, recibe su último informe por correo y sus datos se eliminan del sitio.', full: 'Leer el aviso de privacidad completo', agree: 'Tengo 18 años o más y estoy de acuerdo con esto.',
    ask: [
      ['voice', '¿Cómo quiere hacer la actividad oral?', 'Su nota se calcula de la misma manera con las tres opciones.', [
        ['device', 'Con mi voz, evaluada dentro de mi propio dispositivo', 'Su voz no se envía a ningún servicio de voz. La primera vez, su dispositivo descarga el evaluador (unos 65 MB; use Wi-Fi). Tarda un poco más.'],
        ['cloud', 'Con mi voz y el servicio de voz gratuito de mi navegador', 'Es más rápido y no necesita descarga. Acepto que mi voz se envíe a la empresa que hace mi navegador, por ejemplo Google en Chrome, Apple en Safari o Microsoft en Edge. Esa empresa la trata según sus propias reglas de privacidad, y este sitio no puede controlar cuánto tiempo la guarda ni si la usa para mejorar sus servicios.'],
        ['no', 'Sin mi voz. Escribiré mis respuestas', 'El micrófono no se usa nunca.']]],
      ['keep', '¿Puede el sitio guardar mis grabaciones de voz para que Wilhelm las escuche?', 'Solo usted y Wilhelm pueden escucharlas. No se usan para nada más y se eliminan cuando termina su curso.', [['yes', 'Sí, guardar mis grabaciones'], ['no', 'No, no guardar mi voz']]]],
    saveFirst: 'Guardar mis opciones y empezar', save: 'Guardar mis opciones', back: 'Volver a la página de inicio', adult: 'Este sitio es para personas adultas. Marque la primera casilla para continuar, o cierre la sesión.', every: 'Responda las dos preguntas, por favor. “No” siempre está bien.',
    saved: 'Sus opciones están guardadas.', wiped: 'Guardado. Sus grabaciones anteriores se eliminaron.', recT: 'Mis grabaciones', rec: 'Elimine todas las grabaciones de voz que el sitio ha guardado. Sus notas se mantienen.', del: 'Eliminar mis grabaciones', sure: '¿Eliminar todas?', none: 'No había grabaciones.', gone: 'Sus grabaciones se eliminaron.', otherT: 'Eliminar todos mis datos', other: 'Puede irse cuando quiera. Esto elimina del sitio su nombre, correo, respuestas, notas, grabaciones, opciones e inicio de sesión. Si quiere conservar sus resultados, guarde antes el informe de su curso.', leave: 'Eliminar todos mis datos', no: 'No acepto',
    sureT: '¿Eliminar todo?', sureText: 'Se eliminan del sitio su nombre, correo, respuestas, notas, grabaciones e inicio de sesión. No se puede deshacer.', noText: 'Entonces no se une al sitio. Se eliminan su nombre, su correo y su inicio de sesión, y no se guarda nada más.', pass: 'Su contraseña, para confirmar que es usted', yes: 'Sí, eliminar todo', cancel: 'Cancelar', working: 'Eliminando…', byeT: 'Sus datos se eliminaron', bye: 'Su nombre, correo, respuestas, notas, grabaciones e inicio de sesión ya no están en este sitio. Puede cerrar esta página.', saving: 'Guardando…',
  },
};

export const consentLine = c => `Speaking: ${!c.mic ? 'types the answers, no microphone' : c.cloud ? 'voice, with the browser’s speech service' : 'voice, marked on their own device'}. ${c.keep ? 'Recordings: kept for you' : 'Recordings: not kept'}.`;

export async function choicesPage(o) {
  const { email, profile, header, first, done } = o, now = choicesOf(profile), had = !!profile.consent?.keep, live = thisPage(), T = TEXT[lang];
  const picked = { voice: !now.basic ? '' : !now.mic ? 'no' : now.cloud ? 'cloud' : 'device', keep: !now.basic ? '' : now.keep ? 'yes' : 'no' };
  live(); app().innerHTML = `${header}<main class="narrow choices" lang="${lang}">${first ? '' : homeLink(lang === 'es')}${switcher}<h1>${first ? T.first : T.later}</h1>
    <p>${first ? T.lead : T.changed(day(profile.consent?.at) || '–')}</p>
    <form id="c" novalidate>
      <fieldset class="ask1"><legend>${T.useT}</legend><p>${T.use} <a href="#/privacy">${T.full}</a>.</p>
        <label class="opt"><input type="checkbox" name="basic" ${now.basic ? 'checked disabled' : ''}> ${T.agree}</label></fieldset>
      ${T.ask.map(([k, q, text, opts]) => `<fieldset class="ask1" data-k="${k}"><legend>${q}</legend><p>${text}</p>${opts.map(([v, name, more]) => `<label class="opt"><input type="radio" name="${k}" value="${v}" ${picked[k] === v ? 'checked' : ''}><span>${name}${more ? `<small>${more}</small>` : ''}</span></label>`).join('')}</fieldset>`).join('')}
      <p class="err" role="alert"></p><p class="go"><button class="btn">${first ? T.saveFirst : T.save}</button>${first ? ` <button type="button" class="btn ghost" id="leave">${T.no}</button>` : ` <a class="btn ghost" href="#/">${T.back}</a>`}</p></form>
    ${first ? '' : `<h2>${T.recT}</h2><p>${T.rec}</p><p><button class="btn ghost" id="wipe">${T.del}</button></p><h2>${T.otherT}</h2><p>${T.other} <a href="#/report">${lang === 'es' ? 'Ver mi informe' : 'See my report'}</a>.</p><p><button class="btn ghost" id="leave">${T.leave}</button></p>`}</main>`;
  const form = $('#c'), val = k => form.querySelector(`[name=${k}]:checked`)?.value;
  wireLang(() => { const keep = { basic: form.basic.checked, voice: val('voice'), keep: val('keep') }; choicesPage(o).then(() => { const f = $('#c'); if (!f.basic.disabled) f.basic.checked = keep.basic; for (const k of ['voice', 'keep']) if (keep[k]) f.querySelector(`[name=${k}][value=${keep[k]}]`).checked = true; f.dispatchEvent(new Event('change')); }); });
  const sync = () => {
    const noMic = val('voice') === 'no', box = $('[data-k=keep]'); $$('input', box).forEach(i => (i.disabled = noMic)); box.classList.toggle('dim', noMic);
    if (noMic) form.querySelector('[name=keep][value=no]').checked = true;
  };
  form.addEventListener('change', sync); sync();
  form.addEventListener('submit', e => {
    e.preventDefault(); const err = t => { $('.err').textContent = t; }; err('');
    if (!form.basic.checked) return err(T.adult);
    if (!val('voice') || !val('keep')) return err(T.every);
    const mic = val('voice') !== 'no', c = { basic: true, mic, cloud: val('voice') === 'cloud', keep: mic && val('keep') === 'yes', lang, v: VERSION };
    busy($('#c .btn'), T.saving, async () => {
      await learner.consent(email, c);
      if (had && !c.keep) await learner.wipeAudio(email); // a "no" also removes what was kept before
      toast(had && !c.keep ? T.wiped : T.saved); done(c);
    });
  });
  $('#leave').onclick = () => leaving(email, first);
  const w = $('#wipe'); if (w) twoStep(w, T.sure, async () => { const n = await learner.wipeAudio(email); toast(n ? T.gone : T.none); });
}

/** The learner leaves: everything about them is deleted by themselves, without asking anybody. */
export function leaving(email, first) {
  const T = TEXT[lang], pw = session.needsPassword(), box = document.createElement('dialog'); box.className = 'ask'; box.lang = lang;
  box.innerHTML = `<form method="dialog"><h2>${T.sureT}</h2><p>${first ? T.noText : T.sureText}</p>${pw ? `<label>${T.pass}<input type="password" id="pw" autocomplete="current-password"></label>` : ''}<p class="err" role="alert"></p><p class="go"><button type="button" class="btn danger" id="yes">${T.yes}</button> <button class="btn ghost" id="no">${T.cancel}</button></p></form>`;
  document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove());
  let working = false; box.addEventListener('cancel', e => working && e.preventDefault());
  $('#yes', box).onclick = async e => {
    const b = e.target; $('.err', box).textContent = ''; working = b.disabled = $('#no', box).disabled = true; b.textContent = T.working;
    try {
      await session.prove($('#pw', box)?.value); await learner.leave(email); session.quiet = true; await session.erase();
      try { Object.keys(localStorage).filter(k => k.startsWith('draft:') || k === 'join' || k === 'quotes' || k === 'words').forEach(k => localStorage.removeItem(k)); } catch { /* private window */ }
      box.close(); app().innerHTML = `<header class="top">${brand}</header><main class="narrow" lang="${lang}"><h1>${T.byeT}</h1><p>${T.bye}</p></main>`;
    } catch (x) { console.error(x); working = b.disabled = $('#no', box).disabled = false; b.textContent = T.yes; $('.err', box).textContent = explain(x); }
  };
}

const NOTICE = {
  en: `<h1>Privacy notice</h1>
    <p>Wilhelm Osabutey, in Kampala, Uganda, runs Wilhelm Online English Classes and is responsible for your information.</p>
    <h2>What the site saves</h2><ul><li><strong>Always:</strong> your name, email, group, answers, marks, notes from Wilhelm, last visit and your choices. This is needed to run your class.</li><li><strong>Text of your speaking:</strong> what you say in the activity, as text, or the answer you type.</li><li><strong>Voice recordings:</strong> only if you say yes to keeping them.</li></ul>
    <p>The purpose is to mark your work, show you your results, email you reports on your progress and help Wilhelm teach you. The legal basis is your consent. You can take it back at any time.</p>
    <h2>Your voice</h2><p>You choose one of three ways:</p><ul><li><strong>Inside your own device:</strong> your voice is turned into text on your phone or computer and is not sent to any speech service.</li><li><strong>The speech service of your browser:</strong> only if you agree, your voice is sent to the company that makes your browser, for example Google, Apple or Microsoft. It handles your voice under its own privacy rules, possibly in another country. This site cannot control how long it keeps your voice or whether it uses it to improve its services.</li><li><strong>Without your voice:</strong> you type your answers.</li></ul><p>This site itself never uses your voice to identify you or to train anything.</p>
    <h2>Your marks</h2><p>Marks are worked out automatically by fixed rules in this site. They can be wrong. If you think a mark is wrong, tell Wilhelm in class.</p>
    <h2>Who can see your information</h2><p>You and Wilhelm. Other learners cannot. It is not sold and not used for advertising.</p>
    <p>These companies store or carry it for the site:</p><ul><li><strong>Google Firebase</strong>, in the United States: sign-in, answers, marks and recordings.</li><li><strong>Google Sheets</strong>, in Wilhelm’s private account: names, emails and marks. No answers and no recordings.</li><li><strong>Gmail</strong>, Wilhelm’s account: sends your reports.</li></ul>
    <p>Your information therefore leaves your country. The laws of the United States and Uganda may protect it differently from the laws where you live.</p>
    <p>These companies deliver parts of the site. They receive your internet address, as with any website, but not your answers or your voice: <strong>GitHub</strong> (the pages), <strong>jsDelivr</strong> and <strong>Hugging Face</strong> (the speech marker, only if your voice is marked on your device), and <strong>YouTube</strong> (the lesson video, only when you press play).</p>
    <h2>How long it is kept</h2><p>Until your course is completed or you delete it yourself. When your course is completed, a report with all your results is sent to your email. Then your answers, marks, recordings, choices, email and sign-in are deleted from the site, and your rows leave the Google Sheet when it is next updated. Copies can remain for a time in Google’s own backups and in older versions of the Sheet. Reports that were emailed stay in your inbox and in Wilhelm’s sent mail until they are deleted there.</p>
    <p>The site keeps unfinished answers, your language, the encouraging lines you have seen and the vocabulary you have finished in your own browser.</p>
    <h2>Asking to join</h2><p>If you ask to join with a link, Wilhelm sees your name and email and decides. You get his decision by email. If he does not approve your request, your name, email and sign-in are deleted.</p>
    <h2>Your decision</h2><p>You accept or you do not accept. Both are fine.</p><ul><li><strong>If you do not accept,</strong> press “I do not accept”. Your name, email and sign-in are deleted and nothing else is saved.</li><li><strong>If you accept and later change your mind,</strong> open “My choices”. You can change your voice choices, delete your recordings, or delete all your data yourself, straight away and free.</li><li><strong>To see your information or keep a copy,</strong> open “My course report” and save it.</li></ul><p>Saying no to the voice questions never lowers your grade.</p>
    <h2>Wherever you live</h2><p>The same rules protect every learner in every country: nothing that needs your consent happens before you say yes, and you can delete your data yourself at any time.</p>
    <h2>If you are in Chile</h2><p>Chilean law on personal data protects you (Law 19.628, which Law 21.719 replaces with stronger rules from 15 October 2027). From that date you can also complain to the Agencia de Protección de Datos Personales. Before it, you can go to the courts.</p>
    <h2>If you are in Mexico</h2><p>The Ley Federal de Protección de Datos Personales en Posesión de los Particulares protects you. You have rights of access, rectification, cancellation and objection (ARCO). The buttons described above let you see, save and delete your data yourself. If you are not satisfied, you can go to the Secretaría Anticorrupción y Buen Gobierno.</p>
    <h2>If you are in another country</h2><p>You can complain to the data protection office where you live. In Uganda this is the Personal Data Protection Office, <a href="https://www.pdpo.go.ug" rel="noopener">pdpo.go.ug</a>.</p>
    <h2>Age</h2><p>This site is for adults of 18 or older.</p>`,
  es: `<h1>Aviso de privacidad</h1>
    <p>Wilhelm Osabutey, en Kampala, Uganda, dirige Wilhelm Online English Classes y es el responsable de su información.</p>
    <h2>Qué guarda el sitio</h2><ul><li><strong>Siempre:</strong> su nombre, correo, grupo, respuestas, notas, comentarios de Wilhelm, última visita y sus opciones. Es necesario para dar su clase.</li><li><strong>El texto de su actividad oral:</strong> lo que dice en la actividad, como texto, o la respuesta que escribe.</li><li><strong>Grabaciones de voz:</strong> solo si acepta que se guarden.</li></ul>
    <p>La finalidad es evaluar su trabajo, mostrarle sus resultados, enviarle por correo informes de su progreso y ayudar a Wilhelm a enseñarle. La base legal es su consentimiento. Puede retirarlo en cualquier momento.</p>
    <h2>Su voz</h2><p>Usted elige una de tres formas:</p><ul><li><strong>Dentro de su propio dispositivo:</strong> su voz se convierte en texto en su teléfono o computador y no se envía a ningún servicio de voz.</li><li><strong>El servicio de voz de su navegador:</strong> solo si usted acepta, su voz se envía a la empresa que hace su navegador, por ejemplo Google, Apple o Microsoft. Esa empresa la trata según sus propias reglas de privacidad, posiblemente en otro país. Este sitio no puede controlar cuánto tiempo guarda su voz ni si la usa para mejorar sus servicios.</li><li><strong>Sin su voz:</strong> usted escribe sus respuestas.</li></ul><p>Este sitio nunca usa su voz para identificarle ni para entrenar nada.</p>
    <h2>Sus notas</h2><p>Las notas se calculan automáticamente con reglas fijas de este sitio. Pueden contener errores. Si cree que una nota está mal, dígaselo a Wilhelm en clase.</p>
    <h2>Quién puede ver su información</h2><p>Usted y Wilhelm. Los demás alumnos no pueden. No se vende ni se usa para publicidad.</p>
    <p>Estas empresas la almacenan o la transmiten para el sitio:</p><ul><li><strong>Google Firebase</strong>, en Estados Unidos: inicio de sesión, respuestas, notas y grabaciones.</li><li><strong>Google Sheets</strong>, en la cuenta privada de Wilhelm: nombres, correos y notas. Sin respuestas ni grabaciones.</li><li><strong>Gmail</strong>, la cuenta de Wilhelm: envía sus informes.</li></ul>
    <p>Por lo tanto, su información sale de su país. Las leyes de Estados Unidos y de Uganda pueden protegerla de forma distinta a las del lugar donde usted vive.</p>
    <p>Estas empresas entregan partes del sitio. Reciben su dirección de internet, como en cualquier sitio web, pero no sus respuestas ni su voz: <strong>GitHub</strong> (las páginas), <strong>jsDelivr</strong> y <strong>Hugging Face</strong> (el evaluador de voz, solo si su voz se evalúa en su dispositivo) y <strong>YouTube</strong> (el video de la lección, solo cuando usted lo reproduce).</p>
    <h2>Cuánto tiempo se guarda</h2><p>Hasta que termine su curso o usted mismo la elimine. Cuando termina su curso, se envía a su correo un informe con todos sus resultados. Después se eliminan del sitio sus respuestas, notas, grabaciones, opciones, correo e inicio de sesión, y sus filas salen de la hoja de Google Sheets en su próxima actualización. Pueden quedar copias durante un tiempo en los respaldos de Google y en versiones anteriores de la hoja. Los informes enviados por correo quedan en su bandeja de entrada y en los enviados de Wilhelm hasta que se eliminen allí.</p>
    <p>El sitio guarda en su propio navegador las respuestas sin terminar, su idioma, las frases de ánimo que ya vio y el vocabulario que ya terminó.</p>
    <h2>Solicitud para unirse</h2><p>Si pide unirse con un enlace, Wilhelm ve su nombre y su correo y decide. Usted recibe la decisión por correo. Si no aprueba su solicitud, se eliminan su nombre, su correo y su inicio de sesión.</p>
    <h2>Su decisión</h2><p>Usted acepta o no acepta. Las dos opciones están bien.</p><ul><li><strong>Si no acepta,</strong> presione “No acepto”. Se eliminan su nombre, su correo y su inicio de sesión, y no se guarda nada más.</li><li><strong>Si acepta y después cambia de opinión,</strong> abra “My choices”. Puede cambiar sus opciones de voz, eliminar sus grabaciones o eliminar todos sus datos usted mismo, de inmediato y gratis.</li><li><strong>Para ver su información o conservar una copia,</strong> abra “My course report” y guárdelo.</li></ul><p>Decir que no a las preguntas sobre la voz nunca baja su nota.</p>
    <h2>Viva donde viva</h2><p>Las mismas reglas protegen a cada alumno en todos los países: nada que necesite su consentimiento ocurre antes de que usted diga que sí, y puede eliminar sus datos usted mismo en cualquier momento.</p>
    <h2>Si está en Chile</h2><p>Le protege la ley chilena de datos personales (Ley 19.628, que la Ley 21.719 reemplaza por reglas más estrictas desde el 15 de octubre de 2027). Desde esa fecha también podrá reclamar ante la Agencia de Protección de Datos Personales. Antes, puede acudir a los tribunales.</p>
    <h2>Si está en México</h2><p>Le protege la Ley Federal de Protección de Datos Personales en Posesión de los Particulares. Tiene derechos de acceso, rectificación, cancelación y oposición (ARCO). Los botones descritos arriba le permiten ver, guardar y eliminar sus datos usted mismo. Si no queda conforme, puede acudir a la Secretaría Anticorrupción y Buen Gobierno.</p>
    <h2>Si está en otro país</h2><p>Puede reclamar ante la autoridad de protección de datos del lugar donde vive. En Uganda es la Personal Data Protection Office, <a href="https://www.pdpo.go.ug" rel="noopener">pdpo.go.ug</a>.</p>
    <h2>Edad</h2><p>Este sitio es para personas de 18 años o más.</p>`,
};
export function privacyPage(header) {
  app().innerHTML = `${header || `<header class="top">${brand}</header>`}<main class="lesson privacy" lang="${lang}"><p class="crumb home"><a class="btn ghost sm" href="#/"><span aria-hidden="true">←</span> ${lang === 'es' ? 'Volver a la página de inicio' : 'Back to home page'}</a></p>${switcher}${NOTICE[lang]}<p class="small">${lang === 'es' ? 'Versión' : 'Version'} ${VERSION}, ${lang === 'es' ? 'diciembre de 2026' : 'December 2026'}.</p></main>`;
  wireLang(() => privacyPage(header));
}
