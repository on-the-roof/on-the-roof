import { terraceLights, drawLantern } from "./roof/lamps.js";
import { houseGeometry } from "./roof/house.js";
import { drawGroundShadows } from "./roof/shadows.js";
import { contactLight, planterFoot } from "./roof/contact.js";
import { paving, floorStart } from "./roof/paving.js";
import { drawCoping, drawRailing, railTop } from "./roof/railing.js";
import { paintLayer, scatter, sunFlecks } from "./roof/planter.js";
import { nearLayout } from "./roof/layout.js";
// 天台生活舞台层：
// - 天台地面底板（无边界拉通）+ 轻盈雾银极简护栏（对齐 SITE_BIBLE，告别粗黑铁网）+ 风向标
// - 双干金黄银杏（与四季主角树）+ 清朗冷蓝斑驳树影 + 内置水泥种植池前后遮挡层
// - 地面落叶积聚 + 阵风掀落叶 + 雨天四处镜面水洼（映天光、护栏与夜雨雷峰塔光）+ 薄雪边沿
// - world.json 天台物件生长插槽

import { FLAGS, FLOOR_TOP_FRAC, LAKE_TOP_FRAC, PLATE_ASSETS, PLANTS } from "./config.js";
import { assetStore } from "./assets.js";
import { getPlateMap, getRoofGeometry } from "./camera.js";
import { colStr, gradeFoliagePalette, themeMix } from "./world-light.js";
import { worldState } from "./world-state.js";

const ROOF_PLATE = {
  floorY0: 768.5,
  // 实测 roof-floor-clean.webp 顶部 y=0..6 (refY 768.5..771.5) 是旧图暗色残边，真正的明亮女儿墙水泥顶沿从 refY=772.2 起
  parapetTopY: 772.2,
  railSeatY: 773.2,
  box: { x: 991, y: 744, w: 450, h: 65.5 },
  // 建筑级深进深清水混凝土种植池（1440×900 参考系：后沿紧贴女儿墙根 786，前沿探出至 828，进深 ~42px 约为猫屋 2.3 倍，土槽厚实足以承载双干大银杏）
  planter: { leftX: 1008, rightX: 1441, treeCenterX: 1143.75, frontTopY: 782.5, groundY: 828.0, backGroundY: 786.0, soilY: 771.0 },
};

const LITTER_MAX = 160;
const LITTER_PER_HOUR = 28;

