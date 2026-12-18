// 全站静态常量、文案、新 2x 高清素材清单与地标路径坐标

export const FLAGS = {
  plateMode: /[?&]plate\b/.test(location.search),
  labMode: /[?&]lab\b/.test(location.search),
  cormorant: /[?&]font=cormorant\b/.test(location.search),
};

// 画面纵向比例（对齐 SITE_BIBLE.md：天空 ~45–47% / 辽阔西湖与远山 ~40% / 极薄天台 ~13%）
export const FLOOR_TOP_FRAC = 0.128; // 天台地面底沿向上 12.8%
export const LAKE_TOP_FRAC = 0.525;  // 远岸水线位于距底 52.5%（距顶 47.5%，把辽阔远湖还给画面）

// 宝石山东南麓半山腰虚构观测坐标（只用于真实天文与气象计算）
export const ROOF_LAT = 30.2625;
export const ROOF_LON = 120.1635;

export const I18N = {
  en: {
    sub: "Keeping a roof. Still building.",
    mode: "Mode",
    live: "Live",
    tMorning: "Morning",
    tDusk: "Sunset",
    tNight: "Night",
    time: "Time",
    weather: "Weather",
    wClear: "Clear",
    wCloudy: "Cloudy",
    wFog: "Mist",
    wRain: "Rain",
    wSnow: "Snow",
    season: "Plant",
    sSakura: "Sakura",
    sHydrangea: "Hydrangea",
    sPlane: "Plane",
    sGinkgo: "Ginkgo",
    catLab: "Cat",
    catLeap: "Leap Leaf",
    catRoll: "Belly Roll",
    catWatch: "Watch Lake",
    crowd: "Crowd",
    crowdNormal: "Weekday",
    crowdHoliday: "Holiday",
    soundOn: "Sound On",
    soundOff: "Sound Off",
    rollYarn: "Roll the yarn ball",
    weatherMap: {
      clear: "CLEAR",
      cloudy: "CLOUDY",
      fog: "MIST",
      rain: "RAIN",
      snow: "SNOW",
    },
  },
  zh: {
    sub: "守着一片天台，慢慢在搭。",
    mode: "模式",
    live: "实况",
    tMorning: "清晨",
    tDusk: "日落",
    tNight: "入夜",
    time: "时间",
    weather: "天气",
    wClear: "晴",
    wCloudy: "多云",
    wFog: "雾",
    wRain: "雨",
    wSnow: "雪",
    season: "植物",
    sSakura: "樱花",
    sHydrangea: "绣球",
    sPlane: "梧桐",
    sGinkgo: "银杏",
    catLab: "小猫",
    catLeap: "扑落叶",
    catRoll: "翻肚皮",
    catWatch: "望湖发呆",
    crowd: "客流",
    crowdNormal: "日常",
    crowdHoliday: "节假日",
    soundOn: "声音已开",
    soundOff: "声音已关",
    rollYarn: "拨动毛线球",
    weatherMap: {
      clear: "晴",
      cloudy: "多云",
      fog: "薄雾",
      rain: "雨",
      snow: "雪",
    },
  },
};

// 晴天预设：天上只留几朵高空薄云，空气干净（2026-12 由 0.34 云量 / 0.08 雾霾调通透；Live 晴天仍按实测）
export const CLEAR_WEATHER = {
  cloudCover: 0.16,
  cloudHigh: 0.24,
  cloudMid: 0.12,
  cloudLow: 0.05,
  haze: 0.03,
  windSpeed: 3.0,
  precipitation: 0,
};

