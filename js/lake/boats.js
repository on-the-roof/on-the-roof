import { themeMix } from "../world-light.js";

// 每种船只建一次局部轮廓。方向、大小、起伏和各层颜色仍由当前帧决定。
function makeShape(half, tour) {
  const hull = new Path2D();
  hull.moveTo(-half, -0.6);
  hull.lineTo(half - 2.2, -0.6);
  hull.lineTo(half + 0.9, -1.9);
  hull.quadraticCurveTo(half - 0.4, 0.8, half - 3.2, tour ? 2.4 : 1.6);
  hull.lineTo(-half + 2.1, tour ? 2.4 : 1.6);
  hull.closePath();

  const shadow = new Path2D();
  shadow.ellipse(0, 2.2, half * 0.96, tour ? 1.8 : 1.15, 0, 0, Math.PI * 2);

  const wake = new Path2D();
  if (tour) {
    wake.moveTo(-half * 0.55, 1.5);
    wake.quadraticCurveTo(-half * 1.55, 0.8, -half * 2.65, -1.1);
    wake.moveTo(-half * 0.55, 1.8);
    wake.quadraticCurveTo(-half * 1.55, 2.6, -half * 2.60, 4.2);
  } else {
    wake.moveTo(-half * 0.65, 1.6);
    wake.quadraticCurveTo(-half * 1.15, 1.4, -half * 1.55, 1.0);
    wake.moveTo(-half * 0.65, 1.7);
    wake.quadraticCurveTo(-half * 1.15, 1.9, -half * 1.50, 2.3);
  }
  return { half, hull, shadow, wake };
}

export const boatShapes = {
  tour: makeShape(18, true),
  scull: makeShape(6.4, false),
  covered: makeShape(7.8, false),
};
const half = boatShapes.tour.half;
export const tourWash = new Path2D();
tourWash.moveTo(-half * 0.78, 0.7);
tourWash.lineTo(-half * 2.35, -0.4);
tourWash.lineTo(-half * 2.35, 3.2);
tourWash.lineTo(-half * 0.78, 2.3);
tourWash.closePath();

const cabinWall = new Path2D("M-12 -.6L-11.4 -8L5.6 -8L7.2 -.6");
const cabinRoof = new Path2D("M-13 -7.7L-11.5 -9.3L5.2 -9.3L7.5 -7.7");
export const canopy = new Path2D("M-4.7 -.6Q-4.3 -4.2 -1.8 -4.2L2.5 -4.2Q4.4 -4.2 5 -.6Z");
export const classicWall = new Path2D("M-13 -.5L-12.4 -4.8L6.4 -4.8Q8 -4 9 -.5");
export const classicRoof = new Path2D("M-15 -4.6Q-12 -6.6 -6 -6.7Q5 -7 9 -4.8Q-2 -5.2 -15 -4.6");

// 同一帧共用昼夜混色结果。每条船仍按自己的纵深叠加雾色。
export function boatPalette(theme) {
  return {
    hull: themeMix(theme, [48, 65, 76], [68, 51, 50], [22, 28, 44]),
    wood: themeMix(theme, [136, 111, 84], [126, 86, 68], [42, 42, 57]),
    cabin: themeMix(theme, [223, 213, 181], [213, 176, 143], [77, 70, 79]),
    glass: themeMix(theme, [78, 104, 110], [100, 88, 94], [32, 40, 60]),
    shadow: themeMix(theme, [38, 98, 132], [58, 66, 88], [10, 18, 34]),
    ivory: themeMix(theme, [255, 245, 214], [251, 202, 149], [90, 82, 86]),
    roof: themeMix(theme, [255, 222, 150], [246, 165, 116], [102, 81, 82]),
  };
}

export function paintCabin(ctx, ivory, roof, glass, wood) {
  ctx.fillStyle = wood;
  ctx.fillRect(-14, -1.6, 27, 1.1);
  ctx.fillStyle = ivory;
  ctx.fill(cabinWall);
  ctx.fillStyle = glass;
  ctx.fillRect(-10.8, -6.5, 4.4, 5);
  ctx.fillRect(-4.5, -6.5, 4.4, 5);
  ctx.fillRect(2, -6.5, 2.9, 5);
  ctx.fillStyle = roof;
  ctx.fill(cabinRoof);
}

// 每艘船用同一张小光斑，灯芯、窗格保留清晰的暖色。无需逐帧模糊整张画布。
let halo;
function lampHalo() {
  if (halo) return halo;
  halo = document.createElement("canvas");
  halo.width = halo.height = 48;
  const g = halo.getContext("2d");
  const falloff = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  falloff.addColorStop(0, "rgba(255,210,135,.66)");
  falloff.addColorStop(.37, "rgba(255,176,88,.29)");
  falloff.addColorStop(1, "rgba(255,164,80,0)");
  g.fillStyle = falloff;
  g.fillRect(0, 0, 48, 48);
  return halo;
}

// 灯影跟着水面，灯芯跟着船身。风起时横向打散，近船的倒影更长。
export function paintLampTrail(ctx, type, depth, time, seed, power, wind) {
  const alpha = ctx.globalAlpha;
  const large = type === "tour";
  const x = type === "scull" ? 4 : large ? -2 : 0;
  const lines = depth < .2 ? 3 : large ? 7 : 5;
  const wave = time * (1.15 + wind * .7) + seed;
  const span = (large ? 10 : 5) * (1 - .32 * wind);
  ctx.fillStyle = "#ffc071";
  for (let i = 0; i < lines; i++) {
    const t = i / lines;
    const drift = Math.sin(wave + i * 2.46);
    const width = span * (1 - .68 * t) * (.8 + .3 * drift);
    ctx.globalAlpha = alpha * power * (.56 - .41 * t) * (.8 + .2 * Math.cos(wave - i * 1.7));
    ctx.fillRect(x - width * .5 + drift * (1 + 4 * wind) * (.25 + t),
      3 + i * (1.7 + depth * 1.6) + .45 * drift, width, 1.3 - .55 * t);
  }
  ctx.globalAlpha = alpha;
}

export function paintBoatLights(ctx, type, tallCabin, depth, power, seed) {
  const alpha = ctx.globalAlpha;
  const lit = alpha * power;
  const far = depth < .2;
  ctx.globalAlpha = lit;
  ctx.fillStyle = "#ffe3a4";
  if (type === "tour") {
    const y = tallCabin ? -6.5 : -4.4;
    const h = tallCabin ? 5 : 2.8;
    ctx.drawImage(lampHalo(), -19, -13, 33, 19);
    ctx.fillRect(-4.5, y, 4.4, h);
    if (!far) {
      ctx.globalAlpha = lit * (.76 + .13 * Math.sin(seed));
      ctx.fillRect(-10.8, y, 4.4, h);
      ctx.globalAlpha = lit * .65;
      ctx.fillRect(2, y, 2.9, h);
      ctx.globalAlpha = lit;
      ctx.fillStyle = "#fff1c1";
      ctx.fillRect(14, -2.6, 2.2, 1.9);
      ctx.fillRect(-16, -2.1, 1.6, 1.5);
    }
  } else if (type === "covered") {
    ctx.drawImage(lampHalo(), -8, -8, 16, 12);
    ctx.fillRect(-3.2, -3.1, 6.4, 1.65);
  } else {
    ctx.drawImage(lampHalo(), -.5, -6.8, 9, 9);
    ctx.fillRect(3.25, -3.1, 1.7, 2.1);
  }
  ctx.globalAlpha = alpha;
}
