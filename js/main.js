// On the Roof 主站模块化入口
// 架构：高 DPR WebGL（天空/四态云/西湖水面）+ 分层 2D 5K 清晰度画布 + #4 连续世界光照引擎 + 小白猫 2D 生活系统

import { FLAGS, PLANTS } from "./config.js";
import { assetStore, initCoreAssets, loadPlantAsset, syncBakedAssets } from "./assets.js";
import { getRoofGeometry, getSceneGeometry } from "./camera.js";
import { computeWorldLight, getSceneTheme, getSunShadow, sampleSkyColors } from "./world-light.js";
import { createFavicon } from "./favicon.js";
import { createSkyWaterRenderer } from "./sky-water-gl.js";
import { createWestLakeScene } from "./westlake-scene.js";
import { createRoofScene } from "./roof-scene.js";
import { createCatLife } from "./cat-life.js";
import { createAtmoFx } from "./atmo-fx.js";
import { initAudioAndUI } from "./audio-ui.js";
import { initAbout } from "./about.js";
import { initDiscShelf } from "./disc-shelf.js";
import { createAlbumScene } from "./album-scene.js";
import { viewH, viewW } from "./viewport.js";
import { fetchLiveWeather, getCrowdLevel, getLocalRoofHour, loadWorldObjects, updateWindVector, worldState } from "./world-state.js";

// URL 模式类名挂载
if (FLAGS.labMode) document.body.classList.add("lab-mode");
if (FLAGS.cormorant) document.body.classList.add("font-cormorant");
if (FLAGS.plateMode) document.body.classList.add("plate-mode");

// 左下角 CD 入口与天空 CD 画廊（在音频系统就绪后挂载回调）
let discShelf = null;

// 焦点框只给用 Tab 操作的人看：浏览器会在「鼠标点过按钮后按任意快捷键」时也画出来，对鼠标用户是多余的白框
window.addEventListener("keydown", (e) => {
  if (e.key === "Tab") document.documentElement.classList.add("kbd-nav");
}, true);
window.addEventListener("pointerdown", () => document.documentElement.classList.remove("kbd-nav"), true);

// 画布与上下文
const glCanvas = document.getElementById("sky-gl");
const farCanvas = document.getElementById("far-canvas");
const midCanvas = document.getElementById("mid-canvas");
const nearCanvas = document.getElementById("near-canvas");
const litterCanvas = document.getElementById("litter-canvas");
const roofCanvas = document.getElementById("roof-canvas");
const mistVeil = document.getElementById("world-mist-veil");
const atmoCanvas = document.getElementById("atmo-canvas");
const floorInteract = document.getElementById("floor-interact");
const yarnBallHit = document.getElementById("yarn-ball-hit");

const fctx = farCanvas.getContext("2d");
const mctx = midCanvas.getContext("2d");
const nctx = nearCanvas.getContext("2d");
const lctx = litterCanvas.getContext("2d");
const rctx = roofCanvas.getContext("2d");
const actx = atmoCanvas.getContext("2d");

// 天气/时间切换的极轻空气薄纱呼吸（纯 CSS 关键帧、0.11~0.16 极轻通透峰值、带 900ms 防连闪、绝不阻塞主循环）
const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let lastMistPulseMs = 0;

function pickMistVeilColor() {
  const h = ((worldState.hour % 24) + 24) % 24;
  if (h >= 19.3 || h < 5.6) return "rgba(20, 32, 56, 0.16)";       // 极轻深月蓝薄纱
  if ((h >= 16.2 && h < 19.3) || (h >= 5.6 && h < 7.2)) {
    return worldState.weather === "rain" ? "rgba(148, 156, 174, 0.12)" : "rgba(236, 206, 190, 0.12)";
  }
  if (worldState.weather === "rain") return "rgba(176, 192, 210, 0.12)"; // 极轻烟雨灰纱
  return "rgba(238, 244, 250, 0.11)";                                    // 极轻云雾薄纱
}

