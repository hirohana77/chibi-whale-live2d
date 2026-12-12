import type { ChibiParams } from './types';

class Spring1D {
  pos = 0;
  vel = 0;
  constructor(
    public stiffness: number,
    public damping: number,
    public maxAbs: number
  ) {}

  step(target: number, dt: number): number {
    const f = (target - this.pos) * this.stiffness - this.vel * this.damping;
    this.vel += f * dt;
    this.pos += this.vel * dt;
    if (this.pos > this.maxAbs) {
      this.pos = this.maxAbs;
      this.vel *= -0.35;
    } else if (this.pos < -this.maxAbs) {
      this.pos = -this.maxAbs;
      this.vel *= -0.35;
    }
    return this.pos;
  }

  impulse(dv: number): void {
    this.vel += dv;
  }
}

export interface ChibiPhysicsState {
  jelly: number;       // Volume-preserving squash & stretch (-0.12 .. +0.12)
  hopY: number;        // Vertical hop offset in canvas px (<= 0)
  ahoge: number;       // Ahoge spring angle rad
  earL: number;        // Right-side (character left) fin ear flap rad
  earR: number;        // Left-side (character right) fin ear flap rad
  tailAng: number;     // Whale tail wag angle rad
  tailTip: number;     // Secondary tip lag rad
  backHairL: number;   // Gentle rigid-body sway rad
  backHairR: number;   // Gentle rigid-body sway rad
  armWaveL: number;    // Subtle animated wave rad
  armWaveR: number;    // Subtle animated wave rad
  stickerBob: number;  // Comic sticker bobbing px
  stickerScale: number;// Comic sticker pop scale
}

export class ChibiPhysics {
  private time = 0;
  private prevHeadX = 0;
  private prevHeadZ = 0;
  private prevSticker = 'none';

  private sJelly = new Spring1D(210, 10.5, 0.14);
  private sAhoge = new Spring1D(175, 6.0, 0.35);
  private sEarL = new Spring1D(130, 7.0, 0.30);
  private sEarR = new Spring1D(130, 7.0, 0.30);
  private sTail = new Spring1D(95, 5.5, 0.38);
  private sTailTip = new Spring1D(70, 4.8, 0.42);
  private sHairL = new Spring1D(55, 6.2, 0.12);
  private sHairR = new Spring1D(55, 6.2, 0.12);
  private sSticker = new Spring1D(260, 12.0, 1.35);

  private hopTimer = 0;

  public state: ChibiPhysicsState = {
    jelly: 0,
    hopY: 0,
    ahoge: 0,
    earL: 0,
    earR: 0,
    tailAng: 0,
    tailTip: 0,
    backHairL: 0,
    backHairR: 0,
    armWaveL: 0,
    armWaveR: 0,
    stickerBob: 0,
    stickerScale: 0,
  };

  public triggerJelly(impulse = -1.6): void {
    this.sJelly.impulse(impulse);
    this.sAhoge.impulse(3.2);
  }

  public triggerHop(): void {
    this.hopTimer = 0.52;
    this.sJelly.impulse(1.8);
    this.sAhoge.impulse(4.2);
    this.sTail.impulse(3.5);
  }

  public triggerEarWiggle(): void {
    this.sEarL.impulse(4.2);
    this.sEarR.impulse(-4.2);
    this.sJelly.impulse(0.6);
  }

  public triggerTailWag(): void {
    this.sTail.impulse(4.8);
    this.sTailTip.impulse(5.5);
    this.sJelly.impulse(0.5);
  }

