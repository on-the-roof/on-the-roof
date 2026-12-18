import {barkKey,paintTree} from "./roof/bark.js";
import {liftLeftGrove} from "./lake/beishan-grove.js";
import {autumnFoliage} from "./lake/beishan-colors.js";
import {reflectionPass} from "./lake/reflections.js";
import {bakeLandscape,reflectBank} from "./lake/terrain.js";
import {bakeSudi} from "./lake/sudi.js";
import {frames,islet} from "./lake/islets.js";
import {lakeMirror,reflectIsland} from "./lake/water.js";
import {autumnIsland} from "./lake/gushan.js";
import {left as bankLeft,sx as bankStep,treeScale} from "./lake/baidi-geometry.js";
import {composeBank,solarKey} from "./lake/baidi.js";
// 资源加载器与统一离屏光照烘焙缓存管理（全部接入 #4 gradeLayer 连续管线）

import { GINKGO_BACKUP, GINKGO_IMAGE, PLATE_ASSETS, PLANTS, SCENE_ASSETS } from "./config.js";
import { gradeLayer } from "./lake/scene-light.js";
import { worldState } from "./world-state.js";

function loadImageWithFallback(src, fallbackSrc) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (fallbackSrc && fallbackSrc !== src) {
        const fb = new Image();
        fb.decoding = "async";
        fb.onload = () => resolve(fb);
        fb.onerror = () => resolve(null);
        fb.src = fallbackSrc;
      } else {
        resolve(null);
      }
    };
    img.src = src;
  });
}

// 从横向透明精灵图集中自动切分出独立精灵（按非透明水平连通段裁出精确边界，整个生命周期只算一次）
function extractHorizontalSprites(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return [];
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h).data;

  const colHas = new Uint8Array(w);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        colHas[x] = 1;
        break;
      }
    }
  }

  const segs = [];
  let inSeg = false;
  let start = 0;
  for (let x = 0; x < w; x++) {
    if (colHas[x] && !inSeg) {
      start = x;
      inSeg = true;
    } else if (!colHas[x] && inSeg) {
      if (x - start > 12) segs.push([start, x]);
      inSeg = false;
    }
  }
  if (inSeg && w - start > 12) segs.push([start, w]);

  return segs.map(([x0, x1]) => {
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = x0; x < x1; x++) {
        if (data[(y * w + x) * 4 + 3] > 20) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const sw = Math.max(1, x1 - x0);
    const sh = Math.max(1, maxY - minY + 1);
    const sp = document.createElement("canvas");
    sp.width = sw;
    sp.height = sh;
    sp.getContext("2d").drawImage(c, x0, minY, sw, sh, 0, 0, sw, sh);
    return sp;
  });
}

// 碧桃低饱和白灰母版双色映射染色（保留三阶哑光水粉受光体积，按季节无损染粉红/夏绿/秋微赭红）
function tintPeachSprite(spriteCanvas, palette) {
  const w = spriteCanvas.width;
  const h = spriteCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const og = out.getContext("2d");
  og.drawImage(spriteCanvas, 0, 0);
  const imgData = og.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [hiR, hiG, hiB] = palette.hi;
  const [loR, loG, loB] = palette.lo;
  const alphaMul = palette.alpha ?? 1.0;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const t = Math.max(0, Math.min(1, (lum - 0.56) / 0.38));
    d[i] = Math.round(loR + (hiR - loR) * t);
    d[i + 1] = Math.round(loG + (hiG - loG) * t);
    d[i + 2] = Math.round(loB + (hiB - loB) * t);
    d[i + 3] = Math.round(a * alphaMul);
  }
  og.putImageData(imgData, 0, 0);
  return out;
}

// 白堤石驳岸贴水处的真实底边（原图坐标，每 8px 一个采样），水纹、湿边、贴岸暗影都沿它走
const BAIDI_EDGE_STEP = 8;

export function baidiEdgeYAt(spec, x) {
  const line = spec.edgeLine;
  if (!line) return spec.contacts[0] + ((spec.contacts[1] - spec.contacts[0]) * x) / spec.naturalW;
  const f = Math.max(0, Math.min(line.length - 1, x / BAIDI_EDGE_STEP));
  const i = Math.floor(f);
  const j = Math.min(line.length - 1, i + 1);
  return line[i] + (line[j] - line[i]) * (f - i);
}

// 温和压柔石堤底图顶面过曝高光（原石堤顶面 RGB≈253 过亮，树缝漏出时像抠图白渣；柔收至温润浅暖米灰，与远处苏堤统一）
function prepareSoftBaidiBase(baseImg, w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(baseImg, 0, 0, w, h);
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
    // 对亮度超过 178 的过曝奶油白顶面做平滑软压缩，避免树缝间跳出亮白碎块
    if (lum > 178) {
      const targetLum = 178 + (lum - 178) * 0.28;
      const k = targetLum / lum;
      d[i] = Math.round(r * k);
      d[i + 1] = Math.round(gr * k);
      d[i + 2] = Math.round(b * k);
    }
  }

  // 贴水底边：原图最下 2–3px 是一道发亮的浅边，压在暗湖上像描了白线。
  // 逐列把底部约 10px 渐渐过渡成湿石深色（贴水最暗），最下两像素再柔和渐隐，不再一刀切
  const fadeLen = Math.round(10 * (h / 380));
  const edge = new Float32Array(Math.ceil(w / BAIDI_EDGE_STEP) + 1);
  for (let x = 0; x < w; x++) {
    let bot = -1;
    for (let y = h - 1; y >= 0; y--) {
      if (d[(y * w + x) * 4 + 3] > 0) {
        bot = y;
        break;
      }
    }
    if (bot < 0) continue;
    if (x % BAIDI_EDGE_STEP === 0) edge[x / BAIDI_EDGE_STEP] = bot;
    for (let dy = 0; dy < fadeLen; dy++) {
      const y = bot - dy;
      if (y < 0) break;
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const k = 0.26 * Math.pow(1 - dy / fadeLen, 1.4);
      d[i] = Math.round(d[i] * (1 - k) + 92 * k);
      d[i + 1] = Math.round(d[i + 1] * (1 - k) + 106 * k);
      d[i + 2] = Math.round(d[i + 2] * (1 - k) + 114 * k);
      if (dy < 2) d[i + 3] = Math.round(d[i + 3] * (dy === 0 ? 0.7 : 0.9));
    }
  }
  // 补齐采样间的空列（拱洞等处），保持连贯
  for (let i = 1; i < edge.length; i++) if (!edge[i]) edge[i] = edge[i - 1];
  g.putImageData(imgData, 0, 0);
  c.edgeLine = edge;
  return c;
}