const PUDDLE_SPECS = [
  { cx: 432, cy: 855.5, rx: 134, ry: 15.8, seed: 1319, pagodaGlow: true },
  { cx: 156, cy: 814.0, rx: 74, ry: 7.4, seed: 2803 },
  { cx: 900, cy: 858.6, rx: 80, ry: 12.2, seed: 4211 },
  { cx: 1188, cy: 853.0, rx: 94, ry: 10.6, seed: 6151 },
];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePuddleShape(seed) {
  const rng = makeRng(seed);
  const p1 = rng() * 6.28;
  const p2 = rng() * 6.28;
  const p3 = rng() * 6.28;
  const p4 = rng() * 6.28;
  const pts = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const r =
      1 +
      0.13 * Math.sin(2 * a + p1) +
      0.08 * Math.sin(3 * a + p2) +
      0.05 * Math.sin(5 * a + p3) +
      0.03 * Math.sin(7 * a + p4);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

export function drawLeafShape(ctx, x, y, size, rot, flipCos, fillStyle, alpha, shapeType) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, Math.max(0.32, Math.abs(flipCos)));
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fillStyle;
  ctx.strokeStyle = fillStyle;

  if (shapeType === "sakura") {
    ctx.beginPath();
    ctx.moveTo(0, size * 0.65);
    ctx.bezierCurveTo(-size * 0.72, size * 0.2, -size * 0.68, -size * 0.75, -size * 0.14, -size * 0.85);
    ctx.lineTo(0, -size * 0.56);
    ctx.lineTo(size * 0.14, -size * 0.85);
    ctx.bezierCurveTo(size * 0.68, -size * 0.75, size * 0.72, size * 0.2, 0, size * 0.65);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(0.7, size * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.6);
    ctx.lineTo(0, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.96, -size * 0.12, -size * 0.96, -size * 0.96, -size * 0.12, -size * 0.92);
    ctx.lineTo(0, -size * 0.62);
    ctx.lineTo(size * 0.12, -size * 0.92);
    ctx.bezierCurveTo(size * 0.96, -size * 0.96, size * 0.96, -size * 0.12, 0, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createRoofScene(lctx) {
  const litter = {
    items: [],
    key: "",
    inited: false,
    live: null,
    season: null,
    credit: 0,
  };
  const gustFx = { active: false, t: 0, parts: [] };
  // 1:1 屏幕分辨率银杏与花坛静态前后层缓存（避免每帧重绘 40+ 次花坛路径/贴图与 1254×1254 大树实时下采样）
  const screenTreeCache = { key: "", canvas: null };
  const planterBackCache = { key: "", canvas: null, x0: 0, y0: 0, bw: 0, bh: 0 };
  const planterFrontCache = { key: "", canvas: null, x0: 0, y0: 0, bw: 0, bh: 0 };
  const puddle = {
    alpha: 0,
    bakedKey: "",
    baked: null,
    ripples: [],
    spawn: 0,
    splashes: [],
    splashSpawn: 0,
    shapes: PUDDLE_SPECS.map((sp) => makePuddleShape(sp.seed)),
  };

  function usePlate() {
    return assetStore.plate.ready && Boolean(assetStore.plate.baked.floor);
  }

  // 计算主角树与种植池布局（对齐底板参考系或程序兜底）
  function updatePlantLayout(w, h) {
    const g = getRoofGeometry(w, h);
    const p = assetStore.plant;
    const cfg = PLANTS[p.assetKey || worldState.season] || PLANTS.ginkgo;
    const imgAspect = p.ready && p.img ? p.img.naturalWidth / Math.max(1, p.img.naturalHeight) : 1.037;
    const baseH = Math.min(h * cfg.heightFrac, Math.max(320, w * 0.56));
    const plantH = baseH;
    const plantW = plantH * imgAspect;

    // 只要配置了天台底板，首帧即直接使用 getPlateMap 锁定花坛与银杏布局，避免底板加载完成前花坛偏移、加载完突然跳位导致与猫屋出现瞬间裂隙
    if (usePlate() || Boolean(PLATE_ASSETS.floor)) {
      const m = getPlateMap(w, h);
      // 同一份花坛几何传给前后两层、根部落叶、猫屋和猫的活动路线。
      if (worldState.season === "ginkgo") {
        const layout = nearLayout(g, m);
        p.rect = layout.rect;
        p.planter = layout.planter;
        return;
      }
      const P = ROOF_PLATE.planter;
      const cx = m.X(P.treeCenterX);
      const gY = m.Y(P.groundY);
      const bgY = m.Y(P.backGroundY);
      const rY = m.Y(P.soilY);
      p.rect = { x: cx - plantW * 0.5, y: rY - plantH, w: plantW, h: plantH, centerX: cx, rootY: rY };
      p.planter = {
        plate: true,
        leftX: m.X(P.leftX),
        rightX: Math.max(m.X(P.rightX), w + 4),
        groundY: gY,
        backGroundY: bgY,
        hBox: gY - m.Y(P.frontTopY),
        soilY: rY,
        vpX: w * 0.5,
        vpY: h * (1 - LAKE_TOP_FRAC),
      };
      return;
    }

    const centerX = w * (g.isNarrow ? 0.76 : 0.79);
    const backGroundY = g.railBottomY + 1.5;
    const groundY = g.railBottomY + g.floorH * 0.37;
    const planterH = Math.max(38, Math.min(54, baseH * imgAspect * 0.12));
    const rootY = groundY - planterH - (groundY - backGroundY) * 0.28;
    p.rect = { x: centerX - plantW * 0.5, y: rootY - plantH, w: plantW, h: plantH, centerX, rootY };
    p.planter = {
      plate: false,
      leftX: centerX + baseH * imgAspect * (cfg.planterSpan[0] - 0.5),
      rightX: centerX + baseH * imgAspect * (cfg.planterSpan[1] - 0.5),
      groundY,
      backGroundY,
      hBox: planterH,
      soilY: rootY,
      vpX: w * 0.5,
      vpY: h * (1 - LAKE_TOP_FRAC),
    };
  }

  let wallFoot = ROOF_PLATE.planter.backGroundY;
  function drawPlateFloor(ctx, w, h, worldLight) {
    if (!usePlate()) return;
    const m = getPlateMap(w, h);
    ctx.save();
    ctx.beginPath();
    const strip = paving(ctx, w, h, m, worldLight);
    wallFoot = strip ? floorStart : ROOF_PLATE.planter.backGroundY;
    const top = m.Y(ROOF_PLATE.parapetTopY);
    const cut = m.Y(wallFoot);
    // 只留旧底板的墙沿，多压一个像素避免非整数缩放露底。无 WebGL 时保留旧底板。
    ctx.rect(0, top, w, strip ? cut - top + 1 : h);
    ctx.clip();
    ctx.drawImage(assetStore.plate.baked.floor, m.ox, m.Y(ROOF_PLATE.floorY0), m.P, h - m.Y(ROOF_PLATE.floorY0));
    ctx.restore();
    if (strip) ctx.drawImage(strip, 0, cut, w, h - cut);
  }

  function drawPlateSprite(ctx, part, w, h) {
    if (!usePlate() || !assetStore.plate.baked[part]) return;
    const m = getPlateMap(w, h);
    const b = ROOF_PLATE.box;
    ctx.drawImage(assetStore.plate.baked[part], m.X(b.x), m.Y(b.y), b.w * m.kx, b.h * m.ky);
  }

  // 统一受光积雪色板（白昼冷白、黄昏微暖粉紫、夜晚静谧月光冷蓝灰，彻底消除夜雪栏杆惨白发亮问题）
  function snowColor(theme, alpha = 1) {
    return colStr(themeMix(theme, [244, 249, 255], [230, 210, 214], [96, 116, 152]), alpha);
  }

  function snowShadowColor(theme, alpha = 1) {
    return colStr(themeMix(theme, [166, 186, 212], [156, 138, 156], [50, 64, 94]), alpha);
  }

  // 下雪时天台平台的杭州湿雪质感：
  // 1) 精确锁定真实女儿墙脚线（与当前地砖起点同步）+ 极细墙角接触暗影，绝不浮空错位
  // 2) 取消违背地砖透视的悬浮圆椭圆白斑，只保留潮润冷灰地砖光泽与紧贴女儿墙根/花坛左壁背风角的薄雪
  function drawRooftopSnow(ctx, g, theme, snowCover, w, h) {
    if (snowCover <= 0.05) return;
    const cov = Math.min(1, snowCover / 0.5);
    const m = usePlate() ? getPlateMap(w, h) : null;
    const wallFootY = m ? m.Y(wallFoot) : g.railBottomY;
    const floorH = Math.max(10, h - wallFootY);

    ctx.save();
    // 1) 杭州湿雪独有的微潮润地砖氛围：轻压冷灰湿气 + 远岸极轻天光泛润，100% 保留地砖清晰透视缝
    const dampGrad = ctx.createLinearGradient(0, wallFootY, 0, h);
    const dampCol = themeMix(theme, [126, 142, 166], [116, 104, 122], [28, 40, 64]);
    const sheenCol = themeMix(theme, [218, 230, 244], [204, 186, 194], [72, 90, 122]);
    dampGrad.addColorStop(0, colStr(sheenCol, 0.12 * cov));
    dampGrad.addColorStop(0.26, colStr(dampCol, 0.07 * cov));
    dampGrad.addColorStop(1, colStr(dampCol, 0.12 * cov));
    ctx.fillStyle = dampGrad;
    ctx.fillRect(0, wallFootY, w, floorH);

    // 2) 紧贴女儿墙脚线的真实背风薄雪（先压 1.5px 墙角接触暗影，再平铺一层克制薄雪，至花坛左后角自然收敛）
    const pl = assetStore.plant.planter;
    const pm = pl ? getPlanterMetrics(pl, w) : null;
    const driftEndX = pm ? pm.backLeftX + 4 : w;
    const segs = 34;

    const driftH = (u) => {
      // 只在背风左侧与女儿墙根留一薄带（最厚 ~5.5px），自然起伏渐隐，绝不像白条浮在地上
      const shelter = 1.0 - Math.max(0, Math.min(0.62, (u - 0.38) * 1.15));
      const wave =
        Math.sin(u * Math.PI * 5.4 + 0.5) * 1.45 +
        Math.cos(u * Math.PI * 12.6 + 0.2) * 0.75;
      const taper = 1 - Math.max(0, (u - 0.88) / 0.12) * 0.45;
      return Math.max(1.2, (4.8 * shelter + wave) * taper * (0.7 + 0.3 * cov));
    };

    // 墙根贴地冷蓝接触暗线（把薄雪稳稳钉进墙角交界处）
    ctx.fillStyle = snowShadowColor(theme, 0.30 * cov);
    ctx.fillRect(0, wallFootY - 0.6, driftEndX, 1.4);

    // 薄雪主体（靠墙根略实、向下 3–5px 柔化融入湿润水泥砖面）
    const driftGrad = ctx.createLinearGradient(0, wallFootY, 0, wallFootY + 7.5);
    driftGrad.addColorStop(0, snowColor(theme, 0.72 * cov));
    driftGrad.addColorStop(0.55, snowColor(theme, 0.42 * cov));
    driftGrad.addColorStop(1, snowColor(theme, 0.0));
    ctx.fillStyle = driftGrad;
    ctx.beginPath();
    ctx.moveTo(0, wallFootY);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      ctx.lineTo(u * driftEndX, wallFootY + driftH(u));
    }
    ctx.lineTo(driftEndX, wallFootY);
    ctx.closePath();
    ctx.fill();

    // 3) 沿着花坛左侧斜墙底脚 & 正面底脚（背风阴角）顺势积聚的柔软薄雪，把墙根雪与花坛立面自然咬合
    if (pm) {
      const cornerGrad = ctx.createLinearGradient(pm.leftX - 10, pm.groundY, pm.backLeftX + 2, pm.backGroundY);
      cornerGrad.addColorStop(0, snowColor(theme, 0.0));
      cornerGrad.addColorStop(0.35, snowColor(theme, 0.34 * cov));
      cornerGrad.addColorStop(1, snowColor(theme, 0.56 * cov));
      ctx.fillStyle = cornerGrad;
      ctx.beginPath();
      ctx.moveTo(pm.backLeftX + 1, pm.backGroundY);
      ctx.lineTo(pm.leftX + 1, pm.groundY);
      ctx.lineTo(pm.leftX - 3.5, pm.groundY + 1.2);
      ctx.lineTo(pm.backLeftX - 7.5, pm.backGroundY + 3.2);
      ctx.closePath();
      ctx.fill();

      // 花坛正面墙根一线极柔薄雪（与左侧斜角衔接，向右自然起伏渐隐）
      const frontBaseGrad = ctx.createLinearGradient(0, pm.groundY - 0.5, 0, pm.groundY + 6.5);
      frontBaseGrad.addColorStop(0, snowColor(theme, 0.50 * cov));
      frontBaseGrad.addColorStop(0.55, snowColor(theme, 0.24 * cov));
      frontBaseGrad.addColorStop(1, snowColor(theme, 0.0));
      ctx.fillStyle = frontBaseGrad;
      ctx.beginPath();
      ctx.moveTo(pm.leftX - 2, pm.groundY);
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const fx = pm.leftX - 2 + (pm.rightEdge - pm.leftX + 2) * u;
        const fh = (3.4 + Math.sin(u * Math.PI * 5.2 + 0.8) * 1.4) * cov;
        ctx.lineTo(fx, pm.groundY + fh);
      }
      ctx.lineTo(pm.rightEdge, pm.groundY);
      ctx.closePath();
      ctx.fill();
    }

    // 4) 天台开阔水泥地上的 4 块「透底薄雪斑」（对仗下雨的 4 处水洼：边缘柔和渐隐、半透水泥砖缝，呈杭州初雪质感）
    const snowPatches = [
      { cx: 196, cy: 824, rx: 96,  ry: 11.5, alpha: 0.30, seed: 311 },
      { cx: 472, cy: 858, rx: 136, ry: 16.0, alpha: 0.34, seed: 719 },
      { cx: 836, cy: 836, rx: 92,  ry: 11.5, alpha: 0.28, seed: 1103 },
      { cx: 1170, cy: 868, rx: 124, ry: 14.0, alpha: 0.32, seed: 1543 },
    ];
    snowPatches.forEach((sp) => {
      const px = m ? m.X(sp.cx) : (sp.cx / 1440) * w;
      const py = m ? m.Y(sp.cy) : wallFootY + ((sp.cy - 786) / 114) * floorH;
      const rx = m ? sp.rx * m.kx : (sp.rx / 1440) * w;
      const ry = m ? sp.ry * m.ky : (sp.ry / 900) * h;
      if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 4 || ry < 2 || py < wallFootY + 2 || py > h + ry) return;

      const rng = makeRng(sp.seed);
      const pts = 26;
      const buildPatchPath = (ox, oy, scaleR) => {
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2;
          const wobble = 1 + Math.sin(a * 3 + sp.seed) * 0.09 + Math.cos(a * 5 - sp.seed * 0.5) * 0.05 + (rng() - 0.5) * 0.02;
          const x = px + ox + Math.cos(a) * rx * scaleR * wobble;
          const y = py + oy + Math.sin(a) * ry * scaleR * wobble;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      // 极淡冷蓝边缘微影（压住雪斑，绝不浮在地面上）
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(1, ry / Math.max(1, rx));
      const shadeGrad = ctx.createRadialGradient(0, 2.2, rx * 0.12, 0, 2.2, rx * 1.04);
      shadeGrad.addColorStop(0, snowShadowColor(theme, 0.14 * cov));
      shadeGrad.addColorStop(0.75, snowShadowColor(theme, 0.08 * cov));
      shadeGrad.addColorStop(1, snowShadowColor(theme, 0));
      ctx.fillStyle = shadeGrad;
      ctx.beginPath();
      ctx.arc(0, 2.2, rx * 1.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 主体透底哑光薄雪斑（中心柔和半透，向外羽化融入水泥地）
      ctx.save();
      buildPatchPath(0, 0, 1.0);
      ctx.clip();
      ctx.translate(px, py);
      ctx.scale(1, ry / Math.max(1, rx));
      const patchGrad = ctx.createRadialGradient(-rx * 0.08, -rx * 0.05, rx * 0.06, 0, 0, rx);
      patchGrad.addColorStop(0, snowColor(theme, sp.alpha * cov));
      patchGrad.addColorStop(0.58, snowColor(theme, sp.alpha * 0.72 * cov));
      patchGrad.addColorStop(0.86, snowColor(theme, sp.alpha * 0.28 * cov));
      patchGrad.addColorStop(1, snowColor(theme, 0));
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  // 右侧极简风向标（按真实风向转向与微摆）
  function drawVane(ctx, theme, elapsed, w, h, g) {
    const fenceTop = h * railTop / 941;
    const fenceBot = g.railBottomY - g.parapetH;
    const vaneX = w * 0.955;
    const vaneTopY = fenceTop - Math.max(38, h * 0.054);

    ctx.save();
    ctx.strokeStyle = theme.fenceMetal;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(vaneX, vaneTopY);
    ctx.lineTo(vaneX, fenceBot);
    ctx.moveTo(vaneX - 10, vaneTopY + 15);
    ctx.lineTo(vaneX + 10, vaneTopY + 15);
    ctx.stroke();

    const swayRad = Math.sin(elapsed * (0.95 + worldState.windSpeed * 0.14)) * (0.07 + Math.min(worldState.windSpeed, 10) * 0.014);
    const vaneFace = Math.abs(worldState.windFromX) < 0.16 ? (worldState.windFromX < 0 ? -0.16 : 0.16) : worldState.windFromX;
    ctx.translate(vaneX, vaneTopY + 2);
    ctx.rotate(swayRad * 0.24);
    ctx.scale(vaneFace, 1);
    ctx.strokeStyle = theme.fenceMetal;
    ctx.fillStyle = theme.fenceMetal;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(9.5, -3.0);
    ctx.lineTo(9.5, 3.0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-15, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // === 水洼烘焙与雨滴涟漪 ===
  function getPuddleRects(w, h) {
    const m = getPlateMap(w, h);
    return PUDDLE_SPECS.map((sp, idx) => ({
      cx: m.X(sp.cx),
      cy: m.Y(sp.cy),
      rx: sp.rx * m.kx,
      ry: sp.ry * m.ky,
      shape: puddle.shapes[idx],
      pagodaGlow: Boolean(sp.pagodaGlow),
    }));
  }

  function bakePuddle(sky, worldLight, w, h, dpr) {
    const gRoof = getRoofGeometry(w, h);
    const stripTop = Math.floor(gRoof.railBottomY - 6);
    const stripH = Math.ceil(h - stripTop);
    const out = document.createElement("canvas");
    out.width = Math.ceil(w * dpr);
    out.height = Math.ceil(stripH * dpr);
    const og = out.getContext("2d");
    og.scale(dpr, dpr);

    const night = worldLight.night > 0.5;
    // 雨天水洼映出的是灰白阴云天光：大幅降低蓝饱和度，避免灰水泥地上出现“浅蓝颜料贴片”
    const col = (arr, dark, desat = 0.62) => {
      const lum = arr[0] * 0.299 + arr[1] * 0.587 + arr[2] * 0.114;
      const muted = arr.map((v) => v * (1 - desat) + lum * desat);
      return `rgb(${muted.map((v) => Math.round((v * (1 - dark) + 0.18 * dark) * 255)).join(",")})`;
    };

    const sheen = og.createLinearGradient(0, 6, 0, stripH);
    const horLum = sky.hor[0] * 0.299 + sky.hor[1] * 0.587 + sky.hor[2] * 0.114;
    const horRgb = sky.hor.map((v) => Math.round((v * 0.45 + horLum * 0.55) * 255)).join(",");
    sheen.addColorStop(0, `rgba(${horRgb}, ${night ? 0.11 : 0.12})`);
    sheen.addColorStop(0.55, `rgba(${horRgb}, ${night ? 0.05 : 0.05})`);
    sheen.addColorStop(1, `rgba(${horRgb}, 0.01)`);
    og.fillStyle = sheen;
    og.fillRect(0, 6, w, stripH - 6);

    const rects = getPuddleRects(w, h);
    const postCount = Math.max(7, Math.round(w / 155));
    const postStep = w / postCount;
    const lamp = sky.lampGlow || 0;
    const pagodaScreenX = (sky.pagodaX || 0.31) * w;

    rects.forEach((pr) => {
      const pad = 6;
      const bw = Math.ceil(pr.rx * 2.8 + pad * 2);
      const bh = Math.ceil(pr.ry * 3.4 + pad * 2);
      const c = document.createElement("canvas");
      c.width = Math.ceil(bw * dpr);
      c.height = Math.ceil(bh * dpr);
      const g = c.getContext("2d");
      g.scale(dpr, dpr);
      const ox = bw / 2;
      const oy = bh / 2;

      const traceShape = (ctx) => {
        ctx.beginPath();
        pr.shape.forEach((pt, i) => {
          const x = ox + pt[0] * pr.rx;
          const y = oy + pt[1] * pr.ry;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      };

      const top = oy - pr.ry * 1.25;
      const bot = oy + pr.ry * 1.25;
      const grad = g.createLinearGradient(0, top, 0, bot);
      grad.addColorStop(0, col(sky.hor, night ? 0.14 : 0.04, night ? 0.35 : 0.64));
      grad.addColorStop(1, col(sky.m, night ? 0.22 : 0.10, night ? 0.38 : 0.68));
      g.fillStyle = grad;
      g.fillRect(0, 0, bw, bh);

      if (pr.pagodaGlow && lamp > 0.05) {
        const localPagodaX = pagodaScreenX - (pr.cx - ox);
        const pg = g.createRadialGradient(localPagodaX, oy, 2, localPagodaX, oy, pr.rx * 0.48);
        pg.addColorStop(0, `rgba(255, 224, 152, ${(0.22 * lamp).toFixed(3)})`);
        pg.addColorStop(0.55, `rgba(235, 198, 128, ${(0.08 * lamp).toFixed(3)})`);
        pg.addColorStop(1, "rgba(235, 198, 128, 0)");
        g.fillStyle = pg;
        g.fillRect(0, 0, bw, bh);
      }

      const wallReflection = g.createLinearGradient(0, top, 0, top + pr.ry * 0.88);
      wallReflection.addColorStop(0, night ? "rgba(10, 14, 24, 0.50)" : "rgba(70, 74, 82, 0.28)");
      wallReflection.addColorStop(1, "rgba(70, 74, 82, 0)");
      g.fillStyle = wallReflection;
      g.fillRect(0, top, bw, pr.ry * 0.88);

      const left = pr.cx - ox;
      g.strokeStyle = night ? "rgba(8, 10, 18, 0.38)" : "rgba(60, 66, 76, 0.22)";
      g.lineWidth = 1.2;
      g.beginPath();
      for (let px = Math.ceil(left / postStep) * postStep; px < left + bw; px += postStep) {
        g.moveTo(px - left, top);
        g.lineTo(px - left, top + pr.ry * 1.45);
      }
      g.stroke();

      g.globalCompositeOperation = "destination-in";
      g.filter = `blur(${Math.max(1.6, pr.ry * 0.19)}px)`;
      g.fillStyle = "#000";
      traceShape(g);
      g.fill();
      g.filter = "none";
      g.globalCompositeOperation = "source-over";

      const localCy = pr.cy - stripTop;
      og.save();
      og.translate(pr.cx - pr.rx * 0.08, localCy + pr.ry * 0.06);
      og.scale(pr.rx * 1.38, pr.ry * 1.56);
      const wetGround = og.createRadialGradient(0, 0, 0.28, 0, 0, 1);
      wetGround.addColorStop(0, night ? "rgba(6, 10, 18, 0.34)" : "rgba(38, 46, 58, 0.28)");
      wetGround.addColorStop(1, "rgba(38, 46, 58, 0)");
      og.fillStyle = wetGround;
      og.fillRect(-1, -1, 2, 2);
      og.restore();

      og.save();
      og.globalAlpha = night ? 0.84 : 0.74;
      og.drawImage(c, pr.cx - ox, localCy - oy, bw, bh);
      og.restore();
    });

    return { canvas: out, x: 0, y: stripTop, w, h: stripH };
  }

  function updatePuddle(sky, worldLight, w, h, dt, dpr) {
    const target = !FLAGS.plateMode && worldState.weather === "rain" ? 1 : 0;
    if (puddle.alpha !== target) {
      puddle.alpha = target > puddle.alpha ? Math.min(1, puddle.alpha + dt / 2.2) : Math.max(0, puddle.alpha - dt / 2.2);
    }
    if (puddle.alpha <= 0) return;
    const k = `${worldLight.cacheKey}_${Math.round((sky.lampGlow || 0) * 10)}_${w}x${h}@${dpr}`;
    if (k !== puddle.bakedKey) {
      puddle.baked = bakePuddle(sky, worldLight, w, h, dpr);
      puddle.bakedKey = k;
    }
  }

  function drawPuddle(ctx) {
    if (puddle.alpha <= 0.01 || !puddle.baked) return;
    const b = puddle.baked;
    ctx.save();
    ctx.globalAlpha = puddle.alpha;
    ctx.drawImage(b.canvas, b.x, b.y, b.w, b.h);
    ctx.restore();
  }

  // 下雪天地面「雪落微融点」（对仗下雨的水洼涟漪：雪片触地轻停 1~2 秒后缓缓化进微凉水泥砖里）
  const snowMelts = { items: [], spawn: 0 };

  function drawSnowMelts(ctx, g, theme, w, h, dt) {
    const snowing = worldState.weather === "snow";
    if (!snowing && !snowMelts.items.length) return;

    const m = usePlate() ? getPlateMap(w, h) : null;
    const wallFootY = m ? m.Y(wallFoot) : g.railBottomY;
    const pl = assetStore.plant.planter;
    const pm = pl ? getPlanterMetrics(pl, w) : null;

    if (snowing && snowMelts.items.length < 22) {
      snowMelts.spawn -= dt;
      if (snowMelts.spawn <= 0) {
        snowMelts.spawn = 0.09 + Math.random() * 0.14;
        const rx = 0.04 + Math.random() * 0.92;
        const depth = 0.06 + Math.random() * 0.88;
        const x = rx * w;
        const y = wallFootY + depth * Math.max(12, h - wallFootY - 6);
        // 避开花坛水泥立面区域（只落在真正的水泥天台地面上）
        const hitsPlanterWall = pm && x >= pm.leftX - 4 && y <= pm.groundY + 2;
        if (!hitsPlanterWall) {
          snowMelts.items.push({
            rx,
            depth,
            r: (1.5 + Math.random() * 1.9) * (0.72 + depth * 0.45),
            age: 0,
            life: 1.8 + Math.random() * 1.6,
          });
        }
      }
    }

    if (!snowMelts.items.length) return;
    ctx.save();
    for (let i = snowMelts.items.length - 1; i >= 0; i--) {
      const it = snowMelts.items[i];
      it.age += dt * (snowing ? 1 : 2.2);
      if (it.age >= it.life) {
        snowMelts.items.splice(i, 1);
        continue;
      }
      const u = it.age / it.life;
      // 前 12% 轻落显现 → 中段稳停 → 后 55% 慢慢收缩融化淡出
      const alpha = u < 0.12
        ? u / 0.12
        : u < 0.45
          ? 1
          : Math.max(0, 1 - (u - 0.45) / 0.55);
      const shrink = u > 0.45 ? 1 - (u - 0.45) * 0.45 : 1;
      const x = it.rx * w;
      const y = wallFootY + it.depth * Math.max(12, h - wallFootY - 6);
      const rx = it.r * shrink;
      const ry = rx * 0.42;

      // 融化末段极淡的微湿暗晕
      if (u > 0.35) {
        ctx.fillStyle = snowShadowColor(theme, 0.16 * alpha);
        ctx.beginPath();
        ctx.ellipse(x, y + 0.4, it.r * 1.35, it.r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // 贴地小雪点
      ctx.fillStyle = snowColor(theme, 0.78 * alpha);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPuddleRipples(ctx, w, h, dt) {
    if (puddle.alpha < 0.4 || worldState.weather !== "rain") {
      puddle.ripples.length = 0;
      puddle.splashes.length = 0;
      return;
    }
    const rects = getPuddleRects(w, h);
    const rainRate = 1 + Math.min(worldState.precipitation || 0, 6) * 0.22;
    const weights = rects.map((r) => r.rx * r.ry);
    const totalW = weights.reduce((a, b) => a + b, 0);

    puddle.spawn += dt * 7.2 * rainRate;
    while (puddle.spawn >= 1) {
      puddle.spawn -= 1;
      let pick = Math.random() * totalW;
      let pr = rects[0];
      for (let i = 0; i < rects.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          pr = rects[i];
          break;
        }
      }
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.72;
      puddle.ripples.push({
        x: pr.cx + Math.cos(a) * r * pr.rx,
        y: pr.cy + Math.sin(a) * r * pr.ry,
        scale: Math.max(0.65, Math.min(1.25, pr.rx / 86)),
        t: 0,
      });
    }

    ctx.lineWidth = 0.85;
    puddle.ripples = puddle.ripples.filter((rp) => {
      rp.t += dt;
      if (rp.t > 0.92) return false;
      const rr = (1.5 + rp.t * 14) * rp.scale;
      ctx.strokeStyle = `rgba(236, 244, 255, ${(0.40 * (1 - rp.t / 0.92) * puddle.alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rr, rr * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });

    const gRoof = getRoofGeometry(w, h);
    puddle.splashSpawn += dt * 11 * rainRate;
    while (puddle.splashSpawn >= 1) {
      puddle.splashSpawn -= 1;
      puddle.splashes.push({
        x: (0.04 + Math.random() * 0.92) * w,
        y: gRoof.railBottomY + (0.14 + Math.random() * 0.80) * gRoof.floorH,
        t: 0,
        dur: 0.24 + Math.random() * 0.12,
        h: 2.8 + Math.random() * 2.2,
      });
    }
    puddle.splashes = puddle.splashes.filter((sp) => {
      sp.t += dt;
      if (sp.t > sp.dur) return false;
      const u = sp.t / sp.dur;
      const a = Math.sin(Math.PI * u) * 0.44 * puddle.alpha;
      const jump = 4 * sp.h * u * (1 - u);
      const spread = 2.4 * u;
      ctx.fillStyle = `rgba(232, 244, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sp.x - spread, sp.y - jump, 0.72 * (1 - u * 0.35), 0, Math.PI * 2);
      ctx.arc(sp.x + spread, sp.y - jump * 0.9, 0.68 * (1 - u * 0.35), 0, Math.PI * 2);
      ctx.fill();
      return true;
    });
  }

  // === 落叶积聚与大风掀飞 ===
  function genLitterItem(w, h) {
    const top = 1 - FLOOR_TOP_FRAC;
    const pl = assetStore.plant.planter;
    const r = Math.random();
    let x;
    let d;
    if (r < 0.38) {
      d = Math.pow(Math.random(), 2) * 0.14;
      x = Math.random();
    } else if (r < 0.64 && pl) {
      const gyD = (pl.groundY / h - top) / FLOOR_TOP_FRAC;
      d = Math.min(1, Math.max(0.05, gyD + Math.random() * 0.08));
      const k = Math.random();
      if (k < 0.7) x = (pl.leftX + Math.random() * (pl.rightX - pl.leftX)) / w;
      else if (k < 0.85) x = pl.leftX / w - Math.random() * 0.04;
      else x = pl.rightX / w + Math.random() * 0.03;
    } else {
      const cx = assetStore.plant.rect ? assetStore.plant.rect.centerX / w : 0.78;
      x = cx + worldState.windDirX * 0.18 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.35;
      d = Math.random();
    }
    x = Math.max(0.01, Math.min(0.99, x));
    return {
      x,
      y: top + d * FLOOR_TOP_FRAC,
      size: (4.0 + Math.random() * 3.4) * (0.62 + 0.38 * d),
      rot: Math.random() * Math.PI * 2,
      colIdx: Math.floor(Math.random() * 3),
      hi: Math.random() < 0.34,
      flat: 0.28 + Math.random() * 0.12,
    };
  }

  function litterWet() {
    return worldState.weather === "rain" || worldState.weather === "fog";
  }

  function redrawLitter(worldLight, theme, w, h) {
    lctx.clearRect(0, 0, w, h);
    // theme.foliage 已连续吃 worldLight.weatherMute，雨雾下仅微压贴地潮湿感避免双重发黑
    if (litterWet()) lctx.filter = "brightness(0.88) saturate(0.92)";
    const a = worldLight.night > 0.55 ? 0.62 : 0.9;
    for (let i = 0; i < litter.items.length; i++) {
      const it = litter.items[i];
      const pal = it.hi ? theme.foliage.hi : theme.foliage.mid;
      drawLeafShape(lctx, it.x * w, it.y * h, it.size, it.rot, it.flat, pal[it.colIdx % pal.length], a, theme.foliage.shape);
    }
    lctx.filter = "none";
  }

  function stampLitter(it, worldLight, theme, w, h) {
    if (litter.items.length >= LITTER_MAX) return false;
    litter.items.push(it);
    if (litterWet()) lctx.filter = "brightness(0.88) saturate(0.92)";
    const a = worldLight.night > 0.55 ? 0.62 : 0.9;
    const pal = it.hi ? theme.foliage.hi : theme.foliage.mid;
    drawLeafShape(lctx, it.x * w, it.y * h, it.size, it.rot, it.flat, pal[it.colIdx % pal.length], a, theme.foliage.shape);
    lctx.filter = "none";
    return true;
  }

  function updateLitter(worldLight, theme, w, h, dt, dpr) {
    if (FLAGS.plateMode || !theme.foliage.fall) {
      if (litter.items.length || litter.inited) {
        litter.items = [];
        lctx.clearRect(0, 0, w, h);
      }
      litter.inited = false;
      litter.key = "";
      return;
    }
    if (litter.season !== worldState.season || litter.live !== worldState.live) {
      litter.season = worldState.season;
      litter.live = worldState.live;
      litter.inited = false;
    }
    if (!litter.inited) {
      const hrs = worldState.live && worldState.lastGustMs ? Math.max(0.5, (Date.now() - worldState.lastGustMs) / 3600000) : 2.2;
      const n = Math.min(LITTER_MAX, Math.round(hrs * LITTER_PER_HOUR));
      litter.items = [];
      for (let i = 0; i < n; i++) litter.items.push(genLitterItem(w, h));
      litter.inited = true;
      litter.key = "";
      litter.credit = 0;
    }
    litter.credit = Math.min(3, litter.credit + (dt * LITTER_PER_HOUR) / 3600);
    const k = `${worldLight.cacheKey}_${litterWet()}_${w}x${h}@${dpr}`;
    if (k !== litter.key) {
      redrawLitter(worldLight, theme, w, h);
      litter.key = k;
    }
  }

  function triggerGust() {
    if (!litter.items.length) return;
    const top = 1 - FLOOR_TOP_FRAC;
    const keep = [];
    const fly = [];
    litter.items.forEach((it) => {
      const d = (it.y - top) / FLOOR_TOP_FRAC;
      const sheltered = d < 0.1 ? Math.random() < 0.55 : Math.random() < 0.08;
      (sheltered ? keep : fly).push(it);
    });
    litter.items = keep;
    litter.key = "";
    const dir = worldState.windDirX < 0 ? -1 : 1;
    gustFx.parts = fly.map((it) => ({
      it,
      x: it.x,
      y: it.y,
      rot: it.rot,
      flip: Math.acos(Math.min(1, it.flat)),
      delay: (dir > 0 ? it.x : 1 - it.x) * 0.9 + Math.random() * 0.5,
      vx: dir * (0.16 + Math.random() * 0.34),
      vy: -(0.015 + Math.random() * 0.09),
      spin: (Math.random() - 0.5) * 7,
      flipSpeed: 2 + Math.random() * 4,
      lifted: false,
    }));
    gustFx.active = true;
    gustFx.t = 0;
  }

  function drawGustFx(ctx, worldLight, theme, w, h, dt) {
    if (!gustFx.active) return;
    gustFx.t += dt;
    const a = worldLight.night > 0.55 ? 0.62 : 0.9;
    if (litterWet()) ctx.filter = "brightness(0.72) saturate(0.85)";
    gustFx.parts = gustFx.parts.filter((p) => {
      if (gustFx.t >= p.delay) {
        const k = Math.min(1, (gustFx.t - p.delay) / 0.6);
        p.x += p.vx * k * dt;
        p.y += p.vy * k * dt;
        p.vy += 0.035 * dt;
        p.rot += p.spin * k * dt;
        p.flip += p.flipSpeed * k * dt;
        p.lifted = true;
      }
      if (p.x < -0.06 || p.x > 1.06 || p.y < 0.45 || p.y > 1.05) return false;
      const pal = p.it.hi ? theme.foliage.hi : theme.foliage.mid;
      drawLeafShape(ctx, p.x * w, p.y * h, p.it.size, p.rot, p.lifted ? Math.cos(p.flip) : p.it.flat, pal[p.it.colIdx % pal.length], a, theme.foliage.shape);
      return true;
    });
    ctx.filter = "none";
    if (!gustFx.parts.length || gustFx.t > 8) {
      gustFx.active = false;
      gustFx.parts = [];
    }
  }

  // === 种植池与双干金黄银杏 + 冷蓝斑驳树影 ===
  function drawTreeShadow(ctx, g, shadow, swayRad, worldLight) {
    const p = assetStore.plant;
    if (!p.bakedShadow || !p.planter || shadow.strength < 0.01) return;
    const r = p.rect;
    const pl = p.planter;
    // 适度收敛水平斜切与纵向拉伸：避免低太阳角时树干被拉成两根占满地板的粗棍、把最美的斑驳树冠叶影推出画外
    const kx = Math.max(-1.25, Math.min(1.25, shadow.lateral * 0.48)) + swayRad * 1.2;
    const rawKy = shadow.forward * 0.16;
    const ky = Math.max(-0.22, Math.min(0.22, Math.abs(rawKy) < 0.055 ? (rawKy < 0 ? -0.055 : 0.055) : rawKy));

    ctx.save();
    // 仅落在天台水泥地面上（且自然被花池本体遮挡，从真实树根高度向花池前/左前方投出柔和斑驳树冠影）
    ctx.beginPath();
    ctx.rect(0, g.railBottomY, g.w, g.floorH);
    ctx.clip();
    // 起点回退至真实土槽树根高度，使花池前沿挡住生硬树干根部，落在水泥地上的主要是温润斑驳的银杏树冠影
    const rootShadowY = pl.groundY - pl.hBox * 0.85;
    ctx.translate(r.centerX, rootShadowY);
    ctx.transform(1.0, 0, kx, ky, 0, 0);
    ctx.scale(1, -1);
    ctx.globalAlpha = (worldLight.night > 0.5 ? 0.24 : 0.30) * shadow.strength * (1 - worldLight.wetness * 0.6);
    ctx.filter = "blur(1.4px)";
    ctx.drawImage(p.bakedShadow, -r.w / 2, -r.h, r.w, r.h);
    ctx.filter = "none";
    ctx.restore();
  }

  // 绘制单枚透视压扁的真实宽扇形银杏叶 / 樱花瓣（轻盈贴地微影、修长扇弧与极浅中裂，拒绝圆心形与黑托盘影）
  function drawPlanterLeaf(ctx, x, y, size, rot, flat, fill, shade, shapeType) {
    const traceFan = () => {
      if (shapeType === "sakura") {
        ctx.beginPath();
        ctx.moveTo(0, size * 0.52);
        ctx.bezierCurveTo(-size * 0.64, size * 0.14, -size * 0.60, -size * 0.66, -size * 0.14, -size * 0.74);
        ctx.lineTo(0, -size * 0.48);
        ctx.lineTo(size * 0.14, -size * 0.74);
        ctx.bezierCurveTo(size * 0.60, -size * 0.66, size * 0.64, size * 0.14, 0, size * 0.52);
        ctx.closePath();
      } else {
        // 真实银杏宽扇轮廓：底部楔形收窄、外缘宽展微呈波浪扇弧、中央只有极浅小缺口
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-size * 0.56, -size * 0.16, -size * 1.02, -size * 0.56, -size * 0.72, -size * 0.86);
        ctx.quadraticCurveTo(-size * 0.36, -size * 1.04, -size * 0.08, -size * 0.90);
        ctx.lineTo(0, -size * 0.74);
        ctx.lineTo(size * 0.08, -size * 0.90);
        ctx.quadraticCurveTo(size * 0.36, -size * 1.04, size * 0.72, -size * 0.86);
        ctx.bezierCurveTo(size * 1.02, -size * 0.56, size * 0.56, -size * 0.16, 0, 0);
        ctx.closePath();
      }
    };

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, flat);
    ctx.rotate(rot);

    // 与叶片同形的极薄贴地压影（绝不用大椭圆灰影）
    if (shade) {
      ctx.save();
      ctx.translate(size * 0.05, size * 0.10);
      ctx.fillStyle = shade;
      traceFan();
      ctx.fill();
      ctx.restore();
    }

    // 柔和低对比细叶柄
    if (shapeType !== "sakura") {
      ctx.strokeStyle = shade || fill;
      ctx.globalAlpha *= 0.85;
      ctx.lineWidth = Math.max(0.55, size * 0.08);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, size * 0.42);
      ctx.lineTo(0, -0.02);
      ctx.stroke();
      ctx.globalAlpha /= 0.85;
    }

    ctx.fillStyle = fill;
    traceFan();
    ctx.fill();

    // 淡雅放射叶脉折痕
    if (shapeType !== "sakura") {
      ctx.strokeStyle = "rgba(116, 78, 24, 0.18)";
      ctx.lineWidth = Math.max(0.45, size * 0.055);
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.08);
      ctx.lineTo(-size * 0.28, -size * 0.68);
      ctx.moveTo(0, -size * 0.08);
      ctx.lineTo(0, -size * 0.66);
      ctx.moveTo(0, -size * 0.08);
      ctx.lineTo(size * 0.28, -size * 0.68);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 严格一点透视几何：花坛左侧壁四条棱全部收敛指向画面中央水岸灭点 (vpX, vpY)，
  // 后沿贴紧女儿墙根，前沿大幅探出（地面进深 ~2.3 倍于猫屋，土槽高度占比对齐参考图 ~29%）
  function getPlanterMetrics(pl, w) {
    const hBox = pl.hBox;
    const groundY = pl.groundY;
    const backGroundY = pl.backGroundY ?? (groundY - hBox * 0.92);
    const frontTopY = groundY - hBox;
    const rightEdge = Math.max(pl.rightX, w + 4);

    const vpX = pl.vpX ?? w * 0.5;
    const vpY = pl.vpY ?? (groundY - 400);
    const denom = Math.max(40, groundY - vpY);
    const t = Math.max(0.055, Math.min(0.145, (groundY - backGroundY) / denom));

    // 后左顶角与后左底角严格沿透视射线推算，自然形成「近大远小」真实一点透视
    const backLeftX = pl.backLeftX ?? pl.leftX + (vpX - pl.leftX) * t;
    const backTopY = frontTopY + (vpY - frontTopY) * t;
    const topDepth = Math.max(16, frontTopY - backTopY);

    // 宽边版按母图 4、7、24 像素分别控制后、前和左沿
    const rimBackH = topDepth * (pl.wide ? 4/30 : 12/115);
    const rimFrontH = topDepth * (pl.wide ? 7/30 : 18/115);
    const rimSideFrontW = pl.sideWidth ?? Math.max(7.2, hBox * 0.165);
    const rimSideBackW = rimSideFrontW * (1 - t);

    const innerBackY = backTopY + rimBackH;
    const innerFrontY = frontTopY - rimFrontH;
    const innerDropH = topDepth * (pl.wide ? 8/30 : 27/115);

    const leftEdgeXAtY = (y) => {
      const u = (y - backTopY) / Math.max(1, frontTopY - backTopY);
      return backLeftX + (pl.leftX - backLeftX) * u;
    };
    const innerBackLeftX = leftEdgeXAtY(innerBackY) + rimSideBackW;
    const innerFrontLeftX = leftEdgeXAtY(innerFrontY) + rimSideFrontW;

    return {
      leftX: pl.leftX,
      rightEdge,
      groundY,
      backGroundY,
      hBox,
      frontTopY,
      backTopY,
      backLeftX,
      topDepth,
      rimBackH,
      rimFrontH,
      rimSideFrontW,
      rimSideBackW,
      innerBackY,
      innerFrontY,
      innerDropH,
      innerBackLeftX,
      innerFrontLeftX,
      soilMidY: (innerBackY + innerDropH + innerFrontY) * 0.5,
    };
  }

  // 离屏预烘焙深褐水粉泥土槽 + 铺满整个土槽的三层银杏扇形落叶毯（统一挂接 worldLight.cacheKey，与银杏树冠 100% 光学同源）
  function drawPlanterBack(ctx, theme, worldLight, shadow, snowCover, w, h) {
    const p = assetStore.plant;
    const pl = p.planter;
    if (!pl) return;
    const pm = getPlanterMetrics(pl, w);
    const wet = worldState.weather === "rain" || worldState.weather === "fog";

    planterFoot(ctx,pm,contactLight(theme,shadow,worldLight));

    // 2–6) 花坛主体静态离屏 1:1 缓存（仅在光照/雪量/窗口变化时重画，每帧 1 次小块 drawImage）
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const seasonKey = p.assetKey || worldState.season;
    const bx0 = Math.floor(pm.backLeftX - 4);
    const by0 = Math.floor(pm.backTopY - 4);
    const bbw = Math.max(48, Math.ceil(pm.rightEdge - bx0 + 6));
    const bbh = Math.max(32, Math.ceil(pm.groundY - by0 + 6));
    const backKey = `${bx0}_${by0}_${bbw}_${bbh}_${dpr}_${seasonKey}_${wet ? 1 : 0}_${Math.round(snowCover * 10)}_${worldLight.cacheKey}_${Math.round(p.rect.x)}_${Math.round(p.rect.w)}`;

    if (planterBackCache.key !== backKey) {
      const cw = Math.ceil(bbw * dpr);
      const ch = Math.ceil(bbh * dpr);
      if (!planterBackCache.canvas) planterBackCache.canvas = document.createElement("canvas");
      if (planterBackCache.canvas.width !== cw || planterBackCache.canvas.height !== ch) {
        planterBackCache.canvas.width = cw;
        planterBackCache.canvas.height = ch;
      }
      const bctx = planterBackCache.canvas.getContext("2d");
      bctx.setTransform(dpr, 0, 0, dpr, -bx0 * dpr, -by0 * dpr);
      bctx.clearRect(bx0, by0, bbw, bbh);

      bctx.save();
      paintLayer(bctx,pm,worldLight,false);
      const cfg=PLANTS[seasonKey] || PLANTS.ginkgo;
      scatter(bctx,pm,p,{...cfg,trunkUs:cfg.trunkUs||[.493,.610]},gradeFoliagePalette(cfg,worldLight),drawPlanterLeaf,makeRng(1213));
      // 6) 下雪时后顶沿、左斜沿薄雪与落叶毯轻霜
      if (snowCover > 0.05) {
        const cov = Math.min(1, snowCover / 0.5);
        const soilSnowGrad = bctx.createLinearGradient(0, pm.innerBackY + pm.innerDropH, 0, pm.innerFrontY + 2);
        soilSnowGrad.addColorStop(0, snowColor(theme, 0.52 * cov));
        soilSnowGrad.addColorStop(0.55, snowColor(theme, 0.34 * cov));
        soilSnowGrad.addColorStop(1, snowColor(theme, 0.20 * cov));
        bctx.fillStyle = soilSnowGrad;
        bctx.beginPath();
        bctx.moveTo(pm.innerBackLeftX + 1.0, pm.innerBackY + pm.innerDropH);
        bctx.lineTo(pm.rightEdge, pm.innerBackY + pm.innerDropH);
        bctx.lineTo(pm.rightEdge, pm.innerFrontY + 2);
        bctx.lineTo(pm.innerFrontLeftX, pm.innerFrontY + 2);
        bctx.closePath();
        bctx.fill();

        const rimSnowGrad = bctx.createLinearGradient(0, pm.backTopY, 0, pm.frontTopY);
        rimSnowGrad.addColorStop(0, snowColor(theme, 0.72 * cov));
        rimSnowGrad.addColorStop(1, snowColor(theme, 0.80 * cov));
        bctx.fillStyle = rimSnowGrad;
        bctx.beginPath();
        bctx.moveTo(pm.backLeftX + 1.0, pm.backTopY + 0.6);
        bctx.lineTo(pm.rightEdge, pm.backTopY + 0.6);
        bctx.lineTo(pm.rightEdge, pm.innerBackY - 0.5);
        bctx.lineTo(pm.innerBackLeftX + 0.5, pm.innerBackY - 0.5);
        bctx.lineTo(pm.innerFrontLeftX + 0.4, pm.innerFrontY - 0.5);
        bctx.lineTo(pm.leftX + 1.2, pm.frontTopY - 0.8);
        bctx.closePath();
        bctx.fill();
      }

      bctx.restore();
      planterBackCache.x0 = bx0;
      planterBackCache.y0 = by0;
      planterBackCache.bw = bbw;
      planterBackCache.bh = bbh;
      planterBackCache.key = backKey;
    }

    ctx.drawImage(planterBackCache.canvas, planterBackCache.x0, planterBackCache.y0, planterBackCache.bw, planterBackCache.bh);
  }

  function drawHeroPlant(ctx, swayRad) {
    const p = assetStore.plant;
    // 严格等待统一光照烘焙完成再绘制，避免夜晚/雨雪天首帧闪出一帧未经光照调色的晴天原图
    const src = p.bakedTree;
    if (!src) return;
    const r = p.rect;
    // 预缩至当前屏幕 1:1 物理尺寸缓存，彻底避免每帧对 1254×1254 原图做实时下采样切变
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tw = Math.max(32, Math.ceil(r.w * dpr));
    const th = Math.max(32, Math.ceil(r.h * dpr));
    const tKey = `${p.bakedKey || "raw"}_${tw}_${th}`;
    if (screenTreeCache.key !== tKey) {
      if (!screenTreeCache.canvas) screenTreeCache.canvas = document.createElement("canvas");
      if (screenTreeCache.canvas.width !== tw || screenTreeCache.canvas.height !== th) {
        screenTreeCache.canvas.width = tw;
        screenTreeCache.canvas.height = th;
      }
      const tg = screenTreeCache.canvas.getContext("2d");
      tg.clearRect(0, 0, tw, th);
      tg.drawImage(src, 0, 0, tw, th);
      screenTreeCache.key = tKey;
    }

    ctx.save();
    ctx.translate(r.centerX, r.rootY);
    ctx.transform(1, 0, swayRad, 1, 0, 0);
    // 实测银杏 PNG 底部含 1.52% 纯透明边、树根宽座在距底 ~3.0% 处；下沉 3.0% 让双树干严实埋进泥土与落叶里，零悬空缝隙
    ctx.drawImage(screenTreeCache.canvas, -r.w / 2, -r.h * 0.970, r.w, r.h);
    ctx.restore();
  }

  function drawPlanterFront(ctx, theme, worldLight, snowCover, w, h) {
    const p = assetStore.plant;
    const pl = p.planter;
    if (!pl) return;
    const pm = getPlanterMetrics(pl, w);
    const wet = worldState.weather === "rain" || worldState.weather === "fog";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const seasonKey = p.assetKey || worldState.season;
    const fx0 = Math.floor(Math.min(pm.leftX, pm.innerFrontLeftX) - 24);
    const fy0 = Math.floor(Math.min(pm.innerFrontY, p.rect.rootY) - 10);
    const fbw = Math.max(48, Math.ceil(pm.rightEdge - fx0 + 6));
    const fbh = Math.max(32, Math.ceil(pm.groundY - fy0 + 6));
    const frontKey = `${fx0}_${fy0}_${fbw}_${fbh}_${dpr}_${seasonKey}_${wet ? 1 : 0}_${Math.round(snowCover * 10)}_${worldLight.cacheKey}_${Math.round(p.rect.x)}_${Math.round(p.rect.w)}`;

    if (planterFrontCache.key !== frontKey) {
      const cw = Math.ceil(fbw * dpr);
      const ch = Math.ceil(fbh * dpr);
      if (!planterFrontCache.canvas) planterFrontCache.canvas = document.createElement("canvas");
      if (planterFrontCache.canvas.width !== cw || planterFrontCache.canvas.height !== ch) {
        planterFrontCache.canvas.width = cw;
        planterFrontCache.canvas.height = ch;
      }
      const fctx = planterFrontCache.canvas.getContext("2d");
      fctx.setTransform(dpr, 0, 0, dpr, -fx0 * dpr, -fy0 * dpr);
      fctx.clearRect(fx0, fy0, fbw, fbh);
      renderPlanterFrontTo(fctx, p, pm, theme, worldLight, snowCover, wet, seasonKey);
      planterFrontCache.x0 = fx0;
      planterFrontCache.y0 = fy0;
      planterFrontCache.bw = fbw;
      planterFrontCache.bh = fbh;
      planterFrontCache.key = frontKey;
    }

    ctx.drawImage(planterFrontCache.canvas, planterFrontCache.x0, planterFrontCache.y0, planterFrontCache.bw, planterFrontCache.bh);
  }

  function renderPlanterFrontTo(ctx,p,pm,theme,worldLight,snowCover,wet,seasonKey) {
    const pCfg = PLANTS[seasonKey] || PLANTS.ginkgo;
    const frontLeafPal = pCfg.fall ? gradeFoliagePalette(pCfg,worldLight) : null;
    ctx.save();
    paintLayer(ctx,pm,worldLight,true);
    // 3) 下雪时花坛前顶沿平贴薄雪（严格收在水平混凝土前顶唇内部，留出 1px 清晰混凝土前倒角棱，与左斜框无缝衔接）
    if (snowCover > 0.05) {
      const cov = Math.min(1, snowCover / 0.5);
      const rimFrontSnowGrad = ctx.createLinearGradient(0, pm.backTopY, 0, pm.frontTopY);
      rimFrontSnowGrad.addColorStop(0, snowColor(theme, 0.72 * cov));
      rimFrontSnowGrad.addColorStop(1, snowColor(theme, 0.80 * cov));
      ctx.fillStyle = rimFrontSnowGrad;
      ctx.beginPath();
      ctx.moveTo(pm.innerFrontLeftX + 0.4, pm.innerFrontY - 0.5);
      ctx.lineTo(pm.rightEdge, pm.innerFrontY - 0.5);
      ctx.lineTo(pm.rightEdge, pm.frontTopY - 0.8);
      ctx.lineTo(pm.leftX + 1.2, pm.frontTopY - 0.8);
      ctx.closePath();
      ctx.fill();

      // 前顶唇内沿极细冷蓝受雪折线，让薄雪有厚度感又不越过混凝土笔直前棱
      ctx.strokeStyle = snowShadowColor(theme, 0.34 * cov);
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(pm.leftX + 1.2, pm.frontTopY - 0.5);
      ctx.lineTo(pm.rightEdge, pm.frontTopY - 0.5);
      ctx.stroke();
    }

    // 落在混凝土前顶沿（或初雪薄雪面上）的真实扇形银杏落叶（下雪时点缀 3 片，冷白衬金黄极治愈）
    if (pCfg.fall && frontLeafPal) {
      const shapeType = pCfg.shape || "ginkgo";
      [
        [.085,4.3,-.32,false], [.41,4.7,.31,true], [.637,5.1,-.44,false], [.663,3.5,1.1,true],
      ].forEach(([u, sz, rot, isHi], idx) => {
        if (snowCover > 0.05 && idx % 2 === 1) return;
        const lx = pm.innerFrontLeftX + (pm.rightEdge - pm.innerFrontLeftX) * u;
        const ly = pm.innerFrontY + pm.rimFrontH * 0.50;
        const pal = isHi ? frontLeafPal.hi : frontLeafPal.mid;
        drawPlanterLeaf(
          ctx,
          lx,
          ly,
          sz,
          rot,
          0.38,
          pal[idx % pal.length],
          theme.w.night > 0.5 ? "rgba(18, 22, 34, 0.22)" : "rgba(74, 64, 52, 0.16)",
          shapeType
        );
      });
    }

    ctx.restore();
  }

  // 天台物件生长插槽（预留给未来 data/world.json 里的便利店/工作台/信箱等）
  function drawWorldObjects(ctx, g) {
    if (!worldState.worldObjects || !worldState.worldObjects.length) return;
    worldState.worldObjects.forEach((obj) => {
      if (!obj._img || !obj._img.complete) return;
      const x = obj.x * g.w;
      const y = obj.y * g.h;
      const w = (obj.wFrac || 0.14) * g.w;
      const h = (w * obj._img.naturalHeight) / Math.max(1, obj._img.naturalWidth);
      ctx.drawImage(obj._img, x - w * 0.5, y - h, w, h);
    });
  }

  return {
    litter,
    puddle,
    usePlate,
    updatePlantLayout,
    drawNearStatic(ctx, g, sky, worldLight, theme, w, h) {
      updatePlantLayout(w, h);
      // 只要配置了天台底板，首帧即直接使用 getPlateMap 锁定花坛与银杏布局，避免底板加载完成前花坛偏移、加载完突然跳位导致与猫屋出现瞬间裂隙
    if (usePlate() || Boolean(PLATE_ASSETS.floor)) {
        drawPlateFloor(ctx, w, h, worldLight);
      } else {
        const fenceBot = g.railBottomY - g.parapetH;
        ctx.fillStyle = theme.parapetTop;
        ctx.fillRect(0, fenceBot, w, 4);
        ctx.fillStyle = theme.parapetFace;
        ctx.fillRect(0, fenceBot + 4, w, g.parapetH - 4);
      }
      if (!FLAGS.plateMode) drawCoping(ctx, w, h, theme, worldLight, wallFoot);
      drawRooftopSnow(ctx, g, theme, worldLight.snowCover, w, h);
      drawPuddle(ctx);
      if (!FLAGS.plateMode) {
        drawRailing(ctx, w, h, theme, worldLight, sky);
        if (theme.w.night > .075) {
          const house = houseGeometry(g, assetStore.plant.planter, getPlateMap(w, h));
          terraceLights(ctx, g, house, theme.w.night, worldLight.wetness);
        }
      }
    },
    updatePuddle,
    drawPuddleRipples,
    drawSnowMelts,
    updateLitter,
    stampLitter,
    triggerGust,
    drawGustFx,
    drawRoofDynamic(ctx, g, sky, worldLight, theme, shadow, elapsed, swayRad, hooks) {
      if (!FLAGS.plateMode) drawVane(ctx, theme, elapsed, g.w, g.h, g);
      if (!FLAGS.plateMode) {
        if (worldState.season === "ginkgo") {
          drawGroundShadows(ctx, g, shadow, worldLight, assetStore.plant, swayRad);
        } else {
          drawTreeShadow(ctx, g, shadow, swayRad, worldLight);
        }
      }
      if (!FLAGS.plateMode) drawLantern(ctx, g, assetStore.plant.planter, theme.w.night);
      drawWorldObjects(ctx, g);
      drawPlanterBack(ctx, theme, worldLight, shadow, worldLight.snowCover, g.w, g.h);
      if (!FLAGS.plateMode && hooks && hooks.onBehindTree) hooks.onBehindTree(ctx);
      if (!FLAGS.plateMode) drawHeroPlant(ctx, swayRad);

      if (!FLAGS.plateMode && hooks && hooks.onInFrontOfTree) hooks.onInFrontOfTree(ctx);
      drawPlanterFront(ctx, theme, worldLight, worldLight.snowCover, g.w, g.h);
      const p=assetStore.plant;
      if(p.planter && p.rect) sunFlecks(ctx,getPlanterMetrics(p.planter,g.w),p.rect,worldLight,shadow,swayRad);
    },
    invalidateCaches() {
      litter.key = "";
      puddle.bakedKey = "";

      screenTreeCache.key = "";
      planterBackCache.key = "";
      planterFrontCache.key = "";
    },
  };
}