  public update(params: ChibiParams, rawDt: number, enabled: boolean): ChibiPhysicsState {
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.time += dt;

    // Sticker pop-in bounce when sticker changes
    if (params.stickerState !== this.prevSticker) {
      this.prevSticker = params.stickerState;
      if (params.stickerState !== 'none') {
        this.sSticker.pos = 0.2;
        this.sSticker.vel = 6.5;
      }
    }

    // Parabolic cute chibi hop + landing jelly squish
    if (this.hopTimer > 0) {
      this.hopTimer = Math.max(0, this.hopTimer - dt);
      const p = 1 - this.hopTimer / 0.52;
      this.state.hopY = -Math.sin(p * Math.PI) * 68;
      if (this.hopTimer === 0) {
        this.sJelly.impulse(-2.0); // landing squish!
      }
    } else {
      this.state.hopY = 0;
    }

    if (!enabled) {
      this.state.jelly *= 0.85;
      this.state.ahoge *= 0.85;
      this.state.earL *= 0.85;
      this.state.earR *= 0.85;
      this.state.tailAng *= 0.85;
      this.state.tailTip *= 0.85;
      this.state.backHairL *= 0.85;
      this.state.backHairR *= 0.85;
      this.state.armWaveL = 0;
      this.state.armWaveR = 0;
      this.state.stickerScale = params.stickerState === 'none' ? 0 : 1;
      this.state.stickerBob = 0;
      return this.state;
    }

    const vHeadX = (params.ParamAngleX - this.prevHeadX) / dt;
    const vHeadZ = (params.ParamAngleZ - this.prevHeadZ) / dt;
    this.prevHeadX = params.ParamAngleX;
    this.prevHeadZ = params.ParamAngleZ;

    // Gentle ambient chibi rhythm
    const breathWave = (params.ParamBreath - 0.5) * 0.028;
    const earMood = params.ParamEarMood; // -1 droop .. +1 perky flutter
    const earFlutter =
      earMood > 0.35
        ? Math.sin(this.time * (8.5 + earMood * 5.0)) * (0.05 + earMood * 0.08)
        : Math.sin(this.time * 2.1) * 0.025;
    const earBaseAngle = earMood * 0.14; // + lifts up, - droops down!

    const wagEnergy = params.ParamTailWag;
    const wagFreq = 2.6 + wagEnergy * 6.8;
    const wagTarget = Math.sin(this.time * wagFreq) * (0.05 + wagEnergy * 0.22);

    const headLag = -(vHeadX * 0.002 + vHeadZ * 0.004);
    const breeze = Math.sin(this.time * 1.65) * 0.032;

    const subDt = dt * 0.5;
    for (let i = 0; i < 2; i++) {
      this.state.jelly = this.sJelly.step(breathWave, subDt);
      this.state.ahoge = this.sAhoge.step(
        -params.ParamAngleZ * 0.012 + headLag * 1.8 + Math.sin(this.time * 2.6) * 0.05,
        subDt
      );
      this.state.earL = this.sEarL.step(-earBaseAngle - earFlutter + headLag * 0.5, subDt);
      this.state.earR = this.sEarR.step(earBaseAngle + earFlutter + headLag * 0.5, subDt);
      this.state.tailAng = this.sTail.step(wagTarget, subDt);
      this.state.tailTip = this.sTailTip.step(this.state.tailAng * 1.25, subDt);
      this.state.backHairL = this.sHairL.step(-params.ParamAngleZ * 0.0045 + headLag * 0.6 + breeze, subDt);
      this.state.backHairR = this.sHairR.step(-params.ParamAngleZ * 0.0045 + headLag * 0.6 - breeze * 0.8, subDt);
      this.state.stickerScale = this.sSticker.step(params.stickerState === 'none' ? 0 : 1, subDt);
    }

    // Playful arm wave when ParamArmWave > 0.25 or subtle breathing swing
    const waveOsc =
      params.ParamArmWave > 0.2
        ? Math.sin(this.time * 6.5) * 0.09 * params.ParamArmWave
        : Math.sin(this.time * 1.9) * 0.025;
    this.state.armWaveL = -params.ParamArmWave * 0.26 - waveOsc;
    this.state.armWaveR = params.ParamArmWave * 0.26 + waveOsc;
    this.state.stickerBob = Math.sin(this.time * 4.2) * 8;

    return this.state;
  }
}