// 离屏合成模块化白堤（干净石堤底图 + 按真实 18mm 透视排布的四季垂柳与碧桃）
// 带 filter 的 drawImage：Chrome 会按「目标画布」整幅大小开滤镜中间层，在 5120×520 的北山街、白堤画布上
// 每次约 6ms，开页一次拼图要 120 多次，首帧卡 400ms。改成先在只有精灵大小的小草稿画布上带滤镜画好
// （约 0.3ms），再不带滤镜贴到大画布上，像素结果相同。
let filterScratch = null;
function drawFiltered(ctx, filter, sp, dx, dy, dw, dh) {
  if (!filter || filter === "none") {
    ctx.drawImage(sp, dx, dy, dw, dh);
    return;
  }
  // 草稿用与大画布相同的变换（含平移小数、翻转、旋转）一次画好，再按整数像素原样贴回：只重采样一次，像素位置不变
  const m = ctx.getTransform();
  const xs = [];
  const ys = [];
  for (const [u, v] of [[dx, dy], [dx + dw, dy], [dx, dy + dh], [dx + dw, dy + dh]]) {
    xs.push(m.a * u + m.c * v + m.e);
    ys.push(m.b * u + m.d * v + m.f);
  }
  const ix = Math.floor(Math.min(...xs)) - 1;
  const iy = Math.floor(Math.min(...ys)) - 1;
  const sw = Math.ceil(Math.max(...xs)) - ix + 1;
  const sh = Math.ceil(Math.max(...ys)) - iy + 1;
  if (!filterScratch) filterScratch = document.createElement("canvas");
  if (filterScratch.width < sw || filterScratch.height < sh) {
    filterScratch.width = Math.max(filterScratch.width, sw);
    filterScratch.height = Math.max(filterScratch.height, sh);
  }
  const sctx = filterScratch.getContext("2d");
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.filter = "none";
  sctx.clearRect(0, 0, sw, sh);
  sctx.setTransform(m.a, m.b, m.c, m.d, m.e - ix, m.f - iy);
  sctx.filter = filter;
  sctx.drawImage(sp, dx, dy, dw, dh);
  sctx.filter = "none";
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(filterScratch, 0, 0, sw, sh, ix, iy, sw, sh);
  ctx.restore();
}

function composeModularBaidi(mod, spec, season) {
  const mCfg = spec.modular;
  const w = spec.naturalW;
  const h = spec.naturalH;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");

  const road = spec.road || [];
  const roadYAt = (x) => {
    if (!road.length) return h;
    if (x <= road[0][0]) return road[0][1];
    for (let i = 1; i < road.length; i++) {
      if (x <= road[i][0]) {
        const [x0, y0] = road[i - 1];
        const [x1, y1] = road[i];
        const k = (x - x0) / Math.max(1, x1 - x0);
        return y0 + (y1 - y0) * k;
      }
    }
    return road[road.length - 1][1];
  };

  const sCfg = (mCfg.seasons && mCfg.seasons[season]) || mCfg.seasons.ginkgo;
  const tintedPeaches = mod.peachSprites.map((sp) => tintPeachSprite(sp, sCfg.peach));
  const rustPeaches = sCfg.peachRust ? mod.peachSprites.map((sp) => tintPeachSprite(sp, sCfg.peachRust)) : tintedPeaches;
  const peachHeightRatio = sCfg.peachHeightRatio ?? mCfg.peachHeightRatio;

  // 单株垂柳色调：秋季按 gold 偏淡金，并随距离 t 变淡变灰绿；其余季节只用整季滤镜
  const willowFilterFor = (item, t) => {
    const k = item.gold ?? 0;
    const gold = sCfg.willowGold;
    const far = sCfg.far;
    let hue = 0;
    let sat = 1;
    let bri = item.shade ?? 1.0;
    let extra = "";
    if (gold && k > 0) {
      hue += gold.hue * k;
      sat += gold.saturate * k;
      bri *= 1 + gold.brightness * k;
      extra = `sepia(${(gold.sepia * k).toFixed(3)}) `;
    }
    if (far) {
      hue += far.hue * t;
      sat *= 1 - far.saturate * t;
      bri *= 1 + far.brightness * t;
    }
    return `${sCfg.willowFilter} ${extra}hue-rotate(${hue.toFixed(1)}deg) saturate(${sat.toFixed(3)}) brightness(${bri.toFixed(3)})`;
  };

  // 白堤整体向右上倾斜的近似弧度（用于让较宽树簇底缘柔和贴合斜堤，不悬空）
  const slopeRad = Math.atan2(81 - 344, 2960);
  const willowWidthScale = mCfg.willowWidthScale ?? 1.0;

  // 2) 沿白堤逐棵落位垂柳与矮碧桃（树底轻落石堤外侧上沿，路面保持均匀连贯，绝不切出补丁块）
  // 秋季碧桃画在垂柳前面，否则大半会被后画的柳冠盖住
  const order = sCfg.peachInFront ? [...mCfg.layout].sort((p, q) => (p.type === "p") - (q.type === "p")) : mCfg.layout;
  for (const item of order) {
    if (item.season && item.season !== season) continue;
    const isWillow = item.type === "w";
    const pool = isWillow ? mod.willowSprites : item.rust ? rustPeaches : tintedPeaches;
    if (!pool.length) continue;
    const sp = pool[item.idx % pool.length];

    const t = Math.max(0, Math.min(1, item.x / 2960));
    const baseWillowH = mCfg.willowHeightLeft + (mCfg.willowHeightRight - mCfg.willowHeightLeft) * t;
    const targetH = Math.max(12, baseWillowH * (isWillow ? 1 : peachHeightRatio) * (item.scale ?? 1));
    const targetW = Math.max(12, (sp.width / sp.height) * targetH * (isWillow ? willowWidthScale : 1.0));
    const ry = roadYAt(item.x);

    const offsetPx = (isWillow ? 1.0 : 0.8) * (1 - 0.5 * t);
    const tilt = targetW > targetH * 1.45 ? slopeRad * 0.5 : slopeRad * 0.22;

    g.save();
    g.translate(item.x, ry + offsetPx);
    const scale = treeScale(bankLeft + item.x * bankStep);
    g.scale(scale.width, scale.height);
    g.rotate(tilt);
    if (item.flip) g.scale(-1, 1);

    const shade = item.shade ?? 1.0;
    let filter = "";
    if (isWillow) {
      filter = willowFilterFor(item, t);
    } else if (Math.abs(shade - 1) > 0.005) {
      filter = `brightness(${shade.toFixed(3)})`;
    }
    drawFiltered(g, filter, sp, -targetW * 0.5, -targetH, targetW, targetH);
    g.restore();
  }

  return canvas;
}

