// Records the learner's voice and turns speech into text with the browser's own speech service.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const ANDROID = /Android/i.test(navigator.userAgent);
export const canListen = !!SR;
export const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export const MAX_SECONDS = 120;

export class Take {
  constructor({ keep, onText, onTime, onEnd }) { Object.assign(this, { keep, onText, onTime, onEnd }); this.kept = ''; this.now = ''; this.chunks = []; }
  async start() {
    // Android phones cannot record and recognise speech at the same moment, so marking comes first there.
    // Without the learner's yes, no recording is made at all: only the text is used.
    if (this.keep && canRecord && !(ANDROID && canListen)) {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported?.(t));
      this.rec = new MediaRecorder(this.stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 24000 });
      this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data);
      this.rec.start(1000);
    }
    this.live = true; this.t0 = Date.now();
    if (SR) this.listen();
    this.tick = setInterval(() => { const s = this.seconds(); this.onTime(s); if (s >= MAX_SECONDS) this.stop(); }, 250);
  }
  seconds() { return ((this.t1 || Date.now()) - this.t0) / 1000; }
  listen() {
    const r = this.sr = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let fin = '', mid = '';
      for (const x of e.results) { const t = x[0].transcript.trim(); if (!x.isFinal) mid += ' ' + t; else if (fin && t.toLowerCase().startsWith(fin.trim().toLowerCase())) fin = t; else fin += ' ' + t; }
      this.now = fin; this.onText(this.text(), mid.trim());
      this.mid = mid;
    };
    r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(e.error)) { this.problem = e.error; this.noRestart = true; } };
    r.onend = () => { this.kept = this.text(); this.now = ''; if (this.live && !this.noRestart) { try { this.listen(); } catch { /* the service is still closing */ } } else this.srDone?.(); this.srOver = !this.live || this.noRestart; };
    try { r.start(); } catch { this.srOver = true; }
  }
  text() { return `${this.kept} ${this.now}`.replace(/\s+/g, ' ').trim(); }
  async stop() {
    if (!this.live) return; this.live = false; this.t1 = Date.now(); clearInterval(this.tick);
    const waits = [];
    if (this.sr && !this.srOver) waits.push(new Promise(ok => { this.srDone = ok; setTimeout(ok, 2500); try { this.sr.stop(); } catch { ok(); } }));
    if (this.rec && this.rec.state !== 'inactive') waits.push(new Promise(ok => { this.rec.onstop = ok; this.rec.stop(); }));
    await Promise.all(waits);
    this.stream?.getTracks().forEach(t => t.stop());
    const blob = this.chunks.length ? new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }) : null;
    this.onEnd({ transcript: this.text() || (this.mid || '').trim(), seconds: Math.round(this.seconds()), blob, problem: this.problem });
  }
  cancel() { this.onEnd = () => {}; this.stop(); }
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
