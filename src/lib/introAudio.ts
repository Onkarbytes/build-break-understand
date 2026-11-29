/**
 * Sound bed for the opening shot, synthesised with WebAudio (no files, no dependency):
 * a low detuned drone, wind noise that opens up with the climb, and a sub hit on each word.
 * Off by default; the visitor's choice is remembered. One AudioContext per intro, closed when it ends.
 */
export interface IntroAudio {
  /** 0..1: how hard the wind blows (the climb), and the shot progress for the drone swell. */
  update(climb: number, u: number): void;
  /** Sub hit for a word cue (0 Build, 1 Break, 2 Understand). */
  hit(i: number): void;
  /** Fade out and close the context. */
  stop(): void;
  resume(): Promise<void>;
  readonly running: boolean;
}

export const SOUND_KEY = "bbu:sound";
export function soundPref() {
  try { return localStorage.getItem(SOUND_KEY) === "on"; } catch { return false; }
}
export function setSoundPref(on: boolean) {
  try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* storage blocked */ }
}

export function createIntroAudio(): IntroAudio | null {
  const AC = typeof window === "undefined" ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const now = () => ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  master.gain.setTargetAtTime(0.9, now(), 0.4);

  // drone: two detuned saws an octave apart, through a slow lowpass
  const droneF = ctx.createBiquadFilter();
  droneF.type = "lowpass"; droneF.frequency.value = 220; droneF.Q.value = 0.7;
  const droneG = ctx.createGain(); droneG.gain.value = 0.05;
  droneF.connect(droneG).connect(master);
  const oscs = [55, 55.35, 110.2].map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 2 ? "triangle" : "sawtooth"; o.frequency.value = f;
    o.connect(droneF); o.start();
    return o;
  });

  // wind: looped white noise through a moving bandpass
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const windF = ctx.createBiquadFilter(); windF.type = "bandpass"; windF.frequency.value = 380; windF.Q.value = 0.9;
  const windG = ctx.createGain(); windG.gain.value = 0.015;
  noise.connect(windF).connect(windG).connect(master);
  noise.start();

  let stopped = false;
  return {
    get running() { return ctx.state === "running"; },
    resume: () => ctx.resume(),
    update(climb, u) {
      if (stopped) return;
      const t = now();
      windF.frequency.setTargetAtTime(380 + climb * 1700, t, 0.12);
      windG.gain.setTargetAtTime(0.015 + climb * 0.12 * (1 - u * 0.6), t, 0.12);
      droneF.frequency.setTargetAtTime(220 + u * 260, t, 0.3);
    },
    hit(i) {
      if (stopped) return;
      const t = now();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime([72, 64, 52][i] ?? 60, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(i === 1 ? 0.7 : 0.5, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 2 ? 2.2 : 1.3));
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 2.4);
      if (i === 1) {
        // the punch through the deck: a short burst of brighter noise on top of the sub
        const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
        n.buffer = buf; f.type = "highpass"; f.frequency.value = 900;
        ng.gain.setValueAtTime(0.25, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        n.connect(f).connect(ng).connect(master); n.start(t); n.stop(t + 0.6);
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const t = now();
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.5);
      setTimeout(() => { oscs.forEach((o) => o.stop()); noise.stop(); void ctx.close(); }, 600);
    },
  };
}
