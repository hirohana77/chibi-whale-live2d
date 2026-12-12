import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { EyeState, MouthState, StickerState } from './types';

export interface FaceTrackFrame {
  detected: boolean;
  headX: number;       // -10 .. +10 deg (clamped safe zone)
  headY: number;       // -10 .. +10 deg
  headZ: number;       // -10 .. +10 deg
  eyeBallX: number;    // -1 .. +1
  eyeBallY: number;    // -1 .. +1
  blinkAvg: number;    // 0 (open) .. 1 (closed)
  jawOpen: number;     // 0 .. 1
  smileScore: number;  // 0 .. 1
  funnelScore: number; // 0 .. 1
  browUp: number;      // 0 .. 1
  browDown: number;    // 0 .. 1
  // Derived zero-collapse chibi discrete states
  eyeState: EyeState;
  mouthState: MouthState;
  autoSticker: StickerState;
  autoBlush: number;
  autoEarMood: number;
  autoTailWag: number;
  fps: number;
}

export interface FaceTrackerOptions {
  mirror: boolean;
  sensitivity: number;  // 0.5 .. 2.0 (default 1.0)
  smoothing: number;    // 0.1 .. 0.9 (default 0.55)
  autoEmotion: boolean; // big smile -> happy ^^, surprise -> !, frown -> ear droop
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function softLimit(v: number, limit: number): number {
  // Smooth tanh saturation so turning away to read chat eases softly into ±limit without snapping
  return Math.tanh(v / limit) * limit;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Local MediaPipe FaceLandmarker webcam tracker tailored for broadcast-ready Chibi Live2D.
 * Runs 100% locally via bundled WASM + face_landmarker.task (zero cloud/CDN latency).
 */
export class ChibiFaceTracker {
  private landmarker: FaceLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private running = false;
  private lastVideoTime = -1;

  // Calibration zero-point (neutral sitting head pose in degrees)
  private baseYaw = 0;
  private basePitch = 0;
  private baseRoll = 0;
  private calibrated = false;
  private calSamples = 0;
  private calSumYaw = 0;
  private calSumPitch = 0;
  private calSumRoll = 0;

  // Latest raw Euler for manual re-calibration
  private rawYaw = 0;
  private rawPitch = 0;
  private rawRoll = 0;

  // Smoothed state
  private sHeadX = 0;
  private sHeadY = 0;
  private sHeadZ = 0;
  private sEyeX = 0;
  private sEyeY = 0;
  private sBlink = 0;
  private sJaw = 0;
  private sSmile = 0;
  private sFunnel = 0;
  private sBrowUp = 0;
  private sBrowDown = 0;

  // Hysteresis timers to prevent rapid flickering of discrete chibi mouths/emotions
  private currentMouth: MouthState = 'neutral';
  private smileHoldFrames = 0;
  private surpriseHoldFrames = 0;

  // Tracker FPS
  private trackFrames = 0;
  private fpsStart = 0;
  private currentFps = 0;

  public options: FaceTrackerOptions = {
    mirror: true,
    sensitivity: 1.0,
    smoothing: 0.52,
    autoEmotion: true,
  };

  public latest: FaceTrackFrame = {
    detected: false,
    headX: 0,
    headY: 0,
    headZ: 0,
    eyeBallX: 0,
    eyeBallY: 0,
    blinkAvg: 0,
    jawOpen: 0,
    smileScore: 0,
    funnelScore: 0,
    browUp: 0,
    browDown: 0,
    eyeState: 'normal',
    mouthState: 'neutral',
    autoSticker: 'none',
    autoBlush: 0,
    autoEarMood: 0.1,
    autoTailWag: 0.35,
    fps: 0,
  };

  public get isRunning(): boolean {
    return this.running;
  }

  public async start(
    videoEl: HTMLVideoElement,
    onStatus?: (msg: string) => void
  ): Promise<void> {
    if (this.running) return;
    this.video = videoEl;

    onStatus?.('正在请求摄像头权限…');
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前浏览器环境不支持摄像头访问（请使用 localhost 或 HTTPS 打开）。');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 60 },
        facingMode: 'user',
      },
      audio: false,
    });

    videoEl.srcObject = this.stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await videoEl.play();