// 离屏合成模块化北山街（远坡深绿香樟底海 → 中层 4 栋民国老洋房 → 前层近坡林海；并分离出独立前景微风树梢，彻底 0 重影）
function composeModularBeishan(mod, spec, season) {
  const mCfg = liftLeftGrove(spec.modular, season);
  const w = spec.naturalW;
  const h = spec.naturalH;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");

  const sCfg = (mCfg.seasons && mCfg.seasons[season]) || mCfg.seasons.ginkgo;
  const tintedPlanes = mod.planeSprites.map((sp) => tintPeachSprite(sp, sCfg.plane));
  const tintedMaples = sCfg.maple ? mod.planeSprites.map((sp) => tintPeachSprite(sp, sCfg.maple)) : tintedPlanes;

  const drawFoliageItem = (ctx, item) => {
    const isCamphor = item.type === "c";
    const pool = isCamphor ? mod.camphorSprites : item.type === "m" ? tintedMaples : tintedPlanes;
    if (!pool.length) return;
    const sp = autumnFoliage(item, season, mod.planeSprites, pool[item.idx % pool.length]);
    const targetH = Math.max(24, item.h);
    const targetW = Math.max(24, (sp.width / sp.height) * targetH);
    const shade = item.shade ?? 1.0;

    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.flip) ctx.scale(-1, 1);
    let filter = "";
    if (isCamphor) {
      filter = `${sCfg.camphorFilter} brightness(${shade.toFixed(3)})`;
    } else if (Math.abs(shade - 1) > 0.005) {
      filter = `brightness(${shade.toFixed(3)})`;
    }
    drawFiltered(ctx, filter, sp, -targetW * 0.5, -targetH, targetW, targetH);
    ctx.restore();
  };

  // 1) 远坡深绿香樟与少量秋法桐底海
  for (const item of mCfg.backForest || []) {
    drawFoliageItem(g, item);
  }

  // 2) 中层 4 栋杭州北山街民国老洋房（半藏在树海之间）
  for (const v of mCfg.villaLayout || []) {
    if (!mod.villaSprites.length) break;
    const sp = mod.villaSprites[v.idx % mod.villaSprites.length];
    const targetH = Math.max(24, v.h);
    const targetW = Math.max(24, (sp.width / sp.height) * targetH);
    const shade = v.shade ?? 0.96;
    g.save();
    g.translate(v.x, v.y);
    if (v.flip) g.scale(-1, 1);
    drawFiltered(g, `brightness(${shade.toFixed(3)}) saturate(0.94)`, sp, -targetW * 0.5, -targetH, targetW, targetH);
    g.restore();
  }

  // 3) 前层近坡林海（半遮老洋房下墙角，并严密兜底至 y=520 绝不留缝）
  for (const item of mCfg.frontForest || []) {
    drawFoliageItem(g, item);
  }

  // 4) 真正独立的近坡微风树梢（不在静态主画布里画，渲染时单独轻摆，彻底消除双影与果冻切块）
  const swayRawPatches = [];
  for (const item of mCfg.swayTrees || []) {
    const isCamphor = item.type === "c";
    const pool = isCamphor ? mod.camphorSprites : item.type === "m" ? tintedMaples : tintedPlanes;
    if (!pool.length) continue;
    const sp = autumnFoliage(item, season, mod.planeSprites, pool[item.idx % pool.length]);
    const targetH = Math.max(24, item.h);
    const targetW = Math.max(24, (sp.width / sp.height) * targetH);
    const pad = 6;
    const pw = Math.ceil(targetW + pad * 2);
    const ph = Math.ceil(targetH + pad * 2);
    const pc = document.createElement("canvas");
    pc.width = pw;
    pc.height = ph;
    const pctx = pc.getContext("2d");
    const shade = item.shade ?? 1.0;

    pctx.save();
    pctx.translate(pw * 0.5, ph - pad);
    if (item.flip) pctx.scale(-1, 1);
    if (isCamphor) {
      pctx.filter = `${sCfg.camphorFilter} brightness(${shade.toFixed(3)})`;
    } else if (Math.abs(shade - 1) > 0.005) {
      pctx.filter = `brightness(${shade.toFixed(3)})`;
    }
    pctx.drawImage(sp, -targetW * 0.5, -targetH, targetW, targetH);
    pctx.restore();

    swayRawPatches.push({
      x: Math.round(item.x - pw * 0.5),
      y: Math.round(item.y - targetH - pad),
      rawCanvas: pc,
    });
  }

  return { canvas, swayRawPatches };
}

// 白堤/孤山等树冠微风柔动分块预烘焙
function bakeWindPatches(bakedCanvas, spec) {
  if (!spec.foliage || !spec.foliage.length) return [];
  const road = spec.road;
  const roadYAt = (x) => {
    if (!road) return bakedCanvas.height;
    const idx = road.findIndex((p) => p[0] >= x);
    if (idx < 0) return road[road.length - 1][1];
    const [x0, y0] = road[Math.max(0, idx - 1)];
    const [x1, y1] = road[idx];
    return x0 === x1 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  };

  return spec.foliage.map(([cx, cy, rx, ry]) => {
    const x = Math.max(0, Math.floor(cx - rx));
    const y = Math.max(0, Math.floor(cy - ry));
    const pw = Math.min(bakedCanvas.width, Math.ceil(cx + rx)) - x;
    const ph = Math.min(bakedCanvas.height, Math.ceil(cy + ry)) - y;
    const patch = document.createElement("canvas");
    patch.width = Math.max(1, pw);
    patch.height = Math.max(1, ph);
    const pctx = patch.getContext("2d");

    if (road) {
      const right = x + pw;
      pctx.save();
      pctx.beginPath();
      pctx.moveTo(0, 0);
      pctx.lineTo(pw, 0);
      pctx.lineTo(pw, roadYAt(right) - y - 6);
      for (const [rxp, ryp] of road.slice().reverse()) {
        if (rxp > x && rxp < right) pctx.lineTo(rxp - x, ryp - y - 6);
      }
      pctx.lineTo(0, roadYAt(x) - y - 6);
      pctx.closePath();
      pctx.clip();
    }
    pctx.drawImage(bakedCanvas, x, y, pw, ph, 0, 0, pw, ph);
    if (road) pctx.restore();

    pctx.globalCompositeOperation = "destination-in";
    pctx.translate(cx - x, cy - y);
    pctx.scale(rx, ry);
    const mask = pctx.createRadialGradient(0, 0, 0.42, 0, 0, 1);
    mask.addColorStop(0, "#fff");
    mask.addColorStop(1, "rgba(255,255,255,0)");
    pctx.fillStyle = mask;
    pctx.fillRect(-1, -1, 2, 2);
    return { x, y, patch };
  });
}

