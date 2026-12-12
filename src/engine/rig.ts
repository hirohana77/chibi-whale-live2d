import type { CharacterManifest, ChibiParams, LayerManifestEntry } from './types';
import type { ChibiPhysicsState } from './physics';
import type { RenderMesh, WebGL2ChibiRenderer } from './webglRenderer';

interface LayerGrid {
  entry: LayerManifestEntry;
  cols: number;
  rows: number;
  basePositions: Float32Array;
  mesh: RenderMesh;
}

function getGridResolution(id: string): [number, number] {
  if (id === 'tail') return [8, 5];
  if (id === 'back_hair_l' || id === 'back_hair_r') return [4, 6];
  if (id === 'ahoge') return [5, 5];
  if (id === 'body_dress_legs') return [5, 6];
  // Rigid crisp layers use lightweight 2x2 / 3x3 grids — zero distortion!
  return [3, 3];
}

function buildGrid(entry: LayerManifestEntry, texture: WebGLTexture): LayerGrid {
  const [cols, rows] = getGridResolution(entry.id);
  const vCount = (cols + 1) * (rows + 1);
  const basePositions = new Float32Array(vCount * 2);
  const positions = new Float32Array(vCount * 2);
  const uvs = new Float32Array(vCount * 2);

  let vi = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const py = entry.y + v * entry.h;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const px = entry.x + u * entry.w;
      basePositions[vi * 2] = px;
      basePositions[vi * 2 + 1] = py;
      positions[vi * 2] = px;
      positions[vi * 2 + 1] = py;
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = v;
      vi++;
    }
  }

  const indices: number[] = [];
  const wireIndices: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * (cols + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (cols + 1);
      const i3 = i2 + 1;
      indices.push(i0, i1, i2, i1, i3, i2);
      wireIndices.push(i0, i1, i0, i2, i1, i2);
      if (c === cols - 1) wireIndices.push(i1, i3);
      if (r === rows - 1) wireIndices.push(i2, i3);
    }
  }

  return {
    entry,
    cols,
    rows,
    basePositions,
    mesh: {
      id: entry.id,
      texture,
      positions,
      uvs,
      indices: new Uint16Array(indices),
      wireIndices: new Uint16Array(wireIndices),
      opacity: entry.visibleDefault ? 1 : 0,
      visible: entry.visibleDefault,
      clipTo: entry.clipTo,
    },
  };
}

