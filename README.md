<div align="center">

# 🐳 Chibi Whale Maid — Live2D VTuber Studio

**零崩坏 33 层 Q 版小鲸鱼女仆 WebGL2 Live2D 直播引擎 × 100% 本地离线面捕/手势追踪 × Live2D Cubism 分层 PSD**

[![Live Demo](https://img.shields.io/badge/🌐_Live_Demo-GitHub_Pages-38bdf8?style=for-the-badge)](https://hirohana77.github.io/chibi-whale-live2d/)
[![WebGL2](https://img.shields.io/badge/WebGL2-60+_FPS-6366f1?style=for-the-badge&logo=webgl)](src/engine/webglRenderer.ts)
[![MediaPipe Offline](https://img.shields.io/badge/MediaPipe-Face_%2B_Hand_Offline-10b981?style=for-the-badge)](src/engine/faceTracker.ts)
[![Layers](https://img.shields.io/badge/33_Layers-14_Part_Groups-f59e0b?style=for-the-badge)](output/chibi_whale_live2d.psd)
[![TypeScript](https://img.shields.io/badge/TypeScript-Vite_6-3178c6?style=for-the-badge&logo=typescript)](package.json)

<br/>

<img src="docs/images/hero-cover.jpg" alt="Chibi Whale Maid Live2D Hero Banner" width="920"/>

<p>
  <a href="https://hirohana77.github.io/chibi-whale-live2d/"><strong>▶ 立即在线体验交互式 Live2D 驱动台（支持直接开启摄像头面捕 & 抬手小跳）</strong></a>
</p>

</div>

---

## ✨ 项目亮点

相比传统写实比例 AI 拆图 Live2D 容易在大角度转头、表情变形和四肢穿帮处露馅，本项目面向 **「高稳定、零崩坏、直接上直播」** 目标重新设计了整套 Q 版 2.5D Live2D 生产管线与浏览器实时引擎：

- **🛡️ 安全限幅 2.5D 视差 + Q 弹果冻物理**：头部偏转采用 `±10°` `tanh` 软饱和限幅，配合果冻挤压回弹（Squash & Stretch）、双层弹簧阻尼（鳍耳、呆毛、后发、鲸鱼尾）与 3D Stencil 遮罩眼珠追踪，**任意角度均不露头皮缝、不拉花边缘**。
- **🎭 零表情崩坏贴片驱动（7 预设 + 4 漫符贴纸）**：舍弃极易鬼畜的五官网格强行扭曲，采用 AI 精绘 2K 独立表情贴片（日常 / 开心弯月 `^^` / 星星眼 / 猫猫得意 `ω` / 委屈泪眼 / 惊讶 `!` / 困倦泡泡 `Zzz`）与三段式脆爽眨眼，切任何表情都像原画一样精致。
- **📷 100% 本地离线摄像头面捕（零隐私外泄、无需翻墙 CDN）**：内置 MediaPipe `FaceLandmarker`（ARKit 52 Blendshapes + 3D 头部欧拉角），`face_landmarker.task` 与 WASM 运行时全部本地托管，支持 **一键零点校准 (`[C]`)**、微笑自动猫猫嘴、大笑自动弯月飘爱心、挑眉自动惊讶，并可叠加麦克风音量口型。
- **🖐️ 摄像头手势识别（抬手触发小跳）**：同一路摄像头内置 MediaPipe `HandLandmarker`，手往上快速抬起或举过胸肩时自动触发小鲸鱼原地 Q 弹小跳 + 举手欢呼 + 摇尾抖耳（内置 `0.85s` 防连跳冷却）。
- **🌅 景深背景系统 + OBS 无缝直播推流**：内置 3 套 16:9 动漫景深场景（海边 / 卧室 / 花房），支持拖入自定义背景图并实时调节模糊度、亮度与 2.5D 反向视差；一键切换 **绿幕模式 / 透明浏览器源 / 纯净无 UI 模式 (`[P]`)**。
- **🎨 标准 Live2D Cubism 分层 PSD**：同步产出 [`output/chibi_whale_live2d.psd`](output/chibi_whale_live2d.psd)（`2048 × 2048` 8-bit RGBA，33 层 / 标准 `Part*` 分组），可直接拖入 Live2D Cubism Editor 继续精修。

---

## 🖼️ 实机场景与功能一览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/scene-seaside.jpg" alt="海边景深场景"/>
      <br/><sub><b>🌊 户外海滨景深 + 2.5D 视差跟随</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/scene-bedroom.jpg" alt="花香卧室场景"/>
      <br/><sub><b>🌸 鲜花卧室背景 + 开心弯月自动情绪</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/scene-conservatory.jpg" alt="阳光花房场景"/>
      <br/><sub><b>✨ 玻璃花房场景 + 抬手小跳欢呼</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/scene-obs.jpg" alt="OBS 绿幕直播模式"/>
      <br/><sub><b>🎬 OBS 绿幕 / 透明背景推流模式</b></sub>
    </td>
  </tr>
</table>

### 交互式驱动台 & WebGL2 实时形变网格

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/studio-ui.jpg" alt="Live2D Studio 控制面板"/>
      <br/><sub><b>🎛️ 完整 WebGL2 Live2D Studio 直播驱动台</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/scene-wireframe.jpg" alt="WebGL2 形变网格线框"/>
      <br/><sub><b>📐 实时 2.5D 网格变形与骨骼物理线框透视</b></sub>
    </td>
  </tr>
</table>

---

## 😊 零崩坏 6 大表情系统（原画级贴片切换）

所有表情与漫符均在统一 2K 画布坐标下精确对齐，确保切换时轮廓严丝合缝、无鬼畜形变：

<div align="center">
  <img src="docs/images/expressions-6grid.jpg" alt="6 Expressions Showcase" width="900"/>
</div>

---

## 🧩 33 层精细拆图与 Z-Order 层级架构

针对 AI 拆图最容易穿帮的三大痛点（**左鳍耳边缘、手臂与女仆领口接缝、转头时头皮与前发缝隙**），[`scripts/prepare_chibi_assets.py`](scripts/prepare_chibi_assets.py) 采用「闭合外轮廓泛洪抠图 + 领口荷叶边独立 Z=6 遮罩层 + 发际线安全裁切」策略，经实测全图还原度 **`IoU = 99.17%`**。

<div align="center">
  <img src="docs/images/layer-breakdown.jpg" alt="33-Layer Breakdown Sheet" width="920"/>
</div>

### 渲染管线 Z-Order 层次图（自底向上 Z=0 → Z=32）

```mermaid
flowchart LR
  subgraph BACK["后景层 Z=0..2"]
    Z0["PartHairBack (Z=0..1)<br/>back_hair_l / back_hair_r"]
    Z2["PartTail (Z=2)<br/>tail（鲸鱼尾弹簧摆动）"]
  end

  subgraph BODY["身体与四肢 Z=3..6"]
    Z3["PartBody (Z=3)<br/>body_dress_legs（果冻弹跳）"]
    Z4["PartArmR / L (Z=4..5)<br/>arm_r / arm_l（抬手欢呼）"]
    Z6["PartCollar (Z=6)<br/>collar_frills（遮蔽肩部接缝）"]
  end

  subgraph HEAD["头部与五官 Z=7..28"]
    Z7["PartEarR & PartHeadband (Z=7..8)<br/>fin_ear_r / headband_lace"]
    Z9["PartHead (Z=9..10)<br/>face_base / blush_overlay"]
    Z11["PartEyes (Z=11..19)<br/>Stencil 瞳孔 + 3段眨眼 + 3表情眼"]
    Z20["PartMouth (Z=20..24)<br/>neutral / cat ω / smile / surprised / talk"]
    Z25["PartHairFront & EarL (Z=25..28)<br/>front_hair / fin_ear_l / headband_bow / ahoge"]
  end

  subgraph FX["漫符特效 Z=29..32"]
    Z29["PartStickers (Z=29..32)<br/>heart / bubble / exclaim / sweat"]
  end

  BACK --> BODY --> HEAD --> FX
```

---

## 🎬 18 秒实机宣传视频与多比例封面

仓库 [`output/`](output/) 目录已打包全套可直接发布的实机演示素材与 Live2D PSD：

| 产出文件 | 规格 | 说明 |
| :--- | :--- | :--- |
| [`output/chibi_whale_live2d.psd`](output/chibi_whale_live2d.psd) | `2048×2048` · 33 层 · `9.9 MB` | 标准 Live2D Cubism 分层 PSD（14 独立 `Part*` 分组，PackBits RLE） |
| [`output/chibi_whale_promo.mp4`](output/chibi_whale_promo.mp4) | `1280×720` · 30fps · 18s · `9.1 MB` | 实机录屏宣传片（含卡点二次元 BGM + 互动音效，展示面捕/抬手跳/换背景/OBS） |
| [`output/chibi_whale_cover_16x9.png`](output/chibi_whale_cover_16x9.png) | `1920×1080` (16:9) | B站 / YouTube 横屏高清封面 |
| [`output/chibi_whale_cover_4x3.png`](output/chibi_whale_cover_4x3.png) | `1600×1200` (4:3) | 经典 4:3 视频 / 帖子封面 |
| [`output/chibi_whale_cover_3x4.png`](output/chibi_whale_cover_3x4.png) | `1200×1600` (3:4) | 小红书 / 抖音竖屏信息流封面 |

---

## 🎥 直播接入指南（OBS Studio / 哔哩哔哩直播姬）

### 方式一：Chrome 窗口采集 + 绿幕/纯净模式（最推荐）
1. 打开在线 Demo [`https://hirohana77.github.io/chibi-whale-live2d/`](https://hirohana77.github.io/chibi-whale-live2d/) 或本地运行 `npm run dev` 打开 `http://127.0.0.1:5174/`；
2. 点击右侧 **「📷 开启摄像头面捕」**（可同时勾选 **「🖐 抬手小跳」**），摆好自然坐姿后按 **`C`** 校准零点；
3. 舞台背景切换到 **「绿幕」**，按快捷键 **`P`** 进入纯净无 UI 模式；
4. 在 OBS 中添加 **「窗口采集」**，右键滤镜添加 **「色度键（Chroma Key，绿色）」** 即可无缝叠加到游戏或桌面画面。

### 方式二：OBS 透明浏览器源（零绿边）
- 点击驱动台中的 **「📋 复制 OBS 透明浏览器源链接」**（如 `http://127.0.0.1:5174/?obs=1&bg=transparent&face=1`）；
- 在 OBS 中添加 **「浏览器源」**，分辨率设为 `1000 × 1000` 即可实现 Alpha 透明通道直出。

---

## ⌨️ 直播快捷键速查（纯净模式下同样生效）

| 按键 | 功能 | 说明 |
| :---: | :--- | :--- |
| `1` | 默认日常（全自动面捕） | 视线、眨眼、说话口型、大笑弯月 & 挑眉惊讶全自动跟随摄像头 |
| `2` – `7` | 表情快捷锁定 | 开心弯月 / 星星眼 / 猫猫得意 / 委屈泪眼 / 惊讶 / 困倦（头动与口型仍跟随真人） |
| `Q` / `W` / `E` / `R` | 一键萌态动作 | 摸摸头（飘爱心）/ 原地小跳 / 抖抖鳍耳 / 摇摇尾巴 |
| `C` | 校准面捕零点 | 以当前坐姿居中重置头部角度 |
| `P` | 纯净模式开关 | 一键隐藏 / 恢复全部控制面板与 HUD |

---

## 🚀 本地运行与二次开发

```bash
# 1. 克隆仓库
git clone https://github.com/hirohana77/chibi-whale-live2d.git
cd chibi-whale-live2d

# 2. 安装依赖（postinstall 会自动将 MediaPipe WASM 同步到 public/mediapipe/wasm/）
npm install

# 3. 启动本地开发服务器（默认 http://127.0.0.1:5174）
npm run dev

# 4. 打包生产版本
npm run build
```

### 目录结构

```text
chibi-whale-live2d/
├── index.html                        # 直播驱动台主页面
├── src/
│   ├── main.ts                       # UI 交互、OBS 路由、背景管理、快捷键与录屏导演钩子
│   ├── style.css                     # 暗色玻璃拟态控制面板样式
│   └── engine/
│       ├── types.ts                  # 图层、表情、动作、面捕/手势状态定义
│       ├── rig.ts                    # 33 层骨骼联动、±10° 限幅视差、表情/口型状态机
│       ├── physics.ts                # 果冻弹跳与弹簧阻尼物理求解器
│       ├── webglRenderer.ts          # WebGL2 网格变形、Stencil 眼珠遮罩与线框渲染器
│       ├── faceTracker.ts            # 本地离线 MediaPipe FaceLandmarker 封装
│       └── handTracker.ts            # 本地离线 MediaPipe HandLandmarker 抬手检测
├── public/
│   ├── assets/                       # 33 张精裁 2K PNG 部件 + manifest.json
│   ├── backgrounds/                  # 3 套 16:9 景深背景（seaside / bedroom / conservatory）
│   └── mediapipe/                    # face_landmarker.task & hand_landmarker.task（WASM 由 npm 自动同步）
├── scripts/
│   ├── prepare_chibi_assets.py       # 33 层自动化精裁、闭合轮廓抠图与质检管线
│   ├── export_chibi_psd.py           # Live2D Cubism 分层 PSD 导出脚本
│   ├── render_promo.mjs              # Playwright 实机宣传片逐帧渲染脚本
│   ├── make_promo_audio.py           # 卡点二次元 BGM 与互动音效合成器
│   └── render_covers.mjs             # 16:9 / 4:3 / 3:4 多比例封面生成器
├── output/                           # Live2D PSD、18s 宣传视频与三比例高清封面
└── docs/images/                      # README 展示图
```

---

## 🔗 相关项目

- 姊妹篇（写实比例 27 层 AI 拆图 Live2D 探索）：[hirohana77/live2d-character-studio](https://github.com/hirohana77/live2d-character-studio)
