import { objectFeet } from "./roof/contact.js";
import { railTop } from "./roof/railing.js";
import { placeCushion } from "./roof/layout.js";
import {paintHouse,houseGeometry} from "./roof/house.js";
import {paintBed,bedScale} from "./roof/cushion.js";
import {paintBowl} from "./roof/bowl.js";
import {chooseSpot,restoreSpot} from "./roof/cushion-spots.js";
// 小白猫生活系统（完整 16 种自主行为状态机 + 2D 柔和骨骼 + 猫屋/棉麻圆垫/食盆/毛线球交互）
// 接入统一世界光照与冷蓝柔和地影，零 Three.js 依赖

import { FLAGS, LAKE_TOP_FRAC, PLATE_ASSETS, PLANTS } from "./config.js";
import { assetStore } from "./assets.js";
import { getPlateMap, getRoofGeometry } from "./camera.js";
import { colStr, smooth01, themeMix } from "./world-light.js";
import { worldState } from "./world-state.js";
import { viewH, viewOffsetY, viewW } from "./viewport.js";

const ROOF_PLATE = {
  planter: { leftX: 1008, rightX: 1441, treeCenterX: 1143.75, frontTopY: 782.5, groundY: 828.0, backGroundY: 786.0, soilY: 771.0 },
};