function pulseWorldMistBreath() {
  if (!mistVeil || reduceMotionQuery.matches || worldState.scrubbing) return;
  const now = performance.now();
  // 防连闪：切回 Live 时点击与异步实况天气回调会连续触发两次 onStateChange，1050ms 内只呼吸一次
  if (now - lastMistPulseMs < 1050) return;
  lastMistPulseMs = now;
  mistVeil.style.background = pickMistVeilColor();
  mistVeil.classList.remove("is-breathing");
  void mistVeil.offsetWidth;
  mistVeil.classList.add("is-breathing");
}

let layerDpr = 1;
const layerCache = { farKey: "", nearKey: "" };
let bgForceDirty = true;

function invalidateStaticLayers() {
  layerCache.farKey = "";
  layerCache.nearKey = "";
  bgForceDirty = true;
}

// 初始化各独立子系统
const skyWaterGL = createSkyWaterRenderer(glCanvas);
const syncFavicon = FLAGS.plateMode ? null : createFavicon(glCanvas, skyWaterGL);
const westLakeScene = createWestLakeScene();
const roofScene = createRoofScene(lctx);
const atmoFx = createAtmoFx();
const catLife = createCatLife({
  fallingLeaves: atmoFx.fallingLeaves,
  yarnBallHit,
  floorInteract,
  onPetPurr: (kind) => ui?.playCatPurr?.(kind),
});

function getCam() {
  return getSceneGeometry(viewW() || 1280, viewH() || 800);
}

const ui = initAudioAndUI({
  getCam,
  sampleSky: () => sampleSkyColors(getCam()),
  onStateChange: () => {
    pulseWorldMistBreath();
    updateWindVector(getCam().headingAz);
    invalidateStaticLayers();
  },
  onCatLeap: () => catLife.triggerCatLeafLeap(true),
  onCatRoll: () => catLife.startCatBellyRoll(true),
  onCatWatch: () => catLife.triggerCatWatchLake(true),
  onTriggerGust: () => roofScene.triggerGust(),
  onToggleDiscs: () => discShelf?.setOpen(!discShelf.isOpen()),
  onDrawerOpen: () => {
    discShelf?.dismissHint();
    discShelf?.setOpen(false);
    discShelf?.setListOpen(false);
  },
});

const albumScene = createAlbumScene({
  ui,
  onStateChange: () => {
    updateWindVector(getCam().headingAz);
    invalidateStaticLayers();
  },
  getPlayback: () => discShelf?.getPlayback(),
});

discShelf = initDiscShelf({
  onSlotClick: (kind) => ui.playSlotInClick?.(kind),
  onListeningChange: (playing) => ui.setHeadphoneDuck?.(playing),
  onPlaybackChange: (info) => albumScene.update(info),
  onOpenChange: (open) => {
    if (open) {
      ui.setDrawerOpen(false);
    }
  },
});

initAbout({ ui, discShelf });

// 画布清晰度与功耗分级管理：
// - 主角锐利层（far/near/roof）维持 min(dpr, 2)，保证银杏、白猫、护栏与雷峰塔边缘锐利；
// - 柔和动效层（mid/litter/atmo）走 min(dpr, 1.25)，像素数减少 60% 且柔叶雨雪肉眼无损；
// - WebGL 天湖层走 min(dpr, 1.0)（柔云水波本就是连续渐变，大幅降低 GPU 片段着色器与 WindowServer 合成负载）。
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const softDpr = Math.min(dpr, 1.25);
  const glDpr = Math.min(dpr, 1.0);
  layerDpr = dpr;

  const w = viewW();
  const h = viewH();

  skyWaterGL.resize(w, h, glDpr);

  [
    [farCanvas, fctx, dpr],
    [nearCanvas, nctx, dpr],
    [roofCanvas, rctx, dpr],
    [midCanvas, mctx, softDpr],
    [litterCanvas, lctx, softDpr],
    [atmoCanvas, actx, softDpr],
  ].forEach(([c, ctx, scale]) => {
    c.width = Math.max(1, Math.floor(w * scale));
    c.height = Math.max(1, Math.floor(h * scale));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  });

  roofScene.invalidateCaches();
  invalidateStaticLayers();
  roofScene.updatePlantLayout(w, h);
  catLife.layoutCatProps(getRoofGeometry(w, h));
  updateWindVector(getCam().headingAz);
  ui.placeHero();
}

