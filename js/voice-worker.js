// Turns speech into text on the learner's own device (Whisper, open source).
// The voice is never uploaded: this file only downloads the model, once, and then works by itself.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
env.allowLocalModels = false;
const MODEL = 'onnx-community/whisper-tiny.en', REVISION = '794207fec2761281fe63a23a94b7e9f53a4efbc1';
const seen = {};
let ready;
const load = () => (ready ??= pipeline('automatic-speech-recognition', MODEL, {
  device: 'wasm', dtype: 'q8', revision: REVISION,
  progress_callback: p => { if (p.status !== 'progress' || !p.total) return; seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); postMessage({ progress: v.reduce((s, x) => s + x[0], 0) / Math.max(41e6, v.reduce((s, x) => s + x[1], 0)) }); },
}).catch(e => { ready = null; throw e; }));

let line = Promise.resolve();
onmessage = ({ data: { id, pcm } }) => {
  line = line.then(async () => {
    try { const hear = await load(); if (!pcm) return postMessage({ id, text: '' }); const r = await hear(pcm); postMessage({ id, text: r.text || '' }); }
    catch (e) { postMessage({ id, error: String(e?.message || e) }); }
  });
};