export let inspectNearScene;
export function createCatLife({ fallingLeaves, yarnBallHit, floorInteract, onPetPurr }) {
  const state = worldState;
  const PLATE_MODE = FLAGS.plateMode;
      // 4. 天台小物件与白猫的日常
      // =========================
      const catProps = {
        house: { rx: 0.088, depth: 0.24 },
        bed: { rx: 0.585, depth: 0.28 },
        bowl: { rx: 0, depth: 0 },
        ball: { rx: 0.34, depth: 0.52, vx: 0, vy: 0, rot: 0.4, rollAngle: 0, tailDir: -1, tailNodes: [] },
        cushionLoc: "yard" // "yard" 露天晒太阳 | "mouth" 叼在嘴里 | "house" 铺在猫屋里
      };
      const BALL_LEFT = 0.09;
      const BALL_BACK = 0.26;
      const BALL_FRONT = 0.74;
      const BALL_DRAG = 2.85;
      const YARN_TAIL_COUNT = 6;
      const reduceCatMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const PAW_DURATION = 0.72;
      const PAW_CONTACT = PAW_DURATION - 0.28;
      // 微俯视天台地面的纵深透视折算比（屏幕纵向 1px 约对应横向 2.5px 的真实地面深度）
      const CAT_PERSP_Y = 2.5;
      const cat = {
        rx: 0.46,
        depth: 0.42,
        targetRx: 0.46,
        targetDepth: 0.42,
        dir: 1,
        facing: 1,
        mode: "loaf_ground",
        intent: "none",
        timer: 14 + Math.random() * 10,
        phase: 0,
        travel: 0,
        speed: 0,
        effort: 0,
        trotMix: 0,
        gallopMix: 0,
        preferTrot: false,
        vyRatio: 0,
        sitBlend: 1,
        crouchBlend: 0,
        pawTrack: null,
        curiousUntil: 0,
        playHits: 0,
        playerPlay: false,
        ballSide: -1,
        restIn: 95 + Math.random() * 75,
        hungryIn: 140 + Math.random() * 120,
        playIn: 170 + Math.random() * 130,
        leapCooldown: 120 + Math.random() * 90,
        leap: null,
        landElapsed: 0,
        houseElapsed: 0,
        houseDir: 1,
        // 躲雨时在屋里的两种姿势：doorMix 0 = 蜷在屋里睡，1 = 趴在门口、前半身探出门外看雨；nookTimer 控制两者轮换
        doorMix: 0,
        doorWant: false,
        nookTimer: 0,
        prevShelter: null,
        shookForRain: false,
        rollCooldown: 150 + Math.random() * 110,
        lakeCooldown: 45 + Math.random() * 40,
        roofCooldown: 130 + Math.random() * 100,
        planterCooldown: 165 + Math.random() * 120,
        globalActCooldown: 20 + Math.random() * 16,
        high: null,
        petCount: 0,
        petUntil: 0,
        sleepNudge: 0,
        petHearts: [],
        snowPrints: [],
        lastSnowPrintTravel: 0,
        snowPrintSide: 1,
        actionElapsed: 0,
        actionDuration: 1
      };

      function catGroundPoint(g, item) {
        return {
          x: item.rx * g.w,
          y: g.railBottomY + g.floorH * item.depth,
          scale: (0.76 + item.depth * 0.42) * Math.max(0.85, Math.min(1.12, g.h / 820))
        };
      }

      function ballRightLimit(g) {
        const houseSc = catGroundPoint(g, catProps.house).scale;
        return Math.max(BALL_LEFT + 0.18, Math.min(0.57, catProps.house.rx - 52 * houseSc / g.w));
      }

      // 初始化或重建毛线球 6 节点柔性线头（默认在砖面上自然盘出一个松弛小 S 弯）
      function initYarnTail(g) {
        const b = catProps.ball;
        const p = catGroundPoint(g, b);
        const sc = p.scale;
        const nodes = [];
        for (let i = 0; i < YARN_TAIL_COUNT; i++) {
          const t = i / (YARN_TAIL_COUNT - 1);
          const ox = b.tailDir * (4.4 + i * 3.0) * sc;
          const oy = (Math.sin(t * Math.PI * 1.45) * 2.4 - 0.6) * sc;
          nodes.push({ x: p.x + ox, y: p.y + oy, vx: 0, vy: 0 });
        }
        b.tailNodes = nodes;
      }

      // 每帧迭代更新 6 节点柔性毛线尾：随球体 2D 滚动路径自然拖尾、弯折、甩尾并缓缓停稳
      function stepYarnTail(dt, g) {
        const b = catProps.ball;
        if (!b.tailNodes || b.tailNodes.length !== YARN_TAIL_COUNT) {
          initYarnTail(g);
        }
        const p = catGroundPoint(g, b);
        const sc = p.scale;
        const nodes = b.tailNodes;
        const spd = Math.hypot(b.vx, b.vy);
        const backX = spd > 3 ? -b.vx / spd : b.tailDir;
        const backY = spd > 3 ? -b.vy / spd : 0;

        // 锚点 0 贴在毛线球行进反方向的底沿，随球滚动微摆
        const anchorX = p.x + backX * 4.5 * sc;
        const anchorY = p.y - 0.8 * sc + backY * 1.6 * sc;
        nodes[0].x = anchorX;
        nodes[0].y = anchorY;

        const segLen = 3.1 * sc;
        const damp = Math.exp(-9.5 * dt);
        for (let i = 1; i < nodes.length; i++) {
          const n = nodes[i];
          // 滚动时赋予轻柔惯性微甩，停下时平滑贴地阻尼静止
          if (spd > 8) {
            const whip = Math.sin(b.rot * 2.4 - i * 0.9) * Math.min(1, spd / 120) * 14 * sc * dt;
            n.vx += (-backY * whip);
            n.vy += (backX * whip * 0.42);
          }
          n.x += n.vx * dt;
          n.y += n.vy * dt;
          n.vx *= damp;
          n.vy *= damp;
        }

        // 两次松弛距离约束（Follow-The-Leader），保证绳长恒定、转弯丝滑弯曲
        for (let iter = 0; iter < 2; iter++) {
          nodes[0].x = anchorX;
          nodes[0].y = anchorY;
          for (let i = 1; i < nodes.length; i++) {
            const prev = nodes[i - 1];
            const cur = nodes[i];
            const dx = cur.x - prev.x;
            const dy = cur.y - prev.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const nx = prev.x + (dx / dist) * segLen;
            const ny = prev.y + (dy / dist) * segLen;
            cur.vx += (nx - cur.x) * 4.5;
            cur.vy += (ny - cur.y) * 4.5;
            cur.x = nx;
            cur.y = ny;
          }
        }
      }

      function positionYarnBallHit(g) {
        if (PLATE_MODE) return;
        const p = catGroundPoint(g, catProps.ball);
        yarnBallHit.style.transform = `translate(${p.x}px, ${p.y - 5.4 * p.scale - viewOffsetY()}px)`; // 画布坐标 → 屏幕坐标
        yarnBallHit.hidden = false;
      }

      // 新木屋、进出动作、屋顶落脚和雨水共用同一组坐标。
      function getCatHouseGeom(g) {
        return houseGeometry(g,assetStore.plant.planter,getPlateMap(g.w,g.h));
      }

      // 整段扶手到墙脚都能点，柱帽上方留一点触摸余量。手机全屏时换算到可视区。
      function railHitTop(g) {
        return (railTop - 8) * g.h / 941 - viewOffsetY();
      }

      function layoutCatProps(g) {
        floorInteract.style.top = Math.floor(railHitTop(g)) + "px";
        const { house, bed, bowl, ball } = catProps;
        const hg = getCatHouseGeom(g);

        // 1. 猫屋锚点与真实一点透视几何完全同步（锚在正面底边中心）
        const houseCenterX = (hg.LF.x + hg.RF.x) * 0.5;
        const houseDepth = Math.max(0.14, Math.min(0.46, (hg.RF.y - g.railBottomY) / g.floorH));
        house.depth = houseDepth;
        house.rx = houseCenterX / g.w;

        // 2. 猫食碗稳稳摆在猫屋正面偏右前角、紧靠花坛左壁（略探出猫屋前壁留出完整进食与绕行空间）
        bowl.depth = Math.max(0.18, Math.min(0.60, (hg.RF.y + hg.hBox * 0.091 - g.railBottomY) / g.floorH));
        bowl.rx = (hg.RF.x - hg.frontW * 0.30) / g.w;

        if(!bed.spot)placeCushion(g, bed, hg, cat, ball);

        ball.rx = Math.min(ball.rx, ballRightLimit(g));
        if(bed.spot)restoreSpot(g,bed,hg,catGroundPoint(g,ball));
        positionYarnBallHit(g);
        initYarnTail(g);
        if (cat.intent === "watch_lake" || cat.mode === "watch_lake") {
          cat.targetRx = lakeSpot(g, cat.targetRx);
          if (cat.mode === "watch_lake") cat.rx = cat.targetRx;
        } else if (cat.mode === "sleep_bed") {
          cat.rx = bed.rx;
          cat.depth = bed.depth;
        } else if (cat.mode === "sleep_house") {
          const inside = houseInsidePoint(g);
          cat.rx = inside.rx;
          cat.depth = inside.depth;
        } else if (cat.mode === "eat") {
          const approach = bowlApproach(g);
          cat.rx = approach.rx;
          cat.depth = approach.depth;
        } else if (cat.mode === "on_roof" && cat.high) {
          const perch = getCatRoofPerch(g);
          cat.high.x = perch.x;
          cat.high.y = perch.y;
          cat.high.angle = perch.angle;
          cat.high.scale = perch.scale;
        } else if ((cat.mode === "planter_roam" || cat.mode === "scratch_tree") && cat.high) {
          const pg = getPlanterCatGeom(g);
          cat.high.scale = pg.scale;
          cat.high.y = Math.max(pg.soilBackY, Math.min(pg.soilFrontY, cat.high.y));
          cat.high.x = Math.max(pg.innerFrontLeftX + 10, Math.min(pg.rightEdge - 20, cat.high.x));
        }
      }

      // 直接复用 roof-scene.js 写入 assetStore.plant.planter 的真实几何（与花坛前墙、落叶、双树干 100% 同源，零偏移）
      function getPlanterCatGeom(g) {
        const m = getPlateMap(g.w, g.h);
        const pl = assetStore.plant.planter;
        const leftX = pl ? pl.leftX : m.X(ROOF_PLATE.planter.leftX);
        const rightEdge = pl ? Math.max(pl.rightX, g.w + 4) : Math.max(m.X(ROOF_PLATE.planter.rightX), g.w + 4);
        const groundY = pl ? pl.groundY : m.Y(ROOF_PLATE.planter.groundY);
        const backGroundY = pl ? pl.backGroundY : m.Y(ROOF_PLATE.planter.backGroundY);
        const hBox = pl ? pl.hBox : Math.max(26, groundY - m.Y(ROOF_PLATE.planter.frontTopY));
        const frontTopY = groundY - hBox;

        const vpX = pl?.vpX ?? (g.w * 0.5);
        const vpY = pl?.vpY ?? (g.h * (1 - LAKE_TOP_FRAC));
        const denom = Math.max(40, groundY - vpY);
        const t = Math.max(0.055, Math.min(0.145, (groundY - backGroundY) / denom));
        const backLeftX = pl?.backLeftX ?? leftX + (vpX - leftX) * t;
        const backTopY = frontTopY + (vpY - frontTopY) * t;
        const topDepth = Math.max(16, frontTopY - backTopY);

        const rimBackH = topDepth * (pl?.wide ? 4/30 : 12/115);
        const rimFrontH = topDepth * (pl?.wide ? 7/30 : 18/115);
        const rimSideFrontW = pl?.sideWidth ?? Math.max(7.2, hBox * 0.165);
        const rimSideBackW = rimSideFrontW * (1 - t);
        const innerBackY = backTopY + rimBackH;
        const innerFrontY = frontTopY - rimFrontH;
        const leftEdgeXAtY = (y) => {
          const u = (y - backTopY) / Math.max(1, frontTopY - backTopY);
          return backLeftX + (leftX - backLeftX) * u;
        };
        const innerBackLeftX = leftEdgeXAtY(innerBackY) + rimSideBackW;
        const innerFrontLeftX = leftEdgeXAtY(innerFrontY) + rimSideFrontW;

        const pCfg = PLANTS[state.season] || PLANTS.ginkgo;
        const pr = assetStore.plant.rect;
        const hasPlantRect = pr && pr.w > 20;
        const trunkUs = pCfg.trunkUs || [0.493, 0.610];
        const fallbackCenter = m.X(ROOF_PLATE.planter.treeCenterX);
        const trunks = hasPlantRect
          ? trunkUs.map((u) => pr.x + pr.w * u)
          : [fallbackCenter - hBox * 0.45, fallbackCenter + hBox * 0.68];
        // 在实际磨爪高度对齐左右树皮，其余植株保持原布局。
        const bounds = pCfg.bark || [0.447, 0.540, 0.583, 0.631];
        const trunk1Left = hasPlantRect ? pr.x + pr.w * bounds[0] : (trunks[0] - hBox * 0.38);
        const trunk1Right = hasPlantRect ? pr.x + pr.w * bounds[1] : (trunks[0] + hBox * 0.38);
        const trunk2Left = hasPlantRect ? pr.x + pr.w * bounds[2] : ((trunks[1] ?? trunks[0] + hBox) - hBox * 0.24);
        const trunk2Right = hasPlantRect ? pr.x + pr.w * bounds[3] : ((trunks[1] ?? trunks[0] + hBox) + hBox * 0.24);

        const trunkRootY = hasPlantRect
          ? Math.min(innerFrontY - 2.6, Math.max(innerBackY + 5.5, pr.rootY))
          : innerBackY + (innerFrontY - innerBackY) * 0.58;

        // 泥土落叶表层 Y 坐标：树前通行线严格大于 trunkRootY，树后绕行线严格小于 trunkRootY
        const soilBackY = Math.max(innerBackY + (pl?.wide ? topDepth*.29 : 3.2), trunkRootY - 6.0);
        const soilFrontY = Math.min(innerFrontY - 1.4, Math.max(trunkRootY + 2.8, innerBackY + (innerFrontY - innerBackY) * 0.78));
        const soilMidY = soilFrontY;
        const planterDepth = Math.max(0.16, Math.min(0.42, (groundY - g.railBottomY) / Math.max(1, g.floorH)));
        const scale = catGroundPoint(g, { rx: 0.78, depth: planterDepth }).scale * 0.92;

        return {
          leftX, rightEdge, groundY, frontTopY, backTopY, backLeftX,
          innerBackY, innerFrontY, innerBackLeftX, innerFrontLeftX,
          soilBackY, soilMidY, soilFrontY,
          trunks, trunk1X: trunks[0], trunk2X: trunks[1] ?? (trunks[0] + hBox * 1.1),
          trunk1Left, trunk1Right, trunk2Left, trunk2Right,
          trunkRootY, scale, hBox,
        };
      }

      // 猫屋单坡顶中央停歇点与顺坡倾角
      function getCatRoofPerch(g) {
        const hg = getCatHouseGeom(g);
        const { roofLF, roofRF, roofLB, roofRB } = hg;
        const u = 0.52;
        const v = 0.56;
        const x = (roofLB.x + (roofRB.x - roofLB.x) * u) * (1 - v) + (roofLF.x + (roofRF.x - roofLF.x) * u) * v;
        const y = (roofLB.y + (roofRB.y - roofLB.y) * u) * (1 - v) + (roofLF.y + (roofRF.y - roofLF.y) * u) * v;
        const angle = Math.atan2(roofRF.y - roofLF.y, roofRF.x - roofLF.x);
        const scale = catGroundPoint(g, catProps.house).scale * 0.96;
        return { x, y: y + 0.5, angle, scale };
      }

      // 跳上/跳下猫屋顶的近距安全起跳位（紧贴猫屋左前侧，水平距屋顶约 28px，不拉超长抛物线）
      function roofJumpApproach(g) {
        const hg = getCatHouseGeom(g);
        const rx = (hg.LF.x - 10 * hg.sc) / g.w;
        const depth = Math.max(0.18, Math.min(0.64, (hg.RF.y + 9 * hg.sc - g.railBottomY) / Math.max(1, g.floorH)));
        return { rx, depth };
      }

      // 跳上/跳下花坛的近距安全起跳位（在花坛正面左前方留出一小步开阔水泥地，起跳不擦墙、不挡前唇落叶）
      function planterJumpApproach(g) {
        const pg = getPlanterCatGeom(g);
        const targetX = Math.min(g.w - 38, Math.max(pg.leftX + 30 * pg.scale, pg.innerFrontLeftX + 20 * pg.scale));
        const rx = Math.max(0.50, Math.min(0.92, targetX / g.w));
        const depth = Math.max(0.28, Math.min(0.80, (pg.groundY + 22 * pg.scale - g.railBottomY) / Math.max(1, g.floorH)));
        return { rx, depth };
      }

      function isHighCatMode(mode = cat.mode) {
        return (
          mode === "prep_high_jump" ||
          mode === "jump_roof" ||
          mode === "on_roof" ||
          mode === "jump_planter" ||
          mode === "planter_roam" ||
          mode === "scratch_tree" ||
          mode === "jump_down"
        );
      }

      function isInPlanterMode(mode = cat.mode) {
        return mode === "planter_roam" || mode === "scratch_tree" ||
          (mode === "prep_high_jump" && cat.high && cat.high.fromSurface === "planter");
      }

      // 磨爪子时轻轻震落一片树干旁的银杏叶（只在落叶季触发，温和不夸张）
      function shakeTreeLeafForCat(g, trunkX) {
        const pCfg = PLANTS[state.season];
        if (!pCfg || !pCfg.fall || !fallingLeaves || !fallingLeaves.length) return;
        const leaf = fallingLeaves.find((lf) => lf.restTime > 0.25 || lf.fading) || fallingLeaves[fallingLeaves.length - 1];
        if (!leaf) return;
        const pg = getPlanterCatGeom(g);
        const spread = (Math.random() - 0.5) * 34;
        leaf.x = Math.max(0.55, Math.min(0.96, (trunkX + spread) / g.w));
        leaf.y = Math.max(0.18, (pg.frontTopY - 68 - Math.random() * 44) / g.h);
        leaf.vx = (Math.random() - 0.5) * 0.012;
        leaf.vy = 0.016 + Math.random() * 0.010;
        leaf.rotSpeed = (Math.random() - 0.5) * 2.8;
        leaf.landedY = Math.min(0.96, (pg.groundY + 12 + Math.random() * 36) / g.h);
        leaf.restTime = 0;
        leaf.fading = false;
        leaf.batVx = 0;
        leaf.batVy = 0;
        leaf.catForced = true;
      }

      // 统一的高台起跳前蓄力蹲伏（参照 stalk_leaf：停步压低前肩、抬头/低头测距 0.26s 再蹬地跃出）
      function beginPrepHighJump(cfg) {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.pawTrack = null;
        cat.dir = cfg.toX >= cfg.fromX ? 1 : -1;
        cat.mode = "prep_high_jump";
        cat.timer = cfg.prepDur || 0.26;
        cat.high = {
          ...cfg,
          x: cfg.fromX,
          y: cfg.fromY,
          prepElapsed: 0,
          prepDur: cfg.prepDur || 0.26,
          elapsed: 0,
        };
      }

      function startJumpToRoof(g, wantPlanterAfter = false) {
        const fromPt = catGroundPoint(g, cat);
        const perch = getCatRoofPerch(g);
        cat.roofCooldown = 180 + Math.random() * 140;
        markMajorActivity(50, 38);
        beginPrepHighJump({
          nextMode: "jump_roof",
          fromSurface: "ground",
          layer: "front",
          fromX: fromPt.x,
          fromY: fromPt.y,
          toX: perch.x,
          toY: perch.y,
          // 略高出猫屋顶 14px 刚好越过屋檐，干脆利落不飘高
          arcPx: 14,
          duration: 0.44,
          prepDur: 0.26,
          scale: perch.scale,
          wantPlanterAfter,
          isDown: false,
        });
      }

      function startJumpToPlanter(g, fromRoof = false) {
        const pg = getPlanterCatGeom(g);
        const fromPt = fromRoof && cat.high
          ? { x: cat.high.x, y: cat.high.y }
          : catGroundPoint(g, cat);
        // 近距精准落点：明确落在大树干左前方的树前泥土表层（layer = "front"），绝不落在树干里或树干背后
        const maxSafeLandX = Math.max(pg.innerFrontLeftX + 14 * pg.scale, pg.trunk1Left - 16 * pg.scale);
        const landX = fromRoof
          ? Math.max(pg.innerFrontLeftX + 14 * pg.scale, Math.min(maxSafeLandX, pg.innerFrontLeftX + 24 * pg.scale))
          : Math.max(pg.innerFrontLeftX + 14 * pg.scale, Math.min(maxSafeLandX, fromPt.x + 6 * pg.scale));
        const landY = pg.soilFrontY;
        cat.planterCooldown = 210 + Math.random() * 150;
        markMajorActivity(55, 42);
        beginPrepHighJump({
          nextMode: "jump_planter",
          fromSurface: fromRoof ? "roof" : "ground",
          angle: fromRoof && cat.high ? cat.high.angle : 0,
          layer: "front",
          fromX: fromPt.x,
          fromY: fromPt.y,
          toX: landX,
          toY: landY,
          // 越过花坛前唇只需比泥土面高出 16px，绝不飞成大圆弧
          arcPx: fromRoof ? 13 : 16,
          duration: fromRoof ? 0.40 : 0.46,
          prepDur: fromRoof ? 0.22 : 0.28,
          scale: pg.scale,
          isDown: false,
        });
      }

      // 构建花坛内“树前泥土溜达 → 绕出小树干右侧外缘 → 全程树后穿过双树干 → 绕出大树干左侧外缘 → 扒大树干左皮磨爪子 → 回前沿跳下”的严格零穿模路线
      function startPlanterRoam(g, startX, startY, jumpImmediatelyToScratch = false) {
        const pg = getPlanterCatGeom(g);
        const exitEdgeX = Math.max(pg.innerFrontLeftX + 16 * pg.scale, Math.min(pg.trunk1Left - 16 * pg.scale, pg.leftX + 34 * pg.scale));
        // 左右绕树拐点全部基于实测树干真实边界（trunk1Left / trunk2Right），与树干零重叠
        const rightClearX = Math.min(pg.rightEdge - 14 * pg.scale, pg.trunk2Right + 16 * pg.scale);
        const leftClearX = Math.max(pg.innerBackLeftX + 12 * pg.scale, pg.trunk1Left - 18 * pg.scale);
        // 前爪伸出约 +10.8*sc，站位在 trunk1Left - 10.5*sc 时双爪正好贴紧大树干左侧真实树皮，猫身绝不插进树干
        const scratchSpotX = Math.max(pg.innerFrontLeftX + 12 * pg.scale, pg.trunk1Left - 10.5 * pg.scale);
        const scratchSpotY = pg.soilFrontY;
        const frontWalkY = pg.soilFrontY;
        const backWalkY = pg.soilBackY;

        const waypoints = jumpImmediatelyToScratch
          ? [
              { x: scratchSpotX, y: scratchSpotY, layer: "front", pause: 0.12, action: "scratch" },
              { x: exitEdgeX, y: frontWalkY, layer: "front", pause: 0.18, action: "exit" },
            ]
          : [
              // 1) 全程在树前（front）溜达至小树干右侧外缘留空处
              { x: rightClearX, y: frontWalkY, layer: "front", pause: 0.50 },
              // 2) 在小树干右侧留空处往花坛后沿走（不碰树干）
              { x: rightClearX, y: backWalkY, layer: "behind", pause: 0.10 },
              // 3) 全程在双树干背后（behind）从右往左绕到大树干左侧外缘留空处，被大/小树干真实遮挡
              { x: leftClearX, y: backWalkY, layer: "behind", pause: 0.16 },
              // 4) 在大树干左侧留空处往前走到树前泥土面（不碰树干）
              { x: leftClearX, y: frontWalkY, layer: "front", pause: 0.16 },
              // 5) 靠向大树干左侧树皮外缘，直立扒树皮磨爪子
              { x: scratchSpotX, y: scratchSpotY, layer: "front", pause: 0.20, action: "scratch" },
              // 6) 磨完爪子走到花坛前沿左中处，面朝屏幕低头看地面后短距轻跃回天台
              { x: exitEdgeX, y: frontWalkY, layer: "front", pause: 0.22, action: "exit" },
            ];

        cat.mode = "planter_roam";
        cat.intent = "none";
        cat.speed = 0;
        cat.pawTrack = null;
        cat.sitBlend = 0;
        cat.vyRatio = 0;
        cat.high = {
          x: startX,
          y: startY,
          scale: pg.scale,
          layer: "front",
          phase: cat.phase,
          pauseLeft: 0.22,
          landSettle: 0.18,
          waypoints,
          wpIndex: 0,
        };
      }

      function startCatJumpDown(g, pendingAction = null) {
        const fromPlanter = isInPlanterMode();
        const fromRoof = cat.mode === "on_roof";
        // 从花坛下来就落在花坛正前方水泥地；从猫屋顶下来就落在猫屋左前侧水泥地——绝不横跨猫屋乱飞！
        const land = fromPlanter ? planterJumpApproach(g) : roofJumpApproach(g);
        const toPt = catGroundPoint(g, land);
        const fromX = cat.high ? cat.high.x : catGroundPoint(g, cat).x;
        const fromY = cat.high ? cat.high.y : catGroundPoint(g, cat).y;
        beginPrepHighJump({
          nextMode: "jump_down",
          fromSurface: fromPlanter ? "planter" : (fromRoof ? "roof" : "ground"),
          angle: fromRoof && cat.high ? cat.high.angle : 0,
          layer: "front",
          fromX,
          fromY,
          toX: toPt.x,
          toY: toPt.y,
          // 向下跳时重力顺势轻跃，弧顶极低（仅 6–8px），彻底告别“先往上飞再掉下来”的假抛物线
          arcPx: 7,
          duration: 0.38,
          prepDur: 0.22,
          scale: toPt.scale,
          targetGround: land,
          pendingAction,
          isDown: true,
        });
      }

      function bowlApproach(g) {
        const bowl = catProps.bowl;
        // 前爪与碗底处于同一纵深，爪尖停在瓷碗外。猫和碗使用不同的缩放系数。
        const hg=getCatHouseGeom(g),sc=catGroundPoint(g,bowl).scale;
        return {rx:bowl.rx-(13.4*hg.sc+7.45*sc)/g.w,depth:bowl.depth};
      }

      function bedApproach(g) {
        const bed = catProps.bed;
        return { rx: bed.rx - 15 * catGroundPoint(g, bed).scale / g.w, depth: bed.depth };
      }

      // 停在左侧开口正左方（与真实门洞中线同高，保证水平步入绝不穿板）
      function houseApproach(g) {
        const hg = getCatHouseGeom(g);
        return {
          rx: (hg.doorLeftX - hg.hBox * 0.36) / g.w,
          depth: Math.max(0.06, (hg.doorCy - g.railBottomY) / g.floorH)
        };
      }

      // 猫屋内部（左侧门洞后方暗影地面中心，与门洞中线同高）
      function houseInsidePoint(g) {
        const hg = getCatHouseGeom(g);
        return {
          rx: (hg.doorCx + hg.frontW * 0.24) / g.w,
          depth: Math.max(0.08, (hg.doorCy - g.railBottomY) / g.floorH)
        };
      }

      // 探头望雨/出屋起步的门洞中心 X（与 drawCatInHouse 100% 对齐，杜绝进出瞬跳）
      function housePeekRx(g) {
        const hg = getCatHouseGeom(g);
        return (hg.doorCx + 1.5 * hg.sc) / g.w;
      }

      // 辅助：判断 2D 线段 (ax,ay)→(bx,by) 是否穿过轴对齐矩形 [x0,x1]×[y0,y1]
      function segmentHitsRect(ax, ay, bx, by, x0, y0, x1, y1) {
        let t0 = 0;
        let t1 = 1;
        const dx = bx - ax;
        const dy = by - ay;
        const clip = (p, q) => {
          if (Math.abs(p) < 1e-6) return q >= 0;
          const r = q / p;
          if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
          }
          return true;
        };
        return (
          clip(-dx, ax - x0) &&
          clip(dx, x1 - ax) &&
          clip(-dy, ay - y0) &&
          clip(dy, y1 - ay) &&
          t0 <= t1
        );
      }

      // 小猫寻路避障引导：
      // 1) 猫屋设为不可穿越实体，左侧门洞与右侧猫盆之间往返自动绕过猫屋左前角外侧，绝不横穿木墙
      // 2) 非去睡垫/叼垫子时，若直线横穿露天软垫，自动沿垫边划出轻柔小弧线绕行
      function steerCatTarget(g, finalTarget) {
        const curX = cat.rx * g.w;
        const curY = g.railBottomY + cat.depth * g.floorH;
        const dstX = finalTarget.rx * g.w;
        const dstY = g.railBottomY + finalTarget.depth * g.floorH;
        if (Math.hypot(dstX - curX, dstY - curY) < 4) return finalTarget;

        // 1) 猫屋实体绕障（严格覆盖猫屋底部前沿与门洞外侧安全拐点，确保猫碗↔猫屋往返绝不斜切穿墙）
        const hg = getCatHouseGeom(g);
        const hasSprite = Boolean(assetStore.plate.baked.catHouse || assetStore.plate.imgs.catHouse);
        const sr = hg.spriteRect;
        const frontLeftX = hasSprite && sr ? sr.x + sr.w * sr.splitU : hg.LF.x;
        const doorOutX = hasSprite && sr ? sr.doorLeftX : hg.LB.x;
        const hPadX = 8 * hg.sc;
        const hPadY = 4.5 * hg.sc;
        const hx0 = doorOutX - hPadX;
        const hx1 = hg.RF.x + hPadX;
        const hy0 = (hasSprite && sr ? sr.y + sr.h * 0.56 : hg.RB.y) - hPadY;
        // 底沿碰撞适当向前留足猫身高度余量，防止小猫从猫碗起步时直线擦底斜穿木墙
        // 走向食碗时沿墙外侧靠近碗底，避免视目标本身为障碍。离开时照常绕屋角。
        const hy1 = hg.RF.y + hg.hBox * (cat.intent==="bowl" ? .075 : .16);
        // 安全拐点放在门洞最左外侧前方；小猫只要一旦走到 doorOutX 左侧，回屋绕行条件永久退出，彻底杜绝边缘振荡死锁
        const safeCornerX = doorOutX - 8 * hg.sc;
        const safeCornerY = Math.min(g.h - 10, hg.RF.y + hg.hBox * 0.25);

        if (segmentHitsRect(curX, curY, dstX, dstY, hx0, hy0, hx1, hy1)) {
          const goingRightOut = curX < frontLeftX + 4 * hg.sc && dstX > frontLeftX - 4 * hg.sc && curY < safeCornerY - 3 * hg.sc;
          const goingLeftHome = curX > doorOutX + 1 * hg.sc && dstX < frontLeftX;
          if ((goingRightOut || goingLeftHome) && Math.hypot(curX - safeCornerX, curY - safeCornerY) > 4.0 * hg.sc) {
            return {
              rx: safeCornerX / g.w,
              depth: Math.max(0.10, Math.min(0.86, (safeCornerY - g.railBottomY) / g.floorH)),
              isWaypoint: true,
            };
          }
        }

        // 2) 露天软垫轻柔绕行（非去垫子睡觉或搬垫子时，不踩着垫子硬横穿）
        const ignoreBed =
          catProps.cushionLoc !== "yard" ||
          cat.intent === "bed" ||
          cat.intent === "fetch_cushion" ||
          cat.intent === "return_cushion" ||
          cat.mode === "chase";
        if (!ignoreBed) {
          const bp = catGroundPoint(g, catProps.bed);
          const rx = 31 * bedScale(g);
          const ry = 11 * bedScale(g);
          const curInBed = Math.pow((curX - bp.x) / rx, 2) + Math.pow((curY - bp.y) / ry, 2) <= 1.05;
          const dstInBed = Math.pow((dstX - bp.x) / rx, 2) + Math.pow((dstY - bp.y) / ry, 2) <= 1.05;
          // 只避让实际椭圆。将运动线段换算到单位圆坐标，检查离垫心最近的一点。
          const px=(curX-bp.x)/rx,py=(curY-bp.y)/ry;
          const vx=(dstX-curX)/rx,vy=(dstY-curY)/ry;
          const t=Math.max(0,Math.min(1,-(px*vx+py*vy)/(vx*vx+vy*vy)));
          if (!curInBed && !dstInBed && Math.hypot(px+t*vx,py+t*vy)<1) {
            // 优先挑离当前/终点平均纵深更近的一侧绕过（下方空间更宽敞）
            const avgY = (curY + dstY) * 0.5;
            const goBelow = avgY >= bp.y - 2 * bp.scale || bp.y - ry - 10 * bp.scale < g.railBottomY + 8;
            const wpY = goBelow
              ? Math.min(g.h - 10, bp.y + ry + 6.5 * bp.scale)
              : Math.max(g.railBottomY + 10, bp.y - ry - 6.5 * bp.scale);
            // 经过坐垫中点后沿同侧走到外缘，避免窄屏上为去碗边又折返到垫子中央。
            const dir = Math.sign(dstX-curX) || 1;
            const pastCenter = (curX-bp.x)*dir >= 0;
            const reach = pastCenter ? Math.min(rx+bp.scale,Math.abs(dstX-bp.x)) : 4*bp.scale;
            const wpX = bp.x + dir*reach;
            if (Math.hypot(curX - wpX, curY - wpY) > 8 * bp.scale) {
              return {
                rx: wpX / g.w,
                depth: Math.max(0.12, Math.min(0.86, (wpY - g.railBottomY) / g.floorH)),
                isWaypoint: true,
              };
            }
          }
        }

        return finalTarget;
      }

      // 用户点击毛线球：真正 360° 随机 2D 方向与力度滚出（仅避开紧贴死角，绝不再总往左滚）
      function flickYarnBall(g) {
        const ball = catProps.ball;
        const right = ballRightLimit(g);
        const nearLeft = ball.rx < BALL_LEFT + 0.06;
        const nearRight = ball.rx > right - 0.06;
        const nearBack = ball.depth < BALL_BACK + 0.07;
        const nearFront = ball.depth > BALL_FRONT - 0.07;

        let dirX;
        if (nearLeft) dirX = 1;
        else if (nearRight) dirX = -1;
        else dirX = Math.random() < 0.5 ? -1 : 1;

        const speed = 155 + Math.random() * 115;
        const angle = (Math.random() - 0.5) * 1.05; // ±30° 丰富斜向轨迹
        let vx = dirX * Math.cos(angle) * speed;
        let vy = Math.sin(angle) * speed * 0.55;
        if (nearBack && vy < 0) vy = Math.abs(vy) + 18;
        if (nearFront && vy > 0) vy = -Math.abs(vy) - 18;

        ball.vx = vx;
        ball.vy = vy;
        ball.tailDir = -Math.sign(vx || 1);
      }

      function updateYarnBall(dt, g) {
        const b = catProps.ball;
        if (!b.vx && !b.vy) {
          stepYarnTail(dt, g);
          return;
        }
        const oldRx = b.rx;
        const oldDepth = b.depth;
        const drag = Math.exp(-BALL_DRAG * dt);
        const travel = (1 - drag) / BALL_DRAG;
        b.rx += b.vx * travel / g.w;
        b.depth += b.vy * travel / g.floorH;
        const right = ballRightLimit(g);
        if (b.rx < BALL_LEFT) { b.rx = BALL_LEFT; b.vx = Math.abs(b.vx) * 0.58; }
        if (b.rx > right) { b.rx = right; b.vx = -Math.abs(b.vx) * 0.58; }
        if (b.depth < BALL_BACK) { b.depth = BALL_BACK; b.vy = Math.abs(b.vy) * 0.58; }
        if (b.depth > BALL_FRONT) { b.depth = BALL_FRONT; b.vy = -Math.abs(b.vy) * 0.58; }
        const dx = (b.rx - oldRx) * g.w;
        const dy = (b.depth - oldDepth) * g.floorH;
        const distPx = Math.hypot(dx, dy);
        if (distPx > 0.01) {
          b.rollAngle = Math.atan2(dy, dx);
          b.rot += (Math.abs(dx) > 0.01 ? Math.sign(dx) : -b.tailDir) *
            distPx / (5.4 * catGroundPoint(g, b).scale);
        }
        if (Math.abs(b.vx) > 4) b.tailDir = -Math.sign(b.vx);
        b.vx *= drag;
        b.vy *= drag;
        if (Math.hypot(b.vx, b.vy) < 4.5) b.vx = b.vy = 0;
        positionYarnBallHit(g);
        stepYarnTail(dt, g);
      }

      function catSheltersFromWeather() {
        return state.weather === "rain" || state.weather === "snow";
      }

      // 雨雪的大小：light 毛毛雨小雨小雪 / mid 中雨中雪 / heavy 大雨大雪雷暴
      function catRainLevel() {
        const p = state.precipitation || 0;
        if (state.live && state.weatherCode >= 95) return "heavy";
        if (state.weather === "snow") return p >= 2 ? "heavy" : p < 0.6 ? "light" : "mid";
        return p >= 4.5 ? "heavy" : p < 1 ? "light" : "mid";
      }

      // 躲雨时门口与屋里的轮换：小雨大半时间趴在门口看雨，中雨多半在屋里睡、隔一阵出来趴会儿，大雨雷暴只在屋里
      function nextNookSpell(lvl) {
        if (cat.doorWant) return lvl === "light" ? 90 + Math.random() * 90 : 30 + Math.random() * 30;
        return lvl === "light" ? 20 + Math.random() * 20 : 60 + Math.random() * 90;
      }

      function catWorldDistance(g, toRx, toDepth) {
        const dx = (toRx - cat.rx) * g.w;
        const dy = (toDepth - cat.depth) * g.floorH * CAT_PERSP_Y;
        return Math.hypot(dx, dy);
      }

      function sendCatToBall(g) {
        const ball = catProps.ball;
        if (cat.mode !== "chase") {
          cat.speed = Math.max(cat.speed, 14);
          cat.effort = 0.15;
        }
        cat.intent = "ball";
        cat.mode = "chase";
        cat.preferTrot = false;
        // 50/50 随机绕到球左侧或右侧出爪（紧贴左右边界时才自动避开死角），让球往各个方向弹跳
        const right = ballRightLimit(g);
        const edge = Math.min(44 / g.w, (right - BALL_LEFT) * 0.25);
        if (ball.rx < BALL_LEFT + edge) cat.ballSide = -1;
        else if (ball.rx > right - edge) cat.ballSide = 1;
        else cat.ballSide = Math.random() < 0.5 ? -1 : 1;
      }

      function walkCatTo(intent, g) {
        if(intent==="return_cushion" && g){
          chooseSpot(g,catProps.bed,getCatHouseGeom(g),catGroundPoint(g,catProps.ball));
        }
        cat.playerPlay = false;
        cat.intent = intent;
        cat.mode = "walk";
        if (g) {
          const dest = intent === "bed" ? catProps.bed
            : intent === "bowl" ? bowlApproach(g)
            : intent === "fetch_cushion" || intent === "return_cushion" ? bedApproach(g)
            : intent === "house_in" || intent === "retrieve_cushion" ? houseApproach(g)
            : intent === "house_roof" ? roofJumpApproach(g)
            : intent === "planter_play" ? planterJumpApproach(g)
            : { rx: cat.targetRx, depth: cat.targetDepth };
          const scale = catGroundPoint(g, cat).scale;
          // 叼着软垫时走稳一些不狂奔，空嘴走远路时中段自然提速为轻快小跑。
          cat.preferTrot = catProps.cushionLoc !== "mouth" && catWorldDistance(g, dest.rx, dest.depth) > 150 * scale;
        } else {
          cat.preferTrot = false;
        }
      }

      function sitCat(seconds) {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.mode = "sit";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.timer = seconds;
      }

      // 地面揣手面包趴（半眯眼晒太阳、间歇性慢摇尾巴尖、耳朵轻动听风声——最高级的“90% 静止，10% 轻呼吸”）
      function loafCat(seconds) {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.mode = "loaf_ground";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.timer = seconds;
      }

      // 晴暖午后地面侧躺摊平大睡（松弛露肚微呼吸，醒来大概率接伸大懒腰）
      function sideNapCat(seconds) {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.mode = "side_nap";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.timer = seconds;
      }

      // 全局大动作冷却：每次做完一件高能耗活动，至少先安静歇 48–85 秒，彻底告别“连轴转打工猫”
      function markMajorActivity(minSec = 48, spanSec = 36) {
        cat.globalActCooldown = Math.max(cat.globalActCooldown || 0, minSec + Math.random() * spanSec);
      }

      function startCatShelterRoutine(g) {
        cat.playerPlay = false;
        if (catProps.cushionLoc === "yard") {
          walkCatTo("fetch_cushion", g);
        } else {
          walkCatTo("house_in", g);
        }
      }

      // 顺应真实猫咪的昼夜活跃节律：晨昏（清晨/日落）精力旺，中午偏爱晒太阳打滚，深夜安静少动
      function catTimePeriod() {
        const h = state.hour;
        if (h >= 21.5 || h < 5.5) return "night";
        if ((h >= 5.5 && h < 9.5) || (h >= 16.0 && h < 19.5)) return "active";
        return "midday";
      }

      function releaseCarriedCushion() {
        if (catProps.cushionLoc === "mouth") {
          catProps.cushionLoc = "yard";
        }
      }

      function startCatBellyRoll(manual) {
        if (PLATE_MODE) return false;
        const g = getRoofGeometry(viewW(), viewH());
        const dryWeather = state.weather === "clear" || state.weather === "cloudy";
        if (!manual && (!dryWeather || catTimePeriod() === "night")) return false;
        if (cat.mode === "leap_leaf" || cat.mode === "belly_roll") return false;
        releaseCarriedCushion();
        if (manual && (cat.mode === "sleep_house" || cat.mode === "sleep_bed")) {
          // 调试主动触发时若正在睡觉，轻巧挪到干爽开阔的水泥空地上打滚
          cat.rx = Math.max(0.24, Math.min(0.46, catProps.bed.rx - 0.10));
          cat.depth = 0.44;
        }
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.mode = "belly_roll";
        cat.actionElapsed = 0;
        cat.actionDuration = 3.6 + Math.random() * 0.7;
        cat.timer = cat.actionDuration;
        cat.rollCooldown = 175 + Math.random() * 115;
        return true;
      }

      function startCatStretch() {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.mode = "stretch";
        cat.actionElapsed = 0;
        cat.actionDuration = 1.85;
        cat.timer = cat.actionDuration;
      }

      function startCatGroom() {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.mode = "groom";
        cat.actionElapsed = 0;
        cat.actionDuration = 3.2 + Math.random() * 0.8;
        cat.timer = cat.actionDuration;
      }

      // 点击位置落在猫屋或花坛后面时，选屋檐左边最近的开阔位置。
      function lakeSpot(g, rx) {
        const hg = getCatHouseGeom(g);
        const margin = Math.max(18, 24 * hg.sc) / g.w;
        const right = Math.max(margin, Math.min(hg.roofLB.x, hg.LB.x) / g.w - margin);
        const left = Math.min(right, Math.max(margin, 0.12));
        return rx == null ? left + Math.random() * (Math.min(0.51, right) - left)
          : Math.max(margin, Math.min(right, rx));
      }

      function catJumpInProgress() {
        return cat.mode === "leap_leaf" || cat.mode === "prep_high_jump" ||
          cat.mode === "jump_roof" || cat.mode === "jump_planter" || (cat.mode === "jump_down" && cat.high);
      }

      let pendingLakeRx = null;
      function triggerCatWatchLake(manual, rx = null) {
        if (PLATE_MODE || (!manual && catSheltersFromWeather())) return false;
        const g = getRoofGeometry(viewW(), viewH());
        if (cat.mode === "on_roof" || cat.mode === "planter_roam" || cat.mode === "scratch_tree") {
          startCatJumpDown(g, () => triggerCatWatchLake(manual, rx));
          return true;
        }
        // 起跳途中记住最后一次点击，落稳后再走，不从半空切到地面。
        if (catJumpInProgress()) {
          if (manual) pendingLakeRx = rx ?? lakeSpot(g);
          return manual;
        }
        releaseCarriedCushion();
        if (cat.mode === "sleep_house") {
          const out = houseApproach(g);
          cat.rx = out.rx;
          cat.depth = out.depth;
        }
        cat.targetRx = lakeSpot(g, rx);
        cat.targetDepth = 0.025;
        cat.lakeCooldown = 140 + Math.random() * 100;
        markMajorActivity(45, 35);
        walkCatTo("watch_lake", g);
        // 和拨毛线球一样，雨雪中手动叫出去只完成这一次互动。
        cat.playerPlay = manual && catSheltersFromWeather();
        return true;
      }

      // 在小猫头顶生成 1–2 枚极淡柔和的水粉小爱心（克制不土气）
      function spawnPetHearts(g, count = 2, originOverride = null) {
        const pt = originOverride || catGroundPoint(g, cat);
        for (let i = 0; i < count; i++) {
          cat.petHearts.push({
            x: pt.x + (Math.random() - 0.5) * 10 * pt.scale,
            y: pt.y - (18 + i * 4) * pt.scale,
            sc: pt.scale * (0.85 + Math.random() * 0.28),
            age: -i * 0.16,
            life: 1.35 + Math.random() * 0.35,
            driftX: (Math.random() - 0.5) * 9,
          });
        }
        if (cat.petHearts.length > 8) cat.petHearts.splice(0, cat.petHearts.length - 8);
      }

      // 被抚摸时的撒娇顶头蹭手反馈（眯眼、拱背、抬头轻顶、开心问号尾）
      function startCatPetNuzzle(g) {
        releaseCarriedCushion();
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.mode = "pet_nuzzle";
        cat.actionElapsed = 0;
        cat.actionDuration = 2.1 + Math.random() * 0.4;
        cat.timer = cat.actionDuration;
        spawnPetHearts(g, 2);
        onPetPurr?.("nuzzle");
      }

      // 下雨初落时轻甩一下毛再跑去叼软垫进屋
      function startCatRainShake() {
        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.mode = "rain_shake";
        cat.actionElapsed = 0;
        cat.actionDuration = 0.54;
        cat.timer = cat.actionDuration;
        cat.shookForRain = true;
      }

      function pickNextCatGoal(g) {
        const period = catTimePeriod();
        const isDusk = state.hour >= 16.0 && state.hour <= 19.0;
        const isWarmNoon = state.hour >= 10.5 && state.hour <= 15.8 && state.weather !== "rain" && state.weather !== "snow";
        const canMajorAct = cat.globalActCooldown <= 0;

        if (catSheltersFromWeather()) {
          startCatShelterRoutine(g);
        } else if (catProps.cushionLoc === "house") {
          // 雨停后若软垫还留在屋里，先去把它叼回露天晒太阳的位置。
          walkCatTo("retrieve_cushion", g);
        } else if (cat.restIn <= 0 || (period === "night" && Math.random() < 0.52)) {
          walkCatTo("bed", g);
        } else if (canMajorAct && cat.hungryIn <= 0) {
          markMajorActivity(50, 35);
          walkCatTo("bowl", g);
        } else if (canMajorAct && cat.playIn <= 0 && period !== "night") {
          markMajorActivity(55, 40);
          cat.playHits = 2 + Math.floor(Math.random() * 2);
          sendCatToBall(g);
        } else if (canMajorAct && cat.lakeCooldown <= (isDusk ? 15 : 0) && (period !== "night" || Math.random() < 0.16)) {
          // 白天等到空闲就去望湖，黄昏稍早，深夜仍以休息为主。
          triggerCatWatchLake(false);
        } else if (canMajorAct && cat.roofCooldown <= 0 && period !== "night" && Math.random() < (period === "midday" ? 0.24 : 0.15)) {
          markMajorActivity(50, 38);
          walkCatTo("house_roof", g);
          return;
        } else if (canMajorAct && cat.planterCooldown <= 0 && period !== "night" && Math.random() < (period === "active" ? 0.26 : 0.14)) {
          markMajorActivity(55, 40);
          walkCatTo("planter_play", g);
          return;
        } else if (canMajorAct && period === "midday" && cat.rollCooldown <= 0 && Math.random() < 0.18 && startCatBellyRoll(false)) {
          markMajorActivity(45, 30);
          return;
        } else if (isWarmNoon && cat.rx > 0.16 && cat.rx < 0.56 && Math.random() < 0.28) {
          // 晴暖午后直接找阳光地侧躺摊平大睡
          sideNapCat(45 + Math.random() * 35);
        } else if (Math.random() < (period === "active" ? 0.36 : period === "night" ? 0.16 : 0.26)) {
          // 偶尔换个舒服的晒太阳角落慢慢踱步，不再满场来回跑
          let nextRx = 0.16 + Math.random() * 0.34;
          if (Math.abs(nextRx - cat.rx) < 0.07) {
            nextRx = cat.rx < 0.32 ? Math.min(0.48, cat.rx + 0.11 + Math.random() * 0.12)
              : Math.max(0.16, cat.rx - 0.11 - Math.random() * 0.12);
          }
          cat.targetRx = nextRx;
          cat.targetDepth = 0.24 + Math.random() * 0.46;
          walkCatTo("none", g);
        } else if (Math.random() < 0.18) {
          startCatGroom();
        } else if (Math.random() < (period === "active" ? 0.48 : 0.68)) {
          // 最常做的事：就地揣手趴着晒太阳、慢摇尾巴、听风看景
          loafCat(period === "night" ? (42 + Math.random() * 35) : period === "midday" ? (36 + Math.random() * 28) : (24 + Math.random() * 22));
        } else {
          sitCat(period === "night" ? (24 + Math.random() * 18) : (14 + Math.random() * 12));
        }
      }

      function findAirborneLeafForCat(g) {
        const pt = catGroundPoint(g, cat);
        const minAbove = 28 * pt.scale;
        const maxAbove = 86 * pt.scale;
        const maxDx = 148 * pt.scale;
        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < fallingLeaves.length; i++) {
          const lf = fallingLeaves[i];
          if (lf.restTime > 0 || lf.fading) continue;
          if (lf.x < 0.14 || lf.x > 0.58) continue;
          const dx = Math.abs(lf.x * g.w - pt.x);
          const above = pt.y - lf.y * g.h;
          if (dx > maxDx || above < minAbove || above > maxAbove) continue;
          const score = dx + Math.abs(above - 52 * pt.scale) * 1.4;
          if (score < bestScore) { bestScore = score; best = lf; }
        }
        return best;
      }

      function triggerCatLeafLeap(manual) {
        if (PLATE_MODE) return false;
        const g = getRoofGeometry(viewW(), viewH());
        if (!manual && catSheltersFromWeather()) return false;
        if (cat.mode === "leap_leaf" || cat.mode === "stalk_leaf") return false;
        releaseCarriedCushion();

        // 调试按钮主动触发时，若小猫正在窝里或猫屋里睡觉则轻巧挪到空地起跳
        if (manual && (cat.mode === "sleep_bed" || cat.mode === "sleep_house")) {
          if (cat.mode === "sleep_house") {
            const out = houseApproach(g);
            cat.rx = out.rx;
            cat.depth = out.depth;
          } else {
            cat.rx = Math.max(0.18, Math.min(0.50, catProps.bed.rx - 0.08));
            cat.depth = Math.max(0.32, Math.min(0.58, catProps.bed.depth + 0.12));
          }
        }

        const pt = catGroundPoint(g, cat);
        let leaf = findAirborneLeafForCat(g);
        if (!leaf) {
          if (!manual) return false;
          // 主动触发但头顶恰好无合适半空叶时，在猫前上方投放一片飘落叶供扑抓
          const jumpDir = cat.rx > 0.44 ? -1 : (cat.rx < 0.22 ? 1 : (cat.dir || 1));
          const offsetPx = (48 + Math.random() * 22) * pt.scale;
          const abovePx = (52 + Math.random() * 14) * pt.scale;
          leaf = fallingLeaves[0];
          leaf.x = Math.max(0.15, Math.min(0.56, (pt.x + jumpDir * offsetPx) / g.w));
          leaf.y = Math.max(0.12, (pt.y - abovePx) / g.h);
          leaf.vx = 0.014;
          leaf.vy = 0.020;
          leaf.rotSpeed = (Math.random() - 0.5) * 2.4;
          leaf.landedY = (g.railBottomY + g.floorH * Math.max(0.24, Math.min(0.68, cat.depth))) / g.h;
          leaf.restTime = 0;
          leaf.fading = false;
          leaf.batVx = 0;
          leaf.batVy = 0;
          leaf.catForced = true;
        }

        // 预判约 0.55s 后叶子在空中的位置，算出自然抛物线弹道与安全落点
        const leafWind = state.windDirX * 0.85 + (state.windDirX < 0 ? -0.15 : 0.15);
        const windMul = 0.65 + Math.min(state.windSpeed, 12) * 0.11;
        const predX = (leaf.x + leaf.vx * windMul * leafWind * 0.55) * g.w;
        const predY = (leaf.y + leaf.vy * 0.55) * g.h;
        const dxToLeaf = predX - pt.x;
        const jumpDir = Math.abs(dxToLeaf) > 6 ? Math.sign(dxToLeaf) : (cat.dir || 1);
        cat.dir = jumpDir;

        const minJump = 36 * pt.scale;
        const maxJump = 78 * pt.scale;
        const leapSpanPx = Math.max(minJump, Math.min(maxJump, Math.abs(dxToLeaf) * 1.18 + 14 * pt.scale));
        const landRx = Math.max(0.14, Math.min(0.56, (pt.x + jumpDir * leapSpanPx) / g.w));
        const landDepth = Math.max(0.24, Math.min(0.70, cat.depth + (Math.random() - 0.5) * 0.08));

        const targetAbove = Math.max(24 * pt.scale, pt.y - predY);
        const motionScale = reduceCatMotion.matches ? 0.55 : 1;
        // 抛物线最高点按局部像素计（前爪在顶点可伸高约 22 局部单位，因此重心只需跳到 targetAbove - 16）
        const peakLocal = Math.max(24, Math.min(54, (targetAbove / pt.scale) - 10)) * motionScale;

        cat.playerPlay = false;
        cat.intent = "none";
        cat.speed = 0;
        cat.effort = 0;
        cat.preferTrot = false;
        cat.mode = "stalk_leaf";
        cat.timer = 0.28;
        cat.leapCooldown = 150 + Math.random() * 120;
        markMajorActivity(48, 36);
        cat.leap = {
          leaf,
          startRx: cat.rx,
          startDepth: cat.depth,
          landRx,
          landDepth,
          peakLocal,
          duration: 0.60 + Math.min(0.14, peakLocal * 0.0025),
          elapsed: 0,
          batted: false,
          lookAngle: Math.max(-0.85, Math.min(-0.22, -Math.atan2(targetAbove, Math.max(24, Math.abs(dxToLeaf)))))
        };
        return true;
      }

      function updateCatAI(dt, g) {
        const ball = catProps.ball;
        updateYarnBall(dt, g);
        // 平时雨雪天会自己叼着软垫回左侧小猫屋躲雨，访客亲手拨球时先把这轮追球玩完。
        const weatherShelter = catSheltersFromWeather();
        if (cat.prevShelter === null) {
          cat.prevShelter = weatherShelter;
          // 一打开页面若本来就在下雨/下雪，直接让小猫已经在屋里垫着软垫朝门外看雨。
          if (weatherShelter) {
            const inside = houseInsidePoint(g);
            catProps.cushionLoc = "house";
            cat.rx = inside.rx;
            cat.depth = inside.depth;
            cat.dir = -1;
            cat.facing = -1;
            cat.mode = "sleep_house";
            cat.intent = "none";
            cat.timer = 1.2;
            const lvl = catRainLevel();
            cat.doorWant = lvl === "light" || (lvl === "mid" && Math.random() < 0.4);
            cat.doorMix = cat.doorWant ? 1 : 0;
            cat.nookTimer = nextNookSpell(lvl);
          }
        } else {
          cat.prevShelter = weatherShelter;
        }
        if (pendingLakeRx !== null && !catJumpInProgress()) {
          const rx = pendingLakeRx;
          pendingLakeRx = null;
          triggerCatWatchLake(true, rx);
        }
        const shelter = weatherShelter && !cat.playerPlay;
        // 状态不变量守卫：如果正在叼垫子但已转入非搬运姿态（如被打断吃饭/打滚/望湖/玩球），自动放下垫子归位，杜绝永久卡嘴 bug
        const isCarryingState =
          cat.mode === "pickup_cushion" ||
          cat.mode === "drop_cushion" ||
          cat.mode === "enter_house" ||
          cat.mode === "exit_house" ||
          (cat.mode === "walk" && (cat.intent === "house_in" || cat.intent === "return_cushion"));
        if (catProps.cushionLoc === "mouth" && !isCarryingState) {
          catProps.cushionLoc = "yard";
        }
        // 雨停放晴时若刚好叼着垫子往屋里走，半路自然掉头把垫子放回阳光地
        if (!shelter && catProps.cushionLoc === "mouth" && cat.mode === "walk" && cat.intent === "house_in") {
          walkCatTo("return_cushion", g);
        }
        cat.timer -= dt;
        if (cat.mode !== "sleep_bed" && cat.mode !== "sleep_house") cat.restIn -= dt;
        cat.hungryIn -= dt;
        cat.playIn -= dt;
        if (cat.leapCooldown > 0) cat.leapCooldown -= dt;
        if (cat.rollCooldown > 0) cat.rollCooldown -= dt;
        if (cat.lakeCooldown > 0) cat.lakeCooldown -= dt;
        if (cat.roofCooldown > 0) cat.roofCooldown -= dt;
        if (cat.planterCooldown > 0) cat.planterCooldown -= dt;
        if (cat.globalActCooldown > 0) cat.globalActCooldown -= dt;
        if (cat.sleepNudge > 0) cat.sleepNudge = Math.max(0, cat.sleepNudge - dt);
        if (!weatherShelter) cat.shookForRain = false;
        if (cat.petHearts.length) {
          for (let i = cat.petHearts.length - 1; i >= 0; i--) {
            cat.petHearts[i].age += dt;
            if (cat.petHearts[i].age >= cat.petHearts[i].life) cat.petHearts.splice(i, 1);
          }
        }
        // 雪地小猫梅花浅脚印：雪天地面走动时沿猫步留下，随后 18 秒内慢慢被新雪盖住淡去
        if (cat.snowPrints.length) {
          const decayMul = state.weather === "snow" ? 1 : 9;
          for (let i = cat.snowPrints.length - 1; i >= 0; i--) {
            cat.snowPrints[i].age += dt * decayMul;
            if (cat.snowPrints[i].age >= cat.snowPrints[i].life) cat.snowPrints.splice(i, 1);
          }
        }
        const walkingOnSnowGround =
          state.weather === "snow" &&
          !isHighCatMode() &&
          (cat.mode === "walk" || cat.mode === "chase" || cat.mode === "enter_house" || cat.mode === "exit_house");
        if (walkingOnSnowGround && cat.travel - cat.lastSnowPrintTravel >= 10.5) {
          cat.lastSnowPrintTravel = cat.travel;
          cat.snowPrintSide *= -1;
          const pt = catGroundPoint(g, cat);
          cat.snowPrints.push({
            rx: cat.rx,
            depth: cat.depth + (cat.snowPrintSide * 1.4 * pt.scale) / Math.max(1, g.floorH),
            dir: cat.dir || 1,
            age: 0,
            life: 17 + Math.random() * 4,
          });
          if (cat.snowPrints.length > 28) cat.snowPrints.shift();
        } else if (!walkingOnSnowGround) {
          cat.lastSnowPrintTravel = cat.travel;
        }
        if (cat.mode === "belly_roll" || cat.mode === "stretch" || cat.mode === "groom" ||
            cat.mode === "pet_nuzzle" || cat.mode === "rain_shake" || cat.mode === "watch_lake") {
          cat.actionElapsed += dt;
        }

        // 连续朝向与姿态权重平滑过渡，消除单帧镜像跳变与起停身高瞬跳。
        const facingRate = 1 - Math.exp(-16 * dt);
        cat.facing += (cat.dir - cat.facing) * facingRate;
        const targetSit = (cat.mode === "sit" || cat.mode === "watch_lake") ? 1 : 0;
        cat.sitBlend += (targetSit - cat.sitBlend) * (1 - Math.exp(-11 * dt));
        const targetCrouch = (cat.mode === "watch_ball" || cat.mode === "crouch_ball" || cat.mode === "stalk_leaf") ? 1
          : cat.mode === "play_ball" ? 0.35 : 0;
        cat.crouchBlend += (targetCrouch - cat.crouchBlend) * (1 - Math.exp(-14 * dt));

        // 刚转雨/雪时：如果在猫屋顶或花坛里，先轻盈跳回地面再躲雨；在地面则轻甩毛启动搬垫躲雨流程。
        const inShelterFlow = cat.mode === "sleep_house" || cat.mode === "enter_house" || cat.mode === "rain_shake" ||
          cat.mode === "pickup_cushion" || cat.intent === "fetch_cushion" || cat.intent === "house_in";
        if (shelter && isHighCatMode()) {
          if (cat.mode === "on_roof" || cat.mode === "planter_roam" || cat.mode === "scratch_tree") {
            startCatJumpDown(g);
          }
        } else if (shelter && !inShelterFlow && cat.mode !== "leap_leaf" && cat.mode !== "land_leaf") {
          if(catProps.cushionLoc==="mouth"){
            walkCatTo("house_in",g);
          } else if (!cat.shookForRain && cat.mode !== "sleep_bed") {
            startCatRainShake();
          } else {
            cat.shookForRain = true;
            startCatShelterRoutine(g);
          }
        }

        // 高处/花坛起跳前的真实蓄力蹲伏（压前肩、瞄准落点 0.24–0.28s 再干脆跃出）
        if (cat.mode === "prep_high_jump") {
          const h = cat.high;
          if (!h) { sitCat(2.0); return; }
          h.prepElapsed += dt;
          if (cat.timer <= 0) {
            cat.mode = h.nextMode;
            h.elapsed = 0;
          }
          return;
        }

        // 高处/花坛相关状态（线性水平速度 + 重力抛物线 + 落地弹性缓冲）
        if (cat.mode === "jump_roof" || cat.mode === "jump_planter" || cat.mode === "jump_down") {
          const h = cat.high;
          if (!h) {
            sitCat(2.0);
            return;
          }
          h.elapsed += dt;
          const t = Math.min(1, h.elapsed / h.duration);
          // 真实弹道物理：水平方向匀速线性 t（无太空缓动漂浮），垂直方向重力抛物线
          h.x = h.fromX + (h.toX - h.fromX) * t;
          const baseLinearY = h.fromY + (h.toY - h.fromY) * t;
          const minTopY = Math.min(h.fromY, h.toY);
          const apexClearance = (h.arcPx || 14);
          // 用平滑二次拱起保证越过目标边缘后顺势轻落
          const parabolaLift = 4 * t * (1 - t) * (apexClearance + Math.max(0, baseLinearY - minTopY) * 0.25);
          h.y = baseLinearY - parabolaLift;
          if (t >= 1) {
            if (cat.mode === "jump_roof") {
              const perch = getCatRoofPerch(g);
              cat.dir = -1;
              cat.mode = "on_roof";
              cat.timer = h.wantPlanterAfter ? 1.8 : (28 + Math.random() * 24);
              cat.high = {
                x: perch.x,
                y: perch.y,
                angle: perch.angle,
                scale: perch.scale,
                elapsed: 0,
                landSettle: 0.20,
                pose: h.wantPlanterAfter ? "sit" : (Math.random() < 0.62 ? "loaf" : "sit"),
                wantPlanterAfter: h.wantPlanterAfter,
              };
            } else if (cat.mode === "jump_planter") {
              startPlanterRoam(g, h.toX, h.toY, false);
            } else {
              // 跳回天台地面：稳稳落点 + 柔和落地吸震
              const land = h.targetGround || roofJumpApproach(g);
              const pending = h.pendingAction;
              cat.rx = land.rx;
              cat.depth = land.depth;
              cat.pawTrack = null;
              cat.high = null;
              if (pending) {
                pending();
              } else {
                cat.mode = "land_leaf";
                cat.landElapsed = 0;
                cat.timer = 0.24;
              }
            }
          }
          return;
        }

        if (cat.mode === "on_roof") {
          const h = cat.high;
          if (!h) {
            sitCat(2.0);
            return;
          }
          h.elapsed += dt;
          if (h.landSettle > 0) h.landSettle = Math.max(0, h.landSettle - dt);
          if (cat.timer <= 0) {
            // 晴天在猫屋顶晒完太阳后，有约一半概率直接跨跳进旁边花坛踩落叶绕树！
            if (!shelter && (h.wantPlanterAfter || (cat.planterCooldown <= 15 && Math.random() < 0.48))) {
              startJumpToPlanter(g, true);
            } else {
              startCatJumpDown(g);
            }
          }
          return;
        }

        if (cat.mode === "planter_roam") {
          const h = cat.high;
          if (!h || !h.waypoints || !h.waypoints.length) {
            startCatJumpDown(g);
            return;
          }
          if (h.landSettle > 0) {
            h.landSettle = Math.max(0, h.landSettle - dt);
            return;
          }
          if (h.pauseLeft > 0) {
            h.pauseLeft -= dt;
            return;
          }
          const wp = h.waypoints[h.wpIndex];
          if (!wp) {
            startCatJumpDown(g);
            return;
          }
          const pgNow = getPlanterCatGeom(g);
          // 仅当小猫处于双树干外侧安全留空区时才允许随纵向坐标切层，横穿树干前后期间锁定当前层，彻底零穿模
          const inClearSide = h.x <= pgNow.trunk1Left - 10 * h.scale || h.x >= pgNow.trunk2Right + 8 * h.scale;
          if (inClearSide) {
            h.layer = h.y < pgNow.trunkRootY - 1.0 ? "behind" : "front";
          } else if (wp.layer) {
            h.layer = wp.layer;
          }
          const dx = wp.x - h.x;
          const dy = wp.y - h.y;
          const dist = Math.hypot(dx, dy);
          const walkSpeed = 24 * h.scale;
          if (Math.abs(dx) > 1.2) cat.dir = Math.sign(dx);
          if (dist <= walkSpeed * dt + 1.2) {
            h.x = wp.x;
            h.y = wp.y;
            if (wp.action === "scratch") {
              const pg = getPlanterCatGeom(g);
              cat.dir = 1;
              cat.mode = "scratch_tree";
              cat.timer = 3.2 + Math.random() * 1.6;
              h.layer = "front";
              h.trunkX = pg.trunk1X;
              h.trunkY = pg.trunkRootY;
              h.scratchElapsed = 0;
              h.nextLeafAt = 0.85;
              h.wpIndex += 1;
              return;
            }
            if (wp.action === "exit") {
              startCatJumpDown(g);
              return;
            }
            h.wpIndex += 1;
            h.pauseLeft = wp.pause || 0.35;
          } else {
            const step = walkSpeed * dt;
            h.x += (dx / dist) * step;
            h.y += (dy / dist) * step;
            h.vyDir = dy / dist;
            cat.vyRatio = h.vyDir;
            h.phase += (step / Math.max(0.5, h.scale)) / 18;
            cat.phase = h.phase;
            cat.travel += step / Math.max(0.5, h.scale);
          }
          return;
        }

        if (cat.mode === "scratch_tree") {
          const h = cat.high;
          if (!h) {
            startCatJumpDown(g);
            return;
          }
          cat.dir = 1;
          h.scratchElapsed = (h.scratchElapsed || 0) + dt;
          if (h.scratchElapsed >= (h.nextLeafAt || 0.9)) {
            shakeTreeLeafForCat(g, h.trunkX || h.x + 12);
            h.nextLeafAt = h.scratchElapsed + 1.15 + Math.random() * 0.65;
          }
          if (cat.timer <= 0) {
            cat.mode = "planter_roam";
            h.pauseLeft = 0.45;
          }
          return;
        }

        if (cat.mode === "rain_shake") {
          if (cat.timer <= 0) startCatShelterRoutine(g);
          return;
        }

        // 在小猫屋里躲雨：只要还在下雨/下雪就静静头朝门外看雨；雨停后稍微探头确认再叼着垫子回院晒太阳。
        if (cat.mode === "sleep_house") {
          const inside = houseInsidePoint(g);
          cat.dir = -1;
          cat.rx = inside.rx;
          cat.depth = inside.depth;
          if (shelter) {
            cat.timer = 1.1;
            const lvl = catRainLevel();
            if (lvl === "heavy") {
              cat.doorWant = false;
            } else {
              cat.nookTimer -= dt;
              if (cat.nookTimer <= 0) {
                cat.doorWant = !cat.doorWant;
                cat.nookTimer = nextNookSpell(lvl);
              }
            }
          } else {
            cat.doorWant = false;
          }
          // 从屋里慢慢挪到门口趴下（或缩回去）约 1.6 秒
          const doorTarget = cat.doorWant ? 1 : 0;
          if (cat.doorMix !== doorTarget) {
            const stepMix = dt / 1.6;
            cat.doorMix = doorTarget > cat.doorMix ? Math.min(1, cat.doorMix + stepMix) : Math.max(0, cat.doorMix - stepMix);
          }
          if (shelter) return;
          if (cat.timer <= 0) {
            cat.doorMix = 0;
            cat.mode = "exit_house";
            cat.houseElapsed = 0;
            cat.timer = 0.50;
          }
          return;
        }

        // 低头咬起露天软垫的一角，随即叼往右侧花坛旁的小猫屋。
        if (cat.mode === "pickup_cushion") {
          cat.dir = 1;
          if (cat.timer <= 0.14 && catProps.cushionLoc === "yard") {
            catProps.cushionLoc = "mouth";
          }
          if (cat.timer <= 0) {
            catProps.cushionLoc = "mouth";
            walkCatTo("house_in", g);
          }
          return;
        }

        // 低头把嘴里的软垫铺回露天晒太阳的位置。
        if (cat.mode === "drop_cushion") {
          cat.dir = 1;
          if (cat.timer <= 0.14 && catProps.cushionLoc === "mouth") {
            catProps.cushionLoc = "yard";
          }
          if (cat.timer <= 0) {
            catProps.cushionLoc = "yard";
            sitCat(3.2 + Math.random() * 2.5);
          }
          return;
        }

        // 真实四足横向迈步走进左侧门洞（0~0.58s）→ 屋内铺垫转身探头至门洞口（0.58~0.98s）。
        if (cat.mode === "enter_house") {
          cat.houseElapsed += dt;
          const entry = houseApproach(g);
          const inside = houseInsidePoint(g);
          const sc = catGroundPoint(g, catProps.house).scale;
          const peekRx = housePeekRx(g);
          const walkDur = 0.58;
          if (cat.houseElapsed <= walkDur) {
            const oldRx = cat.rx;
            const u = smooth01(0, walkDur, cat.houseElapsed);
            cat.rx = entry.rx + (inside.rx - entry.rx) * u;
            cat.depth = entry.depth + (inside.depth - entry.depth) * u;
            cat.dir = 1;
            cat.trotMix = 0;
            cat.gallopMix = 0;
            cat.vyRatio = 0;
            const stepLocal = Math.abs(cat.rx - oldRx) * g.w / sc;
            cat.travel += stepLocal;
            cat.phase += stepLocal / catCurrentStrideLength();
          } else {
            // 走进屋腔后放下软垫，转身回头向左侧门洞口轻挪探头，无缝衔接 sleep_house 望雨姿
            if (catProps.cushionLoc === "mouth") catProps.cushionLoc = "house";
            const v = smooth01(walkDur, 0.98, cat.houseElapsed);
            cat.rx = inside.rx + (peekRx - inside.rx) * v;
            cat.depth = inside.depth;
            cat.dir = -1;
          }
          if (cat.timer <= 0) {
            cat.rx = peekRx;
            cat.depth = inside.depth;
            cat.dir = -1;
            cat.mode = "sleep_house";
            cat.intent = "none";
            // 进屋后先在屋里待几秒，雨不大就慢慢挪到门口趴着看雨
            cat.doorMix = 0;
            cat.doorWant = false;
            cat.nookTimer = shelter ? 4 + Math.random() * 4 : 999;
            // 晴天主动点猫屋进屋时安稳小睡 12–18 秒，雨雪天持续待到雨停
            cat.timer = shelter ? 1.1 : (12 + Math.random() * 6);
          }
          return;
        }

        // 雨停后衔起屋里软垫，面朝左真实四足迈步从左侧门洞走出来。
        if (cat.mode === "exit_house") {
          cat.houseElapsed += dt;
          const walkDur = 0.56;
          const oldRx = cat.rx;
          const u = smooth01(0, walkDur, cat.houseElapsed);
          const sc = catGroundPoint(g, catProps.house).scale;
          const startRx = housePeekRx(g);
          const inside = houseInsidePoint(g);
          const out = houseApproach(g);
          cat.rx = startRx + (out.rx - startRx) * u;
          cat.depth = inside.depth + (out.depth - inside.depth) * u;
          cat.dir = -1;
          cat.trotMix = 0;
          cat.gallopMix = 0;
          cat.vyRatio = 0;
          const stepLocal = Math.abs(cat.rx - oldRx) * g.w / sc;
          cat.travel += stepLocal;
          cat.phase += stepLocal / catCurrentStrideLength();
          if (u >= 0.10 && catProps.cushionLoc === "house") {
            catProps.cushionLoc = "mouth";
          }
          if (cat.timer <= 0) {
            cat.rx = out.rx;
            cat.depth = out.depth;
            if (catProps.cushionLoc === "mouth") {
              walkCatTo("return_cushion", g);
            } else {
              sitCat(2.5);
            }
          }
          return;
        }

        // 偶发随机行为（全部受全局大动作冷却保护，避免连轴转）：落叶季晴天偶尔扑一下飘到眼前的落叶。
        const hasFallingLeaves = !!(PLANTS[state.season] && PLANTS[state.season].fall);
        if (hasFallingLeaves && !shelter && !cat.playerPlay && catProps.cushionLoc !== "mouth" &&
            cat.globalActCooldown <= 0 && cat.leapCooldown <= 0 && (cat.mode === "sit" || cat.mode === "walk") && Math.random() < dt * 0.12) {
          if (triggerCatLeafLeap(false)) return;
        }

        // 偶发随机行为：晴暖干爽的白天偶尔在空地上放松地翻肚皮打滚蹭背。
        if (!shelter && !cat.playerPlay && catProps.cushionLoc !== "mouth" && cat.globalActCooldown <= 0 && cat.rollCooldown <= 0 &&
            cat.mode === "sit" && cat.rx > 0.16 && cat.rx < 0.52 && Math.random() < dt * 0.03) {
          if (startCatBellyRoll(false)) return;
        }

        // 坐着时偶尔被近处落定的叶子吸引（大幅降频，平时安静发呆为主）。
        if (cat.mode === "sit" && cat.globalActCooldown <= 0 && Math.random() < dt * 0.035) {
          const leaf = fallingLeaves.find(function (lf) {
            return lf.restTime > 0.1 && lf.x > 0.14 && lf.x < 0.50 && Math.abs(lf.x - cat.rx) < 0.16;
          });
          if (leaf) {
            markMajorActivity(38, 28);
            cat.targetRx = leaf.x;
            cat.targetDepth = Math.max(0.20, Math.min(0.70, (leaf.y * g.h - g.railBottomY) / g.floorH));
            cat.intent = "none";
            cat.mode = "chase";
            cat.speed = 12;
            cat.effort = 0.12;
          }
        }

        // 抬头盯叶蓄力蹲伏，准备弹射起跳。
        if (cat.mode === "stalk_leaf") {
          const lp = cat.leap;
          if (!lp) { sitCat(2.5); return; }
          if (lp.leaf && lp.leaf.restTime === 0) {
            const pt = catGroundPoint(g, cat);
            const dx = lp.leaf.x * g.w - pt.x;
            const above = Math.max(12, pt.y - lp.leaf.y * g.h);
            if (Math.abs(dx) > 5) cat.dir = Math.sign(dx);
            lp.lookAngle = Math.max(-0.92, Math.min(-0.22, -Math.atan2(above, Math.max(18, Math.abs(dx)))));
          }
          if (cat.timer <= 0) {
            lp.startRx = cat.rx;
            lp.startDepth = cat.depth;
            lp.elapsed = 0;
            cat.mode = "leap_leaf";
          }
          return;
        }

        // 抛物线腾空扑抓飘落树叶，顶点挥爪拍飞树叶后空中翻正落地。
        if (cat.mode === "leap_leaf") {
          const lp = cat.leap;
          if (!lp) { sitCat(2.5); return; }
          lp.elapsed += dt;
          const t = Math.min(1, lp.elapsed / lp.duration);
          cat.rx = lp.startRx + (lp.landRx - lp.startRx) * t;
          cat.depth = lp.startDepth + (lp.landDepth - lp.startDepth) * t;

          // 在抛物线顶点挥爪瞬间，若目标叶子仍在空中则顺势轻轻拍飞打旋
          if (!lp.batted && t >= 0.42) {
            lp.batted = true;
            const lf = lp.leaf;
            if (lf && lf.restTime === 0) {
              lf.batVx = cat.dir * (0.095 + Math.random() * 0.045);
              lf.batVy = -(0.065 + Math.random() * 0.035);
              lf.rotSpeed = cat.dir * (8.5 + Math.random() * 4.5);
            }
          }

          if (t >= 1) {
            cat.rx = lp.landRx;
            cat.depth = lp.landDepth;
            cat.mode = "land_leaf";
            cat.landElapsed = 0;
            cat.timer = 0.24;
          }
          return;
        }

        // 腾空落地后的弹性吸震缓冲，随后坐下抬头目送树叶飘远。
        if (cat.mode === "land_leaf") {
          cat.landElapsed += dt;
          if (cat.timer <= 0) {
            cat.leap = null;
            cat.curiousUntil = performance.now() + 1800;
            sitCat(2.8 + Math.random() * 2.5);
          }
          return;
        }

        // 毛球先滚出去，小猫压低前肩盯清方向再弹射起跑。
        if (cat.mode === "watch_ball") {
          const ballDx = (ball.rx - cat.rx) * g.w;
          if (Math.abs(ballDx) > 3) cat.dir = Math.sign(ballDx);
          if (cat.timer <= 0) sendCatToBall(g);
          return;
        }

        // 追到球边微蹲蓄力一瞬，再出爪拨球。
        if (cat.mode === "crouch_ball") {
          cat.dir = -cat.ballSide;
          if (cat.timer <= 0 && Math.hypot(ball.vx, ball.vy) <= 26) {
            cat.mode = "play_ball";
            cat.timer = PAW_DURATION;
          }
          return;
        }

        if (cat.mode === "walk" || cat.mode === "chase") {
          const ballOffset = 18 * catGroundPoint(g, ball).scale / g.w;
          const finalTarget = cat.intent === "bed" ? catProps.bed
            : cat.intent === "bowl" ? bowlApproach(g)
            : cat.intent === "fetch_cushion" || cat.intent === "return_cushion" ? bedApproach(g)
            : cat.intent === "house_in" || cat.intent === "retrieve_cushion" ? houseApproach(g)
            : cat.intent === "house_roof" ? roofJumpApproach(g)
            : cat.intent === "planter_play" ? planterJumpApproach(g)
            : cat.intent === "ball" ? { rx: ball.rx + cat.ballSide * ballOffset, depth: ball.depth }
            : { rx: cat.targetRx, depth: cat.targetDepth };
          const target = steerCatTarget(g, finalTarget);
          const scale = catGroundPoint(g, cat).scale;
          const dx = (target.rx - cat.rx) * g.w;
          const dyScreen = (target.depth - cat.depth) * g.floorH;
          const dyWorld = dyScreen * CAT_PERSP_Y;
          const worldDist = Math.hypot(dx, dyWorld);
          const finalDx = (finalTarget.rx - cat.rx) * g.w;
          const finalDyWorld = (finalTarget.depth - cat.depth) * g.floorH * CAT_PERSP_Y;
          const finalDist = Math.hypot(finalDx, finalDyWorld);
          const chasing = cat.mode === "chase";
          const carrying = catProps.cushionLoc === "mouth";

          const baseWalk = Math.max(34, Math.min(56, g.w * 0.032)) * scale * (carrying ? (shelter ? 1.32 : 1.05) : 1);
          const baseTrot = Math.max(66, Math.min(96, g.w * 0.054)) * scale;
          const topGallop = Math.max(112, Math.min(156, g.w * 0.088)) * scale;

          let desiredSpeed;
          if (chasing) {
            desiredSpeed = Math.min(topGallop, finalDist * 5.0 + 18 * scale);
          } else {
            if (finalDist < 58 * scale) cat.preferTrot = false;
            const cruise = cat.preferTrot ? baseTrot : baseWalk;
            // 仅在临近真正终点时平滑减速，经过绕障拐点时保持连贯步速不顿挫
            const slowDown = target.isWaypoint ? 1.0 : smooth01(0, 26 * scale, finalDist);
            desiredSpeed = Math.max(12 * scale, cruise * (0.28 + 0.72 * slowDown));
          }
          // 起身尚未完成时稍缓迈步，等臀部抬起后自然提速。
          desiredSpeed *= (1 - cat.sitBlend * 0.55);

          const accelRate = desiredSpeed > cat.speed ? (chasing ? 10.5 : 8.5) : (chasing ? 14 : 11);
          cat.speed += (desiredSpeed - cat.speed) * (1 - Math.exp(-accelRate * dt));
          const stepWorld = cat.speed * dt;

          // 按实时速度连续调配猫步 / 对角小跑 / 追猎飞奔的混合权重。
          if (chasing) {
            cat.effort = Math.max(0, Math.min(1, cat.speed / topGallop));
            const gMix = smooth01(0.28, 0.64, cat.effort);
            cat.gallopMix += (gMix - cat.gallopMix) * (1 - Math.exp(-12 * dt));
            cat.trotMix += ((1 - gMix) * smooth01(0.08, 0.32, cat.effort) - cat.trotMix) * (1 - Math.exp(-12 * dt));
          } else {
            cat.effort = Math.max(0, Math.min(1, (cat.speed - baseWalk) / Math.max(1, baseTrot - baseWalk))) * 0.45;
            const tMix = smooth01(baseWalk * 1.12, baseTrot * 0.88, cat.speed);
            cat.gallopMix += (0 - cat.gallopMix) * (1 - Math.exp(-12 * dt));
            cat.trotMix += (tMix - cat.trotMix) * (1 - Math.exp(-10 * dt));
          }

          if (Math.abs(dx) > (chasing ? 3.5 : 1.5)) cat.dir = Math.sign(dx);

          if (!target.isWaypoint && worldDist <= Math.max(stepWorld, 1.2 * scale)) {
            cat.rx = target.rx;
            cat.depth = target.depth;
            cat.vyRatio *= 0.4;
            if (cat.intent === "bed") {
              cat.speed = 0;
              cat.mode = "sleep_bed";
              cat.timer = 42 + Math.random() * 36;
              cat.restIn = 150 + Math.random() * 110;
            } else if (cat.intent === "fetch_cushion") {
              cat.speed = 0;
              cat.dir = 1;
              cat.mode = "pickup_cushion";
              cat.timer = 0.36;
            } else if (cat.intent === "house_in") {
              cat.speed = 0;
              cat.dir = 1;
              cat.mode = "enter_house";
              cat.houseElapsed = 0;
              cat.timer = 0.98;
            } else if (cat.intent === "retrieve_cushion") {
              cat.speed = 0;
              cat.dir = -1;
              cat.mode = "exit_house";
              cat.houseElapsed = 0;
              cat.timer = 0.60;
            } else if (cat.intent === "return_cushion") {
              cat.speed = 0;
              cat.dir = 1;
              cat.mode = "drop_cushion";
              cat.timer = 0.34;
            } else if (cat.intent === "bowl") {
              cat.speed = 0;
              cat.dir = 1;
              cat.mode = "eat";
              cat.timer = 4.5 + Math.random() * 2.5;
              cat.mealDuration=cat.timer;
              cat.hungryIn = 180 + Math.random() * 140;
            } else if (cat.intent === "watch_lake") {
              cat.speed = 0;
              cat.intent = "none";
              cat.mode = "watch_lake";
              cat.actionElapsed = 0;
              cat.actionDuration = 16 + Math.random() * 12;
              cat.timer = cat.actionDuration;
            } else if (cat.intent === "house_roof") {
              startJumpToRoof(g, false);
            } else if (cat.intent === "planter_play") {
              startJumpToPlanter(g, false);
            } else if (cat.intent === "ball") {
              cat.speed = 0;
              cat.dir = -cat.ballSide;
              cat.mode = "crouch_ball";
              cat.timer = 0.13;
            } else {
              const sniffLeaf = chasing;
              if (sniffLeaf) {
                sitCat(8 + Math.random() * 6);
                cat.curiousUntil = performance.now() + 1800;
              } else if (Math.random() < 0.58) {
                loafCat(26 + Math.random() * 24);
              } else {
                sitCat(14 + Math.random() * 12);
              }
            }
          } else {
            const ratio = stepWorld / worldDist;
            const dxStep = dx * ratio;
            const dyScreenStep = (dyWorld * ratio) / CAT_PERSP_Y;
            cat.rx += dxStep / g.w;
            cat.depth += dyScreenStep / g.floorH;

            const screenStep = Math.hypot(dxStep, dyScreenStep);
            const targetVy = screenStep > 0.001 ? dyScreenStep / screenStep : 0;
            cat.vyRatio += (targetVy - cat.vyRatio) * (1 - Math.exp(-10 * dt));

            // 横向移动时 stepLocal === |dxStep|/scale，脚掌在屏幕地面像素上严格零滑移；
            // 斜向/纵向移动时兼容透视步频，不卡腿也不空转。
            const stepLocal = Math.hypot(dxStep, dyScreenStep * 1.65) / scale;
            cat.travel += stepLocal;
            const strideLen = catCurrentStrideLength();
            cat.phase += stepLocal / strideLen;
          }
        } else if (cat.mode === "play_ball") {
          if (cat.timer <= PAW_CONTACT && cat.timer + dt > PAW_CONTACT) {
            // 小猫拍球力度与斜向角度随机变化，并自动规避死角
            const power = 135 + Math.random() * 88;
            ball.vx = cat.dir * power;
            let vy = (Math.random() - 0.5) * 96;
            if (ball.depth < BALL_BACK + 0.08 && vy < 0) vy = Math.abs(vy) + 18;
            if (ball.depth > BALL_FRONT - 0.08 && vy > 0) vy = -Math.abs(vy) - 18;
            ball.vy = vy;
            ball.tailDir = -cat.dir;
            cat.playHits -= 1;
          }
          if (cat.timer <= 0) {
            if (cat.playHits > 0) {
              cat.mode = "watch_ball";
              cat.timer = 0.14;
            } else {
              cat.playIn = 200 + Math.random() * 160;
              markMajorActivity(50, 36);
              sitCat(12 + Math.random() * 10);
            }
          }
        } else if (cat.timer <= 0) {
          if (cat.mode === "eat") {
            // 真实习性：吃完猫粮后十有八九原地坐下舔爪洗脸。
            if (Math.random() < 0.85) {
              startCatGroom();
            } else {
              sitCat(1.4);
              cat.curiousUntil = performance.now() + 1200;
            }
          } else if (cat.mode === "sleep_bed" || cat.mode === "side_nap") {
            // 真实习性：从软垫或午后侧躺睡醒起身时，先伸一个标志性的前弓大懒腰。
            if (Math.random() < 0.80) {
              startCatStretch();
            } else {
              pickNextCatGoal(g);
            }
          } else if (cat.mode === "loaf_ground") {
            pickNextCatGoal(g);
          } else if (cat.mode === "belly_roll") {
            loafCat(18 + Math.random() * 16);
          } else if (cat.mode === "pet_nuzzle") {
            sitCat(10 + Math.random() * 8);
          } else if (cat.mode === "watch_lake") {
            cat.playerPlay = false;
            pickNextCatGoal(g);
          } else if (cat.mode === "groom" || cat.mode === "stretch") {
            pickNextCatGoal(g);
          } else {
            pickNextCatGoal(g);
          }
        }
      }

      function catPropColor(theme, day, dusk, night) {
        const color = themeMix(theme, day, dusk, night);
        const wet = state.weather === "rain" || state.weather === "fog";
        const tint = theme.w.day * (wet ? 0.28 : state.weather === "snow" ? 0.18 : 0);
        if (tint > 0) {
          const ambient = wet ? [108, 122, 137] : [209, 218, 230];
          for (let i = 0; i < 3; i++) color[i] += (ambient[i] - color[i]) * tint;
        }
        return color;
      }

      function drawCatBedBack(ctx,g,theme,sunOffsetX) {
        if(catProps.cushionLoc!=="yard")return;
        const {x,y}=catGroundPoint(g,catProps.bed);
        const scale=bedScale(g);
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
        paintBed(ctx,theme,state.weather,sunOffsetX,cat.mode==="sleep_bed");
        ctx.restore();
      }

      function drawCatBedFront(ctx,g,theme) {
        if(catProps.cushionLoc!=="yard")return;
        const {x,y}=catGroundPoint(g,catProps.bed);
        const scale=bedScale(g);
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
        paintBed(ctx,theme,state.weather,0,true,true);
        ctx.restore();
      }

      // 嘴里叼着的垂挂小软垫（随步伐轻柔晃动）
      function drawCarriedCushion(ctx, mouthX, mouthY, theme, elapsed, moving) {
        const topCol = catPropColor(theme, [255, 219, 171], [219, 169, 136], [74, 84, 104]);
        const edgeCol = catPropColor(theme, [192, 157, 139], [166, 124, 106], [46, 56, 76]);
        const sway = moving ? Math.sin(2 * Math.PI * cat.phase - 0.5) * 0.14 : Math.sin(elapsed * 3) * 0.04;

        ctx.save();
        ctx.translate(mouthX, mouthY);
        ctx.rotate(sway);
        ctx.fillStyle = colStr(edgeCol, 1);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(3.4, 2.2, 4.6, 8.8, 1.8, 11.2);
        ctx.quadraticCurveTo(-2.6, 12.6, -5.8, 9.6);
        ctx.bezierCurveTo(-7.2, 6.2, -3.6, 1.8, 0, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = colStr(topCol, 1);
        ctx.beginPath();
        ctx.moveTo(0, 0.4);
        ctx.bezierCurveTo(2.7, 2.4, 3.6, 8.0, 1.2, 10.2);
        ctx.quadraticCurveTo(-2.2, 11.4, -4.8, 8.8);
        ctx.bezierCurveTo(-5.8, 5.8, -2.8, 2.0, 0, 0.4);
        ctx.closePath();
        ctx.fill();

        // 折叠软垫的布面小折痕
        ctx.strokeStyle = colStr(edgeCol, 0.55);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-0.4, 2.2);
        ctx.quadraticCurveTo(-1.4, 6.0, -0.6, 9.2);
        ctx.stroke();
        ctx.restore();
      }

      function drawCatHouseBack(ctx,g,theme) {
        const hg=getCatHouseGeom(g);
        paintHouse(ctx,hg,theme,state.weather,false);
        if(catProps.cushionLoc==="house"){
          ctx.save();
          ctx.translate(hg.doorCx+3*hg.sc,hg.doorCy-1.5*hg.sc);
          ctx.scale(hg.sc,hg.sc);
          paintBed(ctx,theme,state.weather,0,false,false,true);
          ctx.restore();
        }
      }

      // 下雨时单坡斜木顶上的雨滴反弹水花与低檐滴水（直接按屋顶四顶点双线性插值，100% 精准落在木顶上）
      function drawCatHouseRainSplash(ctx, hg, elapsed) {
        const { roofLF, roofRF, roofLB, roofRB, sc } = hg;
        const roofPt = (u, v) => ({
          x: (roofLB.x + (roofRB.x - roofLB.x) * u) * (1 - v) + (roofLF.x + (roofRF.x - roofLF.x) * u) * v,
          y: (roofLB.y + (roofRB.y - roofLB.y) * u) * (1 - v) + (roofLF.y + (roofRF.y - roofLF.y) * u) * v,
        });
        const hits = [
          [0.14, 0.35, -0.22, 2.25, 0.06],
          [0.32, 0.62, -0.15, 2.55, 0.38],
          [0.52, 0.28, -0.08, 2.15, 0.72],
          [0.72, 0.56,  0.04, 2.60, 0.19],
          [0.86, 0.34,  0.10, 2.30, 0.54],
          [0.44, 0.78, -0.10, 2.40, 0.28],
          [0.64, 0.74,  0.06, 2.20, 0.64],
          [0.24, 0.22, -0.18, 2.35, 0.47],
        ];
        ctx.save();
        ctx.lineCap = "round";
        for (let i = 0; i < hits.length; i++) {
          const [uPos, vPos, bias, freq, phase0] = hits[i];
          const p = roofPt(uPos, vPos);
          const t = (elapsed * freq + phase0) % 1;
          if (t > 0.56) continue;
          const u = t / 0.56;
          const alpha = Math.sin(Math.PI * u) * 0.60;

          ctx.strokeStyle = `rgba(228, 242, 255, ${alpha * 0.48})`;
          ctx.lineWidth = 0.75 * sc;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, (1.0 + u * 2.6) * sc, (0.4 + u * 0.8) * sc, -0.18, 0, Math.PI * 2);
          ctx.stroke();

          const jump = 4 * (3.6 + (i % 3) * 1.1) * u * (1 - u) * sc;
          const spread = (1.8 + (i % 2) * 0.85) * u * sc;
          ctx.fillStyle = `rgba(238, 247, 255, ${alpha * 0.88})`;
          ctx.beginPath();
          ctx.arc(p.x - spread + bias * u * sc, p.y - jump * 0.92, 0.68 * sc * (1 - u * 0.35), 0, Math.PI * 2);
          ctx.arc(p.x + spread + bias * u * sc, p.y - jump, 0.72 * sc * (1 - u * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }

        // 顺着低左檐与前檐垂落的极细滴水线
        [
          [0.04, 0.85, 22, 1.38, 0.14],
          [0.06, 0.36, 18, 1.24, 0.48],
          [0.42, 0.98, 24, 1.12, 0.78],
        ].forEach(([uPos, vPos, fallH, freq, p0]) => {
          const p = roofPt(uPos, vPos);
          const t = (elapsed * freq + p0) % 1;
          const y = p.y + hg.roofThick + t * t * fallH * sc;
          const a = Math.sin(Math.PI * t) * 0.36;
          ctx.strokeStyle = `rgba(220, 236, 252, ${a})`;
          ctx.lineWidth = 0.8 * sc;
          ctx.beginPath();
          ctx.moveTo(p.x, y);
          ctx.lineTo(p.x - 0.4 * sc, y + 3.0 * sc);
          ctx.stroke();
        });
        ctx.restore();
      }

      function drawCatHouseFront(ctx,g,theme,elapsed) {
        const hg=getCatHouseGeom(g);
        const {roofLF,roofRF,roofLB,roofRB}=hg;
        ctx.save();
        paintHouse(ctx,hg,theme,state.weather,true);
        // 4) 下雪时在单坡顶平贴一层杭州初雪薄雪（顺同一灭点严格收在顶面四边内）
        if (state.weather === "snow") {
          const snowTop = catPropColor(theme, [244, 249, 255], [230, 210, 214], [96, 116, 152]);
          const snowShade = catPropColor(theme, [172, 192, 218], [162, 144, 162], [52, 66, 96]);
          const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          const sLB = lerpPt(roofLB, roofRF, 0.04);
          const sRB = lerpPt(roofRB, roofLF, 0.04);
          const sRF = lerpPt(roofRF, roofLB, 0.05);
          const sLF = lerpPt(roofLF, roofRB, 0.07);

          const snowGrad = ctx.createLinearGradient(roofRB.x, roofRB.y, roofLF.x, roofLF.y);
          snowGrad.addColorStop(0, colStr(snowTop, 0.84));
          snowGrad.addColorStop(0.68, colStr(snowTop, 0.74));
          snowGrad.addColorStop(1, colStr(snowTop, 0.56));
          ctx.fillStyle = snowGrad;
          ctx.beginPath();
          ctx.moveTo(sLF.x, sLF.y);
          ctx.lineTo(sRF.x, sRF.y);
          ctx.lineTo(sRB.x, sRB.y);
          ctx.lineTo(sLB.x, sLB.y);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = colStr(snowShade, 0.40);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(sLF.x, sLF.y + 0.4);
          ctx.lineTo(sRF.x, sRF.y + 0.4);
          ctx.stroke();
        }

        // 5) 下雨时单坡斜木顶上的雨滴反弹水花与低檐滴水
        if (state.weather === "rain") {
          drawCatHouseRainSplash(ctx, hg, elapsed);
        }
        ctx.restore();
      }

      // 钻进猫屋后的专属卧姿：蜷在屋里暗影软垫上，小脑袋和双前爪探向左侧方正门洞外面朝左边天台望雨/望雪
      function drawCatInHouse(ctx, g, theme, elapsed) {
        if (cat.doorMix > 0.01) {
          drawCatAtDoor(ctx, g, theme, elapsed, cat.doorMix);
          return;
        }
        const hg = getCatHouseGeom(g);
        const sc = hg.sc * 0.86;
        const outlineCol = colStr(themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]), 1);
        const breath = Math.sin(elapsed * 2.0) * 0.42;
        const blinkCycle = elapsed % 4.6;
        const blinking = blinkCycle > 4.38 && blinkCycle < 4.54;
        const headBob = Math.sin(elapsed * 0.7) * 0.28;

        ctx.save();
        // 手绘猫屋就绪时用真实左侧开口上沿与右壁裁切，确保小猫在屋里绝不穿透屋顶或木框
        if (hg.spriteRect) {
          const sr = hg.spriteRect;
          ctx.beginPath();
          ctx.rect(sr.doorLeftX - 6 * sc, sr.doorTopY + 1, sr.doorRightX - sr.doorLeftX + 10 * sc, sr.doorCy - sr.doorTopY + 4 * sc);
          ctx.clip();
        }
        // 精准落在左侧开口地面中央
        ctx.translate(hg.doorCx + 1.2 * sc, hg.doorCy - 0.6 * sc);
        ctx.scale(sc, sc);

        // 蜷在屋腔深处暗影里的身躯（向右后延伸进屋腔，自然被正面木墙遮住后半截）
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(5.8, -4.2 + breath * 0.25, 9.2, 5.4 + breath * 0.2, 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(4.4, -4.6 + breath * 0.25, 7.8, 4.9 + breath * 0.2, 0.06, 0, Math.PI * 2);
        ctx.fill();

        // 搭在门洞门槛内侧的一对小白前爪
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(-2.2, 0.1, 2.2, 1.25, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(1.0, 0.4, 2.2, 1.25, 0.05, 0, Math.PI * 2);
        ctx.ellipse(-2.0, -0.2, 2.0, 1.18, -0.06, 0, Math.PI * 2);
        ctx.fill();

        // 探向左侧门外望雨的小脑袋（3/4 朝左微偏前）
        ctx.save();
        ctx.translate(-1.2, -8.2 + headBob);
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.1, 4.6, 0, 0, Math.PI * 2);
        ctx.ellipse(-3.2, 0.9, 2.1, 1.55, 0.15, 0, Math.PI * 2);
        // 左右两只尖耳
        ctx.moveTo(-3.6, -2.5); ctx.lineTo(-4.1, -7.4); ctx.lineTo(-0.7, -4.1);
        ctx.moveTo(0.4, -4.1); ctx.lineTo(3.6, -7.3); ctx.lineTo(4.0, -2.3);
        ctx.fill();

        // 暖粉内耳
        ctx.fillStyle = theme.catEar;
        ctx.beginPath();
        ctx.moveTo(-3.2, -2.9); ctx.lineTo(-3.5, -6.0); ctx.lineTo(-1.3, -3.9);
        ctx.moveTo(1.1, -3.9); ctx.lineTo(3.0, -6.0); ctx.lineTo(3.3, -2.8);
        ctx.fill();

        // 望向左边雨幕的双眼（带慢眨眼）
        if (blinking) {
          ctx.strokeStyle = outlineCol;
          ctx.lineWidth = 0.78;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(-2.6, -0.35, 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0.5, -0.35, 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else {
          ctx.fillStyle = outlineCol;
          ctx.beginPath();
          ctx.ellipse(-2.55, -0.45, 0.56, 0.52, 0, 0, Math.PI * 2);
          ctx.ellipse(0.55, -0.45, 0.60, 0.54, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.restore();
      }

      // 趴在猫屋门口看雨：后半身留在屋里（被门洞裁切、正面木墙遮住），胸口、前爪和下巴探出门外贴着地面，
      // 大多时候眯着眼，隔一阵抬头张望一下雨幕；mix 0→1 时从屋里慢慢往外挪
      function drawCatAtDoor(ctx, g, theme, elapsed, mix) {
        const hg = getCatHouseGeom(g);
        const sc = hg.sc * 0.86;
        const outlineCol = colStr(themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]), 1);
        const m = mix * mix * (3 - 2 * mix);
        const shift = (1 - m) * 8;
        const breath = Math.sin(elapsed * 1.7) * 0.35;
        const lookCycle = (elapsed + 3.1) % 9.4;
        const lookUp = lookCycle < 1.9 ? Math.sin((lookCycle / 1.9) * Math.PI) : 0;
        const earTwitch = (elapsed + 1.3) % 6.7 < 0.22 ? 0.5 : 0;

        ctx.save();
        if (hg.spriteRect) {
          const sr = hg.spriteRect;
          // 门外部分不裁（小猫在侧墙前面）；门内部分只露出门洞，后半身自然藏进屋腔
          ctx.beginPath();
          ctx.rect(sr.doorLeftX - 60 * sc, sr.doorTopY - 30 * sc, 60 * sc + 1.2 * sc, sr.doorCy - sr.doorTopY + 38 * sc);
          ctx.rect(sr.doorLeftX - 6 * sc, sr.doorTopY + 1, sr.doorRightX - sr.doorLeftX + 10 * sc, sr.doorCy - sr.doorTopY + 4 * sc);
          ctx.clip();
        }
        ctx.translate(hg.doorCx + (1.2 + shift) * sc, hg.doorCy - 0.6 * sc);
        ctx.scale(sc, sc);

        // 门外贴地的一小片柔影
        ctx.fillStyle = `rgba(42, 60, 92, ${(theme.shadowAlpha * 0.42 * m).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(-8.5, 0.9, 7.8, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 留在屋里的后半身
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(4.2, -3.2 + breath * 0.2, 9.0, 4.3 + breath * 0.2, 0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(3.0, -3.5 + breath * 0.2, 7.8, 3.9 + breath * 0.2, 0.04, 0, Math.PI * 2);
        ctx.fill();

        // 探出门外的胸口
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(-5.8, -2.9, 5.6, 3.7 + breath * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(-6.2, -3.2, 5.0, 3.4 + breath * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // 揣在下巴底下、伸出门外的一对前爪
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(-11.2, 0.2, 2.5, 1.3, -0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(-11.6, -0.2, 2.3, 1.2, -0.05, 0, Math.PI * 2);
        ctx.ellipse(-9.2, 0.2, 2.3, 1.2, 0.04, 0, Math.PI * 2);
        ctx.fill();

        // 搁在前爪上的脑袋（隔一阵抬起来看看雨）
        ctx.save();
        ctx.translate(-10.4, -5.9 - lookUp * 1.6 + breath * 0.12);
        ctx.rotate(-0.06 + lookUp * 0.05);
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.1, 4.5, 0, 0, Math.PI * 2);
        ctx.ellipse(-3.1, 0.9, 2.1, 1.5, 0.15, 0, Math.PI * 2);
        ctx.moveTo(-3.6, -2.4); ctx.lineTo(-4.2 - earTwitch, -7.2); ctx.lineTo(-0.7, -4.0);
        ctx.moveTo(0.4, -4.0); ctx.lineTo(3.6, -7.1); ctx.lineTo(4.0, -2.2);
        ctx.fill();
        ctx.fillStyle = theme.catEar;
        ctx.beginPath();
        ctx.moveTo(-3.2, -2.8); ctx.lineTo(-3.6 - earTwitch * 0.8, -5.8); ctx.lineTo(-1.3, -3.8);
        ctx.moveTo(1.1, -3.8); ctx.lineTo(3.0, -5.8); ctx.lineTo(3.3, -2.7);
        ctx.fill();
        if (lookUp > 0.35) {
          ctx.fillStyle = outlineCol;
          ctx.beginPath();
          ctx.ellipse(-2.55, -0.4, 0.56, 0.52, 0, 0, Math.PI * 2);
          ctx.ellipse(0.55, -0.4, 0.6, 0.54, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 平时眯着眼
          ctx.strokeStyle = outlineCol;
          ctx.lineWidth = 0.75;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(-2.6, -0.5, 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0.5, -0.5, 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
        ctx.restore();

        ctx.restore();
      }

      function drawCatBowl(ctx,g,theme,sunOffsetX) {
        paintBowl(ctx,catGroundPoint(g,catProps.bowl),getCatHouseGeom(g).sc,theme,state.weather,sunOffsetX);
      }

      function drawCatBowlFrontLip(ctx,g,theme) {
        paintBowl(ctx,catGroundPoint(g,catProps.bowl),getCatHouseGeom(g).sc,theme,state.weather,0,true);
      }

      function drawYarnBall(ctx, g, theme, sunOffsetX) {
        const b = catProps.ball;
        if (!b.tailNodes || b.tailNodes.length !== YARN_TAIL_COUNT) {
          initYarnTail(g);
        }
        const { x, y, scale: sc } = catGroundPoint(g, b);
        const shShift = Math.max(-5, Math.min(5, sunOffsetX * 0.02));

        // 低饱和暖灰珊瑚橘毛线球（与秋杏和水泥地极搭）
        const yarnLit = catPropColor(theme, [224, 152, 126], [208, 126, 102], [78, 70, 84]);
        const yarnMid = catPropColor(theme, [196, 118, 94], [174, 94, 78], [56, 50, 66]);
        const yarnDark = catPropColor(theme, [148, 84, 68], [126, 66, 56], [36, 34, 48]);

        // 1. 先在世界坐标里画 6 节点柔性拖尾毛线（随球 2D 路径真实弯折甩动，带极淡地面影）
        const nodes = b.tailNodes;
        if (nodes && nodes.length >= 3) {
          const traceString = (ox, oy) => {
            ctx.beginPath();
            ctx.moveTo(nodes[0].x + ox, nodes[0].y + oy);
            for (let i = 1; i < nodes.length - 1; i++) {
              const mx = (nodes[i].x + nodes[i + 1].x) * 0.5 + ox;
              const my = (nodes[i].y + nodes[i + 1].y) * 0.5 + oy;
              ctx.quadraticCurveTo(nodes[i].x + ox, nodes[i].y + oy, mx, my);
            }
            const last = nodes[nodes.length - 1];
            ctx.lineTo(last.x + ox, last.y + oy);
          };
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = `rgba(18, 28, 46, ${(theme.shadowAlpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.0, 1.35 * sc);
          traceString(shShift * 0.25 * sc, 1.1 * sc);
          ctx.stroke();

          ctx.strokeStyle = colStr(yarnMid, 0.90);
          ctx.lineWidth = Math.max(0.95, 1.15 * sc);
          traceString(0, 0);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(sc, sc);

        // 2. 球底阴影
        ctx.fillStyle = `rgba(18, 28, 46, ${theme.shadowAlpha * 0.68})`;
        ctx.beginPath();
        ctx.ellipse(shShift, 1.0, 6.2, 2.0, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3. 球体渐变
        const r = 5.4;
        const grad = ctx.createRadialGradient(-1.8, -r - 1.4, 0.8, 0, -r, r * 1.1);
        grad.addColorStop(0, colStr(yarnLit, 1));
        grad.addColorStop(0.65, colStr(yarnMid, 1));
        grad.addColorStop(1, colStr(yarnDark, 1));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -r, r, 0, Math.PI * 2);
        ctx.fill();

        // 4. 随真实 2D 滚动方向与角度旋转的交叉毛线纹理
        ctx.save();
        ctx.translate(0, -r);
        ctx.rotate(b.rot);
        ctx.strokeStyle = colStr(yarnDark, 0.44);
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.82, r * 0.34, 0.45, 0, Math.PI * 2);
        ctx.moveTo(-r * 0.65, r * 0.35);
        ctx.quadraticCurveTo(0, -r * 0.45, r * 0.68, r * 0.28);
        ctx.moveTo(-r * 0.40, -r * 0.62);
        ctx.quadraticCurveTo(r * 0.28, 0.1, -r * 0.30, r * 0.68);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }

      // 四足步态表（顺序：0 远后、1 远前、2 近后、3 近前）
      // start: 触地相位；support: 支撑期占比；offset: 相对髋/肩的落脚中心偏移；span: 半步幅；lift: 抬脚高度
      const CAT_GAITS = {
        walk: [
          { start: 0.00, support: 0.64, offset: -0.5, span: 5.8, lift: 2.3 },
          { start: 0.22, support: 0.64, offset:  0.8, span: 5.8, lift: 2.5 },
          { start: 0.50, support: 0.64, offset: -0.5, span: 6.0, lift: 2.5 },
          { start: 0.72, support: 0.64, offset:  0.8, span: 6.0, lift: 2.7 }
        ],
        trot: [
          { start: 0.00, support: 0.50, offset: -0.7, span: 7.0, lift: 3.4 },
          { start: 0.54, support: 0.50, offset:  1.1, span: 7.0, lift: 3.6 },
          { start: 0.50, support: 0.50, offset: -0.7, span: 7.2, lift: 3.6 },
          { start: 0.04, support: 0.50, offset:  1.1, span: 7.2, lift: 3.8 }
        ],
        gallop: [
          { start: 0.00, support: 0.31, offset: -0.2, span: 6.5, lift: 4.8 },
          { start: 0.52, support: 0.30, offset:  1.8, span: 6.4, lift: 4.5 },
          { start: 0.11, support: 0.31, offset:  0.3, span: 6.8, lift: 5.2 },
          { start: 0.63, support: 0.30, offset:  2.2, span: 6.7, lift: 4.9 }
        ]
      };

      function lerpAnglePhase(a, b, t) {
        let diff = ((b - a + 0.5) % 1 + 1) % 1 - 0.5;
        return ((a + diff * t) % 1 + 1) % 1;
      }

      function catBlendedGaitSteps() {
        const gMix = cat.gallopMix;
        const tMix = cat.trotMix * (1 - gMix);
        const wMix = Math.max(0, 1 - gMix - tMix);
        const gallopScale = 0.72 + 0.28 * cat.effort;
        const motionScale = reduceCatMotion.matches ? 0.72 : 1;
        return [0, 1, 2, 3].map(function (i) {
          const w = CAT_GAITS.walk[i];
          const tr = CAT_GAITS.trot[i];
          const ga = CAT_GAITS.gallop[i];
          const wtPhase = (wMix + tMix) > 0.001 ? lerpAnglePhase(w.start, tr.start, tMix / (wMix + tMix)) : tr.start;
          const start = lerpAnglePhase(wtPhase, ga.start, gMix);
          const support = w.support * wMix + tr.support * tMix + ga.support * gMix;
          const offset = w.offset * wMix + tr.offset * tMix + ga.offset * gMix;
          const span = (w.span * wMix + tr.span * tMix + ga.span * gallopScale * gMix) *
            (0.90 + 0.10 * motionScale);
          const lift = (w.lift * wMix + tr.lift * tMix + ga.lift * gallopScale * gMix) * motionScale;
          return { start, support, offset, span, lift };
        });
      }

      // 周期步幅严格满足 strideLen * support === 2 * span，保证脚掌锚定期间离地位置与步幅零误差衔接。
      function catCurrentStrideLength() {
        const steps = catBlendedGaitSteps();
        let sum = 0;
        for (let i = 0; i < 4; i++) sum += (2 * steps[i].span) / steps[i].support;
        return Math.max(12, sum * 0.25);
      }

      // 两段骨骼解析解（手性正交法线，360° 连续不翻折：bendSign = +1 膝盖朝前凸，-1 肘部朝后凸）
      function solveTwoBone(ax, ay, bx, by, l1, l2, bendSign) {
        let dx = bx - ax;
        let dy = by - ay;
        let dist = Math.hypot(dx, dy);
        const minD = Math.abs(l1 - l2) + 0.35;
        const maxD = l1 + l2 - 0.06;
        if (dist < 0.001) { dx = 0; dy = minD; dist = minD; }
        const clamped = Math.max(minD, Math.min(maxD, dist));
        const ux = dx / dist;
        const uy = dy / dist;
        const cosA = (l1 * l1 + clamped * clamped - l2 * l2) / (2 * l1 * clamped);
        const proj = l1 * Math.max(-1, Math.min(1, cosA));
        const h = Math.sqrt(Math.max(0, l1 * l1 - proj * proj));
        const nx = uy * bendSign;
        const ny = -ux * bendSign;
        return [ax + ux * proj + nx * h, ay + uy * proj + ny * h];
      }

      // 计算当前移动帧的柔性脊柱骨架（髋、腰背拱点、肩、头颈、尾巴波形）
      function catMovingSkeleton(elapsed) {
        const p = cat.phase;
        const gMix = cat.gallopMix;
        const tMix = cat.trotMix * (1 - gMix);
        const wMix = Math.max(0, 1 - gMix - tMix);
        const motion = reduceCatMotion.matches ? 0.68 : 1;
        const eff = (0.55 + 0.45 * cat.effort) * motion;
        // 斜向/纵向走时轻微透视缩短机身水平跨度，消除纯侧面横移感
        const foreshorten = 1 - 0.18 * Math.abs(cat.vyRatio);

        // 1. 步态身体起伏、俯仰与脊柱屈伸
        // 慢走：肩髋轻柔交替微晃；小跑：两倍频轻弹；飞奔：0.45 大腾空舒展、0.95 收腹高弓背
        const walkHipBob = Math.sin(2 * Math.PI * (p - 0.12)) * 0.32 * motion;
        const walkShBob = Math.sin(2 * Math.PI * (p - 0.34)) * 0.32 * motion;
        const trotBob = -Math.cos(4 * Math.PI * (p - 0.28)) * 0.68 * motion;

        const galStretch = Math.cos(2 * Math.PI * (p - 0.46)); // +1 舒展腾空，-1 收腹集聚
        const galBob = (-0.80 * Math.cos(2 * Math.PI * (p - 0.45)) -
          1.10 * Math.cos(4 * Math.PI * (p - 0.45))) * eff;
        const galPitch = -Math.cos(2 * Math.PI * (p - 0.28)) * 0.15 * eff; // <0 蹬地昂起，>0 前腿承重下沉
        const galArch = Math.max(-0.35, -galStretch) * 2.55 * eff; // 收腿期脊柱高高向上拱成 C 形

        const baseSpan = (14.0 * wMix + 14.5 * tMix + (14.2 + galStretch * 2.45 * eff) * gMix) * foreshorten;
        const centerShiftX = (galStretch * 0.55 * gMix) * foreshorten;
        const baseY = -10.6 + trotBob * tMix + galBob * gMix;
        const pitch = galPitch * gMix + Math.sin(4 * Math.PI * p) * 0.025 * tMix;

        const hipX = centerShiftX - baseSpan * 0.50;
        const shoulderX = centerShiftX + baseSpan * 0.50;
        const hipY = baseY + walkHipBob * wMix - baseSpan * 0.5 * pitch;
        const shoulderY = baseY + walkShBob * wMix + baseSpan * 0.5 * pitch;

        // 腰背拱点：慢走平顺柔美，飞奔收腿时连背带腹整体上拱（收腹不鼓肚）
        const spineArch = -0.15 * wMix + (0.25 - trotBob * 0.35) * tMix + galArch * gMix;
        const midX = (hipX + shoulderX) * 0.5 - spineArch * 0.12;
        const midY = (hipY + shoulderY) * 0.5 - spineArch;

        // 2. 头颈陀螺仪：慢走平稳微点，加速追跑时脖子向前探平、压低视线盯紧目标，并带落地滞后缓冲
        const runDrive = tMix * 0.45 + gMix * (0.65 + 0.35 * cat.effort);
        const headLagBob = Math.sin(2 * Math.PI * (p - 0.80)) * 0.55 * gMix * eff +
          Math.sin(4 * Math.PI * (p - 0.36)) * 0.28 * tMix * motion;
        const headX = shoulderX + (3.85 + 1.55 * runDrive) * foreshorten;
        const headY = shoulderY - 3.85 + 1.65 * runDrive + headLagBob;
        const headTilt = pitch * 0.32 + 0.08 * runDrive;
        const earBack = runDrive * 0.42; // 冲刺专注时耳朵微微向后压低

        return {
          hipX, hipY, midX, midY, shoulderX, shoulderY,
          spineArch, pitch, runDrive, foreshorten,
          headX, headY, headTilt, earBack, elapsed
        };
      }

      // 四足统一地面锚定器：支撑期全部锁死在里程地面锚点上（0% 滑步），摆动期柔和折腕/提踝前掠
      function solveCatPaws(g, point, skel) {
        const steps = catBlendedGaitSteps();
        const { scale } = point;
        const foreshorten = skel.foreshorten;
        let track = cat.pawTrack;
        if (!track || track.dir !== cat.dir || track.w !== g.w || track.h !== g.h) {
          track = {
            dir: cat.dir, w: g.w, h: g.h,
            anchors: [null, null, null, null],
            liftoffs: [null, null, null, null]
          };
          cat.pawTrack = track;
        }

        // 斜向走时给远侧与近侧脚轻微纵深差，贴合地面阴影椭圆（远侧 0.0，近侧 1.25）
        const slantY = cat.vyRatio * 0.45;
        const groundYs = [-0.05 - slantY, -0.05 + slantY, 1.22 - slantY, 1.22 + slantY];
        const roots = [
          [skel.hipX - 0.6, skel.hipY + 0.6],
          [skel.shoulderX - 0.6, skel.shoulderY + 0.7],
          [skel.hipX + 0.3, skel.hipY + 0.9],
          [skel.shoulderX + 0.4, skel.shoulderY + 1.0]
        ];

        return steps.map(function (step, i) {
          const isHind = (i === 0 || i === 2);
          const [rx, ry] = roots[i];
          const groundY = groundYs[i];
          const rawPhase = cat.phase - step.start;
          const cycle = Math.floor(rawPhase);
          const age = rawPhase - cycle;
          const span = step.span * foreshorten;
          const offset = step.offset * foreshorten;
          let anchor = track.anchors[i];

          if (age < step.support) {
            const progress = age / step.support;
            if (!anchor || !anchor.active) {
              // 初次进入支撑期时锁死地面里程锚点，直到离地前绝不重绑
              const travelSinceTouch = (anchor === null ? progress : Math.min(progress, 0.18)) * (2 * span);
              const touchTravel = cat.travel - travelSinceTouch;
              anchor = {
                active: true,
                touchTravel,
                touchLocalX: rx + offset + span
              };
              track.anchors[i] = anchor;
            }
            const rawX = anchor.touchLocalX - (cat.travel - anchor.touchTravel);
            const maxReach = span + 4.8;
            const footX = Math.max(rx + offset - maxReach, Math.min(rx + offset + maxReach, rawX));
            track.liftoffs[i] = { x: footX, y: groundY };
            return { x: footX, y: groundY, swing: 0, lift: 0, supportProgress: progress, isHind };
          }

          if (anchor) anchor.active = false;
          // 摆动期：从离地位置轻巧提起，后腿飞奔时顺惯性后扬再收腹，前腿折腕前探并在落地前微扣缓冲
          const u = (age - step.support) / (1 - step.support);
          const liftoff = track.liftoffs[i];
          const fromX = liftoff
            ? Math.max(rx + offset - span - 4.5, liftoff.x)
            : (rx + offset - span);
          const targetX = rx + offset + span;

          // 落地前（u > 0.86）爪子有极轻微的向后回扣缓冲（Paw Retraction），消除戳地机械感
          const forwardCurve = u < 0.86
            ? smooth01(0, 0.86, u) * 1.03
            : 1.03 - 0.03 * smooth01(0.86, 1.0, u);
          const footX = fromX + (targetX - fromX) * forwardCurve;

          // 后腿蹬离瞬间（u ≈ 0.32）扬得略高，前腿在摆动中段（u ≈ 0.48）折腕抬高
          const skewU = isHind ? Math.pow(u, 0.78) : Math.pow(u, 0.92);
          const lift = step.lift * Math.sin(Math.PI * skewU);
          return { x: footX, y: groundY - lift, swing: u, lift, supportProgress: -1, isHind };
        });
      }

      // 绘制真实解剖的猫后腿（髋 → 朝前凸的膝盖 + 饱满大腿肌群 → 朝后折的飞节 Hock → 脚掌）
      function drawCatHindLeg(ctx, hx, hy, paw, bodyCol, outlineCol, isFar) {
        const fx = paw.x;
        const fy = paw.y;
        const swing = paw.swing;
        // 飞节（Hock）位于脚掌后上方：支撑蹬地时鲜明向后折出 Z 形，高抬蹬空时顺势舒展
        const kickBack = (paw.lift > 0.5 && fx < hx - 2) ? Math.min(1, (hx - 2 - fx) / 6) * 0.45 : 0;
        const hockOffsetX = -2.15 + kickBack * 1.1;
        const hockOffsetY = -3.15 + paw.lift * 0.22;
        const akx = fx + hockOffsetX;
        const aky = fy + hockOffsetY;
        const [kx, ky] = solveTwoBone(hx, hy, akx, aky, 4.9, 5.1, +1);

        // 落地时脚趾平贴地面，腾空后摆时脚尖顺跖骨自然向后下舒展
        const toeExtend = swing > 0 ? Math.sin(Math.PI * swing) * 0.75 : 0;
        const toeX = fx + 1.05 - toeExtend * 0.9;
        const toeY = fy + toeExtend * 0.45;

        function strokeLimb(color, width, thighWidth) {
          // 大腿饱满锥形上段（避免细铁丝直接戳进椭圆肚子）
          ctx.strokeStyle = color;
          ctx.lineWidth = thighWidth;
          ctx.beginPath();
          ctx.moveTo(hx - 0.3, hy - 0.2);
          ctx.quadraticCurveTo(hx + 1.1, (hy + ky) * 0.5, kx, ky);
          ctx.stroke();

          // 小腿 → 飞节 → 跖骨 → 猫爪肉垫
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(kx, ky);
          ctx.lineTo(akx, aky);
          ctx.lineTo(fx - 0.2, fy - 0.15);
          ctx.lineTo(toeX, toeY);
          ctx.stroke();
        }

        if (!isFar && outlineCol) {
          strokeLimb(outlineCol, 2.65, 3.95);
        }
        strokeLimb(bodyCol, isFar ? 2.15 : 2.18, isFar ? 3.2 : 3.5);
      }

      // 绘制真实解剖的猫前腿（肩 → 朝后凸的肘部 → 腕部 → 抬腿向胸下勾折、落地平铺的前爪）
      function drawCatForeLeg(ctx, sx, sy, paw, bodyCol, outlineCol, isFar) {
        const fx = paw.x;
        const fy = paw.y;
        const swing = paw.swing;
        // 摆动前半段（u ∈ [0.05, 0.72]）手腕柔软向后弯曲、把爪尖收向胸下；临近落地时手腕打开向前伸爪
        const wristFold = swing > 0 ? Math.sin(Math.PI * Math.min(1, swing / 0.82)) *
          (1 - smooth01(0.68, 0.96, swing)) : 0;

        const wx = fx - 0.55 + wristFold * 1.95;
        const wy = fy - 1.15 - wristFold * 0.35;
        const [ex, ey] = solveTwoBone(sx, sy, wx, wy, 5.1, 5.3, -1);

        const pawTipX = fx + 1.05 - wristFold * 2.25;
        const pawTipY = fy + wristFold * 0.75;

        function strokeLimb(color, width, upperWidth) {
          ctx.strokeStyle = color;
          ctx.lineWidth = upperWidth;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(wx, wy);
          ctx.lineTo(pawTipX, pawTipY);
          ctx.stroke();
        }

        if (!isFar && outlineCol) {
          strokeLimb(outlineCol, 2.55, 3.35);
        }
        strokeLimb(bodyCol, isFar ? 2.05 : 2.12, isFar ? 2.75 : 2.9);
      }

      // 绘制多节柔性波浪尾巴：慢走优雅竖起成问号钩，小跑斜举，飞奔向后拉平压低作平衡舵并传递滞后正弦波
      function drawCatDynamicTail(ctx, hipX, hipY, skel, theme) {
        const run = skel.runDrive;
        const p = cat.phase;
        const e = skel.elapsed;
        // 滞后波传递：尾中段滞后 0.20 周期，尾尖滞后 0.42 周期
        const wave1 = Math.sin(2 * Math.PI * (p - 0.20)) * (1.1 + 1.6 * run) +
          Math.sin(e * 2.2) * 0.6 * (1 - run);
        const wave2 = Math.sin(2 * Math.PI * (p - 0.42)) * (1.8 + 2.8 * run) +
          Math.sin(e * 2.2 - 0.7) * 1.1 * (1 - run);

        const rootX = hipX - 2.6 * skel.foreshorten;
        const rootY = hipY - 1.2;
        // run=0（慢走）：高竖微弯 (-10, -13)；run=1（冲刺）：向后水平拉长 (-16.5, -2.5)
        const c1x = rootX - (4.8 + 2.4 * run);
        const c1y = rootY - (4.2 - 3.4 * run) + wave1 * 0.55;
        const c2x = rootX - (7.6 + 5.2 * run) + wave1 * 0.35 * (1 - run);
        const c2y = rootY - (9.8 - 8.2 * run) + wave1;
        const tipX = rootX - (6.4 + 9.8 * run) + wave2 * 0.45 * (1 - run * 0.6);
        const tipY = rootY - (12.2 - 10.4 * run) + wave2;

        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(rootX, rootY);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();
      }

      // 绘制三点柔性脊柱包络猫躯干（背线与腹线随脊柱同向拱起或舒展，收腿收腹、不鼓胖肚子）
      function drawCatFlexibleTorso(ctx, skel, theme) {
        const { hipX, hipY, midX, midY, shoulderX, shoulderY, spineArch } = skel;
        const rHip = 3.95;
        const rChest = 4.25;
        // 弓背时腰腹同步微收，拉长腾空时腰身修长流线
        const archTuck = Math.max(0, spineArch) * 0.28;
        const topMidY = midY - 4.15;
        const botMidY = midY + 3.95 - archTuck;

        function traceTorsoPath(dx, dy, grow) {
          const hx = hipX + dx, hy = hipY + dy;
          const sx = shoulderX + dx, sy = shoulderY + dy;
          const mx = midX + dx;
          const rh = rHip + grow;
          const rc = rChest + grow;
          ctx.beginPath();
          // 后臀圆润包络 → 柔滑脊背上缘 → 前胸圆润包络 → 收紧腰腹下缘
          ctx.moveTo(hx, hy - rh);
          ctx.quadraticCurveTo(mx, topMidY + dy - grow, sx + 0.4, sy - rc);
          ctx.bezierCurveTo(sx + rc * 1.25, sy - rc * 0.55, sx + rc * 1.22, sy + rc * 0.82, sx - 0.2, sy + rc);
          ctx.quadraticCurveTo(mx, botMidY + dy + grow, hx + 0.3, hy + rh * 0.94);
          ctx.bezierCurveTo(hx - rh * 1.18, hy + rh * 0.72, hx - rh * 1.18, hy - rh * 0.62, hx, hy - rh);
          ctx.closePath();
        }

        // 腹部与后侧柔和暗面体积层
        traceTorsoPath(-0.45, 0.62, 0.25);
        ctx.fillStyle = theme.catShade;
        ctx.fill();

        // 洁白主躯干
        traceTorsoPath(0, 0, 0);
        ctx.fillStyle = theme.catBody;
        ctx.fill();

        // 天光/夕阳脊背柔亮高光边
        if (theme.catRim) {
          ctx.save();
          ctx.strokeStyle = theme.catRim;
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(hipX + 0.5, hipY - rHip + 0.35);
          ctx.quadraticCurveTo(midX, topMidY + 0.35, shoulderX + 0.2, shoulderY - rChest + 0.4);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 统一绘制猫侧颜头部（含柔和颈部衔接、随专注度倾压的双耳、暖粉内耳与安静眼眸）
      function drawCatSideHead(ctx, neckX, neckY, headX, headY, headTilt, earBack, theme, outlineCol, closedEye) {
        // 柔顺颈部过渡（填平肩与头之间的生硬断缝）
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 5.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(neckX, neckY);
        ctx.lineTo(headX - 1.1, headY + 0.4);
        ctx.stroke();

        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(headTilt);

        // 颅部与微翘圆润口鼻
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, -1.1, 4.85, 4.55, 0.06, 0, Math.PI * 2);
        ctx.ellipse(3.65, 0.1, 2.25, 1.72, -0.16, 0, Math.PI * 2);
        // 远侧耳与近侧耳（冲刺时随 earBack 微向后倾压）
        const eb = earBack * 2.4;
        const ed = earBack * 1.1;
        ctx.moveTo(-3.4, -3.7);
        ctx.lineTo(-3.4 - eb * 0.85, -8.4 + ed);
        ctx.lineTo(-0.1, -4.6);
        ctx.moveTo(0.1, -4.7);
        ctx.lineTo(2.3 - eb, -8.65 + ed);
        ctx.lineTo(3.8, -3.9);
        ctx.fill();

        // 头顶柔亮高光
        if (theme.catRim) {
          ctx.strokeStyle = theme.catRim;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(-0.2, -1.1, 4.4, -Math.PI * 0.72, -Math.PI * 0.18);
          ctx.stroke();
        }

        // 极淡暖粉内耳
        ctx.fillStyle = theme.catEar;
        ctx.beginPath();
        ctx.moveTo(0.85, -4.55);
        ctx.lineTo(2.3 - eb * 0.88, -7.3 + ed * 0.9);
        ctx.lineTo(3.3, -4.05);
        ctx.fill();

        // 安静柔和的眼眸
        if (closedEye) {
          ctx.strokeStyle = outlineCol;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.arc(2.2, -1.4, 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else {
          ctx.fillStyle = outlineCol;
          ctx.beginPath();
          ctx.ellipse(2.35, -1.75, 0.58, 0.50, -0.08, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      function drawCatMoving(ctx, g, point, theme, elapsed, softEdge, eyeCol) {
        const skel = catMovingSkeleton(elapsed);
        const paws = solveCatPaws(g, point, skel);

        // 若刚从端坐起身或刚收步准备坐下（sitBlend > 0），轻微压沉后臀做连贯缓冲
        if (cat.sitBlend > 0.01) {
          const sb = cat.sitBlend * 0.45;
          skel.hipY += sb * 3.8;
          skel.shoulderX -= sb * 2.2;
          skel.shoulderY -= sb * 1.4;
          skel.midY += sb * 1.0;
          skel.headX -= sb * 2.4;
          skel.headY -= sb * 3.2;
        }

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 远侧后腿与远侧前腿（完整两段关节骨骼，暗面阴影色压在躯干后方）
        drawCatHindLeg(ctx, skel.hipX - 0.7, skel.hipY + 0.5, paws[0], theme.catShade, null, true);
        drawCatForeLeg(ctx, skel.shoulderX - 0.7, skel.shoulderY + 0.7, paws[1], theme.catShade, null, true);

        // 2. 滞后波浪尾巴
        drawCatDynamicTail(ctx, skel.hipX, skel.hipY, skel, theme);

        // 3. 柔性脊柱躯干
        drawCatFlexibleTorso(ctx, skel, theme);

        // 4. 近侧后腿与近侧前腿（水粉低透明柔边与髋肩肌肉衔接）
        drawCatHindLeg(ctx, skel.hipX + 0.2, skel.hipY + 0.7, paws[2], theme.catBody, softEdge, false);
        drawCatForeLeg(ctx, skel.shoulderX + 0.4, skel.shoulderY + 0.9, paws[3], theme.catBody, softEdge, false);

        // 髋肩绒毛柔化遮盖关节接缝
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(skel.hipX + 0.1, skel.hipY + 0.2, 3.55, 2.85, skel.pitch, 0, Math.PI * 2);
        ctx.ellipse(skel.shoulderX + 0.4, skel.shoulderY + 0.45, 3.35, 2.85, skel.pitch, 0, Math.PI * 2);
        ctx.fill();

        // 5. 陀螺仪稳定头部（叼着软垫时微微抬头防止踩到垫子）
        const carrying = catProps.cushionLoc === "mouth";
        const headX = skel.headX;
        const headY = skel.headY - (carrying ? 1.4 : 0);
        const headTilt = skel.headTilt - (carrying ? 0.12 : 0);
        if (carrying) {
          drawCarriedCushion(ctx, headX + 4.4, headY + 0.6, theme, elapsed, true);
        }
        drawCatSideHead(
          ctx,
          skel.shoulderX + 1.3, skel.shoulderY - 0.8,
          headX, headY, headTilt, skel.earBack,
          theme, eyeCol, false
        );
      }

      // 晴暖水泥地上的翻肚皮打滚蹭背（全程背部严实贴地，彻底消除首尾 1 秒“半空悬浮”问题：伏地侧倒 → 背贴地踢爪扭腰 → 撑爪翻正）
      function drawCatBellyRoll(ctx, theme, elapsed, softEdge, eyeCol) {
        const t = Math.max(0, Math.min(1, cat.actionElapsed / Math.max(0.1, cat.actionDuration)));
        const upRoll = smooth01(0.0, 0.16, t) * (1 - smooth01(0.84, 1.0, t));
        const wiggle = Math.sin(t * Math.PI * 6.5) * upRoll;
        const pawWave = Math.sin(t * Math.PI * 11.0) * upRoll;
        // 背部全程紧贴地面（y = -4.2 贴合底部地面影，首尾侧翻过渡时反而再贴近 0.4，绝不向上悬空！）
        const bodyY = -4.1 - upRoll * 0.35;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 地面尾巴随打滚节奏在身后一侧轻快拍扫
        const tailFlick = Math.sin(t * Math.PI * 9.0) * 3.4 * upRoll;
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-10.2, bodyY + 1.6);
        ctx.quadraticCurveTo(-16.0, bodyY + 2.6 - tailFlick * 0.35, -17.8 + wiggle * 1.4, bodyY - 0.2 - tailFlick);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // 远侧两只小爪：首尾撑地过渡（y=0），中段翻起朝天软糯轻踢
        const farBackTipY = 0.0 * (1 - upRoll) + (bodyY - 7.4) * upRoll;
        const farFrontTipY = 0.0 * (1 - upRoll) + (bodyY - 7.2) * upRoll;
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6.0, bodyY - 0.8);
        ctx.quadraticCurveTo(-7.2 + wiggle * 1.0, bodyY - 4.8 * upRoll, -4.8 + pawWave * 1.4, farBackTipY);
        ctx.moveTo(5.4, bodyY - 0.8);
        ctx.quadraticCurveTo(7.2, bodyY - 4.8 * upRoll, 4.4 - pawWave * 1.3, farFrontTipY);
        ctx.stroke();

        // 背部贴地阴影 + 圆润蓬松朝天的白肚皮躯干（底部严实落在 y ≈ +0.6 贴地线上）
        const bodyRx = 11.4 + wiggle * 0.85;
        const bodyRy = 4.65 - wiggle * 0.18;
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(wiggle * 0.7, bodyY + 0.9, bodyRx + 0.35, bodyRy + 0.25, -wiggle * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(wiggle * 0.7, bodyY, bodyRx, bodyRy, -wiggle * 0.05, 0, Math.PI * 2);
        ctx.fill();

        // 近侧两只圆嘟嘟小毛爪（首尾自然落地撑地，中段朝天空中轻扑）
        function drawUpPaw(rx, ry, kx, ky, tx, ty) {
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(kx, ky, tx, ty);
          ctx.strokeStyle = softEdge;
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.1;
          ctx.stroke();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.arc(tx, ty, 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
        const nearBackY = 0.6 * (1 - upRoll) + (bodyY - 7.4) * upRoll;
        const nearFrontY = 0.6 * (1 - upRoll) + (bodyY - 7.6) * upRoll;
        drawUpPaw(-4.8, bodyY - 0.6, -6.6 + wiggle, bodyY - 4.8 * upRoll, -3.5 - pawWave * 1.5, nearBackY);
        drawUpPaw(6.2, bodyY - 0.6, 7.8 + wiggle * 0.7, bodyY - 4.8 * upRoll, 5.0 + pawWave * 1.6, nearFrontY);

        // 歪着仰躺贴地的小脑袋
        ctx.save();
        ctx.translate(11.4 + wiggle * 0.8, bodyY - 0.8 - (1 - upRoll) * 1.4);
        ctx.rotate(-0.34 * upRoll + wiggle * 0.13);
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.9, 4.4, 0, 0, Math.PI * 2);
        ctx.moveTo(-2.8, -3.0); ctx.lineTo(-4.8, -7.4); ctx.lineTo(0.2, -3.8);
        ctx.moveTo(1.0, -3.6); ctx.lineTo(4.2, -7.2); ctx.lineTo(4.2, -2.2);
        ctx.fill();
        ctx.fillStyle = theme.catEar;
        ctx.beginPath();
        ctx.moveTo(1.5, -3.5); ctx.lineTo(3.6, -6.0); ctx.lineTo(3.6, -2.5);
        ctx.fill();
        ctx.strokeStyle = eyeCol;
        ctx.lineWidth = 0.78;
        ctx.beginPath();
        ctx.arc(1.8, -0.6, 0.9, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      // 背身朝栏杆/湖面小跑走去时的后背步态（彻底消除侧面蟹行直上直下的违和感）
      function drawCatWalkingAway(ctx, theme, elapsed, softEdge) {
        const stride = Math.sin(cat.phase * Math.PI * 2);
        const bob = Math.abs(stride) * 1.15;
        const leanX = Math.max(-2.0, Math.min(2.0, (cat.dir || 1) * (1 - Math.abs(cat.vyRatio)) * 3.2));
        const tailSway = Math.sin(cat.phase * Math.PI * 2 + 0.6) * 2.6;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 交替抬落的两只小后脚（左脚与右脚反相迈步）
        const leftLift = Math.max(0, stride) * 2.6;
        const rightLift = Math.max(0, -stride) * 2.6;
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-3.4, -5.5 - bob * 0.5);
        ctx.lineTo(-3.8, -leftLift);
        ctx.moveTo(3.4, -5.5 - bob * 0.5);
        ctx.lineTo(3.8, -rightLift);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // 2. 略往前探的圆润白肩背与臀部（带轻摇步态）
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(leanX * 0.4, -9.2 - bob, 5.9, 6.2, leanX * 0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(leanX * 0.4, -9.6 - bob, 5.6, 6.0, leanX * 0.04, 0, Math.PI * 2);
        ctx.fill();

        // 3. 竖起朝前奔向栏杆的小脑袋与双尖耳
        ctx.save();
        ctx.translate(leanX * 0.9, -15.6 - bob * 0.8);
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.4, 4.0, 0, 0, Math.PI * 2);
        ctx.moveTo(-4.0, -1.6); ctx.lineTo(-4.4, -6.6); ctx.lineTo(-1.0, -3.5);
        ctx.moveTo(1.0, -3.5); ctx.lineTo(4.4, -6.6); ctx.lineTo(4.0, -1.6);
        ctx.fill();
        ctx.restore();

        // 4. 欢快竖起轻摆的白尾巴（画在最前层，背身感一目了然）
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.9;
        ctx.beginPath();
        ctx.moveTo(0, -6.6 - bob);
        ctx.quadraticCurveTo(tailSway * 0.5, -13.5 - bob, tailSway, -18.5 - bob * 0.7);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();
      }

      // 在天台女儿墙边后脚站立、两只前爪搭在水泥女儿墙边缘探头望西湖发呆（高度真正越过女儿墙、贴近真实猫咪习性）
      function drawCatBackView(ctx, g, cy, sc, theme, elapsed, softEdge) {
        const m = getPlateMap(g.w, g.h);
        const parapetTopY = m.Y(772.2);
        // 换算女儿墙顶沿在猫局部坐标里的高度（夹在 [-21, -13] 保证任何分辨率都正好搭在墙沿上）
        const ledgeY = Math.max(-21.0, Math.min(-13.0, (parapetTopY - cy) / sc));
        const headScan = Math.sin(elapsed * 0.48) * 1.45 + Math.sin(elapsed * 1.15) * 0.35;
        const earTwitch = Math.pow(Math.max(0, Math.sin(elapsed * 1.7 + 0.8)), 16) * 0.24;
        const tailWave = Math.sin(elapsed * 1.05) * 3.8;
        const breath = Math.sin(elapsed * 1.9) * 0.25;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 柔和贴地慢摇长白尾（向右侧轻柔扫在水泥砖面上）
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(0.8, -2.0);
        ctx.bezierCurveTo(6.2, 1.4, 12.2 + tailWave * 0.4, 1.8, 14.8 + tailWave, -2.4 + Math.abs(tailWave) * 0.22);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.25;
        ctx.stroke();

        // 2. 站立时伸长搭向墙沿的柔美前臂与搭在女儿墙顶沿的一对小白前爪
        const pawY = ledgeY + 0.5;
        [-1, 1].forEach(function (side) {
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(side * 3.8, ledgeY + 6.5);
          ctx.quadraticCurveTo(side * 5.2, ledgeY + 3.2, side * 4.9, pawY);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          // 搭在水泥顶沿上的圆润小白爪垫（下缘压一点微影，真实贴住墙顶）
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(side * 5.0, pawY + 0.45, 2.0, 1.15, side * 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(side * 5.0, pawY, 1.95, 1.1, side * 0.15, 0, Math.PI * 2);
          ctx.fill();
        });

        // 3. 踩稳在地面上的两只小白后脚掌
        [-1, 1].forEach(function (side) {
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(side * 3.6, 0.55, 2.2, 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(side * 3.6, 0.2, 2.1, 1.05, 0, 0, Math.PI * 2);
          ctx.fill();
        });

        // 4. 拉长站立的洁白后背身躯（从地面圆润后臀优雅收细伸展到女儿墙顶沿）
        const shoulderY = ledgeY + 2.0 - breath;
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.moveTo(-6.2, -0.4);
        ctx.bezierCurveTo(-7.2, -6.2, -5.2, shoulderY + 5.0, -4.4, shoulderY);
        ctx.quadraticCurveTo(0, shoulderY - 1.6, 4.4, shoulderY);
        ctx.bezierCurveTo(5.2, shoulderY + 5.0, 7.2, -6.2, 6.2, -0.4);
        ctx.quadraticCurveTo(0, 1.2, -6.2, -0.4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.moveTo(-5.7, -0.8);
        ctx.bezierCurveTo(-6.6, -6.4, -4.8, shoulderY + 4.8, -4.1, shoulderY);
        ctx.quadraticCurveTo(0, shoulderY - 1.5, 4.1, shoulderY);
        ctx.bezierCurveTo(4.8, shoulderY + 4.8, 6.6, -6.4, 5.7, -0.8);
        ctx.quadraticCurveTo(0, 0.7, -5.7, -0.8);
        ctx.closePath();
        ctx.fill();

        if (theme.catRim) {
          ctx.strokeStyle = theme.catRim;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-4.0, shoulderY + 0.5);
          ctx.quadraticCurveTo(0, shoulderY - 1.8, 4.0, shoulderY + 0.5);
          ctx.stroke();
        }

        // 5. 探出女儿墙顶沿之上、面向西湖的圆脑袋与一对竖立尖耳（真正能看见湖面！）
        ctx.save();
        ctx.translate(headScan * 0.55, ledgeY - 3.6 - breath * 0.6);
        ctx.rotate(headScan * 0.055);
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(0, 0.35, 4.9, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.75, 4.25, 0, 0, Math.PI * 2);
        ctx.fill();

        // 左尖耳
        ctx.beginPath();
        ctx.moveTo(-4.2, -1.7);
        ctx.lineTo(-4.7, -7.0);
        ctx.lineTo(-1.0, -3.7);
        ctx.closePath();
        ctx.fill();

        // 右尖耳（偶发好奇轻抖）
        ctx.save();
        ctx.translate(2.8, -3.1);
        ctx.rotate(earTwitch);
        ctx.beginPath();
        ctx.moveTo(-1.8, -0.6);
        ctx.lineTo(1.9, -3.9);
        ctx.lineTo(1.3, 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (theme.catRim) {
          ctx.strokeStyle = theme.catRim;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 1.18 * Math.PI, 1.82 * Math.PI);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 被真人抚摸挠痒痒时的撒娇顶头蹭手姿态（拱背迎手 + 闭眼享受 + 开心高举小问号尾巴）
      function drawCatPetNuzzle(ctx, theme, elapsed, softEdge, eyeCol) {
        const t = Math.max(0, Math.min(1, cat.actionElapsed / Math.max(0.1, cat.actionDuration)));
        const env = smooth01(0, 0.16, t) * (1 - smooth01(0.84, 1.0, t));
        const nuzzle = Math.sin(elapsed * 5.6) * env;
        const arch = env * 3.4 + Math.abs(nuzzle) * 0.9;

        const skel = {
          hipX: -6.4,
          hipY: -10.8 - arch * 0.35,
          midX: -0.2,
          midY: -12.0 - arch,
          shoulderX: 6.4,
          shoulderY: -11.0 - arch * 0.55,
          spineArch: 0.75 * env,
          pitch: -0.08 * env,
          runDrive: 0,
          foreshorten: 1,
          elapsed
        };

        const farHind = { x: -6.6, y: 0.0, swing: 0, lift: 0, isHind: true };
        const farFore = { x: 6.2, y: 0.0, swing: 0, lift: 0, isHind: false };
        const nearHind = { x: -5.6, y: 1.0, swing: 0, lift: 0, isHind: true };
        const nearFore = { x: 6.8, y: 1.1, swing: 0, lift: 0, isHind: false };

        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        drawCatHindLeg(ctx, skel.hipX - 0.5, skel.hipY + 0.5, farHind, theme.catShade, null, true);
        drawCatForeLeg(ctx, skel.shoulderX - 0.5, skel.shoulderY + 0.5, farFore, theme.catShade, null, true);

        // 开心时高高竖起、尾尖打个温柔问号勾的尾巴
        const qWag = Math.sin(elapsed * 4.4) * 2.2 * env;
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.95;
        ctx.beginPath();
        ctx.moveTo(skel.hipX - 2.0, skel.hipY - 1.2);
        ctx.bezierCurveTo(
          skel.hipX - 5.2, skel.hipY - 9.0,
          skel.hipX - 2.4 + qWag, skel.hipY - 19.5,
          skel.hipX + 2.4 + qWag * 1.2, skel.hipY - 17.5
        );
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        drawCatFlexibleTorso(ctx, skel, theme);
        drawCatHindLeg(ctx, skel.hipX + 0.2, skel.hipY + 0.7, nearHind, theme.catBody, softEdge, false);
        drawCatForeLeg(ctx, skel.shoulderX + 0.3, skel.shoulderY + 0.8, nearFore, theme.catBody, softEdge, false);

        // 抬头眯眼向上轻顶蹭手的小脑袋
        const headX = skel.shoulderX + 4.4 + nuzzle * 0.9;
        const headY = skel.shoulderY - 5.2 - env * 1.4 - Math.abs(nuzzle) * 1.2;
        const headTilt = -0.26 * env + nuzzle * 0.14;
        drawCatSideHead(
          ctx,
          skel.shoulderX + 1.1, skel.shoulderY - 0.8,
          headX, headY,
          headTilt, 0.16 * env,
          theme, eyeCol, true
        );
      }

      // 抚摸时飘起的极克制水粉暖粉小爱心（未镜像屏幕空间，轻盈柔美）
      function drawPetHearts(ctx, theme) {
        if (!cat.petHearts.length) return;
        const heartCol = themeMix(theme, [232, 134, 146], [238, 146, 140], [218, 152, 174]);
        ctx.save();
        for (let i = 0; i < cat.petHearts.length; i++) {
          const h = cat.petHearts[i];
          if (h.age < 0) continue;
          const u = Math.min(1, h.age / h.life);
          const alpha = Math.sin(Math.PI * Math.pow(u, 0.78)) * 0.78;
          if (alpha <= 0.02) continue;
          const x = h.x + h.driftX * u + Math.sin(u * Math.PI * 2.2) * 2.0 * h.sc;
          const y = h.y - u * 22.0 * h.sc;
          const s = (2.2 + Math.sin(Math.PI * u) * 1.3) * h.sc;
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = colStr(heartCol, alpha);
          ctx.beginPath();
          ctx.moveTo(0, s * 0.55);
          ctx.bezierCurveTo(-s * 1.15, -s * 0.15, -s * 0.95, -s * 1.15, 0, -s * 0.42);
          ctx.bezierCurveTo(s * 0.95, -s * 1.15, s * 1.15, -s * 0.15, 0, s * 0.55);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 睡醒后的标志性前弓伸大懒腰（前爪前伸贴地、前胸压低、屁股高高翘起、尾巴竖直微颤 → 柔和弓背收回）
      function drawCatStretch(ctx, theme, elapsed, softEdge, eyeCol) {
        const t = Math.max(0, Math.min(1, cat.actionElapsed / Math.max(0.1, cat.actionDuration)));
        const bow = smooth01(0.0, 0.28, t) * (1 - smooth01(0.72, 1.0, t));
        const archEnd = Math.sin(Math.PI * smooth01(0.68, 1.0, t));
        const tremor = Math.sin(elapsed * 26) * 0.25 * bow;

        const skel = {
          hipX: -7.4 - bow * 1.4,
          hipY: -10.8 - bow * 2.5 - archEnd * 0.6,
          midX: -0.4,
          midY: -10.5 + bow * 2.2 - archEnd * 3.0,
          shoulderX: 6.8 + bow * 2.2,
          shoulderY: -10.4 + bow * 5.2 - archEnd * 0.5,
          spineArch: -bow * 1.8 + archEnd * 2.6,
          pitch: bow * 0.36,
          runDrive: 0,
          foreshorten: 1,
          elapsed
        };

        const farHind = { x: -7.6 - bow * 1.2, y: 0.0, swing: 0, lift: 0, isHind: true };
        const nearHind = { x: -6.8 - bow * 1.2, y: 1.2, swing: 0, lift: 0, isHind: true };
        const farFore = { x: 7.0 + bow * 8.4, y: 0.0, swing: 0, lift: 0, isHind: false };
        const nearFore = { x: 7.4 + bow * 9.2, y: 1.2, swing: 0, lift: 0, isHind: false };

        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        drawCatHindLeg(ctx, skel.hipX - 0.6, skel.hipY + 0.5, farHind, theme.catShade, null, true);
        drawCatForeLeg(ctx, skel.shoulderX - 0.6, skel.shoulderY + 0.6, farFore, theme.catShade, null, true);

        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.9;
        ctx.beginPath();
        ctx.moveTo(skel.hipX - 2.2, skel.hipY - 0.8);
        ctx.bezierCurveTo(
          skel.hipX - 7.0, skel.hipY - 5.2,
          skel.hipX - 8.2 + tremor * 2.4, skel.hipY - 14.2,
          skel.hipX - 4.5 + tremor * 3.6, skel.hipY - 17.8
        );
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();

        drawCatFlexibleTorso(ctx, skel, theme);
        drawCatHindLeg(ctx, skel.hipX + 0.2, skel.hipY + 0.7, nearHind, theme.catBody, softEdge, false);
        drawCatForeLeg(ctx, skel.shoulderX + 0.4, skel.shoulderY + 0.8, nearFore, theme.catBody, softEdge, false);

        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(skel.hipX + 0.1, skel.hipY + 0.2, 3.5, 2.8, skel.pitch, 0, Math.PI * 2);
        ctx.ellipse(skel.shoulderX + 0.4, skel.shoulderY + 0.4, 3.3, 2.8, skel.pitch, 0, Math.PI * 2);
        ctx.fill();

        drawCatSideHead(
          ctx,
          skel.shoulderX + 1.2, skel.shoulderY - 0.4,
          skel.shoulderX + 4.8 + bow * 1.4,
          skel.shoulderY - 3.2 - bow * 0.4,
          -0.06 * bow, 0.12 * bow,
          theme, eyeCol, bow > 0.5
        );
      }

      // 优雅梨形水粉端坐体（供端坐 sit 与饭后洗脸 groom 共用，毛茸茸无生硬几何感）
      function drawCatSeatedBody(ctx, theme, settle, tailWag, drawNearFore) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // 绕在臀侧轻柔摆动的毛茸茸尾巴
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.95;
        ctx.beginPath();
        ctx.moveTo(-6.8 - settle * 2.2, -2.6 - settle * 2.6);
        ctx.quadraticCurveTo(-16.2, -5.8 + tailWag * 0.35, -13.0 + tailWag, -15.4 + settle * 2.0);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.25;
        ctx.stroke();

        // 梨形流线坐姿轮廓（圆润饱满的后臀贴地，纤细优雅的背线收向胸肩）
        function traceSeatedSilhouette(dx, dy, grow) {
          const s = settle;
          ctx.beginPath();
          ctx.moveTo(-7.2 + dx - grow, -1.6 + dy);
          ctx.bezierCurveTo(
            -9.4 + dx - grow, -7.8 + dy,
            -5.2 + dx - grow, -15.2 + dy + s * 2.2,
            2.4 + dx, -14.8 + dy + s * 2.2
          );
          ctx.bezierCurveTo(
            7.4 + dx + grow, -14.2 + dy + s * 2.0,
            8.2 + dx + grow, -7.2 + dy,
            6.8 + dx + grow, -0.4 + dy
          );
          ctx.quadraticCurveTo(0.2 + dx, 1.2 + dy + grow * 0.5, -7.2 + dx - grow, -1.6 + dy);
          ctx.closePath();
        }
        traceSeatedSilhouette(-0.9, 0.45, 0.35);
        ctx.fillStyle = theme.catShade;
        ctx.fill();

        traceSeatedSilhouette(0, 0, 0);
        ctx.fillStyle = theme.catBody;
        ctx.fill();

        // 背脊柔和天光亮边
        if (theme.catRim) {
          ctx.strokeStyle = theme.catRim;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(-6.8, -4.6);
          ctx.quadraticCurveTo(-5.2, -13.0 + settle * 1.8, 1.4, -14.2 + settle * 2.0);
          ctx.stroke();
        }

        // 远侧小前爪（柔和阴影色贴地）
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(7.2 + settle * 1.0, 0.4, 2.0, 1.15, 0, 0, Math.PI * 2);
        ctx.fill();

        if (drawNearFore) {
          // 近侧并拢的小白前腿与圆嘟嘟爪垫（无硬描边，纯靠体块与微暗折缝衔接）
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(3.6 + settle * 0.8, -7.2);
          ctx.lineTo(3.8 + settle * 0.8, 0.4);
          ctx.stroke();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(5.6 + settle * 0.9, 0.65, 2.2, 1.25, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 饭后端坐舔爪洗脸（水粉柔美版：收拢在胸前的圆润小毛爪轻舔 → 贴着面颊耳后温柔画圆抹脸）
      function drawCatGroom(ctx, theme, elapsed, softEdge, eyeCol) {
        const cycle = (cat.actionElapsed % 1.32) / 1.32;
        // 0~0.44 凑嘴边轻舔小毛爪，0.44~0.90 贴面颊轻柔画圆抹脸，0.90~1.00 舒缓回落
        const lick = cycle < 0.44 ? Math.sin(Math.PI * (cycle / 0.44)) : 0;
        const wipeU = (cycle >= 0.44 && cycle < 0.92) ? (cycle - 0.44) / 0.48 : -1;
        const wipe = wipeU >= 0 ? Math.sin(Math.PI * wipeU) : 0;
        const tailWag = Math.sin(elapsed * 1.45) * 2.0;

        // 1. 柔美梨形端坐身躯（不画垂地近前爪，腾出来洗脸）
        drawCatSeatedBody(ctx, theme, 0, tailWag, false);

        // 2. 头部随舔爪/抹脸温柔点头微倾（闭眼享受）
        const headNod = lick * 1.5 + wipe * 0.9;
        const headX = 5.4 + lick * 0.6;
        const headY = -17.1 + headNod;
        const headTilt = lick * 0.24 + wipe * 0.14;
        drawCatSideHead(
          ctx,
          3.4, -12.8 + headNod * 0.3,
          headX, headY,
          headTilt, wipe * 0.22,
          theme, eyeCol, wipe > 0.28 || lick > 0.52
        );

        // 3. 紧贴胸口与脸颊的柔润小毛爪（短而柔和，无突兀灰黑粗管）
        // 抹脸时爪垫紧贴头侧从耳后 (headX - 0.6, headY - 4.2) 柔和滑到颊边 (headX + 2.8, headY + 1.0)
        let pawX, pawY;
        if (wipeU >= 0) {
          const arc = smooth01(0, 1, wipeU);
          pawX = headX - 0.8 + arc * 3.8;
          pawY = headY - 3.6 + arc * 4.8 - Math.sin(Math.PI * arc) * 0.8;
        } else {
          // 平时收在胸前，舔爪时轻抬到口鼻下方
          pawX = 5.4 + lick * 3.6;
          pawY = -5.4 - lick * 8.4;
        }
        const shX = 4.6;
        const shY = -9.6;
        const elbX = shX + (pawX - shX) * 0.35 - 1.4;
        const elbY = shY + (pawY - shY) * 0.55 + 1.8;

        // 先画极淡冷灰阴影底衬，再画洁白毛茸茸小前臂与圆嘟嘟爪垫
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(shX, shY);
        ctx.quadraticCurveTo(elbX, elbY, pawX, pawY);
        ctx.strokeStyle = softEdge;
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.45;
        ctx.stroke();

        // 圆润小毛爪垫（收拢感，绝不是细棍尖）
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(pawX + 0.3, pawY + 0.25, 1.9, 1.45, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(pawX, pawY, 1.8, 1.38, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      // 绘制腾空扑抓树叶的连续空中姿态：蹬地冲天 → 顶点挥爪拍叶 → 空中翻正伸爪准备落地
      function drawCatLeap(ctx, theme, elapsed, outlineCol) {
        const lp = cat.leap;
        const t = lp ? Math.min(1, lp.elapsed / lp.duration) : 0.5;
        const jumpY = lp ? 4 * lp.peakLocal * t * (1 - t) : 24;

        // 仰角曲线：起跳向上冲 (-0.64) → 顶点转平 (-0.12) → 下落前倾迎接地面 (+0.34)
        let pitch;
        if (t < 0.45) {
          const u = smooth01(0, 0.45, t);
          pitch = -0.64 * (1 - u) + (-0.12) * u;
        } else {
          const u = smooth01(0.45, 1.0, t);
          pitch = -0.12 * (1 - u) + 0.34 * u;
        }

        // 顶点扑抓挥爪脉冲（t ∈ [0.24, 0.62]）
        const swat = Math.sin(Math.PI * smooth01(0.24, 0.64, t));
        // 落地前伸爪准备（t ∈ [0.62, 1.0]）
        const prepLand = smooth01(0.62, 0.96, t);
        // 机身舒展：起跳和顶点拉长，下落前略微收拱缓冲
        const stretch = 15.8 - prepLand * 1.8 + swat * 0.9;
        const spineArch = -0.45 + swat * 1.45 + prepLand * 1.25;

        const baseY = -10.8 - jumpY;
        const cosP = Math.cos(pitch);
        const sinP = Math.sin(pitch);
        const half = stretch * 0.5;
        const hipX = -half * cosP;
        const hipY = baseY - half * sinP;
        const shoulderX = half * cosP;
        const shoulderY = baseY + half * sinP;
        const midX = (hipX + shoulderX) * 0.5 - sinP * spineArch * 0.35;
        const midY = (hipY + shoulderY) * 0.5 - cosP * spineArch;

        const skel = {
          hipX, hipY, midX, midY, shoulderX, shoulderY,
          spineArch, pitch, runDrive: 0.95, foreshorten: 1, elapsed
        };

        // 后腿：起跳时向后下方全力蹬直，过顶点后顺势向腹下收拢准备落地
        const hindKick = 1 - smooth01(0.32, 0.82, t);
        const farHind = {
          x: hipX - 6.8 * hindKick - 1.2 * (1 - hindKick) - 1.0,
          y: hipY + 9.4 * hindKick + 8.6 * (1 - hindKick) - 0.6,
          swing: 0.35, lift: 4.5, isHind: true
        };
        const nearHind = {
          x: hipX - 5.6 * hindKick + 0.4 * (1 - hindKick),
          y: hipY + 10.0 * hindKick + 9.0 * (1 - hindKick),
          swing: 0.35, lift: 4.5, isHind: true
        };

        // 前腿：起跳与顶点高举向前上方伸出双爪挥拍树叶，下落时向下前方伸直迎接地面
        const reachUp = 1 - prepLand;
        const foreFarX = shoulderX + (7.6 + swat * 2.8) * reachUp + 4.8 * prepLand;
        const foreFarY = shoulderY + (-5.6 - swat * 3.8) * reachUp + 9.2 * prepLand;
        const foreNearX = shoulderX + (8.4 + swat * 3.6) * reachUp + 5.6 * prepLand;
        const foreNearY = shoulderY + (-4.2 - swat * 4.8) * reachUp + 10.2 * prepLand;
        const farFore = { x: foreFarX, y: foreFarY, swing: reachUp * 0.25, lift: 4.0, isHind: false };
        const nearFore = { x: foreNearX, y: foreNearY, swing: reachUp * 0.25, lift: 4.0, isHind: false };

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 远侧后腿与前腿
        drawCatHindLeg(ctx, hipX - 0.7, hipY + 0.5, farHind, theme.catShade, null, true);
        drawCatForeLeg(ctx, shoulderX - 0.7, shoulderY + 0.6, farFore, theme.catShade, null, true);

        // 2. 空中平衡尾（向后下方大幅舒展甩动）
        const tailWhip = Math.sin(t * Math.PI * 2.1) * 3.2;
        ctx.beginPath();
        ctx.moveTo(hipX - 2.4, hipY - 0.8);
        ctx.bezierCurveTo(
          hipX - 7.5, hipY + 2.0 + tailWhip * 0.35,
          hipX - 13.8, hipY + 5.4 - prepLand * 6.5 + tailWhip * 0.7,
          hipX - 17.5, hipY + 4.2 - prepLand * 9.5 + tailWhip
        );
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();

        // 3. 柔性脊柱躯干
        drawCatFlexibleTorso(ctx, skel, theme);

        // 4. 近侧后腿与前腿
        drawCatHindLeg(ctx, hipX + 0.2, hipY + 0.7, nearHind, theme.catBody, outlineCol, false);
        drawCatForeLeg(ctx, shoulderX + 0.4, shoulderY + 0.8, nearFore, theme.catBody, outlineCol, false);

        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(hipX + 0.1, hipY + 0.2, 3.5, 2.8, pitch, 0, Math.PI * 2);
        ctx.ellipse(shoulderX + 0.4, shoulderY + 0.4, 3.3, 2.8, pitch, 0, Math.PI * 2);
        ctx.fill();

        // 5. 头部：起跳与顶点抬头紧盯空中树叶，下落时低头看准落脚地面
        const headX = shoulderX + 4.4 * cosP + 1.2;
        const headY = shoulderY + 4.4 * sinP - 2.6 + prepLand * 2.0;
        const headTilt = (lp ? lp.lookAngle * 0.55 : -0.35) * reachUp + 0.24 * prepLand;
        drawCatSideHead(
          ctx,
          shoulderX + 1.2 * cosP, shoulderY + 1.2 * sinP - 0.5,
          headX, headY, headTilt, 0.18 * reachUp,
          theme, outlineCol, false
        );
      }

      // 睡觉时头顶浮现的日漫手绘风微动效「z · z · Z」（三枚错峰缓缓升起、轻摇淡出，随昼夜自动换色，绝不水平镜像）
      function drawCatSleepZzz(ctx, originX, originY, sc, theme, elapsed) {
        const inkCol = themeMix(theme, [96, 122, 156], [136, 100, 114], [198, 216, 246]);
        const haloCol = themeMix(theme, [255, 252, 245], [255, 234, 216], [22, 34, 58]);
        const reduced = reduceCatMotion.matches;
        const period = 4.2;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (let i = 0; i < 3; i++) {
          const t = reduced ? (0.28 + i * 0.28) : ((elapsed / period + i / 3) % 1);
          const fadeIn = Math.min(1, t / 0.18);
          const fadeOut = Math.min(1, (1 - t) / 0.30);
          const alpha = Math.pow(fadeIn * fadeOut, 0.85) * (reduced ? (0.58 + Math.sin(elapsed * 1.4 + i) * 0.14) : 0.80);
          if (alpha <= 0.02) continue;

          const rise = t * 25.0 * sc;
          const driftX = (t * 8.5 + Math.sin(t * Math.PI * 2.1 + i * 0.7) * 2.4) * sc;
          const sz = (3.4 + t * 3.4) * sc;
          const tilt = -0.14 + Math.sin(t * Math.PI * 2.0 + i) * 0.08;
          const x = originX + driftX;
          const y = originY - rise;
          const hw = sz * 0.44;
          const hh = sz * 0.48;

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(tilt);

          // 极轻柔底晕，确保在浅水泥砖与深蓝夜色下都清晰柔和
          ctx.strokeStyle = colStr(haloCol, alpha * 0.62);
          ctx.lineWidth = Math.max(1.8, (1.85 + t * 0.55) * sc);
          ctx.beginPath();
          ctx.moveTo(-hw, -hh);
          ctx.lineTo(hw, -hh);
          ctx.lineTo(-hw, hh);
          ctx.lineTo(hw, hh);
          ctx.stroke();

          ctx.strokeStyle = colStr(inkCol, alpha);
          ctx.lineWidth = Math.max(1.0, (1.05 + t * 0.35) * sc);
          ctx.beginPath();
          ctx.moveTo(-hw, -hh);
          ctx.lineTo(hw, -hh);
          ctx.lineTo(-hw, hh);
          ctx.lineTo(hw, hh);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      function drawWhiteCat(ctx, g, theme, elapsed, sunOffsetX) {
        const point = catGroundPoint(g, cat);
        const { x: cx, y: cy, scale: sc } = point;
        const asleep = cat.mode === "sleep_bed";
        const curious = performance.now() < cat.curiousUntil;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        // 统一柔化水粉边缘色（极轻低透明冷灰），告别生硬灰黑框，让白猫毛茸茸融进天台画面
        const softEdge = colStr(inkMix, 0.28);

        // 转身时水平缩放平滑过渡（保留最小正面厚度 0.38 避免压成纸片）
        const facingSign = cat.facing >= 0 ? 1 : -1;
        const turnWidth = 0.38 + 0.62 * Math.abs(cat.facing);

        ctx.save();
        ctx.translate(cx, cy);
        const movingAway = (cat.mode === "walk" || cat.mode === "chase") && cat.vyRatio < -0.48 && catProps.cushionLoc !== "mouth";
        if (cat.mode === "watch_lake") {
          ctx.scale(sc, sc);
          // 站立在女儿墙根的柔和地面影
          ctx.fillStyle = `rgba(18, 28, 46, ${Math.max(0.06, theme.shadowAlpha * 0.72)})`;
          ctx.beginPath();
          ctx.ellipse(Math.max(-6, Math.min(6, sunOffsetX * 0.025)), 1.2, 8.8, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          drawCatBackView(ctx, g, cy, sc, theme, elapsed, softEdge);
          ctx.restore();
          return;
        }
        if (movingAway) {
          ctx.scale(sc, sc);
          ctx.fillStyle = `rgba(18, 28, 46, ${Math.max(0.06, theme.shadowAlpha * 0.70)})`;
          ctx.beginPath();
          ctx.ellipse(Math.max(-6, Math.min(6, sunOffsetX * 0.025)), 1.2, 8.5, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          drawCatWalkingAway(ctx, theme, elapsed, softEdge);
          ctx.restore();
          return;
        }
        ctx.scale(facingSign * turnWidth * sc, sc);

        const moving = cat.mode === "walk" || cat.mode === "chase" ||
          (cat.mode === "enter_house" && cat.houseElapsed <= 0.58) || cat.mode === "exit_house";
        const leaping = cat.mode === "leap_leaf";
        if (!moving) cat.pawTrack = null;

        // 腾空高度越高，留在地面上的阴影越浅越柔
        const leapT = (leaping && cat.leap) ? Math.min(1, cat.leap.elapsed / cat.leap.duration) : 0;
        const leapH = (leaping && cat.leap) ? 4 * cat.leap.peakLocal * leapT * (1 - leapT) : 0;
        const airLift = leaping
          ? Math.min(1, leapH / 38)
          : (moving ? Math.max(0, -Math.cos(2 * Math.PI * (cat.phase - 0.45))) * cat.gallopMix * cat.effort : 0);
        if (!asleep) {
          const shShift = Math.max(-10, Math.min(10, sunOffsetX * 0.04 * facingSign));
          const shAlpha = Math.max(0.04, theme.shadowAlpha * (0.78 - airLift * (leaping ? 0.52 : 0.24)));
          const shRx = (13.2 + airLift * (leaping ? -2.2 : 2.4)) / Math.max(0.65, turnWidth);
          const shRy = Math.max(1.8, 3.5 - (leaping ? airLift * 1.1 : 0));
          ctx.fillStyle = `rgba(18, 28, 46, ${shAlpha})`;
          ctx.beginPath();
          ctx.ellipse(shShift, 1.45, shRx, shRy, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (asleep) {
          // 蜷在软垫上，背部随呼吸轻微起伏；被轻抚时耳朵和尾巴尖轻抖一下继续打呼噜
          const breath = Math.sin(elapsed * 2.1) * 0.6;
          const nudge = cat.sleepNudge > 0 ? Math.sin(cat.sleepNudge * 26) * Math.min(1, cat.sleepNudge * 2) : 0;
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(0, -5.5 + breath * 0.3, 12.5, 6.8 + breath * 0.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(-0.5, -6.5 + breath * 0.3, 11.5, 6.2 + breath * 0.3, 0, 0, Math.PI * 2);
          ctx.fill();
          // 蜷起的小头与尖耳
          ctx.beginPath();
          ctx.arc(8.5, -6.5, 5.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(5.5, -10); ctx.lineTo(7 + nudge * 0.9, -14.5 + Math.abs(nudge) * 0.5); ctx.lineTo(9.5, -10.5);
          ctx.moveTo(9, -10.5); ctx.lineTo(12 + nudge * 1.1, -14.2 + Math.abs(nudge) * 0.5); ctx.lineTo(12.5, -9.5);
          ctx.fill();
          // 绕身尾巴尖轻动（被轻抚时开心轻拍两下）
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-10, -4);
          ctx.quadraticCurveTo(-15, -1, -7 + Math.sin(elapsed * 1.4) * 1.5 + nudge * 2.6, -1.5 - Math.abs(nudge) * 1.2);
          ctx.stroke();
        } else if (cat.mode === "loaf_ground") {
          // 地面揣手面包趴晒太阳：每 5.6s 尾尖轻甩两下、半眯眼晒太阳、偶尔听风微抬头目送落叶
          const breath = Math.sin(elapsed * 1.7) * 0.42;
          const nudge = cat.sleepNudge > 0 ? Math.sin(cat.sleepNudge * 24) * Math.min(1, cat.sleepNudge * 2) : 0;
          const wagCycle = elapsed % 5.6;
          const wagEnv = wagCycle < 1.8 ? Math.sin((wagCycle / 1.8) * Math.PI) : 0;
          const tailWag = Math.sin(elapsed * 4.2) * 3.0 * wagEnv + nudge * 2.6;

          ctx.lineCap = "round";
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(-9.6, -2.6);
          ctx.quadraticCurveTo(-15.2, -0.4 + tailWag * 0.3, -14.0 + tailWag * 0.55, -4.6 + Math.abs(tailWag) * 0.35);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.15;
          ctx.stroke();

          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(0, -4.5 + breath * 0.25, 12.2, 6.2 + breath * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(-0.4, -5.5 + breath * 0.25, 11.6, 5.8 + breath * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(7.8, -1.6, 2.6, 1.45, 0.08, 0, Math.PI * 2);
          ctx.fill();

          const doze = (elapsed % 9.5) < 6.8 && !curious;
          const headLift = curious ? -1.1 : Math.sin(elapsed * 0.55) * 0.35;
          drawCatSideHead(ctx, 5.8, -7.8, 8.6, -11.5 + breath * 0.3 + headLift, curious ? -0.06 : 0.04, nudge * 0.18, theme, eyeCol, doze);
        } else if (cat.mode === "side_nap") {
          // 晴暖午后侧躺摊平大睡（松弛露肚、四爪微伸、胸腹极缓呼吸起伏）
          const breath = Math.sin(elapsed * 1.35) * 0.55;
          const nudge = cat.sleepNudge > 0 ? Math.sin(cat.sleepNudge * 22) * Math.min(1, cat.sleepNudge * 2) : 0;

          ctx.lineCap = "round";
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.7;
          ctx.beginPath();
          ctx.moveTo(-10.5, -2.0);
          ctx.quadraticCurveTo(-16.2, 0.6, -19.2 + nudge * 1.8, -1.4 - Math.abs(nudge) * 0.8);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.1;
          ctx.stroke();

          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(-0.5, -3.6 + breath * 0.22, 13.6, 5.6 + breath * 0.25, -0.04, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(-0.8, -4.4 + breath * 0.22, 12.8, 5.2 + breath * 0.25, -0.04, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(5.8, 0.2, 3.2, 1.4, 0.12, 0, Math.PI * 2);
          ctx.ellipse(-7.2, 0.3, 3.0, 1.35, -0.10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(7.2, -0.4, 3.0, 1.35, 0.16, 0, Math.PI * 2);
          ctx.ellipse(-5.8, -0.3, 2.8, 1.3, -0.08, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(10.8, -4.8 + breath * 0.15, 4.9, 4.1, 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(8.2, -8.0); ctx.lineTo(7.4 + nudge * 0.7, -12.4); ctx.lineTo(10.6, -8.4);
          ctx.moveTo(11.0, -8.2); ctx.lineTo(13.2 + nudge * 0.9, -12.0); ctx.lineTo(14.2, -7.2);
          ctx.fill();
          ctx.strokeStyle = eyeCol;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(12.2, -4.4, 1.35, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else if (cat.mode === "pet_nuzzle") {
          drawCatPetNuzzle(ctx, theme, elapsed, softEdge, eyeCol);
        } else if (cat.mode === "rain_shake") {
          // 雨滴初落轻甩头背毛
          const shake = Math.sin(cat.actionElapsed * 38) * 1.35 * (1 - cat.actionElapsed / Math.max(0.1, cat.actionDuration));
          drawCatSeatedBody(ctx, theme, 0.35, shake * 1.4, true);
          drawCatSideHead(ctx, 3.8 + shake * 0.4, -12.2, 5.8 + shake * 0.85, -16.2 + Math.abs(shake) * 0.4, shake * 0.22, 0.35, theme, eyeCol, true);
        } else if (cat.mode === "sit") {
          // 优雅梨形水粉端坐（刚停步坐下时 sitBlend 0 → 1 柔和收拢，不瞬跳身高）
          const settle = 1 - cat.sitBlend;
          const tailWag = Math.sin(elapsed * (curious ? 5.5 : 1.7)) * (curious ? 4.2 : 2.3);
          drawCatSeatedBody(ctx, theme, settle, tailWag, true);

          // 头部（好奇时微微抬头）
          const headLift = (curious ? -1.3 : Math.sin(elapsed * 0.8) * 0.45) + settle * 3.2;
          drawCatSideHead(
            ctx,
            3.4 + settle * 2.0, -12.8 + settle * 2.0,
            5.4 + settle * 3.0, -17.2 + headLift,
            curious ? -0.06 : 0.02, 0,
            theme, eyeCol, false
          );
        } else if (moving) {
          drawCatMoving(ctx, g, point, theme, elapsed, softEdge, eyeCol);
        } else if (leaping) {
          drawCatLeap(ctx, theme, elapsed, eyeCol);
        } else if (cat.mode === "belly_roll") {
          drawCatBellyRoll(ctx, theme, elapsed, softEdge, eyeCol);
        } else if (cat.mode === "stretch") {
          drawCatStretch(ctx, theme, elapsed, softEdge, eyeCol);
        } else if (cat.mode === "groom") {
          drawCatGroom(ctx, theme, elapsed, softEdge, eyeCol);
        } else {
          // 吃猫粮 / 衔起或放下软垫 / 进出猫屋 / 盯球压身蓄力 / 盯落叶蓄力 / 落地吸震 / 挥爪拨球
          const eating = cat.mode === "eat";
          const picking = cat.mode === "pickup_cushion" || cat.mode === "drop_cushion";
          const houseCrawl = cat.mode === "enter_house" || cat.mode === "exit_house";
          const reaching = cat.mode === "play_ball";
          const stalking = cat.mode === "stalk_leaf";
          const landing = cat.mode === "land_leaf";
          const landAbsorb = landing ? Math.sin(Math.PI * Math.min(1, cat.landElapsed / 0.24)) : 0;
          const crouch = cat.crouchBlend;
          const reach = reaching ? Math.sin(Math.PI * Math.min(1, (PAW_DURATION - cat.timer) / 0.52)) : 0;
          const dip = picking ? Math.sin(Math.PI * Math.max(0, Math.min(1, 1 - cat.timer / 0.36))) : 0;
          const headDrop = picking ? dip * 5.2
            : houseCrawl ? 2.4
            : stalking ? 1.1
            : landing ? landAbsorb * 2.6
            : crouch * 2.8 + reach * 1.6;

          const skel = {
            hipX: -6.8 - crouch * 0.7,
            hipY: -10.5 + (stalking ? 2.4 : houseCrawl ? 2.2 : eating ? 0.3 : crouch * 0.6) + landAbsorb * 1.2,
            midX: -0.2,
            midY: -10.6 + (houseCrawl ? 2.4 : eating ? 0.8 : crouch * 1.5) + landAbsorb * 1.9,
            shoulderX: 6.6 + crouch * 0.5 + (eating ? 0.8 : 0),
            shoulderY: -10.4 + (stalking ? 1.6 : houseCrawl ? 2.6 : eating ? -0.25 : crouch * 2.5) + landAbsorb * 2.5 + (picking ? 1.2 : 0),
            spineArch: stalking ? 0.55 : (-crouch * 0.5 + landAbsorb * 0.6),
            pitch: stalking ? -0.08 : eating ? 0.12 : (crouch * 0.16 + landAbsorb * 0.1),
            runDrive: crouch * 0.55,
            foreshorten: 1,
            elapsed
          };

          const farHind = { x: -7.2, y: 0.0, swing: 0, lift: 0, isHind: true };
          const farFore = { x: 6.6, y: 0.0, swing: 0, lift: 0, isHind: false };
          const nearHind = { x: -6.4, y: 1.2, swing: 0, lift: 0, isHind: true };
          const nearFore = reaching
            ? { x: 7.2 + reach * 9.5, y: 1.2 - reach * 4.4, swing: reach * 0.25, lift: reach * 4.4, isHind: false }
            : { x: 7.2 + crouch * 1.1 + landAbsorb * 0.8 - (eating ? 0.8 : 0), y: 1.2, swing: 0, lift: 0, isHind: false };

          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          drawCatHindLeg(ctx, skel.hipX - 0.6, skel.hipY + 0.5, farHind, theme.catShade, null, true);
          drawCatForeLeg(ctx, skel.shoulderX - 0.6, skel.shoulderY + 0.6, farFore, theme.catShade, null, true);

          // 盯球/盯叶蓄力时尾巴尖高频轻抖，平时优雅慢摆
          const tailFreq = (crouch > 0.25 || stalking) ? 12 : 3;
          const tSwing = Math.sin(elapsed * tailFreq) * ((crouch > 0.25 || stalking) ? 1.9 : 3.0);
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.95;
          ctx.beginPath();
          ctx.moveTo(skel.hipX - 2.4, skel.hipY - 1.0);
          ctx.bezierCurveTo(
            skel.hipX - 9.5, skel.hipY - 3.5 + crouch * 2.8,
            skel.hipX - 11.0 + tSwing, skel.hipY - 11.5 + crouch * 6.2,
            skel.hipX - 8.0 + tSwing * 1.2, skel.hipY - 13.8 + crouch * 7.2
          );
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.15;
          ctx.stroke();

          drawCatFlexibleTorso(ctx, skel, theme);
          drawCatHindLeg(ctx, skel.hipX + 0.2, skel.hipY + 0.7, nearHind, theme.catBody, softEdge, false);
          drawCatForeLeg(ctx, skel.shoulderX + 0.4, skel.shoulderY + 0.8, nearFore, theme.catBody, softEdge, false);

          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(skel.hipX + 0.1, skel.hipY + 0.2, 3.5, 2.8, 0, 0, Math.PI * 2);
          ctx.ellipse(skel.shoulderX + 0.4, skel.shoulderY + 0.4, 3.3, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();

          let headX = skel.shoulderX + 4.4 + (picking ? 0.9 : stalking ? 0.6 : crouch * 1.2 + reach * 1.1);
          let headY = skel.shoulderY - 3.6 + headDrop;
          let headTilt = picking ? dip * 0.38
            : stalking ? (cat.leap ? cat.leap.lookAngle * 0.65 : -0.42)
            : landing ? landAbsorb * 0.14
            : crouch * 0.14;
          if(eating){
            // 白瓷碗前沿在原图第 110 行附近。由屏幕上的碗口反算头心，嘴尖越过前沿，眼睛与下颌留在上面。
            const dish=catGroundPoint(g,catProps.bowl),unit=getCatHouseGeom(g).sc;
            const biteTime=cat.mealDuration-cat.timer;
            const lean=smooth01(0,.42,biteTime)*smooth01(0,.36,cat.timer)*smooth01(.55,.99,cat.facing);
            const nibble=.5+.5*Math.sin(9.2*biteTime);
            const rimY=(dish.y-cy-7.82*unit)/sc;
            const reachX=(dish.x-cx-6.7*unit)/sc;
            headX+=(reachX-.23*nibble-headX)*lean;
            headY+=(rimY-4.02-.58*nibble-headY)*lean;
            headTilt=(.83-.11*nibble)*lean;
          }
          if (catProps.cushionLoc === "mouth") {
            drawCarriedCushion(ctx, headX + 4.2, headY + 0.8, theme, elapsed, false);
          }
          drawCatSideHead(
            ctx,
            skel.shoulderX + 1.2, skel.shoulderY - 0.6,
            headX, headY,
            headTilt,
            eating ? 0.15 : stalking ? 0.05 : crouch * 0.35,
            theme, eyeCol, eating
          );
        }
        ctx.restore();

        // 露天软垫午睡时，在未镜像的屏幕坐标系里于小猫头顶浮现柔和的「z · z · Z」微动效
        if (asleep) {
          const zX = cx + facingSign * turnWidth * sc * 9.8;
          const zY = cy - 15.5 * sc;
          drawCatSleepZzz(ctx, zX, zY, sc, theme, elapsed);
        }
      }

      // 面朝屏幕的正面小猫头部（用于朝屏幕下方探头蓄力与正面轻跃落地，猫头正对落点而非横着掉下来）
      function drawCatFrontHead(ctx, hx, hy, lookDown, theme, eyeCol) {
        ctx.save();
        ctx.translate(hx, hy);
        // 头部软阴影与主圆脸
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(0, 0.45, 5.1, 4.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.95, 4.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 左右对称竖立尖耳
        ctx.beginPath();
        ctx.moveTo(-4.3, -1.5); ctx.lineTo(-4.9, -6.9); ctx.lineTo(-1.1, -3.7);
        ctx.moveTo(4.3, -1.5); ctx.lineTo(4.9, -6.9); ctx.lineTo(1.1, -3.7);
        ctx.closePath();
        ctx.fill();

        // 淡淡耳内微粉
        ctx.fillStyle = "rgba(222, 168, 166, 0.45)";
        ctx.beginPath();
        ctx.moveTo(-3.9, -2.2); ctx.lineTo(-4.3, -5.6); ctx.lineTo(-1.9, -3.6);
        ctx.moveTo(3.9, -2.2); ctx.lineTo(4.3, -5.6); ctx.lineTo(1.9, -3.6);
        ctx.closePath();
        ctx.fill();

        // 正对屏幕低头看落点的双眼与极小鼻点
        const eyeY = 0.2 + lookDown * 1.4;
        ctx.fillStyle = eyeCol;
        ctx.beginPath();
        ctx.ellipse(-1.85, eyeY, 0.72, 0.82, 0, 0, Math.PI * 2);
        ctx.ellipse(1.85, eyeY, 0.72, 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(214, 148, 152, 0.78)";
        ctx.beginPath();
        ctx.ellipse(0, eyeY + 1.35, 0.55, 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 起跳前蓄力蹲伏（参照 stalk_leaf：上跳时压低前肩抬头测距、尾尖轻抖；朝屏幕下方跳时正面低头探看地面）
      function drawCatPrepHighJump(ctx, theme, elapsed, h) {
        if (!h) return;
        const sc = h.scale;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        const facingSign = cat.dir >= 0 ? 1 : -1;
        const u = smooth01(0, 1, (h.prepElapsed || 0) / Math.max(0.05, h.prepDur || 0.26));
        const isDown = Boolean(h.isDown);
        const isFrontDown = isDown && (h.toY - h.fromY) > Math.abs(h.toX - h.fromX) * 0.85;

        if (isFrontDown) {
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.scale(sc, sc);
          // 边缘贴地微影
          ctx.fillStyle = `rgba(22, 26, 40, ${Math.max(0.08, theme.shadowAlpha * 0.62)})`;
          ctx.beginPath();
          ctx.ellipse(0, 1.0, 8.6, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // 身后高翘轻晃的平衡尾
          const tailWag = Math.sin(elapsed * 11) * 2.2;
          ctx.lineCap = "round";
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.7;
          ctx.beginPath();
          ctx.moveTo(0, -10.5);
          ctx.quadraticCurveTo(3.5 + tailWag * 0.4, -18.0, 1.2 + tailWag, -23.5);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.05;
          ctx.stroke();

          // 正面微蹲拱起的后背与洁白胸毛
          const dip = u * 2.2;
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(0, -8.2 + dip * 0.4, 6.8, 6.2 - dip * 0.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(0, -7.4 + dip * 0.5, 6.1, 5.6 - dip * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // 并排搭在花坛边沿的一对小白前爪
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(-2.9, 0.2 + dip * 0.2, 2.0, 1.4, 0, 0, Math.PI * 2);
          ctx.ellipse(2.9, 0.2 + dip * 0.2, 2.0, 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(-2.9, -0.3 + dip * 0.2, 1.9, 1.35, 0, 0, Math.PI * 2);
          ctx.ellipse(2.9, -0.3 + dip * 0.2, 1.9, 1.35, 0, 0, Math.PI * 2);
          ctx.fill();

          // 正面朝屏幕微微低头打量下方水泥地
          drawCatFrontHead(ctx, 0, -9.2 + dip * 1.15, 0.65 * u, theme, eyeCol);
          ctx.restore();
          return;
        }

        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.fromSurface === "roof" && h.angle) {
          ctx.rotate(h.angle * 0.65);
        }
        ctx.scale(facingSign * sc, sc);

        // 贴地/贴顶柔和阴影
        ctx.fillStyle = `rgba(22, 26, 40, ${Math.max(0.08, theme.shadowAlpha * 0.68)})`;
        ctx.beginPath();
        ctx.ellipse(0, 1.1, 11.8, 2.9, 0, 0, Math.PI * 2);
        ctx.fill();

        // 上跳蓄力：臀部微微下沉蓄势、前肩略压、蓄力末段轻微弹性预压；下跳测距：前肩微探向前下方
        const crouch = isDown ? u * 0.55 : u * 0.95;
        const skel = {
          hipX: -6.8 - crouch * 0.9,
          hipY: -10.2 + (isDown ? crouch * 0.6 : crouch * 2.4),
          midX: -0.2,
          midY: -10.5 + (isDown ? crouch * 1.1 : crouch * 2.1),
          shoulderX: 6.4 + (isDown ? crouch * 1.4 : crouch * 0.4),
          shoulderY: -10.2 + (isDown ? crouch * 2.6 : crouch * 1.8),
          spineArch: isDown ? -0.25 * crouch : 0.65 * crouch,
          pitch: isDown ? 0.16 * crouch : -0.06 * crouch,
          runDrive: 0.45 * crouch,
          foreshorten: 1,
          elapsed,
        };
        const farHind = { x: -7.2, y: 0.0, swing: 0, lift: 0, isHind: true };
        const nearHind = { x: -6.2, y: 1.1, swing: 0, lift: 0, isHind: true };
        const farFore = { x: 6.4 + (isDown ? crouch * 1.2 : 0), y: 0.0, swing: 0, lift: 0, isHind: false };
        const nearFore = { x: 7.2 + (isDown ? crouch * 1.4 : crouch * 0.8), y: 1.1, swing: 0, lift: 0, isHind: false };

        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        drawCatHindLeg(ctx, skel.hipX - 0.6, skel.hipY + 0.5, farHind, theme.catShade, null, true);
        drawCatForeLeg(ctx, skel.shoulderX - 0.6, skel.shoulderY + 0.6, farFore, theme.catShade, null, true);

        // 蓄力时尾巴尖高频轻抖（真猫起跳测距标志性小动作）
        const tSwing = Math.sin(elapsed * 13) * 1.8;
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.9;
        ctx.beginPath();
        ctx.moveTo(skel.hipX - 2.0, skel.hipY - 0.4);
        ctx.bezierCurveTo(skel.hipX - 7.0, skel.hipY - 2.0, skel.hipX - 12.2, skel.hipY - 5.2 + tSwing * 0.4, skel.hipX - 14.4, skel.hipY - 8.2 + tSwing);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();

        drawCatFlexibleTorso(ctx, skel, theme);
        drawCatHindLeg(ctx, skel.hipX, skel.hipY + 0.6, nearHind, theme.catBody, null, false);
        drawCatForeLeg(ctx, skel.shoulderX, skel.shoulderY + 0.6, nearFore, theme.catBody, null, false);

        const headTilt = isDown ? (0.34 * u) : (-0.36 * u);
        const headYOffset = isDown ? (1.4 * u) : (-1.2 * u);
        drawCatSideHead(
          ctx,
          skel.shoulderX + 1.4, skel.shoulderY - 1.0,
          skel.shoulderX + 4.4, skel.shoulderY - 3.8 + headYOffset,
          headTilt, isDown ? 0.05 : 0.14 * u,
          theme, eyeCol, false
        );
        ctx.restore();
      }

      // 趴在或端坐在猫屋单坡顶上晒太阳/看西湖（顺着屋顶斜坡倾角自然贴合，尾巴轻垂屋檐慢摆）
      function drawCatOnRoof(ctx, g, theme, elapsed, sunOffsetX) {
        const h = cat.high;
        if (!h) return;
        const sc = h.scale;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        const breath = Math.sin(elapsed * 1.9) * 0.45;
        const nudge = cat.sleepNudge > 0 ? Math.sin(cat.sleepNudge * 24) * Math.min(1, cat.sleepNudge * 2) : 0;
        const settleSquash = h.landSettle > 0 ? Math.sin(Math.PI * (h.landSettle / 0.20)) * 0.12 : 0;

        ctx.save();
        ctx.translate(h.x, h.y);
        // 顺单坡屋顶倾角微斜 65%，稳稳贴在屋顶上不显歪斜
        ctx.rotate((h.angle || 0) * 0.65);
        ctx.scale((cat.dir >= 0 ? 1 : -1) * sc * (1 + settleSquash * 0.6), sc * (1 - settleSquash));

        // 屋顶接触微影
        ctx.fillStyle = `rgba(22, 26, 40, ${Math.max(0.08, theme.shadowAlpha * 0.72)})`;
        ctx.beginPath();
        ctx.ellipse(Math.max(-5, Math.min(5, sunOffsetX * 0.02)), 0.8, 12.2, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();

        if (h.pose === "loaf") {
          // 揣手面包趴：圆润暖白猫团 + 轻垂屋檐慢晃的长尾
          const tailWag = Math.sin(elapsed * 1.35) * 2.4 + nudge * 2.2;
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.7;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-9.5, -3.5);
          ctx.quadraticCurveTo(-14.5, 0.8, -12.2 + tailWag * 0.45, 5.2 + Math.abs(tailWag) * 0.18);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(-9.2, -3.7);
          ctx.quadraticCurveTo(-14.0, 0.4, -12.0 + tailWag * 0.45, 4.8 + Math.abs(tailWag) * 0.18);
          ctx.stroke();

          // 猫面包圆背与暗底
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(0, -4.6 + breath * 0.25, 11.8, 6.0 + breath * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(-0.4, -5.6 + breath * 0.25, 11.2, 5.7 + breath * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // 微微抬起晒太阳的小脑袋（间歇性轻闭眼打盹）
          const doze = Math.sin(elapsed * 0.55) > -0.15;
          drawCatSideHead(ctx, 5.8, -7.8, 8.6, -11.4 + breath * 0.35 + nudge * 0.4, 0.05, nudge * 0.15, theme, eyeCol, doze);
        } else {
          // 端坐在猫屋顶上远眺西湖与天台
          const tailWag = Math.sin(elapsed * 1.6) * 2.6 + nudge * 2.0;
          drawCatSeatedBody(ctx, theme, 0, tailWag, true);
          drawCatSideHead(ctx, 3.4, -12.8, 5.4, -17.2 + Math.sin(elapsed * 0.8) * 0.4, -0.04, 0, theme, eyeCol, false);
        }
        ctx.restore();
      }

      // 跳上猫屋顶 / 跃上花坛 / 轻跃回地面：严格参照 drawCatLeap 分段骨骼（若朝屏幕下方跳则自动切为正面朝屏幕轻跃）
      function drawCatHighJump(ctx, g, theme, elapsed) {
        const h = cat.high;
        if (!h) return;
        const t = Math.min(1, h.elapsed / Math.max(0.01, h.duration));
        const sc = h.scale;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        const facingSign = cat.dir >= 0 ? 1 : -1;
        const isDown = Boolean(h.isDown);
        const isFrontDown = isDown && (h.toY - h.fromY) > Math.abs(h.toX - h.fromX) * 0.85;

        // 朝屏幕下方跳落时：正面朝屏幕轻跃（猫头对准屏幕下方落点、双前爪对称向前下方伸出迎接地面、长尾在后上方轻翘平衡）
        if (isFrontDown) {
          const leanX = Math.max(-0.22, Math.min(0.22, (h.toX - h.fromX) / Math.max(40, h.toY - h.fromY) * 0.45));
          const stretch = Math.sin(Math.PI * t);
          const tailSway = Math.sin(t * Math.PI * 2.0) * 2.6;

          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.scale(sc, sc);
          ctx.rotate(leanX);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // 1. 身后上方高翘平衡尾
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(0, -15.5 - stretch * 2.5);
          ctx.quadraticCurveTo(3.2 + tailSway * 0.4, -22.5 - stretch * 3.0, 1.5 + tailSway, -27.5 - stretch * 2.2);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.1;
          ctx.stroke();

          // 2. 后腿（起跳时在后上方轻舒展，临近落地时收拢在身体两侧）
          const hindY = -13.5 - stretch * 4.5 + t * 4.5;
          [-1, 1].forEach((side) => {
            ctx.strokeStyle = theme.catShade;
            ctx.lineWidth = 3.0;
            ctx.beginPath();
            ctx.moveTo(side * 4.2, -13.0 - stretch * 1.5);
            ctx.quadraticCurveTo(side * 6.8, hindY - 1.5, side * 5.2, hindY + 3.2);
            ctx.stroke();
          });

          // 3. 舒展前倾的洁白躯干与胸毛
          ctx.fillStyle = theme.catShade;
          ctx.beginPath();
          ctx.ellipse(0, -11.8 - stretch * 1.2, 6.2, 7.6 + stretch * 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(0, -11.0 - stretch * 0.9, 5.7, 7.0 + stretch * 1.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // 4. 对称向前下方伸直迎接地面的一对小白前腿与前爪
          const pawReachY = -0.8 + t * 1.8;
          [-1, 1].forEach((side) => {
            ctx.strokeStyle = theme.catShade;
            ctx.lineWidth = 3.1;
            ctx.beginPath();
            ctx.moveTo(side * 3.4, -9.8);
            ctx.quadraticCurveTo(side * 4.1, -4.8, side * 3.1, pawReachY);
            ctx.stroke();
            ctx.strokeStyle = theme.catBody;
            ctx.lineWidth = 2.45;
            ctx.stroke();

            ctx.fillStyle = theme.catBody;
            ctx.beginPath();
            ctx.ellipse(side * 3.1, pawReachY + 0.3, 1.9, 1.35, 0, 0, Math.PI * 2);
            ctx.fill();
          });

          // 5. 正对屏幕、低头紧盯落脚地面的小猫脸
          drawCatFrontHead(ctx, 0, -12.6 + t * 2.2, 0.72 * (1 - t * 0.25), theme, eyeCol);
          ctx.restore();
          return;
        }

        // 分段仰角曲线（完全对齐 drawCatLeap 的物理直觉，不再刚性整块旋转）
        let pitch;
        if (isDown) {
          // 向下跃：起跳前倾探下 (+0.24 → +0.44) → 落地前迅速收平迎地 (+0.44 → +0.10)
          if (t < 0.55) {
            const u = smooth01(0, 0.55, t);
            pitch = 0.24 * (1 - u) + 0.44 * u;
          } else {
            const u = smooth01(0.55, 1.0, t);
            pitch = 0.44 * (1 - u) + 0.10 * u;
          }
        } else {
          // 向上跃：蹬地仰冲 (-0.64 → -0.16) → 越边转平下落迎接台面 (-0.16 → +0.26)
          if (t < 0.46) {
            const u = smooth01(0, 0.46, t);
            pitch = -0.64 * (1 - u) + (-0.16) * u;
          } else {
            const u = smooth01(0.46, 1.0, t);
            pitch = -0.16 * (1 - u) + 0.26 * u;
          }
        }

        const prepLand = isDown ? smooth01(0.28, 0.92, t) : smooth01(0.56, 0.96, t);
        const reachUp = isDown ? 0 : (1 - prepLand);
        const stretch = isDown ? (15.2 - prepLand * 1.4) : (15.8 - prepLand * 1.8);
        const spineArch = isDown ? (0.3 + prepLand * 0.9) : (-0.42 + prepLand * 1.35);

        const baseY = -10.2;
        const cosP = Math.cos(pitch);
        const sinP = Math.sin(pitch);
        const half = stretch * 0.5;
        const hipX = -half * cosP;
        const hipY = baseY - half * sinP;
        const shoulderX = half * cosP;
        const shoulderY = baseY + half * sinP;
        const midX = (hipX + shoulderX) * 0.5 - sinP * spineArch * 0.35;
        const midY = (hipY + shoulderY) * 0.5 - cosP * spineArch;

        const skel = {
          hipX, hipY, midX, midY, shoulderX, shoulderY,
          spineArch, pitch, runDrive: 0.92, foreshorten: 1, elapsed,
        };

        // 后腿：上跳时全力向后下方蹬直，过顶点收拢；下跳时轻舒展后迅速向腹下收准备着陆
        const hindKick = isDown ? (1 - smooth01(0.18, 0.72, t)) * 0.65 : (1 - smooth01(0.30, 0.80, t));
        const farHind = {
          x: hipX - 6.6 * hindKick - 1.2 * (1 - hindKick) - 0.8,
          y: hipY + 9.2 * hindKick + 8.4 * (1 - hindKick) - 0.5,
          swing: 0.32, lift: 4.2, isHind: true,
        };
        const nearHind = {
          x: hipX - 5.4 * hindKick + 0.4 * (1 - hindKick),
          y: hipY + 9.8 * hindKick + 8.8 * (1 - hindKick),
          swing: 0.32, lift: 4.2, isHind: true,
        };

        // 前腿：上跳时向前上方伸出扒向台面、下落时向下前方伸直迎接；下跳时全程主动向下前方探伸迎地
        const farFore = {
          x: shoulderX + 7.2 * reachUp + 4.8 * prepLand,
          y: shoulderY + (-4.2) * reachUp + 9.4 * prepLand,
          swing: reachUp * 0.22, lift: 3.6, isHind: false,
        };
        const nearFore = {
          x: shoulderX + 8.0 * reachUp + 5.6 * prepLand,
          y: shoulderY + (-3.2) * reachUp + 10.2 * prepLand,
          swing: reachUp * 0.22, lift: 3.6, isHind: false,
        };

        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.scale(facingSign * sc, sc);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 远侧后腿与前腿
        drawCatHindLeg(ctx, hipX - 0.7, hipY + 0.5, farHind, theme.catShade, null, true);
        drawCatForeLeg(ctx, shoulderX - 0.7, shoulderY + 0.6, farFore, theme.catShade, null, true);

        // 2. 空中平衡尾（与 drawCatLeap 同款流畅贝塞尔平衡尾）
        const tailWhip = Math.sin(t * Math.PI * 1.9) * 2.8;
        const tailLift = isDown ? -8.5 : (-prepLand * 8.2);
        ctx.beginPath();
        ctx.moveTo(hipX - 2.4, hipY - 0.8);
        ctx.bezierCurveTo(
          hipX - 7.5, hipY + 1.8 + tailLift * 0.3 + tailWhip * 0.3,
          hipX - 13.6, hipY + 4.8 + tailLift * 0.7 + tailWhip * 0.65,
          hipX - 17.2, hipY + 3.6 + tailLift + tailWhip
        );
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.15;
        ctx.stroke();

        // 3. 柔性脊柱躯干
        drawCatFlexibleTorso(ctx, skel, theme);

        // 4. 近侧后腿与前腿
        drawCatHindLeg(ctx, hipX + 0.2, hipY + 0.7, nearHind, theme.catBody, eyeCol, false);
        drawCatForeLeg(ctx, shoulderX + 0.4, shoulderY + 0.8, nearFore, theme.catBody, eyeCol, false);

        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(hipX + 0.1, hipY + 0.2, 3.5, 2.8, pitch, 0, Math.PI * 2);
        ctx.ellipse(shoulderX + 0.4, shoulderY + 0.4, 3.3, 2.8, pitch, 0, Math.PI * 2);
        ctx.fill();

        // 5. 头部：上跳抬头盯住台面，下落/下跳时低头看准落脚点
        const headX = shoulderX + 4.4 * cosP + 1.2;
        const headY = shoulderY + 4.4 * sinP - 2.4 + prepLand * 1.8;
        const headTilt = isDown ? (0.28 * (1 - t * 0.5)) : (-0.34 * reachUp + 0.24 * prepLand);
        drawCatSideHead(
          ctx,
          shoulderX + 1.2 * cosP, shoulderY + 1.2 * sinP - 0.5,
          headX, headY, headTilt, 0.14 * reachUp,
          theme, eyeCol, false
        );
        ctx.restore();
      }

      // 在花坛土槽里直立扒住银杏主树干交替磨爪子
      function drawCatScratchTree(ctx, g, theme, elapsed) {
        const h = cat.high;
        if (!h) return;
        const sc = h.scale;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        const s = h.scratchElapsed || 0;
        // 双前爪交替上下抓挠节奏
        const leftPawStroke = Math.sin(s * 14.5);
        const rightPawStroke = Math.sin(s * 14.5 + Math.PI);
        const archPulse = Math.sin(s * 7.25) * 0.9;

        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.scale(sc, sc);

        // 踩在落叶堆上的柔和影
        ctx.fillStyle = `rgba(22, 26, 38, ${Math.max(0.08, theme.shadowAlpha * 0.65)})`;
        ctx.beginPath();
        ctx.ellipse(-1.5, 1.0, 8.2, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 身后有节奏摇摆的长尾
        const tailSway = Math.sin(s * 5.2) * 3.2;
        ctx.lineCap = "round";
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-4.8, -5.5);
        ctx.quadraticCurveTo(-12.5, -4.5 + tailSway * 0.4, -14.2, -10.5 + tailSway);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4.5, -5.8);
        ctx.quadraticCurveTo(-12.0, -4.8 + tailSway * 0.4, -13.8, -10.8 + tailSway);
        ctx.stroke();

        // 远侧后腿与远侧前爪（扒向右侧树干上下抓挠）
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 3.1;
        ctx.beginPath();
        ctx.moveTo(-2.5, -6.5);
        ctx.quadraticCurveTo(-1.0, -3.0, 0.4, 0.2);
        ctx.stroke();

        const farPawY = -20.5 + rightPawStroke * 3.2;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(4.6, -16.8);
        ctx.quadraticCurveTo(8.5, farPawY - 0.8, 10.6, farPawY);
        ctx.stroke();

        // 斜立舒展的白色猫身（臀沉肩高，扒树拉长腰背）
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.moveTo(-5.8, -4.5);
        ctx.bezierCurveTo(-7.2, -11.5, -1.8 + archPulse * 0.5, -18.5, 4.8, -19.2);
        ctx.bezierCurveTo(7.4, -16.5, 5.2, -9.2, 1.8, -4.2);
        ctx.quadraticCurveTo(-2.0, -2.5, -5.8, -4.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.moveTo(-5.2, -5.0);
        ctx.bezierCurveTo(-6.4, -11.6, -1.2 + archPulse * 0.5, -18.2, 4.6, -18.8);
        ctx.bezierCurveTo(6.6, -16.0, 4.4, -9.4, 1.4, -4.8);
        ctx.quadraticCurveTo(-2.0, -3.2, -5.2, -5.0);
        ctx.closePath();
        ctx.fill();

        // 近侧后腿（稳稳蹬在落叶堆上）
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 3.3;
        ctx.beginPath();
        ctx.moveTo(-3.6, -6.2);
        ctx.quadraticCurveTo(-3.2, -2.8, -1.8, 0.5);
        ctx.stroke();

        // 近侧前爪（交替在树干上抓挠）
        const nearPawY = -21.0 + leftPawStroke * 3.4;
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(4.0, -16.5);
        ctx.quadraticCurveTo(8.2, nearPawY - 0.6, 10.8, nearPawY);
        ctx.stroke();

        // 抬头专注盯着树皮的小脑袋
        drawCatSideHead(ctx, 4.0, -18.6, 5.4, -22.6 + archPulse * 0.35, -0.22, 0.12, theme, eyeCol, false);
        ctx.restore();
      }

      // 面朝屏幕方向迈步走来（双前爪交替抬落、白胸随步态微晃、身后露出轻摇长尾、猫头正对屏幕）
      function drawCatWalkingToward(ctx, theme, elapsed, eyeCol) {
        const stride = Math.sin(cat.phase * Math.PI * 2);
        const bob = Math.abs(stride) * 1.1;
        const swayX = stride * 0.65;
        const tailSway = Math.sin(cat.phase * Math.PI * 2 + 0.5) * 2.4;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. 身后高翘慢摇的长白尾
        ctx.strokeStyle = theme.catShade;
        ctx.lineWidth = 2.7;
        ctx.beginPath();
        ctx.moveTo(0, -11.5 - bob * 0.4);
        ctx.quadraticCurveTo(3.0 + tailSway * 0.4, -18.5, 1.4 + tailSway, -24.0 - bob * 0.3);
        ctx.stroke();
        ctx.strokeStyle = theme.catBody;
        ctx.lineWidth = 2.05;
        ctx.stroke();

        // 2. 躯干后景暗面与洁白胸脯
        ctx.fillStyle = theme.catShade;
        ctx.beginPath();
        ctx.ellipse(swayX * 0.5, -8.8 - bob * 0.5, 6.2, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.catBody;
        ctx.beginPath();
        ctx.ellipse(swayX * 0.6, -8.2 - bob * 0.5, 5.6, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3. 左右两只交替抬落迈步的小白前腿与前爪
        const leftLift = Math.max(0, stride) * 2.5;
        const rightLift = Math.max(0, -stride) * 2.5;
        [
          { side: -1, lift: leftLift },
          { side: 1, lift: rightLift },
        ].forEach(({ side, lift }) => {
          const px = side * 2.7 + swayX * 0.4;
          const py = 0.2 - lift;
          ctx.strokeStyle = theme.catShade;
          ctx.lineWidth = 2.9;
          ctx.beginPath();
          ctx.moveTo(side * 3.0 + swayX * 0.5, -6.8 - bob * 0.4);
          ctx.quadraticCurveTo(side * 3.3 + swayX * 0.4, -3.2 - lift * 0.5, px, py);
          ctx.stroke();
          ctx.strokeStyle = theme.catBody;
          ctx.lineWidth = 2.3;
          ctx.stroke();

          ctx.fillStyle = theme.catBody;
          ctx.beginPath();
          ctx.ellipse(px, py + 0.2, 1.8, 1.2, 0, 0, Math.PI * 2);
          ctx.fill();
        });

        // 4. 正对屏幕的圆脑袋（随步态微微左右轻晃）
        drawCatFrontHead(ctx, swayX * 0.9, -12.6 - bob * 0.7, 0.18, theme, eyeCol);
      }

      // 供 roof-scene.js 花坛树后 / 树前夹层调用的绘制入口（保证被树干与花坛前墙真实遮挡）
      function drawCatInPlanter(ctx, g, theme, elapsed, sunOffsetX, targetLayer) {
        if (!isInPlanterMode() || !cat.high) return;
        if ((cat.high.layer || "front") !== targetLayer) return;

        if (cat.mode === "prep_high_jump") {
          drawCatPrepHighJump(ctx, theme, elapsed, cat.high);
          return;
        }
        if (cat.mode === "scratch_tree") {
          drawCatScratchTree(ctx, g, theme, elapsed);
          return;
        }

        const h = cat.high;
        const sc = h.scale;
        const inkMix = themeMix(theme, [112, 133, 153], [142, 111, 112], [78, 96, 124]);
        const eyeCol = colStr(inkMix, 0.92);
        const softEdge = colStr(inkMix, 0.28);
        const facingSign = cat.facing >= 0 ? 1 : -1;
        const turnWidth = 0.38 + 0.62 * Math.abs(cat.facing);
        const isPaused = h.pauseLeft > 0 || h.landSettle > 0;
        const settleSquash = h.landSettle > 0 ? Math.sin(Math.PI * (h.landSettle / 0.18)) * 0.14 : 0;
        const vyDir = h.vyDir || 0;
        const walkingAway = !isPaused && vyDir < -0.55;
        const walkingToward = !isPaused && vyDir > 0.55;

        ctx.save();
        ctx.translate(h.x, h.y);
        if (walkingAway || walkingToward) {
          ctx.scale(sc, sc);
          ctx.fillStyle = `rgba(22, 26, 38, ${Math.max(0.06, theme.shadowAlpha * 0.62)})`;
          ctx.beginPath();
          ctx.ellipse(0, 1.2, 8.2, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (walkingAway) {
            drawCatWalkingAway(ctx, theme, elapsed, softEdge);
          } else {
            drawCatWalkingToward(ctx, theme, elapsed, eyeCol);
          }
          ctx.restore();
          return;
        }

        ctx.scale(facingSign * turnWidth * sc * (1 + settleSquash * 0.5), sc * (1 - settleSquash));

        // 落叶堆里柔和贴地影
        ctx.fillStyle = `rgba(22, 26, 38, ${Math.max(0.06, theme.shadowAlpha * 0.62)})`;
        ctx.beginPath();
        ctx.ellipse(0, 1.2, 11.2 / Math.max(0.65, turnWidth), 2.8, 0, 0, Math.PI * 2);
        ctx.fill();

        if (isPaused) {
          // 刚落地吸震或停步轻嗅银杏叶
          const tailWag = Math.sin(elapsed * 2.1) * 2.5;
          drawCatSeatedBody(ctx, theme, h.landSettle > 0 ? 0.35 : 0.15, tailWag, true);
          drawCatSideHead(ctx, 3.6, -12.4, 5.8, -16.4 + Math.sin(elapsed * 2.4) * 0.6, 0.08, 0, theme, eyeCol, false);
        } else {
          // 复用自然四足慢步骨骼，在花坛泥土落叶表层踩沙沙、绕双树干溜达
          const prevTrot = cat.trotMix;
          const prevGallop = cat.gallopMix;
          const prevEffort = cat.effort;
          cat.trotMix = 0;
          cat.gallopMix = 0;
          cat.effort = 0.12;
          drawCatMoving(ctx, g, { x: h.x, y: h.y, scale: sc }, theme, elapsed, softEdge, eyeCol);
          cat.trotMix = prevTrot;
          cat.gallopMix = prevGallop;
          cat.effort = prevEffort;
        }
        ctx.restore();
      }

      // 绘制雪地里的小猫浅梅花脚印（前 10s 清晰可辨，后 8s 随新雪飘落缓缓淡去）
      function drawCatSnowPrints(ctx, g, theme) {
        if (!cat.snowPrints.length) return;
        const padCol = themeMix(theme, [98, 120, 152], [116, 102, 126], [38, 52, 82]);
        const rimCol = themeMix(theme, [242, 248, 255], [228, 212, 218], [108, 126, 160]);
        ctx.save();
        for (let i = 0; i < cat.snowPrints.length; i++) {
          const sp = cat.snowPrints[i];
          const u = sp.age / sp.life;
          const alpha = u < 0.52 ? 1 : Math.max(0, 1 - (u - 0.52) / 0.48);
          if (alpha <= 0.01) continue;
          const pt = catGroundPoint(g, sp);
          const sc = pt.scale;

          ctx.save();
          ctx.translate(pt.x, pt.y + 0.6 * sc);
          ctx.scale((sp.dir >= 0 ? 1 : -1) * sc, sc * 0.56);

          // 极淡的踩雪微亮边缘
          ctx.fillStyle = colStr(rimCol, 0.24 * alpha);
          ctx.beginPath();
          ctx.ellipse(0, -0.5, 2.5, 2.0, 0, 0, Math.PI * 2);
          ctx.fill();

          // 冷灰蓝梅花掌垫 + 3 颗极小趾印
          ctx.fillStyle = colStr(padCol, 0.38 * alpha);
          ctx.beginPath();
          ctx.ellipse(-0.3, 0.2, 1.55, 1.25, 0, 0, Math.PI * 2);
          ctx.ellipse(1.5, -1.15, 0.65, 0.58, 0, 0, Math.PI * 2);
          ctx.ellipse(2.05, 0.0, 0.68, 0.58, 0, 0, Math.PI * 2);
          ctx.ellipse(1.45, 1.15, 0.65, 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      function drawCatScene(ctx, g, theme, elapsed, sunOffsetX) {
        drawCatSnowPrints(ctx, g, theme);
        const { house, bed, bowl, ball } = catProps;
        const asleepBed = cat.mode === "sleep_bed";
        const inHouse = cat.mode === "sleep_house";
        const eatingBowl = cat.mode === "eat";
        const onRoof = cat.mode === "on_roof";
        const prepOnRoof = cat.mode === "prep_high_jump" && cat.high && cat.high.fromSurface === "roof";
        const prepOnGround = cat.mode === "prep_high_jump" && cat.high && cat.high.fromSurface === "ground";
        const highJumping = cat.mode === "jump_roof" || cat.mode === "jump_planter" || cat.mode === "jump_down";
        const inPlanter = isInPlanterMode();
        const hg = getCatHouseGeom(g);
        const catPx = cat.rx * g.w;
        const catPy = g.railBottomY + cat.depth * g.floorH;
        // 仅当小猫真正位于左侧门洞正外侧（猫屋左壁以左、未在猫屋正面外侧绕行）时才进入猫屋三明治中层，
        // 彻底避免小猫在猫屋正面外侧绕往/离开猫盆时被正面木墙误遮穿模！
        const nearLeftDoor =
          catPx > hg.LB.x - 42 * hg.sc &&
          catPx < hg.LF.x + 2 * hg.sc &&
          catPy < hg.RF.y + 1.5 * hg.sc;
        const approachingDoor =
          cat.mode === "walk" &&
          (cat.intent === "house_in" || cat.intent === "retrieve_cushion") &&
          nearLeftDoor;
        const walkingDoor = cat.mode === "enter_house" || cat.mode === "exit_house" || approachingDoor;
        const insideDoorLayer = inHouse || walkingDoor;

        // 猫走过时按后缘排序，午睡时才绘制前弧。
        // 仅在真正蜷睡（asleepBed）时用三明治前缘轻包猫底
        const bedSc = catGroundPoint(g, bed).scale;
        const bedSortDepth = asleepBed ? bed.depth : bed.depth - (7.5 * bedSc) / Math.max(1, g.floorH);

        objectFeet(ctx,theme,hg,catProps.cushionLoc==="yard"?catGroundPoint(g,bed):null,bedScale(g),catGroundPoint(g,bowl));
        const furniture = [
          { depth: house.depth, draw: function () {
            drawCatHouseBack(ctx, g, theme, sunOffsetX);
            if (inHouse) {
              drawCatInHouse(ctx, g, theme, elapsed);
            } else if (walkingDoor) {
              drawWhiteCat(ctx, g, theme, elapsed, sunOffsetX);
            }
            drawCatHouseFront(ctx, g, theme, elapsed);
            if (onRoof) {
              drawCatOnRoof(ctx, g, theme, elapsed, sunOffsetX);
            } else if (prepOnRoof) {
              drawCatPrepHighJump(ctx, theme, elapsed, cat.high);
            }
            // 躲在猫屋里打盹时，在门洞上方斜檐处轻轻飘起柔和的「z · z · Z」
            if (inHouse && cat.doorMix < 0.3) {
              drawCatSleepZzz(ctx, hg.doorCx - 4 * hg.sc, hg.LFT.y - 4 * hg.sc, hg.sc * 0.88, theme, elapsed);
            }
          } },
          { depth: bedSortDepth, draw: function () {
            drawCatBedBack(ctx, g, theme, sunOffsetX);
            if (asleepBed) {
              drawWhiteCat(ctx, g, theme, elapsed, sunOffsetX);
              drawCatBedFront(ctx, g, theme);
            }
          } },
          { depth: bowl.depth, draw: function () {
            drawCatBowl(ctx, g, theme, sunOffsetX);
            if (eatingBowl) {
              // 白猫低头时重新叠画碗前沿，嘴尖留在碗内。
              drawWhiteCat(ctx, g, theme, elapsed, sunOffsetX);
              drawCatBowlFrontLip(ctx, g, theme);
            }
          } },
          { depth: ball.depth, draw: function () { drawYarnBall(ctx, g, theme, sunOffsetX); } }
        ];
        if (!asleepBed && !insideDoorLayer && !eatingBowl && !onRoof && !prepOnRoof && !highJumping && !inPlanter) {
          furniture.push({
            depth: cat.depth,
            draw: function () {
              if (prepOnGround) {
                drawCatPrepHighJump(ctx, theme, elapsed, cat.high);
              } else {
                drawWhiteCat(ctx, g, theme, elapsed, sunOffsetX);
              }
            }
          });
        }
        // 依脚底的纵深排序，经过猫屋、软垫和碗时遮挡关系自然。
        furniture.sort(function (a, b) { return a.depth - b.depth; });
        furniture.forEach(function (item) { item.draw(); });
        // 抛物线起跳/跨跃花坛/跳下地面时画在最前层，绝不被猫屋或花坛墙体误截
        if (highJumping) {
          drawCatHighJump(ctx, g, theme, elapsed);
        }
        drawPetHearts(ctx, theme);
      }

      function catClickTarget(e) {
        if (PLATE_MODE || e.target !== floorInteract) return "";
        const g = getRoofGeometry(viewW(), viewH());
        const sheltered = catSheltersFromWeather();
        function distance(item, yOffset) {
          const p = catGroundPoint(g, item);
          return Math.hypot(p.x - e.clientX, p.y - yOffset * p.scale - (e.clientY + viewOffsetY()));
        }

        // 1. 优先命中可爱小白猫本体（含躲在猫屋门口、在猫屋顶晒太阳、在花坛里玩/磨爪子）
        if (cat.mode === "sleep_house") {
          const hg = getCatHouseGeom(g);
          if (Math.hypot(hg.doorCx - e.clientX, hg.doorCy - 10 * hg.sc - (e.clientY + viewOffsetY())) <= 18 * hg.sc) {
            return "cat";
          }
        } else if ((cat.mode === "on_roof" || isInPlanterMode()) && cat.high) {
          if (Math.hypot(cat.high.x - e.clientX, cat.high.y - 11 * cat.high.scale - (e.clientY + viewOffsetY())) <= 22 * cat.high.scale) {
            return "cat";
          }
        } else if (!isHighCatMode() && distance(cat, (cat.mode === "sleep_bed" || cat.mode === "loaf_ground" || cat.mode === "side_nap") ? 7 : cat.mode === "watch_lake" ? 16 : 12) <= 22) {
          return "cat";
        }

        // 2. 猫粮碗（放大后的白瓷碗命中区）
        if (!sheltered && distance(catProps.bowl, 5.5) <= 18) return "bowl";

        // 3. 露天软垫（点软垫叫小猫去午睡）
        if (!sheltered && catProps.cushionLoc === "yard") {
          const bp = catGroundPoint(g, catProps.bed);
          const dx = (e.clientX - bp.x) / Math.max(22,30 * bedScale(g));
          const dy = ((e.clientY + viewOffsetY()) - bp.y) / Math.max(12,13 * bedScale(g));
          if (dx * dx + dy * dy <= 1.0) return "bed";
        }

        // 4. 木质小猫屋（点屋顶跳上去晒太阳；点屋身/门洞进屋打盹）
        const hg = getCatHouseGeom(g);
        if (
          e.clientX >= hg.roofLB.x - 6 &&
          e.clientX <= hg.RF.x + 6 &&
          (e.clientY + viewOffsetY()) >= hg.roofLB.y + (hg.roofRB.y - hg.roofLB.y) *
            Math.min(1, Math.max(0, (e.clientX - hg.roofLB.x) / (hg.roofRB.x - hg.roofLB.x))) - 2 &&
          (e.clientY + viewOffsetY()) <= hg.RF.y + 8
        ) {
          const u=Math.max(0,Math.min(1,(e.clientX-hg.roofLF.x)/(hg.roofRF.x-hg.roofLF.x)));
          const eave=hg.roofLF.y+(hg.roofRF.y-hg.roofLF.y)*u;
          if(!sheltered && e.clientY+viewOffsetY()<=eave+hg.roofThick) return "house_roof";
          return "house";
        }

        // 4b. 花坛落叶堆与银杏树干底部（晴天点花坛，唤小猫跳进花坛绕树磨爪子）
        const pg = getPlanterCatGeom(g);
        if (
          e.clientX >= pg.innerBackLeftX - 4 &&
          e.clientX <= pg.rightEdge &&
          e.clientY + viewOffsetY() >= pg.backTopY &&
          e.clientY + viewOffsetY() <= Math.max(pg.frontTopY + 10, g.railBottomY)
        ) {
          return sheltered ? "" : "planter";
        }

        // 5. 护栏横跨整屏，栏杆之间也能点，前景物件优先。
        if (e.clientY >= railHitTop(g) && e.clientY + viewOffsetY() < g.railBottomY) return "rail";

        // 6. 天台开阔空地
        if (!sheltered && (e.clientY + viewOffsetY()) >= g.railBottomY && e.clientX > 0.06 * g.w && e.clientX < 0.70 * g.w) {
          return "floor";
        }
        return "";
      }

      yarnBallHit.addEventListener("click", function () {
        if (PLATE_MODE) return;
        const g = getRoofGeometry(viewW(), viewH());
        releaseCarriedCushion();
        flickYarnBall(g);
        const startChaseBall = () => {
          cat.playerPlay = true;
          cat.playHits = 2;
          cat.intent = "ball";
          cat.mode = "watch_ball";
          cat.timer = 0.22;
        };
        if (cat.mode === "on_roof" || isInPlanterMode()) {
          startCatJumpDown(g, startChaseBall);
          return;
        }
        if (isHighCatMode()) return;
        if (cat.mode === "sleep_house") {
          const out = houseApproach(g);
          cat.rx = out.rx;
          cat.depth = out.depth;
        }
        startChaseBall();
      });

      // 拖动视角时不把松手当成点护栏，不接管浏览器原有的触摸手势。
      let press = null;
      floorInteract.addEventListener("pointerdown", e => {
        press = { x: e.clientX, y: e.clientY };
      });
      floorInteract.addEventListener("pointercancel", () => { press = null; });

      floorInteract.addEventListener("click", function (e) {
        const start = press;
        press = null;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
        const g = getRoofGeometry(viewW(), viewH());
        const target = catClickTarget(e);
        if (!target) return;

        const exitHouseIfNeeded = () => {
          if (cat.mode === "sleep_house") {
            const out = houseApproach(g);
            cat.rx = out.rx;
            cat.depth = out.depth;
            cat.dir = -1;
          }
        };

        const runOnGround = (fn) => {
          if (cat.mode === "on_roof" || isInPlanterMode()) {
            startCatJumpDown(g, fn);
            return;
          }
          if (isHighCatMode()) return;
          exitHouseIfNeeded();
          fn();
        };

        if (target === "rail") {
          triggerCatWatchLake(true, e.clientX / g.w);
        } else if (target === "bowl") {
          releaseCarriedCushion();
          runOnGround(() => walkCatTo("bowl", g));
        } else if (target === "bed") {
          releaseCarriedCushion();
          runOnGround(() => walkCatTo("bed", g));
        } else if (target === "house_roof") {
          releaseCarriedCushion();
          if (cat.mode === "on_roof") {
            startCatJumpDown(g);
          } else if (isInPlanterMode()) {
            startCatJumpDown(g, () => startJumpToRoof(g, false));
          } else if (!isHighCatMode()) {
            exitHouseIfNeeded();
            walkCatTo("house_roof", g);
          }
        } else if (target === "planter") {
          releaseCarriedCushion();
          if (cat.mode === "on_roof") {
            startJumpToPlanter(g, true);
          } else if (cat.mode === "planter_roam" && cat.high) {
            startPlanterRoam(g, cat.high.x, cat.high.y, true);
          } else if (!isHighCatMode()) {
            exitHouseIfNeeded();
            walkCatTo("planter_play", g);
          }
        } else if (target === "house") {
          if (cat.mode === "sleep_house") {
            if (!catSheltersFromWeather()) {
              cat.mode = "exit_house";
              cat.houseElapsed = 0;
              cat.timer = 0.56;
            } else {
              cat.sleepNudge = 0.72;
              const hg = getCatHouseGeom(g);
              spawnPetHearts(g, 1, { x: hg.doorCx, y: hg.doorCy - 14 * hg.sc, scale: hg.sc });
              onPetPurr?.("soft");
            }
          } else if (cat.mode !== "enter_house") {
            runOnGround(() => walkCatTo("house_in", g));
          }
        } else if (target === "floor") {
          releaseCarriedCushion();
          const destRx = e.clientX / g.w;
          const destDepth = Math.max(0.14, Math.min(0.74, ((e.clientY + viewOffsetY()) - g.railBottomY) / g.floorH));
          runOnGround(() => {
            cat.targetRx = destRx;
            cat.targetDepth = destDepth;
            walkCatTo("none", g);
          });
        } else if (target === "cat") {
          releaseCarriedCushion();
          const now = performance.now();
          cat.petCount = now < cat.petUntil ? cat.petCount + 1 : 1;
          cat.petUntil = now + 3200;

          if (cat.mode === "on_roof" || isInPlanterMode()) {
            // 在屋顶或花坛里被轻抚：轻抖耳朵冒爱心并呼噜，不强行打断
            cat.sleepNudge = 0.78;
            const origin = cat.high ? { x: cat.high.x, y: cat.high.y - 16 * cat.high.scale, scale: cat.high.scale } : null;
            spawnPetHearts(g, 1, origin);
            onPetPurr?.("soft");
          } else if (cat.mode === "sleep_bed" || cat.mode === "sleep_house" || cat.mode === "loaf_ground" || cat.mode === "side_nap") {
            // 睡着/趴着晒太阳时第一次轻抚：不吵醒它，轻抖耳朵拍拍尾巴继续呼噜；连点两下才伸懒腰/翻肚皮/探头醒来
            if (cat.petCount >= 2 && !catSheltersFromWeather()) {
              cat.petCount = 0;
              if (cat.mode === "sleep_bed" || cat.mode === "side_nap") {
                startCatStretch();
              } else if (cat.mode === "loaf_ground") {
                startCatBellyRoll(true);
                spawnPetHearts(g, 2);
                onPetPurr?.("roll");
              } else {
                cat.mode = "exit_house";
                cat.houseElapsed = 0;
                cat.timer = 0.56;
              }
            } else {
              cat.sleepNudge = 0.78;
              const origin = cat.mode === "sleep_house"
                ? (() => { const hg = getCatHouseGeom(g); return { x: hg.doorCx, y: hg.doorCy - 12 * hg.sc, scale: hg.sc }; })()
                : null;
              spawnPetHearts(g, 1, origin);
              onPetPurr?.("soft");
            }
          } else if (cat.mode === "pet_nuzzle" || (cat.petCount >= 2 && Math.random() < 0.75)) {
            // 连续抚摸后开心地直接翻肚皮求挠！
            cat.petCount = 0;
            startCatBellyRoll(true);
            spawnPetHearts(g, 2);
            onPetPurr?.("roll");
          } else {
            // 首次轻抚：拱背眯眼顶头蹭手
            startCatPetNuzzle(g);
          }
        }
      });

  inspectNearScene = () => {
    const g = getRoofGeometry(viewW(), viewH());
    return {
      house: getCatHouseGeom(g), planter: getPlanterCatGeom(g),
      bowl: catGroundPoint(g, catProps.bowl), bed: catGroundPoint(g, catProps.bed),
      ball: catGroundPoint(g, catProps.ball), cushion: catProps.cushionLoc,
      cat: { ...catGroundPoint(g, cat), mode: cat.mode, intent: cat.intent, layer: cat.high?.layer },
    };
  };
  return {
    cat,
    layoutCatProps,
    updateCatAI,
    drawCatScene,
    drawCatInPlanter,
    catClickTarget,
    triggerCatLeafLeap,
    triggerCatWatchLake,
    startCatBellyRoll,
  };
}