// 桌面仅保留轻量热区光标检测（停用鼠标微视差，彻底避免移动鼠标击穿 4 层静态风景缓存）
let lastFloorCursor = "";
window.addEventListener(
  "pointermove",
  (e) => {
    const nextCursor = catLife.catClickTarget(e) ? "pointer" : "";
    if (nextCursor !== lastFloorCursor) {
      floorInteract.style.cursor = nextCursor;
      lastFloorCursor = nextCursor;
    }
  },
  { passive: true }
);

let touchStartX = null;
let touchStartYaw = 0;
window.addEventListener(
  "touchstart",
  (e) => {
    // 从控件、唱片或面板开始的手势只交给它们。拖出控件后也不接管。
    touchStartX = null;
    if (e.target.closest?.(".stage-ui, .corner-disc, .corner-lab, .disc-shelf, #aboutRoof, #yarn-ball-hit")) return;
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartYaw = worldState.targetPanYawDeg;
    }
  },
  { passive: true }
);
window.addEventListener(
  "touchmove",
  (e) => {
    if (touchStartX !== null && e.touches.length === 1) {
      const dx = e.touches[0].clientX - touchStartX;
      worldState.targetPanYawDeg = Math.max(-18, Math.min(18, touchStartYaw - (dx / Math.max(320, viewW())) * 28));
    }
  },
  { passive: true }
);
function stopPan() {
  touchStartX = null;
}
window.addEventListener("touchend", stopPan, { passive: true });
window.addEventListener("touchcancel", stopPan, { passive: true });

// 加载全部 7 张新 2x WebP 风景图层、天台底板、季节主角树与 world.json 生长插槽
initCoreAssets(() => {
  roofScene.updatePlantLayout(viewW(), viewH());
  invalidateStaticLayers();
});
loadPlantAsset(worldState.season, () => {
  roofScene.updatePlantLayout(viewW(), viewH());
});
loadWorldObjects().then((objs) => {
  objs.forEach((o) => {
    if (o.src) {
      const im = new Image();
      im.src = o.src;
      o._img = im;
    }
  });
});

window.addEventListener("resize", resize);
resize();

// 标签页隐藏彻底停循环；窗口可见时（不论是否聚焦）按三档帧率运行：
// - 前景雨雪与落叶（atmo）：60fps。中近景雨丝在 30fps 下单帧位移超过自身长度，会明显跳动；
// - 其余 2D 生命（飞鸟、游船、白猫、银杏）：30fps；
// - WebGL 天湖着色器：隔帧 15fps。
let paused = document.hidden;
let rafId = 0;
let lastWeatherFetchMs = Date.now();
const startTs = performance.now();
let lastTs = startTs;
let lastBgTs = startTs;
let glFrameTick = 0;
let cachedEnv = null;
// 均留约 3–4ms 垂直同步抖动容差；ATMO 档同时把 120Hz 屏封顶在 60fps
const FRAME_INTERVAL = 29;
const ATMO_INTERVAL = 13;
let lastAtmoTs = startTs;

