import './style.css';
import {
  CHIBI_EXPRESSIONS,
  CHIBI_PARAM_METAS,
  createDefaultChibiParams,
  type ChibiParams,
  type EyeState,
  type MouthState,
  type NumericParamKey,
  type StickerState,
} from './engine/types';
import { ChibiPhysics } from './engine/physics';
import { WebGL2ChibiRenderer } from './engine/webglRenderer';
import { ChibiLive2DRig } from './engine/rig';
import { ChibiFaceTracker } from './engine/faceTracker';
import { ChibiHandTracker } from './engine/handTracker';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  glyph: string;
  color: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

async function bootstrap() {
  const glCanvas = document.getElementById('chibi-canvas') as HTMLCanvasElement;
  const fxCanvas = document.getElementById('fx-canvas') as HTMLCanvasElement;
  const fxCtx = fxCanvas.getContext('2d')!;
  const loadingOverlay = document.getElementById('loading-overlay')!;
  const fpsBadge = document.getElementById('fps-badge')!;
  const statusDot = document.getElementById('status-dot')!;
  const controlPanel = document.getElementById('control-panel')!;

  // Parse URL params for OBS Browser Source (?obs=1&bg=transparent&face=1)
  const urlParams = new URLSearchParams(window.location.search);
  const obsModeInit = urlParams.get('obs') === '1';
  const bgParam = urlParams.get('bg');
  const autoFaceInit = urlParams.get('face') === '1';

  const bgMap: Record<string, string> = {
    ocean: 'bg-ocean',
    cream: 'bg-cream',
    checker: 'bg-checker',
    chroma: 'bg-chroma',
    transparent: 'bg-transparent',
    custom: 'bg-custom',
  };
  let activeBgClass = (bgParam && bgMap[bgParam]) || (obsModeInit ? 'bg-transparent' : 'bg-ocean');
  document.body.className = activeBgClass + (obsModeInit ? ' obs-mode' : '');

  const renderer = new WebGL2ChibiRenderer(glCanvas);
  const rig = await ChibiLive2DRig.load(renderer, './assets/manifest.json');
  const physics = new ChibiPhysics();
  const faceTracker = new ChibiFaceTracker();
  const handTracker = new ChibiHandTracker();

  loadingOverlay.classList.add('hidden');

  const { width: canvasW, height: canvasH } = rig.manifest.canvas;
  const bounds = rig.manifest.characterBounds;
  const charCx = bounds.x + bounds.w * 0.5;
  const charCy = bounds.y + bounds.h * 0.5;

  let viewScale = 1;
  let viewOffsetX = 0;
  let viewOffsetY = 0;

  function isPanelVisible(): boolean {
    return (
      !controlPanel.classList.contains('collapsed') &&
      !document.body.classList.contains('pet-mode') &&
      !document.body.classList.contains('obs-mode')
    );
  }

  function computeDefaultView() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const panelOpen = isPanelVisible();
    const usableW = panelOpen && w > 820 ? w - 332 : w;
    viewScale = Math.min((usableW * 0.80) / bounds.w, (h * 0.86) / bounds.h);
    const targetCx = panelOpen && w > 820 ? usableW * 0.5 : w * 0.5;
    viewOffsetX = targetCx - w * 0.5 - (charCx - canvasW * 0.5) * viewScale;
    viewOffsetY = -(charCy - canvasH * 0.5) * viewScale;
  }

  function resizeAll() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.resize(w, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.floor(w * dpr);
    fxCanvas.height = Math.floor(h * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resizeAll();
  computeDefaultView();
  window.addEventListener('resize', () => {
    resizeAll();
    computeDefaultView();
  });

  // UI elements
  const chkMouse = document.getElementById('chk-mouse') as HTMLInputElement;
  const chkBlink = document.getElementById('chk-blink') as HTMLInputElement;
  const chkBreath = document.getElementById('chk-breath') as HTMLInputElement;
  const chkPhysics = document.getElementById('chk-physics') as HTMLInputElement;
  const chkWireframe = document.getElementById('chk-wireframe') as HTMLInputElement;
  const chkDemoTalk = document.getElementById('chk-demo-talk') as HTMLInputElement;
  const chkMirror = document.getElementById('chk-mirror') as HTMLInputElement;
  const chkAutoEmotion = document.getElementById('chk-auto-emotion') as HTMLInputElement;
  const chkHandHop = document.getElementById('chk-hand-hop') as HTMLInputElement;
  const rngSens = document.getElementById('rng-sens') as HTMLInputElement;
  const valSens = document.getElementById('val-sens')!;
  const rngSmooth = document.getElementById('rng-smooth') as HTMLInputElement;
  const valSmooth = document.getElementById('val-smooth')!;

  const btnFaceTrack = document.getElementById('btn-face-track') as HTMLButtonElement;
  const btnCalibrate = document.getElementById('btn-calibrate') as HTMLButtonElement;
  const btnCopyObs = document.getElementById('btn-copy-obs') as HTMLButtonElement;
  const trackStatus = document.getElementById('track-status')!;
  const camPreviewWrap = document.getElementById('cam-preview-wrap')!;
  const camPreview = document.getElementById('cam-preview') as HTMLVideoElement;
  const camTelemetry = document.getElementById('cam-telemetry')!;

  const btnMic = document.getElementById('btn-mic') as HTMLButtonElement;
  const btnPat = document.getElementById('btn-pat') as HTMLButtonElement;
  const btnHop = document.getElementById('btn-hop') as HTMLButtonElement;
  const btnEar = document.getElementById('btn-ear') as HTMLButtonElement;
  const btnTail = document.getElementById('btn-tail') as HTMLButtonElement;
  const btnTogglePanel = document.getElementById('btn-toggle-panel') as HTMLButtonElement;
  const btnPetMode = document.getElementById('btn-pet-mode') as HTMLButtonElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const btnSnapshot = document.getElementById('btn-snapshot') as HTMLButtonElement;

  // Custom DOF Background controls
  const stageWrap = document.getElementById('stage-wrap')!;
  const bgImageLayer = document.getElementById('bg-image-layer') as HTMLDivElement;
  const btnBgCustom = document.getElementById('btn-bg-custom') as HTMLButtonElement;
  const btnUploadBg = document.getElementById('btn-upload-bg') as HTMLButtonElement;
  const inputBgFile = document.getElementById('input-bg-file') as HTMLInputElement;
  const bgTuning = document.getElementById('bg-tuning') as HTMLDivElement;
  const rngBgBlur = document.getElementById('rng-bg-blur') as HTMLInputElement;
  const valBgBlur = document.getElementById('val-bg-blur')!;
  const rngBgBright = document.getElementById('rng-bg-bright') as HTMLInputElement;
  const valBgBright = document.getElementById('val-bg-bright')!;
  const rngBgParallax = document.getElementById('rng-bg-parallax') as HTMLInputElement;
  const valBgParallax = document.getElementById('val-bg-parallax')!;

  let hasCustomBg = false;
  let customBgUrl = '';
  let bgBlurPx = 3.0;
  let bgBrightness = 95;
  let bgParallaxScale = 1.0;

  function updateBgVisualStyle(headX = 0, headY = 0) {
    const show = activeBgClass === 'bg-custom' && hasCustomBg;
    bgImageLayer.classList.toggle('hidden', !show);
    bgTuning.classList.toggle('hidden', !show);
    if (!show) return;
    // Counter-parallax shift opposite to character head pose for real 2.5D depth-of-field!
    const tx = -headX * 2.2 * bgParallaxScale;
    const ty = headY * 1.6 * bgParallaxScale;
    bgImageLayer.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(1.06)`;
    bgImageLayer.style.filter = `blur(${bgBlurPx.toFixed(1)}px) brightness(${(bgBrightness / 100).toFixed(2)})`;
  }

  function setCustomBackgroundUrl(url: string, persist = false) {
    if (customBgUrl && customBgUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customBgUrl);
    }
    customBgUrl = url;
    hasCustomBg = true;
    bgImageLayer.style.backgroundImage = `url("${url}")`;
    activeBgClass = 'bg-custom';
    applyBodyClasses();
    bgSwitcher.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btnBgCustom));
    updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
    if (persist) {
      try {
        localStorage.setItem('chibi_whale_custom_bg', url);
      } catch {
        // Ignore quota exceeded for very large DataURLs
      }
    }
  }

  function handleBgFile(file: File) {
    if (!file.type.startsWith('image/')) return;
    const objUrl = URL.createObjectURL(file);
    setCustomBackgroundUrl(objUrl, false);
  }

  btnUploadBg.addEventListener('click', () => inputBgFile.click());
  inputBgFile.addEventListener('change', () => {
    const f = inputBgFile.files?.[0];
    if (f) handleBgFile(f);
    inputBgFile.value = '';
  });

  // Drag & drop any background image right onto the stage!
  stageWrap.addEventListener('dragover', (e) => {
    e.preventDefault();
    stageWrap.classList.add('drag-over');
  });
  stageWrap.addEventListener('dragleave', () => {
    stageWrap.classList.remove('drag-over');
  });
  stageWrap.addEventListener('drop', (e) => {
    e.preventDefault();
    stageWrap.classList.remove('drag-over');
    const f = e.dataTransfer?.files?.[0];
    if (f) handleBgFile(f);
  });

  rngBgBlur.addEventListener('input', () => {
    bgBlurPx = parseFloat(rngBgBlur.value);
    valBgBlur.textContent = `${bgBlurPx.toFixed(1)}px`;
    updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
  });
  rngBgBright.addEventListener('input', () => {
    bgBrightness = parseInt(rngBgBright.value, 10);
    valBgBright.textContent = `${bgBrightness}%`;
    updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
  });
  rngBgParallax.addEventListener('input', () => {
    bgParallaxScale = parseFloat(rngBgParallax.value);
    valBgParallax.textContent = bgParallaxScale.toFixed(2);
    updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
  });

  // Scene preset buttons (Seaside / Bedroom / Conservatory)
  const scenePresets = document.getElementById('scene-presets')!;
  function selectScenePreset(src: string) {
    setCustomBackgroundUrl(src, false);
    scenePresets.querySelectorAll<HTMLButtonElement>('.scene-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.src === src);
    });
  }
  scenePresets.querySelectorAll<HTMLButtonElement>('.scene-pill').forEach((btn) => {
    btn.addEventListener('click', () => selectScenePreset(btn.dataset.src!));
  });

  // Auto-load default seaside preset if present at public/backgrounds/seaside.jpg
  fetch('./backgrounds/seaside.jpg', { method: 'HEAD' })
    .then((r) => {
      if (r.ok) {
        hasCustomBg = true;
        customBgUrl = './backgrounds/seaside.jpg';
        bgImageLayer.style.backgroundImage = `url("${customBgUrl}")`;
        if (activeBgClass === 'bg-custom') updateBgVisualStyle();
      }
    })
    .catch(() => {});

  let activeExprId = 'default';
  const exprBase: ChibiParams = createDefaultChibiParams();
  const currentParams: ChibiParams = createDefaultChibiParams();
  const manualLocked = new Set<NumericParamKey>();

  // Particles
  const particles: Particle[] = [];
  function spawnParticles(sx: number, sy: number, glyph: string, color: string, count = 6) {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 45 + Math.random() * 85;
      particles.push({
        x: sx + (Math.random() - 0.5) * 44,
        y: sy + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 25,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.45,
        size: 13 + Math.random() * 9,
        glyph,
        color,
      });
    }
  }

  function charToScreen(cx: number, cy: number): [number, number] {
    return [
      (cx - canvasW * 0.5) * viewScale + window.innerWidth * 0.5 + viewOffsetX,
      (cy - canvasH * 0.5) * viewScale + window.innerHeight * 0.5 + viewOffsetY,
    ];
  }

  function screenToChar(sx: number, sy: number): [number, number] {
    return [
      (sx - window.innerWidth * 0.5 - viewOffsetX) / viewScale + canvasW * 0.5,
      (sy - window.innerHeight * 0.5 - viewOffsetY) / viewScale + canvasH * 0.5,
    ];
  }

  // Expression buttons (with 1-7 hotkey labels!)
  const exprDock = document.getElementById('expression-dock')!;
  const exprBtns = new Map<string, HTMLButtonElement>();
  CHIBI_EXPRESSIONS.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.className = 'expr-btn' + (preset.id === activeExprId ? ' active' : '');
    btn.innerHTML = `<span class="hotkey">${idx + 1}</span><span>${preset.icon}</span><span>${preset.name}</span>`;
    btn.addEventListener('click', () => applyExpression(preset.id));
    exprDock.appendChild(btn);
    exprBtns.set(preset.id, btn);
  });

  function applyExpression(id: string) {
    const preset = CHIBI_EXPRESSIONS.find((e) => e.id === id);
    if (!preset) return;
    activeExprId = id;
    manualLocked.clear();
    const def = createDefaultChibiParams();
    Object.assign(exprBase, def, preset.overrides);
    exprBase.eyeState = preset.eyeState;
    exprBase.mouthState = preset.mouthState;
    exprBase.stickerState = preset.stickerState;
    for (const [k, btn] of exprBtns) btn.classList.toggle('active', k === id);
    physics.triggerJelly(id === 'surprised' ? 1.5 : -0.9);
  }

  // Sliders
  const sliderList = document.getElementById('param-sliders')!;
  const sliderInputs = new Map<NumericParamKey, HTMLInputElement>();
  const sliderVals = new Map<NumericParamKey, HTMLSpanElement>();
  for (const meta of CHIBI_PARAM_METAS) {
    const row = document.createElement('div');
    row.className = 'slider-row';
    const top = document.createElement('div');
    top.className = 'slider-label';
    const lbl = document.createElement('span');
    lbl.textContent = meta.label;
    const val = document.createElement('span');
    val.className = 'slider-val';
    val.textContent = meta.defaultValue.toFixed(2);
    top.append(lbl, val);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(meta.min);
    inp.max = String(meta.max);
    inp.step = String(meta.step);
    inp.value = String(meta.defaultValue);
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value);
      manualLocked.add(meta.key);
      exprBase[meta.key] = v;
      currentParams[meta.key] = v;
      val.textContent = v.toFixed(2);
    });
    row.append(top, inp);
    sliderList.appendChild(row);
    sliderInputs.set(meta.key, inp);
    sliderVals.set(meta.key, val);
  }

  // Face Tracker Controls
  chkMirror.addEventListener('change', () => {
    faceTracker.options.mirror = chkMirror.checked;
    camPreview.classList.toggle('mirrored', chkMirror.checked);
  });
  chkAutoEmotion.addEventListener('change', () => {
    faceTracker.options.autoEmotion = chkAutoEmotion.checked;
  });
  chkHandHop.addEventListener('change', () => {
    handTracker.enabled = chkHandHop.checked;
    if (chkHandHop.checked && faceTracker.isRunning) {
      handTracker.ensureLoaded().catch((err) => console.warn('HandLandmarker load error:', err));
    } else if (!chkHandHop.checked) {
      handTracker.reset();
    }
  });
  rngSens.addEventListener('input', () => {
    const v = parseFloat(rngSens.value);
    faceTracker.options.sensitivity = v;
    valSens.textContent = v.toFixed(2);
  });
  rngSmooth.addEventListener('input', () => {
    const v = parseFloat(rngSmooth.value);
    faceTracker.options.smoothing = v;
    valSmooth.textContent = v.toFixed(2);
  });

  async function toggleFaceTracking() {
    if (faceTracker.isRunning) {
      faceTracker.stop();
      handTracker.reset();
      btnFaceTrack.classList.remove('running');
      btnFaceTrack.textContent = '📷 开启摄像头面捕';
      trackStatus.textContent = '未开启';
      trackStatus.className = 'track-badge';
      camPreviewWrap.classList.add('hidden');
      statusDot.classList.remove('live');
      return;
    }

    btnFaceTrack.disabled = true;
    btnFaceTrack.textContent = '⏳ 正在启动面捕…';
    trackStatus.textContent = '加载中';
    trackStatus.className = 'track-badge warn';

    try {
      await faceTracker.start(camPreview, (msg) => {
        trackStatus.textContent = msg.includes('加载') ? '加载模型…' : '初始化…';
        camTelemetry.textContent = msg;
      });
      if (chkHandHop.checked) {
        handTracker.enabled = true;
        handTracker.ensureLoaded().catch((err) => console.warn('HandLandmarker load error:', err));
      }
      btnFaceTrack.classList.add('running');
      btnFaceTrack.textContent = '⏹ 停止摄像头面捕';
      trackStatus.textContent = '面捕运行中';
      trackStatus.className = 'track-badge active';
      camPreviewWrap.classList.remove('hidden');
      statusDot.classList.add('live');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      trackStatus.textContent = '启动失败';
      trackStatus.className = 'track-badge warn';
      btnFaceTrack.textContent = '📷 开启摄像头面捕';
      alert(`无法开启摄像头面捕：${msg}`);
    } finally {
      btnFaceTrack.disabled = false;
    }
  }

  btnFaceTrack.addEventListener('click', toggleFaceTracking);

  function doCalibrate() {
    if (!faceTracker.isRunning) return;
    faceTracker.calibrate();
    physics.triggerJelly(-0.7);
    const prev = btnCalibrate.textContent;
    btnCalibrate.textContent = '✓ 已居中';
    setTimeout(() => {
      btnCalibrate.textContent = prev || '🎯 校准';
    }, 1000);
  }
  btnCalibrate.addEventListener('click', doCalibrate);

  // Copy OBS Browser Source Transparent URL
  btnCopyObs.addEventListener('click', async () => {
    const obsUrl = `${window.location.origin}${window.location.pathname}?obs=1&bg=transparent&face=1`;
    try {
      await navigator.clipboard.writeText(obsUrl);
      btnCopyObs.textContent = '✓ 已复制！直接粘贴到 OBS 浏览器源';
    } catch {
      window.prompt('复制以下链接到 OBS 浏览器源（勾选“允许访问摄像头”）：', obsUrl);
    }
    setTimeout(() => {
      btnCopyObs.textContent = '📋 复制 OBS 透明浏览器源链接';
    }, 2400);
  });

  // Temporary reaction state
  let patTimer = 0;

  function triggerHeadPat(sx?: number, sy?: number) {
    patTimer = 2.0;
    physics.triggerJelly(-1.8);
    physics.triggerEarWiggle();
    physics.triggerTailWag();
    const [dx, dy] = sx !== undefined && sy !== undefined ? [sx, sy] : charToScreen(1000, 380);
    spawnParticles(dx, dy, '♥', '#ff94bc', 7);
  }

  function triggerHopAction(sx?: number, sy?: number) {
    physics.triggerHop();
    const [dx, dy] = sx !== undefined && sy !== undefined ? [sx, sy] : charToScreen(1000, 1180);
    spawnParticles(dx, dy, '✦', '#8cc0ff', 6);
  }

  function triggerEarAction() {
    physics.triggerEarWiggle();
    const [dx, dy] = charToScreen(1420, 840);
    spawnParticles(dx, dy, '♪', '#93c5fd', 5);
  }

  function triggerTailAction() {
    physics.triggerTailWag();
    const [dx, dy] = charToScreen(1420, 1420);
    spawnParticles(dx, dy, '○', '#7dd3fc', 6);
  }

  btnPat.addEventListener('click', () => triggerHeadPat());
  btnHop.addEventListener('click', () => triggerHopAction());
  btnEar.addEventListener('click', triggerEarAction);
  btnTail.addEventListener('click', triggerTailAction);

  // Backgrounds
  const bgSwitcher = document.getElementById('bg-switcher')!;
  function applyBodyClasses() {
    const isPet = document.body.classList.contains('pet-mode');
    const isObs = document.body.classList.contains('obs-mode');
    document.body.className = `${activeBgClass}${isPet ? ' pet-mode' : ''}${isObs ? ' obs-mode' : ''}`;
  }
  bgSwitcher.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bg === activeBgClass);
    btn.addEventListener('click', () => {
      const targetBg = btn.dataset.bg!;
      if (targetBg === 'bg-custom' && !hasCustomBg) {
        inputBgFile.click();
        return;
      }
      activeBgClass = targetBg;
      applyBodyClasses();
      bgSwitcher.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
    });
  });

  btnTogglePanel.addEventListener('click', () => {
    controlPanel.classList.toggle('collapsed');
    computeDefaultView();
  });

  function togglePetMode() {
    if (document.body.classList.contains('obs-mode')) {
      document.body.classList.remove('obs-mode');
    }
    const active = document.body.classList.toggle('pet-mode');
    btnPetMode.classList.toggle('active', active);
    btnPetMode.textContent = active ? '✕ 退出纯净' : '🐳 纯净模式';
    computeDefaultView();
  }
  btnPetMode.addEventListener('click', togglePetMode);

  // Double-click canvas exits OBS hidden mode if needed
  glCanvas.addEventListener('dblclick', () => {
    if (document.body.classList.contains('obs-mode')) {
      document.body.classList.remove('obs-mode');
      computeDefaultView();
    }
  });

  btnReset.addEventListener('click', () => {
    applyExpression('default');
    computeDefaultView();
  });

  btnSnapshot.addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `chibi_whale_${Date.now()}.png`;
    a.href = glCanvas.toDataURL('image/png');
    a.click();
  });

  // Streamer Keyboard Hotkeys (1-7 expressions, Q/W/E/R actions, C calibrate, P pet mode)
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= String(CHIBI_EXPRESSIONS.length)) {
      const idx = parseInt(key, 10) - 1;
      applyExpression(CHIBI_EXPRESSIONS[idx].id);
    } else if (key === 'q') {
      triggerHeadPat();
    } else if (key === 'w') {
      triggerHopAction();
    } else if (key === 'e') {
      triggerEarAction();
    } else if (key === 'r') {
      triggerTailAction();
    } else if (key === 'c') {
      doCalibrate();
    } else if (key === 'p') {
      togglePetMode();
    }
  });

  // Microphone Lip-Sync (works standalone OR layered over face tracking!)
  let micActive = false;
  let micStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let freqData: Uint8Array<ArrayBuffer> | null = null;

  btnMic.addEventListener('click', async () => {
    if (micActive) {
      micActive = false;
      micStream?.getTracks().forEach((t) => t.stop());
      await audioCtx?.close();
      micStream = null;
      audioCtx = null;
      analyser = null;
      btnMic.classList.remove('active');
      btnMic.textContent = '🎙 开启麦克风口型增强';
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaStreamSource(micStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      micActive = true;
      btnMic.classList.add('active');
      btnMic.textContent = '⏹ 停止麦克风口型';
    } catch {
      alert('无法访问麦克风，可使用摄像头面捕或「模拟说话」。');
    }
  });

  // Pointer tracking + drag pan + hit-zones + wheel zoom
  let normMouseX = 0;
  let normMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;

  window.addEventListener('pointermove', (e) => {
    normMouseX = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    normMouseY = clamp(-((e.clientY / window.innerHeight) * 2 - 1), -1, 1);
    if (isDragging) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 5) dragMoved = true;
      viewOffsetX += dx;
      viewOffsetY += dy;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    }
  });

  glCanvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
  });

  window.addEventListener('pointerup', (e) => {
    if (isDragging && !dragMoved && e.target === glCanvas) {
      const [cx, cy] = screenToChar(e.clientX, e.clientY);
      if (cx > 1240 && cx < 1600 && cy > 1280 && cy < 1600) {
        physics.triggerTailWag();
        spawnParticles(e.clientX, e.clientY, '○', '#7dd3fc', 6);
      } else if (((cx > 430 && cx < 660) || (cx > 1290 && cx < 1600)) && cy > 700 && cy < 1010) {
        physics.triggerEarWiggle();
        spawnParticles(e.clientX, e.clientY, '♪', '#93c5fd', 5);
      } else if (cx > 650 && cx < 1350 && cy > 240 && cy < 760) {
        triggerHeadPat(e.clientX, e.clientY);
      } else if (cx > 640 && cx < 1360 && cy >= 1060 && cy < 1800) {
        triggerHopAction(e.clientX, e.clientY);
      } else if (cx > 680 && cx < 1320 && cy >= 760 && cy < 1060) {
        physics.triggerJelly(-1.3);
        spawnParticles(e.clientX, e.clientY, '♥', '#ff94bc', 4);
      }
    }
    isDragging = false;
  });

  glCanvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 1 / 1.09;
      const newScale = clamp(viewScale * factor, 0.25, 2.8);
      const mx = e.clientX - window.innerWidth * 0.5;
      const my = e.clientY - window.innerHeight * 0.5;
      const ratio = newScale / viewScale;
      viewOffsetX = mx - (mx - viewOffsetX) * ratio;
      viewOffsetY = my - (my - viewOffsetY) * ratio;
      viewScale = newScale;
    },
    { passive: false }
  );

  // Auto-start face tracking if ?face=1 was passed
  if (autoFaceInit) {
    toggleFaceTracking();
  }

  // Frame-based natural blinking state machine (used when face tracking is OFF)
  let blinkCooldown = 2.8;
  let blinkTimer = -1;

  let lastTs = performance.now();
  let elapsed = 0;
  let frames = 0;
  let fpsClock = 0;

  function drawParticles(dt: number) {
    fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
      fxCtx.save();
      fxCtx.globalAlpha = 1 - p.life / p.maxLife;
      fxCtx.fillStyle = p.color;
      fxCtx.font = `bold ${Math.round(p.size)}px sans-serif`;
      fxCtx.textAlign = 'center';
      fxCtx.fillText(p.glyph, p.x, p.y);
      fxCtx.restore();
    }
  }

  function tick(now: number) {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    elapsed += dt;

    // Step MediaPipe webcam face tracker + hand gesture tracker if active
    const face = faceTracker.update(now);
    const hand = faceTracker.isRunning ? handTracker.update(camPreview, now) : handTracker.latest;

    // Raise-hand gesture -> instant chibi hop + cheerful sparkles!
    if (faceTracker.isRunning && hand.hopTriggered) {
      triggerHopAction();
    }

    frames++;
    fpsClock += dt;
    if (fpsClock >= 0.5) {
      const rFps = Math.round(frames / fpsClock);
      if (faceTracker.isRunning) {
        const handNote = chkHandHop.checked
          ? hand.handRaised
            ? ' · 🖐 举手小跳!'
            : hand.detected
              ? ' · 🖐 识别到手'
              : handTracker.ready
                ? ' · 🖐 手势就绪'
                : ' · 🖐 加载中'
          : '';
        fpsBadge.textContent = `${rFps} FPS · 面捕 ${face.detected ? `${face.fps} FPS` : '未检测到人脸'}${handNote}`;
        camTelemetry.textContent = face.detected
          ? `追踪中 ${face.fps} FPS | X:${face.headX.toFixed(1)}° Y:${face.headY.toFixed(1)}°${hand.detected ? ' | 🖐手势' : ''}`
          : '未检测到人脸，请正对摄像头';
        trackStatus.textContent = face.detected ? `追踪中 ${face.fps} FPS` : '未检测到人脸';
        trackStatus.className = face.detected ? 'track-badge active' : 'track-badge warn';
      } else {
        fpsBadge.textContent = `${rFps} FPS · 零穿帮稳态引擎`;
      }
      frames = 0;
      fpsClock = 0;
    }

    const mAlpha = 1 - Math.exp(-dt * 9);
    smoothMouseX = lerp(smoothMouseX, chkMouse.checked ? normMouseX : 0, mAlpha);
    smoothMouseY = lerp(smoothMouseY, chkMouse.checked ? normMouseY : 0, mAlpha);

    const target: ChibiParams = { ...exprBase };
    let effectiveEye: EyeState = target.eyeState;
    let effectiveMouth: MouthState = target.mouthState;
    let effectiveSticker: StickerState = target.stickerState;

    const usingLiveFace = faceTracker.isRunning && face.detected;

    if (usingLiveFace) {
      // Real-time webcam face tracking drives head 2.5D pose & gaze!
      if (!manualLocked.has('ParamAngleX')) target.ParamAngleX = face.headX;
      if (!manualLocked.has('ParamAngleY')) target.ParamAngleY = face.headY;
      if (!manualLocked.has('ParamAngleZ')) target.ParamAngleZ = face.headZ;
      if (!manualLocked.has('ParamEyeBallX')) target.ParamEyeBallX = face.eyeBallX;
      if (!manualLocked.has('ParamEyeBallY')) target.ParamEyeBallY = face.eyeBallY;

      // In default expression mode (1), webcam drives eyes, mouth, blush, ears, and auto-emotions!
      // When streamer selects manual expression override (2-7), keep their chosen preset eyes/sticker
      // while STILL letting live speech move the mouth & live head motion turn the head!
      if (activeExprId === 'default') {
        effectiveEye = face.eyeState;
        effectiveMouth = face.mouthState;
        effectiveSticker = face.autoSticker;
        if (!manualLocked.has('ParamBlush')) target.ParamBlush = face.autoBlush;
        if (!manualLocked.has('ParamEarMood')) target.ParamEarMood = face.autoEarMood;
        if (!manualLocked.has('ParamTailWag')) target.ParamTailWag = face.autoTailWag;
      } else {
        // Still allow live talking mouth when speaking even during preset emotion (unless sleepy)
        if (activeExprId !== 'sleepy' && face.jawOpen > 0.14) {
          effectiveMouth = face.mouthState;
        }
      }
    } else if (chkMouse.checked) {
      if (!manualLocked.has('ParamAngleX')) target.ParamAngleX = clamp(target.ParamAngleX + smoothMouseX * 8.5, -10, 10);
      if (!manualLocked.has('ParamAngleY')) target.ParamAngleY = clamp(target.ParamAngleY + smoothMouseY * 7.5, -10, 10);
      if (!manualLocked.has('ParamAngleZ')) target.ParamAngleZ = clamp(target.ParamAngleZ + smoothMouseX * 4.5, -10, 10);
      if (!manualLocked.has('ParamEyeBallX')) target.ParamEyeBallX = clamp(smoothMouseX * 0.9, -1, 1);
      if (!manualLocked.has('ParamEyeBallY')) target.ParamEyeBallY = clamp(smoothMouseY * 0.8, -1, 1);
    }

    // While user holds a hand raised high, lift chibi's arms & boost tail/ear cheerfulness!
    if (faceTracker.isRunning && chkHandHop.checked && hand.handRaised) {
      if (!manualLocked.has('ParamArmWave')) target.ParamArmWave = Math.max(target.ParamArmWave, 0.72);
      if (!manualLocked.has('ParamEarMood')) target.ParamEarMood = Math.max(target.ParamEarMood, 0.85);
      if (!manualLocked.has('ParamTailWag')) target.ParamTailWag = Math.max(target.ParamTailWag, 0.90);
    }

    // Gentle jelly breathing
    if (chkBreath.checked && !manualLocked.has('ParamBreath')) {
      target.ParamBreath = 0.5 + 0.5 * Math.sin(elapsed * 2.1);
    }

    // Head-pat override
    if (patTimer > 0) {
      patTimer = Math.max(0, patTimer - dt);
      effectiveEye = 'happy';
      effectiveMouth = 'smile';
      effectiveSticker = 'heart';
      target.ParamBlush = 0.95;
      target.ParamEarMood = 1.0;
      target.ParamTailWag = 1.0;
      target.ParamArmWave = 0.55;
      target.ParamAngleZ = clamp(Math.sin(elapsed * 9) * 5.5, -10, 10);
    }

    // Auto-blink ONLY when face tracking is NOT actively tracking eyes
    if (!usingLiveFace && chkBlink.checked && effectiveEye === 'normal') {
      if (blinkTimer < 0) {
        blinkCooldown -= dt;
        if (blinkCooldown <= 0) blinkTimer = 0;
      } else {
        blinkTimer += dt;
        if (blinkTimer < 0.045) effectiveEye = 'blink_half';
        else if (blinkTimer < 0.135) effectiveEye = 'happy';
        else if (blinkTimer < 0.185) effectiveEye = 'blink_half';
        else {
          blinkTimer = -1;
          blinkCooldown = 2.5 + Math.random() * 3.2;
        }
      }
    }

    // Microphone Lip-Sync (overrides or enhances camera lip-sync when mic volume is audible!)
    if (micActive && analyser && freqData) {
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      for (let i = 2; i < 36; i++) sum += freqData[i];
      const level = clamp((sum / 34 - 14) / 85, 0, 1);
      if (level >= 0.16) {
        if (level < 0.44) effectiveMouth = 'talk';
        else if (level < 0.74) effectiveMouth = 'smile';
        else effectiveMouth = 'surprised';
      } else if (!usingLiveFace) {
        effectiveMouth = target.mouthState;
      }
    } else if (chkDemoTalk.checked && !usingLiveFace) {
      const wave = Math.sin(elapsed * 11.0) * 0.55 + Math.sin(elapsed * 6.4) * 0.45;
      const pause = Math.sin(elapsed * 2.2) > -0.35;
      if (!pause || wave < -0.15) effectiveMouth = 'neutral';
      else if (wave < 0.35) effectiveMouth = 'talk';
      else if (wave < 0.72) effectiveMouth = 'smile';
      else effectiveMouth = 'surprised';
    }

    // Smooth numeric interpolation
    const k = 1 - Math.exp(-dt * 16);
    for (const meta of CHIBI_PARAM_METAS) {
      const key = meta.key;
      currentParams[key] = lerp(currentParams[key], target[key], k);
      const inp = sliderInputs.get(key);
      const val = sliderVals.get(key);
      if (inp && val && document.activeElement !== inp) {
        inp.value = String(currentParams[key]);
        val.textContent = currentParams[key].toFixed(2);
      }
    }
    currentParams.eyeState = effectiveEye;
    currentParams.mouthState = effectiveMouth;
    currentParams.stickerState = effectiveSticker;

    const physState = physics.update(currentParams, dt, chkPhysics.checked);
    rig.update(currentParams, physState);
    if (activeBgClass === 'bg-custom' && hasCustomBg) {
      updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
    }

    renderer.render(
      rig.meshes,
      canvasW,
      canvasH,
      viewScale,
      viewOffsetX,
      viewOffsetY,
      chkWireframe.checked
    );
    drawParticles(dt);

    requestAnimationFrame(tick);
  }

  // Optional Promo Video Director API (used by scripts/render_promo.mjs for crisp real-footage capture)
  const promoOverlay = document.getElementById('promo-overlay')!;
  const promoTag = document.getElementById('promo-tag')!;
  const promoTitle = document.getElementById('promo-title')!;
  const promoSub = document.getElementById('promo-sub')!;
  const promoBadge = document.getElementById('promo-badge')!;
  const promoBadgeText = document.getElementById('promo-badge-text')!;

  (window as unknown as Record<string, unknown>).__chibiPromo = {
    setCaption(tag: string, title: string, sub: string) {
      if (!title) {
        promoOverlay.classList.add('hidden');
        return;
      }
      promoTag.textContent = tag;
      promoTitle.textContent = title;
      promoSub.textContent = sub;
      promoSub.style.display = sub ? 'block' : 'none';
      promoOverlay.classList.remove('hidden');
    },
    setBadge(text: string) {
      if (!text) {
        promoBadge.classList.add('hidden');
        return;
      }
      promoBadgeText.textContent = text;
      promoBadge.classList.remove('hidden');
    },
    setExpression(id: string) {
      applyExpression(id);
    },
    setWireframe(on: boolean) {
      chkWireframe.checked = on;
    },
    setDemoTalk(on: boolean) {
      chkDemoTalk.checked = on;
    },
    setLook(nx: number, ny: number) {
      chkMouse.checked = true;
      normMouseX = clamp(nx, -1, 1);
      normMouseY = clamp(ny, -1, 1);
    },
    setBgSolid(cls: string) {
      activeBgClass = cls;
      applyBodyClasses();
      updateBgVisualStyle(currentParams.ParamAngleX, currentParams.ParamAngleY);
    },
    setScene(src: string, blur = 2.5, bright = 96, parallax = 1.4) {
      bgBlurPx = blur;
      bgBrightness = bright;
      bgParallaxScale = parallax;
      selectScenePreset(src);
    },
    setObsChrome(hidden: boolean) {
      document.body.classList.toggle('obs-mode', hidden);
      computeDefaultView();
    },
    setViewZoom(zoomMul = 1.0, offsetX = 0, offsetY = 0) {
      computeDefaultView();
      viewScale *= zoomMul;
      viewOffsetX += offsetX;
      viewOffsetY += offsetY;
    },
    pat() {
      triggerHeadPat();
    },
    hop() {
      triggerHopAction();
    },
    ear() {
      triggerEarAction();
    },
    tail() {
      triggerTailAction();
    },
  };

  requestAnimationFrame(tick);
}

bootstrap().catch((err) => {
  console.error(err);
  const el = document.querySelector('.loader-text');
  if (el) el.textContent = `加载失败: ${String(err)}`;
});