// 远山湖面倒影预烘焙（垂直翻转 + 轻柔水平波纹）
function bakeHillsReflection(bakedHills) {
  const rw = Math.min(1280, Math.round(bakedHills.width * 0.35));
  const rh = Math.max(36, Math.round((bakedHills.height * rw) / bakedHills.width));
  const flip = document.createElement("canvas");
  flip.width = rw;
  flip.height = rh;
  const fg = flip.getContext("2d");
  fg.translate(0, rh);
  fg.scale(1, -1);
  fg.drawImage(bakedHills, 0, 0, rw, rh);

  const out = document.createElement("canvas");
  out.width = rw;
  out.height = rh;
  const og = out.getContext("2d");
  for (let y = 0; y < rh; y++) {
    const t = y / rh;
    const dx = Math.sin(y * 0.55) * (1.2 + t * 2.6);
    og.globalAlpha = Math.max(0, (1 - t) * 0.85);
    og.drawImage(flip, 0, y, rw, 1, dx, y, rw, 1);
  }
  og.globalAlpha = 1;
  return out;
}

// 湖中岛屿同源冷青水波倒影预烘焙（垂直翻转 + 轻柔水平波纹 + 渐隐融入湖蓝，彻底替代贴纸硬底边）
function bakeIsletReflection(bakedIslet) {
  const rw = Math.min(260, Math.round(bakedIslet.width * 0.55));
  const rh = Math.max(24, Math.round((bakedIslet.height * rw) / Math.max(1, bakedIslet.width) * 0.52));
  const flip = document.createElement("canvas");
  flip.width = rw;
  flip.height = rh;
  const fg = flip.getContext("2d");
  fg.translate(0, rh);
  fg.scale(1, -1);
  // 取岛屿下半部及主体绿冠翻转压扁成水影
  fg.drawImage(bakedIslet, 0, 0, bakedIslet.width, bakedIslet.height, 0, 0, rw, rh);
  fg.globalCompositeOperation = "source-atop";
  fg.fillStyle = "rgba(42, 108, 146, 0.34)";
  fg.fillRect(0, 0, rw, rh);
  fg.globalCompositeOperation = "source-over";

  const out = document.createElement("canvas");
  out.width = rw;
  out.height = rh;
  const og = out.getContext("2d");
  for (let y = 0; y < rh; y++) {
    const t = y / Math.max(1, rh - 1);
    const dx = Math.sin(y * 0.85) * (0.9 + t * 2.4) + Math.cos(y * 0.42) * 0.6;
    og.globalAlpha = Math.max(0, Math.pow(1 - t, 1.35) * 0.78);
    og.drawImage(flip, 0, y, rw, 1, dx, y, rw, 1);
  }
  og.globalAlpha = 1;
  return out;
}

