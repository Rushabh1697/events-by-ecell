// A short synthesized impact and rising glass-like resonance. No audio samples.
let audio: AudioContext | undefined;
export function muted() {
  try {
    return localStorage.getItem("ec-muted") === "yes";
  } catch {
    return false;
  }
}
export function sound(
  step: number,
  total: number,
  final = false,
  gesture = true,
) {
  try {
    if (muted() || !window.AudioContext) return false;
    const ctx = (audio ??= new AudioContext());
    if (ctx.state !== "running") {
      if (!gesture) {
        void ctx.resume().catch(() => {});
        return false;
      }
      void ctx.resume().catch(() => {});
    }
    const t = ctx.currentTime + 0.008;
    function hit(
      start: number,
      from: number,
      to: number,
      length: number,
      level: number,
      type: OscillatorType = "sine",
    ) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t + start);
      osc.frequency.exponentialRampToValueAtTime(to, t + start + length * 0.32);
      gain.gain.setValueAtTime(0.0001, t + start);
      gain.gain.exponentialRampToValueAtTime(level, t + start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + start + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + length + 0.01);
    }
    const pitch = final ? 990 : 310 * 2 ** ((1.46 * step) / Math.max(total, 1));
    hit(0, 175, 48, final ? 0.36 : 0.14, 0.16);
    hit(0, pitch * 0.45, pitch, 0.16, 0.095, "triangle");
    hit(0.027, pitch * 1.014, pitch, final ? 0.95 : 0.35, 0.105);
    hit(0.031, pitch * 2.16, pitch * 2.02, final ? 0.8 : 0.22, 0.045);
    if (final) {
      hit(0.08, 280, 1480, 0.34, 0.075, "triangle");
      hit(0.15, 1960, 1981, 1.05, 0.045);
      hit(0.15, 490, 495, 1.2, 0.08);
    }
    return true;
  } catch {
    return false;
  }
}
