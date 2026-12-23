// The teacher's own Google Sheet, the report email, and the deletion of a learner's sign-in. All free Google services.
import { teacher, googleKey, SCOPE, project } from './db.js';

async function call(key, url, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + key, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  const j = await r.json().catch(() => ({})); if (r.ok) return j;
  console.error(url.split('?')[0], r.status, j.error?.message);
  const why = JSON.stringify(j.error || ''); throw { code: r.status === 404 ? 'google/gone' : /SERVICE_DISABLED|accessNotConfigured|has not been used/.test(why) ? 'google/off' : r.status === 429 || /ateLimit|uotaExceeded|imitExceeded/.test(why) ? 'google/limit' : `google/${r.status}`, message: j.error?.message };
}
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
export const sheetUrl = id => `https://docs.google.com/spreadsheets/d/${id}/edit`;
const tab = t => t.replace(/[\[\]*?:/\\']/g, ' ').slice(0, 90);

/** Write tables ({title, rows}) to the teacher's Google Sheet. The first time it makes the Sheet; later it updates the same one. */
export async function fillSheet(key, tables) {
  let id = (await teacher.setting('sheet'))?.fileId, file;
  if (id) try { file = await call(key, `${API}/${id}?fields=spreadsheetId,sheets.properties(sheetId,title)`); } catch (e) { if (e.code !== 'google/gone') throw e; }
  if (!file) { file = await call(key, API, { properties: { title: 'Wilhelm Online English Classes: results' }, sheets: tables.map(t => ({ properties: { title: tab(t.title) } })) }); id = file.spreadsheetId; await teacher.saveSetting('sheet', { fileId: id }); }
  const have = new Map(file.sheets.map(s => [s.properties.title, s.properties.sheetId])), add = tables.filter(t => !have.has(tab(t.title)));
  if (add.length) for (const r of (await call(key, `${API}/${id}:batchUpdate`, { requests: add.map(t => ({ addSheet: { properties: { title: tab(t.title) } } })) })).replies) have.set(r.addSheet.properties.title, r.addSheet.properties.sheetId);
  // Clear first, so that a learner who has left does not stay in the Sheet.
  await call(key, `${API}/${id}/values:batchClear`, { ranges: tables.map(t => `'${tab(t.title)}'`) });
  await call(key, `${API}/${id}/values:batchUpdate`, { valueInputOption: 'RAW', data: tables.map(t => ({ range: `'${tab(t.title)}'!A1`, values: t.rows.map(r => r.map(v => v ?? '')) })) });
  await call(key, `${API}/${id}:batchUpdate`, { requests: tables.flatMap(t => { const sheetId = have.get(tab(t.title)), n = t.rows[0].length; return [
    { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
    { repeatCell: { range: { sheetId, endRowIndex: 1, endColumnIndex: n }, cell: { userEnteredFormat: { backgroundColorStyle: { rgbColor: { red: .09, green: .153, blue: .227 } }, textFormat: { bold: true, foregroundColorStyle: { rgbColor: { red: 1, green: 1, blue: 1 } } }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE' } }, fields: 'userEnteredFormat(backgroundColorStyle,textFormat,wrapStrategy,verticalAlignment)' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 2 }, properties: { pixelSize: 210 }, fields: 'pixelSize' } },
    ...(n > 2 ? [{ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: n }, properties: { pixelSize: 115 }, fields: 'pixelSize' } }] : []),
  ]; }) });
  return id;
}

const b64 = s => { let o = ''; for (const b of new TextEncoder().encode(s)) o += String.fromCharCode(b); return btoa(o); };
const lines = s => b64(s).replace(/.{76}/g, '$&\r\n');
export async function sendMail(key, to, subject, text, html) {
  const cut = 'part_' + crypto.randomUUID().replace(/-/g, '');
  const raw = [`To: ${to.replace(/[\r\n,]/g, '')}`, `Subject: =?UTF-8?B?${b64(subject)}?=`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${cut}"`, '',
    `--${cut}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lines(text), `--${cut}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lines(html), `--${cut}--`].join('\r\n');
  try { await call(key, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { raw: btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }); }
  catch (e) { throw ['google/off', 'google/limit'].includes(e.code) ? e : { ...e, code: 'google/mail' }; }
}
/** Delete the learner's sign-in (email and password, or the link with Google). */
export async function deleteSignIn(key, email) {
  const base = `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, r = await call(key, `${base}:lookup`, { email: [email] });
  for (const u of r.users || []) await call(key, `${base}:delete`, { localId: u.localId });
}
export { googleKey, SCOPE };