    if (!this.landmarker) {
      onStatus?.('正在加载本地 MediaPipe 面捕模型…');
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/face_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Clean CPU fallback if GPU WebGL delegate is unavailable
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/face_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      }
    }

    this.calibrated = false;
    this.calSamples = 0;
    this.calSumYaw = 0;
    this.calSumPitch = 0;
    this.calSumRoll = 0;
    this.lastVideoTime = -1;
    this.fpsStart = performance.now();
    this.trackFrames = 0;
    this.running = true;
    onStatus?.('面捕已开启 · 自动校准中…');
  }

  public stop(): void {
    this.running = false;
    this.latest.detected = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  /** Re-zero head neutral center to the user's current pose. */
  public calibrate(): void {
    if (!this.running) return;
    if (this.latest.detected) {
      this.baseYaw = this.rawYaw;
      this.basePitch = this.rawPitch;
      this.baseRoll = this.rawRoll;
      this.calibrated = true;
    } else {
      this.calibrated = false;
      this.calSamples = 0;
      this.calSumYaw = 0;
      this.calSumPitch = 0;
      this.calSumRoll = 0;
    }
  }

  /** Call once per animation frame; processes new webcam frames cleanly at video FPS. */
  public update(nowMs: number): FaceTrackFrame {
    if (!this.running || !this.landmarker || !this.video) {
      return this.latest;
    }
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) {
      return this.latest;
    }
    this.lastVideoTime = this.video.currentTime;

    const result = this.landmarker.detectForVideo(this.video, nowMs);

    // FPS telemetry
    this.trackFrames++;
    if (nowMs - this.fpsStart >= 600) {
      this.currentFps = Math.round((this.trackFrames * 1000) / (nowMs - this.fpsStart));
      this.trackFrames = 0;
      this.fpsStart = nowMs;
    }
    this.latest.fps = this.currentFps;

    const hasFace =
      result.faceBlendshapes &&
      result.faceBlendshapes.length > 0 &&
      result.facialTransformationMatrixes &&
      result.facialTransformationMatrixes.length > 0;

    if (!hasFace) {
      this.latest.detected = false;
      return this.latest;
    }

    this.latest.detected = true;

    // 1. Extract 3D Head Euler angles from 4x4 column-major facialTransformationMatrix
    const m = result.facialTransformationMatrixes[0].data;
    // Column-major indices:
    // r00=m[0], r10=m[1], r20=m[2]
    // r01=m[4], r11=m[5], r21=m[6]
    // r02=m[8], r12=m[9], r22=m[10]
    const sy = Math.sqrt(m[0] * m[0] + m[1] * m[1]);
    const pitchRad = Math.atan2(m[9], m[10]); // nod up/down
    const yawRad = Math.atan2(-m[8], sy);     // turn left/right
    const rollRad = Math.atan2(m[1], m[0]);   // tilt head left/right

    const toDeg = 180 / Math.PI;
    this.rawYaw = yawRad * toDeg;
    this.rawPitch = pitchRad * toDeg;
    this.rawRoll = rollRad * toDeg;

    // Auto-calibrate neutral pose across the first 8 frames
    if (!this.calibrated) {
      this.calSumYaw += this.rawYaw;
      this.calSumPitch += this.rawPitch;
      this.calSumRoll += this.rawRoll;
      this.calSamples++;
      if (this.calSamples >= 8) {
        this.baseYaw = this.calSumYaw / this.calSamples;
        this.basePitch = this.calSumPitch / this.calSamples;
        this.baseRoll = this.calSumRoll / this.calSamples;
        this.calibrated = true;
      }
    }

    const mirrorSign = this.options.mirror ? -1 : 1;
    const sens = this.options.sensitivity;

    const relYaw = (this.rawYaw - this.baseYaw) * mirrorSign * 0.48 * sens;
    const relPitch = (this.rawPitch - this.basePitch) * 0.55 * sens;
    const relRoll = (this.rawRoll - this.baseRoll) * mirrorSign * 0.60 * sens;

    // 2. Read ARKit 52 blendshapes
    const bs = new Map<string, number>();
    for (const cat of result.faceBlendshapes[0].categories) {
      bs.set(cat.categoryName, cat.score);
    }
    const g = (name: string) => bs.get(name) ?? 0;

    const blinkL = g('eyeBlinkLeft');
    const blinkR = g('eyeBlinkRight');
    const blinkAvg = Math.max(blinkL, blinkR) * 0.65 + ((blinkL + blinkR) * 0.5) * 0.35;

    // Gaze direction from eyeLook blendshapes
    const lookRight = (g('eyeLookOutRight') + g('eyeLookInLeft')) * 0.5;
    const lookLeft = (g('eyeLookOutLeft') + g('eyeLookInRight')) * 0.5;
    const lookUp = (g('eyeLookUpLeft') + g('eyeLookUpRight')) * 0.5;
    const lookDown = (g('eyeLookDownLeft') + g('eyeLookDownRight')) * 0.5;
    const rawEyeX = clamp((lookRight - lookLeft) * 2.1 * mirrorSign * sens, -1, 1);
    const rawEyeY = clamp((lookUp - lookDown) * 2.1 * sens, -1, 1);

    const rawJaw = g('jawOpen');
    const rawSmile = (g('mouthSmileLeft') + g('mouthSmileRight')) * 0.5;
    const rawFunnel = Math.max(g('mouthFunnel'), g('mouthPucker') * 0.85);
    const rawBrowUp = g('browInnerUp');
    const rawBrowDown = (g('browDownLeft') + g('browDownRight')) * 0.5;
    const cheekSquint = (g('cheekSquintLeft') + g('cheekSquintRight')) * 0.5;

    // 3. Exponential anti-jitter smoothing (faster response for blinks & jaw lip-sync)
    const alphaHead = clamp(1 - this.options.smoothing * 0.85, 0.14, 0.72);
    const alphaFast = clamp(alphaHead * 1.45, 0.35, 0.88);

    this.sHeadX = lerp(this.sHeadX, softLimit(relYaw, 10), alphaHead);
    this.sHeadY = lerp(this.sHeadY, softLimit(relPitch, 10), alphaHead);
    this.sHeadZ = lerp(this.sHeadZ, softLimit(relRoll, 10), alphaHead);
    this.sEyeX = lerp(this.sEyeX, rawEyeX, alphaFast);
    this.sEyeY = lerp(this.sEyeY, rawEyeY, alphaFast);
    this.sBlink = lerp(this.sBlink, blinkAvg, 0.72);
    this.sJaw = lerp(this.sJaw, rawJaw, 0.68);
    this.sSmile = lerp(this.sSmile, rawSmile, 0.42);
    this.sFunnel = lerp(this.sFunnel, rawFunnel, 0.45);
    this.sBrowUp = lerp(this.sBrowUp, rawBrowUp, 0.38);
    this.sBrowDown = lerp(this.sBrowDown, rawBrowDown, 0.38);

    // 4. Discrete zero-collapse Chibi Mouth mapping with hysteresis
    if (this.sJaw > 0.30) {
      if (this.sFunnel > 0.28 && this.sSmile < 0.35) {
        this.currentMouth = 'surprised';
      } else {
        this.currentMouth = 'smile';
      }
    } else if (this.sJaw > 0.12) {
      this.currentMouth = this.sFunnel > 0.34 ? 'surprised' : 'talk';
    } else if (this.sFunnel > 0.42) {
      this.currentMouth = 'surprised';
    } else if (this.sSmile > 0.36) {
      this.currentMouth = 'cat';
    } else if (this.sJaw < 0.08 && this.sSmile < 0.28) {
      this.currentMouth = 'neutral';
    }

    // 5. Crisp 3-stage Eye Blink + Optional Auto-Emotion Linkage
    let eyeState: EyeState = 'normal';
    let autoSticker: StickerState = 'none';
    let autoBlush = clamp(this.sSmile * 0.9, 0, 0.85);
    let autoEarMood = 0.1 + this.sSmile * 0.75 - this.sBrowDown * 0.95;
    let autoTailWag = 0.3 + this.sSmile * 0.65;

    // Sustained big genuine smile triggers happy ^^ eyes + heart!
    if (this.options.autoEmotion && this.sSmile > 0.56 && (cheekSquint > 0.28 || this.sBlink > 0.35)) {
      this.smileHoldFrames = Math.min(18, this.smileHoldFrames + 1);
    } else {
      this.smileHoldFrames = Math.max(0, this.smileHoldFrames - 1);
    }

    if (this.options.autoEmotion && this.sBrowUp > 0.48 && this.sJaw > 0.22) {
      this.surpriseHoldFrames = Math.min(16, this.surpriseHoldFrames + 1);
    } else {
      this.surpriseHoldFrames = Math.max(0, this.surpriseHoldFrames - 1);
    }

    if (this.smileHoldFrames >= 4) {
      eyeState = 'happy';
      autoSticker = 'heart';
      autoBlush = 0.85;
      autoEarMood = 0.95;
      autoTailWag = 0.95;
    } else if (this.surpriseHoldFrames >= 3) {
      eyeState = 'normal';
      autoSticker = 'exclaim';
      autoEarMood = 0.85;
    } else {
      // Pure responsive blink frame mapping
      if (this.sBlink > 0.52) {
        eyeState = 'happy'; // clean closed curved eyelids
      } else if (this.sBlink > 0.28) {
        eyeState = 'blink_half';
      } else {
        eyeState = 'normal';
      }
    }

    this.latest.headX = this.sHeadX;
    this.latest.headY = this.sHeadY;
    this.latest.headZ = this.sHeadZ;
    this.latest.eyeBallX = this.sEyeX;
    this.latest.eyeBallY = this.sEyeY;
    this.latest.blinkAvg = this.sBlink;
    this.latest.jawOpen = this.sJaw;
    this.latest.smileScore = this.sSmile;
    this.latest.funnelScore = this.sFunnel;
    this.latest.browUp = this.sBrowUp;
    this.latest.browDown = this.sBrowDown;
    this.latest.eyeState = eyeState;
    this.latest.mouthState = this.currentMouth;
    this.latest.autoSticker = autoSticker;
    this.latest.autoBlush = autoBlush;
    this.latest.autoEarMood = clamp(autoEarMood, -1, 1);
    this.latest.autoTailWag = clamp(autoTailWag, 0.1, 1);

    return this.latest;
  }
}