// 全新 2x/5K 透明 WebP 风景图层与校准参数（统一走 #4 连续光照引擎，彻底停用黄昏换皮副图）
export const SCENE_ASSETS = {
  hills: {
    src: "assets/scene/westlake-hills-2x.webp?v=3",
    fallbackSrc: "assets/scene/westlake-hills-2x.png?v=3",
    naturalW: 5120,
    naturalH: 380,
    // 实测新版远山（照母版重绘+蜿蜒岸线）：雷峰塔中心 u=0.3407（x=1744.5/5120），塔顶 y=196，塔底 y=268；水线起伏 y∈[310,370]，以最深湖湾 y=312 贴齐远岸水线防止漏天缝
    pagodaU: 0.3407,
    pagodaTopV: 196 / 380,
    pagodaBotV: 268 / 380,
    waterlineV: 312 / 380,
    depth: 1.0,
    backlitWeight: 0.92,
    calibration: { exposure: 1.0, contrast: 1.02, saturation: 1.0 },
    edgeBlend: { featherPx: 5.2, lightWrapPx: 10.0, lightWrapAlpha: 0.48, fullWidthEdges: true },
    // 远山 3km 外仅山脊平缓顶沿透出极轻一缕山头雪，随即融进雪雾
    snowFX: { maxDim: 960, topReach: 5, outerStrength: 0.72, innerStrength: 0.0, cutLo: 0.28, cutHi: 0.48, maxAlpha: 0.30, contactShadow: 0.08, maxV: 0.68, blurPx: 0.8 },
  },
  sudi: {
    src: "assets/scene/westlake-sudi-2x.webp?v=2",
    fallbackSrc: "assets/scene/westlake-sudi-2x.png?v=2",
    naturalW: 2880,
    naturalH: 320,
    // 实测苏堤左右水线接触点（[7,72]→[2873,259]）与两座远景小拱桥（x=901, x=1915）
    contacts: [72, 259],
    arches: [
      { u: 901 / 2880, topV: 112 / 320 },
      { u: 1915 / 2880, topV: 168 / 320 },
    ],
    // 实测苏堤亮面石路面顶沿与两座远景拱桥桥面走道曲线（基于 2880x320 原图像素逐段实测，踩在树荫旁的石路顶面上，不滑落到临水石驳岸立面）
    road: [
      [0, 72],
      [140, 82.5],
      [260, 91.5],
      [380, 99.5],
      [500, 108.5],
      [620, 115.5],
      [740, 122.5],
      [840, 123.5],
      [860, 116.5],
      [875, 109.5],
      [890, 105.5],
      [901, 104.5],
      [915, 106.5],
      [930, 112.5],
      [945, 121.5],
      [965, 131.5],
      [1020, 139.5],
      [1150, 147.5],
      [1300, 157.5],
      [1450, 167.5],
      [1600, 176.5],
      [1750, 185.5],
      [1850, 178.5],
      [1870, 170.5],
      [1885, 162.5],
      [1900, 158.5],
      [1915, 157.5],
      [1930, 159.5],
      [1945, 164.5],
      [1960, 173.5],
      [1985, 187.5],
      [2100, 205.5],
      [2250, 214.5],
      [2400, 222.5],
      [2550, 231.5],
      [2700, 240.5],
      [2880, 250.0],
    ],
    depth: 0.72,
    backlitWeight: 0.64,
    calibration: { exposure: 1.0, contrast: 1.03, saturation: 0.98 },
    edgeBlend: { featherPx: 4.2, lightWrapPx: 8.5, lightWrapAlpha: 0.42 },
    // 苏堤远景柳冠顶面薄雪帽（路面排除，不涂白堤道，边缘利落不糊）
    snowFX: { maxDim: 960, topReach: 6, outerStrength: 0.86, innerStrength: 0.28, innerLumMin: 0.54, cutLo: 0.26, cutHi: 0.44, maxAlpha: 0.46, contactShadow: 0.14, excludeBelowRoad: true, roadMarginPx: 2.5, blurPx: 0.6 },
  },
  isletFar: {
    src: "assets/scene/westlake-islet-far-2x.webp?v=9",
    fallbackSrc: "assets/scene/westlake-islet-far-2x.png?v=9",
    naturalW: 640,
    naturalH: 200,
    // 实测原图 y>=151 起为暖棕色竖拉丝毛边，精准裁切至 y=2..149 彻底去棕边、保留圆润青绿岸脚
    crop: { x: 8, y: 2, w: 623, h: 147 },
    depth: 0.80,
    backlitWeight: 0.68,
    // 微收暖黄艳度并微冷青，自然退入 2.2km 远湖空气透视（与同距苏堤南端和远岸统一）
    calibration: { exposure: 0.96, contrast: 0.96, saturation: 0.84, hueRotate: 7 },
    edgeBlend: { featherPx: 2.8, lightWrapPx: 5.8, lightWrapAlpha: 0.42, bottomShoreFadePx: 8 },
    // 三潭印月远岛树冠朝天顶面利落薄雪帽
    snowFX: { maxDim: 380, topReach: 7, outerStrength: 0.86, innerStrength: 0.34, innerLumMin: 0.56, cutLo: 0.26, cutHi: 0.44, maxAlpha: 0.44, contactShadow: 0.14, maxV: 0.74, blurPx: 0.6 },
  },
  isletNear: {
    src: "assets/scene/westlake-islet-near-2x.webp?v=6",
    fallbackSrc: "assets/scene/westlake-islet-near-2x.png?v=6",
    naturalW: 480,
    naturalH: 200,
    // 实测原图 y>=155 起为暖棕色竖拉丝毛边，精准裁切至 y=2..152 彻底去棕边
    crop: { x: 4, y: 2, w: 471, h: 150 },
    depth: 0.66,
    backlitWeight: 0.58,
    calibration: { exposure: 0.96, contrast: 0.97, saturation: 0.86, hueRotate: 6 },
    edgeBlend: { featherPx: 2.4, lightWrapPx: 5.0, lightWrapAlpha: 0.38, bottomShoreFadePx: 8 },
    // 湖心亭绿岛树冠朝天顶面利落薄雪帽
    snowFX: { maxDim: 340, topReach: 7, outerStrength: 0.88, innerStrength: 0.36, innerLumMin: 0.56, cutLo: 0.26, cutHi: 0.44, maxAlpha: 0.46, contactShadow: 0.16, maxV: 0.74, blurPx: 0.6 },
  },
  gushan: {
    src: "assets/scene/westlake-gushan-2x.webp?v=4",
    fallbackSrc: "assets/scene/westlake-gushan-2x.png?v=4",
    naturalW: 1400,
    naturalH: 380,
    crop: { x: 4, y: 66, w: 1392, h: 251 },
    // 实测左岸白堤衔接点 [38, 277] 在裁切有效框内的归一化坐标
    baidiSnapU: (38 - 4) / 1392,
    baidiSnapV: (277 - 66) / 251,
    depth: 0.44,
    backlitWeight: 0.48,
    calibration: { exposure: 1.0, contrast: 1.03, saturation: 1.0 },
    edgeBlend: { featherPx: 3.4, lightWrapPx: 6.8, lightWrapAlpha: 0.34 },
    // 孤山绵延树冠海朝天顶面与亮叶团水粉雪帽（带接触底影）
    snowFX: { maxDim: 720, topReach: 8, outerStrength: 0.90, innerStrength: 0.46, innerLumMin: 0.56, cutLo: 0.25, cutHi: 0.43, maxAlpha: 0.58, contactShadow: 0.20, maxV: 0.78, blurPx: 0.7 },
  },
  baidi: {
    src: null,
    fallbackSrc: null,
    // 模块化三层素材：干净石堤+锦带桥底图、5 组微俯视垂柳图集、4 组低饱和碧桃图集（按季节离线染色合成）
    modular: {
      baseSrc: "assets/scene/westlake-baidi-base-2x.webp?v=1",
      baseFallbackSrc: "assets/scene/westlake-baidi-base-2x.png?v=1",
      willowsSrc: "assets/scene/westlake-baidi-willows-sheet.webp?v=3",
      willowsFallbackSrc: "assets/scene/westlake-baidi-willows-sheet.png?v=3",
      peachesSrc: "assets/scene/westlake-baidi-peaches-sheet.webp?v=1",
      peachesFallbackSrc: "assets/scene/westlake-baidi-peaches-sheet.png?v=1",
      // 沿堤透视高度基准（v3 垂柳本身已挺拔舒展，恢复 1:1 宽比，拉开左下至锦带桥的纵深引导）
      willowHeightLeft: 205,
      willowHeightRight: 72,
      willowWidthScale: 1.0,
      peachHeightRatio: 0.56,
      // 四季独立色板（与 worldState.season 对齐：sakura 春 / hydrangea 初夏 / plane 盛夏 / ginkgo 秋）
      seasons: {
        sakura: {
          willowFilter: "brightness(1.05) contrast(0.98) saturate(1.04) hue-rotate(-5deg)",
          peach: { hi: [252, 198, 214], lo: [194, 128, 154], alpha: 1.0 },
        },
        hydrangea: {
          willowFilter: "brightness(0.98) contrast(1.00) saturate(1.04) hue-rotate(3deg)",
          peach: { hi: [176, 206, 136], lo: [108, 148, 102], alpha: 1.0 },
        },
        plane: {
          willowFilter: "brightness(0.93) contrast(1.01) saturate(1.02) hue-rotate(7deg)",
          peach: { hi: [154, 188, 120], lo: [94, 134, 94], alpha: 1.0 },
        },
        ginkgo: {
          willowFilter: "brightness(0.92) contrast(0.98) saturate(0.86) hue-rotate(-1deg)",
          // 泛黄的柳：layout 里的 gold（0–1）越大越偏淡金；越靠近锦带桥越淡、越灰绿（far），拉开纵深
          willowGold: { hue: -17, saturate: 0.16, brightness: 0.09, sepia: 0.3 },
          far: { saturate: 0.2, brightness: 0.03, hue: 4 },
          // 碧桃略高一些才不被柳树吞掉：多数深杏橙，只有 rust 标记的三株用赭红
          peachHeightRatio: 0.65,
          peachInFront: true,
          peach: { hi: [236, 172, 98], lo: [158, 104, 66], alpha: 1.0 },
          peachRust: { hi: [212, 112, 80], lo: [132, 60, 48], alpha: 1.0 },
        },
      },
      // 沿白堤“3 大主簇 + 不对称呼吸留白 + 高低波浪天际线”排布（打破等高匀速拉链感，清润垂柳为主、碧桃轻盈点染；gold / rust 只在秋季生效）
      layout: [
        // === 第 1 主簇（左下断桥端，低起 → 饱满主峰 → 舒展落尾） ===
        { x: 115, type: "w", idx: 4, scale: 0.84, flip: false, shade: 0.96 },
        { x: 245, type: "w", idx: 2, scale: 1.12, flip: false, shade: 1.00 },
        { x: 385, type: "p", idx: 0, scale: 0.92, flip: false, shade: 1.00 },
        { x: 465, type: "w", idx: 1, scale: 1.06, flip: false, shade: 0.98, gold: 0.25 },
        { x: 575, type: "w", idx: 0, scale: 0.88, flip: true, shade: 1.02, gold: 0.75 },
        { x: 665, type: "p", idx: 3, scale: 0.80, flip: true, shade: 0.98 },
        { x: 725, type: "w", idx: 3, scale: 0.78, flip: false, shade: 0.97, gold: 1 },

        // （呼吸口 1：克制舒展的透气石堤）

        // === 第 2 主簇（白堤中段，大小错落波浪主带） ===
        { x: 875, type: "w", idx: 3, scale: 0.86, flip: false, shade: 0.97, gold: 0.55 },
        { x: 965, type: "w", idx: 0, scale: 1.04, flip: false, shade: 1.01 },
        { x: 1090, type: "p", idx: 2, scale: 0.88, flip: false, shade: 0.99, rust: true },
        { x: 1160, type: "p", idx: 3, scale: 0.72, flip: true, shade: 1.00, rust: true, season: "ginkgo" },
        { x: 1210, type: "w", idx: 2, scale: 1.14, flip: true, shade: 1.00, gold: 0.2 },
        { x: 1385, type: "w", idx: 1, scale: 0.98, flip: true, shade: 0.97, gold: 0.4 },
        { x: 1475, type: "p", idx: 0, scale: 0.86, flip: true, shade: 1.01 },
        { x: 1555, type: "w", idx: 4, scale: 0.90, flip: false, shade: 1.00, gold: 1 },

        // （呼吸口 2：略窄的不对称透气口）

        // === 第 3 主簇（中右段，秀气起伏、逐渐收轻） ===
        { x: 1715, type: "w", idx: 0, scale: 0.94, flip: true, shade: 0.98, gold: 0.7 },
        { x: 1835, type: "p", idx: 3, scale: 0.86, flip: false, shade: 1.00 },
        { x: 1935, type: "w", idx: 2, scale: 1.06, flip: false, shade: 1.01 },
        { x: 2085, type: "w", idx: 4, scale: 0.92, flip: true, shade: 0.97, gold: 0.3 },
        { x: 2185, type: "p", idx: 1, scale: 0.84, flip: true, shade: 0.99 },
        { x: 2275, type: "w", idx: 1, scale: 0.96, flip: false, shade: 1.00, gold: 0.8 },

        // === 近锦带桥尾段（轻盈连贯过渡，桥前仍留出优雅石拱呼吸感） ===
        { x: 2395, type: "w", idx: 3, scale: 0.88, flip: true, shade: 0.98, gold: 1 },
        { x: 2495, type: "w", idx: 0, scale: 0.94, flip: false, shade: 1.00 },
        { x: 2600, type: "p", idx: 3, scale: 0.82, flip: false, shade: 0.99, rust: true },
        { x: 2685, type: "w", idx: 4, scale: 0.94, flip: false, shade: 0.98 },
        { x: 2790, type: "w", idx: 1, scale: 0.86, flip: true, shade: 1.00, gold: 0.35 },
        { x: 2875, type: "w", idx: 3, scale: 0.78, flip: false, shade: 1.01 },
      ],
    },
    naturalW: 3200,
    naturalH: 380,
    // 实测白堤底线（[2,360]→[3197,84]）与锦带桥拱心（x=3068, 拱顶=59, 拱脚水线=86）
    contacts: [360, 84],
    bridgeArchX: 3068,
    bridgeArchWaterY: 86,
    // 实测白堤米白石路面中心线与锦带桥实际桥面走道曲线（基于 3200x380 原图像素逐段实测，双脚严实贴地不踩水不浮空）
    road: [
      [0, 344],
      [210, 326],
      [410, 309],
      [610, 293],
      [810, 272],
      [1010, 254],
      [1210, 233],
      [1410, 215],
      [1610, 197],
      [1810, 176],
      [2010, 159],
      [2210, 141],
      [2410, 123],
      [2610, 106],
      [2810, 91],
      [2960, 81],
      [2975, 79],
      [2990, 72],
      [3005, 65],
      [3020, 57],
      [3035, 52],
      [3050, 48.5],
      [3065, 47.5],
      [3080, 49],
      [3095, 53],
      [3110, 60],
      [3125, 68],
      [3140, 74],
      [3155, 77],
      [3175, 78],
      [3200, 78.5],
    ],
    // 白堤 7 组成簇垂柳微风轻摆分区（cx, cy, rx, ry，基于 3200x380 原图像素实测）
    foliage: [
      [440, 179, 309, 142],
      [980, 157, 277, 116],
      [1570, 112, 251, 107],
      [2036, 107, 105, 69],
      [2262, 86, 143, 70],
      [2570, 68, 147, 59],
      [2872, 53, 65, 48],
    ],
    depth: 0.42,
    backlitWeight: 0.46,
    // 模块化白堤已在合成阶段按季节精确校准垂柳与碧桃色温，微提清透感与银杏阳光统一
    calibration: { exposure: 0.99, contrast: 1.0, saturation: 1.02 },
    edgeBlend: { featherPx: 3.8, lightWrapPx: 7.4, lightWrapAlpha: 0.34 },
    // 白堤垂柳顶面利落江南水粉雪帽（适配新 v3 垂柳体量，排除下方湿润石路面）
    snowFX: { maxDim: 1280, topReach: 13, outerStrength: 1.0, innerStrength: 0.62, innerLumMin: 0.48, cutLo: 0.20, cutHi: 0.38, maxAlpha: 0.82, contactShadow: 0.24, excludeBelowRoad: true, roadMarginPx: 2.5, blurPx: 0.5 },
  },
  beishan: {
    src: null,
    fallbackSrc: null,
    // 模块化三层素材：沉稳深绿常绿香樟 + 四季可调法桐 + 4 栋杭州北山街民国老洋房（离线分层拼接，彻底无重影风动）
    modular: {
      camphorSrc: "assets/scene/beishan-camphor-sheet.webp?v=1",
      camphorFallbackSrc: "assets/scene/beishan-camphor-sheet.png?v=1",
      planeSrc: "assets/scene/beishan-plane-sheet.webp?v=1",
      planeFallbackSrc: "assets/scene/beishan-plane-sheet.png?v=1",
      villasSrc: "assets/scene/beishan-villas-sheet.webp?v=1",
      villasFallbackSrc: "assets/scene/beishan-villas-sheet.png?v=1",
      seasons: {
        sakura: {
          camphorFilter: "brightness(1.04) contrast(1.00) saturate(1.08)",
          plane: { hi: [184, 214, 130], lo: [96, 140, 90], alpha: 1.0 },
        },
        hydrangea: {
          camphorFilter: "brightness(1.01) contrast(1.01) saturate(1.08)",
          plane: { hi: [158, 198, 118], lo: [84, 132, 88], alpha: 1.0 },
        },
        plane: {
          camphorFilter: "brightness(0.98) contrast(1.01) saturate(1.06)",
          plane: { hi: [138, 182, 106], lo: [74, 118, 80], alpha: 1.0 },
        },
        ginkgo: {
          camphorFilter: "brightness(1.02) contrast(1.01) saturate(1.08)",
          // 秋季北山街法桐：清透阳光感的琥珀金橙/暖秋黄（与主角银杏共享同一束秋日阳光，同时偏暖橙厚实不抢 C 位）
          plane: { hi: [238, 186, 98], lo: [156, 106, 62], alpha: 0.99 },
          // 杭州初冬北山街鸡爪槭/红枫：低饱和温润柿红/赭红（点缀 2-3 簇，打破黄绿单调且绝不抢 C 位）
          maple: { hi: [218, 102, 74], lo: [128, 48, 42], alpha: 0.99 },
        },
      },
      // 1) 远坡深绿香樟与秋法桐底海（左下角做近坡大树压角：自然探过护栏并严密遮住白堤最左端截断口；中段低伏留出开阔北里湖）
      // 注：在 5120x520 画布里，y=380 为女儿墙顶沿，y≈219 为金属护栏顶沿，y<219 即自然探过栏杆
      backForest: [
        // === 左下近坡压角（高大饱满、探过金属护栏至 y≈50..130，温柔挡住白堤最左端起点截断口） ===
        { x: 95, y: 420, type: "c", idx: 2, h: 365, flip: false, shade: 0.98 },
        { x: 310, y: 425, type: "p", idx: 0, h: 310, flip: false, shade: 1.01 },
        { x: 475, y: 435, type: "c", idx: 0, h: 270, flip: true, shade: 0.99 },
        { x: 675, y: 445, type: "c", idx: 4, h: 225, flip: false, shade: 0.97 },
        // === 中左凹谷（低伏舒展，让出青灰顶老洋房 V0 与北里湖水面） ===
        { x: 920, y: 462, type: "c", idx: 2, h: 215, flip: true, shade: 0.98 },
        { x: 1180, y: 468, type: "c", idx: 1, h: 205, flip: false, shade: 0.99 },
        { x: 1410, y: 462, type: "m", idx: 2, h: 205, flip: true, shade: 0.99 },
        // === 中偏左自然高冠峰（树梢轻探金属护栏顶沿 y≈155，打破中段平直水平线） ===
        { x: 1645, y: 448, type: "c", idx: 0, h: 292, flip: false, shade: 0.97 },
        { x: 1845, y: 446, type: "p", idx: 1, h: 262, flip: false, shade: 1.01 },
        // === 正中微谷（压低托出暗红瓦老虎窗焦点洋房 V1 与远处锦带桥方向开阔湖面） ===
        { x: 2120, y: 464, type: "c", idx: 2, h: 218, flip: false, shade: 0.98 },
        { x: 2385, y: 466, type: "p", idx: 0, h: 202, flip: false, shade: 1.00 },
        // === 中右山坡隆起主峰（高低错落、树梢轻探护栏 y≈145，衬托青瓦老洋房 V2） ===
        { x: 2635, y: 445, type: "c", idx: 4, h: 268, flip: true, shade: 0.98 },
        { x: 2845, y: 442, type: "c", idx: 2, h: 298, flip: true, shade: 0.97 },
        { x: 3110, y: 452, type: "p", idx: 0, h: 242, flip: true, shade: 1.00 },
        { x: 3390, y: 458, type: "c", idx: 0, h: 218, flip: false, shade: 0.96 },
        // === 右侧银杏后方与右边缘（自然回升平衡构图，清润深绿衬托前景金黄银杏） ===
        { x: 3690, y: 445, type: "c", idx: 2, h: 248, flip: false, shade: 0.95 },
        { x: 3990, y: 440, type: "c", idx: 1, h: 238, flip: true, shade: 0.96 },
        { x: 4270, y: 435, type: "c", idx: 4, h: 250, flip: false, shade: 0.97 },
        { x: 4560, y: 428, type: "c", idx: 2, h: 268, flip: true, shade: 0.98 },
        { x: 4860, y: 418, type: "p", idx: 1, h: 278, flip: false, shade: 1.00 },
        { x: 5060, y: 420, type: "c", idx: 0, h: 305, flip: true, shade: 0.97 },
      ],
      // 2) 中层 4 栋杭州北山街民国老洋房（打破等高排排坐：暗红瓦老虎窗做视觉小焦点，其余略小藏深、藏墙露顶）
      villaLayout: [
        { x: 1120, y: 386, idx: 0, h: 102, flip: false, shade: 0.98 },
        { x: 2150, y: 374, idx: 1, h: 118, flip: false, shade: 0.99 },
        { x: 2925, y: 388, idx: 2, h: 104, flip: false, shade: 0.98 },
        { x: 4680, y: 380, idx: 3, h: 108, flip: false, shade: 0.97 },
      ],
      // 3) 前层近坡树冠（自然半遮老洋房下墙角、只露屋顶与半窗，并严密兜底至 y=520 零缝隙）
      frontForest: [
        { x: 50, y: 520, type: "c", idx: 0, h: 295, flip: false, shade: 0.99 },
        { x: 265, y: 520, type: "c", idx: 4, h: 265, flip: false, shade: 0.97 },
        { x: 495, y: 520, type: "p", idx: 1, h: 245, flip: true, shade: 1.01 },
        { x: 760, y: 520, type: "c", idx: 1, h: 215, flip: false, shade: 0.98 },
        { x: 995, y: 520, type: "p", idx: 3, h: 205, flip: false, shade: 1.00 },
        { x: 1215, y: 520, type: "c", idx: 0, h: 215, flip: true, shade: 0.97 },
        { x: 1490, y: 520, type: "c", idx: 4, h: 218, flip: false, shade: 0.98 },
        { x: 1775, y: 520, type: "c", idx: 2, h: 215, flip: false, shade: 0.96 },
        { x: 2025, y: 520, type: "p", idx: 2, h: 208, flip: false, shade: 1.00 },
        { x: 2305, y: 520, type: "c", idx: 0, h: 222, flip: true, shade: 0.97 },
        { x: 2585, y: 520, type: "c", idx: 1, h: 225, flip: false, shade: 0.98 },
        { x: 2820, y: 520, type: "m", idx: 3, h: 206, flip: true, shade: 0.99 },
        { x: 3045, y: 520, type: "c", idx: 4, h: 228, flip: true, shade: 0.97 },
        { x: 3325, y: 520, type: "c", idx: 2, h: 228, flip: false, shade: 0.96 },
        { x: 3620, y: 520, type: "p", idx: 1, h: 215, flip: true, shade: 0.99 },
        { x: 3915, y: 520, type: "c", idx: 0, h: 232, flip: false, shade: 0.95 },
        { x: 4215, y: 520, type: "c", idx: 2, h: 228, flip: true, shade: 0.96 },
        { x: 4475, y: 520, type: "p", idx: 3, h: 210, flip: false, shade: 0.99 },
        { x: 4775, y: 520, type: "c", idx: 4, h: 240, flip: false, shade: 0.97 },
        { x: 5035, y: 520, type: "p", idx: 2, h: 255, flip: true, shade: 1.00 },
      ],
      // 4) 真正独立的近坡微风树梢（零重影呼吸，左侧两簇微探护栏更添生机）
      swayTrees: [
        { x: 185, y: 465, type: "p", idx: 3, h: 255, flip: false, shade: 1.02 },
        { x: 640, y: 492, type: "m", idx: 3, h: 196, flip: true, shade: 1.00 },
        { x: 1380, y: 496, type: "c", idx: 3, h: 195, flip: false, shade: 1.00 },
        { x: 1900, y: 492, type: "c", idx: 1, h: 202, flip: true, shade: 0.99 },
        { x: 2470, y: 490, type: "p", idx: 3, h: 198, flip: false, shade: 1.01 },
        { x: 3185, y: 488, type: "c", idx: 3, h: 205, flip: true, shade: 0.99 },
        { x: 4895, y: 472, type: "c", idx: 1, h: 235, flip: false, shade: 1.00 },
      ],
    },
    naturalW: 5120,
    naturalH: 520,
    // 实测护栏底沿参考线 y=380
    railLineV: 380 / 520,
    roofLockFrac: 138 / 520,
    // 对应新排布的 4 栋北山街民国老洋房入夜暖窗微光与雪天坡顶积雪区间（基于 5120x520 精确坐标）
    villas: [
      {
        u: 1120 / 5120,
        v: 356 / 520,
        roofTop: [[1030, 318], [1120, 286], [1210, 318]],
        roofBot: [[1030, 342], [1120, 336], [1210, 342]],
      },
      {
        u: 2150 / 5120,
        v: 342 / 520,
        roofTop: [[2045, 298], [2150, 258], [2255, 298]],
        roofBot: [[2045, 326], [2150, 318], [2255, 326]],
      },
      {
        u: 2925 / 5120,
        v: 358 / 520,
        roofTop: [[2835, 316], [2925, 286], [3015, 316]],
        roofBot: [[2835, 342], [2925, 336], [3015, 342]],
      },
      {
        u: 4680 / 5120,
        v: 350 / 520,
        roofTop: [[4585, 308], [4680, 276], [4775, 308]],
        roofBot: [[4585, 334], [4680, 328], [4775, 334]],
      },
    ],
    foliage: [],
    depth: 0.16,
    backlitWeight: 0.34,
    // 回调至与主角金黄银杏同源的清透秋日阳光饱和度，告别发灰发闷
    calibration: { exposure: 1.01, contrast: 1.01, saturation: 1.05 },
    // 顶部树冠柔边融入西湖水面；底部 y>=60% 严格锁死不羽化，严丝合缝藏入天台女儿墙后
    edgeBlend: { featherPx: 4.2, lightWrapPx: 8.2, lightWrapAlpha: 0.28, keepBottomHard: true, hardBottomFrac: 0.60, fullWidthEdges: true },
    // 北山街：深绿香樟/法桐树冠海朝天顶面水粉小雪帽 + 4 栋民国老洋房坡顶薄雪
    snowFX: { maxDim: 1440, topReach: 13, outerStrength: 0.98, innerStrength: 0.62, innerLumMin: 0.44, cutLo: 0.21, cutHi: 0.39, maxAlpha: 0.80, contactShadow: 0.24, maxV: 0.80, beishanRoofs: true, roofAlpha: 0.82, blurPx: 0.5 },
  },
};

