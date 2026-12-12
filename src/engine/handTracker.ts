import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export interface HandGestureFrame {
  detected: boolean;
  handCount: number;
  highestY: number;     // 0 (top of frame) .. 1 (bottom of frame)
  handRaised: boolean;  // true while a hand is held high in upper frame
  hopTriggered: boolean;// one-shot edge trigger when user lifts hand upward
}

interface Sample {
  t: number;
  y: number;
}

/**
 * Local MediaPipe HandLandmarker gesture recognizer sharing the webcam stream with ChibiFaceTracker.
 * Detects upward hand lifts ("手往上抬") to trigger the chibi hop cleanly without false positives.
 */
export class ChibiHandTracker {
  private landmarker: HandLandmarker | null = null;
  private loadingPromise: Promise<void> | null = null;
  private lastDetectMs = 0;
  private lastVideoTime = -1;

  // Vertical motion history for upward-velocity detection
  private history: Sample[] = [];
  private wasHigh = false;
  private cooldownUntil = 0;

  public enabled = true;
  public ready = false;

  public latest: HandGestureFrame = {
    detected: false,
    handCount: 0,
    highestY: 1,
    handRaised: false,
    hopTriggered: false,
  };

  public async ensureLoaded(): Promise<void> {
    if (this.landmarker) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/hand_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      }
      this.ready = true;
    })();

    return this.loadingPromise;
  }

  public reset(): void {
    this.history = [];
    this.wasHigh = false;
    this.cooldownUntil = 0;
    this.lastVideoTime = -1;
    this.latest = {
      detected: false,
      handCount: 0,
      highestY: 1,
      handRaised: false,
      hopTriggered: false,
    };
  }

  /**
   * Call once per animation frame with the active webcam <video> element.
   * Throttled to ~18 FPS so GPU/CPU stays super smooth alongside face tracking.
   */
  public update(video: HTMLVideoElement | null, nowMs: number): HandGestureFrame {
    this.latest.hopTriggered = false;

    if (!this.enabled || !this.landmarker || !video || video.readyState < 2) {
      this.latest.detected = false;
      this.latest.handCount = 0;
      this.latest.handRaised = false;
      return this.latest;
    }

    // Throttle detection to ~55ms intervals (~18 FPS) & skip duplicate video frames
    if (nowMs - this.lastDetectMs < 55 || video.currentTime === this.lastVideoTime) {
      return this.latest;
    }
    this.lastDetectMs = nowMs;
    this.lastVideoTime = video.currentTime;

    const res = this.landmarker.detectForVideo(video, nowMs);
    const hands = res.landmarks ?? [];
    if (hands.length === 0) {
      this.latest.detected = false;
      this.latest.handCount = 0;
      this.latest.highestY = 1;
      this.latest.handRaised = false;
      this.wasHigh = false;
      // Clear stale history if hand left frame for > 350ms
      if (this.history.length > 0 && nowMs - this.history[this.history.length - 1].t > 350) {
        this.history = [];
      }
      return this.latest;
    }

    // Compute highest hand palm/finger Y across detected hands (0 = top, 1 = bottom)
    let minY = 1.0;
    for (const lm of hands) {
      // Average wrist (0), middle MCP (9), and middle tip (12) for stable palm height
      const palmY = lm[0].y * 0.35 + lm[9].y * 0.40 + lm[12].y * 0.25;
      if (palmY < minY) minY = palmY;
    }

    this.latest.detected = true;
    this.latest.handCount = hands.length;
    this.latest.highestY = minY;
    this.latest.handRaised = minY < 0.48;

    // Push sample and retain recent 320ms window
    this.history.push({ t: nowMs, y: minY });
    while (this.history.length > 0 && nowMs - this.history[0].t > 320) {
      this.history.shift();
    }

    // Trigger condition A: Fast upward lift gesture (dy <= -0.10 within 320ms, ending in upper 72%)
    let maxRecentY = minY;
    for (const s of this.history) {
      if (s.y > maxRecentY) maxRecentY = s.y;
    }
    const upwardDelta = maxRecentY - minY; // positive when moving UP
    const fastLift = upwardDelta >= 0.105 && minY < 0.72;

    // Trigger condition B: Raising hand cleanly across the upper threshold (y < 0.44)
    const crossedHigh = !this.wasHigh && minY < 0.44;
    if (minY < 0.44) {
      this.wasHigh = true;
    } else if (minY > 0.54) {
      this.wasHigh = false;
    }

    if ((fastLift || crossedHigh) && nowMs >= this.cooldownUntil) {
      this.latest.hopTriggered = true;
      this.cooldownUntil = nowMs + 850; // Prevent double-bounce spam
      this.history = [{ t: nowMs, y: minY }];
    }

    return this.latest;
  }
}
