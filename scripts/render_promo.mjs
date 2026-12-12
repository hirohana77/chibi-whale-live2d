#!/usr/bin/env node
/**
 * Real-footage 18s 30fps promo video recorder for Chibi Whale Live2D Studio.
 * Drives the actual live WebGL2 app in headless Chromium and captures crisp 1280x720 frames.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/home/ryuu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const FRAME_DIR = '/home/ryuu/.gemini/antigravity/brain/e929c1a8-8e4c-4e32-a1c2-cc742a05ab26/scratch/promo_frames';
const URL = 'http://127.0.0.1:5174/?obs=1&bg=ocean';

const FPS = 30;
const DURATION = 18.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 540 frames

fs.rmSync(FRAME_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAME_DIR, { recursive: true });

// Scheduled one-shot triggers (fired once when t >= trigger.t)
const events = [
  // Scene 1: Wireframe reveal on Dark Ocean stage (0.0 - 2.8s)
  {
    t: 0.0,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setObsChrome(true);
        p.setBgSolid('bg-ocean');
        p.setViewZoom(1.06, 175, 8);
        p.setExpression('default');
        p.setWireframe(true);
        p.setBadge('实时 WebGL2 渲染 · 33 层 2K 拆件');
        p.setCaption('CHIBI WHALE LIVE2D', '从单张原画到零穿帮 Q 版活体', '纯自研 WebGL2 变形网格 · 稳态 60+ FPS');
      });
    },
  },
  {
    t: 1.35,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setWireframe(false);
        p.ear();
        p.tail();
      });
    },
  },

  // Scene 2: Beat-synced 7-expression zero-collapse montage (2.8 - 7.2s)
  {
    t: 2.8,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setViewZoom(1.18, 175, 45);
        p.setExpression('cat');
        p.setBadge('零崩坏贴片表情系统');
        p.setCaption('EXPRESSION MONTAGE', '拒绝表情崩坏 · 帧帧原画级', '7 大 Q 版表情秒切 · 鳍耳与尾巴情绪联动');
      });
    },
  },
  {
    t: 3.65,
    run: async (page) => {
      await page.evaluate(() => window.__chibiPromo.setExpression('happy'));
    },
  },
  {
    t: 4.5,
    run: async (page) => {
      await page.evaluate(() => {
        window.__chibiPromo.setExpression('starry');
        window.__chibiPromo.ear();
      });
    },
  },
  {
    t: 5.35,
    run: async (page) => {
      await page.evaluate(() => window.__chibiPromo.setExpression('teary'));
    },
  },
  {
    t: 6.2,
    run: async (page) => {
      await page.evaluate(() => {
        window.__chibiPromo.setExpression('surprised');
        window.__chibiPromo.tail();
      });
    },
  },

  // Scene 3: Seaside Terrace DOF Background + Head-Pat + Raise-Hand Hop! (7.2 - 10.8s)
  {
    t: 7.2,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setScene('./backgrounds/seaside.jpg', 2.4, 98, 1.5);
        p.setViewZoom(1.02, 165, 16);
        p.setExpression('default');
        p.setBadge('🏖 阳光海滨露台 · 实时景深视差');
        p.setCaption('LIVE INTERACTION', '摸摸头 · 抬手触发 Q 弹小跳！', '本地离线 MediaPipe 面捕 + 手势识别');
      });
    },
  },
  {
    t: 7.65,
    run: async (page) => {
      await page.evaluate(() => window.__chibiPromo.pat());
    },
  },
  {
    t: 9.0,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setExpression('starry');
        p.setBadge('🖐 检测到举手手势 · 触发原地小跳！');
        p.hop();
      });
    },
  },
  {
    t: 9.9,
    run: async (page) => {
      await page.evaluate(() => {
        window.__chibiPromo.hop();
        window.__chibiPromo.ear();
      });
    },
  },

  // Scene 4: Flower Bedroom (Lip-Sync Talking + 2.5D Parallax) -> Glass Conservatory (10.8 - 14.8s)
  {
    t: 10.8,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setScene('./backgrounds/bedroom.jpg', 2.6, 95, 1.65);
        p.setViewZoom(1.08, 170, 26);
        p.setExpression('default');
        p.setDemoTalk(true);
        p.setBadge('🛏 鲜花卧室 · 实时口型 & 2.5D 视差');
        p.setCaption('2.5D DEPTH SCENES', '一键秒切景深实景 · 立体随动', '鲜花卧室 · 阳光花房 · 支持拖入任意背景');
      });
    },
  },
  {
    t: 12.8,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setScene('./backgrounds/conservatory.jpg', 2.6, 96, 1.65);
        p.setDemoTalk(false);
        p.setExpression('happy');
        p.ear();
        p.tail();
        p.setBadge('🌿 阳光玻璃花房 · 奶油景深虚化');
      });
    },
  },

  // Scene 5: OBS Green Screen Flash -> Final Seaside Cheer & Hop Finale (14.8 - 18.0s)
  {
    t: 14.8,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setBgSolid('bg-chroma');
        p.setViewZoom(1.05, 160, 12);
        p.setExpression('cat');
        p.ear();
        p.setBadge('🎥 OBS 绿幕 / 透明浏览器源直连');
        p.setCaption('OBS READY', '一键绿幕 & 纯透明源 · 开播就绪', '支持 OBS / 哔哩哔哩直播姬 · 0 延迟离线面捕');
      });
    },
  },
  {
    t: 16.0,
    run: async (page) => {
      await page.evaluate(() => {
        const p = window.__chibiPromo;
        p.setScene('./backgrounds/seaside.jpg', 2.2, 100, 1.4);
        p.setViewZoom(1.04, 165, 14);
        p.setExpression('happy');
        p.hop();
        p.setBadge('✨ Chibi Whale Live2D Studio');
        p.setCaption('START STREAMING', '你的专属 Q 版小鲸鱼主播', '本地面捕 · 抬手小跳 · 景深随动 · 零穿帮');
      });
    },
  },
  {
    t: 16.95,
    run: async (page) => {
      await page.evaluate(() => {
        window.__chibiPromo.pat();
      });
    },
  },
];

async function main() {
  console.log('Launching Chromium for real-footage WebGL2 capture...');
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  // Wait for app + all 33 textures + preload all 3 scene backgrounds
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const ov = document.getElementById('loading-overlay');
    return ov && ov.classList.contains('hidden') && Boolean(window.__chibiPromo);
  }, { timeout: 20000 });

  // Preload all 3 background JPEGs into browser cache so scene cuts are 100% instant!
  await page.evaluate(async () => {
    const urls = ['./backgrounds/seaside.jpg', './backgrounds/bedroom.jpg', './backgrounds/conservatory.jpg'];
    await Promise.all(
      urls.map(
        (u) =>
          new Promise((res) => {
            const img = new Image();
            img.onload = res;
            img.onerror = res;
            img.src = u;
          })
      )
    );
  });

  console.log(`Recording ${TOTAL_FRAMES} real WebGL2 frames (${DURATION}s @ ${FPS}fps)...`);
  let nextEventIdx = 0;

  // Use CDP Page.captureScreenshot for fast raw capture while pacing real animation time
  const client = await context.newCDPSession(page);
  const startWall = performance.now();

  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;

    // Fire any scheduled director cues
    while (nextEventIdx < events.length && t >= events[nextEventIdx].t) {
      await events[nextEventIdx].run(page);
      nextEventIdx++;
    }

    // Smooth expressive head look-around choreography across the entire video!
    const lookX = Math.sin(t * 1.45) * 0.72 + Math.sin(t * 0.65) * 0.25;
    const lookY = Math.cos(t * 1.05) * 0.42;
    await page.evaluate(
      ([lx, ly]) => {
        window.__chibiPromo.setLook(lx, ly);
      },
      [lookX, lookY]
    );

    // Wait cleanly so real-time physics/animation advances ~33ms per frame
    const targetWall = startWall + t * 1000;
    const waitMs = targetWall - performance.now();
    if (waitMs > 2) {
      await new Promise((r) => setTimeout(r, Math.min(waitMs, 40)));
    } else {
      await new Promise((r) => setTimeout(r, 8));
    }

    const { data } = await client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 94,
    });
    const outFile = path.join(FRAME_DIR, `frame_${String(frame).padStart(4, '0')}.jpg`);
    fs.writeFileSync(outFile, Buffer.from(data, 'base64'));

    if (frame % 90 === 0 || frame === TOTAL_FRAMES - 1) {
      console.log(`  captured frame ${frame + 1}/${TOTAL_FRAMES} (t=${t.toFixed(1)}s)`);
    }
  }

  await browser.close();
  console.log('Done capturing all frames!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
