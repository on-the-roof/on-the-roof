// #4 连续世界光照与景深空气透视引擎
// 所有位图图层（远山、湖岛两堤、北山街、银杏、天台底板）与程序绘制元素（护栏、小猫、船、行人）共享此唯一光照输出

import { PLANTS } from "./config.js";
import { computeAstro, worldState } from "./world-state.js";

// 按太阳高度角连续插值的物理天空色盘（对齐图 1 清朗蔚蓝与杭州四季真实光影）
const ALT_PALETTES = [
  { alt: -18, z: [0.04, 0.08, 0.18], m: [0.08, 0.14, 0.28], hor: [0.14, 0.22, 0.38], cl: [0.38, 0.46, 0.62], cs: [0.12, 0.18, 0.32], sun: [0.65, 0.78, 1.00], sunI: 0.08, night: 1.00 },
  { alt: -7,  z: [0.09, 0.16, 0.36], m: [0.18, 0.27, 0.52], hor: [0.46, 0.42, 0.58], cl: [0.68, 0.64, 0.78], cs: [0.24, 0.28, 0.46], sun: [0.95, 0.74, 0.62], sunI: 0.28, night: 0.72 },
  { alt: -1,  z: [0.16, 0.30, 0.60], m: [0.44, 0.46, 0.70], hor: [0.98, 0.64, 0.46], cl: [1.00, 0.84, 0.68], cs: [0.52, 0.44, 0.58], sun: [1.00, 0.64, 0.36], sunI: 1.05, night: 0.22 },
  { alt: 6,   z: [0.16, 0.46, 0.86], m: [0.38, 0.66, 0.94], hor: [0.96, 0.85, 0.72], cl: [1.00, 0.95, 0.88], cs: [0.60, 0.70, 0.84], sun: [1.00, 0.84, 0.58], sunI: 0.96, night: 0.02 },
  { alt: 12,  z: [0.14, 0.50, 0.91], m: [0.32, 0.68, 0.98], hor: [0.76, 0.90, 1.00], cl: [1.00, 0.99, 0.97], cs: [0.68, 0.81, 0.94], sun: [1.00, 0.94, 0.82], sunI: 0.88, night: 0.00 },
  { alt: 18,  z: [0.11, 0.48, 0.92], m: [0.27, 0.66, 0.98], hor: [0.70, 0.88, 1.00], cl: [1.00, 0.99, 0.98], cs: [0.68, 0.81, 0.95], sun: [1.00, 0.96, 0.87], sunI: 0.84, night: 0.00 },
  { alt: 45,  z: [0.09, 0.45, 0.92], m: [0.23, 0.63, 0.98], hor: [0.66, 0.87, 1.00], cl: [1.00, 1.00, 0.98], cs: [0.66, 0.80, 0.95], sun: [1.00, 0.98, 0.92], sunI: 0.78, night: 0.00 },
];

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function smooth01(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

const colCache = {};
export function parseCol(s) {
  if (Array.isArray(s)) return s.length >= 4 ? s : [s[0], s[1], s[2], 1];
  if (colCache[s]) return colCache[s];
  let c;
  if (s[0] === "#") {
    const n = parseInt(s.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  } else {
    const m = s.match(/[\d.]+/g).map(Number);
    c = [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  }
  colCache[s] = c;
  return c;
}

export function colStr(c, alphaMul = 1) {
  const a = (c[3] == null ? 1 : c[3]) * alphaMul;
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${clamp01(a).toFixed(3)})`;
}

export function mixWeighted(cols, ws) {
  const out = [0, 0, 0, 0];
  for (let i = 0; i < cols.length; i++) {
    if (!ws[i]) continue;
    const p = parseCol(cols[i]);
    out[0] += p[0] * ws[i];
    out[1] += p[1] * ws[i];
    out[2] += p[2] * ws[i];
    out[3] += p[3] * ws[i];
  }
  return out;
}

export function themeMix(theme, day, dusk, night) {
  return mixWeighted([day, dusk, night], [theme.w.day, theme.w.dusk, theme.w.night]);
}

export function hazeToward(c, sky, k) {
  const hr = sky.hor[0] * 255;
  const hg = sky.hor[1] * 255;
  const hb = sky.hor[2] * 255;
  return [c[0] + (hr - c[0]) * k, c[1] + (hg - c[1]) * k, c[2] + (hb - c[2]) * k, c[3]];
}

// 1. 采样当前物理天空色盘
export function sampleSkyColors(cam, state = worldState) {
  const astro = computeAstro(state.hour, cam);
  const alt = astro.altDeg;
  let a = ALT_PALETTES[0];
  let b = ALT_PALETTES[ALT_PALETTES.length - 1];
  for (let i = 0; i < ALT_PALETTES.length - 1; i++) {
    if (alt >= ALT_PALETTES[i].alt && alt <= ALT_PALETTES[i + 1].alt) {
      a = ALT_PALETTES[i];
      b = ALT_PALETTES[i + 1];
      break;
    }
  }
  const t = b.alt === a.alt ? 0 : clamp01((alt - a.alt) / (b.alt - a.alt));
  let z = lerp3(a.z, b.z, t);
  let m = lerp3(a.m, b.m, t);
  let hor = lerp3(a.hor, b.hor, t);
  let cl = lerp3(a.cl, b.cl, t);
  let cs = lerp3(a.cs, b.cs, t);
  const sun = lerp3(a.sun, b.sun, t);
  let sunI = lerp(a.sunI, b.sunI, t);
  const night = lerp(a.night, b.night, t);

  const isSnow = state.weather === "snow";
  const rainMix =
    state.weather === "rain"
      ? 0.58
      : state.weather === "fog"
        ? 0.44
        : isSnow
          ? 0.46
          : state.weather === "cloudy"
            ? 0.22
            : 0.0;
  const lowCloudTint = Math.min(0.24, state.cloudLow * 0.26);
  const muteMix = Math.min(0.70, rainMix + lowCloudTint * 0.45);
  // 下雪天云雾呈清透江南奶银青灰（比雨天更清冽柔白，不发脏暗）
  const slate = isSnow
    ? [0.60 * (1 - night * 0.72), 0.65 * (1 - night * 0.70), 0.73 * (1 - night * 0.64)]
    : [0.48 * (1 - night * 0.72), 0.54 * (1 - night * 0.70), 0.62 * (1 - night * 0.65)];

  const horLift = 1 - night * 0.78;
  z = lerp3(z, slate, muteMix);
  m = lerp3(m, slate, muteMix * 0.90);
  hor = lerp3(
    hor,
    isSnow
      ? [slate[0] + 0.19 * horLift, slate[1] + 0.20 * horLift, slate[2] + 0.20 * horLift]
      : [slate[0] + 0.16 * horLift, slate[1] + 0.17 * horLift, slate[2] + 0.18 * horLift],
    muteMix * (isSnow ? 0.90 : 0.85)
  );
  cl = lerp3(
    cl,
    isSnow
      ? [0.85 * (1 - night * 0.56), 0.88 * (1 - night * 0.55), 0.92 * (1 - night * 0.50)]
      : [0.78 * (1 - night * 0.55), 0.82 * (1 - night * 0.55), 0.87 * (1 - night * 0.5)],
    muteMix * 0.78
  );
  cs = lerp3(
    cs,
    isSnow
      ? [0.48 * (1 - night * 0.58), 0.54 * (1 - night * 0.56), 0.64 * (1 - night * 0.52)]
      : [0.38 * (1 - night * 0.55), 0.44 * (1 - night * 0.55), 0.53 * (1 - night * 0.5)],
    muteMix * 0.8
  );
  sunI *= 1 - muteMix * 0.76;

  const front = Math.max(0, Math.cos((astro.sunDelta * Math.PI) / 180));
  return {
    z,
    m,
    hor,
    cl,
    cs,
    sun,
    sunI: sunI * (0.4 + 0.6 * front),
    rawSunI: sunI,
    night,
    altDeg: astro.altDeg,
    sunAz: astro.sunAz,
    sunDelta: astro.sunDelta,
    sunFront: front,
    sunX: astro.sunX,
    sunY: astro.sunY,
    pagodaX: astro.pagodaX,
    moonPhase: astro.moonPhase,
    moon: astro.moon,
    lampGlow: astro.lampGlow,
  };
}

// 2. #4 核心求解器：连续世界光照数据包（彻底消除 if/else 时段跳变）
export function computeWorldLight(sky, state = worldState) {
  const alt = sky.altDeg;
  const night = clamp01(sky.night);
  const duskWeight = smooth01(-6, 1, alt) * (1 - smooth01(6, 15, alt));
  const dayWeight = clamp01(1 - night - duskWeight * 0.55);

  // 雨分档（rainIntensity：0 毛毛雨小雨 → 1 中雨，大雨暴雨也按 1 封顶）：小雨压暗最轻，是烟雨西湖
  const weatherMute =
    state.weather === "rain"
      ? 0.30 + 0.15 * clamp01(state.rainIntensity ?? 1)
      : state.weather === "fog"
        ? 0.34
        : state.weather === "snow"
          ? 0.28
          : state.weather === "cloudy"
            ? 0.16
            : 0.0;

  // 太阳直射光强度与色温
  const sunStrength = clamp01(smooth01(-1, 14, alt) * (1 - weatherMute * 1.45) * (1 - night));
  const sunColor = sky.sun;

  // 环境光色温：白天纯白微透清蓝、黄昏暮紫暖、深夜深沉夜靛蓝（绝不发灰发白）
  const dayAmb = [1.0, 1.0, 1.0];
  const duskAmb = [0.88, 0.70, 0.74];
  const nightAmb = [0.07, 0.12, 0.25];
  const wetAmb = [0.76 * (1 - night * 0.82), 0.81 * (1 - night * 0.78), 0.88 * (1 - night * 0.70)];
  let ambientColor = lerp3(dayAmb, duskAmb, duskWeight * 0.82);
  ambientColor = lerp3(ambientColor, nightAmb, night);
  ambientColor = lerp3(ambientColor, wetAmb, weatherMute * (1 - night * 0.55));

  // 环境整体曝光（连续曲线：正午 1.02 → 黄昏 0.76 → 蓝调 0.48 → 深夜 0.28）
  const ambientExposure =
    lerp(1.02, 0.76, duskWeight) * (1 - night) +
    lerp(0.48, 0.28, smooth01(0.4, 1.0, night)) * night;

  // 日落正前方逆光系数：天台朝西南，当太阳低至 -2°~12° 且在前方时抬升，压实剪影
  const backlit =
    smooth01(-3, 2, alt) *
    (1 - smooth01(7, 16, alt)) *
    sky.sunFront *
    (1 - weatherMute * 1.2);

  // 空气透视雾色与浓度：直接取地平线天色；杭州下雪天水汽丰沛，补入轻柔雪雾让远山与远湖融出“天水一色”
  const fogColor = sky.hor;
  const baseFog =
    0.04 +
    state.haze * 0.48 +
    (state.weather === "fog" ? 0.22 : state.weather === "snow" ? 0.17 : state.weather === "rain" ? 0.10 : 0);
  const fogDensity = clamp01(baseFog * (1 - night * 0.65));

  // 杭州湿雪：地表自带微潮润反光（wetness ≈ 0.34），积雪以克制的江南薄雪为基准（~0.50）
  // 雪停之后的残雪（断桥残雪）：同一套积雪画法，只是更薄、随时间化掉；下雨时没有
  const snowCover =
    state.weather === "snow"
      ? clamp01(0.48 + Math.min(0.18, (state.snowfall || 0) * 0.08 + (state.snowRecentCm || 0) * 0.012))
      : state.weather === "rain"
        ? 0
        : clamp01(state.snowResidual || 0);
  const wetness =
    state.weather === "rain"
      ? clamp01(0.55 + state.precipitation * 0.12)
      : state.weather === "snow"
        ? 0.34
        : state.weather === "fog"
          ? 0.25
          : 0;

  // 量化缓存键（适度放宽粒度避免 Live 日出/日落每分钟重烘，WebGL 天湖仍保持完全连续过渡）
  const altQ = Math.round(alt * 0.75);
  const hazeQ = Math.round(state.haze * 10);
  const horQ = sky.hor.map((v) => Math.round(v * 12)).join("_");
  const snowQ = Math.round(snowCover * 8);
  const muteQ = Math.round(weatherMute * 20); // 雨的档位变了也要重烘素材
  const cacheKey = `${altQ}_${hazeQ}_${state.weather}_${snowQ}_${horQ}_${muteQ}`;

  return {
    sunColor,
    sunStrength,
    ambientColor,
    clearSky: state.weather === "clear",
    ambientExposure: ambientExposure * (1 - weatherMute * (state.weather === "snow" ? 0.12 : 0.18)),
    backlit,
    fogColor,
    fogDensity,
    night,
    duskWeight,
    dayWeight,
    weatherMute,
    wetness,
    snowCover,
    cacheKey,
  };
}

// 辅助：折线 Y 插值（用于排除堤面石路及计算北山街灰瓦坡面位置）
function interpPolylineY(pts, x) {
  if (!pts || !pts.length) return null;
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] >= x) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      return x0 === x1 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return last[1];
}

// 江南初雪离屏水粉积雪烘焙（严格遵循高概括哑光水粉铁律：边缘利落、无糊边白雾、只落朝天水平面并带接触微影）
// 1) 树冠/山脊：朝天重力法线过滤 + 陡峭水粉硬边阈值切割 + 1–2px 接触暗影（彻底告别“抠图白边”）
// 2) 北山街 5 栋灰瓦屋顶：直接在 5K 原图 1:1 局部包围盒内做灰瓦色域贴合（零缩放发虚，前面树梢 100% 锐利遮挡在雪前）
function applyGouacheSnow(g, source, sx, sy, sw, sh, spec, worldLight) {
  const fx = spec.snowFX;
  if (!fx || worldLight.snowCover <= 0.05) return;

  const night = worldLight.night;
  const dusk = worldLight.duskWeight;
  const day = clamp01(1 - night - dusk * 0.6);
  const wSum = day + dusk + night || 1;
  // 水粉雪面受光色 & 雪块下沿极细接触冷影色
  const snowRgb = mixWeighted(
    [
      [246, 250, 255],
      [234, 214, 218],
      [98, 118, 154],
    ],
    [day / wSum, dusk / wSum, night / wSum]
  );
  const shadeRgb = mixWeighted(
    [
      [158, 178, 206],
      [154, 134, 152],
      [48, 62, 92],
    ],
    [day / wSum, dusk / wSum, night / wSum]
  );
  const sr = Math.round(snowRgb[0]);
  const sg = Math.round(snowRgb[1]);
  const sb = Math.round(snowRgb[2]);
  const dr = Math.round(shadeRgb[0]);
  const dg = Math.round(shadeRgb[1]);
  const db = Math.round(shadeRgb[2]);
  const coverMul = clamp01(worldLight.snowCover / 0.5);

  // === Part A: 树冠 / 山脊朝天顶面水粉小雪帽 ===
  const outerStr = (fx.outerStrength ?? 0) * coverMul;
  const innerStr = (fx.innerStrength ?? 0) * coverMul;
  if (outerStr > 0.01 || innerStr > 0.01) {
    const maxDim = fx.maxDim || 640;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const mw = Math.max(24, Math.round(sw * scale));
    const mh = Math.max(16, Math.round(sh * scale));

    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = mw;
    sampleCanvas.height = mh;
    const sctx = sampleCanvas.getContext("2d");
    sctx.drawImage(source, sx, sy, sw, sh, 0, 0, mw, mh);

    let srcData;
    try {
      srcData = sctx.getImageData(0, 0, mw, mh).data;
    } catch {
      srcData = null;
    }

    if (srcData) {
      const roadLimit = fx.excludeBelowRoad && spec.road ? new Float32Array(mw) : null;
      if (roadLimit) {
        const roadMargin = fx.roadMarginPx ?? 3.0;
        for (let x = 0; x < mw; x++) {
          const ox = (x / mw) * sw;
          const ry = interpPolylineY(spec.road, ox);
          roadLimit[x] = ry !== null ? (ry / sh) * mh - roadMargin : mh;
        }
      }

      // 第一遍：计算每个像素的“朝天受雪概率场” field ∈ [0, 1]
      const field = new Float32Array(mw * mh);
      const topReach = Math.max(2, Math.round((fx.topReach || 5) * (mh / 160)));
      const maxY = Math.floor(mh * (fx.maxV ?? 1.0));
      const minY = Math.floor(mh * (fx.minV ?? 0.0));
      const innerStep = Math.max(2, Math.round(topReach * 0.72));
      const lumMin = fx.innerLumMin ?? 0.60;

      for (let y = minY; y < maxY; y++) {
        const rowOff = y * mw;
        for (let x = 0; x < mw; x++) {
          if (roadLimit && y >= roadLimit[x]) continue;
          const idx = (rowOff + x) * 4;
          if (srcData[idx + 3] < 160) continue;

          // 要求正下方也是实心物体（排除树底悬垂叶尖，重力下绝不挂雪）
          const by = Math.min(mh - 1, y + Math.max(2, Math.round(topReach * 0.55)));
          if (srcData[(by * mw + x) * 4 + 3] < 150) continue;

          const r = srcData[idx];
          const gr = srcData[idx + 1];
          const b = srcData[idx + 2];
          const lum = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;

          if (fx.skipTrunk) {
            // 仅落在银杏树冠明黄/暖黄叶片上，严格排除树枝与树干
            if (lum < 0.52) continue;
            if (r > gr * 1.14 && gr < 158 && b < 118) continue;
          }

          // 1) 朝天外顶面（要求左右斜上方开阔度足够，严格过滤掉垂直左右侧边轮廓，消除“四周描白边”！）
          let outer = 0;
          if (outerStr > 0.01) {
            let clearD = 0;
            for (let d = 1; d <= topReach; d++) {
              const uy = y - d;
              if (uy < 0 || srcData[(uy * mw + x) * 4 + 3] < 80) {
                clearD = d;
                break;
              }
            }
            if (clearD > 0) {
              // 朝天法线检查：正上方与左/右斜上方必须同样开阔，若是陡峭侧壁则权重迅速归零
              const checkY = Math.max(0, y - clearD - 1);
              const xl = Math.max(0, x - 2);
              const xr = Math.min(mw - 1, x + 2);
              const openL = srcData[(checkY * mw + xl) * 4 + 3] < 100 ? 1 : 0;
              const openR = srcData[(checkY * mw + xr) * 4 + 3] < 100 ? 1 : 0;
              // 左右两侧都有叶片托底，说明这是平缓圆润的树冠顶面而非尖刺侧边
              const baseL = srcData[(Math.min(mh - 1, y + 2) * mw + xl) * 4 + 3] > 140 ? 1 : 0;
              const baseR = srcData[(Math.min(mh - 1, y + 2) * mw + xr) * 4 + 3] > 140 ? 1 : 0;
              const flatTop = (openL + openR) * 0.5 * (0.4 + 0.3 * (baseL + baseR));
              if (flatTop > 0.35) {
                const wave = 0.72 + 0.28 * Math.sin(x * 0.09 + y * 0.03) * Math.cos(x * 0.043 - y * 0.06);
                const t = 1 - (clearD - 1) / topReach;
                outer = t * flatTop * wave;
              }
            }
          }

          // 2) 内部受光亮叶簇顶面（顺着画师原图已画出的最亮朝天高光叶团上缘落雪，天然贴合每团叶子的体积！）
          let inner = 0;
          if (innerStr > 0.01 && y >= innerStep && lum > lumMin) {
            const uIdx = ((y - innerStep) * mw + x) * 4;
            if (srcData[uIdx + 3] > 160) {
              const uLum =
                (0.299 * srcData[uIdx] + 0.587 * srcData[uIdx + 1] + 0.114 * srcData[uIdx + 2]) / 255;
              // 只有在“上方是暗部叶荫、当前突然进入亮面叶团顶沿”的清晰交界处才承雪
              const stepUp = smooth01(0.055, 0.17, lum - uLum);
              const hiLeaf = smooth01(lumMin, lumMin + 0.18, lum);
              const wave = 0.65 + 0.35 * Math.sin(x * 0.085 + y * 0.055 + 1.1);
              inner = stepUp * hiLeaf * wave;
            }
          }

          field[rowOff + x] = Math.max(outer * outerStr, inner * innerStr);
        }
      }

      // 第二遍：3×3 平滑去孤立噪点 → 陡峭水粉阈值硬切（Sharp Gouache Cutout，边缘利落像手绘水粉雪团！）
      // 同时在雪团紧贴正下方 1–2px 压一条极细冷灰接触阴影，让雪真正“坐”在树叶上不再漂浮
      const smooth = new Float32Array(mw * mh);
      for (let y = 1; y < mh - 1; y++) {
        const ro = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const v =
            (field[ro - mw + x - 1] +
              field[ro - mw + x] * 2 +
              field[ro - mw + x + 1] +
              field[ro + x - 1] * 2 +
              field[ro + x] * 4 +
              field[ro + x + 1] * 2 +
              field[ro + mw + x - 1] +
              field[ro + mw + x] * 2 +
              field[ro + mw + x + 1]) /
            16;
          smooth[ro + x] = v;
        }
      }

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = mw;
      maskCanvas.height = mh;
      const mctx = maskCanvas.getContext("2d");
      const maskImg = mctx.createImageData(mw, mh);
      const out = maskImg.data;

      const cutLo = fx.cutLo ?? 0.24;
      const cutHi = fx.cutHi ?? 0.44;
      const peakA = (fx.maxAlpha ?? 0.80) * coverMul;
      const contactA = (fx.contactShadow ?? 0.26) * coverMul;

      for (let y = 1; y < mh - 1; y++) {
        const ro = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const i = ro + x;
          const idx = i * 4;
          if (srcData[idx + 3] < 140) continue;

          const s = smooth[i];
          const cap = smooth01(cutLo, cutHi, s);
          if (cap > 0.02) {
            // 雪块上沿略亮、紧贴下沿微混一点冷蓝雪影，做出厚薄体块感
            const belowCap = smooth01(cutLo, cutHi, smooth[i + mw]);
            const rimCool = (1 - belowCap) * 0.36;
            out[idx] = Math.round(lerp(sr, dr, rimCool));
            out[idx + 1] = Math.round(lerp(sg, dg, rimCool));
            out[idx + 2] = Math.round(lerp(sb, db, rimCool));
            out[idx + 3] = Math.min(255, Math.round(cap * peakA * 255));
          } else if (contactA > 0.01 && y >= 2) {
            // 接触投影：紧贴雪团下沿 1–2px 压出极淡冷蓝投影，把雪稳稳钉在叶片上
            const above1 = smooth01(cutLo, cutHi, smooth[i - mw]);
            const above2 = smooth01(cutLo, cutHi, smooth[i - mw * 2]);
            const shd = Math.max(above1 * 0.9, above2 * 0.45);
            if (shd > 0.15) {
              out[idx] = dr;
              out[idx + 1] = dg;
              out[idx + 2] = db;
              out[idx + 3] = Math.min(255, Math.round(shd * contactA * 255));
            }
          }
        }
      }

      mctx.putImageData(maskImg, 0, 0);
      g.save();
      g.globalCompositeOperation = "source-atop";
      // 极克制微柔（仅抗锯齿，绝不做大模糊白雾！）
      const blurPx = fx.blurPx ?? 0.6;
      if (blurPx > 0.1) g.filter = `blur(${blurPx.toFixed(2)}px)`;
      g.drawImage(maskCanvas, 0, 0, mw, mh, 0, 0, sw, sh);
      g.filter = "none";
      g.restore();
    }
  }

  // === Part B: 北山街 5 栋民国灰瓦老洋房 —— 5K 原图 1:1 像素级精准灰瓦坡顶薄雪 ===
  // 直接在每栋屋顶 1:1 局部包围盒内操作，瓦脊锐利、瓦纹微透、前方法桐/香樟树梢 100% 物理像素级留在雪前！
  if (fx.beishanRoofs && spec.villas && spec.villas.length) {
    const roofPeak = (fx.roofAlpha ?? 0.80) * coverMul;
    const patchCanvas = document.createElement("canvas");
    const pctx = patchCanvas.getContext("2d");

    spec.villas.forEach((v) => {
      if (!v.roofTop || !v.roofBot) return;
      const xMin = Math.max(0, Math.floor(v.roofTop[0][0]) - 6);
      const xMax = Math.min(sw - 1, Math.ceil(v.roofTop[v.roofTop.length - 1][0]) + 6);
      let yMin = sh;
      let yMax = 0;
      v.roofTop.forEach(([, ry]) => { if (ry < yMin) yMin = ry; });
      v.roofBot.forEach(([, ry]) => { if (ry > yMax) yMax = ry; });
      yMin = Math.max(0, Math.floor(yMin) - 8);
      yMax = Math.min(sh - 1, Math.ceil(yMax) + 6);
      const pw = xMax - xMin + 1;
      const ph = yMax - yMin + 1;
      if (pw <= 4 || ph <= 4) return;

      patchCanvas.width = pw;
      patchCanvas.height = ph;
      pctx.clearRect(0, 0, pw, ph);
      pctx.drawImage(source, sx + xMin, sy + yMin, pw, ph, 0, 0, pw, ph);

      let pData;
      try {
        pData = pctx.getImageData(0, 0, pw, ph).data;
      } catch {
        return;
      }

      const outImg = pctx.createImageData(pw, ph);
      const od = outImg.data;

      for (let lx = 0; lx < pw; lx++) {
        const ox = xMin + lx;
        if (ox < v.roofTop[0][0] - 2 || ox > v.roofTop[v.roofTop.length - 1][0] + 2) continue;
        const topY = interpPolylineY(v.roofTop, ox);
        const botY = interpPolylineY(v.roofBot, ox);
        if (topY === null || botY === null || botY <= topY + 2) continue;

        // 沿瓦檐方向极轻的自然融雪起伏（檐口留青灰湿瓦，不死板一刀切）
        const meltEnd = 0.66 + 0.11 * Math.sin(ox * 0.075) + 0.05 * Math.cos(ox * 0.17);

        for (let ly = 0; ly < ph; ly++) {
          const idx = (ly * pw + lx) * 4;
          if (pData[idx + 3] < 160) continue;

          const r = pData[idx];
          const gr = pData[idx + 1];
          const b = pData[idx + 2];
          const maxC = Math.max(r, gr, b);
          const minC = Math.min(r, gr, b);
          const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
          const lum = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
          const warmDiff = r - b;
          const greenExcess = gr - Math.max(r, b) * 0.96;

          // 精确匹配北山街民国灰瓦像素（冷灰/青灰、低饱和；彻底屏蔽前方暖黄法桐与翠绿香樟，也避开极暗瓦檐投影线）
          const tileMask =
            (1 - smooth01(0.14, 0.28, sat)) *
            (1 - smooth01(10, 32, warmDiff)) *
            (1 - smooth01(4, 16, greenExcess)) *
            smooth01(0.32, 0.48, lum);
          if (tileMask <= 0.04) continue;

          const oy = yMin + ly;
          const t = (oy - topY) / (botY - topY);
          if (t < -0.06 || t > 0.90) continue;

          // 屋脊最上方(t≈0)保留极细瓦脊线条，坡面上半段(t∈[0.04, meltEnd])柔和铺雪，下缘较利落收边露青灰瓦檐
          const topEdge = smooth01(-0.05, 0.06, t);
          const botEdge = 1 - smooth01(meltEnd - 0.12, meltEnd + 0.05, t);
          // 保留原图瓦片明暗起伏（瓦沟处略偏冷影，瓦背略亮）
          const shadeMix = (1 - smooth01(0.52, 0.72, lum)) * 0.34 + smooth01(meltEnd - 0.16, meltEnd, t) * 0.24;
          const a = clamp01(roofPeak * tileMask * topEdge * botEdge);
          if (a > 0.02) {
            od[idx] = Math.round(lerp(sr, dr, shadeMix));
            od[idx + 1] = Math.round(lerp(sg, dg, shadeMix));
            od[idx + 2] = Math.round(lerp(sb, db, shadeMix));
            od[idx + 3] = Math.min(255, Math.round(a * 255));
          }
        }
      }

      pctx.putImageData(outImg, 0, 0);
      g.save();
      g.globalCompositeOperation = "source-atop";
      g.drawImage(patchCanvas, xMin, yMin);
      g.restore();
    });
  }
}

// 原图光照无关几何预处理缓存：每张原图整个生命周期仅算 1 次轮廓羽化 + 岛底柔融 + 1/2 分辨率内轮廓光晕蒙版
// 光照/时间变化重烘时彻底告别 950 万像素 blur 与 GPU→CPU getImageData 同步回读！
const edgePrepCache = new WeakMap();
let wrapScratchCanvas = null;

function getPreparedEdgeAsset(source, sx, sy, sw, sh, eb) {
  if (!eb || typeof eb !== "object") return null;
  const prepKey = `${sx}_${sy}_${sw}_${sh}_${eb.featherPx || 0}_${eb.lightWrapPx || 0}_${eb.bottomShoreFadePx || 0}_${eb.keepBottomHard ? eb.hardBottomFrac ?? 0.65 : 0}_${eb.fullWidthEdges ? 1 : 0}`;
  const cached = edgePrepCache.get(source);
  if (cached && cached.key === prepKey) return cached;

  const hardY = eb.keepBottomHard ? Math.floor(sh * (eb.hardBottomFrac ?? 0.65)) : sh;
  const edgePad = Math.max(8, Math.ceil((eb.lightWrapPx || 4) * 2.2));

  // 1) 一次性裁切 + 羽化 + 岛底柔融，产出可永久复用的 prepped 干净原图
  const prepped = document.createElement("canvas");
  prepped.width = sw;
  prepped.height = sh;
  const pg = prepped.getContext("2d");
  pg.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);

  if (eb.featherPx > 0) {
    const alphaMask = document.createElement("canvas");
    alphaMask.width = sw;
    alphaMask.height = sh;
    const am = alphaMask.getContext("2d", { willReadFrequently: true });
    am.filter = `blur(${eb.featherPx.toFixed(2)}px)`;
    am.drawImage(prepped, 0, 0);
    am.filter = "none";

    try {
      const imgData = am.getImageData(0, 0, sw, sh);
      const d = imgData.data;
      const limitIdx = eb.keepBottomHard && hardY < sh ? hardY * sw * 4 : d.length;
      for (let i = 3; i < limitIdx; i += 4) {
        const a = d[i];
        if (a <= 126) d[i] = 0;
        else if (a < 252) d[i] = Math.min(255, ((a - 126) * 255) / 126);
      }
      am.putImageData(imgData, 0, 0);
    } catch {
      // 跨域兜底：退回柔化蒙版
    }

    am.globalCompositeOperation = "source-over";
    if (eb.keepBottomHard && hardY < sh) {
      am.drawImage(prepped, 0, hardY, sw, sh - hardY, 0, hardY, sw, sh - hardY);
    }
    if (eb.fullWidthEdges) {
      am.drawImage(prepped, 0, 0, edgePad, sh, 0, 0, edgePad, sh);
      am.drawImage(prepped, sw - edgePad, 0, edgePad, sh, sw - edgePad, 0, edgePad, sh);
    }

    pg.globalCompositeOperation = "destination-in";
    pg.drawImage(alphaMask, 0, 0);
    pg.globalCompositeOperation = "source-over";
  }

  if (eb.bottomShoreFadePx > 0) {
    const fh = Math.min(sh * 0.25, eb.bottomShoreFadePx);
    pg.globalCompositeOperation = "destination-out";
    const sGrad = pg.createLinearGradient(0, sh - fh, 0, sh);
    sGrad.addColorStop(0, "rgba(0,0,0,0)");
    sGrad.addColorStop(0.55, "rgba(0,0,0,0.16)");
    sGrad.addColorStop(1, "rgba(0,0,0,1)");
    pg.fillStyle = sGrad;
    pg.fillRect(0, sh - fh, sw, fh);
    pg.globalCompositeOperation = "source-over";
  }

  // 2) 一次性生成 1/2 分辨率纯白内轮廓溢光蒙版（Light-Wrap 形状与光照无关，每次重烘只需换色叠盖）
  let wrapMask = null;
  if (eb.lightWrapPx > 0 && eb.lightWrapAlpha > 0) {
    const ww = Math.max(16, Math.round(sw * 0.5));
    const wh = Math.max(16, Math.round(sh * 0.5));
    const hardYH = Math.floor(hardY * 0.5);
    const edgePadH = Math.max(4, Math.ceil(edgePad * 0.5));
    wrapMask = document.createElement("canvas");
    wrapMask.width = ww;
    wrapMask.height = wh;
    const wm = wrapMask.getContext("2d");
    wm.fillStyle = "#ffffff";
    wm.fillRect(0, 0, ww, wh);
    wm.globalCompositeOperation = "destination-out";
    wm.filter = `blur(${(eb.lightWrapPx * 0.5).toFixed(2)}px)`;
    wm.drawImage(prepped, 0, 0, ww, wh);
    wm.filter = "none";
    wm.globalCompositeOperation = "source-over";
    if (eb.keepBottomHard && hardYH < wh) {
      wm.clearRect(0, hardYH, ww, wh - hardYH);
    }
    if (eb.fullWidthEdges) {
      wm.clearRect(0, 0, edgePadH, wh);
      wm.clearRect(ww - edgePadH, 0, edgePadH, wh);
    }
  }

  const entry = { key: prepKey, prepped, wrapMask };
  edgePrepCache.set(source, entry);
  return entry;
}

// 3. #4 统一离屏位图着色管线（支持原地复用目标画布、零临时 5K Canvas 垃圾、零重烘 blur/getImageData）
export function gradeLayer(source, spec, worldLight, reuseCanvas = null) {
  const crop = spec.crop;
  const sw = crop ? crop.w : source.naturalWidth || source.width;
  const sh = crop ? crop.h : source.naturalHeight || source.height;
  const sx = crop ? crop.x : 0;
  const sy = crop ? crop.y : 0;

  let canvas = reuseCanvas;
  if (!canvas || canvas.width !== sw || canvas.height !== sh) {
    canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
  }
  const g = canvas.getContext("2d");
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.clearRect(0, 0, sw, sh);

  const eb = spec.edgeBlend;
  const prep = getPreparedEdgeAsset(source, sx, sy, sw, sh, eb);

  const cal = spec.calibration || { exposure: 1, contrast: 1, saturation: 1 };
  const depth = spec.depth ?? 0;
  const backlitW = spec.backlitWeight ?? 0.3;

  // Step 1: 连续曝光、对比度与饱和度（基于已永久羽化的 prepped 源图，零二次模糊）
  const nightDesat = 1 - worldLight.night * (0.36 + depth * 0.16);
  // 雨/雾/雪天树叶湿润收敛（晴天 weatherMute=0, wetness=0 时完全不变；雨天让近中景北山街/白堤自然沉入烟雨冷灰，不再跳脱发亮）
  // nearWeather：天台上的主角树离镜头最近，原本几乎不受天气影响，阴雨雾雪和日出前会像贴上去的晴天图。
  // 开启后：天气消光与远处景物同等；没有直射阳光时压掉素材自带的阳光感；雾雪天也蒙一层很薄的空气
  const nw = spec.nearWeather;
  const landscapeRainBias = depth > 0.05 ? 1.0 : 0.65;
  const shadeK = nw ? (1 - worldLight.sunStrength) * (1 - worldLight.night) * (1 - worldLight.backlit * 0.7) * nw.shade : 0;
  const wetDesat = 1 - worldLight.weatherMute * (0.56 * landscapeRainBias - worldLight.night * 0.16);
  const wetDim = 1 - worldLight.wetness * 0.11 * landscapeRainBias;
  const backlitDim = 1 - worldLight.backlit * backlitW * 0.28;
  // 保留 >1.0 的晴天高光余量，防止 cal.exposure≈1.0 时晴天与多云同时被 clamp01 削平为 1.000
  const shadeDim = 1 - shadeK * 0.26; // 湿叶子没有阳光：变暗变浓，而不是褪成灰白
  const brightness = Math.max(0.15, Math.min(1.15, cal.exposure * worldLight.ambientExposure * wetDim * backlitDim * shadeDim * 1.02 + 0.01));
  // 晴天白天远山（depth ≥ 0.9）稍微提一点色和反差，免得整条远景发灰；夜里与其他天气不变
  const clearFar = worldLight.clearSky && depth >= 0.9 ? (1 - worldLight.night) * (1 - worldLight.duskWeight * 0.5) : 0;
  const saturate = Math.max(0.28, cal.saturation * nightDesat * wetDesat * (1 - shadeK * 0.08) * (1 + clearFar * 0.14));
  const contrast = cal.contrast * (1 + worldLight.backlit * backlitW * 0.12 + worldLight.night * 0.06 - worldLight.weatherMute * 0.08 + clearFar * 0.05);
  const hueRotate = cal.hueRotate || 0;
  const huePart = Math.abs(hueRotate) > 0.1 ? ` hue-rotate(${hueRotate.toFixed(1)}deg)` : "";

  g.filter = `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)})${huePart}`;
  if (prep) {
    g.drawImage(prep.prepped, 0, 0);
  } else {
    g.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  g.filter = "none";

  // Step 2: 统一环境天光染色（深沉夜靛蓝只做克制沉色；雨雾天给近中景染入柔和烟雨冷蓝灰，让北山街与白堤真正融进阴雨天）
  g.globalCompositeOperation = "source-atop";
  const ambTintAlpha = clamp01(
    worldLight.night * (0.34 + depth * 0.12) +
      worldLight.duskWeight * (0.14 + backlitW * 0.12) +
      worldLight.weatherMute * (1 - worldLight.night * 0.72) * (0.24 * landscapeRainBias) +
      shadeK * 0.06
  );
  if (ambTintAlpha > 0.01) {
    const ar = Math.round(worldLight.ambientColor[0] * 255);
    const ag = Math.round(worldLight.ambientColor[1] * 255);
    const ab = Math.round(worldLight.ambientColor[2] * 255);
    g.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${ambTintAlpha.toFixed(3)})`;
    g.fillRect(0, 0, sw, sh);
  }

  // Step 3: 柔和阳光受光暖气（斜阳/黄金时刻给近中景一点温润暖意，远山保持通透逆光不发灰）
  const warmAlpha = worldLight.sunStrength * (1 - depth * 0.72) * (0.04 + worldLight.duskWeight * 0.10);
  if (warmAlpha > 0.01) {
    const sr = Math.round(worldLight.sunColor[0] * 255);
    const sg = Math.round(worldLight.sunColor[1] * 255);
    const sb = Math.round(worldLight.sunColor[2] * 255);
    g.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${warmAlpha.toFixed(3)})`;
    g.fillRect(0, 0, sw, sh);
  }

  // Step 3.5: 江南初雪水粉顶缘薄霜与北山街灰瓦顶积雪（放在 Step 4 雪雾之前，确保远景雪自动融进景深空气透视）
  if (worldLight.snowCover > 0.05 && spec.snowFX) {
    applyGouacheSnow(g, source, sx, sy, sw, sh, spec, worldLight);
  }

  // Step 4: 景深空气透视（严格由 depth * fogDensity 驱动；远山晴天叠加一层柔和远距空气雾感，把南岸推回 3–4km 远景）
  // 晴天空气通透，远山这层距离雾减半（0.14 → 0.07）；其他天气不变
  const farAirK = worldLight.clearSky ? 0.07 : 0.14;
  const farAirBoost = depth >= 0.9 ? (1 - worldLight.night) * (1 - worldLight.duskWeight * 0.65) * farAirK : 0;
  const fogBase = Math.max(depth, nw ? nw.fog * worldLight.weatherMute : 0) * worldLight.fogDensity + farAirBoost;
  if (fogBase > 0.008) {
    const fr = Math.round(worldLight.fogColor[0] * 255);
    const fg = Math.round(worldLight.fogColor[1] * 255);
    const fb = Math.round(worldLight.fogColor[2] * 255);
    if (depth >= 0.9) {
      const topA = clamp01(fogBase * 0.42);
      const botA = clamp01(fogBase * 0.84);
      const grad = g.createLinearGradient(0, 0, 0, sh);
      grad.addColorStop(0, `rgba(${fr}, ${fg}, ${fb}, ${topA.toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(${fr}, ${fg}, ${fb}, ${((topA + botA) * 0.5).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${fr}, ${fg}, ${fb}, ${botA.toFixed(3)})`);
      g.fillStyle = grad;
    } else {
      g.fillStyle = `rgba(${fr}, ${fg}, ${fb}, ${clamp01(fogBase * 0.52).toFixed(3)})`;
    }
    g.fillRect(0, 0, sw, sh);
  }

  // Step 5: 环境光柔边溢光（直接复用 1/2 分辨率预缓存 wrapMask 换色叠盖，零 blur 零临时大图分配）
  if (prep && prep.wrapMask && eb.lightWrapAlpha > 0) {
    const wrapCol = worldLight.night > 0.45 ? worldLight.ambientColor : worldLight.fogColor;
    const wr = Math.round(wrapCol[0] * 255);
    const wg = Math.round(wrapCol[1] * 255);
    const wb = Math.round(wrapCol[2] * 255);
    const ww = prep.wrapMask.width;
    const wh = prep.wrapMask.height;

    if (!wrapScratchCanvas) wrapScratchCanvas = document.createElement("canvas");
    if (wrapScratchCanvas.width !== ww || wrapScratchCanvas.height !== wh) {
      wrapScratchCanvas.width = ww;
      wrapScratchCanvas.height = wh;
    }
    const ws = wrapScratchCanvas.getContext("2d");
    ws.globalCompositeOperation = "source-over";
    ws.clearRect(0, 0, ww, wh);
    ws.drawImage(prep.wrapMask, 0, 0);
    ws.globalCompositeOperation = "source-in";
    ws.fillStyle = `rgb(${wr}, ${wg}, ${wb})`;
    ws.fillRect(0, 0, ww, wh);
    ws.globalCompositeOperation = "source-over";

    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = clamp01(eb.lightWrapAlpha * (1 - worldLight.night * 0.30));
    g.drawImage(wrapScratchCanvas, 0, 0, ww, wh, 0, 0, sw, sh);
    g.globalAlpha = 1;
  }

  g.globalCompositeOperation = "source-over";
  return canvas;
}

// 4. 太阳投影几何（供双干银杏树影、种植池影、护栏斜影与小猫投影共用）
export function getSunShadow(sky) {
  const alt = sky.altDeg;
  const strength = smooth01(0.5, 6, alt) * Math.min(1, (sky.rawSunI || 0) / 0.7);
  const delta = ((sky.sunDelta || 0) * Math.PI) / 180;
  const cot = alt > 0.5 ? Math.min(3, 1 / Math.tan((alt * Math.PI) / 180)) : 3;
  const lateral = -Math.sin(delta) * cot;
  return {
    strength,
    lateral,
    forward: Math.cos(delta) * cot,
    offsetX: Math.max(-120, Math.min(120, lateral * 40)),
  };
}

// 4.5 落叶统一连续光学着色（与双干银杏树冠共用同一套曝光、饱和度、多云/雨雪消光、环境色温与直射高光开关）
export function gradeFoliagePalette(plantCfg, worldLight) {
  const daySrc = (plantCfg && plantCfg.fallColors && plantCfg.fallColors.day) || {
    mid: ["#eab124", "#dfa01c", "#f2bc30"],
    hi: ["#ffe76e", "#ffda4c", "#fff199"],
  };
  const night = worldLight.night || 0;
  const dusk = worldLight.duskWeight || 0;
  const mute = worldLight.weatherMute || 0;
  const sunStr = worldLight.sunStrength || 0;
  const backlit = worldLight.backlit || 0;

  // 严格对齐 gradeLayer(主角银杏) 的曝光与饱和度衰减
  const exposure = clamp01(0.95 * (worldLight.ambientExposure ?? 1) * (1 - backlit * 0.12));
  const nightDesat = 1 - night * 0.42;
  const wetDesat = 1 - mute * (0.42 - night * 0.16);
  const sat = Math.max(0.28, 0.86 * nightDesat * wetDesat);

  const ambTintAlpha = clamp01(night * 0.38 + dusk * 0.20 + mute * (1 - night * 0.72) * 0.10);
  const ambR = (worldLight.ambientColor ? worldLight.ambientColor[0] : 1) * 255;
  const ambG = (worldLight.ambientColor ? worldLight.ambientColor[1] : 1) * 255;
  const ambB = (worldLight.ambientColor ? worldLight.ambientColor[2] : 1) * 255;

  const warmAlpha = sunStr * (0.04 + dusk * 0.10);
  const sunR = (worldLight.sunColor ? worldLight.sunColor[0] : 1) * 255;
  const sunG = (worldLight.sunColor ? worldLight.sunColor[1] : 1) * 255;
  const sunB = (worldLight.sunColor ? worldLight.sunColor[2] : 1) * 255;

  // 无直射阳光（拂晓日出前、阴天、多云、雨雪、深夜）时，表层高光叶大幅向中调收敛，杜绝“没太阳却发亮”的碎高光
  const hiSpread = 0.22 + 0.78 * sunStr;

  const gradeRgb = (rgb) => {
    const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    let r = (lum + (rgb[0] - lum) * sat) * exposure;
    let g = (lum + (rgb[1] - lum) * sat) * exposure;
    let b = (lum + (rgb[2] - lum) * sat) * exposure;
    if (ambTintAlpha > 0.005) {
      r = r * (1 - ambTintAlpha) + ambR * ambTintAlpha;
      g = g * (1 - ambTintAlpha) + ambG * ambTintAlpha;
      b = b * (1 - ambTintAlpha) + ambB * ambTintAlpha;
    }
    if (warmAlpha > 0.005) {
      r = r * (1 - warmAlpha) + sunR * warmAlpha;
      g = g * (1 - warmAlpha) + sunG * warmAlpha;
      b = b * (1 - warmAlpha) + sunB * warmAlpha;
    }
    return [
      Math.max(0, Math.min(255, Math.round(r))),
      Math.max(0, Math.min(255, Math.round(g))),
      Math.max(0, Math.min(255, Math.round(b))),
    ];
  };

  const midBase = daySrc.mid.map(parseCol);
  const hiBase = daySrc.hi.map((hex, i) => {
    const h = parseCol(hex);
    const m = midBase[i % midBase.length];
    return [
      m[0] + (h[0] - m[0]) * hiSpread,
      m[1] + (h[1] - m[1]) * hiSpread,
      m[2] + (h[2] - m[2]) * hiSpread,
    ];
  });

  const midRgbs = midBase.map(gradeRgb);
  const hiRgbs = hiBase.map(gradeRgb);
  const toCss = (rgb) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  return {
    midRgbs,
    hiRgbs,
    mid: midRgbs.map(toCss),
    hi: hiRgbs.map(toCss),
  };
}

// 5. 前景程序绘制层共享连续色板（护栏、女儿墙、天台砖、小白猫、猫屋、飘叶）
export function getSceneTheme(sky, worldLight) {
  const night = worldLight.night;
  const dusk = worldLight.duskWeight;
  const day = clamp01(1 - night - dusk * 0.6);
  const sum = day + dusk + night || 1;
  const w = { day: day / sum, dusk: dusk / sum, night: night / sum };
  const wet = worldState.weather === "rain" || worldState.weather === "fog";
  const snowing = worldState.weather === "snow";

  const timeKey = night > 0.55 ? "night" : dusk > 0.35 ? "dusk" : "day";
  const plantCfg = PLANTS[worldState.season] || PLANTS.ginkgo;
  const fPal = gradeFoliagePalette(plantCfg, worldLight);

  const mixC = (d, u, n, alpha = 1) => colStr(mixWeighted([d, u, n], [w.day, w.dusk, w.night]), alpha);

  // WebGL 水泥地面基色与冷蓝投影色（与图 1 浅灰温润水泥和 SITE_BIBLE 冷蓝树影对齐；杭州湿雪微潮冷灰）
  const floorDay = wet ? [0.64, 0.67, 0.71] : snowing ? [0.70, 0.73, 0.78] : [0.80, 0.81, 0.83];
  const floorDusk = [0.66, 0.60, 0.62];
  const floorNight = [0.22, 0.27, 0.38];
  const floorBase = [
    floorDay[0] * w.day + floorDusk[0] * w.dusk + floorNight[0] * w.night,
    floorDay[1] * w.day + floorDusk[1] * w.dusk + floorNight[1] * w.night,
    floorDay[2] * w.day + floorDusk[2] * w.dusk + floorNight[2] * w.night,
  ];
  const shDay = [0.46, 0.56, 0.72]; // 清透冷蓝树影
  const shDusk = [0.34, 0.32, 0.48];
  const shNight = [0.09, 0.13, 0.24];
  const floorShadow = [
    shDay[0] * w.day + shDusk[0] * w.dusk + shNight[0] * w.night,
    shDay[1] * w.day + shDusk[1] * w.dusk + shNight[1] * w.night,
    shDay[2] * w.day + shDusk[2] * w.dusk + shNight[2] * w.night,
  ];

  return {
    w,
    timeKey,
    floorBase,
    floorShadow,
    // 轻盈通透雾银/浅暖灰极简护栏（对齐 SITE_BIBLE：绝非粗黑铁网）
    fenceMetal: mixC("#9fa8b4", "#8a7f8c", "#424f68", 0.92),
    fenceHi: mixC("#edf2f7", "#f2d8c8", "#7486a6", 0.88),
    fenceWire: mixC("#b8c2ce", "#a498a4", "#556480", 0.58),
    parapetTop: mixC("#dadce0", "#c2b4b6", "#4b566d"),
    parapetFace: mixC("#bfc3ca", "#9c9096", "#374157"),
    planterTop: mixC("#d9dade", "#c2b4b4", "#4d576e"),
    planterFace: mixC("#b8bcc4", "#988c94", "#384258"),
    planterSoil: mixC("#6a523e", "#543e32", "#241d1c"),
    // 冷蓝斑驳树影色
    treeShadowCol: mixC([76, 108, 152], [58, 56, 94], [14, 22, 42], 0.52),
    // 小白猫与生活物件统一吃 worldLight
    catWhite: mixC("#f7f6f2", "#f2dfd4", "#95a2ba"),
    catBody: mixC("#f7f6f2", "#f2dfd4", "#95a2ba"),
    catShade: mixC("#cfd9e8", "#c2aebc", "#5e6d8a"),
    catEar: mixC("#e8b8b6", "#d89c9c", "#6c5e72"),
    catEye: mixC("#4d5c6e", "#4b4252", "#2a3548"),
    catOutline: mixC("rgba(128,142,162,0.28)", "rgba(110,94,112,0.32)", "rgba(42,54,78,0.36)"),
    catRim: mixC("rgba(255,250,234,0.85)", "rgba(255,204,152,0.82)", "rgba(180,206,248,0.36)"),
    catShadow: mixC("rgba(76,104,144,0.26)", "rgba(62,56,92,0.28)", "rgba(12,20,38,0.38)"),
    shadowAlpha: lerp(0.32, 0.24, night),
    woodLit: mixC("#d8b68c", "#c69674", "#5c5250"),
    woodMid: mixC("#bc966c", "#a6785c", "#484244"),
    woodDark: mixC("#8f6f50", "#7c5846", "#322e34"),
    woodInside: mixC("#4e3c30", "#42302a", "#1c1c24"),
    cushionTop: mixC("#ede4d5", "#dec8b6", "#6c7282"),
    cushionSide: mixC("#cfc2af", "#b69c8e", "#505768"),
    bowlOuter: mixC("#e4e6ea", "#d2c4c2", "#68748a"),
    bowlInner: mixC("#9a7352", "#845d44", "#3d3330"),
    foliage: {
      fall: plantCfg.fall,
      shape: plantCfg.shape,
      mid: fPal.mid,
      hi: fPal.hi,
    },
  };
}