export const PLATE_ASSETS = {
  floor: "assets/plates/roof-floor-clean.webp",
  // 木屋由独立前后层和木板共同绘制，不再加载底板上的旧猫屋。
  catHouse: null,
  catHouseFallback: null,
  depth: 0.0,
  backlitWeight: 0.18,
  calibration: { exposure: 1.03, contrast: 1.02, saturation: 1.0 },
  edgeBlend: false,
};

export const GINKGO_IMAGE = "assets/plants/ginkgo-twin-gold.webp?v=2";
export const GINKGO_BACKUP = "assets/plants/ginkgo-twin-gold-small.webp";

export const PLANTS = {
  sakura: {
    src: "assets/plants/sakura.webp",
    fallbackSrc: GINKGO_IMAGE,
    heightFrac: 0.60,
    swayStrength: 1.05,
    planterSpan: [0.12, 0.88],
    crownBox: [0.14, 0.08, 0.86, 0.66],
    fall: true,
    shape: "sakura",
    fallColors: {
      day: { mid: ["#f2b8c8", "#eba8bc", "#f7c7d4"], hi: ["#ffe6ee", "#ffd6e3", "#fff2f6"] },
      dusk: { mid: ["#e898a8", "#de889a", "#f0aab6"], hi: ["#ffd0d8", "#ffbec9", "#ffe2e6"] },
      rain: { mid: ["#d8a5b4", "#ce98a8", "#e0b3c0"], hi: ["#edd0da", "#e5c2ce", "#f2dee6"] },
      night: { mid: ["#6d5a70", "#7a657d", "#5d4d60"], hi: ["#8f7992", "#9e88a2", "#7e6b82"] },
    },
  },
  hydrangea: {
    src: "assets/plants/hydrangea.webp",
    fallbackSrc: GINKGO_IMAGE,
    heightFrac: 0.36,
    swayStrength: 0.55,
    planterSpan: [0.08, 0.92],
    crownBox: [0.12, 0.12, 0.88, 0.72],
    fall: false,
    shape: "sakura",
    fallColors: {
      day: { mid: ["#8eb4e6", "#a4c6f0", "#7ca2dc"], hi: ["#d8e8ff", "#c4dcfa", "#eef5ff"] },
      dusk: { mid: ["#8e8eb8", "#9e98c6", "#7a7ca6"], hi: ["#d4c8e8", "#c2b8dc", "#e8def6"] },
      rain: { mid: ["#7d9ec4", "#8eaed2", "#6e8fb5"], hi: ["#bed2e8", "#aec4dc", "#d2e2f2"] },
      night: { mid: ["#3a4c6c", "#44587a", "#30405c"], hi: ["#5e749a", "#6a82a8", "#506488"] },
    },
  },
  plane: {
    src: "assets/plants/plane.webp",
    fallbackSrc: GINKGO_IMAGE,
    heightFrac: 0.62,
    swayStrength: 0.85,
    planterSpan: [0.14, 0.86],
    crownBox: [0.10, 0.06, 0.90, 0.65],
    fall: false,
    shape: "ginkgo",
    fallColors: {
      day: { mid: ["#68a34f", "#5b9444", "#77b25c"], hi: ["#a6d67a", "#94c968", "#bce392"] },
      dusk: { mid: ["#7c8b44", "#6e7d3b", "#8b984d"], hi: ["#bdba66", "#adb058", "#cfc878"] },
      rain: { mid: ["#5e8c58", "#537e4e", "#6a9864"], hi: ["#88b57e", "#7ca872", "#98c28e"] },
      night: { mid: ["#2e493d", "#365446", "#263d33"], hi: ["#456857", "#507663", "#3b5a4b"] },
    },
  },
  ginkgo: {
    src: "assets/plants/ginkgo-pure.webp",
    fallbackSrc: "assets/plants/ginkgo-pure.png",
    heightFrac: 0.54,
    swayStrength: 1.0,
    planterSpan: [0.22, 0.84],
    trunkUs: [627 / 1254, 775 / 1254],
    bark: [573 / 1254, 689 / 1254, 742 / 1254, 806 / 1254],
    crownBox: [0.08, 0.05, 0.92, 0.68],
    fall: true,
    shape: "ginkgo",
    fallColors: {
      day: { mid: ["#eab124", "#dfa01c", "#f2bc30"], hi: ["#ffe76e", "#ffda4c", "#fff199"] },
      dusk: { mid: ["#e48822", "#d8771c", "#ef9a2e"], hi: ["#ffd05e", "#ffba42", "#ffe082"] },
      rain: { mid: ["#cca12d", "#be9226", "#d8ae38"], hi: ["#e8cb5c", "#dfbd48", "#f0da78"] },
      night: { mid: ["#655730", "#736337", "#564a28"], hi: ["#887643", "#98844c", "#766639"] },
    },
  },
};