function rotate2D(x: number, y: number, px: number, py: number, rad: number): [number, number] {
  const dx = x - px;
  const dy = y - py;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Zero-Collapse Chibi Live2D Rig:
 * - Strictly bounded ±10° 2.5D head parallax + gentle roll (no distorted meshes!)
 * - Pure sprite-swap facial expressions (every emotion stays 100% artist-drawn crisp)
 * - Volume-preserving Jelly Squash & Stretch + Hop physics
 * - Lively accessory pivots: Ahoge, Whale-Fin Ears, Wagging Whale Tail, A-Pose Arms
 */
export class ChibiLive2DRig {
  private grids: LayerGrid[] = [];
  public meshes: RenderMesh[] = [];

  constructor(public manifest: CharacterManifest, textures: Map<string, WebGLTexture>) {
    const sorted = [...manifest.layers].sort((a, b) => a.z - b.z);
    for (const entry of sorted) {
      const tex = textures.get(entry.id);
      if (!tex) throw new Error(`Missing texture: ${entry.id}`);
      const g = buildGrid(entry, tex);
      this.grids.push(g);
      this.meshes.push(g.mesh);
    }
  }

  public static async load(
    renderer: WebGL2ChibiRenderer,
    manifestUrl = './assets/manifest.json'
  ): Promise<ChibiLive2DRig> {
    const resp = await fetch(manifestUrl);
    if (!resp.ok) throw new Error(`Failed to load manifest: ${resp.status}`);
    const manifest = (await resp.json()) as CharacterManifest;
    const textures = new Map<string, WebGLTexture>();
    await Promise.all(
      manifest.layers.map(
        (layer) =>
          new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              textures.set(layer.id, renderer.createTexture(img));
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load ${layer.file}`));
            img.src = `./${layer.file}`;
          })
      )
    );
    return new ChibiLive2DRig(manifest, textures);
  }

  public update(params: ChibiParams, phys: ChibiPhysicsState): void {
    const [headPx, headPy] = this.manifest.headPivot;
    const [gndPx, gndPy] = this.manifest.groundPivot;

    // Clamped safe-zone head drivers (-1 .. 1)
    const hYaw = clamp(params.ParamAngleX, -10, 10) / 10;
    const hPitch = clamp(params.ParamAngleY, -10, 10) / 10;
    const hRollRad = (clamp(params.ParamAngleZ, -10, 10) * Math.PI) / 180;

    // Global Jelly Squash & Stretch anchored at feet (gndPx, gndPy) + Hop
    const jellyY = 1.0 + phys.jelly;
    const jellyX = 1.0 - phys.jelly * 0.62;
    const hopY = phys.hopY;
    const breathShiftY = -(params.ParamBreath - 0.5) * 14;
    const bodySwayRad = hYaw * 0.025;

    const applyGlobalJelly = (x: number, y: number): [number, number] => {
      const [rx, ry] = rotate2D(x, y, gndPx, gndPy, bodySwayRad);
      const sx = gndPx + (rx - gndPx) * jellyX;
      const sy = gndPy + (ry - gndPy) * jellyY + hopY;
      return [sx, sy];
    };

    // Clean linear 2.5D head parallax + crisp rigid roll around neck pivot (ZERO warping!)
    const applyHeadTransform = (x: number, y: number, depth: number): [number, number] => {
      const px = x + hYaw * 20 * depth;
      const py = y - hPitch * 16 * depth + breathShiftY;
      const [rx, ry] = rotate2D(px, py, headPx, headPy + breathShiftY, hRollRad);
      return applyGlobalJelly(rx + hYaw * 8, ry - hPitch * 6);
    };

    // Determine exact visible sprite layers for current facial state
    const activeEye = params.eyeState;
    const activeMouth = params.mouthState;
    const activeSticker = params.stickerState;

    for (const grid of this.grids) {
      const { entry, basePositions, mesh, cols, rows } = grid;
      const id = entry.id;
      const pos = mesh.positions;
      const [pivX, pivY] = entry.pivot;

      // 1. Visibility & opacity routing (clean zero-collapse sprite swaps!)
      mesh.visible = true;
      mesh.opacity = 1.0;

      if (id === 'eye_r_sclera' || id === 'eye_r_iris' || id === 'eye_l_sclera' || id === 'eye_l_iris' || id === 'eyes_normal_lashes') {
        mesh.visible = activeEye === 'normal';
      } else if (id === 'eyes_blink_half') {
        mesh.visible = activeEye === 'blink_half';
      } else if (id === 'eyes_happy') {
        mesh.visible = activeEye === 'happy';
      } else if (id === 'eyes_star') {
        mesh.visible = activeEye === 'star';
      } else if (id === 'eyes_teary') {
        mesh.visible = activeEye === 'teary';
      } else if (id === 'mouth_neutral') {
        mesh.visible = activeMouth === 'neutral';
      } else if (id === 'mouth_cat') {
        mesh.visible = activeMouth === 'cat';
      } else if (id === 'mouth_smile') {
        mesh.visible = activeMouth === 'smile';
      } else if (id === 'mouth_surprised') {
        mesh.visible = activeMouth === 'surprised';
      } else if (id === 'mouth_talk') {
        mesh.visible = activeMouth === 'talk';
      } else if (id === 'blush_overlay') {
        mesh.opacity = clamp(params.ParamBlush, 0, 1);
        mesh.visible = mesh.opacity > 0.01;
      } else if (id.startsWith('sticker_')) {
        const key = id.replace('sticker_', '');
        mesh.visible = activeSticker === key && phys.stickerScale > 0.02;
        mesh.opacity = clamp(phys.stickerScale, 0, 1);
      }

      if (!mesh.visible) continue;

      const vCount = (cols + 1) * (rows + 1);
      for (let i = 0; i < vCount; i++) {
        const bx = basePositions[i * 2];
        const by = basePositions[i * 2 + 1];
        const u = (i % (cols + 1)) / cols;
        const v = Math.floor(i / (cols + 1)) / rows;

        let x = bx;
        let y = by;

        if (id === 'body_dress_legs') {
          // Slight breathing lift on upper torso/collar while feet stay planted
          const upperW = clamp(1.0 - v * 1.25, 0, 1);
          [x, y] = applyGlobalJelly(bx, by + breathShiftY * 0.7 * upperW);
        } else if (id === 'collar_frills') {
          // Upper bodice + white shoulder frills locked identically to top of body_dress_legs
          // covering the rounded arm shoulder ball-joints cleanly at every arm wave angle!
          [x, y] = applyGlobalJelly(bx, by + breathShiftY * 0.7 * clamp(1.0 - ((by - 1062) / 724) * 1.25, 0, 1));
        } else if (id === 'arm_r' || id === 'arm_l') {
          // Clean shoulder-pivot wave/cheer tucked behind collar_frills!
          const ang = id === 'arm_l' ? phys.armWaveL : phys.armWaveR;
          const [ax, ay] = rotate2D(bx, by + breathShiftY * 0.65, pivX, pivY + breathShiftY * 0.65, ang);
          [x, y] = applyGlobalJelly(ax, ay);
        } else if (id === 'tail') {
          // Joyful 2-segment whale tail wag (root stays tucked behind skirt!)
          const tipW = clamp((bx - pivX) / 340, 0, 1);
          const ang = phys.tailAng * (0.65 + 0.35 * tipW) + phys.tailTip * 0.35 * tipW * tipW;
          const [tx, ty] = rotate2D(bx, by + breathShiftY * 0.4, pivX, pivY + breathShiftY * 0.4, ang);
          [x, y] = applyGlobalJelly(tx, ty);
        } else if (id === 'back_hair_l' || id === 'back_hair_r') {
          // Gentle rigid-body sway around upper scalp (ZERO wavy distortion!)
          const sway = id === 'back_hair_l' ? phys.backHairL : phys.backHairR;
          const [hx, hy] = rotate2D(bx, by, pivX, pivY, sway * (0.4 + 0.6 * v));
          [x, y] = applyHeadTransform(hx, hy, -0.40);
        } else if (id === 'fin_ear_l' || id === 'fin_ear_r') {
          // Adorable independent whale-fin ear flapping!
          const flap = id === 'fin_ear_l' ? phys.earL : phys.earR;
          const [ex, ey] = rotate2D(bx, by, pivX, pivY, flap);
          [x, y] = applyHeadTransform(ex, ey, -0.22);
        } else if (id === 'headband_lace') {
          // Keep headband_lace depth close to front_hair so lace never drifts away from top crown
          [x, y] = applyHeadTransform(bx, by, 0.48);
        } else if (id === 'face_base') {
          [x, y] = applyHeadTransform(bx, by, 0.0);
        } else if (id === 'blush_overlay') {
          [x, y] = applyHeadTransform(bx, by, 0.45);
        } else if (id === 'eye_r_iris' || id === 'eye_l_iris') {
          // Gentle chibi gaze tracking strictly inside sclera!
          const gx = clamp(params.ParamEyeBallX, -1, 1) * 14;
          const gy = -clamp(params.ParamEyeBallY, -1, 1) * 10;
          [x, y] = applyHeadTransform(bx + gx, by + gy, 0.50);
        } else if (id.startsWith('eye')) {
          [x, y] = applyHeadTransform(bx, by, 0.48);
        } else if (id.startsWith('mouth_')) {
          [x, y] = applyHeadTransform(bx, by, 0.52);
        } else if (id === 'front_hair') {
          // Single solid seamless piece — ZERO internal split lines!
          const gentleSway = (phys.backHairL + phys.backHairR) * 0.25 * v;
          const [fx, fy] = rotate2D(bx, by, pivX, pivY, gentleSway);
          [x, y] = applyHeadTransform(fx, fy, 0.65);
        } else if (id === 'headband_bow') {
          [x, y] = applyHeadTransform(bx, by, 0.72);
        } else if (id === 'ahoge') {
          // Extra bouncy ahoge anchored cleanly at bottom root (v=1)
          const tipW = (1.0 - v) * (1.0 - v);
          const [ax, ay] = rotate2D(bx, by, pivX, pivY, phys.ahoge * (0.45 + 0.55 * tipW));
          [x, y] = applyHeadTransform(ax, ay, 0.78);
        } else if (id.startsWith('sticker_')) {
          // Pop-in scale + playful bobbing right beside the head!
          const sc = Math.max(0.01, phys.stickerScale);
          const sx = pivX + (bx - pivX) * sc;
          const sy = pivY + (by - pivY) * sc + phys.stickerBob;
          [x, y] = applyHeadTransform(sx, sy, 0.85);
        }

        pos[i * 2] = x;
        pos[i * 2 + 1] = y;
      }
    }
  }
}
