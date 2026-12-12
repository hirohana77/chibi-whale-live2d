#!/usr/bin/env python3
r"""
Chibi Whale Maid Live2D asset pipeline.
Source assets: E:\AI-draw\picture\chibi_whale\
Output workspace: /home/ryuu/projects/playground/gemini4/live2d/chibi-whale/

Produces:
  - assets/layers_full/*.png      : Full 2048x2048 pixel-aligned RGBA layers
  - assets/layers_trimmed/*.png   : Tightly cropped RGBA layers (4px pad) for WebGL2 engine
  - assets/manifest.json          : Complete layer coords, pivots, hierarchy, Z-order
  - assets/verify/                : Default comparison & 6-expression visual verification sheet
"""

import json
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC_DIR = "/mnt/e/AI-draw/picture/chibi_whale"
ROOT_DIR = "/home/ryuu/projects/playground/gemini4/live2d/chibi-whale"
FULL_DIR = os.path.join(ROOT_DIR, "assets", "layers_full")
TRIM_DIR = os.path.join(ROOT_DIR, "assets", "layers_trimmed")
VERIFY_DIR = os.path.join(ROOT_DIR, "assets", "verify")

W, H = 2048, 2048


def load_rgba(filename: str) -> np.ndarray:
    return np.array(Image.open(os.path.join(SRC_DIR, filename)).convert("RGBA"))