function scheduleLoop() {
  if (!paused && !rafId) {
    lastTs = performance.now();
    lastAtmoTs = lastTs;
    lastBgTs = lastTs;
    bgForceDirty = true;
    rafId = requestAnimationFrame(loop);
  }
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

// 跨过杭州午夜或隔天回到标签页时同步客流，保留当天的手动试排。
let crowdDay = Math.floor((Date.now() + 8 * 3600000) / 86400000);
function syncLiveClock() {
  worldState.hour = getLocalRoofHour();
  const now = Date.now();
  const day = Math.floor((now + 8 * 3600000) / 86400000);
  if (day !== crowdDay) {
    crowdDay = day;
    worldState.crowd = getCrowdLevel(now);
    worldState.holiday = worldState.crowd > 0;
    ui.syncDrawerChips();
  }
}

document.addEventListener("visibilitychange", () => {
  paused = document.hidden;
  if (paused) {
    stopLoop();
  } else {
    if (worldState.live) {
      syncLiveClock();
      ui.updateStatusUI(skyWaterGL.available);
      // 离开超过 15 分钟回来：天气可能早变了，渐变过去但不等第二次判定
      if (Date.now() - lastWeatherFetchMs > 900000) refreshLiveWeatherSmooth({ inertia: false });
    } else if (Date.now() - lastWeatherFetchMs > 900000) {
      refreshObservation();
    }
    scheduleLoop();
  }
});

function renderAtmo(now) {
  if (FLAGS.plateMode || !cachedEnv || now - lastAtmoTs < ATMO_INTERVAL) return;
  const dt = Math.min((now - lastAtmoTs) / 1000, 0.06);
  lastAtmoTs = now;
  atmoFx.render(actx, {
    w: viewW(),
    h: viewH(),
    elapsed: (now - startTs) / 1000,
    dt,
    windMul: 0.65 + Math.min(worldState.windSpeed, 12) * 0.11,
    worldLight: cachedEnv.worldLight,
    theme: cachedEnv.theme,
    roofScene,
  });
}

// 手机 Safari 顶部灵动岛 / 状态栏那一条由浏览器自己填色（取 theme-color 与页面底色），画布画不到那里。
// 每 2 秒从刚画完的 WebGL 天空顶边取几个点求平均，让那一条跟着天色走，而不是固定的深蓝底色。
const themeMeta = document.querySelector('meta[name="theme-color"]');
let lastTintTs = -1e9;
let lastTintHex = "";
const tintPx = new Uint8Array(4);
function syncChromeTint(now) {
  if (now - lastTintTs < 2000) return;
  lastTintTs = now;
  const gl = glCanvas.getContext("webgl");
  if (!gl || !glCanvas.height) return;
  let r = 0;
  let g = 0;
  let b = 0;
  const n = 5;
  const y = glCanvas.height - 1; // WebGL 的 y 从底部算起，这一行是屏幕最顶上
  for (let i = 0; i < n; i++) {
    const x = Math.floor((glCanvas.width * (i + 0.5)) / n);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, tintPx);
    r += tintPx[0];
    g += tintPx[1];
    b += tintPx[2];
  }
  if (r + g + b === 0) return; // 还没画出东西
  const hex = "#" + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("");
  if (hex === lastTintHex) return;
  lastTintHex = hex;
  themeMeta?.setAttribute("content", hex);
  document.documentElement.style.backgroundColor = hex;
  document.body.style.backgroundColor = hex;
}

