import {towerLights} from "./lake/terrain.js";
import { boatPalette, boatShapes, paintBoatLights, paintLampTrail, canopy, classicRoof, classicWall, paintCabin, tourWash } from "./lake/boats.js";
import {drawReflection} from "./lake/sudi.js";
import {towers} from "./lake/islets.js";
import {waterMarks,opacity} from "./lake/water.js";
// 西湖远中景生态层（严格对齐 7 张新 2x WebP 素材与 18mm 拓扑）
// 包含：远山/倒影/雷峰塔夜灯、三潭印月与三石塔、湖心亭、苏堤(两拱桥+夜灯)、白堤(成簇垂柳+锦带桥+雨伞行人+穿桥摇橹船)、孤山、外湖画舫、北山街(民国老洋房+夜窗灯)

import { SCENE_ASSETS } from "./config.js";
import { assetStore, baidiEdgeYAt } from "./assets.js";
import { colStr, hazeToward, themeMix } from "./world-light.js";
import { boatCount, smooth as sm } from "./lake/traffic.js";
import { hzDateParts, isMidAutumnNight, worldState } from "./world-state.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function nextRngState(state) {
  return (state * 1664525 + 1013904223) >>> 0;
}

function makeRng(seed) {
  return rngFromFirstState(nextRngState(seed >>> 0));
}

// 两堤行人从既定序列的首个输出状态开始，保留位置、步态和停留时间。
function rngFromFirstState(firstState) {
  let state = firstState;
  return () => {
    const value = state / 4294967296;
    state = nextRngState(state);
    return value;
  };
}

