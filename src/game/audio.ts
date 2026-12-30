/**
 * Procedural Web Audio synthesizer for authentic claw-machine sound design:
 * - Stepper motor X/Z gantry hum
 * - Winch cable descent/retract servo
 * - Solenoid metallic prong clamp & release
 * - Velocity-scaled hollow ABS capsule clinks from Rapier collisions
 * - Chute drop thud, capsule crack-open pop, and celebratory fanfare
 */
export class ClawAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private winchOsc: OscillatorNode | null = null;
  private winchGain: GainNode | null = null;
  private muted = false;
  private lastClinkMs = 0;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;
    this.master.connect(this.ctx.destination);

    // Continuous gantry stepper-motor voice (silenced when idle)
    const motorFilter = this.ctx.createBiquadFilter();
    motorFilter.type = 'bandpass';
    motorFilter.frequency.value = 340;
    motorFilter.Q.value = 2.4;

    this.motorGain = this.ctx.createGain();
    this.motorGain.gain.value = 0.0001;

    this.motorOsc = this.ctx.createOscillator();
    this.motorOsc.type = 'sawtooth';
    this.motorOsc.frequency.value = 110;
    this.motorOsc.connect(motorFilter);
    motorFilter.connect(this.motorGain);
    this.motorGain.connect(this.master);
    this.motorOsc.start();

    // Continuous cable winch servo voice
    const winchFilter = this.ctx.createBiquadFilter();
    winchFilter.type = 'lowpass';
    winchFilter.frequency.value = 620;

    this.winchGain = this.ctx.createGain();
    this.winchGain.gain.value = 0.0001;

    this.winchOsc = this.ctx.createOscillator();
    this.winchOsc.type = 'triangle';
    this.winchOsc.frequency.value = 220;
    this.winchOsc.connect(winchFilter);
    winchFilter.connect(this.winchGain);
    this.winchGain.connect(this.master);
    this.winchOsc.start();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.025);
    }
  }

  public setMotorSpeed(speed01: number): void {
    if (!this.ctx || !this.motorOsc || !this.motorGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, speed01));
    this.motorOsc.frequency.setTargetAtTime(95 + clamped * 115, now, 0.04);
    this.motorGain.gain.setTargetAtTime(clamped > 0.03 ? 0.055 * clamped : 0.0001, now, 0.05);
  }

  public setWinchVelocity(vel: number): void {
    if (!this.ctx || !this.winchOsc || !this.winchGain) return;
    const now = this.ctx.currentTime;
    const mag = Math.min(1, Math.abs(vel));
    // Lower pitch going down, higher strained pitch pulling up
    const baseFreq = vel > 0 ? 185 : 275;
    this.winchOsc.frequency.setTargetAtTime(baseFreq + mag * 85, now, 0.04);
    this.winchGain.gain.setTargetAtTime(mag > 0.04 ? 0.065 * mag : 0.0001, now, 0.05);
  }

  public playSolenoidClamp(tight: boolean): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;

    // Metallic click transient
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tight ? 440 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(tight ? 125 : 95, now + 0.09);

    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);

    // Subtle mechanical metallic ring
    const ring = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(tight ? 1480 : 1080, now);
    rg.gain.setValueAtTime(0.06, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    ring.connect(rg);
    rg.connect(this.master);
    ring.start(now);
    ring.stop(now + 0.08);
  }

  public playCapsuleClink(intensity: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClinkMs < 48) return;
    this.lastClinkMs = nowMs;

    const now = this.ctx.currentTime;
    const pitch = 1050 + Math.random() * 680;

    // Hollow ABS plastic resonance pair
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(pitch, now);
    osc1.frequency.exponentialRampToValueAtTime(pitch * 0.84, now + 0.055);
    osc2.frequency.setValueAtTime(pitch * 1.48, now);

    const vol = Math.min(0.16, 0.03 + intensity * 0.12);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.065);
    osc2.stop(now + 0.065);
  }

  public playButtonPress(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playSlip(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [390, 290, 200];
    freqs.forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.08);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playCapsuleCrack(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp pop
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.06);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playWinFanfare(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    // Bright arcade Cmaj9 arpeggio shimmer
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