function loop(now) {
  rafId = 0;
  if (paused) return;
  rafId = requestAnimationFrame(loop);

  // Z3：前景飘落与降水层独立 60fps，不受下方 30fps 分频限制
  renderAtmo(now);

  if (now - lastTs < FRAME_INTERVAL) return;
  const dt = Math.min((now - lastTs) / 1000, 0.06);
  lastTs = now;
  const elapsed = (now - startTs) / 1000;

  // 仅当移动端触摸环视存在偏航差值时平滑收敛
  if (Math.abs(worldState.targetPanYawDeg - worldState.panYawDeg) > 0.01) {
    worldState.panYawDeg += (worldState.targetPanYawDeg - worldState.panYawDeg) * 0.14;
    bgForceDirty = true;
  }

  const w = viewW();
  const h = viewH();
  const needGL = !cachedEnv || bgForceDirty || worldState.scrubbing || (glFrameTick & 1) === 0;
  glFrameTick++;

  if (needGL) {
    const bgDt = Math.min(Math.max((now - lastBgTs) / 1000, dt), 0.14);
    lastBgTs = now;
    bgForceDirty = false;

    const g = getRoofGeometry(w, h);
    const cam = getSceneGeometry(w, h);
    const sky = sampleSkyColors(cam);
    const worldLight = computeWorldLight(sky, worldState);
    const theme = getSceneTheme(sky, worldLight);
    const shadow = getSunShadow(sky);
    // 湖岸和银杏共用天台的投影方向，直射光随雨雾和夜色消退。
    worldLight.bankSun = {
      power: shadow.strength * worldLight.sunStrength * Math.max(0, 1 - 4 * worldLight.weatherMute)
        * (1 - worldLight.wetness) * (1 - worldLight.night),
      side: shadow.lateral,
      reach: shadow.forward,
    };
    cachedEnv = { g, cam, sky, worldLight, theme, shadow };

    // 雷暴远空偶发微闪
    if (worldState.weatherCode >= 95 && Math.random() < bgDt * 0.08) {
      worldState.lightning = 0.85;
    } else {
      worldState.lightning = Math.max(0, worldState.lightning - bgDt * 3.2);
    }

    // 离屏按需统一着色烘焙：
    // - 每帧都把所有图层按当前光照烘满（全量 9 层实测 11–26ms）。拖动时间滑块和播歌自动切景时天色每帧都在变，
    //   以前拖动期间每帧只烘 2 层，各图层要分好几帧才轮到，天空先变、山树天台各自错开跟上，看着割裂。
    const { farDirty, plateDirty, pending } = syncBakedAssets(worldLight, { maxJobs: 16 });
    if (farDirty) layerCache.farKey = "";
    if (plateDirty) layerCache.nearKey = "";
    if (pending) bgForceDirty = true;

    // 1) Z0: WebGL 实时大天地（15fps 优雅舒缓：天空 + 四态云 + 西湖水面 + 水泥地面）
    if (!worldState.scrubbing) syncFavicon?.(cam, theme);
    skyWaterGL.render({ elapsed, sky, worldLight, theme, state: worldState });
    syncChromeTint(now);

    // 2) Z2-far: 静态缓存远山长卷 + 湖面倒影 + 雷峰塔夜景灯光
    const panQ = Math.round(cam.hillsX * 2);
    const farKey = `${w}x${h}@${layerDpr}_${worldLight.cacheKey}_${assetStore.readyVersion}_${Math.round((sky.lampGlow || 0) * 25)}_${Math.round(Math.min(worldState.windSpeed, 9) * 2)}_${panQ}`;
    if (farKey !== layerCache.farKey) {
      fctx.clearRect(0, 0, w, h);
      westLakeScene.drawFarLayer(fctx, cam, sky, worldLight);
      layerCache.farKey = farKey;
    }

    // 4) Z2-near: 静态缓存天台底板 + 雨天水洼 + 轻盈雾银护栏 + 薄雪
    roofScene.updatePuddle(sky, worldLight, w, h, bgDt, layerDpr);
    const nearKey = `${w}x${h}@${layerDpr}_${worldLight.cacheKey}_${assetStore.readyVersion}_${Math.round(roofScene.puddle.alpha * 20)}_${roofScene.puddle.bakedKey}`;
    if (nearKey !== layerCache.nearKey) {
      nctx.clearRect(0, 0, w, h);
      roofScene.drawNearStatic(nctx, g, sky, worldLight, theme, w, h);
      layerCache.nearKey = nearKey;
    }

    // 5) Z2-litter: 地面落叶积聚层（平时零开销，落定新叶才印一片）
    roofScene.updateLitter(worldLight, theme, w, h, bgDt, Math.min(layerDpr, 1.25));
  }

  // 以下 2D 生命（飞鸟、游船、白猫、银杏）以 30fps 执行：
  const { g, cam, sky, worldLight, theme, shadow } = cachedEnv;

  // 3) Z2-mid: 30fps 天空微生命（飞鸟、飞机、风筝、流星）+ 1.25x DPR 中景船人
  mctx.clearRect(0, 0, w, cam.fenceBotY + 24);
  if (!FLAGS.plateMode) {
    atmoFx.renderSkyLife(mctx, { w, h, cam, elapsed, dt, worldLight, theme });
  }
  westLakeScene.drawMidLayer(mctx, cam, sky, worldLight, theme, elapsed, dt);

  // 6) Z2-roof: 天台动态前景（局部脏区清屏 + 30fps 双干银杏轻摆 + 花坛 1:1 缓存 + 小白猫生活）
  if (!FLAGS.plateMode) catLife.updateCatAI(dt, g);
  if (worldState.worldObjects && worldState.worldObjects.length) {
    rctx.clearRect(0, 0, w, h);
  } else {
    const roofBandY = Math.max(0, Math.floor(g.railTopY - Math.max(54, h * 0.07)));
    rctx.clearRect(0, roofBandY, w, h - roofBandY);
    const pr = assetStore.plant.rect;
    if (pr && pr.w > 0 && pr.h > 0) {
      const px = Math.max(0, Math.floor(pr.x - 40));
      const py = Math.max(0, Math.floor(pr.y - 24));
      const pw = Math.min(w - px, Math.ceil(pr.w + 80));
      const ph = Math.min(roofBandY - py + 8, Math.ceil(pr.h + 36));
      if (pw > 0 && ph > 0) rctx.clearRect(px, py, pw, ph);
    }
  }
  const cfg = PLANTS[worldState.season] || PLANTS.ginkgo;
  const wind = Math.min(worldState.windSpeed, 8);
  const plantSway = (0.007 + wind * 0.0013) * cfg.swayStrength * Math.sin(elapsed * (0.78 + wind * 0.09));
  roofScene.drawRoofDynamic(rctx, g, sky, worldLight, theme, shadow, elapsed, plantSway, {
    onBehindTree: (ctx) => {
      if (!FLAGS.plateMode) catLife.drawCatInPlanter(ctx, g, theme, elapsed, shadow.offsetX, "behind");
    },
    onInFrontOfTree: (ctx) => {
      if (!FLAGS.plateMode) catLife.drawCatInPlanter(ctx, g, theme, elapsed, shadow.offsetX, "front");
    },
  });
  if (!FLAGS.plateMode) catLife.drawCatScene(rctx, g, theme, elapsed, shadow.offsetX);
}

