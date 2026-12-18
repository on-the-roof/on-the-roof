// Z2-sky & Z3：天空远中景微生命层（飞机/夜航灯、断桥风筝、西湖水鸟与黄昏归鸟、晴夜偶发流星）+ 全屏高 DPR 前景飘落与降水层

import { FLOOR_TOP_FRAC } from "./config.js";
import { assetStore } from "./assets.js";
import { getRoofGeometry } from "./camera.js";
import { drawLeafShape } from "./roof-scene.js";
import { colStr, themeMix } from "./world-light.js";
import { createSkyDirector } from "./sky-director.js";
import { worldState } from "./world-state.js";
import { viewH, viewW } from "./viewport.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// 高空民航多条边缘航线（避开正中标语留白区 [0.26..0.74, 0.16..0.40]，呈现萧山航路真实的远空掠过感）
const PLANE_ROUTES = [
  { x0: 0.02, y0: 0.23, x1: 0.46, y1: 0.035, dur: 44 }, // 左上斜升出顶
  { x0: 0.96, y0: 0.19, x1: 0.48, y1: 0.035, dur: 42 }, // 右上斜升出顶
  { x0: 0.05, y0: 0.095, x1: 0.88, y1: 0.062, dur: 52 }, // 高空顶缘左→右平掠
  { x0: 0.92, y0: 0.105, x1: 0.12, y1: 0.068, dur: 50 }, // 高空顶缘右→左平掠
  { x0: 0.25, y0: 0.33, x1: -0.04, y1: 0.13, dur: 38 }, // 左侧远空斜向西北爬升
];

