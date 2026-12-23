// Records the learner's voice and turns it into text inside this device. The voice is never sent to a speech service.
export const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.Worker && window.WebAssembly);
export const MAX_SECONDS = 120;
// The browser's own speech service. It sends the voice to the browser's maker, so it runs only for learners who chose it.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canCloud = !!SR;
const RATE = 16000;

// ---------- the private speech marker ----------
let worker, count = 0, ready = false; const jobs = new Map(), watchers = new Set();
function ask(pcm) {
  if (!worker) {
    worker = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.progress != null) return watchers.forEach(f => f(data.progress));
      const j = jobs.get(data.id); if (!j) return; jobs.delete(data.id);
      if (data.error) j[1](new Error(data.error)); else { ready = true; j[0](data.text); }
    };
    worker.onerror = e => { const err = new Error(e.message || 'worker'); jobs.forEach(j => j[1](err)); jobs.clear(); worker.terminate(); worker = null; };
  }
  return new Promise((ok, no) => { const id = ++count; jobs.set(id, [ok, no]); worker.postMessage({ id, pcm }, pcm ? [pcm.buffer] : []); });
}
/** Download the speech marker (once; the browser keeps it). onProgress gets 0 to 1. */
export async function prepare(onProgress) { if (ready) return; watchers.add(onProgress); try { await ask(); } finally { watchers.delete(onProgress); } }

async function toText(parts, rate) {
  const n = parts.reduce((s, x) => s + x.length, 0); if (n < rate * .4) return '';
  const raw = new Float32Array(n); let at = 0, sum = 0, top = 0; for (const x of parts) { raw.set(x, at); at += x.length; }
  for (let i = 0; i < n; i++) { const v = Math.abs(raw[i]); sum += v * v; if (v > top) top = v; }
  if (Math.sqrt(sum / n) < .0025 || top < .015) return ''; // silence: the model would invent words
  const off = new OfflineAudioContext(1, Math.ceil(n * RATE / rate), RATE), buf = off.createBuffer(1, n, rate), src = off.createBufferSource();
  buf.copyToChannel(raw, 0); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0).slice();
  return (await ask(pcm)).replace(/\[[^\]]*\]|\([^)]*\)|[♪*]/g, ' ').replace(/\s+/g, ' ').trim();
}
const TAP = URL.createObjectURL(new Blob(["registerProcessor('tap',class extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice());return true}})"], { type: 'text/javascript' }));

export class Take {
  constructor({ keep, onTime, onEnd }) { Object.assign(this, { keep, onTime, onEnd }); this.chunks = []; this.held = []; this.size = 0; this.texts = []; }
  async start() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      await ctx.audioWorklet.addModule(TAP);
    } catch (e) { this.close(); throw e; }
    if (this.dead) return this.close();
    const tap = this.tap = new AudioWorkletNode(ctx, 'tap'), mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(this.stream).connect(tap); tap.connect(mute); mute.connect(ctx.destination);
    tap.port.onmessage = e => { if (!this.live) return; this.held.push(e.data); this.size += e.data.length; if (this.size >= 26 * ctx.sampleRate) this.cut(); };
    // A recording to keep is made only after the learner's yes.
    if (this.keep && window.MediaRecorder) {
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported?.(t));
      this.rec = new MediaRecorder(this.stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 24000 });
      this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data); this.rec.start(1000);
    }
    this.live = true; this.t0 = Date.now();
    this.tick = setInterval(() => { const s = this.seconds(); this.onTime(s); if (s >= MAX_SECONDS) this.stop(); }, 250);
  }
  seconds() { return ((this.t1 || Date.now()) - this.t0) / 1000; }
  /** Long speech is marked in pieces while the learner is still talking. The cut is made at the quietest moment. */
  cut() {
    const loud = this.held.map(x => { let s = 0; for (const v of x) s += v * v; return s; }), rate = this.ctx.sampleRate, w = Math.ceil(.25 * rate / this.held[0].length);
    let best = Infinity, at = this.held.length; for (let i = Math.floor(this.held.length * .7); i + w < this.held.length; i++) { let s = 0; for (let k = 0; k < w; k++) s += loud[i + k]; if (s < best) { best = s; at = i + (w >> 1); } }
    const part = this.held.splice(0, at); this.size = this.held.reduce((s, x) => s + x.length, 0); this.send(part);
  }
  send(part) { const p = toText(part, this.ctx.sampleRate); p.catch(() => {}); this.texts.push(p); }
  close() { this.stream?.getTracks().forEach(t => t.stop()); if (this.ctx?.state !== 'closed') this.ctx?.close().catch(() => {}); }
  async stop() {
    if (!this.live) { this.dead = true; return; } this.live = false; this.t1 = Date.now(); clearInterval(this.tick);
    if (this.dead) { this.held = []; if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); this.close(); return; }
    this.onStop?.(); this.send(this.held); this.held = [];
    if (this.rec && this.rec.state !== 'inactive') await new Promise(ok => { this.rec.onstop = ok; this.rec.stop(); });
    this.close(); let transcript = '', problem;
    try { transcript = (await Promise.all(this.texts)).filter(Boolean).join(' '); } catch (e) { console.error(e); problem = 'marker'; }
    const blob = this.chunks.length ? new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }) : null;
    if (!this.dead) this.onEnd({ transcript, seconds: Math.round(this.seconds()), blob, problem });
  }
  cancel() { this.dead = true; this.onEnd = () => {}; this.stop(); }
}

