// The quote on the learner's home page. It changes by itself, and the page below never jumps.
import * as Q from './quotes.js';
import { esc } from './ui.js';

const SECONDS = 9, FADE = 600;
const words = q => `<blockquote>${esc(q.text)}</blockquote><figcaption>${q.by ? `${esc(q.by)}${q.original ? `, <i>${esc(q.original)}</i>` : ''}` : '&nbsp;'}</figcaption>`;
export function quoteBox(box) {
  box.innerHTML = `<div class="turn">${words(Q.nextQuote())}</div><button type="button" class="link" id="hold">Pause</button>`;
  const turn = box.firstChild, hold = box.lastChild; let held = false, over = false, left = SECONDS, wide = 0;
  // Make the box as high as the longest quote needs.
  const fit = () => {
    if (!box.isConnected) return removeEventListener('resize', fit); if (turn.clientWidth === wide || !Q.allQuotes) return; wide = turn.clientWidth;
    const t = turn.cloneNode(); t.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${wide}px`; box.append(t); let high = 0;
    for (const q of Q.allQuotes()) { t.innerHTML = words(q); high = Math.max(high, t.offsetHeight); } t.remove(); turn.style.minHeight = high + 'px';
  };
  fit(); addEventListener('resize', fit); document.fonts?.ready.then(() => { wide = 0; fit(); });
  const next = () => { left = SECONDS; turn.classList.add('off'); setTimeout(() => { turn.innerHTML = words(Q.nextQuote()); turn.classList.remove('off'); }, FADE); };
  const clock = setInterval(() => { if (!box.isConnected) return clearInterval(clock); if (!held && !over && !document.hidden && --left <= 0) next(); }, 1000);
  hold.onclick = () => { held = !held; hold.textContent = held ? 'Play' : 'Pause'; };
  // A reader who points at the quote gets time to finish it.
  turn.onpointerenter = e => { over = e.pointerType === 'mouse'; }; turn.onpointerleave = () => { over = false; };
}
