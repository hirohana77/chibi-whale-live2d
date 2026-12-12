#!/usr/bin/env node
/**
 * Render designer-grade 16:9 (1920x1080) and 3:4 (1200x1600) video covers via local Chromium.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/home/ryuu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const ROOT = '/home/ryuu/projects/playground/gemini4/live2d/chibi-whale';
const SCRATCH = '/home/ryuu/.gemini/antigravity/brain/e929c1a8-8e4c-4e32-a1c2-cc742a05ab26/scratch/cover';
const WIN_DIR = '/mnt/e/AI-draw/picture/chibi_whale';

function toDataUrl(filePath, mime) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

const heroUrl = toDataUrl(path.join(SCRATCH, 'hero_chibi.png'), 'image/png');
const seasideUrl = toDataUrl(path.join(ROOT, 'public/backgrounds/seaside.jpg'), 'image/jpeg');
const bedroomUrl = toDataUrl(path.join(ROOT, 'public/backgrounds/bedroom.jpg'), 'image/jpeg');
const conservatoryUrl = toDataUrl(path.join(ROOT, 'public/backgrounds/conservatory.jpg'), 'image/jpeg');

const html16x9 = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1920px; height: 1080px; overflow: hidden;
    font-family: "WenQuanYi Zen Hei", "PingFang SC", "Microsoft YaHei", sans-serif;
    position: relative; background: #0c1730;
  }
  .bg {
    position: absolute; inset: -24px;
    background: url("${seasideUrl}") center/cover no-repeat;
    filter: blur(4px) brightness(0.95) saturate(1.12);
    transform: scale(1.04);
  }
  /* Soft cinematic left dark-blue scrim so left bold typography pops effortlessly */
  .scrim {
    position: absolute; inset: 0;
    background:
      linear-gradient(95deg, rgba(10, 20, 46, 0.86) 0%, rgba(12, 26, 58, 0.62) 44%, rgba(14, 30, 62, 0.10) 74%, rgba(14, 30, 62, 0.25) 100%),
      radial-gradient(circle at 73% 52%, rgba(125, 211, 252, 0.28) 0%, transparent 48%);
  }
  /* Subtle Live2D technical grid accent behind hero */
  .tech-grid {
    position: absolute; right: 56px; top: 44px; width: 820px; height: 990px;
    background-image:
      linear-gradient(rgba(120, 200, 255, 0.14) 1px, transparent 1px),
      linear-gradient(90deg, rgba(120, 200, 255, 0.14) 1px, transparent 1px);
    background-size: 56px 56px;
    mask-image: radial-gradient(circle at 55% 50%, rgba(0,0,0,0.8) 10%, transparent 68%);
    -webkit-mask-image: radial-gradient(circle at 55% 50%, rgba(0,0,0,0.8) 10%, transparent 68%);
  }
  /* Floating dreamy bokeh sparkles */
  .spark {
    position: absolute; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(150,215,255,0.35) 55%, transparent 72%);
  }
  .content {
    position: relative; z-index: 5; width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: space-between;
    padding: 64px 72px 64px 86px;
  }
  .left {
    width: 980px; display: flex; flex-direction: column; gap: 26px;
  }
  .top-badge {
    display: inline-flex; align-items: center; gap: 12px; width: fit-content;
    padding: 12px 26px; border-radius: 999px;
    background: linear-gradient(135deg, rgba(64, 134, 255, 0.92), rgba(132, 108, 255, 0.92));
    border: 2px solid rgba(215, 236, 255, 0.72);
    color: #fff; font-size: 28px; font-weight: 700; letter-spacing: 1px;
    box-shadow: 0 10px 30px rgba(48, 112, 255, 0.45);
  }
  .dot {
    width: 14px; height: 14px; border-radius: 50%; background: #5eead4;
    box-shadow: 0 0 14px #5eead4;
  }
  .title-block {
    display: flex; flex-direction: column; gap: 8px;
  }
  .t1 {
    font-size: 112px; font-weight: 900; line-height: 1.08; color: #ffffff;
    letter-spacing: 2px;
    text-shadow:
      0 8px 0 rgba(16, 36, 84, 0.92),
      0 14px 36px rgba(6, 14, 34, 0.85);
  }
  .t2 {
    font-size: 122px; font-weight: 900; line-height: 1.08; letter-spacing: 3px;
    background: linear-gradient(180deg, #fff6b8 0%, #ffd55a 58%, #ffaa3b 100%);
    -webkit-background-clip: text; color: transparent;
    filter: drop-shadow(0 8px 0 rgba(22, 34, 78, 0.95)) drop-shadow(0 16px 32px rgba(6, 14, 34, 0.75));
  }
  .subtitle {
    font-size: 38px; font-weight: 700; color: #e2efff;
    text-shadow: 0 3px 12px rgba(8, 16, 36, 0.85);
    margin-top: 4px;
  }
  .pills {
    display: flex; flex-wrap: wrap; gap: 16px; margin-top: 6px;
  }
  .pill {
    padding: 13px 24px; border-radius: 18px;
    background: rgba(14, 26, 56, 0.78);
    border: 2px solid rgba(138, 192, 255, 0.55);
    color: #f0f7ff; font-size: 28px; font-weight: 700;
    backdrop-filter: blur(10px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  }
  .pill.pink {
    border-color: rgba(255, 152, 196, 0.72);
    background: rgba(68, 22, 54, 0.72);
    color: #ffe4f0;
  }
  .pill.green {
    border-color: rgba(74, 222, 160, 0.72);
    background: rgba(12, 52, 46, 0.75);
    color: #d7ffef;
  }
  .mini-scenes {
    display: flex; align-items: center; gap: 16px; margin-top: 8px;
  }
  .mini-card {
    width: 170px; height: 96px; border-radius: 14px; overflow: hidden;
    border: 2.5px solid rgba(255, 255, 255, 0.75);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
    position: relative;
  }
  .mini-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .mini-lbl {
    position: absolute; left: 0; right: 0; bottom: 0;
    background: linear-gradient(transparent, rgba(8,14,32,0.88));
    color: #fff; font-size: 16px; font-weight: 700; text-align: center; padding: 6px 4px 4px;
  }
  .mini-caption {
    font-size: 23px; color: #b9d4ff; font-weight: 600; line-height: 1.4;
  }

  .right {
    position: relative; width: 820px; height: 100%;
    display: flex; align-items: center; justify-content: center;
  }
  .hero-wrap {
    position: relative; height: 980px; display: flex; align-items: center; justify-content: center;
  }
  .hero-img {
    height: 980px; width: auto; display: block;
    filter:
      drop-shadow(0 0 10px rgba(255, 255, 255, 0.85))
      drop-shadow(0 24px 42px rgba(8, 20, 52, 0.60));
    transform: translateY(10px) rotate(-1.5deg);
  }
  .float-tag {
    position: absolute; right: 20px; top: 44px;
    padding: 12px 22px; border-radius: 16px;
    background: rgba(14, 24, 52, 0.84);
    border: 2px solid rgba(118, 198, 255, 0.75);
    color: #fff; font-size: 26px; font-weight: 800;
    box-shadow: 0 10px 28px rgba(0,0,0,0.4);
  }
  .float-tag span { color: #7dd3fc; }
  .heart-float {
    position: absolute; left: 45px; top: 145px;
    font-size: 62px; color: #ff80b5;
    filter: drop-shadow(0 6px 14px rgba(255, 92, 150, 0.55));
    transform: rotate(-14deg);
  }
</style>
</head>
<body>
  <div class="bg"></div>
  <div class="scrim"></div>
  <div class="tech-grid"></div>
  <div class="spark" style="width:90px;height:90px;left:1020px;top:110px;opacity:0.55;"></div>
  <div class="spark" style="width:54px;height:54px;left:1760px;top:270px;opacity:0.65;"></div>
  <div class="spark" style="width:72px;height:72px;left:990px;top:760px;opacity:0.45;"></div>

  <div class="content">
    <div class="left">
      <div class="top-badge"><span class="dot"></span>纯浏览器 60FPS · 33 层 2K Live2D</div>
      <div class="title-block">
        <div class="t1">1张图做活</div>
        <div class="t2">Q版小鲸鱼！</div>
      </div>
      <div class="subtitle">零表情崩坏 · 离线面捕 · 抬手原地小跳</div>
      <div class="pills">
        <div class="pill">📷 本地离线面捕</div>
        <div class="pill pink">🖐 抬手触发小跳</div>
        <div class="pill green">🎥 OBS 绿幕直连</div>
      </div>
      <div class="mini-scenes">
        <div class="mini-card">
          <img src="${bedroomUrl}" />
          <div class="mini-lbl">鲜花卧室</div>
        </div>
        <div class="mini-card">
          <img src="${conservatoryUrl}" />
          <div class="mini-lbl">阳光花房</div>
        </div>
        <div class="mini-caption">内置多套 2.5D<br/>景深随动场景</div>
      </div>
    </div>

    <div class="right">
      <div class="hero-wrap">
        <div class="heart-float">♥</div>
        <div class="float-tag">WebGL2 <span>零穿帮</span></div>
        <img class="hero-img" src="${heroUrl}" />
      </div>
    </div>
  </div>
</body>
</html>`;

const html3x4 = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px; height: 1600px; overflow: hidden;
    font-family: "WenQuanYi Zen Hei", "PingFang SC", "Microsoft YaHei", sans-serif;
    position: relative; background: #0c1730;
  }
  .bg {
    position: absolute; inset: -24px;
    background: url("${seasideUrl}") center/cover no-repeat;
    filter: blur(4px) brightness(0.95) saturate(1.12);
    transform: scale(1.06);
  }
  .scrim {
    position: absolute; inset: 0;
    background:
      linear-gradient(180deg, rgba(10, 22, 52, 0.86) 0%, rgba(12, 26, 58, 0.42) 34%, rgba(14, 30, 62, 0.06) 62%, rgba(10, 22, 52, 0.82) 100%);
  }
  .wrap {
    position: relative; z-index: 5; width: 100%; height: 100%;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    padding: 58px 54px 54px;
  }
  .header {
    display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center;
  }
  .badge {
    display: inline-flex; align-items: center; gap: 10px;
    padding: 10px 24px; border-radius: 999px;
    background: linear-gradient(135deg, rgba(64, 134, 255, 0.94), rgba(132, 108, 255, 0.94));
    border: 2px solid rgba(215, 236, 255, 0.78);
    color: #fff; font-size: 26px; font-weight: 700;
    box-shadow: 0 8px 24px rgba(48, 112, 255, 0.45);
  }
  .t1 {
    font-size: 96px; font-weight: 900; line-height: 1.08; color: #fff;
    text-shadow: 0 7px 0 rgba(16, 36, 84, 0.94), 0 14px 32px rgba(6, 14, 34, 0.8);
  }
  .t2 {
    font-size: 102px; font-weight: 900; line-height: 1.08;
    background: linear-gradient(180deg, #fff6b8 0%, #ffd55a 58%, #ffaa3b 100%);
    -webkit-background-clip: text; color: transparent;
    filter: drop-shadow(0 7px 0 rgba(22, 34, 78, 0.95)) drop-shadow(0 14px 28px rgba(6, 14, 34, 0.75));
  }
  .center-hero {
    position: relative; flex: 1; display: flex; align-items: center; justify-content: center;
    margin: -18px 0;
  }
  .hero-img {
    height: 920px; width: auto; display: block;
    filter:
      drop-shadow(0 0 10px rgba(255, 255, 255, 0.88))
      drop-shadow(0 24px 40px rgba(8, 20, 52, 0.62));
  }
  .footer {
    width: 100%; display: flex; flex-direction: column; align-items: center; gap: 16px;
  }
  .pills {
    display: flex; justify-content: center; gap: 14px; flex-wrap: wrap;
  }
  .pill {
    padding: 12px 24px; border-radius: 16px;
    background: rgba(14, 26, 56, 0.84);
    border: 2px solid rgba(138, 192, 255, 0.65);
    color: #fff; font-size: 28px; font-weight: 700;
    backdrop-filter: blur(10px);
  }
  .pill.pink { border-color: rgba(255, 152, 196, 0.78); background: rgba(74, 22, 58, 0.80); }
  .pill.green { border-color: rgba(74, 222, 160, 0.78); background: rgba(12, 56, 48, 0.80); }
  .sub {
    font-size: 27px; color: #dbeaff; font-weight: 700; letter-spacing: 0.5px;
    text-shadow: 0 2px 10px rgba(0,0,0,0.8);
  }
</style>
</head>
<body>
  <div class="bg"></div>
  <div class="scrim"></div>
  <div class="wrap">
    <div class="header">
      <div class="badge">🐳 33层 2K 零穿帮 Live2D · 纯浏览器 60FPS</div>
      <div class="t1">把小鲸鱼做活啦！</div>
      <div class="t2">抬手就原地小跳</div>
    </div>
    <div class="center-hero">
      <img class="hero-img" src="${heroUrl}" />
    </div>
    <div class="footer">
      <div class="pills">
        <div class="pill">📷 离线面捕</div>
        <div class="pill pink">🖐 抬手小跳</div>
        <div class="pill green">🎥 OBS 直连</div>
      </div>
      <div class="sub">7 大原画级零崩坏表情 · 海滨 / 鲜花卧室 2.5D 景深背景</div>
    </div>
  </div>
</body>
</html>`;

const html4x3 = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1600px; height: 1200px; overflow: hidden;
    font-family: "WenQuanYi Zen Hei", "PingFang SC", "Microsoft YaHei", sans-serif;
    position: relative; background: #0c1730;
  }
  .bg {
    position: absolute; inset: -24px;
    background: url("${seasideUrl}") center/cover no-repeat;
    filter: blur(4px) brightness(0.95) saturate(1.12);
    transform: scale(1.05);
  }
  .scrim {
    position: absolute; inset: 0;
    background:
      linear-gradient(96deg, rgba(10, 20, 46, 0.88) 0%, rgba(12, 26, 58, 0.64) 46%, rgba(14, 30, 62, 0.08) 76%, rgba(14, 30, 62, 0.24) 100%),
      radial-gradient(circle at 72% 54%, rgba(125, 211, 252, 0.28) 0%, transparent 48%);
  }
  .tech-grid {
    position: absolute; right: 36px; top: 50px; width: 720px; height: 1100px;
    background-image:
      linear-gradient(rgba(120, 200, 255, 0.14) 1px, transparent 1px),
      linear-gradient(90deg, rgba(120, 200, 255, 0.14) 1px, transparent 1px);
    background-size: 52px 52px;
    mask-image: radial-gradient(circle at 55% 50%, rgba(0,0,0,0.8) 10%, transparent 68%);
    -webkit-mask-image: radial-gradient(circle at 55% 50%, rgba(0,0,0,0.8) 10%, transparent 68%);
  }
  .content {
    position: relative; z-index: 5; width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: space-between;
    padding: 66px 52px 66px 68px;
  }
  .left {
    width: 790px; display: flex; flex-direction: column; gap: 28px;
  }
  .top-badge {
    display: inline-flex; align-items: center; gap: 11px; width: fit-content;
    padding: 12px 24px; border-radius: 999px;
    background: linear-gradient(135deg, rgba(64, 134, 255, 0.94), rgba(132, 108, 255, 0.94));
    border: 2px solid rgba(215, 236, 255, 0.74);
    color: #fff; font-size: 26px; font-weight: 700;
    box-shadow: 0 10px 28px rgba(48, 112, 255, 0.45);
  }
  .dot {
    width: 13px; height: 13px; border-radius: 50%; background: #5eead4;
    box-shadow: 0 0 14px #5eead4;
  }
  .title-block { display: flex; flex-direction: column; gap: 8px; }
  .t1 {
    font-size: 106px; font-weight: 900; line-height: 1.08; color: #fff;
    letter-spacing: 2px;
    text-shadow: 0 8px 0 rgba(16, 36, 84, 0.94), 0 14px 34px rgba(6, 14, 34, 0.85);
  }
  .t2 {
    font-size: 112px; font-weight: 900; line-height: 1.08; letter-spacing: 2px;
    background: linear-gradient(180deg, #fff6b8 0%, #ffd55a 58%, #ffaa3b 100%);
    -webkit-background-clip: text; color: transparent;
    filter: drop-shadow(0 8px 0 rgba(22, 34, 78, 0.95)) drop-shadow(0 16px 32px rgba(6, 14, 34, 0.75));
  }
  .subtitle {
    font-size: 35px; font-weight: 700; color: #e2efff;
    text-shadow: 0 3px 12px rgba(8, 16, 36, 0.85);
  }
  .pills {
    display: flex; flex-wrap: wrap; gap: 14px;
  }
  .pill {
    padding: 13px 22px; border-radius: 17px;
    background: rgba(14, 26, 56, 0.82);
    border: 2px solid rgba(138, 192, 255, 0.58);
    color: #f0f7ff; font-size: 27px; font-weight: 700;
    backdrop-filter: blur(10px);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.35);
  }
  .pill.pink { border-color: rgba(255, 152, 196, 0.76); background: rgba(68, 22, 54, 0.78); color: #ffe4f0; }
  .pill.green { border-color: rgba(74, 222, 160, 0.76); background: rgba(12, 52, 46, 0.78); color: #d7ffef; }
  .mini-scenes {
    display: flex; align-items: center; gap: 14px; margin-top: 4px;
  }
  .mini-card {
    width: 176px; height: 102px; border-radius: 14px; overflow: hidden;
    border: 2.5px solid rgba(255, 255, 255, 0.78);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
    position: relative;
  }
  .mini-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .mini-lbl {
    position: absolute; left: 0; right: 0; bottom: 0;
    background: linear-gradient(transparent, rgba(8,14,32,0.88));
    color: #fff; font-size: 17px; font-weight: 700; text-align: center; padding: 6px 4px 4px;
  }
  .mini-caption {
    font-size: 23px; color: #b9d4ff; font-weight: 600; line-height: 1.4;
  }
  .right {
    position: relative; width: 720px; height: 100%;
    display: flex; align-items: center; justify-content: center;
  }
  .hero-img {
    height: 1020px; width: auto; display: block;
    filter:
      drop-shadow(0 0 10px rgba(255, 255, 255, 0.88))
      drop-shadow(0 24px 42px rgba(8, 20, 52, 0.62));
    transform: translateY(14px) rotate(-1.2deg);
  }
  .float-tag {
    position: absolute; right: 8px; top: 38px;
    padding: 12px 22px; border-radius: 16px;
    background: rgba(14, 24, 52, 0.84);
    border: 2px solid rgba(118, 198, 255, 0.78);
    color: #fff; font-size: 25px; font-weight: 800;
    box-shadow: 0 10px 28px rgba(0,0,0,0.4);
  }
  .float-tag span { color: #7dd3fc; }
  .heart-float {
    position: absolute; left: 16px; top: 155px;
    font-size: 58px; color: #ff80b5;
    filter: drop-shadow(0 6px 14px rgba(255, 92, 150, 0.55));
    transform: rotate(-14deg);
  }
</style>
</head>
<body>
  <div class="bg"></div>
  <div class="scrim"></div>
  <div class="tech-grid"></div>
  <div class="content">
    <div class="left">
      <div class="top-badge"><span class="dot"></span>纯浏览器 60FPS · 33 层 2K Live2D</div>
      <div class="title-block">
        <div class="t1">1张图做活</div>
        <div class="t2">Q版小鲸鱼！</div>
      </div>
      <div class="subtitle">零表情崩坏 · 离线面捕 · 抬手小跳</div>
      <div class="pills">
        <div class="pill">📷 本地离线面捕</div>
        <div class="pill pink">🖐 抬手小跳</div>
        <div class="pill green">🎥 OBS 绿幕直连</div>
      </div>
      <div class="mini-scenes">
        <div class="mini-card">
          <img src="${bedroomUrl}" />
          <div class="mini-lbl">鲜花卧室</div>
        </div>
        <div class="mini-card">
          <img src="${conservatoryUrl}" />
          <div class="mini-lbl">阳光花房</div>
        </div>
        <div class="mini-caption">内置多套 2.5D<br/>景深随动场景</div>
      </div>
    </div>
    <div class="right">
      <div class="heart-float">♥</div>
      <div class="float-tag">WebGL2 <span>零穿帮</span></div>
      <img class="hero-img" src="${heroUrl}" />
    </div>
  </div>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  // 1. 16:9 Cover (1920x1080)
  const p1 = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p1.setContent(html16x9, { waitUntil: 'load' });
  const out16 = path.join(ROOT, 'output/chibi_whale_cover_16x9.png');
  await p1.screenshot({ path: out16 });
  fs.copyFileSync(out16, path.join(WIN_DIR, 'chibi_whale_cover_16x9.png'));
  console.log('Saved 16:9 cover:', out16);

  // 2. 3:4 Cover (1200x1600)
  const p2 = await browser.newPage({ viewport: { width: 1200, height: 1600 }, deviceScaleFactor: 1 });
  await p2.setContent(html3x4, { waitUntil: 'load' });
  const out34 = path.join(ROOT, 'output/chibi_whale_cover_3x4.png');
  await p2.screenshot({ path: out34 });
  fs.copyFileSync(out34, path.join(WIN_DIR, 'chibi_whale_cover_3x4.png'));
  console.log('Saved 3:4 cover:', out34);

  // 3. 4:3 Cover (1600x1200, Bilibili standard 4:3)
  const p3 = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 });
  await p3.setContent(html4x3, { waitUntil: 'load' });
  const out43 = path.join(ROOT, 'output/chibi_whale_cover_4x3.png');
  await p3.screenshot({ path: out43 });
  fs.copyFileSync(out43, path.join(WIN_DIR, 'chibi_whale_cover_4x3.png'));
  console.log('Saved 4:3 cover:', out43);

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