/** The same recorder with the browser's speech service. Used only after the learner's yes. */
export class CloudTake {
  constructor({ keep, onText, onTime, onEnd }) { Object.assign(this, { keep, onText, onTime, onEnd }); this.kept = ''; this.now = ''; this.chunks = []; }
  async start() {
    // Android phones cannot record and recognise speech at the same moment, so marking comes first there.
    if (this.keep && navigator.mediaDevices?.getUserMedia && window.MediaRecorder && !/Android/i.test(navigator.userAgent)) {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (this.dead) return this.stream.getTracks().forEach(t => t.stop());
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported?.(t));
      this.rec = new MediaRecorder(this.stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 24000 });
      this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data); this.rec.start(1000);
    }
    this.live = true; this.t0 = Date.now(); this.listen();
    this.tick = setInterval(() => { const s = this.seconds(); this.onTime(s); if (s >= MAX_SECONDS) this.stop(); }, 250);
  }
  seconds() { return ((this.t1 || Date.now()) - this.t0) / 1000; }
  listen() {
    const r = this.sr = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let fin = '', mid = '';
      for (const x of e.results) { const t = x[0].transcript.trim(); if (!x.isFinal) mid += ' ' + t; else if (fin && t.toLowerCase().startsWith(fin.trim().toLowerCase())) fin = t; else fin += ' ' + t; }
      this.now = fin; this.mid = mid; this.onText?.(this.text(), mid.trim());
    };
    r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(e.error)) { this.problem = e.error; this.noRestart = true; } };
    r.onend = () => { this.kept = this.text(); this.now = ''; if (this.live && !this.noRestart) { try { this.listen(); } catch { /* the service is still closing */ } } else this.srDone?.(); this.srOver = !this.live || this.noRestart; };
    try { r.start(); } catch { this.srOver = true; }
  }
  text() { return `${this.kept} ${this.now}`.replace(/\s+/g, ' ').trim(); }
  async stop() {
    if (!this.live) { this.dead = true; return; } this.live = false; this.t1 = Date.now(); clearInterval(this.tick); this.onStop?.();
    const waits = [];
    if (this.sr && !this.srOver) waits.push(new Promise(ok => { this.srDone = ok; setTimeout(ok, 2500); try { this.sr.stop(); } catch { ok(); } }));
    if (this.rec && this.rec.state !== 'inactive') waits.push(new Promise(ok => { this.rec.onstop = ok; this.rec.stop(); }));
    await Promise.all(waits); this.stream?.getTracks().forEach(t => t.stop());
    const blob = this.chunks.length ? new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }) : null;
    this.onEnd({ transcript: this.text() || (this.mid || '').trim(), seconds: Math.round(this.seconds()), blob, problem: this.problem });
  }
  cancel() { this.dead = true; this.onEnd = () => {}; this.stop(); }
}

export function say(text, rate = .92) {
  if (!window.speechSynthesis) return false;
  speechSynthesis.cancel();
  const v = speechSynthesis.getVoices().filter(x => /^en[-_]/i.test(x.lang)), pick = v.find(x => /natural|google us|google uk|samantha|aria|jenny/i.test(x.name)) || v[0];
  // Long texts are read sentence by sentence, because some browsers stop after a few seconds.
  for (const part of text.match(/[^.!?]+[.!?]*/g) || [text]) { const u = new SpeechSynthesisUtterance(part.trim()); u.lang = 'en-US'; u.rate = rate; if (pick) u.voice = pick; speechSynthesis.speak(u); }
  return true;
}
/** Read a script aloud, one voice per speaker. Used when a lesson has no recording. */
export function act(lines) {
  if (!window.speechSynthesis) return false;
  speechSynthesis.cancel();
  const v = speechSynthesis.getVoices().filter(x => /^en[-_]/i.test(x.lang)), who = [];
  for (const line of lines) {
    const m = line.match(/^([^:]{1,20}): (.+)$/) || [0, '', line]; let n = who.indexOf(m[1]); if (n < 0) n = who.push(m[1]) - 1;
    for (const part of m[2].match(/[^.!?]+[.!?]*/g) || [m[2]]) { const u = new SpeechSynthesisUtterance(part.trim()); u.lang = 'en-US'; u.rate = .92; u.pitch = n % 2 ? .8 : 1.15; if (v.length) u.voice = v[n % v.length]; speechSynthesis.speak(u); }
  }
  return true;
}
export const hush = () => window.speechSynthesis?.cancel();