// 预览其他时段时，沿用原有的刷新周期，仅更新图标的杭州天气。
function refreshObservation() {
  if (!syncFavicon) return;
  lastWeatherFetchMs = Date.now();
  fetchLiveWeather(null, { observeOnly: true });
}

// 启动实况与定时刷新
ui.applyLanguage();
ui.syncDrawerChips();
ui.updateStatusUI(skyWaterGL.available);

if (worldState.live) {
  lastWeatherFetchMs = Date.now();
  fetchLiveWeather(() => {
    updateWindVector(getCam().headingAz);
    ui.syncDrawerChips();
    ui.updateStatusUI(skyWaterGL.available);
    ui.updateAudioMood();
    invalidateStaticLayers();
  });
} else {
  refreshObservation();
}

// 每分钟推进本地太阳高度，每 15 分钟静默刷新杭州实况气象（标签页隐藏时自动跳过，恢复可见时补同步）
setInterval(() => {
  if (worldState.live && !document.hidden) {
    syncLiveClock();
    ui.updateStatusUI(skyWaterGL.available);
  }
}, 60000);

// 后台刷新：渐变过去（约 8 秒），天气类型要连续两次一致才换（见 world-state.js liveTarget / tweenLive）
const onLiveWeatherFrame = () => {
  updateWindVector(getCam().headingAz);
  invalidateStaticLayers();
};
function refreshLiveWeatherSmooth({ inertia = true } = {}) {
  lastWeatherFetchMs = Date.now();
  fetchLiveWeather(
    () => {
      updateWindVector(getCam().headingAz);
      ui.syncDrawerChips();
      ui.updateStatusUI(skyWaterGL.available);
      ui.updateAudioMood();
      invalidateStaticLayers();
    },
    { smooth: true, inertia, onFrame: onLiveWeatherFrame }
  );
}

setInterval(() => {
  if (document.hidden) return;
  if (worldState.live) refreshLiveWeatherSmooth();
  else refreshObservation();
}, 900000);

scheduleLoop();
