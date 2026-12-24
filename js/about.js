// "Meet your teacher": the page that learners read, and the form where the teacher changes it.
import { learner, teacher } from './db.js';
import { esc, $, app, toast, busy, homeLink, thisPage } from './ui.js';

/** Plain text to HTML: a line with # is a heading, a line with - is a list item, *stars* make bold text. */
export function rich(text) {
  const bold = s => esc(s).replace(/\*([^*\n]+)\*/g, '<b>$1</b>'); let html = '', list = false; const end = () => { if (list) html += '</ul>'; list = false; };
  for (const l of String(text || '').split('\n').map(x => x.trim())) {
    if (/^[-•]\s+/.test(l)) { if (!list) html += '<ul>'; list = true; html += `<li>${bold(l.replace(/^[-•]\s+/, ''))}</li>`; continue; }
    end(); if (l) html += /^#+\s*/.test(l) ? `<h2>${bold(l.replace(/^#+\s*/, ''))}</h2>` : `<p>${bold(l)}</p>`;
  }
  end(); return html;
}
let kept;
export const forgetAbout = () => { kept = undefined; };
const about = async () => (kept === undefined ? (kept = await learner.page('about').catch(() => null)) : kept);
const SAFE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, photo = (a, alt) => (SAFE.test(a.photo || '') ? `<img src="${a.photo}" alt="${esc(alt)}">` : '');
const body = a => `<article class="about">${a.photo ? `<figure>${photo(a, a.alt || 'Photo of Wilhelm')}</figure>` : ''}<div><h1>${esc(a.title)}</h1>${a.line ? `<p class="lead">${esc(a.line)}</p>` : ''}${rich(a.text)}</div></article>`;

/** The card on the learner's home page. */
export async function aboutCard() { const a = await about(); return a?.show ? `<a class="teacher" href="#/teacher">${photo(a, '')}<span><strong>${esc(a.title)}</strong><small>${esc(a.line || '')}</small></span><span class="more" aria-hidden="true">Read →</span></a>` : ''; }
export async function aboutPage(header) {
  const live = thisPage(), a = await about(); live(); if (!a?.show) { location.hash = '#/'; return; }
  app().innerHTML = `${header}<main>${homeLink()}${body(a)}</main>`;
}

/** Make the picture small enough for the database, and turn it upright. */
async function shrink(file) {
  const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 720 / im.width, 1000 / im.height), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  for (const q of [.88, .75, .6]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 420000) return u; } throw new Error('too big');
}
export async function aboutTab(frame) {
  const a = (await teacher.page('about')) || { title: 'Meet your teacher', line: '', text: '', photo: '', show: false }; let pic = a.photo || '';
  frame(`<h1>About me</h1><p>Your learners read this page when they sign in. Change it whenever you like.</p>
    <p class="notice" id="state">${a.show ? 'Learners can see this page.' : 'Learners cannot see this page yet.'}</p>
    <form id="ab" novalidate><label>Title<input id="abt" value="${esc(a.title)}" maxlength="80"></label><label>One line under the title<input id="abl" value="${esc(a.line)}" maxlength="160"></label>
      <label>Photo<input type="file" id="abf" accept="image/jpeg,image/png,image/webp"></label>${pic ? '<p><button type="button" class="link" id="abd">Remove the photo</button></p>' : ''}
      <label>Text<textarea id="abx" rows="20" maxlength="8000">${esc(a.text)}</textarea></label><p class="small">Start a line with # to make a heading, and with - to make a list. Put *stars* around words to make them bold.</p>
      <label class="opt"><input type="checkbox" id="abs" ${a.show ? 'checked' : ''}> Show this page to my learners</label>
      <p class="err" role="alert"></p><p class="go"><button class="btn">Save</button></p></form><h2>How it looks</h2><div id="abp" class="look"></div>`);
  const now = () => ({ title: $('#abt').value.trim(), line: $('#abl').value.trim(), text: $('#abx').value.trim(), photo: pic, show: $('#abs').checked }), look = () => { $('#abp').innerHTML = body(now()); };
  look(); $('#ab').addEventListener('input', look); if ($('#abd')) $('#abd').onclick = e => { pic = ''; e.target.remove(); look(); };
  $('#abf').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { pic = await shrink(f); look(); } catch (x) { console.error(x); toast('This picture could not be opened. Use a JPG or PNG photo.', true); } };
  $('#ab').onsubmit = e => {
    e.preventDefault(); const d = now(), err = t => ($('#ab .err').textContent = t); err(''); if (!d.title) return err('Write a title.'); if (d.show && !d.text) return err('Write the text before you show the page.');
    busy($('#ab .btn'), 'Saving…', async () => { await teacher.savePage('about', d); forgetAbout(); $('#state').textContent = d.show ? 'Learners can see this page.' : 'Learners cannot see this page yet.'; toast(d.show ? 'Saved. Your learners can read it now.' : 'Saved. Learners cannot see it yet.'); });
  };
}