// 白堤整堤与垂柳逐列贴水线同源水波倒影预烘焙（按原图斜向水线逐列向下翻转 + 冷青水波 + 贴岸暗影，经同一 proj 矩阵零误差贴合）
function bakeCausewayReflection(baked, spec, worldLight) {
  const origW = baked.width;
  const origH = baked.height;
  const rw = Math.min(800, Math.max(320, Math.round(origW * 0.25)));
  const scale = rw / Math.max(1, origW);
  const sh = Math.max(48, Math.round(origH * scale));

  // 1. 将已着色白堤缩到离屏采样画布，读取像素
  const srcC = document.createElement("canvas");
  srcC.width = rw;
  srcC.height = sh;
  const sctx = srcC.getContext("2d", { willReadFrequently: true });
  sctx.drawImage(baked, 0, 0, rw, sh);
  const srcImg = sctx.getImageData(0, 0, rw, sh);
  const sd = srcImg.data;

  // 2. 逐列扫描堤身最底端实心水线接触 Y（带左右 contacts 兜底与锦带桥拱洞桥墩水线拉平）
  const [cL, cR] = spec.contacts || [origH - 12, origH - 12];
  const rawWater = new Float32Array(rw);
  const archX = (spec.bridgeArchX || 0) * scale;
  const archSpan = 88 * scale;
  const archWaterY = (spec.bridgeArchWaterY || cR) * scale;

  for (let x = 0; x < rw; x++) {
    const linY = (cL + ((cR - cL) * x) / Math.max(1, rw - 1)) * scale;
    let bot = -1;
    for (let y = sh - 1; y >= 0; y--) {
      if (sd[(y * rw + x) * 4 + 3] > 96) {
        bot = y;
        break;
      }
    }
    rawWater[x] = bot >= 0 ? bot : linY;
  }

  // 锦带桥单孔拱洞区域：水线压平到拱脚水面，让拱桥洞翻下来自然合成完整拱洞水影
  if (archX > 0) {
    const x0 = Math.max(0, Math.floor(archX - archSpan));
    const x1 = Math.min(rw - 1, Math.ceil(archX + archSpan));
    for (let x = x0; x <= x1; x++) {
      const dist = Math.abs(x - archX) / Math.max(1, archSpan);
      const blend = Math.max(0, 1 - dist * dist);
      rawWater[x] = rawWater[x] * (1 - blend) + Math.max(rawWater[x], archWaterY) * blend;
    }
  }

  // 轻度滑动平滑水线，避免单像素抖动
  const waterLine = new Float32Array(rw);
  for (let x = 0; x < rw; x++) {
    let sum = 0;
    let cnt = 0;
    for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < rw) {
        sum += rawWater[nx];
        cnt++;
      }
    }
    waterLine[x] = sum / cnt;
  }

  // 3. 向下逐列翻转压扁（0.50 倍纵高）+ 水平细水波偏移 + 随昼夜调入冷青/深靛水色 + 贴岸暗影
  const autumn = worldState.season==="ginkgo";
  const reflScale = autumn ? .66 : .52;
  const padBottom = Math.ceil(sh * reflScale) + 8;
  const outH = sh + padBottom;
  const outC = document.createElement("canvas");
  outC.width = rw;
  outC.height = outH;
  const octx = outC.getContext("2d");
  const outImg = octx.createImageData(rw, outH);
  const od = outImg.data;

  const night = worldLight ? worldLight.night || 0 : 0;
  const dusk = worldLight ? worldLight.duskWeight || worldLight.dusk || 0 : 0;
  const mute = worldLight ? worldLight.weatherMute || 0 : 0;
  const wet = worldLight ? worldLight.wetness || 0 : 0;
  const rainK = Math.min(1, mute * 1.45) * (1 - night * 0.7);
  // 水波染色基色：晴天清透冷青、黄昏暮蓝灰、雨雾低饱和冷蓝灰、夜晚深海靛
  const clearR = 38 * (1 - night) * (1 - dusk * 0.5) + 56 * dusk * (1 - night) + 12 * night;
  const clearG = 106 * (1 - night) * (1 - dusk * 0.5) + 78 * dusk * (1 - night) + 24 * night;
  const clearB = 144 * (1 - night) * (1 - dusk * 0.5) + 104 * dusk * (1 - night) + 48 * night;
  const tintR = clearR * (1 - rainK) + 84 * rainK;
  const tintG = clearG * (1 - rainK) + 102 * rainK;
  const tintB = clearB * (1 - rainK) + 120 * rainK;
  const tintMix = 0.34 + rainK * 0.24;

  // 贴水线接触暗影基色（晴天冷青、雨天冷蓝灰，让石堤自然“坐”进雨湖里）
  const cSeatR = 26 * (1 - night) + 8 * night;
  const cSeatG = 78 * (1 - night) + 16 * night;
  const cSeatB = 110 * (1 - night) + 34 * night;
  const seatR = cSeatR * (1 - rainK) + 56 * rainK;
  const seatG = cSeatG * (1 - rainK) + 72 * rainK;
  const seatB = cSeatB * (1 - rainK) + 88 * rainK;
  // 雨点打碎水面：雨天倒影更轻柔、略缩短衰减
  const rainAlphaMul = 1 - wet * 0.42;

  for (let x = 0; x < rw; x++) {
    const wy = waterLine[x];
    const wyInt = Math.round(wy);
    // 左近岸垂柳高、右远岸矮：自动按该列水线高度决定倒影最大纵深
    const maxRefl = Math.max(8, Math.min(padBottom - 2, Math.round(wy * reflScale)));

    for (let dy = 0; dy < maxRefl; dy++) {
      const dstY = wyInt + dy;
      if (dstY < 0 || dstY >= outH) continue;

      const t = dy / Math.max(1, maxRefl - 1);
      const rel=x/rw;
      const foliage=autumn && Math.abs(x-archX)>archSpan;
      // 保留锦带桥的拱洞。柳影贴着水线遮住细碎的天空空隙，上部枝叶向下舒展。
      const step=foliage ? Math.min((dy+.5)*1.51+1.4,Math.max(3,33-23*rel)) : (dy+.5)/reflScale;
      const srcYf=wy-step;
      if (srcYf < 0 || srcYf >= sh - 1) continue;

      // 细微水平水波纹扰动（雨天微幅加大碎波拉散感）
      const waveAmp = 1 + wet * 0.55;
      const waveDx =
        (Math.sin(dy * 0.95 + x * 0.042) * (0.65 + t * 2.15) +
          Math.cos(dy * 0.52 - x * 0.025) * 0.45) *
        waveAmp;
      const srcX = Math.max(0, Math.min(rw - 1, Math.round(x + waveDx)));
      const srcY = Math.max(0, Math.min(sh - 1, Math.round(srcYf)));

      const si = (srcY * rw + srcX) * 4;
      const sa = sd[si + 3];
      if (sa < 14) continue;

      // 水平碎水波微弱明暗条纹 + 纵向自然衰减（雨天同步柔和减弱）
      const rippleBand = 0.86 + 0.14 * Math.sin(dy * 1.55 + x * 0.038);
      const fade = Math.pow(1 - t, (autumn ? .82 : 1.24) + wet * 0.35) * (autumn ? 1.17 : .94) * rippleBand * rainAlphaMul;

      // 贴水 3px 内混入一点柔和接触暗影托底，缝合石堤与湖水
      const seatK = dy < 3.5 ? (1 - dy / 3.5) * (0.3 + rainK * 0.16) : 0;
      const baseR = sd[si] * (1 - tintMix) + tintR * tintMix;
      const baseG = sd[si + 1] * (1 - tintMix) + tintG * tintMix;
      const baseB = sd[si + 2] * (1 - tintMix) + tintB * tintMix;

      const fr = baseR * (1 - seatK) + seatR * seatK + (foliage ? Math.max(0,sd[si]-118)*.25 : 0);
      const fg = baseG * (1 - seatK) + seatG * seatK;
      const fb = baseB * (1 - seatK) + seatB * seatK;
      const reach=foliage ? Math.max(0,Math.min(1,(31-20*rel-dy)/7)) : 1;
      const fa=Math.min(255,Math.round(sa*fade*reach));

      const di = (dstY * rw + x) * 4;
      od[di] = Math.max(0, Math.min(255, Math.round(fr)));
      od[di + 1] = Math.max(0, Math.min(255, Math.round(fg)));
      od[di + 2] = Math.max(0, Math.min(255, Math.round(fb)));
      od[di + 3] = fa;
    }
  }

  octx.putImageData(outImg, 0, 0);
  // 仅柔化倒影，保留堤岸和桥洞边缘。
  const softened=document.createElement("canvas");
  softened.width=rw;softened.height=outH;
  const sg=softened.getContext("2d");
  sg.filter=autumn?"blur(.89px)":"blur(1.45px)";sg.drawImage(outC,0,0);
  octx.clearRect(0,0,rw,outH);octx.drawImage(softened,0,0);
  return {
    canvas: outC,
    origW,
    origH: outH / scale,
  };
}

// 从主角树提取真实树冠像素采样点，让飘落银杏叶/樱瓣从真实树叶处飞出
function extractCrownSpawnUVs(img, cfg) {
  const pts = [];
  try {
    const sw = 64;
    const sh = 96;
    const sc = document.createElement("canvas");
    sc.width = sw;
    sc.height = sh;
    const sctx = sc.getContext("2d");
    sctx.drawImage(img, 0, 0, sw, sh);
    const data = sctx.getImageData(0, 0, sw, sh).data;
    const maxY = Math.floor(sh * cfg.crownBox[3]);
    for (let y = 2; y < maxY; y += 2) {
      for (let x = 2; x < sw - 2; x += 2) {
        const a = data[(y * sw + x) * 4 + 3];
        if (a > 190 && Math.random() < 0.14) {
          pts.push({ u: x / sw, v: y / sh });
        }
      }
    }
  } catch {
    // 忽略跨域/安全限制
  }
  return pts;
}

export const assetStore = {
  scene: {},       // { hills, sudi, isletFar, isletNear, gushan, baidi, beishan }
  hillsReflection: null,
  isletReflections: {},
  baidiReflection: null,
  plate: {
    imgs: { floor: null, planter: null, front: null, catHouse: null },
    baked: { floor: null, planter: null, front: null, catHouse: null },
    ready: false,
    bakedKey: "",
    catHouseBakedKey: "",
    catHouseFailed: false,
  },
  plant: {
    season: "ginkgo",
    assetKey: "ginkgo",
    img: null,
    ready: false,
    bakedTree: null,
    bakedShadow: null,
    bakedKey: "",
    spawnUVs: [],
    rect: { x: 0, y: 0, w: 0, h: 0 },
    planter: null,
  },
  readyVersion: 0,
};

