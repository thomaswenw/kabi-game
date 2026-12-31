'use strict';

// The effects share one buffer. Fields are start, length, gain, debounce and optional pitch.
const CUES = {
  shoot:   [0,     0.31, 0.100, 0.13],
  pop:     [1.48,  0.21, 0.165, 0.06],
  pickup:  [2.94,  0.24, 0.380, 0.07],
  tap:     [4.47,  0.23, 0.350, 0.05],
  level:   [5.94,  0.84, 1.350, 0.40],
  burst:   [7.43,  0.62, 0.360, 0.16],
  hurt:    [8.98,  0.81, 0.330, 0.30],
  slam:    [10.46, 0.59, 0.690, 0.18],
  won:     [11.91, 1.21, 1.500, 1],
  lost:    [13.46, 1.16, 0.460, 1],
  dodge:   [7.43,  0.47, 0.420, 0.14, 1.47],
  perfect: [5.94,  0.72, 0.980, 0.24, 1.36],
  graze:   [2.94,  0.19, 0.520, 0.10, 1.75],
  rush:    [11.91, 1.15, 1.080, 0.52, 1.35],
  assist:  [7.43,  0.52, 0.490, 0.36, 1.20],
  reaction:[2.94,  0.22, 0.225, 0.47, 1.12],
  ultimate:[11.91, 1.18, 1.020, 0.81, 0.90],
  elite:   [10.46, 0.58, 0.630, 0.75, 0.72],
  reward:  [5.94,  0.84, 1.050, 0.50, 1.14],
  legend:  [11.91, 1.21, 1.050, 0.46, 1.23],
  reroll:  [2.94,  0.24, 0.450, 0.14, 0.84],
  arc:     [7.43,  0.28, 0.155, 0.20, 1.85],
  combo:   [2.94,  0.22, 0.290, 0.60, 1.24],
  mastery: [11.91, 1.21, 1.040, 0.80, 1.10],
  powerup: [5.94,  0.84, 1.040, 0.80, 0.86],
  impact:  [10.46, 0.44, 0.380, 0.29, 1.25],
  phase:   [10.46, 0.59, 0.520, 0.60, 0.68]
};

class AudioDesk {
  constructor(media) {
    this.media = media;
    this.enabled = true;
    this.context = null;
    this.last = {};
    this.scene = 'menu';
  }
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !this.enabled) return;
    if (!this.context) {
      try {
        const ac = this.context = new AC();
        this.bus = ac.createGain();
        this.musicVolume = ac.createGain();
        this.bus.gain.value = 0.82;
        this.musicVolume.gain.value = 0;
        this.bus.connect(ac.destination);
        this.musicVolume.connect(this.bus);
        this.load('cues').then(buffer => { this.effects = buffer; }).catch(() => {});
        this.load('music').then(buffer => {
          const src = ac.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.connect(this.musicVolume);
          src.start();
          this.loop = src;
          this.mix();
        }).catch(() => {});
      } catch {
        this.context = null;
        return;
      }
    }
    if (['suspended','interrupted'].includes(this.context.state)) this.context.resume().catch(() => {});
  }
  async load(name) {
    const raw = atob(this.media[name].split(',')[1]);
    const bytes = new Uint8Array(raw.length);
    for (let i=0;i<bytes.length;i++) bytes[i] = raw.charCodeAt(i);
    return this.context.decodeAudioData(bytes.buffer);
  }
  setScene(scene) {
    this.scene = scene;
    this.mix();
  }
  mix() {
    if (!this.context || !this.bus) return;
    const now = this.context.currentTime;
    this.bus.gain.setTargetAtTime(this.enabled && !document.hidden ? 0.82 : 0, now, 0.016);
    const volume = this.scene === 'playing' ? 0.32 : this.scene === 'level' ? 0.14 : 0;
    this.musicVolume.gain.setTargetAtTime(volume, now, volume===0 ? 0.042 : 0.23);
  }
  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    this.mix();
    this.play('tap');
  }
  play(key,event) {
    if (!this.enabled || !this.effects || !CUES[key] || document.hidden) return;
    const ac = this.context;
    const [start,duration,gain,interval,pitch] = CUES[key];
    const now = ac.currentTime;
    if (now - (this.last[key] ?? -10) < interval) return;
    this.last[key] = now;
    const src = ac.createBufferSource(), level = ac.createGain();
    src.buffer = this.effects;
    const rate = key==='combo'? .9+.03*Math.min(25,event.count) :
      pitch || (['shoot','pop','pickup','burst'].includes(key) ? randomBetween(0.91,1.16) : 1);
    src.playbackRate.value = rate;
    src.connect(level);
    level.connect(this.bus);
    const end = now + duration / rate;
    level.gain.setValueAtTime(0,now);
    level.gain.linearRampToValueAtTime(gain,now+0.003);
    level.gain.setValueAtTime(gain,end-0.025);
    level.gain.linearRampToValueAtTime(0,end);
    src.start(now,start,duration);
  }
}