// 折线插值：按原图 X 求路面 Y
function roadYAt(road, x) {
  // 两堤的采样点按 X 递增。二分查找右端点，避免每位行人的双脚逐帧从堤头遍历。
  let idx = 0, end = road.length;
  while (idx < end) {
    const mid = (idx + end) >>> 1;
    if (road[mid][0] >= x) end = mid;
    else idx = mid + 1;
  }
  if (idx === road.length) return road[road.length - 1][1];
  const [x0, y0] = road[Math.max(0, idx - 1)];
  const [x1, y1] = road[idx];
  return x0 === x1 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

// 堤身仿射投影参数（精准对齐左右两个水线接触点）
function causewayProjection(spec, baked, x0, y0, x1, y1, drawH) {
  const [leftY, rightY] = spec.contacts;
  const sy = drawH / baked.height;
  const shear = (y1 - y0 - (rightY - leftY) * sy) / baked.width;
  const top = y0 - leftY * sy;
  return { sy, shear, top, sx: (x1 - x0) / baked.width };
}

function causewayFootY(spec, baked, proj, t) {
  const x = Math.max(0, Math.min(1, t)) * baked.width;
  return proj.top + x * proj.shear + roadYAt(spec.road, x) * proj.sy;
}

// 初始化白堤微缩行人（128 组：悠闲慢步 + 约两成驻足看湖/桥边拍照 + 3 位早晚出没的慢跑者）
// 刻意“超配”：人在屏幕上只有几个像素，按真实人数和速度会显得堤上空、人不动。
// 人数约为真实感的两倍；速度约为真实的三倍（白堤散步 3–5 分钟走完，慢跑约 1.5 分钟），
// 但工作日/周末/黄金周、早晚与正午、晴雨之间的差距都按同一比例保留
function buildBaidiWalkers() {
  const rng = rngFromFirstState(2657734068);
  const list = [];
  for (let i = 0; i < 128; i++) {
    const isJogger = i === 1 || i === 5 || i === 43;
    const pair = !isJogger && rng() < 0.36;
    const pausedInit = !isJogger && rng() < 0.20;
    const baseSpeed = 0.0033 + rng() * 0.0022;
    list.push({
      t: rng(),
      dir: rng() < 0.5 ? 1 : -1,
      speed: isJogger ? 0.0044 + rng() * 0.0004 : pair ? baseSpeed * 0.86 : baseSpeed,
      pace: isJogger ? 3.2 + rng() * 0.4 : 2.35 + rng() * 0.85,
      walkPhase: rng() * Math.PI * 2,
      strideBlend: pausedInit ? 0 : 1,
      pauseTimer: pausedInit ? 3 + rng() * 7 : 0,
      walkTimer: 14 + rng() * 22,
      seed: rng() * 100,
      lane: (rng() - 0.5) * 0.42,
      height: 0.86 + rng() * 0.26,
      coat: isJogger ? (i === 1 ? 6 : 7) : Math.floor(rng() * 8),
      umbrella: Math.floor(rng() * 6),
      rain: rng() < 0.58,
      snowUmbrella: rng() < 0.46,
      pair,
      jogger: isJogger,
    });
  }
  return finishWalkers(list);
}

// 初始化苏堤远景行人（88 组：比白堤慢一档、保留远近层次，散步 5–8 分钟走完 + 自然驻足观景 + 2 位远景慢跑者）
function buildSudiWalkers() {
  const rng = rngFromFirstState(2436538380);
  const list = [];
  for (let i = 0; i < 88; i++) {
    const isJogger = i === 2 || i === 37;
    const pair = !isJogger && rng() < 0.30;
    const pausedInit = !isJogger && rng() < 0.20;
    const baseSpeed = 0.0021 + rng() * 0.0012;
    list.push({
      t: rng(),
      dir: rng() < 0.5 ? 1 : -1,
      speed: isJogger ? 0.0028 : pair ? baseSpeed * 0.86 : baseSpeed,
      pace: isJogger ? 2.9 : 1.95 + rng() * 0.70,
      walkPhase: rng() * Math.PI * 2,
      strideBlend: pausedInit ? 0 : 1,
      pauseTimer: pausedInit ? 4 + rng() * 8 : 0,
      walkTimer: 15 + rng() * 24,
      seed: rng() * 100,
      lane: (rng() - 0.5) * 0.24,
      height: 0.88 + rng() * 0.24,
      coat: isJogger ? 6 : Math.floor(rng() * 8),
      umbrella: Math.floor(rng() * 6),
      rain: rng() < 0.52,
      snowUmbrella: rng() < 0.44,
      pair,
      jogger: isJogger,
    });
  }
  return finishWalkers(list);
}

// 每人的出场序位 rank（人流少时 rank 小的先在）、天气里谁先走 wxRank、夏天是否打遮阳伞，以及步态初值
function finishWalkers(list) {
  list.forEach((wk) => {
    wk.rank = (wk.seed * 0.6180339 + 0.21) % 1;
    wk.wxRank = (wk.seed * 0.7548777 + 0.47) % 1;
    wk.parasol = (wk.seed * 7.1) % 1 < 0.32;
    // 约一成五的散步者带着孩子（多半是结伴的父母），孩子个子小、步子碎，在大人前后跑来跑去
    wk.kid = !wk.jogger && (wk.seed * 3.37) % 1 < (wk.pair ? 0.32 : 0.08);
    wk.photo = false;
    wk.mateOff = null;
    wk.kidOff = null;
    wk.vis = 0;
    wk.vNom = wk.speed;
    wk.cadence = wk.pace * 0.43;
  });
  return list;
}

// 一步的前后摆幅由速度和步频反推：脚落地后相对地面不动（A = v / 4f），不再“腿慢身子快”地滑着走。
// 走得快了，一部分靠步频（散步每秒 2–2.8 步），一部分靠步幅；步幅封顶防止迈成劈叉，极快时允许极轻微的滑动
function strideAmp(wk, spanPx, sc) {
  const a = (wk.vNom * spanPx) / (4 * Math.max(0.3, wk.cadence));
  return Math.max(0.28 * sc, Math.min((wk.isRunning ? 1.3 : 1.0) * sc, a));
}

// 更新单个西湖游客的走走停停节奏与步态相位（停步时平滑收拢双腿静立看湖；非雨雪时慢跑者轻快穿行增加动感）
function stepCausewayWalker(wk, dt, { raining, snowing, nearBridge, reduce, jogOn }) {
  if (reduce) return;
  // 慢跑者只在早晚的慢跑时段出来（时段与天气由 jogOn 给出），速度约为散步的 2.4 倍，步频约每秒 2.8 步
  const activeJogger = wk.jogger && jogOn;
  wk.isRunning = activeJogger;
  if (activeJogger) {
    wk.pauseTimer = 0;
    wk.vNom = wk.speed * 2.4;
    wk.cadence = wk.pace * 0.48; // 慢跑约每秒 3 步
    wk.t += wk.dir * wk.vNom * dt;
    wk.walkPhase += Math.PI * 2 * wk.cadence * dt;
    wk.strideBlend += (1 - wk.strideBlend) * Math.min(1, dt * 6);
  } else if (wk.pauseTimer > 0) {
    // 大雨时大家更快离开驻足点；晴天/雪天悠然赏景
    wk.pauseTimer -= dt * (raining ? 2.2 : 1.0);
    wk.strideBlend += (0 - wk.strideBlend) * Math.min(1, dt * 5);
    if (wk.pauseTimer <= 0) {
      wk.pauseTimer = 0;
      wk.photo = false;
      wk.walkTimer = 14 + ((wk.seed * 13.7 + wk.t * 41) % 20);
      // 看完湖偶尔有人掉头往回走（桥上更常见）；大多数人还是走完全程
      if ((wk.seed * 31.7 + wk.t * 97) % 1 < (nearBridge ? 0.15 : 0.07)) wk.dir = -wk.dir;
    }
  } else {
    const weatherMul = raining ? 1.08 : snowing ? 0.90 : 1.0;
    // 拱桥上人挤、边走边看，放慢约三成；人自然在桥上扎堆
    const bridgeSlow = nearBridge ? 0.7 : 1;
    wk.vNom = wk.speed * weatherMul * bridgeSlow;
    wk.cadence = wk.pace * 0.43 * weatherMul * (nearBridge ? 0.85 : 1); // 散步约每秒 2–2.8 步（比真实略快，配合超配的速度）
    wk.t += wk.dir * wk.vNom * dt;
    wk.walkPhase += Math.PI * 2 * wk.cadence * dt;
    wk.strideBlend += (1 - wk.strideBlend) * Math.min(1, dt * 5);
    // 经过拱桥观景点时更愿意停下拍张照、看一眼湖面
    wk.walkTimer -= dt * (nearBridge && !raining ? 1.85 : 1.0);
    if (wk.walkTimer <= 0 && !raining) {
      // 桥上停得更久（拍照），约一半在桥上举手机拍照，其他地方约一成
      wk.pauseTimer = (snowing ? 4 : 4.5) + ((wk.seed * 19.3 + wk.t * 53) % 6.5) + (nearBridge ? 3 : 0);
      wk.photo = (wk.seed * 11.3 + wk.t * 71) % 1 < (nearBridge ? 0.5 : 0.1);
    }
  }
  if (wk.t > 1) wk.t -= 1;
  if (wk.t < 0) wk.t += 1;
}

// 同类船按航线表顺序出场，共用航线用 nightType 指定接班的夜船。
// 夜航单独按 nightSlot 排序，没有夜航序号的船在傍晚陆续退场。
function buildFleet() {
  const routes = [
    // 跨午夜的两条慢船，外湖中部和远水各留一点灯火。
    { x0: 0.439, y0: 0.315, x1: 0.527, y1: 0.392, dir: 1, dur: 152, type: "tour", linger: true, seed: 64.2, nightSlot: 0 },
    { x0: 0.04, y0: 0.295, x1: 0.51, y1: 0.355, dir: 1,  dur: 155, type: "scull", nightType: "tour",    seed: 5.1, nightSlot: 1 },
    // 早起的摇橹船、画舫和北里湖近水航线。
    { x0: 0.22, y0: 0.824, x1: 0.48, y1: 0.731, dir: 1,  dur: 165, type: "scull",   seed: 14.3 },
    { x0: 0.05, y0: 0.068, x1: 0.43, y1: 0.088, dir: 1,  dur: 175, type: "tour",    seed: 1.1, nightSlot: 2 },
    { x0: 0.18, y0: 0.505, x1: 0.53, y1: 0.425, dir: -1, dur: 150, type: "scull", nightType: "tour",    seed: 9.2, nightSlot: 3 },
    { x0: 0.27, y0: 0.777, x1: 0.53, y1: 0.687, dir: -1, dur: 178, type: "scull",   seed: 15.9 },
    { x0: 0.60, y0: 0.185, x1: 0.87, y1: 0.315, dir: 1,  dur: 172, type: "covered", seed: 11.4, nightSlot: 17 },
    { x0: 0.23, y0: 0.195, x1: 0.61, y1: 0.289, dir: 1,  dur: 172, type: "tour",    seed: 36.8, nightSlot: 5 },
    { x0: 0.13, y0: 0.235, x1: 0.48, y1: 0.285, dir: -1, dur: 168, type: "covered", seed: 6.5, nightSlot: 6 },
    { x0: 0.11, y0: 0.435, x1: 0.43, y1: 0.412, dir: 1,  dur: 185, type: "scull",   seed: 7.9 },
    { x0: 0.67, y0: 0.345, x1: 0.96, y1: 0.405, dir: -1, dur: 148, type: "tour",    seed: 12.8, nightSlot: 7 },
    { x0: 0.39, y0: 0.123, x1: 0.71, y1: 0.164, dir: -1, dur: 175, type: "covered", seed: 50.8, nightSlot: 15 },
    { x0: 0.34, y0: 0.833, x1: 0.58, y1: 0.748, dir: 1,  dur: 172, type: "scull",   seed: 37.34 },
    { x0: 0.06, y0: 0.148, x1: 0.44, y1: 0.124, dir: 1,  dur: 165, type: "tour",    seed: 3.7, nightSlot: 9 },
    { x0: 0.17, y0: 0.571, x1: 0.50, y1: 0.525, dir: 1,  dur: 182, type: "scull",   seed: 45.64 },
    { x0: 0.27, y0: 0.395, x1: 0.65, y1: 0.345, dir: -1, dur: 166, type: "scull", nightType: "tour",    seed: 39.6, nightSlot: 10 },
    { x0: 0.11, y0: 0.054, x1: 0.44, y1: 0.042, dir: -1, dur: 190, type: "covered", seed: 2.4, nightSlot: 11 },
    // 暖季加班船。
    { x0: 0.07, y0: 0.107, x1: 0.45, y1: 0.101, dir: -1, dur: 186, type: "tour",    seed: 32.7, nightSlot: 12 },
    { x0: 0.09, y0: 0.181, x1: 0.38, y1: 0.148, dir: -1, dur: 166, type: "covered", seed: 38.2, nightSlot: 13 },
    { x0: 0.58, y0: 0.031, x1: 0.80, y1: 0.118, dir: 1,  dur: 158, type: "tour",    seed: 53.6, nightSlot: 14 },
    { x0: 0.412, y0: 0.292, x1: 0.54, y1: 0.27, dir: -1, dur: 178, type: "covered", seed: 57.8, nightSlot: 8 },
    { x0: 0.08, y0: 0.383, x1: 0.45, y1: 0.403, dir: 1,  dur: 160, type: "scull", nightType: "tour",    seed: 41.0, nightSlot: 16 },
    // 周末加密外湖和近水。
    { x0: 0.421, y0: 0.464, x1: 0.523, y1: 0.433, dir: -1, dur: 180, type: "scull", nightType: "covered", seed: 65.7, nightSlot: 4 },
    { x0: 0.21, y0: 0.372, x1: 0.54, y1: 0.312, dir: -1, dur: 166, type: "tour", nightType: "covered", seed: 25.5, nightSlot: 18 },
    { x0: 0.22, y0: 0.850, x1: 0.42, y1: 0.780, dir: 1,  dur: 172, type: "scull",   seed: 29.8 },
    { x0: 0.51, y0: 0.182, x1: 0.84, y1: 0.248, dir: -1, dur: 161, type: "scull", nightType: "tour",    seed: 48.0, nightSlot: 19 },
    { x0: 0.24, y0: 0.305, x1: 0.49, y1: 0.303, dir: 1,  dur: 159, type: "scull",   seed: 46.6 },
    { x0: 0.15, y0: 0.088, x1: 0.45, y1: 0.056, dir: 1,  dur: 180, type: "covered", seed: 21.2, nightSlot: 20 },
    { x0: 0.07, y0: 0.495, x1: 0.39, y1: 0.530, dir: -1, dur: 174, type: "scull", nightType: "covered", seed: 43.8, nightSlot: 21 },
    { x0: 0.354, y0: 0.506, x1: 0.518, y1: 0.477, dir: 1, dur: 190, type: "scull", seed: 68.1 },
    { x0: 0.20, y0: 0.028, x1: 0.50, y1: 0.032, dir: 1,  dur: 168, type: "tour",    seed: 45.2, nightSlot: 22 },
    { x0: 0.64, y0: 0.032, x1: 0.82, y1: 0.086, dir: 1,  dur: 175, type: "scull",   seed: 28.4 },
    { x0: 0.35, y0: 0.858, x1: 0.54, y1: 0.794, dir: -1, dur: 192, type: "scull",   seed: 49.4 },
    // 小长假增加中段交会和堤前归船。
    { x0: 0.126, y0: 0.256, x1: 0.403, y1: 0.206, dir: -1, dur: 152, type: "tour", seed: 70.8 },
    { x0: 0.427, y0: 0.695, x1: 0.518, y1: 0.655, dir: 1, dur: 158, type: "scull", seed: 74.3 },
    { x0: 0.29, y0: 0.095, x1: 0.58, y1: 0.087, dir: -1, dur: 157, type: "covered", seed: 52.2 },
    { x0: 0.08, y0: 0.195, x1: 0.42, y1: 0.165, dir: -1, dur: 162, type: "scull",    seed: 22.6 },
    { x0: 0.30, y0: 0.599, x1: 0.52, y1: 0.570, dir: 1,  dur: 148, type: "tour", seed: 62.1 },
    { x0: 0.58, y0: 0.241, x1: 0.92, y1: 0.335, dir: 1,  dur: 164, type: "tour",    seed: 55.0 },
    { x0: 0.345, y0: 0.170, x1: 0.552, y1: 0.215, dir: -1, dur: 180, type: "covered", seed: 72.4 },
    // 黄金周分散在不同水深的补充航线。
    { x0: 0.16, y0: 0.292, x1: 0.48, y1: 0.320, dir: -1, dur: 180, type: "scull",   seed: 56.4 },
    { x0: 0.19, y0: 0.638, x1: 0.49, y1: 0.609, dir: -1, dur: 188, type: "scull",   seed: 27.0 },
    { x0: 0.420, y0: 0.395, x1: 0.52, y1: 0.364, dir: 1, dur: 160, type: "scull", seed: 78.6 },
    { x0: 0.05, y0: 0.207, x1: 0.39, y1: 0.226, dir: 1,  dur: 158, type: "tour",    seed: 24.1 },
    { x0: 0.41, y0: 0.883, x1: 0.59, y1: 0.814, dir: -1, dur: 168, type: "scull", seed: 31.3 },
    { x0: 0.097, y0: 0.358, x1: 0.320, y1: 0.402, dir: -1, dur: 184, type: "covered", seed: 75.6 },
    { x0: 0.393, y0: 0.792, x1: 0.535, y1: 0.705, dir: 1, dur: 195, type: "scull", seed: 80.5 },
    { x0: 0.271, y0: 0.106, x1: 0.493, y1: 0.065, dir: -1, dur: 171, type: "tour", seed: 82.5 },
  ];

  // 客流只决定白天出多少船。每十艘穿插三艘画舫、五艘手摇船和两艘篷船。
  // 只在建船队时排班，保持航线表原顺序，以免改变夜航和每日错峰时间。
  const daySlots = { tour: [0, 4, 8], scull: [1, 2, 5, 6, 9], covered: [3, 7] };
  const assigned = { tour: 0, scull: 0, covered: 0 };
  routes.forEach((b) => {
    const slots = daySlots[b.type];
    const index = assigned[b.type]++;
    b.slot = Math.floor(index / slots.length) * 10 + slots[index % slots.length];
    b.dayType = b.type;
    b.rank = (b.seed * 0.6180339 + 0.137) % 1;
    b.baseDir = b.dir;
    b.progress = 0;
    b.pause = 0;
    b.wxRank = (b.seed * 0.7548777 + 0.31) % 1; // 天气不好时谁先回港（与作息错峰的 rank 分开，避免总是同几艘船缺席）
    b.vis = 0;
  });

  return {
    bridgeBoat: {
      type: "scull",
      yFrac: 0.72,
      dir: -1,
      progress: 0,
      delay: 5 + Math.random() * 35,
      offset: 0,
      duration: 42,
      seed: 1.7,
    },
    boats: routes,
  };
}

export function createWestLakeScene() {
  const baiWalkers = buildBaidiWalkers();
  const sudiWalkers = buildSudiWalkers();
  const fleet = buildFleet();
  const sudiNearCache = { bakedKey: "", readyVersion: -1, canvas: null };
  // 1:1 屏幕分辨率静态中景缓存（两小岛+倒影、苏堤、白堤+倒影、孤山+倒影；苏堤前排树；北山街底图+1:1 风动贴片）
  // 彻底避免每帧对 5120×520 / 3200×380 / 2880×320 巨图做实时缩放与仿射斜切！
  const landCache = { key: "", canvas: null, y0: 0, bh: 0 };
  const sudiNearScreenCache = { key: "", canvas: null, x0: 0, y0: 0, bw: 0, bh: 0 };
  const beishanScreenCache = { key: "", base: null, clipY: 0, clipH: 0, patches: [] };
  // 雨天北里湖与近岸极克制的雨滴微涟漪池（仅近中水可见，避开堤岛与远湖）
  const lakeRipples = Array.from({ length: 20 }, (_, i) => ({
    u: 0.06 + ((i * 0.173) % 0.88),
    v: 0.44 + ((i * 0.219) % 0.44),
    age: (i / 20) * 1.4,
    life: 1.05 + (i % 5) * 0.14,
  }));

  // 从苏堤自身已着色位图采样稀疏的前侧（临湖左侧）树冠，构建「后排高树 → 石路行人 → 前排错落矮柳」夹心层，
  // 还原苏堤“两边有树、人在树荫中穿梭、过两座拱桥时完整露面”的真实空间感，且 100% 保持 5K 同源手绘笔触与昼夜光照。
  function getSudiNearTrees(sudiEntry) {
    const bakedSudi = sudiEntry.baked;
    if (sudiNearCache.bakedKey === sudiEntry.bakedKey && sudiNearCache.readyVersion === assetStore.readyVersion && sudiNearCache.canvas) {
      return sudiNearCache.canvas;
    }
    const w = bakedSudi.width;
    const h = bakedSudi.height;
    let out = sudiNearCache.canvas;
    if (!out || out.width !== w || out.height !== h) {
      out = document.createElement("canvas");
      out.width = w;
      out.height = h;
    }
    const g = out.getContext("2d");
    g.clearRect(0, 0, w, h);

    // 8 组错落分布的前侧树冠（避开 x≈901 与 x≈1915 两座石拱桥，留出 60%+ 开阔透空看清石路与行人）
    const slots = [
      { srcX: 375,  srcW: 115, dstX: 330,  scaleW: 0.72, scaleH: 0.56, flip: true  },
      { srcX: 605,  srcW: 125, dstX: 660,  scaleW: 0.74, scaleH: 0.58, flip: false },
      { srcX: 1050, srcW: 150, dstX: 1125, scaleW: 0.76, scaleH: 0.56, flip: true  },
      { srcX: 1320, srcW: 155, dstX: 1450, scaleW: 0.78, scaleH: 0.55, flip: false },
      { srcX: 1595, srcW: 145, dstX: 1715, scaleW: 0.72, scaleH: 0.56, flip: true  },
      { srcX: 2065, srcW: 160, dstX: 2135, scaleW: 0.76, scaleH: 0.56, flip: true  },
      { srcX: 2330, srcW: 175, dstX: 2430, scaleW: 0.78, scaleH: 0.54, flip: false },
      { srcX: 2595, srcW: 170, dstX: 2725, scaleW: 0.76, scaleH: 0.56, flip: true  },
    ];

    const tmp = document.createElement("canvas");
    const tctx = tmp.getContext("2d");

    slots.forEach((s) => {
      const roadL = roadYAt(SCENE_ASSETS.sudi.road, s.srcX);
      const roadR = roadYAt(SCENE_ASSETS.sudi.road, s.srcX + s.srcW);
      const cropBot = Math.ceil(Math.max(roadL, roadR)) - 2;
      const cropTop = Math.max(0, Math.floor(Math.min(roadL, roadR) - 108));
      const cropH = Math.max(16, cropBot - cropTop);

      tmp.width = s.srcW;
      tmp.height = cropH;
      tctx.clearRect(0, 0, s.srcW, cropH);

      // 沿苏堤斜路面精确裁剪纯绿树冠（严格剔除下方浅色石路像素，绝不把石路复制叠到前面）
      tctx.save();
      tctx.beginPath();
      tctx.moveTo(0, 0);
      tctx.lineTo(s.srcW, 0);
      tctx.lineTo(s.srcW, Math.max(4, roadR - 3.5 - cropTop));
      tctx.lineTo(0, Math.max(4, roadL - 3.5 - cropTop));
      tctx.closePath();
      tctx.clip();
      tctx.drawImage(bakedSudi, s.srcX, cropTop, s.srcW, cropH, 0, 0, s.srcW, cropH);
      tctx.restore();

      // 左右两端与底沿柔和羽化，让单丛前侧树冠自然贴坐在临水路沿上
      tctx.save();
      tctx.globalCompositeOperation = "destination-in";
      const hMask = tctx.createLinearGradient(0, 0, s.srcW, 0);
      hMask.addColorStop(0, "rgba(0,0,0,0)");
      hMask.addColorStop(0.18, "rgba(0,0,0,1)");
      hMask.addColorStop(0.82, "rgba(0,0,0,1)");
      hMask.addColorStop(1, "rgba(0,0,0,0)");
      tctx.fillStyle = hMask;
      tctx.fillRect(0, 0, s.srcW, cropH);

      const vMask = tctx.createLinearGradient(0, 0, 0, cropH);
      vMask.addColorStop(0, "rgba(0,0,0,1)");
      vMask.addColorStop(0.76, "rgba(0,0,0,1)");
      vMask.addColorStop(1, "rgba(0,0,0,0)");
      tctx.fillStyle = vMask;
      tctx.fillRect(0, 0, s.srcW, cropH);
      tctx.restore();

      const dw = s.srcW * s.scaleW;
      const dh = cropH * s.scaleH;
      const dstRoadY = roadYAt(SCENE_ASSETS.sudi.road, s.dstX);
      // 树底轻坐于石路面外侧临水沿（roadY + 3.5），略低于后排高树，行人从中穿行自然时隐时现
      const dy = dstRoadY + 3.5 - dh;

      g.save();
      g.translate(s.dstX, dy);
      if (s.flip) g.scale(-1, 1);
      g.drawImage(tmp, -dw * 0.5, 0, dw, dh);
      g.restore();
    });

    sudiNearCache.bakedKey = sudiEntry.bakedKey;
    sudiNearCache.readyVersion = assetStore.readyVersion;
    sudiNearCache.canvas = out;
    return out;
  }

  // 行人衣色：按季节换一套白天色；黄昏偏暖偏暗；夜里收成路灯下的暗色人影，只留一点各自的色相
  const COATS = {
    summer: [[236, 234, 226], [154, 186, 210], [216, 198, 166], [224, 172, 172], [54, 64, 86], [188, 190, 192], [42, 42, 46], [232, 226, 200]],
    mild: [[42, 54, 70], [82, 70, 62], [64, 86, 84], [178, 154, 120], [112, 142, 172], [110, 118, 86], [222, 214, 198]],
    winter: [[38, 48, 64], [60, 50, 48], [48, 66, 68], [34, 34, 38], [198, 72, 66], [222, 164, 56], [240, 236, 228], [70, 138, 188]],
    snow: [[38, 48, 64], [60, 50, 48], [48, 66, 68], [202, 70, 66], [224, 166, 54], [242, 238, 230], [68, 140, 192], [220, 112, 88]],
  };
  const RAIN_UMBRELLAS = [[188, 82, 72], [224, 208, 174], [76, 134, 166], [118, 152, 130], [238, 242, 248], [222, 160, 86]];
  const PARASOLS = [[240, 240, 236], [38, 38, 42], [232, 184, 190], [170, 200, 222], [222, 206, 172]];
  const NIGHT_FIGURE = [58, 56, 64];
  function figureCols(theme, sky, list, alpha, hz) {
    return list.map((d) => {
      const lum = d[0] * 0.3 + d[1] * 0.59 + d[2] * 0.11;
      const dusk = [d[0] * 0.86 + 14, d[1] * 0.74 + 6, d[2] * 0.7 + 8];
      const night = [d[0] * 0.16 + NIGHT_FIGURE[0] * 0.84, d[1] * 0.16 + NIGHT_FIGURE[1] * 0.84, d[2] * 0.16 + NIGHT_FIGURE[2] * 0.84];
      return distCol(theme, sky, d, dusk, night, Math.min(0.95, alpha + (lum > 150 ? 0.06 : 0)), hz);
    });
  }

  function distCol(theme, sky, day, dusk, night, alpha, hazeK) {
    const c = themeMix(theme, day, dusk, night);
    return colStr(hazeToward(c, sky, hazeK), alpha);
  }

  // 绘制带局部树冠微风柔动的风景层（支持白堤垂柳与北山街 14 组前景树冠）
  function drawWithWindPatches(ctx, entry, x, y, w, h, wind, elapsed, projScale = 1, strength = 1) {
    const src = entry.baked;
    if (!src) return;
    ctx.drawImage(src, x, y, w, h);
    if (!wind || !entry.patches || !entry.patches.length) return;
    const sx = w / src.width;
    const sy = h / src.height;
    const windDir = worldState.windDirX < 0 ? -1 : 1;
    entry.patches.forEach(({ x: px, y: py, patch }, idx) => {
      const phase = elapsed * (1.28 + strength * 0.18) - px * 0.0045 * windDir + idx * 0.57;
      const gust = Math.sin(phase) + 0.26 * Math.sin(phase * 1.95 + 0.4);
      const lift = Math.cos(phase * 1.15) * 0.16;
      const pw = patch.width * sx;
      const ph = patch.height * sy;
      const sway = wind * gust * Math.min(patch.height * 0.055 * sx * strength, (3.2 * strength) / Math.max(0.22, projScale));
      const swayY = wind * lift * Math.min(patch.height * 0.014 * sy * strength, 1.4 * strength);
      ctx.save();
      ctx.transform(1, 0, -sway / Math.max(1, ph), 1, x + px * sx + sway, y + py * sy + swayY);
      ctx.drawImage(patch, 0, 0, pw, ph);
      ctx.restore();
    });
  }

  // 1) 远景静态缓存层：远山倒影 + 3840×320 远山长卷 + 雷峰塔夜景灯光
  function drawFarLayer(ctx, cam, sky, light) {
    const amount=light.sunStrength*(1-light.weatherMute)*(1-light.duskWeight);
    if(worldState.season==='ginkgo'&&amount>.01){
      const y=cam.hillsY,h=cam.hillsH;
      ctx.save();
      const air=ctx.createLinearGradient(0,y,0,y+h*.77);
      air.addColorStop(0,'rgba(244,244,255,0)');
      air.addColorStop(.22,'rgba(244,244,255,.07)');
      air.addColorStop(.48,'rgba(244,244,255,.33)');
      air.addColorStop(.76,'rgba(244,244,255,.54)');
      air.addColorStop(1,'rgba(244,244,255,.54)');
      ctx.fillStyle=air;
      ctx.globalAlpha=amount;
      ctx.fillRect(0,y,cam.w,h*.77);
      ctx.restore();
    }
    if(worldState.season!=='ginkgo')return drawLandscape(ctx,cam,sky,light);
    const shoreY=cam.hillsY+322/380*cam.hillsH+2;
    drawLandscape(ctx,{...cam,shoreY},{...sky,lampGlow:0},light);
    towerLights(ctx,cam,sky.lampGlow);
  }

  function drawLandscape(ctx, cam, sky, worldLight) {
    const hills = assetStore.scene.hills;
    if (!hills || !hills.baked) return;

    // 辅助：等比绘制远山/倒影，超宽屏或摇镜露出左右端时无缝水平镜像延展（绝不拉伸或压扁原图）
    function drawPanoramically(img, x, y, w, h) {
      const wash=img.towerWash;
      function paint(px,py){
        ctx.drawImage(img,px,py,w,h);
        if(!wash)return;
        ctx.save();
        // 塔身比山林明亮，但风、降水、夜色对两者的衰减比例相同。
        ctx.globalAlpha*=2.55;
        ctx.drawImage(wash.image,px+w*wash.x,py,w*wash.w,h);
        ctx.restore();
      }
      paint(x,y);
      if (x > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(-1, 1);
        paint(0,0);
        ctx.restore();
      }
      if (x + w < cam.w) {
        ctx.save();
        ctx.translate(x + w * 2, y);
        ctx.scale(-1, 1);
        paint(0,0);
        ctx.restore();
      }
    }

    // 远山湖面倒影（静风最清，雨雪雾夜自然减弱）
    if (assetStore.hillsReflection) {
      const calm = 1 - Math.min(1, Math.max(0, (worldState.windSpeed - 1.5) / 7));
      let reflA = 0.09 + calm * 0.20;
      if (worldState.weather === "rain" || worldState.weather === "snow") reflA *= 0.42;
      else if (worldState.weather === "fog") reflA *= 0.56;
      reflA *= 1 - worldLight.night * 0.55;
      if (reflA > 0.02) {
        ctx.save();
        ctx.globalAlpha = reflA;
        drawPanoramically(assetStore.hillsReflection, cam.hillsX, cam.shoreY - 2, cam.hillsW, cam.hillsH * 0.78);
        ctx.restore();
      }
    }

    drawPanoramically(hills.baked, cam.hillsX, cam.hillsY, cam.hillsW, cam.hillsH);

    // 雷峰塔夜景亮灯（锚定在实测 u=0.3127, topV=186/320, botV=229/320）
    const lamp = sky.lampGlow || 0;
    if (lamp > 0.02) {
      const spec = SCENE_ASSETS.hills;
      const lfX = cam.leifengX;
      const lfTop = cam.hillsY + cam.hillsH * spec.pagodaTopV;
      const lfBot = cam.hillsY + cam.hillsH * spec.pagodaBotV;
      const lfMid = (lfTop + lfBot) * 0.5;
      const lfH = Math.max(8, lfBot - lfTop);

      ctx.save();
      const glowR = lfH * 1.45;
      const glow = ctx.createRadialGradient(lfX, lfMid, 1, lfX, lfMid, glowR);
      glow.addColorStop(0, `rgba(255, 208, 122, ${(lamp * 0.46).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(255, 192, 98, ${(lamp * 0.16).toFixed(3)})`);
      glow.addColorStop(1, "rgba(255, 184, 90, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lfX, lfMid, glowR, 0, Math.PI * 2);
      ctx.fill();

      // 5 层暖金塔檐灯带
      ctx.fillStyle = `rgba(255, 228, 158, ${(lamp * 0.90).toFixed(3)})`;
      for (let lv = 0; lv < 5; lv++) {
        const ly = lfTop + (lv / 4) * lfH * 0.88 + lfH * 0.08;
        const lw = (3.4 + lv * 1.8) * (lfH / 22);
        ctx.fillRect(lfX - lw * 0.5, ly, lw, Math.max(1.1, lfH * 0.055));
      }
      ctx.restore();
    }
  }

  // 2) 中景实时生态层：两小岛(+三石塔)、苏堤、白堤(+撑伞行人+穿桥船)、孤山、外湖画舫、北山街(+夜窗灯)
  function drawMidLayer(ctx, cam, sky, worldLight, theme, elapsed, dt) {
    const hazeK = Math.min(0.65, 0.14 + worldState.haze * 0.34);
    const wind = reduceMotion.matches ? 0 : Math.min(1.25, 0.55 + worldState.windSpeed * 0.10);
    const raining = worldState.weather === "rain";
    const snowing = worldState.weather === "snow";
    // 雷暴：全湖停航（只认实时天气码；手动选天气时不沿用旧的天气码）
    const isRough = worldState.live && worldState.weatherCode >= 95;
    const isNightBoat = worldLight.night > 0.38;

    const baiEntry = assetStore.scene.baidi;
    const sudiEntry = assetStore.scene.sudi;
    const sudiSpec=sudiEntry?.autumn?.spec ?? SCENE_ASSETS.sudi;
    const gushanEntry = assetStore.scene.gushan;
    const farEntry = assetStore.scene.isletFar;
    const nearEntry = assetStore.scene.isletNear;
    const beishanEntry = assetStore.scene.beishan;

    // 预计算船队位置与前后遮挡关系（单程微斜航道 + 真实 18mm 透视近大远小 + 淡入淡出防弹球掉头）
    const boatDraws = [];
    const waterIslands = [cam.gushan, cam.isletFar, cam.isletNear];

    function causewayYAt(x, a, z) {
      const t = (x - a.x) / (z.x - a.x);
      return t >= 0 && t <= 1 ? a.y + (z.y - a.y) * t : null;
    }

    // 真实 18mm 透视缩放曲线（雷峰塔前 3km 远岸 ≈ 0.24，中湖 ≈ 0.48，北里湖近水 ≈ 0.85，立体拉开大湖纵深）
    // 和石塔、白堤统一按画面高度换算。手机竖屏只裁取湖面，不额外缩小船。
    const boatUnit = cam.h / 800;
    const boatScaleForY = (yFrac) => {
      const clamped = Math.max(0, Math.min(1, yFrac));
      const depthCurve = Math.pow(clamped, 1.38);
      return (0.24 + depthCurve * 0.76) * boatUnit;
    };

    const lakeHour = ((worldState.hour % 24) + 24) % 24;
    const nowMs = Date.now();
    const m = hzDateParts(nowMs).month;
    const crowd = worldState.crowd;
    const count = boatCount(lakeHour, m, crowd);
    // 傍晚近船陆续退场，夜游船接上。天亮前保留相同的值夜航线。
    const nightShift = 1 - sm(4.5, 5.5, lakeHour) + sm(17.75, 19.25, lakeHour);
    const lampPower = sm(.06, .64, worldLight.night);
    const bridgeHours = lakeHour >= 6 && lakeHour < 18.75;

    // 船的位置由“湖上时钟”推算：刷新页面、拖动时间滑块都落在这一刻该在的位置；平时逐帧推进
    const dayIndex = Math.floor(nowMs / 86400000 + 8 / 24);
    const lakeSec = dayIndex * 86400 + lakeHour * 3600;
    if (fleet.day !== dayIndex) {
      fleet.day = dayIndex;
      // 每天只排一次错峰顺序，刷新与拖动时间轴时仍可复现。
      const rng = makeRng(dayIndex);
      for (const b of fleet.boats) b.departure = .15 + .7 * rng();
    }
    const hourJump = fleet.lastHour == null || Math.abs(((lakeHour - fleet.lastHour + 36) % 24) - 12) > 0.03;
    fleet.lastHour = lakeHour;
    if (hourJump) {
      fleet.boats.forEach((b) => {
        const pauseLen = 4 + ((b.seed * 7.3) % 7);
        const cycle = b.dur + pauseLen;
        const x = lakeSec / cycle + ((b.seed * 1.37) % 1);
        const n = Math.floor(x);
        const u = (x - n) * cycle;
        b.dir = (u < b.dur ? n : n + 1) % 2 ? -b.baseDir : b.baseDir;
        b.progress = u < b.dur ? u / b.dur : 0;
        b.pause = u < b.dur ? 0 : cycle - u;
      });
    }

    // 每艘船想不想在湖上：作息 + 客流档 + 天气；真正的可见度 vis 逐艘按各自节奏渐变（5–15 秒），
    // 换天气、切客流、到点收船都是陆续出港回港，不会整片同时出现或消失；拖时间时直接到位
    // 天气分级：算出每类船还能留在湖上的比例，wxRank 小于这个比例的船留下，雨雪风越大回港越多
    // - 雨（降水 mm/h）：手划船有篷，毛毛雨小雨留约 3/4，中雨约三成，≥4.5 mm/h 全回；画舫 3 mm/h 起减少、大雨留约六成
    // - 雪：雪天坐船看断桥残雪是西湖的经典，小雪留六成手划船，大雪仍留约四分之一
    // - 浓雾（haze 0.6→0.9）：远处的船先收，近处的多留，最浓时湖上约剩一半
    // - 风：6.5→8 m/s（5 级）手划船陆续回港；9.5→10.8 m/s（6 级）全湖停航
    const precip = worldState.precipitation || 0;
    const wsp = worldState.windSpeed || 0;
    let scullKeep = 1;
    let bigKeep = 1;
    if (raining) {
      scullKeep *= 0.75 * (1 - sm(0.5, 4.5, precip));
      bigKeep *= 1 - 0.4 * sm(3, 8, precip);
    } else if (snowing) {
      scullKeep *= 0.6 * (1 - 0.6 * sm(0.3, 2, precip));
      bigKeep *= 1 - 0.2 * sm(1, 3, precip);
    }
    scullKeep *= 1 - sm(6.5, 8.0, wsp);
    const galeKeep = 1 - sm(9.5, 10.8, wsp);
    scullKeep *= galeKeep;
    bigKeep *= galeKeep;
    const fogK = sm(0.6, 0.9, worldState.haze || 0);

    // ===== 白堤、苏堤行人计划 =====
    // 一天的人流：5–6:30 晨练的本地人 → 10 点前后游客到齐（按客流档） → 16–18:30 换成下班后散步的人 → 22–23 点散尽
    // 季节：春秋（3、4、10、11 月）最旺；夏天正午太热人少、夏夜最热闹且散得晚；冬天整体冷清、晚上早散
    const isSummer = m >= 6 && m <= 8;
    const isWinter = m === 12 || m <= 2;
    const peakSeason = m === 3 || m === 4 || m === 10 || m === 11;
    const dayLevel = [.34, .55, .71, .89][crowd] * (peakSeason ? 1 : isWinter ? .76 : .92);
    const eveLevel = [.29, .49, .64, .8][crowd] * (isSummer ? 1.1 : isWinter ? .6 : .88);
    const morningLevel = (isWinter ? .065 : .11) * (1 + crowd * .18);
    const eveEnd = isSummer ? 23 : isWinter ? 21.5 : 22.5;
    const mixTo = (a, b, t) => a + (b - a) * t;
    function walkerCurve(h) {
      let v;
      if (h < 6.5) v = morningLevel * sm(5, 6.5, h);
      else if (h < 10) v = mixTo(morningLevel, dayLevel, sm(6.5, 10, h));
      else if (h < 16) v = dayLevel;
      else if (h < 18.5) v = mixTo(dayLevel, eveLevel, sm(16, 18.5, h));
      else v = eveLevel * (1 - sm(eveEnd - 1.5, eveEnd, h));
      if (isSummer) v *= 1 - 0.45 * (sm(11, 12.5, h) - sm(14.5, 16, h));
      return Math.min(1, v);
    }
    // 天气：小雨多数人打伞照走（烟雨西湖），大雨走空；雪天看断桥残雪的人反而不少；浓雾、大风、雷暴人少
    let walkKeep = 1;
    if (raining) walkKeep = 0.12 + 0.6 * (1 - sm(0.5, 4.5, precip));
    else if (snowing) walkKeep = 1 - 0.35 * sm(1, 3, precip);
    walkKeep *= 1 - 0.45 * fogK;
    walkKeep *= 1 - 0.3 * sm(8, 10.8, wsp) - 0.3 * sm(10.8, 14, wsp);
    if (isRough) walkKeep *= 0.15;
    // 慢跑时段：早 6–8:30、傍晚 17:30–21（冬天 18–20:30），雨雪大风浓雾不跑
    const jogOn = !raining && !snowing && wsp < 8 && fogK < 0.7 &&
      ((lakeHour >= 6 && lakeHour < 8.5) || (isWinter ? lakeHour >= 18 && lakeHour < 20.5 : lakeHour >= 17.5 && lakeHour < 21));
    // 5–9 月晴热的 10–16 点，约三成人打遮阳伞
    const parasolOn = !raining && !snowing && m >= 5 && m <= 9 && lakeHour >= 10 && lakeHour < 16 && worldLight.sunStrength > 0.45;
    const coatSet = snowing ? COATS.snow : m >= 5 && m <= 9 ? COATS.summer : isWinter ? COATS.winter : COATS.mild;
    // 每人逐个按自己的节奏（3–9 秒）出现、离开：人流变化、换天气、入夜都不会整片同时冒出或消失；拖时间时直接到位
    // 刷新或拖时间时，每个人的位置由“湖上时钟”推算，不再每次都从同样的位置出发
    function placeWalker(wk) {
      const x = wk.seed * 0.0173 + (lakeSec * wk.speed * 0.8 * wk.dir) % 1;
      wk.t = ((x % 1) + 1) % 1;
      wk.mateOff = null;
      wk.kidOff = null;
    }
    // 同伴与孩子的位置都缓缓跟随，掉头时从身边绕过去，不会瞬移；结伴的人距离时近时远，停下时靠拢并肩
    function companionOff(wk, key, target) {
      if (wk[key] == null || hourJump) wk[key] = target;
      else wk[key] += (target - wk[key]) * Math.min(1, dt * 0.9);
      return wk[key];
    }
    function mateTarget(wk, base) {
      const breath = 1 + 0.35 * Math.sin(elapsed * 0.13 + wk.seed);
      return -wk.dir * base * breath * (0.45 + 0.55 * wk.strideBlend);
    }
    function fadeWalker(wk, frac) {
      const want = wk.jogger ? (jogOn && !reduceMotion.matches ? 1 : 0) : wk.rank < frac && wk.wxRank < walkKeep ? 1 : 0;
      // 退场后停止计算步态。重新入场时按当前时刻落位，不把旧站位带到第二天。
      if (!want && !wk.vis) return false;
      if (hourJump || (want && !wk.vis)) placeWalker(wk);
      if (hourJump || reduceMotion.matches) wk.vis = want;
      else if (wk.vis !== want) {
        const step = dt / (3 + wk.rank * 6);
        wk.vis = want > wk.vis ? Math.min(1, wk.vis + step) : Math.max(0, wk.vis - step);
      }
      return wk.vis > 0.01;
    }

    function boatWanted(b, slot) {
      if (isRough) return false;
      if (slot == null || slot + b.departure >= count) return false;
      if (b.wxRank >= (b.type === "scull" ? scullKeep : bigKeep)) return false;
      if (fogK > 0) {
        const midY = (b.y0 + b.y1) / 2;
        if ((1 - midY) * 0.55 + b.wxRank * 0.45 > 1 - 0.5 * fogK) return false;
      }
      return true;
    }

    {
      fleet.boats.forEach((b) => {
        const nightRun = nightShift > .1 + .8 * b.rank;
        const nextType = nightRun && b.nightType ? b.nightType : b.dayType;
        const instant = hourJump || isRough || galeKeep === 0 || reduceMotion.matches;
        // 正常换班时先让上一艘船完全淡出，再用新船型判断风雨和灯光。跳时直接落位。
        if (instant || b.vis === 0) b.type = nextType;
        const want = b.type === nextType && boatWanted(b, nightRun ? b.nightSlot : b.slot) ? 1 : 0;
        if (instant) b.vis = want;
        else if (b.vis !== want) {
          const step = dt / (5 + b.rank * 10);
          b.vis = want > b.vis ? Math.min(1, b.vis + step) : Math.max(0, b.vis - step);
        }
        const serviceAlpha = b.vis * b.vis * (3 - 2 * b.vis);
        if (serviceAlpha <= 0.01) return;

        // 湖心慢船在航线两端减速并短暂停留。普通航线仍在两端淡出。
        const motionDt = reduceMotion.matches ? 0 : dt;
        // 每条船有自己的划桨节奏。发力后滑行，偶尔收桨停一会儿。
        if (b.type === "scull") {
          b.oarCycle = reduceMotion.matches ? 0 : elapsed * (.32 + .08 * b.rank) + b.seed;
          b.rowing = reduceMotion.matches ? 0 : 1 - sm(.83, .985, Math.sin(elapsed * .095 + b.seed));
        }
        if (b.pause > 0) {
          b.pause -= motionDt;
          if (!b.linger) return;
        } else {
          const speed = (1 - nightShift * .32) * (raining || snowing ? .78 : 1);
          const glide = b.type === "scull"
            ? b.rowing * (1 - .22 * Math.cos(b.oarCycle * Math.PI * 2)) : 1;
          b.progress += motionDt * speed * glide / b.dur;
          if (b.progress >= 1) {
            b.progress = 0;
            b.dir = -b.dir;
            b.pause = 4 + ((b.seed * 7.3) % 7);
            if (!b.linger) return;
          }
        }

        const progress = b.linger ? sm(0, 1, b.progress) : b.progress;
        const t = b.dir > 0 ? progress : 1 - progress;
        const xFrac = b.x0 + (b.x1 - b.x0) * t;
        const yFrac = b.y0 + (b.y1 - b.y0) * t;
        const bx = cam.stageX + cam.stageW * xFrac + cam.panAt(Math.max(0.25, 1 - yFrac * 0.75));
        const by = cam.shoreY + yFrac * cam.lakeH;
        const scale = boatScaleForY(yFrac);

        // 航程首尾 10% 柔和淡入淡出 + 画面左右边缘自然淡出
        const routeFade = b.linger ? 1 : Math.min(1, b.progress / 0.10, (1 - b.progress) / 0.10);
        const screenFade = Math.max(0, Math.min(1, (bx + 24) / 48, (cam.w - bx + 24) / 48));
        const alpha = routeFade * screenFade * serviceAlpha;
        if (alpha <= 0.01) return;

        const behindBank = [
          causewayYAt(bx, { x: cam.baidi.x0, y: cam.baidi.y0 }, { x: cam.baidi.x1, y: cam.baidi.y1 }),
          causewayYAt(bx, { x: cam.sudi.x0, y: cam.sudi.y0 }, { x: cam.sudi.x1, y: cam.sudi.y1 }),
        ].some((y) => y !== null && by < y);
        const behindIsland = waterIslands.some(
          (isl) => bx >= isl.x - 4 && bx <= isl.x + isl.width + 4 && by <= isl.y + isl.height + 2
        );
        boatDraws.push({ b, bx, by, yFrac, scale, alpha, behind: behindBank || behindIsland });
      });

      // 穿行锦带桥单孔拱洞的专属摇橹船：只在手划船营业时段、手划船大半还在湖上（小雨小雪可以）且雾不浓时“发船”；
      // 已经在桥洞里的那一趟总会划完，不会半路消失。间隔随客流：工作日 1–3 分钟，周末 40–100 秒，黄金周 25–60 秒
      const boat = fleet.bridgeBoat;
      const bridgeOpen = !reduceMotion.matches && !isRough && scullKeep >= 0.5 && fogK < 0.6 && bridgeHours;
      if (reduceMotion.matches || isRough || galeKeep === 0 || (hourJump && !bridgeOpen)) {
        if (boat.progress > 0) boat.delay = 5 + Math.random() * 30;
        boat.progress = 0;
      }
      if (baiEntry && baiEntry.baked && (boat.progress > 0 || bridgeOpen)) {
        if (boat.progress <= 0) boat.delay -= dt;
        if (boat.delay <= 0 || boat.progress > 0) {
          boat.progress += dt / boat.duration;
          if (boat.progress >= 1) {
            boat.progress = 0;
            boat.delay = [60, 38, 24, 16][crowd] * (1 + Math.random() * 1.6);
            boat.dir = Math.random() < 0.5 ? -1 : 1;
            boat.offset = (Math.random() - 0.5) * 10;
            boat.duration = 36 + Math.random() * 14;
          } else {
            const t = boat.dir < 0 ? boat.progress : 1 - boat.progress;
            const proj = causewayProjection(
              SCENE_ASSETS.baidi,
              baiEntry.baked,
              cam.baidi.x0,
              cam.baidi.y0,
              cam.baidi.x1,
              cam.baidi.y1,
              cam.baidi.h
            );
            const y = 20 + 220 * t;
            const x = SCENE_ASSETS.baidi.bridgeArchX + boat.offset - 0.35 * (y - SCENE_ASSETS.baidi.bridgeArchWaterY);
            const bx = cam.baidi.x0 + x * proj.sx;
            const by = proj.top + x * proj.shear + y * proj.sy;
            const yFrac = Math.max(0.45, Math.min(0.85, (by - cam.shoreY) / Math.max(1, cam.lakeH)));
            boatDraws.push({
              b: boat,
              bx,
              by,
              yFrac,
              scale: Math.max(0.62, proj.sx * 2.05),
              behind: y < SCENE_ASSETS.baidi.bridgeArchWaterY + 8,
              alpha: Math.min(1, t * 8, (1 - t) * 8),
            });
          }
        }
      }
      boatDraws.sort((p, q) => p.by - q.by);
    }

    const colors = boatDraws.length ? boatPalette(theme) : null;
    function drawBoat(d) {
      const b = d.b;
      const tour = b.type === "tour";
      const scull = b.type === "scull";
      const covered = b.type === "covered";
      const sc = d.scale;
      const yFrac = d.yFrac ?? 0.4;
      const isFarBoat = yFrac < 0.22;
      const shape = boatShapes[b.type];
      const half = shape.half;
      const seed = (b.seed || 1.3) + yFrac * 19;

      // 按每艘船真实纵深独立计算空气透视雾度：远岸船自然淡雅融进湖雾，近船沉稳清晰
      const distNorm = 1 - Math.max(0, Math.min(1, yFrac));
      const perBoatHaze = Math.min(
        0.78,
        (0.08 + distNorm * 0.44 + worldState.haze * 0.34 + (snowing ? 0.10 : 0)) * (1 - worldLight.night * 0.36)
      );
      const boatHull = colStr(hazeToward(colors.hull, sky, perBoatHaze));
      const wood = colStr(hazeToward(colors.wood, sky, perBoatHaze));
      const cabin = scull ? null : colStr(hazeToward(colors.cabin, sky, perBoatHaze));

      // 克制舒缓的轻波呼吸起伏（大幅收敛原晃动幅度，回归“90% 静 + 10% 动”治愈感）
      const wave1 = reduceMotion.matches ? 0 : Math.sin(elapsed * (scull ? 1.45 : covered ? 1.25 : 0.85) + seed);
      const wave2 = reduceMotion.matches ? 0 : Math.sin(elapsed * (scull ? 2.3 : 1.9) + seed * 1.65);
      const bob = scull
        ? (wave1 * 0.42 + wave2 * 0.18) * 0.92
        : covered
          ? (wave1 * 0.34 + wave2 * 0.14) * 0.72
          : wave1 * 0.10;
      const pitch = scull ? wave1 * 0.022 + wave2 * 0.008 : covered ? wave1 * 0.012 : wave1 * 0.004;

      ctx.save();
      ctx.translate(d.bx, d.by);
      ctx.scale(b.dir * sc, sc);
      ctx.globalAlpha = d.alpha;

      // 贴水柔和倒影压痕（让每艘船稳稳“坐”在水面上；远景船仅靠这一笔贴水影，不画噪杂白波纹）
      ctx.fillStyle = isNightBoat
        ? "rgba(10, 18, 34, 0.34)"
        : colStr(hazeToward(colors.shadow, sky, perBoatHaze * 0.65), 0.24);
      ctx.fill(shape.shadow);

      // 船身、尾波和行程不变。船影随船的纵深与原有起伏，远船仍只留一笔贴水影。
      if(worldState.season==="ginkgo" && !isFarBoat && tour && !isNightBoat){
        ctx.save();
        ctx.globalAlpha*=.36*(1-worldLight.night)*(1-worldLight.weatherMute)*(1-Math.min(1,worldState.windSpeed/12));
        const reach=10.5+bob;
        const tint=ctx.createLinearGradient(0,2.4,0,reach);
        tint.addColorStop(0,boatHull);tint.addColorStop(.28,wood);tint.addColorStop(.64,cabin);
        tint.addColorStop(1,"rgba(232,210,165,0)");
        ctx.fillStyle=tint;
        ctx.beginPath();ctx.moveTo(-13,2.2);ctx.lineTo(12,2.2);ctx.lineTo(7,reach);ctx.lineTo(-8,reach);ctx.fill();
        ctx.restore();
      }

      // 穿桥船按原定航程通过桥洞，全程划桨。
      const rowing = scull ? (b.rowing ?? 1) : 1;
      const oarCycle = scull ? (b.oarCycle ?? elapsed * .35) : 0;
      // 差异化极克制水面尾波（远船 yFrac < 0.22 彻底省略白波纹，保持远湖辽阔宁静）
      if (!isFarBoat) {
        const wakeScale = Math.min(1, (yFrac - 0.18) / 0.32) * rowing;
        const wakeMainCol = isNightBoat
          ? `rgba(255, 224, 170, ${(0.10 * wakeScale).toFixed(3)})`
          : `rgba(242, 250, 252, ${(0.22 * wakeScale).toFixed(3)})`;
        const wakeSoftCol = isNightBoat
          ? `rgba(210, 224, 248, ${(0.06 * wakeScale).toFixed(3)})`
          : `rgba(234, 246, 250, ${(0.14 * wakeScale).toFixed(3)})`;

        if (tour) {
          const washGrad = ctx.createLinearGradient(-half * 0.75, 0, -half * 2.4, 0);
          washGrad.addColorStop(
            0,
            isNightBoat
              ? `rgba(255, 224, 168, ${(0.09 * wakeScale).toFixed(3)})`
              : `rgba(244, 250, 252, ${(0.18 * wakeScale).toFixed(3)})`
          );
          washGrad.addColorStop(1, "rgba(244, 250, 252, 0)");
          ctx.fillStyle = washGrad;
          ctx.fill(tourWash);

          ctx.strokeStyle = wakeMainCol;
          ctx.lineWidth = 0.78;
          ctx.stroke(shape.wake);
        } else {
          ctx.strokeStyle = wakeSoftCol;
          ctx.lineWidth = 0.48;
          ctx.stroke(shape.wake);

          // 极轻 2 圈摇橹柔和涟漪（仅近中景可见）
          const rippleCycle = scull ? oarCycle / 2 : elapsed * .38 + seed * .13;
          for (let k = 0; k < 2 && wakeScale > .01; k++) {
            const prog = reduceMotion.matches ? (k + .35) / 2 : (rippleCycle + k / 2) % 1;
            const rx = (scull ? -8.2 : -half * .98) - prog * half * 1.45;
            const rW = 1.4 + prog * (scull ? 3.4 : 2.8);
            const rH = 0.45 + prog * (scull ? 1.1 : 0.9);
            const rA = Math.sin(Math.PI * prog) * (isNightBoat ? 0.09 : 0.18) * wakeScale * (1 - prog * 0.4);
            ctx.strokeStyle = isNightBoat
              ? `rgba(255, 224, 170, ${rA.toFixed(3)})`
              : `rgba(240, 248, 252, ${rA.toFixed(3)})`;
            ctx.lineWidth = 0.44;
            ctx.beginPath();
            ctx.ellipse(rx, 1.7, rW, rH, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      const lamp = lampPower * (1 - perBoatHaze * .75);
      if (lamp > .01) {
        paintLampTrail(ctx, b.type, yFrac, reduceMotion.matches ? 0 : elapsed, seed, lamp, Math.min(1, wsp / 8));
      }
      ctx.translate(0, bob);
      if (Math.abs(pitch) > 0.001) ctx.rotate(pitch);
      ctx.fillStyle = boatHull;
      ctx.fill(shape.hull);

      if (tour) {
        const glass = colStr(hazeToward(colors.glass, sky, perBoatHaze));
        if (worldState.season==="ginkgo") {
          const ivory = colStr(hazeToward(colors.ivory, sky, perBoatHaze));
          const roof = colStr(hazeToward(colors.roof, sky, perBoatHaze));
          paintCabin(ctx,ivory,roof,glass,wood);
        } else {
          ctx.fillStyle = cabin;
          ctx.fill(classicWall);
          ctx.fillStyle = wood;
          ctx.fill(classicRoof);

          const windows = ctx.createLinearGradient(-12, 0, 7, 0);
          windows.addColorStop(0, wood);
          windows.addColorStop(0.35, glass);
          windows.addColorStop(1, cabin);
          ctx.fillStyle = windows;
          ctx.fillRect(-11.8, -4.4, 18.6, 2.8);
          if (yFrac >= .38) {
            ctx.fillStyle = wood;
            ctx.fillRect(-5.7, -4.4, 0.7, 2.8);
            ctx.fillRect(1.5, -4.4, 0.7, 2.8);
          }
        }
      } else if (scull) {
        ctx.fillStyle = wood;
        ctx.fillRect(-4.9, -1.3, 9.5, 0.8);
        ctx.fillStyle = boatHull;
        ctx.fillRect(-4.1, -3.8, 1.35, 2.8);
        ctx.fillRect(-4.0, -4.9, 1.1, 1.05);
        ctx.fillRect(0.5, -2.7, 1.45, 2.3);
        ctx.strokeStyle = wood;
        ctx.lineWidth = 0.7;
        const stroke = reduceMotion.matches ? 0 : Math.sin(oarCycle * Math.PI * 2) * 1.15 * rowing;
        ctx.beginPath();
        ctx.moveTo(-3.4, -3.0);
        ctx.lineTo(-8.2, 1.8 + stroke - (1 - rowing) * 2.6);
        ctx.stroke();
      } else {
        ctx.fillStyle = wood;
        ctx.fill(canopy);
        ctx.fillStyle = cabin;
        ctx.fillRect(-3.3, -2.7, 6.4, 0.95);
      }
      if (lamp > .01) paintBoatLights(ctx, b.type, worldState.season === "ginkgo", yFrac, lamp, seed);
      ctx.restore();
    }

    // 先画被岛堤遮挡的后层船只
    boatDraws.forEach((d) => { if (d.behind) drawBoat(d); });

    // 湖中岛屿同源水波倒影 + 极轻岸脚接触压暗（支持画到任意目标上下文，供静态合图缓存复用）
    function drawIslandWaterSeat(targetCtx, isl, reflAlpha = 0.20, reflName = null) {
      const yWater = isl.waterY ?? isl.y + isl.height * 0.945;
      const cx = isl.x + isl.width * 0.5;
      targetCtx.save();

      // 1) 同源水波倒影（静风最清，雨雪雾夜自然减弱，和远山倒影同一套物理光学）
      const reflImg = reflName && assetStore.isletReflections ? assetStore.isletReflections[reflName] : null;
      if (reflImg) {
        const calm = 1 - Math.min(1, Math.max(0, (worldState.windSpeed - 1.5) / 7));
        let rA = (0.20 + calm * 0.20) * (1 - worldLight.night * 0.50);
        if (raining || snowing) rA *= 0.45;
        else if (worldState.weather === "fog") rA *= 0.56;
        if (rA > 0.02) {
          targetCtx.globalAlpha = rA;
          if(isl.waterY){
            targetCtx.globalAlpha=opacity(calm,worldLight,worldState.weather);
            targetCtx.drawImage(reflImg,isl.x,yWater,isl.width,isl.height*reflImg.height/assetStore.scene[reflName].baked.height);
          }else targetCtx.drawImage(reflImg, isl.x, yWater - 1.2, isl.width, Math.max(6, isl.height * 0.48));
          targetCtx.globalAlpha = 1;
        }
      }

      // 2) 贴岸极柔和的微暗水影托底（自然缝合岸脚与水面）
      const reflCol = distCol(theme, sky, [38, 106, 128], [58, 76, 94], [10, 20, 40], reflAlpha * 0.78 * (1 - worldLight.night * 0.32), hazeK * 0.45);
      const rg = targetCtx.createRadialGradient(cx, yWater + 1.8, isl.width * 0.08, cx, yWater + 1.8, isl.width * 0.50);
      rg.addColorStop(0, reflCol);
      rg.addColorStop(1, "rgba(38, 106, 128, 0)");
      targetCtx.fillStyle = rg;
      targetCtx.beginPath();
      targetCtx.ellipse(cx, yWater + 2.0, isl.width * 0.50, Math.max(2.8, isl.height * 0.16), 0, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.restore();
    }

    // 岛底水岸前景极淡断续水平碎水纹（叠在岛底沿水线上，随天色与昼夜自然变化，夜晚压到极微弱深冷蓝绝不发白）
    function drawIslandShoreRipples(isl, seed = 0) {
      const yBase = isl.waterY ?? isl.y + isl.height * 0.955;
      const wetSoft = raining || worldState.weather === "fog" ? 0.65 : 1.0;
      const dayA = 0.28 * wetSoft;
      const duskA = 0.22 * wetSoft;
      const nightA = 0.065 * wetSoft;
      const peakA =
        dayA * theme.w.day +
        duskA * theme.w.dusk +
        nightA * theme.w.night;
      if (peakA <= 0.015) return;
      if(isl.waterY){
        waterMarks(ctx,isl,peakA*wetSoft*1.8,elapsed+seed);
        return;
      }

      const colRgb = themeMix(theme, [208, 236, 248], [244, 208, 188], [96, 130, 174]);
      const rgbStr = `${Math.round(colRgb[0])}, ${Math.round(colRgb[1])}, ${Math.round(colRgb[2])}`;

      // 3 段错落断续的极细水平碎水光（两端透明渐隐，随湖面极其缓慢地微幅呼吸漂移）
      const segs = [
        { u0: 0.09, u1: 0.36, dy: 0.2,  lw: 0.95, mul: 0.86, ph: 0.4 },
        { u0: 0.31, u1: 0.72, dy: 1.4,  lw: 1.05, mul: 1.00, ph: 1.9 },
        { u0: 0.64, u1: 0.91, dy: 0.5,  lw: 0.85, mul: 0.82, ph: 3.5 },
      ];

      ctx.save();
      ctx.lineCap = "round";
      segs.forEach((s) => {
        const drift = reduceMotion.matches ? 0 : Math.sin(elapsed * 0.48 + seed + s.ph) * 1.4;
        const breathe = reduceMotion.matches ? 1 : 0.88 + 0.12 * Math.sin(elapsed * 0.72 + seed * 1.3 + s.ph);
        const x0 = isl.x + isl.width * s.u0 + drift;
        const x1 = isl.x + isl.width * s.u1 + drift;
        const y = yBase + s.dy;
        const a = peakA * s.mul * breathe;
        const g = ctx.createLinearGradient(x0, y, x1, y);
        g.addColorStop(0, `rgba(${rgbStr}, 0)`);
        g.addColorStop(0.28, `rgba(${rgbStr}, ${a.toFixed(3)})`);
        g.addColorStop(0.72, `rgba(${rgbStr}, ${a.toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgbStr}, 0)`);
        ctx.strokeStyle = g;
        ctx.lineWidth = s.lw;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
      });
      ctx.restore();
    }

    // === A. 三潭印月（小瀛洲） + 方案 A：小瀛洲左后侧（真实南偏东水面，朝向雷峰塔一侧）三座瓶形石塔 ===
    if (farEntry?.baked && !cam.isletFar.waterY) {
      const isl = cam.isletFar;
      const unit = Math.max(0.72, Math.min(1.42, isl.width / 108));
      const waterY = isl.y + isl.height * 0.945;
      const midAutumn = isMidAutumnNight(sky);
      const stoneHaze = Math.min(
        0.78,
        (0.26 + worldState.haze * 0.40 + (snowing ? 0.14 : 0)) * (1 - worldLight.night * 0.42)
      );
      const stoneLit = distCol(theme, sky, [176, 171, 158], [156, 134, 126], [56, 68, 88], 0.94, stoneHaze);
      const stoneDark = distCol(theme, sky, [126, 124, 116], [112, 96, 94], [36, 46, 66], 0.92, stoneHaze);
      const holeCol = distCol(theme, sky, [68, 74, 78], [62, 56, 62], [18, 26, 42], 0.82, stoneHaze * 0.6);
      const reflCol = distCol(theme, sky, [78, 108, 122], [86, 84, 96], [16, 26, 46], 0.28 * (1 - worldLight.night * 0.35), stoneHaze * 0.5);
      const waterRimCol = distCol(theme, sky, [216, 238, 248], [238, 208, 192], [86, 114, 154], 0.24 * (1 - worldLight.night * 0.55), stoneHaze * 0.4);
      const snowCapCol = distCol(theme, sky, [244, 249, 255], [232, 212, 216], [102, 122, 158], 0.65 * Math.min(1, worldLight.snowCover / 0.5), stoneHaze * 0.6);

      // 真实等边三角形微俯压缩排布（边长 62m ≈ 岛宽 19%，按由远到近顺序绘制并带真实近大远小缩放）
      const pagodas = [
        { offset: -0.17, depth: -4.0, persp: 0.90 }, // 最远塔（南偏西，靠雷峰塔方向）
        { offset: -0.27, depth: -1.3, persp: 0.96 }, // 最左塔（南偏东外侧）
        { offset: -0.07, depth: -0.5, persp: 1.03 }, // 近岛塔（贴近小瀛洲南东岸线）
      ];

      pagodas.forEach(({ offset, depth, persp }) => {
        const s = unit * persp;
        ctx.save();
        ctx.translate(isl.x + isl.width * offset, waterY + depth * unit);
        ctx.scale(s, s);

        // 1) 贴水柔和垂直倒影与极细水线接触微光（让石塔稳稳“扎”进水里，彻底消除悬浮感）
        ctx.fillStyle = reflCol;
        ctx.beginPath();
        ctx.ellipse(0, 1.9, 1.25, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = waterRimCol;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(-2.1, 0.2);
        ctx.lineTo(2.1, 0.2);
        ctx.stroke();

        // 2) 梯形须弥石基座（稳稳坐入水面）
        ctx.fillStyle = stoneDark;
        ctx.beginPath();
        ctx.moveTo(-1.35, 0.15);
        ctx.lineTo(1.35, 0.15);
        ctx.lineTo(1.05, -1.05);
        ctx.lineTo(-1.05, -1.05);
        ctx.closePath();
        ctx.fill();

        // 3) 标志性圆鼓球形空心塔腹（右微受光、左略背光，正中幽暗圆孔）
        ctx.fillStyle = stoneLit;
        ctx.beginPath();
        ctx.ellipse(0, -2.05, 1.22, 1.06, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = stoneDark;
        ctx.beginPath();
        ctx.ellipse(-0.35, -2.02, 0.72, 0.92, 0, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();

        // 塔腹中心圆孔
        ctx.fillStyle = holeCol;
        ctx.beginPath();
        ctx.arc(0.05, -2.05, 0.36, 0, Math.PI * 2);
        ctx.fill();

        // 4) 水平舒展六角翘檐小宝盖（还原真实三潭印月轮廓，不再画成大三角尖帽）
        ctx.fillStyle = stoneDark;
        ctx.beginPath();
        ctx.moveTo(-1.82, -3.02);
        ctx.quadraticCurveTo(-0.9, -3.15, 0, -3.56);
        ctx.quadraticCurveTo(0.9, -3.15, 1.82, -3.02);
        ctx.lineTo(1.48, -2.84);
        ctx.lineTo(-1.48, -2.84);
        ctx.closePath();
        ctx.fill();

        // 5) 小巧攒尖葫芦顶刹尖
        ctx.fillStyle = stoneLit;
        ctx.beginPath();
        ctx.arc(0, -3.92, 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-0.32, -4.18);
        ctx.lineTo(0, -5.22);
        ctx.lineTo(0.32, -4.18);
        ctx.closePath();
        ctx.fill();

        // 下雪时小宝盖顶沿极轻一抹微白薄雪
        if (worldLight.snowCover > 0.05) {
          ctx.fillStyle = snowCapCol;
          ctx.beginPath();
          ctx.moveTo(-1.45, -3.08);
          ctx.quadraticCurveTo(0, -3.55, 1.45, -3.08);
          ctx.quadraticCurveTo(0, -3.26, -1.45, -3.08);
          ctx.closePath();
          ctx.fill();
        }

        // 夜晚：平时极克制（仅隐约一点极微弱塔洞暖意，不再像三根小路灯）；中秋之夜完整点亮三潭印月烛光与水影！
        if (midAutumn && (sky.lampGlow > 0.08 || worldLight.night > 0.34)) {
          const glowA = Math.max(0.75, sky.lampGlow);
          ctx.fillStyle = `rgba(255, 224, 154, ${glowA.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0.05, -2.05, 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 206, 120, ${(glowA * 0.34).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0.05, -2.05, 3.8, 0, Math.PI * 2);
          ctx.fill();
          // 中秋水中烛影倒映
          ctx.fillStyle = `rgba(255, 212, 134, ${(glowA * 0.38).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0.05, 2.2, 0.72, 1.85, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (sky.lampGlow > 0.25 && worldLight.night > 0.45) {
          const dimA = sky.lampGlow * 0.26;
          ctx.fillStyle = `rgba(255, 218, 152, ${dimA.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0.05, -2.05, 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    // === 合并静态湖中陆地 1:1 屏幕缓存（小瀛洲/湖心亭/苏堤/白堤/孤山及全部同源倒影）===
    // 仅在光照、视差、风速档或尺寸变化时重绘一次；每帧以 1 次 1:1 位图直贴替代 10+ 次巨图缩放与斜切
    {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const panQ = Math.round(cam.hillsX * 2);
      const windQ = Math.round(Math.min(9, worldState.windSpeed));
      const landKey = [
        cam.w,
        cam.h,
        dpr,
        panQ,
        windQ,
        worldLight.cacheKey,
        farEntry?.bakedKey || "",
        nearEntry?.bakedKey || "",
        sudiEntry?.bakedKey || "",
        baiEntry?.bakedKey || "",
        gushanEntry?.bakedKey || "",
        assetStore.readyVersion,
      ].join("|");

      if (landCache.key !== landKey) {
        const y0 = Math.max(0, Math.floor(cam.shoreY - 24));
        const bh = Math.max(40, Math.ceil(cam.fenceBotY - y0 + 24));
        const cw = Math.max(1, Math.ceil(cam.w * dpr));
        const ch = Math.max(1, Math.ceil(bh * dpr));
        if (!landCache.canvas) landCache.canvas = document.createElement("canvas");
        if (landCache.canvas.width !== cw || landCache.canvas.height !== ch) {
          landCache.canvas.width = cw;
          landCache.canvas.height = ch;
        }
        const lg = landCache.canvas.getContext("2d");
        lg.setTransform(dpr, 0, 0, dpr, 0, -y0 * dpr);
        lg.clearRect(0, y0, cam.w, bh);

        if (farEntry && farEntry.baked) {
          drawIslandWaterSeat(lg, cam.isletFar, 0.16, "isletFar");
          lg.drawImage(farEntry.baked, cam.isletFar.x, cam.isletFar.y, cam.isletFar.width, cam.isletFar.height);
        }
        if (nearEntry && nearEntry.baked) {
          drawIslandWaterSeat(lg, cam.isletNear, 0.18, "isletNear");
          lg.drawImage(nearEntry.baked, cam.isletNear.x, cam.isletNear.y, cam.isletNear.width, cam.isletNear.height);
        }
        if (sudiEntry && sudiEntry.baked) {
          drawReflection(lg,sudiEntry,cam.sudi,worldLight,worldState);
          const sProj = causewayProjection(sudiSpec, sudiEntry.baked, cam.sudi.x0, cam.sudi.y0, cam.sudi.x1, cam.sudi.y1, cam.sudi.h);
          lg.save();
          lg.transform(sProj.sx, sProj.shear, 0, sProj.sy, cam.sudi.x0, sProj.top);
          lg.drawImage(sudiEntry.baked, 0, 0);
          lg.restore();
        }
        if (baiEntry && baiEntry.baked) {
          const bProj = causewayProjection(SCENE_ASSETS.baidi, baiEntry.baked, cam.baidi.x0, cam.baidi.y0, cam.baidi.x1, cam.baidi.y1, cam.baidi.h);
          if (assetStore.baidiReflection) {
            const refl = assetStore.baidiReflection;
            const calm = 1 - Math.min(1, Math.max(0, (worldState.windSpeed - 1.5) / 7));
            let rA = (0.24 + calm * 0.22) * (1 - worldLight.night * 0.46);
            if (raining || snowing) rA *= 0.44;
            else if (worldState.weather === "fog") rA *= 0.56;
            if (rA > 0.02) {
              lg.save();
              lg.transform(bProj.sx, bProj.shear, 0, bProj.sy, cam.baidi.x0, bProj.top);
              lg.globalAlpha = rA;
              lg.drawImage(refl.canvas, 0, 0, refl.origW, refl.origH);
              lg.restore();
            }
          }
          // 贴岸暗影：晴天也让石堤“坐”进水里——沿真实底边在水面一侧叠两道极淡的深水色（雨天另有湿边加深）
          const edgeLine = SCENE_ASSETS.baidi.edgeLine;
          if (edgeLine) {
            const seatA = 0.05 * (1 - worldLight.night * 0.55);
            const seatCol = distCol(theme, sky, [16, 52, 70], [44, 50, 66], [6, 14, 30], 1, hazeK * 0.4).replace(/[\d.]+\)$/, "");
            lg.save();
            lg.lineCap = "round";
            lg.lineJoin = "round";
            for (const [off, wid, a] of [[1.2, 2.4, seatA], [2.8, 4.2, seatA * 0.45]]) {
              lg.strokeStyle = `${seatCol}${a.toFixed(3)})`;
              lg.lineWidth = wid;
              lg.beginPath();
              let started = false;
              for (let nx = 0; nx <= baiEntry.baked.width; nx += 16) {
                if (nx > 2985 && nx < 3145) {
                  started = false; // 锦带桥拱洞下是水，不画
                  continue;
                }
                const sx = cam.baidi.x0 + nx * bProj.sx;
                const sy = bProj.top + nx * bProj.shear + baidiEdgeYAt(SCENE_ASSETS.baidi, nx) * bProj.sy + off;
                if (started) lg.lineTo(sx, sy);
                else lg.moveTo(sx, sy);
                started = true;
              }
              lg.stroke();
            }
            lg.restore();
          }
          lg.save();
          lg.transform(bProj.sx, bProj.shear, 0, bProj.sy, cam.baidi.x0, bProj.top);
          lg.drawImage(baiEntry.baked, 0, 0);
          lg.restore();
        }
        if (gushanEntry && gushanEntry.baked) {
          const islandReflection=assetStore.isletReflections.gushan;
          if(islandReflection){
            const g=cam.gushan;
            const calm=1-Math.min(1,Math.max(0,(worldState.windSpeed-1.5)/7));
            lg.save();
            lg.globalAlpha=opacity(calm,worldLight,worldState.weather);
            lg.drawImage(islandReflection,g.x,g.y,g.width,g.height*islandReflection.height/gushanEntry.baked.height);
            lg.restore();
          }else drawIslandWaterSeat(lg, cam.gushan, 0.22);
          lg.drawImage(gushanEntry.baked, cam.gushan.x, cam.gushan.y, cam.gushan.width, cam.gushan.height);
        }

        landCache.y0 = y0;
        landCache.bh = bh;
        landCache.key = landKey;
      }

      // 1 次 1:1 位图直贴（自然压在南侧石塔与后层船只之上）
      if (landCache.canvas) {
        ctx.drawImage(landCache.canvas, 0, landCache.y0, cam.w, landCache.bh);
      }
    }

    if (farEntry && farEntry.baked) {
      drawIslandShoreRipples(cam.isletFar, 1.1);
      if(cam.isletFar.waterY){
        const mist=Math.min(.66,worldState.haze*.54+(snowing ? .18 : 0));
        towers(ctx,cam.isletFar,worldLight,sky,isMidAutumnNight(sky)&&(sky.lampGlow>.08||worldLight.night>.34),
          raining||snowing||worldState.weather==="fog",(d,e,n,a)=>distCol(theme,sky,d,e,n,a,mist));
      }
    }

    // === B. 湖心亭动态岸纹与夜灯 ===
    if (nearEntry && nearEntry.baked) {
      const isl = cam.isletNear;
      drawIslandShoreRipples(isl, 2.7);
      if (sky.lampGlow > 0.1) {
        const lx = isl.x + isl.width * 0.50;
        const ly = isl.y + isl.height * 0.56;
        ctx.fillStyle = `rgba(255, 214, 138, ${(sky.lampGlow * 0.30).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 234, 178, ${(sky.lampGlow * 0.86).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // === C. 苏堤动态行人、1:1 前排垂柳遮挡与夜灯（堤体已进静态缓存） ===
    if (sudiEntry && sudiEntry.baked) {
      const proj = causewayProjection(
        sudiSpec,
        sudiEntry.baked,
        cam.sudi.x0,
        cam.sudi.y0,
        cam.sudi.x1,
        cam.sudi.y1,
        cam.sudi.h
      );

      // 苏堤微缩远景行人（紧贴苏堤路面与两座远景拱桥顶面；杭州雪天游客多，含鲜艳羽绒服且约半数撑伞）
      {
        const sDx = cam.sudi.x1 - cam.sudi.x0;
        const sCoats = figureCols(theme, sky, coatSet, 0.70, hazeK * 0.72);
        const sUmbrellas = figureCols(theme, sky, RAIN_UMBRELLAS, 0.86, hazeK * 0.62);
        const sParasols = figureCols(theme, sky, PARASOLS, 0.84, hazeK * 0.62);

        // 苏堤离城远、夜里灯少，入夜后人比白堤散得更快
        // 苏堤远、人显得密，比白堤少放一成半
        const sudiFrac = walkerCurve(lakeHour) * 0.85 * (1 - 0.55 * sm(17.5, 19.5, lakeHour));

        for (let i = 0; i < sudiWalkers.length; i++) {
          const wk = sudiWalkers[i];
          if (!fadeWalker(wk, sudiFrac)) continue;
          const curRawX = wk.t * sudiEntry.baked.width;
          const nearSudiBridge = Math.abs(curRawX - 901) < 68 || Math.abs(curRawX - 1915) < 72;
          stepCausewayWalker(wk, hourJump ? 0 : dt, { raining, snowing, nearBridge: nearSudiBridge, reduce: reduceMotion.matches, jogOn });

          const sc = (0.43 + wk.t * 0.24) * Math.max(0.74, cam.w / 1440) * wk.height;
          const coatCol = sCoats[wk.coat % sCoats.length];
          const umbPal = raining || (snowing && wk.snowUmbrella) ? sUmbrellas : parasolOn && wk.parasol ? sParasols : null;
          const carryUmbrella = !!umbPal;
          ctx.fillStyle = coatCol;
          ctx.strokeStyle = coatCol;
          ctx.lineWidth = 0.50 * sc;
          ctx.lineCap = "round";

          const drawSudiPerson = (t, phase, strideK, lane, hasUmb, personCoat) => {
            const fade = Math.max(0, Math.min(1, t / 0.03, (1 - t) / 0.03));
            if (!fade) return;
            // 经过苏堤两座拱桥（x≈901、x≈1915）时收拢横向偏移，确保双脚贴在桥面走道上
            const rawX = t * sudiEntry.baked.width;
            const onB1 = Math.max(0, 1 - Math.abs(rawX - 901) / 58);
            const onB2 = Math.max(0, 1 - Math.abs(rawX - 1915) / 62);
            const effLane = lane * (1 - Math.max(onB1, onB2));
            const px = cam.sudi.x0 + sDx * t;
            if (px < -8 || px > cam.w + 8) return;
            const py = causewayFootY(sudiSpec, sudiEntry.baked, proj, t) + effLane;
            const step = Math.sin(phase) * strideAmp(wk, sDx, sc) * wk.dir * strideK;
            const bob = (1 - Math.cos(phase * 2)) * (wk.isRunning ? 0.13 : 0.05) * sc * strideK;

            ctx.fillStyle = personCoat;
            ctx.strokeStyle = personCoat;
            ctx.globalAlpha = fade * wk.vis;
            ctx.fillRect(px - 0.56 * sc, py - 2.5 * sc - bob, 1.12 * sc, 1.60 * sc);
            ctx.beginPath();
            ctx.arc(px, py - 3.1 * sc - bob, 0.60 * sc, 0, Math.PI * 2);
            ctx.fill();

            const footT = step / Math.max(1, sDx);
            ctx.beginPath();
            ctx.moveTo(px, py - 1.05 * sc - bob);
            ctx.lineTo(px + step + 0.16 * sc * (1 - strideK), causewayFootY(sudiSpec, sudiEntry.baked, proj, t + footT) + effLane);
            ctx.moveTo(px, py - 1.05 * sc - bob);
            ctx.lineTo(px - step - 0.16 * sc * (1 - strideK), causewayFootY(sudiSpec, sudiEntry.baked, proj, t - footT) + effLane);
            ctx.stroke();

            if (hasUmb) {
              const ax = px + wk.dir * 0.2 * sc;
              const ay = py - 3.55 * sc - bob;
              ctx.fillStyle = umbPal[wk.umbrella % umbPal.length];
              ctx.beginPath();
              ctx.moveTo(ax - 2.2 * sc, ay);
              ctx.quadraticCurveTo(ax, ay - 1.5 * sc, ax + 2.2 * sc, ay);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = personCoat;
            }
          };

          drawSudiPerson(wk.t, wk.walkPhase, wk.strideBlend, wk.lane * sc * 0.26, carryUmbrella, coatCol);
          if (wk.pair) {
            // 结伴赏景时同步走、同步停，同伴换另一色衣服；下雨时各撑各的伞
            const mateCoat = sCoats[(wk.coat + 3) % sCoats.length];
            const mOff = companionOff(wk, "mateOff", mateTarget(wk, 3.0 * sc));
            drawSudiPerson(wk.t + mOff / Math.max(1, sDx), wk.walkPhase + 1.4, wk.strideBlend, wk.lane * sc * 0.26 - 0.08, carryUmbrella && !parasolOn, mateCoat);
          }
        }
        ctx.globalAlpha = 1;
      }

      // 前侧（临湖左侧）错落垂柳前景层：1:1 屏幕分辨率预烘缓存，盖在行人前方且零每帧斜切开销
      const dprS = Math.min(window.devicePixelRatio || 1, 2);
      const sKey = `${cam.w}_${cam.h}_${dprS}_${Math.round(cam.hillsX * 2)}_${sudiEntry.bakedKey}_${assetStore.readyVersion}`;
      if (sudiNearScreenCache.key !== sKey) {
        const sudiNear = sudiEntry.autumn?.near ?? getSudiNearTrees(sudiEntry);
        const sx0 = Math.max(0, Math.floor(cam.sudi.x0 - 8));
        const sy0 = Math.max(0, Math.floor(Math.min(cam.sudi.y0, cam.sudi.y1) - cam.sudi.h - 8));
        const sx1 = Math.min(cam.w, Math.ceil(cam.sudi.x1 + 8));
        const sy1 = Math.min(cam.fenceBotY, Math.ceil(Math.max(cam.sudi.y0, cam.sudi.y1) + 12));
        const bw = Math.max(16, sx1 - sx0);
        const bh = Math.max(16, sy1 - sy0);
        const cw = Math.ceil(bw * dprS);
        const ch = Math.ceil(bh * dprS);
        if (!sudiNearScreenCache.canvas) sudiNearScreenCache.canvas = document.createElement("canvas");
        if (sudiNearScreenCache.canvas.width !== cw || sudiNearScreenCache.canvas.height !== ch) {
          sudiNearScreenCache.canvas.width = cw;
          sudiNearScreenCache.canvas.height = ch;
        }
        const sg = sudiNearScreenCache.canvas.getContext("2d");
        sg.setTransform(dprS, 0, 0, dprS, -sx0 * dprS, -sy0 * dprS);
        sg.clearRect(sx0, sy0, bw, bh);
        sg.save();
        sg.transform(proj.sx, proj.shear, 0, proj.sy, cam.sudi.x0, proj.top);
        sg.drawImage(sudiNear, 0, 0);
        sg.restore();
        sudiNearScreenCache.x0 = sx0;
        sudiNearScreenCache.y0 = sy0;
        sudiNearScreenCache.bw = bw;
        sudiNearScreenCache.bh = bh;
        sudiNearScreenCache.key = sKey;
      }
      if (sudiNearScreenCache.canvas) {
        ctx.drawImage(sudiNearScreenCache.canvas, sudiNearScreenCache.x0, sudiNearScreenCache.y0, sudiNearScreenCache.bw, sudiNearScreenCache.bh);
      }

      // 入夜苏堤沿堤一串极克制暖黄路灯
      if (worldLight.night > 0.34) {
        const gA = Math.min(1, (worldLight.night - 0.30) * 1.4) * Math.max(0.28, sky.lampGlow);
        const lampCount = 18;
        for (let i = 1; i <= lampCount; i++) {
          const t = 0.04 + (i / (lampCount + 1)) * 0.92;
          const lx = cam.sudi.x0 + (cam.sudi.x1 - cam.sudi.x0) * t;
          const ly = causewayFootY(sudiSpec, sudiEntry.baked, proj, t) - 1.5;
          const lr = 0.65 + t * 0.45;
          ctx.fillStyle = `rgba(255, 206, 120, ${(gA * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, lr * 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 232, 168, ${(gA * 0.88).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // === D. 白堤动态水纹、撑伞行人 & 夜灯（堤体与同源水波倒影已合入 1:1 静态缓存） ===
    if (baiEntry && baiEntry.baked) {
      const proj = causewayProjection(
        SCENE_ASSETS.baidi,
        baiEntry.baked,
        cam.baidi.x0,
        cam.baidi.y0,
        cam.baidi.x1,
        cam.baidi.y1,
        cam.baidi.h
      );

      // 沿白堤临水脚线点缀极淡断续水平碎水纹（避开锦带桥拱洞，随天色昼夜收敛，把石堤底边柔融进北里湖）
      {
        const wetSoft = raining || worldState.weather === "fog" ? 0.62 : 1.0;
        const peakA = (0.24 * theme.w.day + 0.19 * theme.w.dusk + 0.055 * theme.w.night) * wetSoft;
        if (peakA > 0.015) {
          const colRgb = themeMix(theme, [212, 238, 248], [244, 210, 190], [96, 130, 174]);
          const rgbStr = `${Math.round(colRgb[0])}, ${Math.round(colRgb[1])}, ${Math.round(colRgb[2])}`;
          const bDx = cam.baidi.x1 - cam.baidi.x0;
          const ripples = [
            { t: 0.18, halfW: 24, dy: 0.9, lw: 0.95, mul: 0.88, ph: 0.5 },
            { t: 0.27, halfW: 28, dy: 1.2, lw: 1.00, mul: 0.96, ph: 1.7 },
            { t: 0.45, halfW: 25, dy: 1.0, lw: 0.90, mul: 0.90, ph: 2.8 },
            { t: 0.63, halfW: 20, dy: 0.8, lw: 0.85, mul: 0.82, ph: 4.1 },
            { t: 0.81, halfW: 16, dy: 0.7, lw: 0.80, mul: 0.76, ph: 5.3 },
          ];
          ctx.save();
          ctx.lineCap = "round";
          ripples.forEach((s) => {
            const drift = reduceMotion.matches ? 0 : Math.sin(elapsed * 0.46 + s.ph) * 1.6;
            const breathe = reduceMotion.matches ? 1 : 0.86 + 0.14 * Math.sin(elapsed * 0.68 + s.ph * 1.2);
            const cx = cam.baidi.x0 + bDx * s.t + drift;
            // 沿石驳岸真实底边，水纹贴岸不漂
            const nx = s.t * baiEntry.baked.width;
            const cy = proj.top + nx * proj.shear + (baidiEdgeYAt(SCENE_ASSETS.baidi, nx) + 3) * proj.sy + s.dy;
            const span = s.halfW * Math.max(0.72, cam.w / 1440);
            const a = peakA * s.mul * breathe;
            const g = ctx.createLinearGradient(cx - span, cy, cx + span, cy);
            g.addColorStop(0, `rgba(${rgbStr}, 0)`);
            g.addColorStop(0.28, `rgba(${rgbStr}, ${a.toFixed(3)})`);
            g.addColorStop(0.72, `rgba(${rgbStr}, ${a.toFixed(3)})`);
            g.addColorStop(1, `rgba(${rgbStr}, 0)`);
            ctx.strokeStyle = g;
            ctx.lineWidth = s.lw;
            ctx.beginPath();
            ctx.moveTo(cx - span, cy);
            ctx.lineTo(cx + span, cy);
            ctx.stroke();
          });
          ctx.restore();
        }
      }

      // 白堤微缩行人（精确踩在路面与锦带桥拱顶；杭州雪天游客众多，保留鲜艳冬衣且约半数撑伞）
      {
        const dx = cam.baidi.x1 - cam.baidi.x0;
        const coats = figureCols(theme, sky, coatSet, 0.82, hazeK * 0.5);
        const umbrellas = figureCols(theme, sky, RAIN_UMBRELLAS, 0.92, hazeK * 0.42);
        const parasols = figureCols(theme, sky, PARASOLS, 0.9, hazeK * 0.42);

        // 人数按上面的行人计划（时段 × 客流档 × 季节 × 天气）
        const baidiFrac = Math.min(1, walkerCurve(lakeHour) * 1.12);

        for (let i = 0; i < baiWalkers.length; i++) {
          const wk = baiWalkers[i];
          if (!fadeWalker(wk, baidiFrac)) continue;
          const curRawX = wk.t * baiEntry.baked.width;
          const nearBaiBridge = Math.abs(curRawX - SCENE_ASSETS.baidi.bridgeArchX) < 120;
          stepCausewayWalker(wk, hourJump ? 0 : dt, { raining, snowing, nearBridge: nearBaiBridge, reduce: reduceMotion.matches, jogOn });

          const sc = (1.35 - wk.t * 0.58) * Math.max(0.75, cam.w / 1440) * wk.height;
          const coatCol = coats[wk.coat % coats.length];
          const umbPal = raining || (snowing && wk.snowUmbrella) ? umbrellas : parasolOn && wk.parasol ? parasols : null;
          const carryUmbrella = !!umbPal;
          ctx.fillStyle = coatCol;
          ctx.strokeStyle = coatCol;
          ctx.lineWidth = 0.55 * sc;
          ctx.lineCap = "round";

          const scAdult = sc;
          const drawPerson = (t, phase, strideK, lane, hasUmb, personCoat, kScale = 1) => {
            const fade = Math.max(0, Math.min(1, t / 0.03, (1 - t) / 0.03));
            if (!fade) return;
            const sc = scAdult * kScale;
            // 经过锦带桥窄石桥面（x ∈ [2970, 3160]）时彻底归零横向偏移，确保双脚严丝合缝贴在拱桥石面上
            if (worldState.season==="ginkgo" && t < .141) return;
            const rawX = t * baiEntry.baked.width;
            const onBridge = Math.max(0, 1 - Math.abs(rawX - SCENE_ASSETS.baidi.bridgeArchX) / 100);
            const effLane = lane * (1 - onBridge);
            const px = cam.baidi.x0 + dx * t;
            if (px < -8 || px > cam.w + 8) return;
            const py = causewayFootY(SCENE_ASSETS.baidi, baiEntry.baked, proj, t) + effLane;
            // 孩子步频是大人的 1.5 倍，步幅相应缩小
            const step = (Math.sin(phase) * strideAmp(wk, dx, sc) * wk.dir * strideK) / (kScale < 1 ? 1.5 : 1);
            const lift = Math.max(0, Math.cos(phase)) * (wk.isRunning ? 0.42 : 0.22) * sc * strideK;
            const bob = (1 - Math.cos(phase * 2)) * (wk.isRunning ? 0.16 : 0.055) * sc * strideK;
            const lean = wk.isRunning ? 0.26 * sc * wk.dir : 0;

            ctx.fillStyle = personCoat;
            ctx.strokeStyle = personCoat;
            ctx.globalAlpha = fade * wk.vis;
            ctx.fillRect(px - 0.56 * sc + lean * 0.5, py - 2.6 * sc - bob, 1.12 * sc, 1.65 * sc);
            ctx.beginPath();
            ctx.arc(px + lean, py - 3.2 * sc - bob, 0.62 * sc, 0, Math.PI * 2);
            ctx.fill();
            // 停下拍照：朝湖举起手机（一笔斜向上的手臂）
            if (kScale === 1 && wk.photo && strideK < 0.35 && !hasUmb) {
              ctx.beginPath();
              ctx.moveTo(px + wk.dir * 0.3 * sc, py - 2.3 * sc);
              ctx.lineTo(px + wk.dir * 0.95 * sc, py - 3.05 * sc);
              ctx.stroke();
            }

            const footT = step / Math.max(1, dx);
            ctx.beginPath();
            ctx.moveTo(px, py - 1.12 * sc - bob);
            ctx.lineTo(px + step + 0.18 * sc * (1 - strideK), causewayFootY(SCENE_ASSETS.baidi, baiEntry.baked, proj, t + footT) + effLane - lift);
            ctx.moveTo(px, py - 1.12 * sc - bob);
            ctx.lineTo(px - step - 0.18 * sc * (1 - strideK), causewayFootY(SCENE_ASSETS.baidi, baiEntry.baked, proj, t - footT) + effLane - Math.max(0, -Math.cos(phase)) * 0.22 * sc * strideK);
            ctx.stroke();

            if (hasUmb) {
              const ax = px + wk.dir * 0.25 * sc;
              const ay = py - 3.68 * sc - bob;
              ctx.beginPath();
              ctx.moveTo(ax, ay - 0.4 * sc);
              ctx.lineTo(ax, ay + 1.65 * sc);
              ctx.stroke();
              ctx.fillStyle = umbPal[wk.umbrella % umbPal.length];
              ctx.beginPath();
              ctx.moveTo(ax - 2.35 * sc, ay);
              ctx.quadraticCurveTo(ax - 1.98 * sc, ay - 1.28 * sc, ax, ay - 1.56 * sc);
              ctx.quadraticCurveTo(ax + 1.86 * sc, ay - 1.36 * sc, ax + 2.35 * sc, ay);
              ctx.quadraticCurveTo(ax + 0.05 * sc, ay - 0.28 * sc, ax - 2.35 * sc, ay);
              ctx.fill();
              ctx.fillStyle = personCoat;
            }
          };

          drawPerson(wk.t, wk.walkPhase, wk.strideBlend, wk.lane * sc, carryUmbrella, coatCol);
          // 带着的孩子：个子约六成，穿得更鲜艳，在大人身前身后来回跑；20:30 以后孩子回家了
          if (wk.kid && lakeHour < 20.5) {
            const roam = Math.sin(elapsed * 0.45 + wk.seed * 2.1) * 2.2 * sc;
            const kOff = companionOff(wk, "kidOff", -wk.dir * 1.6 * sc + roam * wk.strideBlend);
            const kidCoat = coats[(wk.coat + 5) % coats.length];
            drawPerson(wk.t + kOff / Math.max(1, dx), wk.walkPhase * 1.5 + 0.7, wk.strideBlend, wk.lane * sc + 0.9 * sc, false, kidCoat, 0.6);
          }
          if (wk.pair) {
            const mateCoat = coats[(wk.coat + 3) % coats.length];
            const mOff = companionOff(wk, "mateOff", mateTarget(wk, 3.6 * sc));
            drawPerson(wk.t + mOff / Math.max(1, dx), wk.walkPhase + 1.5, wk.strideBlend, wk.lane * sc - 0.22, carryUmbrella && !parasolOn, mateCoat);
          }
        }
        ctx.globalAlpha = 1;
      }

      // 入夜白堤路灯 + 水面摇曳暖金倒影
      if (worldLight.night > 0.34) {
        const gA = Math.min(1, (worldLight.night - 0.30) * 1.42) * Math.max(0.32, sky.lampGlow);
        const lampCount = 13;
        for (let i = 1; i <= lampCount; i++) {
          const t = 0.05 + (i / (lampCount + 1)) * 0.90;
          if (worldState.season==="ginkgo" && t < .141) continue;
          const lx = cam.baidi.x0 + (cam.baidi.x1 - cam.baidi.x0) * t;
          const waterY = cam.baidi.y0 + (cam.baidi.y1 - cam.baidi.y0) * t;
          const ly = causewayFootY(SCENE_ASSETS.baidi, baiEntry.baked, proj, t) - 2.4;
          const lr = Math.max(0.85, (1.2 - t * 0.45) * 1.15);
          ctx.fillStyle = `rgba(255, 208, 122, ${(gA * 0.26).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, lr * 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 234, 174, ${(gA * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
          const shimmer = Math.sin(elapsed * 2.3 + i * 1.9) * 0.9;
          ctx.fillStyle = `rgba(255, 202, 112, ${(gA * 0.24).toFixed(3)})`;
          ctx.fillRect(lx - lr * 0.8 + shimmer, waterY + 1.8, lr * 1.6, Math.max(4.0, (1.2 - t * 0.5) * 5.2));
        }
      }
    }

    // === E. 孤山入夜暖灯（岛体与倒影已合入 1:1 静态缓存） ===
    if (gushanEntry && gushanEntry.baked) {
      const g = cam.gushan;
      if (worldLight.night > 0.36) {
        const gA = Math.min(1, (worldLight.night - 0.32) * 1.4) * Math.max(0.3, sky.lampGlow);
        [[0.36, 0.56], [0.54, 0.46], [0.68, 0.58], [0.44, 0.78], [0.74, 0.76]].forEach(([u, v]) => {
          const lx = g.x + g.width * u;
          const ly = g.y + g.height * v;
          ctx.fillStyle = `rgba(255, 206, 118, ${(gA * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 228, 158, ${(gA * 0.86).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, 0.95, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }

    // 绘制不被岛堤遮挡的前景船只
    boatDraws.forEach((d) => { if (!d.behind) drawBoat(d); });

    // 雨天近湖微涟漪（仅分布在北里湖与白堤前后近水，自动避开孤山与白堤堤身，按透视压扁轻绽即散）
    if (raining && !reduceMotion.matches) {
      const rippleRgb = themeMix(theme, [226, 236, 244], [218, 200, 206], [136, 158, 192]);
      const rgbStr = `${Math.round(rippleRgb[0])}, ${Math.round(rippleRgb[1])}, ${Math.round(rippleRgb[2])}`;
      const nightFade = 1 - worldLight.night * 0.45;
      // 竖屏仅收拢近水落点，仍用全景坐标随湖面摇镜，保留原有雨圈数量和寿命。
      const portrait = worldState.season === "ginkgo" ? Math.min(1, Math.max(0, (.95 - cam.w / cam.h) / .4)) : 0;
      ctx.save();
      for (let i = 0; i < lakeRipples.length; i++) {
        const rp = lakeRipples[i];
        rp.age += dt;
        if (rp.age >= rp.life) {
          rp.age -= rp.life;
          rp.u = 0.04 + Math.random() * 0.92;
          rp.v = 0.44 + Math.random() * 0.44;
          rp.life = 1.0 + Math.random() * 0.55;
        }
        const near = Math.min(1, Math.max(0, (rp.v - .56) / .10));
        const u = rp.u + (.5 - rp.u) * .30 * portrait * near;
        const rx = cam.stageX + cam.stageW * u + cam.panAt(Math.max(0.2, 1 - rp.v * 0.8));
        const ry = cam.shoreY + rp.v * cam.lakeH;
        if (rx < -20 || rx > cam.w + 20 || ry > cam.fenceBotY - 12) continue;
        // 避开白堤堤身与孤山
        const baiY = causewayYAt(rx, { x: cam.baidi.x0, y: cam.baidi.y0 }, { x: cam.baidi.x1, y: cam.baidi.y1 });
        if (baiY !== null && Math.abs(ry - baiY) < 12) continue;
        if (
          rx >= cam.gushan.x - 6 &&
          rx <= cam.gushan.x + cam.gushan.width + 6 &&
          ry >= cam.gushan.y - 4 &&
          ry <= cam.gushan.y + cam.gushan.height + 6
        ) continue;

        const prog = rp.age / rp.life;
        const persp = 0.45 + Math.pow((rp.v - 0.40) / 0.50, 1.2) * 0.95;
        const radX = (2.2 + prog * 11.5) * persp;
        const radY = radX * (0.20 + rp.v * 0.06);
        const alpha = Math.sin(Math.PI * prog) * (1 - prog * 0.35) * 0.25 * nightFade;
        if (alpha <= 0.015) continue;
        ctx.strokeStyle = `rgba(${rgbStr}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.55, 0.72 * persp);
        ctx.beginPath();
        ctx.ellipse(rx, ry, radX, radY, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // === F. 北山街秋色树冠海与 5 栋民国灰瓦老洋房（1:1 屏幕分辨率预烘底图 + 1:1 预缩风动树冠贴片 + 入夜微窗灯） ===
    if (beishanEntry && beishanEntry.baked) {
      const cSrc = beishanEntry.baked;
      const b = cam.beishan;
      const bsSx = b.w / cSrc.width;
      const bsSy = b.h / cSrc.height;
      const beishanWind = reduceMotion.matches ? 0 : Math.min(1.55, 0.58 + worldState.windSpeed * 0.14);
      const dprB = Math.min(window.devicePixelRatio || 1, 2);
      const clipY = Math.floor(b.y - 8);
      const clipH = Math.max(24, Math.ceil(Math.max(cam.fenceBotY, cam.g.railBottomY) - clipY + 18));
      const bsKey = `${cam.w}_${clipY}_${clipH}_${dprB}_${Math.round(b.x * 2)}_${Math.round(b.w)}_${beishanEntry.bakedKey}_${assetStore.readyVersion}`;

      if (beishanScreenCache.key !== bsKey) {
        // 1) 1:1 屏幕分辨率北山街静态底图（彻底告别每帧下采样 5120×520 巨图）
        const bwPx = Math.max(1, Math.ceil(cam.w * dprB));
        const bhPx = Math.max(1, Math.ceil(clipH * dprB));
        if (!beishanScreenCache.base) beishanScreenCache.base = document.createElement("canvas");
        if (beishanScreenCache.base.width !== bwPx || beishanScreenCache.base.height !== bhPx) {
          beishanScreenCache.base.width = bwPx;
          beishanScreenCache.base.height = bhPx;
        }
        const bg = beishanScreenCache.base.getContext("2d");
        bg.setTransform(dprB, 0, 0, dprB, 0, -clipY * dprB);
        bg.clearRect(0, clipY, cam.w, clipH);
        bg.drawImage(cSrc, b.x, b.y, b.w, b.h);

        // 2) 14 组前景树冠风动分块一次性预缩为 1:1 屏幕物理尺寸（面积直降 ~10×，且每帧零高质量下采样）
        beishanScreenCache.patches = (beishanEntry.patches || []).map(({ x: px, y: py, patch }) => {
          const pw = patch.width * bsSx;
          const ph = patch.height * bsSy;
          const pc = document.createElement("canvas");
          pc.width = Math.max(1, Math.ceil(pw * dprB));
          pc.height = Math.max(1, Math.ceil(ph * dprB));
          const pctx = pc.getContext("2d");
          pctx.drawImage(patch, 0, 0, pc.width, pc.height);
          return {
            origX: px,
            origH: patch.height,
            dx: b.x + px * bsSx,
            dy: b.y + py * bsSy,
            pw,
            ph,
            canvas: pc,
          };
        });
        beishanScreenCache.clipY = clipY;
        beishanScreenCache.clipH = clipH;
        beishanScreenCache.key = bsKey;
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipY, cam.w, clipH);
      ctx.clip();

      // 1 次 1:1 位图直贴北山街底图
      ctx.drawImage(beishanScreenCache.base, 0, clipY, cam.w, clipH);

      // 独立近坡前景树梢极克制微风呼吸（静态底图上无残影，彻底 0 重影、屋顶 100% 纹丝不动）
      if (beishanWind > 0 && beishanScreenCache.patches.length) {
        const strength = 0.58;
        const windDir = worldState.windDirX < 0 ? -1 : 1;
        for (let idx = 0; idx < beishanScreenCache.patches.length; idx++) {
          const pt = beishanScreenCache.patches[idx];
          const phase = elapsed * (0.96 + strength * 0.16) - pt.origX * 0.0042 * windDir + idx * 0.67;
          const gust = Math.sin(phase) + 0.24 * Math.sin(phase * 1.85 + 0.4);
          const lift = Math.cos(phase * 1.08) * 0.14;
          const sway = beishanWind * gust * Math.min(pt.origH * 0.042 * bsSx * strength, (2.6 * strength) / Math.max(0.22, bsSx));
          const swayY = beishanWind * lift * Math.min(pt.origH * 0.012 * bsSy * strength, 1.1 * strength);
          ctx.save();
          ctx.transform(1, 0, -sway / Math.max(1, pt.ph), 1, pt.dx + sway, pt.dy + swayY);
          ctx.drawImage(pt.canvas, 0, 0, pt.pw, pt.ph);
          ctx.restore();
        }
      }

      // 2) 入夜：北山街 5 栋民国老洋房屋檐下方极克制地透出几盏暖窗微光
      if (worldLight.night > 0.36) {
        const wA = Math.min(1, (worldLight.night - 0.34) * 1.45) * (0.45 + sky.lampGlow * 0.55);
        SCENE_ASSETS.beishan.villas.forEach((v, idx) => {
          // 深夜 23 点后熄掉两扇窗，符合真实作息
          if (worldState.hour >= 23 && idx % 2 === 1) return;
          const wx = b.x + b.w * v.u;
          const wy = b.y + b.h * v.v;
          if (wy > cam.fenceBotY + 2) return;
          const glow = ctx.createRadialGradient(wx, wy, 0.5, wx, wy, 10);
          glow.addColorStop(0, `rgba(255, 212, 134, ${(wA * 0.38).toFixed(3)})`);
          glow.addColorStop(1, "rgba(255, 198, 108, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(wx, wy, 10, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 232, 174, ${(wA * 0.88).toFixed(3)})`;
          ctx.fillRect(wx - 2.6, wy - 1.2, 2.0, 2.4);
          ctx.fillRect(wx + 0.8, wy - 1.2, 1.8, 2.4);
        });
      }

      ctx.restore();
    }
  }

  return {
    drawFarLayer,
    drawMidLayer,
  };
}
