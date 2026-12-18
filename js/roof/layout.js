// 母图目标是屏幕坐标，先扣除常态舞台居中的 1.005 倍放大，再交给绘制层。
const screen = (x, span) => span / 2 + (x - span / 2) / 1.005;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function baseLayout(g, m) {
  const {w, h} = g;
  const X = x => screen(m.X(x * 1440 / 1672), w);
  const Y = y => screen(h * y / 941, h);
  const rootY = Math.min(Y(794), Y(802) - 8);
  // 原双树顶部透明 13 行，绘制锚点在素材高的 97%。窄屏适当收小，留出左侧湖面。
  const height = Math.min((rootY - Y(292)) / (0.97 - 13 / 1254), w * 0.94);
  const portrait = clamp((1.05 - w / h) / 0.55, 0, 1);
  const width = clamp(m.P * 0.31, height * (0.88 - 0.055 * portrait), height * (1.04 - 0.20 * portrait));
  const center = (X(1333) + X(1388)) / 2 - (0.5515 - 0.5) * width;
  // 同时给猫留出主干左侧落脚和副干右侧绕行的空间。
  const cx = Math.min(center + portrait * w * 0.05, w - width * 0.131 - Math.min(34, w * 0.092));
  const left = Math.min(Math.max(X(1186), 0.57 * w), cx - width * 0.053 - Math.min(48, w * 0.14));
  return {
    rect: {x: cx - width / 2, y: rootY - height, w: width, h: height, centerX: cx, rootY},
    planter: {
      plate: true, leftX: left, rightX: Math.max(m.X(1441), w + 4),
      groundY: Y(847), backGroundY: m.Y(786), hBox: Y(847) - Y(802), soilY: rootY,
      vpX: m.X(720), vpY: h * 0.475,
    },
  };
}

export function placeCushion(g, bed, house, cat, ball) {
  const {w, h, railBottomY, floorH} = g;
  const yDepth = y => (screen(h * y / 941, h) - railBottomY) / floorH;
  // 垫子跟随画幅左侧，避开手机的唱片入口、猫屋门洞及毛线球。
  const bedX = Math.min(house.LB.x - 38 * house.sc, Math.max(96, screen(w * 354 / 1672, w)));
  bed.rx = bedX / w;
  bed.depth = yDepth(854);
  // 只安排开场位置，保留猫自己走动、叼垫子和躲雨的行为。
  if (cat.prevShelter === null) {
    cat.rx = cat.targetRx = Math.max(26, Math.min(screen(w * 298 / 1672, w), bedX - 44)) / w;
    cat.depth = cat.targetDepth = yDepth(w < 520 ? 849 : 862);
    cat.mode = "sit";
    if (w < 520) {
      ball.rx = Math.max(0.34, 130 / w);
      ball.depth = 0.63;
    }
  }
}


// 银杏上下留白和树根位置均按 1254 像素原图计算。
export function nearLayout(g, m) {
  const {rect: old, planter} = baseLayout(g, m);
  const h = old.h * (0.97 - 13 / 1254) / (0.97 - 6 / 1254);
  const w = old.w * (1240 - 14) / 1214;
  const mid = old.x + old.w * (0.493 + 0.610) / 2;
  const x = mid - w * (627 + 775) / (2 * 1254);
  const rect = {x, y: old.rootY - h * 0.97, w, h, centerX: x + w / 2, rootY: old.rootY};
  const front = planter.groundY - planter.hBox;
  const t = (planter.hBox * 30/45) / (front - planter.vpY);
  planter.backGroundY = planter.groundY - t * (planter.groundY - planter.vpY);
  planter.backLeftX = planter.leftX - Math.min(m.P * 37/1672, planter.hBox * .91, g.w * .055);
  return {rect, planter};
}