// 初始化加载全部 7 张新 2x 西湖场景图 + 天台底板三件套
export function initCoreAssets(onAnyReady) {
  Object.entries(SCENE_ASSETS).forEach(([key, spec]) => {
    assetStore.scene[key] = {
      spec,
      img: null,
      baked: null,
      patches: [],
      bakedKey: "",
      modular: spec.modular
        ? {
            kind: key,
            baseImg: null,
            willowSprites: [],
            peachSprites: [],
            camphorSprites: [],
            planeSprites: [],
            villaSprites: [],
            ready: false,
            composedSeason: "",
            composedCanvas: null,
            swayRawPatches: [],
          }
        : null,
    };
    // 若该图层启用了模块化三层合成（白堤或北山街），直接加载三层新素材，不再预加载旧整图（消除刷新首帧旧素材一闪而过，并节省带宽）
    if (spec.modular && key === "baidi") {
      const m = spec.modular;
      Promise.all([
        loadImageWithFallback(m.baseSrc, m.baseFallbackSrc),
        loadImageWithFallback(m.willowsSrc, m.willowsFallbackSrc),
        loadImageWithFallback(m.peachesSrc, m.peachesFallbackSrc),
      ]).then(([baseImg, willowsImg, peachesImg]) => {
        if (!baseImg || !willowsImg || !peachesImg) {
          if (spec.src) {
            loadImageWithFallback(spec.src, spec.fallbackSrc).then((img) => {
              if (!img) return;
              assetStore.scene[key].img = img;
              assetStore.scene[key].bakedKey = "";
              assetStore.readyVersion++;
              if (onAnyReady) onAnyReady(key);
            });
          }
          return;
        }
        const mod = assetStore.scene[key].modular;
        mod.baseImg = baseImg;
        mod.willowSprites = extractHorizontalSprites(willowsImg);
        mod.peachSprites = extractHorizontalSprites(peachesImg);
        mod.ready = mod.willowSprites.length > 0 && mod.peachSprites.length > 0;
        mod.composedSeason = "";
        mod.composedCanvas = null;
        if (mod.ready) {
          assetStore.scene[key].bakedKey = "";
          assetStore.readyVersion++;
          if (onAnyReady) onAnyReady(key);
        }
      });
    } else if (spec.modular && key === "beishan") {
      const m = spec.modular;
      Promise.all([
        loadImageWithFallback(m.camphorSrc, m.camphorFallbackSrc),
        loadImageWithFallback(m.planeSrc, m.planeFallbackSrc),
        loadImageWithFallback(m.villasSrc, m.villasFallbackSrc),
      ]).then(([camphorImg, planeImg, villasImg]) => {
        if (!camphorImg || !planeImg || !villasImg) {
          if (spec.src) {
            loadImageWithFallback(spec.src, spec.fallbackSrc).then((img) => {
              if (!img) return;
              assetStore.scene[key].img = img;
              assetStore.scene[key].bakedKey = "";
              assetStore.readyVersion++;
              if (onAnyReady) onAnyReady(key);
            });
          }
          return;
        }
        const mod = assetStore.scene[key].modular;
        mod.camphorSprites = extractHorizontalSprites(camphorImg);
        mod.planeSprites = extractHorizontalSprites(planeImg);
        mod.villaSprites = extractHorizontalSprites(villasImg);
        mod.ready = mod.camphorSprites.length > 0 && mod.planeSprites.length > 0 && mod.villaSprites.length > 0;
        mod.composedSeason = "";
        mod.composedCanvas = null;
        mod.swayRawPatches = [];
        if (mod.ready) {
          assetStore.scene[key].bakedKey = "";
          assetStore.readyVersion++;
          if (onAnyReady) onAnyReady(key);
        }
      });
    } else {
      loadImageWithFallback(spec.src, spec.fallbackSrc).then((img) => {
        if (!img) return;
        assetStore.scene[key].img = img;
        assetStore.scene[key].bakedKey = "";
        assetStore.readyVersion++;
        if (onAnyReady) onAnyReady(key);
      });
    }
  });

  // 仅加载实际渲染使用的天台底板 floor + 手绘水粉猫屋（移除未调用的 planter/front 冗余加载与重烘）
  loadImageWithFallback(PLATE_ASSETS.floor).then((floor) => {
    if (floor) {
      assetStore.plate.imgs.floor = floor;
      assetStore.plate.ready = true;
      assetStore.plate.bakedKey = "";
      assetStore.readyVersion++;
      if (onAnyReady) onAnyReady("plate");
    }
  });
  if (PLATE_ASSETS.catHouse) {
    loadImageWithFallback(PLATE_ASSETS.catHouse, PLATE_ASSETS.catHouseFallback).then((catHouse) => {
      if (catHouse) {
        assetStore.plate.imgs.catHouse = catHouse;
        assetStore.plate.catHouseBakedKey = "";
        assetStore.plate.catHouseFailed = false;
        assetStore.readyVersion++;
        if (onAnyReady) onAnyReady("catHouse");
      } else {
        assetStore.plate.catHouseFailed = true;
      }
    });
  }
}

// 加载季节主角树（默认秋日双干金黄银杏）
export function loadPlantAsset(season, onReady) {
  const cfg = PLANTS[season] || PLANTS.ginkgo;
  assetStore.plant.season = season;
  loadImageWithFallback(cfg.src, cfg.fallbackSrc || GINKGO_IMAGE).then((img) => {
    const finalImg = img;
    if (!finalImg) {
      loadImageWithFallback(GINKGO_BACKUP).then((bImg) => {
        if (!bImg) return;
        assetStore.plant.img = bImg;
        assetStore.plant.assetKey = "ginkgo";
        assetStore.plant.ready = true;
        assetStore.plant.bakedKey = "";
        assetStore.plant.spawnUVs = extractCrownSpawnUVs(bImg, PLANTS.ginkgo);
        assetStore.readyVersion++;
        if (onReady) onReady();
      });
      return;
    }
    assetStore.plant.img = finalImg;
    assetStore.plant.assetKey = finalImg.src.includes("ginkgo") ? "ginkgo" : season;
    assetStore.plant.ready = true;
    assetStore.plant.bakedKey = "";
    assetStore.plant.spawnUVs = extractCrownSpawnUVs(finalImg, cfg);
    assetStore.readyVersion++;
    if (onReady) onReady();
  });
}