export function createAtmoFx() {
  const drops = Array.from({ length: 150 }, (_, idx) => {
    // 景深分层：0=远景细碎雪(48%)，1=中景主飘雪(40%)，2=近景柔焦大片雪(12%)
    const depth = idx < 72 ? 0 : idx < 132 ? 1 : 2;
    return {
      x: Math.random(),
      y: Math.random(),
      len: 14 + Math.random() * 18,
      speed: 0.72 + Math.random() * 0.45,
      depth,
      r: depth === 0 ? 0.85 + Math.random() * 0.55 : depth === 1 ? 1.45 + Math.random() * 0.85 : 2.35 + Math.random() * 1.15,
      phase: Math.random() * Math.PI * 2,
      freq: 0.65 + Math.random() * 0.9,
      drift: 0.7 + Math.random() * 0.6,
    };
  });

  function spawnLeaf(initial) {
    let sx = 0.76 + Math.random() * 0.15;
    let sy = 0.34 + Math.random() * 0.28;
    const w = viewW() || 1280;
    const h = viewH() || 800;
    const p = assetStore.plant;
    if (!initial && p.spawnUVs.length > 0 && p.rect.w > 0) {
      const sp = p.spawnUVs[Math.floor(Math.random() * p.spawnUVs.length)];
      sx = (p.rect.x + sp.u * p.rect.w) / w;
      sy = (p.rect.y + sp.v * p.rect.h) / h;
    } else if (initial) {
      sx = 0.14 + Math.random() * 0.78;
      sy = 0.32 + Math.random() * 0.62;
    }
    return {
      x: sx,
      y: sy,
      vx: 0.022 + Math.random() * 0.030,
      vy: 0.017 + Math.random() * 0.022,
      size: 4.0 + Math.random() * 3.6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.1,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.008 + Math.random() * 0.012,
      flip: Math.random() * Math.PI * 2,
      colIdx: Math.floor(Math.random() * 3),
      landedY: 1 - FLOOR_TOP_FRAC + 0.02 + Math.random() * (FLOOR_TOP_FRAC - 0.03),
      restTime: 0,
      fading: false,
      catForced: false,
      batVx: 0,
      batVy: 0,
    };
  }

  const fallingLeaves = Array.from({ length: 30 }, () => spawnLeaf(true));

  // === 1. 高空民航飞机状态（白天凝结尾迹 / 夜晚闪烁航行灯，永远最多 1 架） ===
  const plane = {
    active: false,
    routeIdx: Math.floor(Math.random() * PLANE_ROUTES.length),
    progress: 0,
    dur: 46,
    fade: 0,
    strobeOffset: Math.random() * 1.4,
  };

  function launchPlane(opening) {
    if (plane.active) return false;
    const w = worldState.weather;
    // 低云厚时飞机在云上看不见（尾迹不能画到云前面）
    if (!(w === "clear" || (w === "cloudy" && worldState.cloudLow < 0.5))) return false;
    let nextIdx = Math.floor(Math.random() * PLANE_ROUTES.length);
    if (nextIdx === plane.routeIdx) nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (PLANE_ROUTES.length - 1))) % PLANE_ROUTES.length;
    plane.routeIdx = nextIdx;
    // 开场固定走左上斜升，第一眼就在开阔天空里
    if (opening) plane.routeIdx = nextIdx = 0;
    const rt = PLANE_ROUTES[nextIdx];
    plane.active = true;
    plane.progress = 0;
    plane.dur = rt.dur * (0.90 + Math.random() * 0.22);
    if (opening) plane.dur = 34;
    plane.strobeOffset = Math.random() * 1.35;
    return true;
  }

  // === 2. 西湖飞鸟生态（首帧即在开阔湖天滑翔，推门第一眼可见；后续波次错峰入场，右向波次从银杏树后直接穿出不白飞） ===
  function makeBirdItem({ x, y, vy, dir, speed, size, gliding }) {
    return {
      vis: 0, // 入场淡入
      x,
      y,
      vy,
      dir,
      speed,
      size,
      phase: Math.random() * Math.PI * 2,
      flapTimer: 1.0 + Math.random() * 2.4,
      gliding,
      glideDur: 2.2 + Math.random() * 2.2,
      flapDur: 1.8 + Math.random() * 1.6,
      glideBlend: gliding ? 0.15 : 0.85,
    };
  }

  const dayWave = {
    active: false,
    lastDir: 1,
    birds: [],
  };

  function spawnDayBirdWave() {
    const dir = Math.random() < 0.65 ? -dayWave.lastDir : dayWave.lastDir;
    dayWave.lastDir = dir;
    // 2–3 只白鹭/水鸟结伴，前后错落
    const roll = Math.random();
    const count = roll < 0.55 ? 2 : 3;
    const baseY = 0.335 + Math.random() * 0.085; // 贴近远山上空与湖面上方低中空，完全避开中央大字
    const baseSpeed = 0.0072 + Math.random() * 0.0026;
    // 从左进场贴左缘；从右往左进场直接从双干银杏树冠后方（x≈0.74）优雅穿出，不在树后盲飞 40 秒
    const startX = dir > 0 ? -0.03 : 0.75;
    dayWave.birds = Array.from({ length: count }, (_, i) =>
      makeBirdItem({
        x: startX - dir * (i * (0.022 + Math.random() * 0.014)),
        y: baseY + (i - (count - 1) * 0.5) * (0.012 + Math.random() * 0.008),
        vy: (Math.random() - 0.5) * 0.0012,
        dir,
        speed: baseSpeed * (0.94 + Math.random() * 0.12),
        size: (6.2 - i * 0.5) * (0.90 + Math.random() * 0.22),
        gliding: Math.random() < 0.45,
      })
    );
    dayWave.active = true;
  }

  // 独立错峰远景微鸟槽（首帧同步在远湖中右落位一只远鸟呼应，后续 1–2 只错峰掠过）
  const farWave = {
    active: false,
    lastDir: -1,
    birds: [],
  };

  function spawnFarBirdWave() {
    const dir = Math.random() < 0.70 ? -farWave.lastDir : farWave.lastDir;
    farWave.lastDir = dir;
    const count = Math.random() < 0.55 ? 1 : 2;
    const baseY = 0.355 + Math.random() * 0.075;
    const baseSpeed = 0.0056 + Math.random() * 0.0018;
    const startX = dir > 0 ? -0.03 : 0.74;
    farWave.birds = Array.from({ length: count }, (_, i) =>
      makeBirdItem({
        x: startX - dir * (i * (0.018 + Math.random() * 0.012)),
        y: baseY + (i - (count - 1) * 0.5) * 0.009,
        vy: (Math.random() - 0.5) * 0.0008,
        dir,
        speed: baseSpeed * (0.94 + Math.random() * 0.12),
        size: (3.3 - i * 0.3) * (0.90 + Math.random() * 0.20),
        gliding: Math.random() < 0.50,
      })
    );
    farWave.active = true;
  }

  // 一轮飞鸟：主波次 + 远景微鸟一起出场。刚转为白天的第一轮固定在开阔湖天（避开标语与银杏）
  function spawnLakeBirds(arrival) {
    if (dayWave.active || farWave.active) return false;
    if (!arrival) {
      spawnDayBirdWave();
      spawnFarBirdWave();
      return true;
    }
    dayWave.birds = [
      makeBirdItem({ x: 0.23, y: 0.352, vy: -0.0004, dir: 1, speed: 0.0080, size: 6.4, gliding: false }),
      makeBirdItem({ x: 0.192, y: 0.368, vy: -0.0003, dir: 1, speed: 0.0077, size: 5.6, gliding: true }),
    ];
    farWave.birds = [
      makeBirdItem({ x: 0.56, y: 0.388, vy: 0.0002, dir: -1, speed: 0.0058, size: 3.3, gliding: true }),
    ];
    dayWave.lastDir = 1;
    farWave.lastDir = -1;
    dayWave.active = farWave.active = true;
    return true;
  }

  // 单只鸟的剪影（主翼 + 极细受光背脊）
  function drawBird(ctx, bx, by, size, flap, darkRgb, lightRgb, alpha) {
    const lw = Math.max(1.1, size * 0.23);
    ctx.lineCap = "round";
    ctx.strokeStyle = colStr(darkRgb, alpha);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(bx - size, by + flap);
    ctx.quadraticCurveTo(bx - size * 0.44, by - size * 0.42, bx, by);
    ctx.quadraticCurveTo(bx + size * 0.44, by - size * 0.42, bx + size, by + flap);
    ctx.stroke();
    ctx.strokeStyle = colStr(lightRgb, alpha * 0.55);
    ctx.lineWidth = Math.max(0.65, lw * 0.45);
    ctx.beginPath();
    ctx.moveTo(bx - size * 0.88, by + flap - 0.65);
    ctx.quadraticCurveTo(bx - size * 0.42, by - size * 0.42 - 0.65, bx, by - 0.65);
    ctx.quadraticCurveTo(bx + size * 0.42, by - size * 0.42 - 0.65, bx + size * 0.88, by + flap - 0.65);
    ctx.stroke();
  }

  // === 穿过标语 ROOF 的 O：前半程画在文字后面的 mid 画布，到 O 心后改画在文字前面的小画布 ===
  const thread = { active: false, t: 0, o: null, w: 0, h: 0, front: null };
  const THREAD_IN = 11;
  const THREAD_OUT = 10;

  // 找到标语里 "roof" 第二个 O 的屏幕中心与字面尺寸
  function measureRoofO() {
    const hero = document.getElementById("hero");
    const line = hero?.querySelector(".hero-line");
    const node = line && [...line.childNodes].find((n) => n.nodeType === 3);
    const idx = node ? node.data.toLowerCase().indexOf("roof") : -1;
    if (idx < 0) return null;
    const range = document.createRange();
    range.setStart(node, idx + 2);
    range.setEnd(node, idx + 3);
    const r = range.getBoundingClientRect();
    if (!r.width) return null;
    const spacing = parseFloat(getComputedStyle(line).letterSpacing) || 0;
    const glyphW = Math.max(6, r.width - spacing);
    return { x: r.left + glyphW / 2, y: r.top + r.height / 2, glyphW, hero };
  }

  function launchThreadBird() {
    if (thread.active || document.body.matches(".shelf-open, .view-only")) return false;
    const o = measureRoofO();
    if (!o) return false;
    Object.assign(thread, { active: true, t: 0, o, w: viewW(), h: viewH(), seed: Math.random() * 6 });
    return true;
  }

  function endThread() {
    thread.active = false;
    thread.front?.remove();
    thread.front = null;
  }

  function cubic(a, b, c, d, u) {
    const v = 1 - u;
    return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
  }

  function renderThreadBird(ctx, { w, h, dt, darkRgb, lightRgb, alpha }) {
    if (!thread.active) return;
    thread.t += dt;
    if (w !== thread.w || h !== thread.h || thread.t >= THREAD_IN + THREAD_OUT) {
      endThread();
      return;
    }
    const { o, t } = thread;
    const passed = t >= THREAD_IN;
    const u = passed ? (t - THREAD_IN) / THREAD_OUT : t / THREAD_IN;
    // 两段三次贝塞尔在 O 心处切线与速度连续：从左下湖面斜升，穿过 O，朝右上飞远
    const kx = 0.04 * w;
    const ky = -0.026 * h;
    const rOut = THREAD_OUT / THREAD_IN;
    const x = passed
      ? cubic(o.x, o.x + kx * rOut, o.x + 0.09 * w, o.x + 0.14 * w, u)
      : cubic(o.x - 0.16 * w, o.x - 0.11 * w, o.x - kx, o.x, u);
    const y = passed
      ? cubic(o.y, o.y + ky * rOut, o.y - 0.06 * h, o.y - 0.08 * h, u)
      : cubic(o.y + 0.09 * h, o.y + 0.075 * h, o.y - ky, o.y, u);
    // 体型与湖上的鸟一致；穿过 O 时翼展刚好小于字腔
    const atO = Math.max(2.6, Math.min(6, o.glyphW * 0.22));
    const size = passed ? atO + (6.4 - atO) * u : atO * (0.65 + 0.35 * u);
    const fade = passed ? Math.min(1, (1 - u) / 0.3) : Math.min(1, u / 0.15);
    const a = Math.min(1, alpha * 1.15) * fade;
    if (a <= 0.01) return;
    // 穿字时收翼滑翔，其余时间轻扇
    const nearO = Math.exp(-Math.pow((t - THREAD_IN) / 0.9, 2));
    const flap = (Math.sin(t * 4.6 + thread.seed) * (1 - nearO * 0.8) - nearO * 0.2) * size * 0.44;

    // 文字前的小画布只覆盖 O 到标语右侧一小块；飞出后回到 mid 画布（可被银杏自然遮挡）
    const boxW = 0.16 * w;
    const boxH = 0.12 * h;
    const inBox = passed && x < o.x + boxW - 24 && y > o.y - boxH + 24;
    if (inBox) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!thread.front) {
        const c = document.createElement("canvas");
        c.className = "hero-bird";
        c.setAttribute("aria-hidden", "true");
        c.width = Math.ceil((boxW + 30) * dpr);
        c.height = Math.ceil((boxH + 30) * dpr);
        const hr = o.hero.getBoundingClientRect();
        c.style.cssText = `left:${o.x - 30 - hr.left}px;top:${o.y - boxH - hr.top}px;width:${boxW + 30}px;height:${boxH + 30}px`;
        o.hero.appendChild(c);
        thread.front = c;
      }
      const fc = thread.front.getContext("2d");
      fc.setTransform(dpr, 0, 0, dpr, 0, 0);
      fc.clearRect(0, 0, boxW + 30, boxH + 30);
      drawBird(fc, x - (o.x - 30), y - (o.y - boxH), size, flap, darkRgb, lightRgb, a);
      return;
    }
    if (thread.front) {
      thread.front.remove();
      thread.front = null;
    }
    // .world-stage 常态放大 1.005 倍，这里反算回画布坐标，保证与文字严丝合缝
    const k = document.body.classList.contains("shelf-open") ? 1 : 1.005;
    ctx.save();
    drawBird(ctx, w / 2 + (x - w / 2) / k, h / 2 + (y - h / 2) / k, size, flap, darkRgb, lightRgb, a);
    ctx.restore();
  }

  const duskFlock = {
    active: false,
    birds: [],
  };

  function spawnDuskFlock(opening) {
    if (duskFlock.active) return false;
    // 傍晚一小群 4–6 只极小深剪影归鸟，从湖心偏上空斜斜落向南山/孤山树林
    const count = 4 + Math.floor(Math.random() * 3);
    const dir = opening || Math.random() < 0.6 ? 1 : -1; // 开场固定从左侧开阔天空进，避免被银杏挡住
    const startX = dir > 0 ? 0.06 + Math.random() * 0.18 : 0.72 + Math.random() * 0.18;
    const startY = 0.27 + Math.random() * 0.06;
    const baseSpeed = 0.0085 + Math.random() * 0.0022;
    duskFlock.birds = Array.from({ length: count }, (_, i) => ({
      x: startX - dir * (i * 0.015 + Math.random() * 0.009),
      y: startY + (Math.random() - 0.5) * 0.024,
      dir,
      vx: dir * baseSpeed * (0.94 + Math.random() * 0.12),
      vy: 0.0024 + Math.random() * 0.0010, // 缓慢斜降归林
      size: 2.8 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      maxAge: 28 + Math.random() * 8,
    }));
    duskFlock.active = true;
    return true;
  }

  // === 3. 断桥/白堤方向风筝（平时 1 只，节假日/春秋晴暖午后偶见 2 只，平滑收放线） ===
  let kitesInited = false;
  const kites = [
    {
      baseU: 0.162,
      baseV: 0.305,
      anchorU: 0.118,
      scale: 1.0,
      seed: 0.7,
      accent: [212, 102, 86], // 淡朱砂传统纸鸢点缀
      vis: 0,
      isSecondary: false,
    },
    {
      baseU: 0.238,
      baseV: 0.355,
      anchorU: 0.195,
      scale: 0.76,
      seed: 3.9,
      accent: [96, 148, 186], // 淡雾青远风筝点缀
      vis: 0,
      isSecondary: true,
    },
  ];

  // === 4. 晴夜偶发单颗流星（极细极淡，每次仅 1 颗） ===
  const meteor = {
    active: false,
    x0: 0.2,
    y0: 0.08,
    dx: 0.10,
    dy: 0.06,
    age: 0,
    dur: 0.65,
  };

  function launchMeteor() {
    if (worldState.weather !== "clear") return false;
    // 选高空左偏角或右偏角，避开月亮（右侧 0.70, 0.22）和中央标语
    const leftSide = Math.random() < 0.62;
    meteor.x0 = leftSide ? 0.10 + Math.random() * 0.24 : 0.78 + Math.random() * 0.14;
    meteor.y0 = 0.05 + Math.random() * 0.10;
    const dir = leftSide ? 1 : -1;
    meteor.dx = dir * (0.075 + Math.random() * 0.055);
    meteor.dy = 0.042 + Math.random() * 0.036;
    meteor.age = 0;
    meteor.dur = 0.56 + Math.random() * 0.22;
    meteor.active = true;
    return true;
  }

  // 绘制单个断桥日漫水粉小风筝（菱形纸鸢 + 柔软飘尾 + 顺风斜垂进北山街树梢的极细风筝线）
  function drawKite(ctx, k, { w, h, cam, elapsed, worldLight, theme }) {
    if (k.vis <= 0.01) return;
    const windSpeed = Math.max(1.0, Math.min(8.5, worldState.windSpeed || 2.8));
    const windDir = worldState.windDirX < 0 ? -1 : 1;
    const sc = k.scale * Math.max(0.76, Math.min(1.22, w / 1440));
    const motionK = reduceMotion.matches ? 0 : 1;

    // 真实阵风拉扯节律：阵风拉高 + 顿一下回正 + 轻微侧摆
    const t = elapsed * (0.52 + windSpeed * 0.045) + k.seed;
    // 与银杏轻摆同一阵风（main.js 的 plantSway 相位），风筝晚一拍跟上
    const treeWind = Math.min(worldState.windSpeed, 8);
    const gustPulse = Math.pow(0.5 + 0.5 * Math.sin((elapsed - 0.9) * (0.78 + treeWind * 0.09) + k.seed * 0.1), 2.0);
    const swayX = motionK * (Math.sin(t * 1.15) * 10.5 + Math.sin(t * 2.35 + k.seed) * 3.2 + gustPulse * 7.5 * windDir);
    const swayY = motionK * (-gustPulse * 8.5 + Math.cos(t * 1.38 + k.seed) * 4.2);

    // 收放线升降位移：刚升起或准备收线时顺着风筝线方向斜向降落入树梢
    const launchDrop = (1 - k.vis) * 58;
    const kx = w * k.baseU + swayX - (1 - k.vis) * 26 * windDir;
    const ky = h * k.baseV + swayY + launchDrop;

    // 锚点落在左下白堤断桥/北山街树梢后方（因画在 mctx 树梢之前，线尾自然隐没在树冠背后）
    const anchorX = w * k.anchorU - windDir * w * 0.025;
    const anchorY = Math.min(cam ? cam.fenceBotY - 4 : h * 0.80, h * 0.80);

    // 柔和空气透视着色（随昼/黄昏自动过渡，绝不生硬惨白）
    const bodyRgb = themeMix(theme, [246, 242, 232], [244, 214, 194], [156, 170, 194]);
    const accentRgb = themeMix(theme, k.accent, [218, 134, 114], [110, 128, 158]);
    const hazeFade = worldState.weather === "cloudy" ? 0.84 : 1.0;
    const alpha = k.vis * hazeFade * (1 - worldLight.night * 0.72);

    ctx.save();

    // 1) 极淡顺风悬垂风筝线（从风筝腰部一路垂进树梢，中段随风微弯，向下渐淡融入湖天）
    const midX = (kx + anchorX) * 0.5 - windDir * (14 + gustPulse * 10);
    const midY = (ky + anchorY) * 0.5 + 18;
    const lineGrad = ctx.createLinearGradient(kx, ky, anchorX, anchorY);
    lineGrad.addColorStop(0, colStr(bodyRgb, alpha * 0.30));
    lineGrad.addColorStop(0.55, colStr(bodyRgb, alpha * 0.14));
    lineGrad.addColorStop(1, colStr(bodyRgb, alpha * 0.03));
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = Math.max(0.55, 0.68 * sc);
    ctx.beginPath();
    ctx.moveTo(kx, ky + 3.0 * sc);
    ctx.quadraticCurveTo(midX, midY, anchorX, anchorY);
    ctx.stroke();

    // 2) 风筝本体与柔软飘尾
    const tilt = windDir * (0.20 + gustPulse * 0.18) + motionK * Math.sin(t * 2.1) * 0.09;
    ctx.translate(kx, ky);
    ctx.rotate(tilt);

    // 柔软细长飘尾（随风正弦波轻拂，带 2 个极微色点结）
    const tailLen = 22 * sc;
    const w1 = motionK * Math.sin(elapsed * 4.2 + k.seed) * 3.8 * sc;
    const w2 = motionK * Math.sin(elapsed * 4.2 - 1.5 + k.seed) * 5.2 * sc;
    ctx.strokeStyle = colStr(bodyRgb, alpha * 0.62);
    ctx.lineWidth = Math.max(0.7, 0.85 * sc);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 6.0 * sc);
    ctx.bezierCurveTo(
      -windDir * 3.2 * sc + w1,
      6.0 * sc + tailLen * 0.38,
      -windDir * 6.5 * sc + w2,
      6.0 * sc + tailLen * 0.72,
      -windDir * 9.5 * sc + w2 * 1.15,
      6.0 * sc + tailLen
    );
    ctx.stroke();

    // 飘尾上两颗极微小蝴蝶结色点
    ctx.fillStyle = colStr(accentRgb, alpha * 0.72);
    ctx.beginPath();
    ctx.arc(-windDir * 3.8 * sc + w1 * 0.72, 6.0 * sc + tailLen * 0.44, 0.95 * sc, 0, Math.PI * 2);
    ctx.arc(-windDir * 6.8 * sc + w2 * 0.85, 6.0 * sc + tailLen * 0.76, 0.82 * sc, 0, Math.PI * 2);
    ctx.fill();

    // 经典纸鸢菱形主体（略带微弧顶肩，暖白底 + 淡色中翼点缀）
    const kw = 5.0 * sc;
    const khTop = 5.2 * sc;
    const khBot = 6.8 * sc;
    ctx.fillStyle = colStr(bodyRgb, alpha * 0.86);
    ctx.beginPath();
    ctx.moveTo(0, -khTop);
    ctx.quadraticCurveTo(kw * 0.86, -khTop * 0.18, kw, 0.2 * sc);
    ctx.lineTo(0, khBot);
    ctx.lineTo(-kw, 0.2 * sc);
    ctx.quadraticCurveTo(-kw * 0.86, -khTop * 0.18, 0, -khTop);
    ctx.closePath();
    ctx.fill();

    // 纸鸢上部淡色装饰色块（极克制水粉笔触，一眼辨识）
    ctx.fillStyle = colStr(accentRgb, alpha * 0.76);
    ctx.beginPath();
    ctx.moveTo(0, -khTop * 0.86);
    ctx.lineTo(kw * 0.62, 0.0);
    ctx.lineTo(0, khBot * 0.22);
    ctx.lineTo(-kw * 0.62, 0.0);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  let birdVis = 0; // 雨雪来时鸟群加速飞走淡出，而不是凭空消失
  let kiteClock = 0;
  let kiteFlying = true;
  let kiteSwitchAt = 600 + Math.random() * 600;
  const director = createSkyDirector({
    lakeBirds: spawnLakeBirds,
    threadBird: launchThreadBird,
    duskFlock: spawnDuskFlock,
    plane: launchPlane,
    meteor: launchMeteor,
  });

  // === Z2-sky：绘制天空远中景生命（调用在 mctx 上，位于远山之上、白堤/北山街/双干银杏/标题文字之下） ===
  function renderSkyLife(ctx, { w, h, cam, elapsed, dt, worldLight, theme }) {
    const weather = worldState.weather;
    const isClearOrCloudy = weather === "clear" || weather === "cloudy";
    const isPrecip = weather === "rain" || weather === "snow";
    const isCloudy = weather === "cloudy";
    const isClearDeepNight = weather === "clear" && worldLight.night > 0.72;
    const birdsAllowed = !isPrecip && worldLight.night < 0.56;

    if (!reduceMotion.matches) {
      // 等风景素材就位再开场，避免第一场在空白画面上演完
      const ready = Boolean(assetStore.scene.hills?.baked);
      director.update(dt, {
        ready,
        birdsOk: birdsAllowed,
        planeOk: isClearOrCloudy && worldState.hour >= 6 && worldState.hour < 23.5,
        meteorOk: isClearDeepNight,
        isNight: worldLight.night >= 0.56,
        busyBirds: dayWave.active || farWave.active || duskFlock.active || thread.active,
        busyPlane: plane.active,
      });
    }

    // --- 1) 高空民航飞机（白天凝结尾迹 + 夜晚闪烁航行灯） ---
    const targetPlaneVis = isClearOrCloudy ? 1 : 0;
    plane.fade += (targetPlaneVis - plane.fade) * Math.min(1, dt * 1.8);

    if (!reduceMotion.matches) {
      if (plane.active) {
        plane.progress += dt / Math.max(10, plane.dur);
        if (plane.progress >= 1.32) plane.active = false;
      }
    }

    if (plane.active && plane.fade > 0.02) {
      const rt = PLANE_ROUTES[plane.routeIdx];
      const p = plane.progress;
      const headT = Math.min(1.06, p);
      const tailSpan = 0.28;
      const tailT = Math.max(0, p - tailSpan);

      const x1 = w * (rt.x0 + (rt.x1 - rt.x0) * headT);
      const y1 = h * (rt.y0 + (rt.y1 - rt.y0) * headT);
      const x0 = w * (rt.x0 + (rt.x1 - rt.x0) * tailT);
      const y0 = h * (rt.y0 + (rt.y1 - rt.y0) * tailT);

      // 首尾自然淡入淡出
      const edgeFade = Math.min(1, p / 0.10) * Math.max(0, Math.min(1, (1.30 - p) / 0.24));
      const cloudMul = isCloudy ? 0.62 : 1.0;
      const nightAmt = Math.max(0, Math.min(1, (worldLight.night - 0.36) / 0.26));
      const dayAmt = 1 - nightAmt;

      // 白天 & 黄昏：柔和淡白/浅金高空凝结尾迹 + 极微小反光机身点
      if (dayAmt > 0.02 && edgeFade > 0.01) {
        const trailRgb = themeMix(theme, [252, 254, 255], [255, 224, 202], [180, 198, 225]);
        const baseA = plane.fade * edgeFade * cloudMul * dayAmt;
        const headVisible = p <= 1.02 ? 1 : Math.max(0, 1 - (p - 1.02) / 0.12);

        ctx.save();
        ctx.lineCap = "round";
        // 外层宽散雾尾
        const softGrad = ctx.createLinearGradient(x0, y0, x1, y1);
        softGrad.addColorStop(0, colStr(trailRgb, 0));
        softGrad.addColorStop(0.55, colStr(trailRgb, baseA * 0.14));
        softGrad.addColorStop(0.92, colStr(trailRgb, baseA * 0.24));
        softGrad.addColorStop(1, colStr(trailRgb, baseA * 0.10 * headVisible));
        ctx.strokeStyle = softGrad;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // 内层纤细锐尾迹
        const coreGrad = ctx.createLinearGradient(x0, y0, x1, y1);
        coreGrad.addColorStop(0, colStr(trailRgb, 0));
        coreGrad.addColorStop(0.72, colStr(trailRgb, baseA * 0.22));
        coreGrad.addColorStop(1, colStr(trailRgb, baseA * 0.48 * headVisible));
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // 极微小高空飞机亮点（飞出画幅后不再绘制）
        if (headVisible > 0.05) {
          ctx.fillStyle = colStr(trailRgb, baseA * 0.82 * headVisible);
          ctx.beginPath();
          ctx.arc(x1, y1, 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 夜晚：高空远班机极微弱航行灯（常亮暖白小点 + 每 1.35 秒轻闪一次微红防撞灯，不拖白线）
      if (nightAmt > 0.02 && p <= 1.02 && edgeFade > 0.01) {
        const navA = plane.fade * Math.min(1, p / 0.08, (1.02 - p) / 0.10) * cloudMul * nightAmt;
        const strobeCycle = (elapsed + plane.strobeOffset) % 1.35;
        const redFlash = strobeCycle < 0.11 ? Math.sin((strobeCycle / 0.11) * Math.PI) : 0;

        ctx.save();
        // 微弱常亮冷白航行灯 + 柔晕
        ctx.fillStyle = `rgba(220, 232, 255, ${(navA * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x1, y1, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(244, 248, 255, ${(navA * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x1, y1, 0.95, 0, Math.PI * 2);
        ctx.fill();

        // 间歇轻闪红灯
        if (redFlash > 0.04) {
          ctx.fillStyle = `rgba(255, 118, 108, ${(navA * redFlash * 0.34).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x1, y1, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 146, 134, ${(navA * redFlash * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x1, y1, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // --- 2) 晴夜偶发单颗流星（仅 clear + 深夜，由 sky-director 安排，在高空偏角瞬逝一颗极细银白光迹） ---
    if (!reduceMotion.matches) {
      if (meteor.active) {
        meteor.age += dt;
        if (meteor.age >= meteor.dur) {
          meteor.active = false;
        }
      }
    }
    if (meteor.active && isClearDeepNight) {
      const mT = Math.min(1, meteor.age / meteor.dur);
      const ease = 1 - Math.pow(1 - mT, 1.7);
      const tailEase = Math.max(0, ease - 0.34);
      const mx1 = w * (meteor.x0 + meteor.dx * ease);
      const my1 = h * (meteor.y0 + meteor.dy * ease);
      const mx0 = w * (meteor.x0 + meteor.dx * tailEase);
      const my0 = h * (meteor.y0 + meteor.dy * tailEase);
      const mAlpha = Math.sin(mT * Math.PI) * 0.72;

      ctx.save();
      ctx.lineCap = "round";
      const mg = ctx.createLinearGradient(mx0, my0, mx1, my1);
      mg.addColorStop(0, "rgba(218, 232, 255, 0)");
      mg.addColorStop(0.75, `rgba(226, 238, 255, ${(mAlpha * 0.42).toFixed(3)})`);
      mg.addColorStop(1, `rgba(255, 255, 255, ${mAlpha.toFixed(3)})`);
      ctx.strokeStyle = mg;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(mx0, my0);
      ctx.lineTo(mx1, my1);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${(mAlpha * 0.92).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx1, my1, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- 3) 西湖飞鸟：白日自然波次滑翔水鸟 + 黄昏归鸟小群（非雨雪、非深夜） ---
    const isFog = weather === "fog";
    const birdFade = isFog ? 0.48 : 1.0;
    birdVis += ((birdsAllowed ? 1 : 0) - birdVis) * Math.min(1, dt * 0.9);
    if (birdVis < 0.03 && !birdsAllowed) {
      birdVis = 0;
      dayWave.active = false;
      farWave.active = false;
      duskFlock.active = false;
      if (thread.active) endThread();
    }
    const flee = birdsAllowed ? 1 : 4;

    // 3a) 湖面飞鸟：滑翔与轻扇交替（主波次 + 远景微鸟）
    const stepBirdWave = (wave) => {
      if (!wave.active || reduceMotion.matches) return;
      let anyInBounds = false;
      for (let i = 0; i < wave.birds.length; i++) {
        const b = wave.birds[i];
        b.vis = Math.min(1, b.vis + dt / 1.6);
        b.x += b.dir * b.speed * dt * flee;
        b.y += b.vy * dt;
        b.flapTimer -= dt;
        if (b.flapTimer <= 0) {
          b.gliding = !b.gliding;
          b.flapTimer = b.gliding ? b.glideDur * (0.75 + Math.random() * 0.5) : b.flapDur * (0.75 + Math.random() * 0.5);
        }
        const targetGlide = b.gliding ? 0 : 1;
        b.glideBlend += (targetGlide - b.glideBlend) * Math.min(1, dt * 3.5);
        // 右侧 0.8 之后已在银杏树冠背后看不见，视为离场
        if (b.dir > 0 ? b.x < 0.8 : b.x > -0.02) anyInBounds = true;
      }
      if (!anyInBounds) wave.active = false;
    };
    stepBirdWave(dayWave);
    stepBirdWave(farWave);

    if ((dayWave.active || farWave.active || thread.active) && birdVis > 0.02) {
      // 白羽随天光转暖，沿用原来的雾雨能见度和飞行节奏
      const darkRgb = themeMix(theme, [255, 255, 254], [255, 242, 224], [207, 217, 235]);
      const lightRgb = themeMix(theme, [255, 255, 255], [255, 251, 241], [234, 242, 254]);
      const alpha =
        (worldLight.duskWeight > 0.35 ? 0.68 : isCloudy ? 0.72 : 0.74) *
        birdFade * birdVis * (1 - Math.max(0, Math.min(1, (worldLight.night - 0.32) / 0.24)));
      const drawWave = (wave, alphaMul) => {
        if (!wave.active) return;
        ctx.save();
        wave.birds.forEach((b) => {
          const a = alpha * alphaMul * b.vis;
          if (a <= 0.02) return;
          const by = (b.y + Math.sin(elapsed * 0.72 + b.phase) * 0.008) * h;
          const flap = (Math.sin(elapsed * 4.6 + b.phase) * b.glideBlend - (1 - b.glideBlend) * 0.22) * (b.size * 0.44);
          drawBird(ctx, b.x * w, by, b.size, flap, darkRgb, lightRgb, a);
        });
        ctx.restore();
      };
      drawWave(farWave, 0.78);
      drawWave(dayWave, 1.0);
      renderThreadBird(ctx, { w, h, dt: dt * (flee > 1 ? 2 : 1), darkRgb, lightRgb, alpha });
    }

    // 3b) 黄昏归鸟小群（跟随当天真实日落，由 sky-director 安排；已起飞的会飞完）
    if (!reduceMotion.matches) {
      if (duskFlock.active) {
        let anyAlive = false;
        const maxY = cam ? (cam.shoreY - 4) / Math.max(1, h) : 0.44;
        for (let i = 0; i < duskFlock.birds.length; i++) {
          const b = duskFlock.birds[i];
          b.age += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.age < b.maxAge && b.y < maxY + 0.02 && b.x > -0.05 && b.x < 1.05) {
            anyAlive = true;
          }
        }
        if (!anyAlive) duskFlock.active = false;
      }
    }

    if (duskFlock.active && birdVis > 0.02) {
      const maxY = cam ? (cam.shoreY - 4) / Math.max(1, h) : 0.44;
      const flockRgb = themeMix(theme, [255, 255, 254], [255, 241, 218], [202, 215, 233]);
      ctx.save();
      ctx.lineCap = "round";
      duskFlock.birds.forEach((b) => {
        const fadeIn = Math.min(1, b.age / 2.2);
        const fadeOut = Math.max(0, Math.min(1, (maxY - b.y) / 0.045, (b.maxAge - b.age) / 3.0));
        const a = fadeIn * fadeOut * 0.56 * birdFade * birdVis;
        if (a <= 0.02) return;
        const bx = b.x * w;
        const by = (b.y + Math.sin(elapsed * 1.1 + b.phase) * 0.004) * h;
        const flap = Math.sin(elapsed * 6.2 + b.phase) * (b.size * 0.45);
        ctx.strokeStyle = colStr(flockRgb, a);
        ctx.lineWidth = Math.max(0.7, b.size * 0.25);
        ctx.beginPath();
        ctx.moveTo(bx - b.size, by + flap);
        ctx.quadraticCurveTo(bx - b.size * 0.42, by - b.size * 0.36, bx, by);
        ctx.quadraticCurveTo(bx + b.size * 0.42, by - b.size * 0.36, bx + b.size, by + flap);
        ctx.stroke();
      });
      ctx.restore();
    }

    // --- 4) 断桥/白堤方向风筝：晴天、有风、白天才放；飞 10–20 分钟收线歇一会儿再放，节假日晴午后偶有第二只 ---
    const windOk = worldState.windSpeed >= 1.2 && worldState.windSpeed <= 8.0;
    const hour = worldState.hour;
    const dayTimeOk = hour >= worldState.sunriseHour + 1.5 && hour <= worldState.sunsetHour + 0.2 && worldLight.night < 0.34;
    kiteClock += dt;
    if (kiteClock >= kiteSwitchAt) {
      kiteClock = 0;
      kiteFlying = !kiteFlying;
      kiteSwitchAt = kiteFlying ? 600 + Math.random() * 600 : 240 + Math.random() * 240;
    }
    const mainKiteWanted = weather === "clear" && windOk && dayTimeOk && kiteFlying;
    const secondKiteWanted = mainKiteWanted && worldState.holiday && hour >= 13.0 && hour <= 16.5;

    kites.forEach((k) => {
      const wanted = k.isSecondary ? secondKiteWanted : mainKiteWanted;
      const target = wanted ? 1 : 0;
      if (!kitesInited) {
        k.vis = target;
      } else {
        const rate = wanted ? 0.55 : 0.85;
        k.vis += (target - k.vis) * Math.min(1, dt * rate);
        if (Math.abs(target - k.vis) < 0.004) k.vis = target;
      }
      if (k.vis > 0.01) {
        drawKite(ctx, k, { w, h, cam, elapsed, worldLight, theme });
      }
    });
    // 留 1.5 秒等杭州实况到位，再锁定首帧风筝状态
    if (elapsed > 1.5) kitesInited = true;
  }

  // === Z3：全屏高 DPR 前景飘落（银杏叶/樱花瓣）、阵风掀叶、天台水洼涟漪、三层景深雨雪 ===
  let lastWasFullClear = true;
  let rainVis = worldState.weather === "rain" ? 1 : 0;
  let snowVis = worldState.weather === "snow" ? 1 : 0;

  function render(ctx, { w, h, elapsed, dt, windMul, worldLight, theme, roofScene }) {
    // 降水渐入渐出权重：切到雨/雪时 ~0.95s 从稀疏渐强，停雨/雪时 ~0.65s 让空中剩余雨雪自然落完淡出
    const targetRain = worldState.weather === "rain" ? 1 : 0;
    const targetSnow = worldState.weather === "snow" ? 1 : 0;
    if (reduceMotion.matches) {
      rainVis = targetRain;
      snowVis = targetSnow;
    } else {
      const rainRate = targetRain > rainVis ? 1.15 : 1.65;
      const snowRate = targetSnow > snowVis ? 1.05 : 1.45;
      rainVis += (targetRain - rainVis) * Math.min(1, dt * rainRate * 2.4);
      snowVis += (targetSnow - snowVis) * Math.min(1, dt * snowRate * 2.4);
      if (Math.abs(targetRain - rainVis) < 0.008) rainVis = targetRain;
      if (Math.abs(targetSnow - snowVis) < 0.008) snowVis = targetSnow;
    }

    const isPrecip = rainVis > 0.01 || snowVis > 0.01;
    if (isPrecip || lastWasFullClear) {
      ctx.clearRect(0, 0, w, h);
      lastWasFullClear = isPrecip;
    } else {
      // 非雨雪天飘叶仅活跃在树冠顶沿以下，动态对齐银杏树顶，跳过上方空白天空清屏且绝不留残影
      const pRect = assetStore.plant.rect;
      const plantTop = pRect && pRect.y > 0 ? pRect.y - 24 : h * 0.24;
      const clearTop = Math.max(0, Math.min(Math.floor(h * 0.24), Math.floor(plantTop)));
      ctx.clearRect(0, clearTop, w, h - clearTop);
    }

    const leafWind = worldState.windDirX * 0.85 + (worldState.windDirX < 0 ? -0.15 : 0.15);
    const leafBatDrag = Math.exp(-3.8 * dt);
    const drawAllLeaves = theme.foliage.fall;
    const leafAlpha = worldLight.night > 0.55 ? 0.66 : 0.94;
    const plq = assetStore.plant.planter;

    // 1) 同源飘落银杏叶 / 樱花瓣
    for (let i = 0; i < fallingLeaves.length; i++) {
      const lf = fallingLeaves[i];
      if (!drawAllLeaves && !lf.catForced) continue;

      if (lf.y >= lf.landedY && lf.restTime === 0 && plq && lf.x * w > plq.leftX - 4 && lf.x * w < plq.rightX + 4 && lf.y * h < plq.groundY + 2) {
        lf.landedY = (plq.groundY + 3 + Math.random() * 10) / h;
      }

      if (lf.y < lf.landedY) {
        lf.x += (lf.vx * windMul * leafWind + Math.sin(elapsed * 1.15 + lf.swayPhase) * lf.swayAmp + (lf.batVx || 0)) * dt;
        lf.y += (lf.vy + (worldState.weather === "rain" ? 0.014 : 0) + (lf.batVy || 0)) * dt;
        if (lf.batVx) {
          lf.batVx *= leafBatDrag;
          if (Math.abs(lf.batVx) < 0.002) lf.batVx = 0;
        }
        if (lf.batVy) {
          lf.batVy *= leafBatDrag;
          if (Math.abs(lf.batVy) < 0.002) lf.batVy = 0;
        }
        lf.rot += lf.rotSpeed * dt;
        lf.rotSpeed += (0 - lf.rotSpeed) * (Math.abs(lf.rotSpeed) > 3.2 ? 1 - Math.exp(-2.4 * dt) : 0);
        lf.flip += 1.65 * dt;
      } else {
        lf.restTime += dt;
        lf.x += lf.vx * 0.12 * windMul * leafWind * dt;
        if (drawAllLeaves && lf.restTime > 1.0 && !lf.fading && roofScene.litter.inited) {
          if (
            roofScene.litter.credit >= 1 &&
            roofScene.stampLitter(
              { x: lf.x, y: lf.y, size: lf.size, rot: lf.rot, colIdx: lf.colIdx, hi: i % 3 === 0, flat: 0.34 },
              worldLight,
              theme,
              w,
              h
            )
          ) {
            roofScene.litter.credit -= 1;
            fallingLeaves[i] = spawnLeaf(false);
            continue;
          }
          lf.fading = true;
        }
        if (lf.restTime > 2.8) {
          fallingLeaves[i] = spawnLeaf(false);
          continue;
        }
      }

      if (lf.x < -0.05 || lf.x > 1.05 || lf.y > 1.04) {
        fallingLeaves[i] = spawnLeaf(false);
        continue;
      }

      const pal = i % 3 === 0 ? theme.foliage.hi : theme.foliage.mid;
      const fadeOut = lf.restTime > 1.9 ? Math.max(0, 1 - (lf.restTime - 1.9) / 0.9) : 1;
      drawLeafShape(
        ctx,
        lf.x * w,
        lf.y * h,
        lf.size,
        lf.rot,
        lf.restTime > 0 ? 0.34 : Math.cos(lf.flip),
        pal[lf.colIdx % pal.length],
        leafAlpha * fadeOut,
        theme.foliage.shape
      );
    }

    // 2) 大风掀飞地面落叶 & 雨天水洼涟漪 & 雪天地面雪落微融点
    roofScene.drawGustFx(ctx, worldLight, theme, w, h, dt);
    roofScene.drawPuddleRipples(ctx, w, h, dt);
    roofScene.drawSnowMelts?.(ctx, getRoofGeometry(w, h), theme, w, h, dt);

    // 3) 降水（三层景深细雨丝 / 三层景深雪花，带渐入渐出空气呼吸感）
    if (rainVis > 0.01) {
      // 江南细雨：远景淡密烟雨丝 + 中景主斜雨 + 极少数近景细长雨丝，随昼/昏/夜自动受色
      const rainRgb = themeMix(theme, [232, 240, 248], [228, 212, 218], [148, 168, 200]);
      const rainStyles = [
        colStr(rainRgb, 0.15 * rainVis),
        colStr(rainRgb, 0.26 * rainVis),
        colStr(rainRgb, 0.34 * rainVis),
      ];
      const rainWidths = [0.65, 0.90, 1.15];
      const rainSpeeds = [1.18, 1.58, 2.02];
      const rainLenMul = [0.68, 1.0, 1.38];

      ctx.lineCap = "round";
      for (let layer = 0; layer < 3; layer++) {
        ctx.strokeStyle = rainStyles[layer];
        ctx.lineWidth = rainWidths[layer];
        ctx.beginPath();
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (d.depth !== layer) continue;
          d.y += d.speed * dt * rainSpeeds[layer];
          d.x += dt * (0.09 + layer * 0.035) * leafWind;
          if (d.y > 1.05) {
            d.y = -0.05;
            d.x = -0.12 + Math.random() * 1.24;
          }
          const len = d.len * rainLenMul[layer];
          const rx = d.x * w;
          const ry = d.y * h;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + len * 0.16 * leafWind, ry + len);
        }
        ctx.stroke();
      }
    }
    if (snowVis > 0.01) {
      // 江南清冽微雪：三层景深飘雪 + 昼/昏/夜统一柔光受色（夜雪呈静谧月白冷蓝，不惨白刺眼）
      const snowRgb = themeMix(theme, [246, 250, 255], [240, 224, 228], [154, 174, 206]);
      const layerStyles = [
        colStr(snowRgb, 0.34 * snowVis),
        colStr(snowRgb, 0.64 * snowVis),
        colStr(snowRgb, 0.80 * snowVis),
      ];
      const haloStyle = colStr(snowRgb, 0.24 * snowVis);
      const speedScale = [0.068, 0.118, 0.175];
      const swayScale = [0.008, 0.015, 0.022];

      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = layerStyles[layer];
        ctx.beginPath();
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (d.depth !== layer) continue;
          d.y += d.speed * dt * speedScale[layer];
          d.x += (Math.sin(elapsed * d.freq + d.phase) * swayScale[layer] + leafWind * 0.016 * (0.65 + layer * 0.35) * d.drift) * dt;
          if (d.x < -0.05) d.x += 1.1;
          else if (d.x > 1.05) d.x -= 1.1;
          if (d.y > 1.03) {
            d.y = -0.03;
            d.x = Math.random();
          }
          const sx = d.x * w;
          const sy = d.y * h;
          ctx.moveTo(sx + d.r, sy);
          ctx.arc(sx, sy, d.r, 0, Math.PI * 2);
        }
        ctx.fill();

        // 近景极少数大雪片补一圈极淡柔光边，增强空气景深
        if (layer === 2) {
          ctx.fillStyle = haloStyle;
          ctx.beginPath();
          for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            if (d.depth !== 2) continue;
            const sx = d.x * w;
            const sy = d.y * h;
            const hr = d.r * 1.85;
            ctx.moveTo(sx + hr, sy);
            ctx.arc(sx, sy, hr, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }
  }

  return {
    fallingLeaves,
    spawnLeaf,
    renderSkyLife,
    render,
  };
}
