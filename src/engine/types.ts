export interface LayerManifestEntry {
  id: string;
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  group: string;
  z: number;
  pivot: [number, number];
  clipTo?: string;
  visibleDefault: boolean;
}

export interface CharacterManifest {
  canvas: { width: number; height: number };
  characterBounds: { x: number; y: number; w: number; h: number };
  headPivot: [number, number];
  groundPivot: [number, number];
  layers: LayerManifestEntry[];
}

export type EyeState = 'normal' | 'blink_half' | 'happy' | 'star' | 'teary';
export type MouthState = 'neutral' | 'cat' | 'smile' | 'surprised' | 'talk';
export type StickerState = 'none' | 'heart' | 'bubble' | 'exclaim' | 'sweat';

export interface ChibiParams {
  // Strictly clamped safe-zone 2.5D head angles (zero hair/face distortion!)
  ParamAngleX: number;    // -10 .. 10
  ParamAngleY: number;    // -10 .. 10
  ParamAngleZ: number;    // -10 .. 10
  ParamEyeBallX: number;  // -1 .. 1
  ParamEyeBallY: number;  // -1 .. 1
  ParamBreath: number;    // 0 .. 1
  ParamArmWave: number;   // -1 .. 1 (wave / cheer)
  ParamEarMood: number;   // -1 (droop) .. 1 (perky flutter)
  ParamTailWag: number;   // 0 .. 1 (wag energy)
  ParamBlush: number;     // 0 .. 1 (extra blush overlay opacity)
  // Discrete zero-collapse facial states
  eyeState: EyeState;
  mouthState: MouthState;
  stickerState: StickerState;
}

export type NumericParamKey =
  | 'ParamAngleX'
  | 'ParamAngleY'
  | 'ParamAngleZ'
  | 'ParamEyeBallX'
  | 'ParamEyeBallY'
  | 'ParamBreath'
  | 'ParamArmWave'
  | 'ParamEarMood'
  | 'ParamTailWag'
  | 'ParamBlush';

export interface ParamMeta {
  key: NumericParamKey;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export const CHIBI_PARAM_METAS: ParamMeta[] = [
  { key: 'ParamAngleX', label: '头部左右 X (限幅 ±10°)', min: -10, max: 10, step: 0.2, defaultValue: 0 },
  { key: 'ParamAngleY', label: '头部上下 Y (限幅 ±10°)', min: -10, max: 10, step: 0.2, defaultValue: 0 },
  { key: 'ParamAngleZ', label: '呆萌歪头 Z (限幅 ±10°)', min: -10, max: 10, step: 0.2, defaultValue: 0 },
  { key: 'ParamEyeBallX', label: '视线左右 X', min: -1, max: 1, step: 0.02, defaultValue: 0 },
  { key: 'ParamEyeBallY', label: '视线上下 Y', min: -1, max: 1, step: 0.02, defaultValue: 0 },
  { key: 'ParamBreath', label: '果冻呼吸起伏', min: 0, max: 1, step: 0.01, defaultValue: 0.5 },
  { key: 'ParamArmWave', label: '双臂挥手/举高', min: -1, max: 1, step: 0.02, defaultValue: 0 },
  { key: 'ParamEarMood', label: '鲸鱼鳍耳情绪', min: -1, max: 1, step: 0.02, defaultValue: 0.1 },
  { key: 'ParamTailWag', label: '尾巴摇摆活力', min: 0, max: 1, step: 0.02, defaultValue: 0.35 },
  { key: 'ParamBlush', label: '害羞红晕加强', min: 0, max: 1, step: 0.02, defaultValue: 0 },
];

export function createDefaultChibiParams(): ChibiParams {
  return {
    ParamAngleX: 0,
    ParamAngleY: 0,
    ParamAngleZ: 0,
    ParamEyeBallX: 0,
    ParamEyeBallY: 0,
    ParamBreath: 0.5,
    ParamArmWave: 0,
    ParamEarMood: 0.1,
    ParamTailWag: 0.35,
    ParamBlush: 0,
    eyeState: 'normal',
    mouthState: 'neutral',
    stickerState: 'none',
  };
}

export interface ChibiExpression {
  id: string;
  name: string;
  icon: string;
  eyeState: EyeState;
  mouthState: MouthState;
  stickerState: StickerState;
  overrides: Partial<Pick<ChibiParams, NumericParamKey>>;
}

export const CHIBI_EXPRESSIONS: ChibiExpression[] = [
  {
    id: 'default',
    name: '默认日常',
    icon: '✦',
    eyeState: 'normal',
    mouthState: 'neutral',
    stickerState: 'none',
    overrides: { ParamBlush: 0, ParamEarMood: 0.1, ParamTailWag: 0.35, ParamArmWave: 0 },
  },
  {
    id: 'happy',
    name: '开心弯月',
    icon: '☺',
    eyeState: 'happy',
    mouthState: 'smile',
    stickerState: 'heart',
    overrides: { ParamBlush: 0.85, ParamEarMood: 0.85, ParamTailWag: 0.95, ParamArmWave: 0.45 },
  },
  {
    id: 'starry',
    name: '闪亮星星',
    icon: '★',
    eyeState: 'star',
    mouthState: 'cat',
    stickerState: 'bubble',
    overrides: { ParamBlush: 0.7, ParamEarMood: 1.0, ParamTailWag: 1.0, ParamArmWave: 0.65 },
  },
  {
    id: 'cat',
    name: '猫猫得意',
    icon: 'ω',
    eyeState: 'normal',
    mouthState: 'cat',
    stickerState: 'none',
    overrides: { ParamBlush: 0.45, ParamEarMood: 0.55, ParamTailWag: 0.65, ParamAngleZ: 4.5 },
  },
  {
    id: 'teary',
    name: '委屈泪眼',
    icon: '💧',
    eyeState: 'teary',
    mouthState: 'surprised',
    stickerState: 'sweat',
    overrides: { ParamBlush: 0.75, ParamEarMood: -0.95, ParamTailWag: 0.12, ParamAngleY: -4 },
  },
  {
    id: 'surprised',
    name: '微微惊讶',
    icon: '!',
    eyeState: 'normal',
    mouthState: 'surprised',
    stickerState: 'exclaim',
    overrides: { ParamBlush: 0.25, ParamEarMood: 0.75, ParamTailWag: 0.5, ParamArmWave: 0.35 },
  },
  {
    id: 'sleepy',
    name: '困倦半闭',
    icon: '☾',
    eyeState: 'blink_half',
    mouthState: 'neutral',
    stickerState: 'none',
    overrides: { ParamBlush: 0.15, ParamEarMood: -0.55, ParamTailWag: 0.1, ParamAngleZ: -4.5 },
  },
];