// 按需离屏烘焙所有位图图层（首次冷启动立即同步完成，后续光照变化分帧渐进重烘 maxJobs=1，彻底消除单帧 CPU 尖峰）
export function syncBakedAssets(worldLight, opts = {}) {
  const key = worldLight.cacheKey;
  const maxJobs = opts.maxJobs ?? 1;
  let jobsDone = 0;
  let farDirty = false;
  let midDirty = false;
  let plateDirty = false;
  let plantDirty = false;
  let pending = false;

  const reflections=reflectionPass(worldState.scrubbing,assetStore);
  const canRun = (isCold) => isCold || jobsDone < maxJobs;

  // 1. 西湖 7 层场景统一按 depth & worldLight 着色（原地复用 baked 画布，零 5K 内存垃圾）
  const activeSeason = worldState.season || "ginkgo";
  Object.entries(assetStore.scene).forEach(([name, entry]) => {
    const useModular = Boolean(entry.modular && entry.modular.ready);
    const autumnSudi=name==="sudi" && activeSeason==="ginkgo";
    const sunKey=(name==="baidi" || autumnSudi || (name==="hills" && activeSeason==="ginkgo"))?solarKey(worldLight):"";
    const isAutumnIsland = (name==="gushan" || Object.hasOwn(frames,name)) && activeSeason==="ginkgo";
    const preview=activeSeason==="ginkgo" && reflections.preview(name);
    const mirror=(render,near)=>reflections.paint(name,worldLight,preview,render,entry.baked,near);
    const targetKey = (preview?"moving:":"") + ( (name==="hills" || useModular || isAutumnIsland || autumnSudi) ? `${key}_${activeSeason}${sunKey}` : key);
    if ((!useModular && !isAutumnIsland && !autumnSudi && !entry.img) || entry.bakedKey === targetKey) return;
    const isCold = !entry.baked;
    if (!canRun(isCold)) {
      pending = true;
      return;
    }
    let source = entry.img;
    if (useModular) {
      if (!entry.modular.composedCanvas || entry.modular.composedSeason !== activeSeason || (name==='baidi' && sunKey!==entry.modular.sunKey)) {
        if (name === "baidi") {
          entry.modular.sunKey=sunKey;
          entry.modular.composedCanvas=composeBank(entry.modular,entry.spec,activeSeason,worldLight,()=>composeModularBaidi(entry.modular,entry.spec,activeSeason));
        } else if (name === "beishan") {
          const res = composeModularBeishan(entry.modular, entry.spec, activeSeason);
          entry.modular.composedCanvas = res.canvas;
          entry.modular.swayRawPatches = res.swayRawPatches;
        }
        entry.modular.composedSeason = activeSeason;
      }
      source = entry.modular.composedCanvas;
    }
    if(name==="hills" && activeSeason==="ginkgo"){
      bakeLandscape(entry,worldLight,gradeLayer);
    }else if(autumnSudi){
      bakeSudi(entry,worldLight,gradeLayer,mirror);
    }else if(isAutumnIsland && name!=="gushan"){
      // 远岛比湖心亭更淡，沿用当时的天光和雾色，倒影从调色后的岛身取样。
      const far=name==="isletFar";
      const spec={...entry.spec,crop:null,depth:far ? .87 : .72,
        calibration:{exposure:1,contrast:far ? .94 : .97,saturation:far ? .92 : .96},
        edgeBlend:{featherPx:1.3,lightWrapPx:2,lightWrapAlpha:.08}};
      entry.baked=gradeLayer(islet(name),spec,worldLight,entry.baked);
    }else if(isAutumnIsland){
      const spec={...entry.spec,crop:null,edgeBlend:{featherPx:1.65,lightWrapPx:3.5,lightWrapAlpha:.14}};
      entry.baked=gradeLayer(autumnIsland(),spec,worldLight,entry.baked);
      assetStore.isletReflections.gushan=mirror(()=>reflectIsland(entry.baked));
    }else{
      if(name==="sudi")delete entry.autumn;
      if(name==="gushan")delete assetStore.isletReflections.gushan;
      entry.baked=gradeLayer(source,entry.spec,worldLight,entry.baked);
    }
    // 模块化北山街：使用真正独立的近坡树梢精灵做同步光照与雪帽烘焙，彻底 0 重影且雪天不秃顶
    if (useModular && name === "beishan" && entry.modular.swayRawPatches.length) {
      const patchSpec = {
        depth: entry.spec.depth,
        backlitWeight: entry.spec.backlitWeight,
        calibration: entry.spec.calibration,
        edgeBlend: { featherPx: 2.2, lightWrapPx: 4.5, lightWrapAlpha: 0.22 },
        snowFX: { maxDim: 256, topReach: 11, outerStrength: 0.96, innerStrength: 0.56, innerLumMin: 0.44, cutLo: 0.22, cutHi: 0.40, maxAlpha: 0.78, contactShadow: 0.24, maxV: 0.76, blurPx: 0.5 },
      };
      entry.patches = entry.modular.swayRawPatches.map((item) => ({
        x: item.x,
        y: item.y,
        patch: gradeLayer(item.rawCanvas, patchSpec, worldLight),
      }));
    } else if (entry.spec.foliage && entry.spec.foliage.length && name !== "baidi") {
      entry.patches = bakeWindPatches(entry.baked, entry.spec);
    } else {
      entry.patches = [];
    }
    if (name === "hills") {
      assetStore.hillsReflection = activeSeason==="ginkgo" ? mirror(()=>reflectBank(entry.baked)) : bakeHillsReflection(entry.baked);
      farDirty = true;
    } else if (name === "isletFar" || name === "isletNear") {
      assetStore.isletReflections[name] = isAutumnIsland ? mirror(()=>lakeMirror(name,entry.baked)) : bakeIsletReflection(entry.baked);
      midDirty = true;
    } else if (name === "baidi") {
      // 雨/雾/雪天给白堤临水石驳岸最底沿叠一层极柔和的湿石冷灰过渡带（避开锦带桥拱洞），消除浅色硬直边贴在暗湖上的割裂感
      if (worldLight.wetness > 0.08 && entry.spec.contacts) {
        const bw = entry.baked.width;
        const bh = entry.baked.height;
        const [yL, yR] = entry.spec.contacts;
        const bg = entry.baked.getContext("2d");
        const wetAlpha = Math.min(0.46, worldLight.wetness * 0.58 * (1 - worldLight.night * 0.45));
        const wetCol = worldLight.night > 0.45 ? "24, 36, 56" : "68, 86, 106";
        bg.save();
        bg.globalCompositeOperation = "source-atop";
        // 沿石堤真实底边（避开锦带桥拱心 x=2985..3145）轻刷一层湿润石基柔暗边
        const edgeY = (x) => (entry.spec.edgeLine ? baidiEdgeYAt(entry.spec, x) + 1 : yL + ((yR - yL) * x) / bw);
        const drawWetSeg = (x0, x1) => {
          const yy0 = edgeY(x0);
          const yy1 = edgeY(x1);
          const thick = 9;
          const nx = -(yy1 - yy0);
          const ny = x1 - x0;
          const nLen = Math.hypot(nx, ny) || 1;
          const ux = (nx / nLen) * thick;
          const uy = (ny / nLen) * thick;
          const mx = (x0 + x1) * 0.5;
          const my = (yy0 + yy1) * 0.5;
          const grad = bg.createLinearGradient(mx - ux, my - uy, mx + ux * 0.35, my + uy * 0.35);
          grad.addColorStop(0, `rgba(${wetCol}, 0)`);
          grad.addColorStop(0.55, `rgba(${wetCol}, ${(wetAlpha * 0.55).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${wetCol}, ${wetAlpha.toFixed(3)})`);
          bg.fillStyle = grad;
          bg.beginPath();
          bg.moveTo(x0 - ux, yy0 - uy);
          bg.lineTo(x1 - ux, yy1 - uy);
          bg.lineTo(x1 + ux * 0.5, yy1 + uy * 0.5);
          bg.lineTo(x0 + ux * 0.5, yy0 + uy * 0.5);
          bg.closePath();
          bg.fill();
        };
        const drawWetEdge = (a, b) => {
          for (let x = a; x < b; x += 48) drawWetSeg(x, Math.min(b, x + 48));
        };
        drawWetEdge(0, 2985);
        drawWetEdge(3145, bw);
        bg.restore();
      }
      assetStore.baidiReflection = mirror(()=>bakeCausewayReflection(entry.baked, entry.spec, worldLight));
      midDirty = true;
    } else {
      midDirty = true;
    }
    entry.bakedKey = targetKey;
    if (!isCold) jobsDone++;
  });

  // 2. 天台底板 + 手绘水粉猫屋（统一接入 #4 昼夜晴雨雪光照引擎，原地复用画布）
  if (assetStore.plate.ready && assetStore.plate.imgs.floor && assetStore.plate.bakedKey !== key) {
    const isCold = !assetStore.plate.baked.floor;
    if (!canRun(isCold)) {
      pending = true;
    } else {
      assetStore.plate.baked.floor = gradeLayer(assetStore.plate.imgs.floor, PLATE_ASSETS, worldLight, assetStore.plate.baked.floor);
      assetStore.plate.bakedKey = key;
      plateDirty = true;
      if (!isCold) jobsDone++;
    }
  }
  if (assetStore.plate.imgs.catHouse && assetStore.plate.catHouseBakedKey !== key) {
    const isCold = !assetStore.plate.baked.catHouse;
    if (!canRun(isCold)) {
      pending = true;
    } else {
      const catHouseSpec = {
        depth: 0.0,
        backlitWeight: 0.24,
        calibration: { exposure: 0.96, contrast: 1.0, saturation: 0.94 },
        snowFX: { maxDim: 512, topReach: 10, outerStrength: 0.90, innerStrength: 0.20, innerLumMin: 0.72, cutLo: 0.28, cutHi: 0.46, maxAlpha: 0.74, contactShadow: 0.24, maxV: 0.45, blurPx: 0.5 },
      };
      assetStore.plate.baked.catHouse = gradeLayer(assetStore.plate.imgs.catHouse, catHouseSpec, worldLight, assetStore.plate.baked.catHouse);
      assetStore.plate.catHouseBakedKey = key;
      plateDirty = true;
      if (!isCold) jobsDone++;
    }
  }

  // 3. 主角双干银杏 + 柔化冷蓝树影贴图（原地复用画布）
  const p = assetStore.plant;
  const pKey = `${p.assetKey}_${key}_${barkKey(worldLight)}`;
  if (p.ready && p.img && p.bakedKey !== pKey) {
    const isCold = !p.bakedTree;
    if (!canRun(isCold)) {
      pending = true;
    } else {
      p.bakedTree = paintTree(
        p.img,
        {
          depth: 0.0,
          backlitWeight: 0.42,
          // 银杏原图高光与饱和度略偏荧光（P90 0.89），微收至与母版一致的温润水粉金黄，仍稳居全画面最亮 C 位
          calibration: { exposure: 0.97, contrast: 0.98, saturation: 0.88 },
          // 跟着阴雨雾雪与日出前的天光一起变，不再像贴上去的晴天图
          nearWeather: { shade: 1, fog: 0.7 },
          edgeBlend: { featherPx: 2.1, lightWrapPx: 4.8, lightWrapAlpha: 0.24, keepBottomHard: true, hardBottomFrac: 0.88 },
          // 杭州初冬「金黄银杏顶薄雪」：仅朝天叶团顶面 + 内部受光亮叶簇上缘落利落水粉小雪帽，带 1-2px 接触冷影，绝不四周描模糊白边
          snowFX: {
            maxDim: 560,
            topReach: 6,
            outerStrength: 0.96,
            innerStrength: 0.72,
            innerLumMin: 0.68,
            cutLo: 0.28,
            cutHi: 0.46,
            maxAlpha: 0.82,
            contactShadow: 0.26,
            maxV: 0.70,
            skipTrunk: true,
            blurPx: 0.65,
          },
        },
        worldLight,
        p.bakedTree
      );

      // 预烘焙柔和树影贴图（1/4 缩小天然柔化，运行时零 blur 开销，原地复用画布）
      const sw = Math.max(96, Math.round(p.img.naturalWidth * 0.28));
      const sh = Math.max(96, Math.round(p.img.naturalHeight * 0.28));
      let sc = p.bakedShadow;
      if (!sc || sc.width !== sw || sc.height !== sh) {
        sc = document.createElement("canvas");
        sc.width = sw;
        sc.height = sh;
      }
      const sctx = sc.getContext("2d");
      sctx.globalCompositeOperation = "source-over";
      sctx.clearRect(0, 0, sw, sh);
      sctx.drawImage(p.img, 0, 0, sw, sh);
      sctx.globalCompositeOperation = "source-in";
      // 清朗冷蓝树影（夜晚压沉为深靛蓝）
      sctx.fillStyle = worldLight.night > 0.5 ? "rgba(12, 22, 46, 0.88)" : "rgba(62, 98, 152, 0.86)";
      sctx.fillRect(0, 0, sw, sh);
      sctx.globalCompositeOperation = "source-over";
      p.bakedShadow = sc;
      p.bakedKey = pKey;
      p.screenTreeKey = "";
      plantDirty = true;
      if (!isCold) jobsDone++;
    }
  }

  return { farDirty, midDirty, plateDirty, plantDirty, pending:pending||reflections.pending };
}