def clean_fringe(rgba: np.ndarray) -> np.ndarray:
    """Clean semi-transparent edge chroma fringes and zero out RGB on transparent pixels."""
    out = rgba.copy()
    alpha = out[:, :, 3]
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)
    is_green = (g - r > 18) & (g - b > 10) & (alpha > 0) & (alpha < 245)

    opaque = (alpha >= 230) & (~is_green)
    semi = (alpha > 0) & (~opaque)
    if np.any(opaque) and np.any(semi):
        inv = (~opaque).astype(np.uint8)
        dist, labels = cv2.distanceTransformWithLabels(inv, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
        coords = np.argwhere(opaque)
        sy, sx = np.where(semi & (dist <= 5.0))
        if len(sy) > 0:
            lbl = labels[sy, sx] - 1
            valid = (lbl >= 0) & (lbl < len(coords))
            sy, sx, lbl = sy[valid], sx[valid], lbl[valid]
            ny, nx = coords[lbl, 0], coords[lbl, 1]
            w_fix = np.where(is_green[sy, sx], 1.0, 0.7)[:, None]
            out[sy, sx, :3] = (out[sy, sx, :3] * (1.0 - w_fix) + out[ny, nx, :3] * w_fix).astype(np.uint8)
            g_sel = is_green[sy, sx]
            out[sy[g_sel], sx[g_sel], 3] = (out[sy[g_sel], sx[g_sel], 3] * 0.45).astype(np.uint8)

    out[out[:, :, 3] <= 3] = 0
    return out


def alpha_over(dst: np.ndarray, src: np.ndarray) -> np.ndarray:
    sa = src[:, :, 3:4].astype(np.float32) / 255.0
    da = dst[:, :, 3:4].astype(np.float32) / 255.0
    out_a = sa + da * (1.0 - sa)
    safe = np.where(out_a > 1e-6, out_a, 1.0)
    rgb = (src[:, :, :3].astype(np.float32) * sa + dst[:, :, :3].astype(np.float32) * da * (1.0 - sa)) / safe
    res = np.zeros_like(dst)
    res[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    res[:, :, 3:4] = np.clip(out_a * 255.0, 0, 255).astype(np.uint8)
    return res


def poly_mask(points, shape=(H, W), blur=0) -> np.ndarray:
    m = np.zeros(shape, dtype=np.float32)
    pts = np.array(points, dtype=np.int32).reshape((-1, 1, 2))
    cv2.fillPoly(m, [pts], 1.0)
    if blur > 0:
        k = blur * 2 + 1
        m = cv2.GaussianBlur(m, (k, k), 0)
    return m


def apply_mask(rgba: np.ndarray, mask_f: np.ndarray) -> np.ndarray:
    out = rgba.copy()
    out[:, :, 3] = np.clip(out[:, :, 3].astype(np.float32) * mask_f, 0, 255).astype(np.uint8)
    out[out[:, :, 3] <= 3] = 0
    return out


def crop_tight(rgba: np.ndarray) -> np.ndarray:
    ys, xs = np.where(rgba[:, :, 3] > 8)
    return rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()


def place_sprite(sprite: np.ndarray, cx: float, cy: float, target_w: float, target_h: float | None = None, flip_x: bool = False) -> np.ndarray:
    """Place a tight RGBA sprite centered at (cx, cy) onto a 2048x2048 canvas with premultiplied scaling."""
    crop = crop_tight(sprite)
    if flip_x:
        crop = cv2.flip(crop, 1)
    ch, cw = crop.shape[:2]
    tw = max(4, int(round(target_w)))
    th = max(4, int(round(target_h if target_h is not None else target_w * ch / cw)))

    pm = crop.astype(np.float32)
    pm[:, :, :3] *= pm[:, :, 3:4] / 255.0
    rs = cv2.resize(pm, (tw, th), interpolation=cv2.INTER_AREA)

    out = np.zeros((H, W, 4), dtype=np.uint8)
    x0 = int(round(cx - tw / 2.0))
    y0 = int(round(cy - th / 2.0))
    # Safe bounds clipping
    sx0 = max(0, -x0)
    sy0 = max(0, -y0)
    dx0 = max(0, x0)
    dy0 = max(0, y0)
    cw_use = min(tw - sx0, W - dx0)
    ch_use = min(th - sy0, H - dy0)
    if cw_use <= 0 or ch_use <= 0:
        return out

    sub = rs[sy0 : sy0 + ch_use, sx0 : sx0 + cw_use]
    wa = np.clip(sub[:, :, 3:4], 0, 255)
    safe = np.where(wa > 1.0, wa, 1.0)
    out[dy0 : dy0 + ch_use, dx0 : dx0 + cw_use, :3] = np.clip(sub[:, :, :3] / (safe / 255.0), 0, 255).astype(np.uint8)
    out[dy0 : dy0 + ch_use, dx0 : dx0 + cw_use, 3:4] = wa.astype(np.uint8)
    out[out[:, :, 3] <= 2] = 0
    return out


def split_back_hair_and_tail(back_raw: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Extract a razor-sharp whale tail along its exact enclosed dark outline (ZERO stray hair triangles!),
    fill the hair behind the tail cleanly from opaque blue hair pixels only (ZERO black bleed!),
    and split back hair into smoothly overlapping left & right halves.
    """
    back = clean_fringe(back_raw)
    lum = 0.299 * back[:, :, 0] + 0.587 * back[:, :, 1] + 0.114 * back[:, :, 2]
    alpha = back[:, :, 3]

    # 1. Exact flood-fill inside the dark-outlined whale tail (within loose bounding box x=1140..1585, y=1295..1590)
    # Dark outline + transparent bg form the barrier (lum < 58 or alpha < 128)
    barrier = ((lum < 58) | (alpha < 128)).astype(np.uint8)
    # Also draw a small vertical seal at the tucked left root x=1175..1215, y=1410..1560 where root meets hair
    roi = np.zeros((H, W), dtype=np.uint8)
    cv2.fillPoly(
        roi,
        [np.array([(1168, 1485), (1210, 1418), (1325, 1445), (1350, 1300), (1585, 1300), (1585, 1590), (1168, 1590)], np.int32)],
        1,
    )
    interior = (roi == 1) & (barrier == 0)
    n, lbls, stats, _ = cv2.connectedComponentsWithStats(interior.astype(np.uint8))

    # Collect interior tail regions by seeding multiple known interior points along fluke & stalk
    seed_pts = [
        (1395, 1415),  # upper fluke lobe
        (1465, 1475),  # lower fluke lobe
        (1340, 1510),  # stalk mid-right
        (1250, 1515),  # stalk dark band
        (1265, 1555),  # stalk light cyan underside
    ]
    tail_core = np.zeros((H, W), dtype=np.uint8)
    for sx, sy in seed_pts:
        lbl = lbls[sy, sx]
        if lbl > 0 and stats[lbl, cv2.CC_STAT_AREA] < 80000:
            tail_core[lbls == lbl] = 1

    # Close thin interior vein lines inside the fluke
    tail_core = cv2.morphologyEx(tail_core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    # Include the crisp 7px dark black outline strictly bordering tail_core (NEVER capturing blue hair outside!)
    dil_outline = cv2.dilate(tail_core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    tail_mask_bin = (tail_core > 0) | ((dil_outline > 0) & (lum < 78) & (alpha > 20))
    tail_mask_f = cv2.GaussianBlur(tail_mask_bin.astype(np.float32), (3, 3), 0)
    tail = clean_fringe(apply_mask(back, tail_mask_f))

    # 2. Build clean back hair with tail completely removed and ZERO black bleed!
    back_clean = back.copy()
    # Natural wavy hair silhouette envelope (matches original lower-right curls without protruding fluke)
    hair_env = poly_mask(
        [
            (460, 390), (1580, 390), (1580, 1415),
            (1475, 1470), (1395, 1515), (1285, 1555),
            (1135, 1585), (460, 1585),
        ],
        blur=0,
    ) > 0.5
    tail_dil = cv2.dilate(tail_mask_bin.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))) > 0

    # Erase protruding outer tail completely (alpha = 0)
    back_clean[tail_dil & (~hair_env)] = 0

    # Fill ONLY the inner tail-covered hair region using nearest OPAQUE BLUE HAIR pixels (never black/transparent!)
    fill_zone = tail_dil & hair_env & (alpha > 20)
    valid_hair_src = (alpha >= 230) & (~tail_dil) & (lum > 48) & (back[:, :, 2].astype(np.int16) > back[:, :, 0].astype(np.int16) + 15)
    if np.any(fill_zone) and np.any(valid_hair_src):
        inv = (~valid_hair_src).astype(np.uint8)
        _, labels = cv2.distanceTransformWithLabels(inv, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
        coords = np.argwhere(valid_hair_src)
        fy, fx = np.where(fill_zone)
        l = labels[fy, fx] - 1
        ny, nx = coords[l, 0], coords[l, 1]
        back_clean[fy, fx, :3] = back_clean[ny, nx, :3]
        back_clean[fy, fx, 3] = 255
        # Soften only the filled hair area slightly so gradient looks silky-natural behind the wagging tail
        blurred = cv2.GaussianBlur(back_clean[:, :, :3], (15, 15), 0)
        back_clean[fy, fx, :3] = blurred[fy, fx]

    # 3. Split back_clean into left & right halves with 160px center overlap tucked behind body/head
    left_m = np.zeros((H, W), dtype=np.float32)
    left_m[:, :1020] = 1.0
    for x in range(1020, 1110):
        left_m[:, x] = 1.0 - (x - 1020) / 90.0

    right_m = np.zeros((H, W), dtype=np.float32)
    right_m[:, 980:] = 1.0
    for x in range(890, 980):
        right_m[:, x] = (x - 890) / 90.0

    return apply_mask(back_clean, left_m), apply_mask(back_clean, right_m), tail


def extract_by_seeds(
    img: np.ndarray,
    seed_points: list[tuple[int, int]],
    lum_barrier: int = 58,
    outline_lum: int = 78,
    outline_px: int = 8,
) -> np.ndarray:
    """
    Extract an anime component cleanly along its exact dark closed outline by collecting
    connected interior compartments at seed_points + capturing ONLY the crisp dark outline border.
    Zero polygon bleed, zero stray hair/headband triangles!
    """
    lum = 0.299 * img[:, :, 0] + 0.587 * img[:, :, 1] + 0.114 * img[:, :, 2]
    alpha = img[:, :, 3]
    interior = ((lum >= lum_barrier) & (alpha >= 128)).astype(np.uint8)
    _, lbls, stats, _ = cv2.connectedComponentsWithStats(interior)

    core = np.zeros((H, W), dtype=np.uint8)
    for sx, sy in seed_points:
        lbl = lbls[sy, sx]
        if lbl > 0 and stats[lbl, cv2.CC_STAT_AREA] < 60000:
            core[lbls == lbl] = 1

    # Fill small enclosed interior holes (e.g. dark shadow inside mini wrist bows or sleeve fold)
    # without ever expanding outside the outer dark anime outline!
    core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    k = outline_px * 2 + 1
    dil = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    mask_bin = (core > 0) | ((dil > 0) & (lum < outline_lum) & (alpha > 20))
    # Fill any tiny enclosed holes (< 1200 px) inside mask_bin (keeps outer contour 100% razor-sharp!)
    inv_m = (1 - mask_bin.astype(np.uint8))
    hn, hlbl, hstats, _ = cv2.connectedComponentsWithStats(inv_m)
    bg_lbl = hlbl[0, 0]
    for hi in range(1, hn):
        if hi != bg_lbl and hstats[hi, cv2.CC_STAT_AREA] < 1200:
            mask_bin[hlbl == hi] = True
    mask_f = cv2.GaussianBlur(mask_bin.astype(np.float32), (3, 3), 0)
    return clean_fringe(apply_mask(img, mask_f))


def extract_arms_and_collar(master: np.ndarray, body: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Extract razor-sharp A-pose arms (puffy navy sleeves + white cuffs + mini bows + hands)
    along their exact enclosed anime outlines — ZERO stray back-hair triangles and ZERO sliced cuffs!
    Also extract the upper chest bodice & white shoulder frills from body_dress_legs to place
    OVER the arm shoulder ball-joints so waving/raising arms NEVER exposes a seam!
    """
    arm_r_seeds = [
        (845, 1211),  # puffy dark-navy upper sleeve
        (824, 1173),  # upper sleeve crease
        (774, 1266),  # upper white cuff fold
        (822, 1295),  # main white cuff
        (756, 1306),  # cuff ribbon highlight
        (766, 1313),  # mini bow left loop
        (793, 1328),  # mini bow right loop
        (781, 1322),  # mini bow center knot
        (770, 1363),  # wrist lace + peach hand
        (817, 1337),  # right wrist ruffle shadow
    ]
    arm_l_seeds = [
        (1145, 1214),  # puffy dark-navy upper sleeve
        (1224, 1266),  # upper white cuff fold
        (1176, 1295),  # main white cuff
        (1237, 1306),  # cuff ribbon highlight
        (1227, 1320),  # mini bow right loop
        (1200, 1327),  # mini bow left loop
        (1224, 1365),  # wrist lace + peach hand
        (1179, 1342),  # left wrist ruffle shadow
    ]
    arm_r = extract_by_seeds(master, arm_r_seeds, lum_barrier=44, outline_lum=78, outline_px=8)
    arm_r[:1142, :] = 0  # trim any dark chin shadow above shoulder top
    arm_l = extract_by_seeds(master, arm_l_seeds, lum_barrier=44, outline_lum=78, outline_px=8)
    arm_l[:1142, :] = 0

    # Extend a smooth rounded dark-navy shoulder cap (+26px inward/upward) behind the shoulder frills
    # so even wide arm swings stay 100% seamlessly connected inside the sleeve opening!
    def add_shoulder_cap(arm_rgba: np.ndarray, cx: int, cy: int) -> np.ndarray:
        out = arm_rgba.copy()
        cap = np.zeros((H, W), dtype=np.uint8)
        cv2.circle(cap, (cx, cy), 42, 1, -1)
        # Only paint cap where arm is currently transparent
        empty = (cap > 0) & (out[:, :, 3] < 200)
        # Dark navy sleeve fill matching master sleeve color (45, 66, 126)
        out[empty, 0] = 45
        out[empty, 1] = 66
        out[empty, 2] = 126
        out[empty, 3] = 255
        return out

    arm_r = add_shoulder_cap(arm_r, 858, 1188)
    arm_l = add_shoulder_cap(arm_l, 1142, 1188)

    # Extract crisp upper torso & white shoulder frills from body_dress_legs (y < 1260)
    # to layer cleanly OVER the arm shoulder joints (Z=6) while keeping skirt BEHIND cuffs/hands (Z=3)!
    frill_m = np.zeros((H, W), dtype=np.float32)
    frill_m[:1235, :] = 1.0
    for y in range(1235, 1265):
        frill_m[y, :] = 1.0 - (y - 1235) / 30.0
    collar_frills = apply_mask(body, frill_m)

    return arm_r, arm_l, collar_frills


def extract_head_accessories_and_front_hair(master: np.ndarray, face_base: np.ndarray, body: np.ndarray) -> dict[str, np.ndarray]:
    """
    Extract directly from 2K master (100% original lineart & color fidelity!):
      - ahoge          : curved blue cowlick on top
      - headband_lace  : white lace maid headband arch (behind front_hair)
      - headband_bow   : dark blue top center bow (in front of front_hair crown)
      - fin_ear_l      : viewer's right whale-fin ear + blue bow (fully exposed)
      - fin_ear_r      : viewer's left whale-fin ear + blue bow (with hidden root extended via mirror of fin_ear_l!)
      - front_hair     : single seamless front bangs + side face-framing curls (ZERO internal seams!)
    """
    # 1. Ahoge (top blue cowlick above headband y < 405)
    ahoge_poly = [
        (690, 245),
        (1035, 245),
        (1030, 398),
        (985, 412),
        (955, 392),
        (760, 418),
        (690, 418),
    ]
    ahoge = clean_fringe(apply_mask(master, poly_mask(ahoge_poly, blur=1)))

    # 2. Headband dark-blue top bow (x=885..1115, y=405..530)
    bow_poly = [
        (890, 412),
        (960, 412),
        (1000, 435),
        (1040, 412),
        (1110, 412),
        (1116, 482),
        (1092, 526),
        (1055, 526),
        (1000, 494),
        (945, 526),
        (908, 526),
        (884, 482),
    ]
    headband_bow = clean_fringe(apply_mask(master, poly_mask(bow_poly, blur=1)))

    # 3. Right whale-fin ear + blue bow (viewer's RIGHT = fin_ear_l):
    # Extracted via EXACT enclosed-outline flood-fill -> ZERO headband lace above & ZERO back hair below!
    ear_l_seeds = [
        (1419, 776),  # right bow loop
        (1349, 782),  # left bow loop
        (1386, 779),  # center pearl
        (1419, 820),  # right bow tail
        (1362, 828),  # left bow tail
        (1443, 907),  # entire navy+white whale-fin wing
    ]
    fin_ear_l = extract_by_seeds(master, ear_l_seeds, lum_barrier=58, outline_lum=78, outline_px=8)

    # 4. Left whale-fin ear (viewer's LEFT = fin_ear_r):
    # Pure mirror of the razor-sharp fin_ear_l across character center (shift -13px) so BOTH ears are
    # 100% clean, symmetrical, zero-bleed cutouts with complete roots behind the hair!
    ear_l_flipped = cv2.flip(fin_ear_l, 1)
    M_shift = np.array([[1, 0, -13], [0, 1, 0]], dtype=np.float32)
    fin_ear_r = clean_fringe(cv2.warpAffine(ear_l_flipped, M_shift, (W, H), flags=cv2.INTER_LINEAR))

    # 5. Headband white lace arch (cleanly spans outer headband ring from left ear to right ear)
    hb_outer = poly_mask(
        [
            (590, 755),
            (605, 635),
            (665, 520),
            (760, 435),
            (885, 382),
            (1000, 368),
            (1115, 382),
            (1240, 435),
            (1335, 520),
            (1395, 635),
            (1410, 755),
            (1320, 755),
            (1285, 630),
            (1205, 535),
            (1095, 480),
            (1000, 470),
            (905, 480),
            (795, 535),
            (715, 630),
            (680, 755),
        ],
        blur=1,
    )
    is_white_lace = (
        (master[:, :, 0] > 195)
        & (master[:, :, 1] > 198)
        & (master[:, :, 2] > 205)
        & (master[:, :, 3] > 20)
        & (hb_outer > 0.5)
    ).astype(np.uint8)
    lace_with_outline = cv2.dilate(is_white_lace, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    lace_m = (lace_with_outline.astype(np.float32)) * hb_outer * (1.0 - poly_mask(bow_poly, blur=0) * 0.95)
    headband_lace = clean_fringe(apply_mask(master, lace_m))

    # 6. Seamless Single-Piece Front Hair via Connected-Component Blue-Hair Extraction!
    # Zero crude rectangle holes: extract the exact connected blue-hair component seeded at the crown (1000, 620)!
    head_roi = poly_mask(
        [
            (545, 760),
            (625, 580),
            (760, 455),
            (1000, 430),
            (1240, 455),
            (1375, 580),
            (1455, 760),
            (1395, 960),
            (1355, 1145),
            (1290, 1235),
            (1165, 1235),
            (1145, 1085),
            (1000, 1060),
            (855, 1085),
            (835, 1235),
            (710, 1235),
            (645, 1145),
            (605, 960),
        ],
        blur=0,
    ) > 0.5

    r = master[:, :, 0].astype(np.int16)
    g = master[:, :, 1].astype(np.int16)
    b = master[:, :, 2].astype(np.int16)
    a = master[:, :, 3]
    lum = 0.299 * master[:, :, 0] + 0.587 * master[:, :, 1] + 0.114 * master[:, :, 2]

    # Exclude ONLY tight iris ellipses (below upper eyelash, so zero overlap with bangs!)
    iris_excl = np.zeros((H, W), dtype=np.uint8)
    cv2.ellipse(iris_excl, (846, 944), (68, 64), 0, 0, 360, 1, -1)
    cv2.ellipse(iris_excl, (1154, 944), (68, 64), 0, 0, 360, 1, -1)
    # Exclude dark-brown/black eyelashes strictly inside the upper eyelash bands (not blue!)
    # Blue hair has B - R > 18 AND lum > 48 (dark navy eyebrows have lum < 55 AND are separated by peach skin!)
    is_hair_fill = (b - r > 18) & (lum > 46) & (a > 20)

    # Exclude headband top bow, exposed right fin ear + bow (x > 1300), and dress collar/chest
    dress_excl = (body[:, :, 3] > 20) & (
        poly_mask([(810, 1070), (1190, 1070), (1210, 1260), (790, 1260)], blur=0) > 0.5
    )
    # Exclude ONLY exposed outer fin ear wing (x > 1365) so front_hair stays 100% continuous behind
    # the right blue bow — ZERO vertical slit when turning head!
    ear_l_cut = poly_mask(
        [(1368, 720), (1600, 720), (1600, 1000), (1368, 1000)], blur=0
    ) > 0.5
    ear_r_cut = poly_mask(
        [(430, 740), (595, 740), (615, 995), (430, 995)], blur=0
    ) > 0.5

    # Exclude fin_ear_l's exact alpha mask (so no duplicate blue bow sits on front_hair)
    # and keep ONLY the single connected front-hair crown component (drops detached back hair outside headband!)
    raw_hair = (
        is_hair_fill
        & head_roi
        & (iris_excl == 0)
        & (~dress_excl)
        & (poly_mask(bow_poly, blur=0) < 0.5)
        & (fin_ear_l[:, :, 3] < 20)
        & (~ear_l_cut)
        & (~ear_r_cut)
    ).astype(np.uint8)

    n, lbls, stats, _ = cv2.connectedComponentsWithStats(raw_hair)
    crown_lbl = lbls[620, 1000]
    hair_core = (lbls == crown_lbl).astype(np.uint8)

    # Close any small specular highlights inside the bangs
    hair_core = cv2.morphologyEx(hair_core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))

    # Capture the crisp 5px dark outline strictly bordering hair_core, NEVER grabbing eyelashes or brows!
    # Notice dark anime eyelashes sit at y=865..960 around outer eyes, and eyebrows are dark navy at y=760..792.
    # Only include dark border pixels within 5px of hair_core where NOT bright skin (lum < 115) AND NOT dark reddish lash (r - b < 18)!
    dil_5 = cv2.dilate(hair_core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    is_not_reddish_lash = (r - b) < 16
    hair_outline = (dil_5 > 0) & (hair_core == 0) & (lum < 118) & is_not_reddish_lash & (a > 20) & (iris_excl == 0) & (~dress_excl) & (~ear_l_cut) & (~ear_r_cut)

    hair_mask = ((hair_core > 0) | hair_outline).astype(np.float32)
    hair_mask = cv2.GaussianBlur(hair_mask, (3, 3), 0)
    front_hair = clean_fringe(apply_mask(master, hair_mask))

    return {
        "ahoge": ahoge,
        "headband_lace": headband_lace,
        "headband_bow": headband_bow,
        "fin_ear_l": fin_ear_l,
        "fin_ear_r": fin_ear_r,
        "front_hair": front_hair,
    }


def extract_expressions(sheet_main_raw: np.ndarray, sheet_alt_raw: np.ndarray) -> dict[str, np.ndarray]:
    """
    Slice all chibi eyes, mouths, blush, and comic stickers from the crisp 2720x1530 sprite sheets
    and align them onto exact symmetric coordinates of the 2048x2048 face!
    """
    sm = clean_fringe(sheet_main_raw)
    sa = clean_fringe(sheet_alt_raw)

    def crop(img, x0, y0, x1, y1):
        return img[y0:y1, x0:x1].copy()

    # --- Row 1: Normal open eyes (gaze tracking parts) ---
    # Exact measured coordinates from Generating_chibi_facial_expressi…_5b80e2a7.png:
    s_sclera_r = crop(sm, 340, 225, 560, 435)    # Viewer's left sclera
    s_sclera_l = crop(sm, 690, 225, 910, 435)    # Viewer's right sclera
    s_iris_r = crop(sm, 1110, 225, 1290, 435)    # Viewer's left iris
    s_iris_l = crop(sm, 1425, 225, 1615, 435)    # Viewer's right iris
    # Lash frames + matching brows (y=105..430)
    s_lash_r = crop(sm, 1770, 105, 2040, 435)
    s_lash_l = crop(sm, 2150, 105, 2425, 435)

    # Exact symmetric target positions on 2048x2048 face (center x=1000, eye_r=834, eye_l=1166, y=934)
    erx, elx, ey = 834.0, 1166.0, 932.0
    eye_r_sclera = place_sprite(s_sclera_r, erx + 4, ey + 6, 152, 134)
    eye_l_sclera = place_sprite(s_sclera_l, elx - 4, ey + 6, 152, 134)
    eye_r_iris = place_sprite(s_iris_r, erx + 10, ey + 10, 112, 128)
    eye_l_iris = place_sprite(s_iris_l, elx - 10, ey + 10, 112, 128)
    # Combine left & right lash+brow frames into a single crisp layer (aligned precisely over sclera!)
    lash_r_placed = place_sprite(s_lash_r, erx - 2, ey - 32, 204, 246)
    lash_l_placed = place_sprite(s_lash_l, elx + 2, ey - 32, 204, 246)
    eyes_normal_lashes = alpha_over(lash_r_placed, lash_l_placed)

    # --- Row 2: 4 Complete Emotion Eye Pairs (each includes its expressive eyebrows!) ---
    # Pair 1: Happy curved closed eyes (^^)
    p_happy_r = crop(sm, 20, 635, 290, 910)
    p_happy_l = crop(sm, 390, 635, 665, 910)
    eyes_happy = alpha_over(
        place_sprite(p_happy_r, erx - 2, ey - 40, 200, 198),
        place_sprite(p_happy_l, elx + 2, ey - 40, 200, 198),
    )

    # Pair 2: Sparkling star eyes (★)
    p_star_r = crop(sm, 695, 600, 965, 935)
    p_star_l = crop(sm, 1070, 600, 1345, 935)
    eyes_star = alpha_over(
        place_sprite(p_star_r, erx - 2, ey - 26, 204, 250),
        place_sprite(p_star_l, elx + 2, ey - 26, 204, 250),
    )

    # Pair 3: Teary sad pouty eyes
    p_teary_r = crop(sm, 1375, 615, 1665, 945)
    p_teary_l = crop(sm, 1735, 615, 2025, 945)
    eyes_teary = alpha_over(
        place_sprite(p_teary_r, erx + 2, ey - 22, 212, 248),
        place_sprite(p_teary_l, elx - 2, ey - 22, 212, 248),
    )

    # Pair 4: Half-closed sleepy / blink transition eyes
    p_half_r = crop(sm, 2055, 635, 2335, 925)
    p_half_l = crop(sm, 2425, 635, 2705, 925)
    eyes_blink_half = alpha_over(
        place_sprite(p_half_r, erx - 2, ey - 32, 206, 218),
        place_sprite(p_half_l, elx + 2, ey - 32, 206, 218),
    )

    # --- Row 3: 5 Chibi Mouths + Blush + 4 Comic Stickers ---
    mx, my = 1000.0, 1044.0
    mouth_neutral = place_sprite(crop(sm, 120, 1245, 205, 1305), mx, my + 6, 30)
    mouth_cat = place_sprite(crop(sm, 340, 1235, 520, 1310), mx, my + 2, 76)
    mouth_smile = place_sprite(crop(sm, 605, 1205, 790, 1345), mx, my - 2, 82)
    mouth_surprised = place_sprite(crop(sm, 905, 1205, 1025, 1345), mx, my - 2, 46)
    mouth_talk = place_sprite(crop(sm, 1140, 1220, 1330, 1330), mx, my + 2, 76)

    # Extra rosy blush pair (////) placed softly on cheeks
    blush_r = place_sprite(crop(sm, 1385, 1185, 1625, 1365), 785.0, 1018.0, 128)
    blush_l = place_sprite(crop(sm, 1720, 1185, 1960, 1365), 1215.0, 1018.0, 128)
    blush_overlay = alpha_over(blush_r, blush_l)

    # Comic stickers positioned cleanly near upper-right / upper-left of head!
    sticker_heart = place_sprite(crop(sm, 2005, 1190, 2195, 1360), 1375.0, 495.0, 132)
    sticker_bubble = place_sprite(crop(sm, 2230, 1168, 2445, 1380), 1405.0, 505.0, 148)
    sticker_exclaim = place_sprite(crop(sm, 2470, 1160, 2620, 1390), 1365.0, 470.0, 96)
    sticker_sweat = place_sprite(crop(sa, 2260, 1145, 2405, 1380), 1315.0, 625.0, 74)

    return {
        "eye_r_sclera": eye_r_sclera,
        "eye_r_iris": eye_r_iris,
        "eye_l_sclera": eye_l_sclera,
        "eye_l_iris": eye_l_iris,
        "eyes_normal_lashes": eyes_normal_lashes,
        "eyes_blink_half": eyes_blink_half,
        "eyes_happy": eyes_happy,
        "eyes_star": eyes_star,
        "eyes_teary": eyes_teary,
        "mouth_neutral": mouth_neutral,
        "mouth_cat": mouth_cat,
        "mouth_smile": mouth_smile,
        "mouth_surprised": mouth_surprised,
        "mouth_talk": mouth_talk,
        "blush_overlay": blush_overlay,
        "sticker_heart": sticker_heart,
        "sticker_bubble": sticker_bubble,
        "sticker_exclaim": sticker_exclaim,
        "sticker_sweat": sticker_sweat,
    }


def save_layer(name: str, rgba: np.ndarray, meta: dict) -> dict:
    Image.fromarray(rgba).save(os.path.join(FULL_DIR, f"{name}.png"), compress_level=4)
    ys, xs = np.where(rgba[:, :, 3] > 2)
    if len(ys) == 0:
        raise ValueError(f"Empty layer: {name}")
    pad = 4
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(W, int(xs.max()) + 1 + pad)
    y1 = min(H, int(ys.max()) + 1 + pad)
    crop = rgba[y0:y1, x0:x1]
    Image.fromarray(crop).save(os.path.join(TRIM_DIR, f"{name}.png"), compress_level=4)
    return {
        "id": name,
        "file": f"assets/layers_trimmed/{name}.png",
        "x": x0,
        "y": y0,
        "w": x1 - x0,
        "h": y1 - y0,
        **meta,
    }


def main():
    os.makedirs(FULL_DIR, exist_ok=True)
    os.makedirs(TRIM_DIR, exist_ok=True)
    os.makedirs(VERIFY_DIR, exist_ok=True)

    print("Loading 2K Chibi Whale source assets...")
    master = clean_fringe(load_rgba("Based_on_the_uploaded_chibi_aedd7ae5.png"))
    face_base_raw = clean_fringe(load_rgba("00_front_ref.png_a15d781e.png"))
    # Permanent cure for ANY bald-scalp peek at ANY head angle (top, left, or right):
    # Visible face skin ONLY exists below y=715 (between the bangs down to the chin y=1103).
    # Trim the completely hidden upper bald scalp dome above y=675 AND narrow the hidden upper temples
    # (y < 865, x < 748 or x > 1252) while keeping generous 40px hidden forehead margin behind the bangs!
    scalp_trim = (
        poly_mask([(650, 440), (1380, 440), (1380, 675), (650, 675)], blur=4)
        + poly_mask([(680, 460), (748, 460), (748, 865), (680, 865)], blur=4)
        + poly_mask([(1252, 460), (1340, 460), (1340, 865), (1252, 865)], blur=4)
    )
    face_base = apply_mask(face_base_raw, np.clip(1.0 - scalp_trim, 0.0, 1.0))
    back_raw = load_rgba("Based_on_the_uploaded_chibi_aedd7ae5.png_2b03745f.png")
    body_dress_legs = clean_fringe(load_rgba("00_front_ref.png_541f3b82.png"))
    sheet_main = load_rgba("Generating_chibi_facial_expressi…_5b80e2a7.png")
    sheet_alt = load_rgba("Live2D_chibi_expression_sprite_s…_93ac9c1f.png")

    print("Extracting clean Chibi layers...")
    back_hair_l, back_hair_r, tail = split_back_hair_and_tail(back_raw)
    arm_r, arm_l, collar_frills = extract_arms_and_collar(master, body_dress_legs)
    head_acc = extract_head_accessories_and_front_hair(master, face_base, body_dress_legs)
    exprs = extract_expressions(sheet_main, sheet_alt)

    ordered_specs = [
        ("back_hair_l", back_hair_l, {"group": "PartHairBack", "z": 0, "pivot": [960, 580], "visibleDefault": True}),
        ("back_hair_r", back_hair_r, {"group": "PartHairBack", "z": 1, "pivot": [1040, 580], "visibleDefault": True}),
        ("tail", tail, {"group": "PartTail", "z": 2, "pivot": [1215, 1485], "visibleDefault": True}),
        ("body_dress_legs", body_dress_legs, {"group": "PartBody", "z": 3, "pivot": [1000, 1780], "visibleDefault": True}),
        ("arm_r", arm_r, {"group": "PartArmR", "z": 4, "pivot": [858, 1192], "visibleDefault": True}),
        ("arm_l", arm_l, {"group": "PartArmL", "z": 5, "pivot": [1142, 1192], "visibleDefault": True}),
        ("collar_frills", collar_frills, {"group": "PartCollar", "z": 6, "pivot": [1000, 1180], "visibleDefault": True}),
        ("fin_ear_r", head_acc["fin_ear_r"], {"group": "PartEarR", "z": 7, "pivot": [650, 860], "visibleDefault": True}),
        ("headband_lace", head_acc["headband_lace"], {"group": "PartHeadband", "z": 8, "pivot": [1000, 520], "visibleDefault": True}),
        ("face_base", face_base, {"group": "PartHead", "z": 9, "pivot": [1000, 1085], "visibleDefault": True}),
        ("blush_overlay", exprs["blush_overlay"], {"group": "PartHead", "z": 10, "pivot": [1000, 1018], "visibleDefault": False}),
        ("eye_r_sclera", exprs["eye_r_sclera"], {"group": "PartEyes", "z": 11, "pivot": [838, 938], "visibleDefault": True}),
        ("eye_r_iris", exprs["eye_r_iris"], {"group": "PartEyes", "z": 12, "pivot": [844, 942], "clipTo": "eye_r_sclera", "visibleDefault": True}),
        ("eye_l_sclera", exprs["eye_l_sclera"], {"group": "PartEyes", "z": 13, "pivot": [1162, 938], "visibleDefault": True}),
        ("eye_l_iris", exprs["eye_l_iris"], {"group": "PartEyes", "z": 14, "pivot": [1156, 942], "clipTo": "eye_l_sclera", "visibleDefault": True}),
        ("eyes_normal_lashes", exprs["eyes_normal_lashes"], {"group": "PartEyes", "z": 15, "pivot": [1000, 910], "visibleDefault": True}),
        ("eyes_blink_half", exprs["eyes_blink_half"], {"group": "PartEyes", "z": 16, "pivot": [1000, 910], "visibleDefault": False}),
        ("eyes_happy", exprs["eyes_happy"], {"group": "PartEyes", "z": 17, "pivot": [1000, 910], "visibleDefault": False}),
        ("eyes_star", exprs["eyes_star"], {"group": "PartEyes", "z": 18, "pivot": [1000, 910], "visibleDefault": False}),
        ("eyes_teary", exprs["eyes_teary"], {"group": "PartEyes", "z": 19, "pivot": [1000, 910], "visibleDefault": False}),
        ("mouth_neutral", exprs["mouth_neutral"], {"group": "PartMouth", "z": 20, "pivot": [1000, 1050], "visibleDefault": True}),
        ("mouth_cat", exprs["mouth_cat"], {"group": "PartMouth", "z": 21, "pivot": [1000, 1046], "visibleDefault": False}),
        ("mouth_smile", exprs["mouth_smile"], {"group": "PartMouth", "z": 22, "pivot": [1000, 1042], "visibleDefault": False}),
        ("mouth_surprised", exprs["mouth_surprised"], {"group": "PartMouth", "z": 23, "pivot": [1000, 1042], "visibleDefault": False}),
        ("mouth_talk", exprs["mouth_talk"], {"group": "PartMouth", "z": 24, "pivot": [1000, 1046], "visibleDefault": False}),
        ("front_hair", head_acc["front_hair"], {"group": "PartHairFront", "z": 25, "pivot": [1000, 620], "visibleDefault": True}),
        ("fin_ear_l", head_acc["fin_ear_l"], {"group": "PartEarL", "z": 26, "pivot": [1355, 855], "visibleDefault": True}),
        ("headband_bow", head_acc["headband_bow"], {"group": "PartHeadband", "z": 27, "pivot": [1000, 465], "visibleDefault": True}),
        ("ahoge", head_acc["ahoge"], {"group": "PartHairFront", "z": 28, "pivot": [982, 395], "visibleDefault": True}),
        ("sticker_heart", exprs["sticker_heart"], {"group": "PartStickers", "z": 29, "pivot": [1375, 495], "visibleDefault": False}),
        ("sticker_bubble", exprs["sticker_bubble"], {"group": "PartStickers", "z": 30, "pivot": [1405, 505], "visibleDefault": False}),
        ("sticker_exclaim", exprs["sticker_exclaim"], {"group": "PartStickers", "z": 31, "pivot": [1365, 470], "visibleDefault": False}),
        ("sticker_sweat", exprs["sticker_sweat"], {"group": "PartStickers", "z": 32, "pivot": [1315, 625], "visibleDefault": False}),
    ]

    manifest_layers = []
    layer_map = {}
    for name, rgba, meta in ordered_specs:
        entry = save_layer(name, rgba, meta)
        manifest_layers.append(entry)
        layer_map[name] = rgba
        print(f"  [{meta['z']:2d}] {name:20s} -> ({entry['x']:4d},{entry['y']:4d}) {entry['w']:4d}x{entry['h']:4d}")

    manifest = {
        "canvas": {"width": W, "height": H},
        "characterBounds": {"x": 420, "y": 230, "w": 1200, "h": 1580},
        "headPivot": [1000, 1085],
        "groundPivot": [1000, 1780],
        "layers": manifest_layers,
    }
    with open(os.path.join(ROOT_DIR, "assets", "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    # Helper to composite any chosen set of active layer IDs
    def composite_state(active_ids: set[str]) -> np.ndarray:
        comp = np.zeros((H, W, 4), dtype=np.uint8)
        for name, rgba, meta in ordered_specs:
            if name not in active_ids:
                continue
            draw = rgba
            if "clipTo" in meta:
                clip_m = layer_map[meta["clipTo"]][:, :, 3].astype(np.float32) / 255.0
                draw = apply_mask(rgba, clip_m)
            comp = alpha_over(comp, draw)
        return comp

    base_always = {
        "back_hair_l", "back_hair_r", "tail", "body_dress_legs", "arm_r", "arm_l", "collar_frills",
        "fin_ear_r", "fin_ear_l", "headband_lace", "face_base", "front_hair", "headband_bow", "ahoge",
    }

    default_comp = composite_state(
        base_always | {"eye_r_sclera", "eye_r_iris", "eye_l_sclera", "eye_l_iris", "eyes_normal_lashes", "mouth_neutral"}
    )
    Image.fromarray(default_comp).save(os.path.join(VERIFY_DIR, "composite_default.png"))

    # Fidelity vs 2K master
    both = (master[:, :, 3] > 200) & (default_comp[:, :, 3] > 200)
    mae = np.abs(master[both, :3].astype(float) - default_comp[both, :3].astype(float)).mean()
    m1, m2 = master[:, :, 3] > 20, default_comp[:, :, 3] > 20
    iou = (m1 & m2).sum() / (m1 | m2).sum()
    print(f"\nDefault composite vs 2K master -> IoU={iou*100:.2f}%, RGB MAE={mae:.2f}")

    # 1. Side-by-side Original vs Reconstructed Default
    box = (420, 230, 1620, 1810)
    x0, y0, x1, y1 = box
    cw, ch = x1 - x0, y1 - y0
    bg = np.full((ch, cw * 2 + 12, 4), (30, 35, 48, 255), dtype=np.uint8)
    bg[:, :cw] = alpha_over(bg[:, :cw].copy(), master[y0:y1, x0:x1])
    bg[:, cw + 12 :] = alpha_over(bg[:, cw + 12 :].copy(), default_comp[y0:y1, x0:x1])
    Image.fromarray(bg[:, :, :3]).resize((1200, int(1200 * ch / (cw * 2 + 12))), Image.Resampling.LANCZOS).save(
        os.path.join(VERIFY_DIR, "verify_default_compare.png")
    )

    # 2. 6-Expression Visual Verification Contact Sheet (3x2 grid zoomed on upper body/face!)
    test_exprs = [
        ("1. Default", base_always | {"eye_r_sclera", "eye_r_iris", "eye_l_sclera", "eye_l_iris", "eyes_normal_lashes", "mouth_neutral"}),
        ("2. Happy ^^", base_always | {"blush_overlay", "eyes_happy", "mouth_smile", "sticker_heart"}),
        ("3. Starry ★", base_always | {"blush_overlay", "eyes_star", "mouth_cat", "sticker_bubble"}),
        ("4. Teary", base_always | {"blush_overlay", "eyes_teary", "mouth_surprised", "sticker_sweat"}),
        ("5. Sleepy", base_always | {"eyes_blink_half", "mouth_neutral"}),
        ("6. Surprised !", base_always | {"eye_r_sclera", "eye_r_iris", "eye_l_sclera", "eye_l_iris", "eyes_normal_lashes", "mouth_surprised", "sticker_exclaim"}),
    ]
    fbox = (520, 240, 1520, 1340)
    fx0, fy0, fx1, fy1 = fbox
    tile_w, tile_h = 460, 506
    sheet = Image.new("RGB", (tile_w * 3 + 32, tile_h * 2 + 40), (20, 24, 36))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, active) in enumerate(test_exprs):
        comp = composite_state(active)
        sub = comp[fy0:fy1, fx0:fx1]
        tbg = np.full((fy1 - fy0, fx1 - fx0, 4), (32, 37, 52, 255), dtype=np.uint8)
        timg = Image.fromarray(alpha_over(tbg, sub)[:, :, :3]).resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        r, c = idx // 3, idx % 3
        px = 8 + c * (tile_w + 8)
        py = 8 + r * (tile_h + 16)
        sheet.paste(timg, (px, py))
        draw.rectangle([px, py, px + 180, py + 28], fill=(15, 19, 30))
        draw.text((px + 10, py + 7), label, fill=(235, 242, 255))
    sheet.save(os.path.join(VERIFY_DIR, "verify_6_expressions.png"))
    print("Saved verify_default_compare.png & verify_6_expressions.png!")


if __name__ == "__main__":
    main()
