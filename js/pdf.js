// Opens PDF files inside the page. The reader comes from this site, not from another company.
let lib; const load = async () => { if (!lib) { lib = await import('../lib/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.mjs', import.meta.url).href; } return lib; };
const open = async bytes => (await load()).getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;

/** The words of a PDF, line by line. A scanned page has no words. */
export async function pdfText(bytes) {
  const doc = await open(bytes); let out = '';
  try { for (let i = 1; i <= Math.min(doc.numPages, 40); i++) { const t = await (await doc.getPage(i)).getTextContent(); out += t.items.map(x => (x.str ?? '') + (x.hasEOL ? '\n' : '')).join('') + '\n\n'; } return { text: out, pages: doc.numPages }; } finally { doc.loadingTask.destroy(); }
}
/** Draw the pages one after the other. A page is drawn when it comes near the screen. */
export async function pdfShow(box, bytes, name) {
  const doc = await open(bytes); box.innerHTML = '';
  const draw = async (holder, n) => {
    const page = await doc.getPage(n), w = holder.clientWidth, v = page.getViewport({ scale: 1 }), s = w / v.width * Math.min(2, devicePixelRatio || 1), view = page.getViewport({ scale: s }), c = document.createElement('canvas');
    c.width = view.width; c.height = view.height; c.setAttribute('role', 'img'); const words = (await page.getTextContent()).items.map(x => x.str).join(' ').replace(/\s+/g, ' ').trim(); c.setAttribute('aria-label', `${name}, page ${n}. ${words.slice(0, 4000)}`);
    await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: view }).promise; holder.replaceChildren(c);
  };
  const seen = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(e => { seen.unobserve(e.target); draw(e.target, +e.target.dataset.n).catch(console.error); }), { rootMargin: '600px' });
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });
  for (let n = 1; n <= doc.numPages; n++) { const d = document.createElement('div'); d.className = 'page'; d.dataset.n = n; d.style.aspectRatio = `${first.width}/${first.height}`; box.append(d); seen.observe(d); }
  return doc.numPages;
}
