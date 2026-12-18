// 天台和天文坐标沿用基础投影。按 1672 × 941 母图和舞台的 1.005 倍放大校准湖岸。
import { getSceneGeometry as project } from "./camera-base.js";
export { getPlateMap, getRoofGeometry } from "./camera-base.js";
import { SCENE_ASSETS } from "./config.js";
import { worldState } from "./world-state.js";
import "./lake/beishan.js";
import * as baidi from "./lake/baidi-geometry.js";
import * as sudi from "./lake/sudi.js";
import { frame } from "./lake/gushan.js";
import { frames } from "./lake/islets.js";
import { bankLift } from "./lake/terrain.js";

baidi.setup(SCENE_ASSETS.baidi);

export function getSceneGeometry(w, h) {
  const c = project(w, h);
  const portrait = Math.min(1, Math.max(0, (.95 - w / h) / .4));
  const sx = c.stageW / 1681.4;
  const sy = h / (941 * 1.005);
  const X = x => c.stageX + c.stageW * .5 + (x - 836) * sx;
  const Y = y => h * .5 + (y - 470.5) * sy;
  if (portrait > 0) {
    const street = SCENE_ASSETS.beishan;
    const red = c.beishan.x + c.beishan.w * street.modular.villaLayout[1].x / street.naturalW;
    c.beishan.x += (w * .32 + c.panAt(.16) - red) * portrait;
  }

  const b = c.baidi;
  const shift = -.047 * c.stageW * portrait;
  b.x0 = X(baidi.left) + shift + c.panAt(.42);
  b.y0 = Y(750);
  b.x1 = X(baidi.right) + shift + c.panAt(.44);
  b.y1 = Y(677);
  b.w = b.x1 - b.x0;
  b.h = 380 * baidi.sy * sy;

  if (worldState.season !== "ginkgo") {
    const bank = SCENE_ASSETS.gushan;
    c.gushan.x = b.x1 - c.gushan.width * bank.baidiSnapU - 3;
    c.gushan.y = b.y1 - c.gushan.height * bank.baidiSnapV;
    return c;
  }
  // 白堤近端不动，桥头抬回原站的水位。孤山以接岸点为中心等比缩小，倒影随岛投影。
  b.y1 = Y(634.5);
  const islandScale = .87;
  Object.assign(c.gushan, {
    x: b.x1 + (frame.left - baidi.right) * sx * islandScale,
    y: b.y1 + (frame.top - 677) * sy * islandScale,
    width: frame.width * sx * islandScale, height: frame.height * sy * islandScale,
  });
  // 竖屏的两座小岛向左让开树冠，最左石塔仍留在画内。
  const narrow = Math.max(0, Math.min(1, (.98 - w / h) / .44));
  for (const [key, f] of Object.entries(frames)) {
    const ideal = (key === "isletNear" ? 83 : 38) * narrow;
    const limit = (X(836) - 13) / sx - (836 - 760.6);
    const offset = key === "isletFar" ? Math.min(ideal, limit) : ideal;
    const waterY = Y(f.water - f.lift);
    const width = f.w * sx * f.scale;
    Object.assign(c[key], {
      x: X(f.x + f.w / 2 - offset) + c.panAt(f.depth) - width / 2,
      y: waterY - (f.water - f.y) * sy * f.scale,
      width, height: f.h * sy * f.scale, waterY,
    });
  }
  const x0 = X(sudi.left) + c.panAt(.72);
  const x1 = X(sudi.right) + c.panAt(.72);
  c.sudi = {
    x0, x1, y0: Y(sudi.water(sudi.left)), y1: Y(sudi.water(sudi.right)),
    w: x1 - x0, h: 320 * sudi.unit * sy,
  };
  c.hillsY -= bankLift * c.hillsH;
  return c;
}
