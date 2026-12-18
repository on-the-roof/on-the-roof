// 夜灯与天色同步。地面投光合入天台静态层，猫走过时自然挡住光。
const houseOnly = new URLSearchParams(location.search).get("lamps") === "house";

export function lampLevel(night) {
  const t = Math.max(0, Math.min(1, (night - .075) / .68));
  return t * t * (3 - 2 * t);
}

function glow(c, x, y, rx, ry, power) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  c.globalAlpha *= power;
  const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, "#ffdb91");
  light.addColorStop(.21, "rgba(255,182,92,.73)");
  light.addColorStop(.57, "rgba(250,144,70,.25)");
  light.addColorStop(1, "rgba(244,136,68,0)");
  c.fillStyle = light;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// 在猫屋前后两片木板各自的缓存上着色，保留门洞内小猫和软垫的遮挡关系。
export function eaveLight(c, hg, front, level) {
  if (level <= 0) return;
  const cx = (hg.boardX + hg.backX) * .5;
  c.save();
  c.globalAlpha = level;
  c.globalCompositeOperation = "source-atop";
  glow(c, cx, 815, 40, 40, front ? .37 : .65);
  if (front) {
    glow(c, hg.boardX + 1, 830, 55, 36, .2);
    c.fillStyle = "rgba(255,205,124,.60)";
    c.fillRect(hg.boardX, 812, 1.2, 31);
  } else {
    // 光源藏在斜檐下，只有一截暖色灯罩可见。
    const x = hg.backX + (hg.boardX - hg.backX) * .37;
    const y = 813;
    c.globalCompositeOperation = "source-over";
    glow(c, x, y + 1, 15, 17, .53);
    c.fillStyle = "#edaa53";
    c.beginPath();
    c.roundRect(x - 2.5, y - 2, 5, 6, 2);
    c.fill();
    c.fillStyle = "#fff2bc";
    c.beginPath();
    c.roundRect(x - 1.9, y - 1.7, 3.8, 4.6, 1.6);
    c.fill();
    c.fillStyle = "#865346";
    c.fillRect(x - 2.9, y - 2.5, 5.8, 1.15);
  }
  c.restore();
}

function smallLantern(c) {
  // 暗铜提梁、磨砂玻璃和贴地底座。
  c.fillStyle = "rgba(23,20,43,.46)";
  c.beginPath();
  c.ellipse(0, .5, 11, 2.4, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#614849";
  c.lineWidth = 1.3;
  c.beginPath();
  c.arc(0, -18, 5.1, Math.PI, 2 * Math.PI);
  c.stroke();
  c.fillStyle = "#483744";
  c.beginPath();
  c.roundRect(-6.6, -17.4, 13.2, 17.6, 2.2);
  c.fill();
  const glass = c.createLinearGradient(-5, 0, 5, 0);
  glass.addColorStop(0, "#f2a257");
  glass.addColorStop(.43, "#ffefb0");
  glass.addColorStop(1, "#ed9756");
  c.fillStyle = glass;
  c.beginPath();
  c.roundRect(-5.2, -15.5, 10.4, 12.2, 1.5);
  c.fill();
  c.fillStyle = "#70483c";
  c.fillRect(-7, -17.8, 14, 2.4);
  c.fillRect(-7, -3.1, 14, 1.6);
  c.fillStyle = "#be8252";
  c.fillRect(-5, -18.4, 10, 1);
  glow(c, 0, -9, 21, 23, .33);
}

// 提灯单独贴在地面落叶之上、猫的下方，避免积叶盖住灯罩。
let lantern;
export function drawLantern(ctx, g, planter, night) {
  if (houseOnly || night <= .075 || !planter) return;
  if (!lantern) {
    lantern = document.createElement("canvas");
    lantern.width = lantern.height = 144;
    const c = lantern.getContext("2d");
    c.setTransform(3, 0, 0, 3, 72, 99);
    smallLantern(c);
  }
  const {x, y, size} = lanternPosition(g, planter.backGroundY, planter.hBox);
  ctx.save();
  ctx.globalAlpha = .78 * lampLevel(night);
  ctx.drawImage(lantern, x - 24 * size, y - 33 * size, 48 * size, 48 * size);
  ctx.restore();
}

function lanternPosition(g, back, hBox) {
  const sc = Math.min(hBox / 45, g.w * .26 / 88);
  return {x: g.w * (g.w < 600 ? .065 : .115), y: back + 14 * sc, size: Math.min(sc * .89, g.w / 570)};
}

export function terraceLights(ctx, g, house, night, wetness) {
  const power = lampLevel(night);
  if (power <= 0) return;
  const {doorCx, doorCy, sc} = house;
  const {x, y, size} = lanternPosition(g, house.planterBackGroundY, house.hBox);
  ctx.save();
  ctx.globalAlpha = power;
  ctx.globalCompositeOperation = "screen";
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, house.planterBackGroundY - sc * 2, g.w, g.h);
  ctx.clip();
  ctx.translate(doorCx, doorCy + sc * 4);
  ctx.transform(sc, 0, -1.1 * sc, sc, 0, 0);
  glow(ctx, -5, 1, 124, 45, .29);
  glow(ctx, -8, 0, 67, 24, .38);
  if (wetness > .01) glow(ctx, 9, 14, 20, 38, wetness * .25);
  ctx.restore();
  if (!houseOnly) {
    ctx.translate(x, y);
    ctx.scale(size, size);
    glow(ctx, 12, 1, 146, 44, .21);
    glow(ctx, 2, 0, 52, 16, .4);
    if (wetness > .01) glow(ctx, 0, 10, 11, 38, wetness * .25);
  }
  ctx.restore();
}
