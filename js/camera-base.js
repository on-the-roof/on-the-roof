// 2.5D 统一虚拟相机与 18mm 拓扑布局引擎
// 严格对齐 master-vision-autumn-final.jpg 与 SITE_BIBLE.md（45/38/17 黄金比例，预留左右摇镜偏航与移动端聚焦）

import { FLOOR_TOP_FRAC, LAKE_TOP_FRAC, SCENE_ASSETS } from "./config.js";
import { worldState } from "./world-state.js";

const DEG_PER_HILLS_W = 94.0;
const LEIFENG_AZ = 202.0;
const FAR_SHORE_DEPRESSION = 1.3;
const NEAR_SHORE_DEPRESSION = 6.5;

// 天台几何：底部极薄无边界拉通平台
export function getRoofGeometry(w, h) {
  const isNarrow = w < 820;
  const railBottomY = h * (1 - FLOOR_TOP_FRAC);
  const parapetH = Math.max(9, h * 0.0155);
  const railTopY = railBottomY - parapetH - Math.max(32, h * 0.052);
  return {
    w,
    h,
    isNarrow,
    railBottomY,
    parapetH,
    railTopY,
    floorH: h - railBottomY,
  };
}

// 全场景统一相机与 7 层新 2x 西湖风景精准落位坐标
export function getSceneGeometry(w, h) {
  const g = getRoofGeometry(w, h);
  const shoreY = h * (1 - LAKE_TOP_FRAC);        // 远岸水线（距顶 48.5%）
  const fenceBotY = g.railBottomY - g.parapetH;  // 女儿墙顶沿 / 护栏底沿
  const lakeH = Math.max(80, fenceBotY - shoreY);

  // 2.5D 虚拟相机水平偏航（停用桌面鼠标微视差以锁死 4 层静态风景缓存；保留移动端触摸轻环视 panYawDeg）
  const yawPx = -(worldState.panYawDeg / DEG_PER_HILLS_W) * Math.max(w, h * 1.778);
  const panAt = (depth) => yawPx * (1 - depth * 0.65);

  // 全景横向基准：按 16:9 宽屏满幅设计，窄屏保持中心-偏右核心叙事（银杏 + 小白猫 + 雷峰塔）
  const stageW = Math.max(w, h * 1.778);
  const narrowBias = g.isNarrow ? -stageW * 0.045 : 0;
  const stageX = (w - stageW) * 0.5 + narrowBias;

  // 1) 远山（westlake-hills-2x: 5120x380，雷峰塔 u=0.3407）：严格保持 1:1 原始宽高比（绝不压扁），按屏高 0.132 定远近体量，超宽屏左右两侧做无缝镜像延展
  const hillsAspect = SCENE_ASSETS.hills.naturalW / SCENE_ASSETS.hills.naturalH;
  const hillsH = h * 0.132;
  const hillsW = hillsH * hillsAspect;
  const hillsX = (w - hillsW) * 0.5 + narrowBias + panAt(1.0);
  const hillsY = shoreY - hillsH * SCENE_ASSETS.hills.waterlineV + 2;
  const leifengX = hillsX + hillsW * SCENE_ASSETS.hills.pagodaU;

  // 纵向角度映射（供天文太阳坐标换算用）
  const pxPerDegY = lakeH / (NEAR_SHORE_DEPRESSION - FAR_SHORE_DEPRESSION);
  const horizonY = shoreY - FAR_SHORE_DEPRESSION * pxPerDegY;

  function azToX(az) {
    const d = ((az - LEIFENG_AZ + 540) % 360) - 180;
    return leifengX + (d / DEG_PER_HILLS_W) * hillsW;
  }
  function elToY(el) {
    return horizonY - el * pxPerDegY;
  }

  // 相对舞台归一化坐标辅助
  const sx = (u, depth = 0.5) => stageX + stageW * u + panAt(depth);
  const sy = (v) => shoreY + lakeH * v;

  // 2) 三潭印月（小瀛洲，640x200 去棕边裁切 623x147）：纵向压扁 28% 回归低矮伏水绿洲比例，距南岸留出开阔外湖呼吸余量
  const isletFarW = stageW * 0.076;
  const isletFarH = isletFarW * (SCENE_ASSETS.isletFar.crop.h / SCENE_ASSETS.isletFar.crop.w) * 0.72;
  const isletFar = {
    x: sx(0.464, 0.80),
    y: sy(0.056),
    width: isletFarW,
    height: isletFarH,
  };

  // 3) 湖心亭（480x200 去棕边裁切 471x150）：整体缩小约 21% 并纵向压扁 24%，拉开与 300m 小瀛洲的真实尺度反差
  const isletNearW = stageW * 0.038;
  const isletNearH = isletNearW * (SCENE_ASSETS.isletNear.crop.h / SCENE_ASSETS.isletNear.crop.w) * 0.76;
  const isletNear = {
    x: sx(0.528, 0.66),
    y: sy(0.180),
    width: isletNearW,
    height: isletNearH,
  };

  // 4) 苏堤（2880x320）：从正中偏右远岸平缓斜向右边缘，全程在孤山后方
  const sudiStart = { x: sx(0.525, 0.72), y: sy(0.008) };
  const sudiEnd = { x: sx(1.035, 0.72), y: sy(0.285) };
  const sudiW = sudiEnd.x - sudiStart.x;
  const sudiH = sudiW * (SCENE_ASSETS.sudi.naturalH / SCENE_ASSETS.sudi.naturalW);

  // 5) 孤山（1400x380 有效裁切 1392x251）：向上轻推至湖面黄金纵深并微收 3% 体量，使白堤斜线与远岸灭点自然收拢、拉开北里湖呼吸余量
  const gushanW = stageW * 0.198;
  const gushanH = gushanW * (SCENE_ASSETS.gushan.crop.h / SCENE_ASSETS.gushan.crop.w);
  const gushan = {
    x: sx(0.562, 0.44),
    y: sy(0.380),
    width: gushanW,
    height: gushanH,
  };

  // 6) 白堤 & 锦带桥（3200x380）：左下近岸舒展斜向右上方，右端精准对齐孤山左岸衔接点（零缝隙）
  const baiStart = { x: sx(0.025, 0.42), y: sy(0.845) };
  const baiEnd = {
    x: gushan.x + gushan.width * SCENE_ASSETS.gushan.baidiSnapU + 3,
    y: gushan.y + gushan.height * SCENE_ASSETS.gushan.baidiSnapV,
  };
  const baiW = baiEnd.x - baiStart.x;
  // 6) 白堤 & 锦带桥（3200x380 模块化石堤 + 垂柳/碧桃程序排布）：恢复 1:1 原比例，保证石堤厚度与锦带桥拱形舒展
  const baiH = baiW * (SCENE_ASSETS.baidi.naturalH / SCENE_ASSETS.baidi.naturalW);

  // 7) 北山街秋色树冠与民国坡屋顶（5120x520，护栏底沿参考线 y=380）：向下多压 4px 严密藏入女儿墙顶沿后，绝不留缝
  const beishanW = stageW * 1.04;
  const beishanH = beishanW * (SCENE_ASSETS.beishan.naturalH / SCENE_ASSETS.beishan.naturalW);
  const beishanX = stageX - stageW * 0.02 + panAt(0.16);
  const beishanY = fenceBotY - beishanH * SCENE_ASSETS.beishan.railLineV + 4;

  const headingAz = LEIFENG_AZ + ((w * 0.5 - hillsX) / hillsW - SCENE_ASSETS.hills.pagodaU) * DEG_PER_HILLS_W;

  return {
    g,
    w,
    h,
    stageX,
    stageW,
    shoreY,
    fenceBotY,
    lakeH,
    horizonY,
    pxPerDegY,
    pxPerDegX: hillsW / DEG_PER_HILLS_W,
    headingAz,
    azToX,
    elToY,
    panAt,
    hillsX,
    hillsY,
    hillsW,
    hillsH,
    leifengX,
    isletFar,
    isletNear,
    sudi: { x0: sudiStart.x, y0: sudiStart.y, x1: sudiEnd.x, y1: sudiEnd.y, w: sudiW, h: sudiH },
    baidi: { x0: baiStart.x, y0: baiStart.y, x1: baiEnd.x, y1: baiEnd.y, w: baiW, h: baiH },
    gushan,
    beishan: { x: beishanX, y: beishanY, w: beishanW, h: beishanH },
  };
}

// 1440×900 参考系映射（用于现有天台底板与内置种植池无缝对齐）
export function getPlateMap(w, h) {
  const ky = h / 900;
  const kx = Math.max(w / 1440, ky * 0.83);
  const P = 1440 * kx;
  const ox = P > w + 0.5 ? Math.min(0, Math.max(w - P, w * 0.75 - 0.794 * P)) : 0;
  return {
    kx,
    ky,
    ox,
    P,
    X: (x) => ox + x * kx,
    Y: (y) => y * ky,
  };
}
