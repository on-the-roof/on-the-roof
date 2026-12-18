// Z0：WebGL 实时大天地渲染器
// 覆盖：高 DPR 物理散射天空 + 四态连续云（晴雾/多云积云/阴雨云幕/日落晚霞）+ 月相星点 + 西湖柔波/金光/夜塔倒影 + 透视水泥地面

import { FLOOR_TOP_FRAC, LAKE_TOP_FRAC } from "./config.js";

const VS_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FS_SRC = `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uFloorTop;
  uniform float uLakeTop;
  uniform float uAutumnLake;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShade;
  uniform vec3 uFloorBase;
  uniform vec3 uFloorShadowCol;
  uniform vec2 uSunPos;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform float uDuskWeight;
  uniform float uCloudHigh;
  uniform float uCloudMid;
  uniform float uCloudLow;
  uniform float uWindSpeed;
  uniform float uWindDirX;
  uniform float uNight;
  uniform float uMoonPhase;
  uniform float uLampGlow;
  uniform float uHaze;
  uniform float uWetness;
  uniform float uSnowFloor;
  uniform float uLightning;
  uniform vec2 uMouse;
  uniform float uPanOffset;
  uniform float uSunFront;
  uniform float uSunAlt;
  uniform float uPagodaX;
  uniform float uCloudDrift;   // 云、湖纹、雨帘的移动量：在 JS 里逐帧累加，风速变化只改速度，画面不跳
  uniform float uWaterDrift;
  uniform float uCurtainDrift;
  uniform float uSunPass;      // 云层放过多少直射阳光：晴 1 → 阴、雾、雪、雨接近 0
  uniform vec3 uMoonArc;       // 月亮弧线进度、弧顶高度、是否在地平线上

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0, a = 0.54;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  // 月亮在画面里的位置：沿一条弧从左（东升）走到右（西落），弧顶高度随季节月亮的最高仰角
  vec2 moonPos() {
    float p = uMoonArc.x;
    float topY = mix(uLakeTop + 0.16, 0.86, uMoonArc.y);
    return vec2(0.10 + 0.80 * p, uLakeTop + 0.03 + sin(p * 3.14159265) * (topY - uLakeTop - 0.03));
  }

  // 月面和湖面共用受光比例，新月为 0，满月为 1。
  float moonFraction() {
    return 0.5 - 0.5 * cos(uMoonPhase * 6.2831853);
  }

  // 先沿亮面方向算一条窄带的覆盖率，再在垂直方向加权取样，保住月牙两端的弧度。
  float moonStrip(vec2 p, float bend, float feather) {
    float edge = sqrt(max(0.0, 1.0 - p.y * p.y));
    // 月盘直径为 2，过渡带最多占 30%。暗面窄时，把更多渐变分给亮面。
    float darkRoom = edge * (1.0 + bend);
    float lightRoom = edge * (1.0 - bend);
    float span = min(0.60, min(3.5 * darkRoom, 1.25 * lightRoom));
    float dark = max(feather, min(0.40 * span, 0.75 * darkRoom));
    float light = max(feather, span - dark);
    // 让亮面一侧缓慢收尾，避免渐变加宽后整条明暗线跟着移动。
    float t = clamp((p.x - edge * bend + dark) / (dark + light), 0.0, 1.0);
    t += (light - dark) / (light + dark) * t * (1.0 - t);
    return smoothstep(0.0, 1.0, t)
         - smoothstep(-feather, feather, p.x - edge);
  }

  float moonMask(vec2 p, float lit, float feather) {
    float bend = 1.0 - 2.0 * lit;
    vec2 dy = vec2(0.0, feather * 0.40);
    return (moonStrip(p, bend, feather) * 6.0
          + (moonStrip(p + dy, bend, feather) + moonStrip(p - dy, bend, feather)) * 4.0
          + moonStrip(p + 2.0 * dy, bend, feather) + moonStrip(p - 2.0 * dy, bend, feather)) / 16.0;
  }

  // 用几片相连的浅色水粉表现月海，笔触随月盘移动，不随月相翻转。
  vec3 moonPaint(vec2 p) {
    float wash = noise(p * 5.1 + vec2(3.4, 6.7)) * 0.70 + noise(p * 10.0 + 2.7) * 0.30;
    vec2 q = p + (wash - 0.5) * vec2(0.37, 0.29);
    float sea = min(length((q - vec2(-0.60, 0.21)) * vec2(1.22, 0.83)) - 0.42,
                    length((q - vec2(-0.19, 0.47)) * vec2(0.83, 1.04)) - 0.25);
    sea = min(sea, length((q - vec2(0.36, 0.28)) * vec2(1.12, 0.92)) - 0.22);
    sea = min(sea, length(q - vec2(0.59, 0.05)) - 0.15);
    float pigment = 0.62 * (1.0 - smoothstep(-0.05, 0.04, sea))
                  + 0.38 * (1.0 - smoothstep(-0.19, -0.07, sea));
    float light = clamp(0.54 + p.y * 0.37 - p.x * 0.12, 0.0, 1.0);
    vec3 ivory = mix(vec3(1.05, 0.945, 0.79), vec3(1.08, 1.04, 0.96), light);
    return ivory - vec3(0.078, 0.085, 0.057) * pigment;
  }

  vec3 evalSky(vec2 uv, float aspect, vec2 parallax) {
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    float skyY = clamp((uv.y - uLakeTop) / max(0.01, 1.0 - uLakeTop), 0.0, 1.0);

    // 清透天空渐变（晴天对齐图 1 蔚蓝，雾雨天自然压柔）
    float clearDesat = mix(0.04, 0.22, clamp(uHaze * 1.35, 0.0, 1.0));
    vec3 zen = mix(uZenith, vec3(dot(uZenith, vec3(0.299, 0.587, 0.114))), clearDesat);
    vec3 midSoft = mix(uMid, vec3(dot(uMid, vec3(0.299, 0.587, 0.114))), clearDesat * 0.72);
    // 晴天（雾霾很低）白天：地平线这一端往中段的蓝靠 30%，天边不再是一大片近白的浅色
    // 只在太阳高于约 15° 时生效，朝霞晚霞的暖色地平线不动
    float clearK = (1.0 - smoothstep(0.04, 0.20, uHaze)) * (1.0 - uNight) * smoothstep(10.0, 20.0, uSunAlt);
    vec3 horSky = mix(uHorizon, uMid, 0.30 * clearK);
    vec3 sky = mix(horSky, midSoft, smoothstep(0.06, 0.60, skyY));
    sky = mix(sky, zen, smoothstep(0.40, 1.0, skyY));

    vec3 airTint = mix(uHorizon, vec3(0.93, 0.97, 1.0), 0.22 * (1.0 - uNight));
    // 空气极干净（雾霾 < 0.2，基本就是晴天）时地平线这道发白的空气带收窄，晴天不再灰蒙蒙；阴雨雾雪不受影响
    float clearAirK = mix(0.5, 1.0, smoothstep(0.04, 0.20, uHaze));
    sky = mix(sky, airTint, exp(-skyY * 4.6) * (0.14 + uHaze * 0.48) * clearAirK * (1.0 - uNight * 0.68));

    float totalCloud = clamp(uCloudHigh * 0.26 + uCloudMid * 0.46 + uCloudLow * 0.62, 0.0, 1.0);
    float drift = uCloudDrift;

    // 0) 极轻水平宽水粉底刷肌理（与下方西湖横笔白波呼应，消除纯数学渐变感；夜晚与厚云下自动隐退）
    {
      float wash1 = noise(vec2(p.x * 1.25 - drift * 0.08, skyY * 9.5 + 1.4));
      float wash2 = noise(vec2(p.x * 2.85 + 4.7, skyY * 21.0 - 0.8));
      float brush = (wash1 * 0.64 + wash2 * 0.36 - 0.5) * (1.0 - uNight * 0.84) * (1.0 - smoothstep(0.55, 0.94, totalCloud) * 0.55);
      sky += mix(vec3(0.026, 0.036, 0.048), vec3(0.040, 0.026, 0.022), uDuskWeight) * brush;
    }

    vec2 sunVec = p - (uSunPos - 0.5) * vec2(aspect, 1.0) - parallax * 0.25;
    float sunDist = length(sunVec);
    sky += uSunColor * exp(-sunDist * 3.8) * uSunIntensity * 0.46;
    sky += uSunColor * exp(-sunDist * 19.0) * uSunIntensity * 0.52;

    // 夜晚：克制疏朗星点（雾天/厚云自动隐去，去掉极暗碎星防噪点感）与真实农历月相
    if (uNight > 0.25) {
      const float STAR_GRID = 86.0; // 旧值 112.0（偏密，易在暗空显得像碎噪点）
      vec2 sp = (uv + parallax * 0.1) * vec2(STAR_GRID * aspect, STAR_GRID);
      vec2 cell = floor(sp);
      vec2 f = fract(sp);
      float st = hash(cell);
      float starThresh = mix(0.992, 0.985, smoothstep(0.62, 1.0, uv.y));
      float starSkyVis = (1.0 - smoothstep(0.18, 0.72, totalCloud)) * (1.0 - smoothstep(0.16, 0.52, uHaze));
      vec3 starLight = vec3(0.0);
      if (st > starThresh && starSkyVis > 0.01) {
        vec2 c = 0.3 + 0.4 * vec2(hash(cell + 17.3), hash(cell + 41.7));
        float cellPx = uRes.y / STAR_GRID;
        vec2 dpx = (f - c) * cellPx;
        float mag = hash(cell + 7.1);
        float mag2 = mag * mag;
        float r = mix(0.90, 1.70, mag2);
        float d2 = dot(dpx, dpx);
        float core = exp(-d2 / (r * r));
        float glow = exp(-sqrt(d2) / (r * 1.95)) * 0.28 * mag2;
        float edge = 1.0 - smoothstep(0.34, 0.5, max(abs(f.x - 0.5), abs(f.y - 0.5)));
        float bright = mix(0.58, 1.28, mag2);
        vec3 tint = mix(vec3(1.0, 0.94, 0.84), vec3(0.82, 0.90, 1.0), hash(cell + 3.3));
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + mag * 1.3) + st * 900.0);
        tw *= 0.65 + 0.35 * sin(uTime * (0.37 + hash(cell + 9.9) * 0.45) + st * 331.0);
        float flash = pow(max(0.0, sin(uTime * 0.21 + st * 517.0)), 42.0);
        float twinkle = mix(0.42, 1.0, tw) + flash * 0.75 * mag;
        float mask = smoothstep(uLakeTop + 0.10, 0.78, uv.y) * smoothstep(0.25, 0.9, uNight);
        starLight = tint * (core + glow) * edge * bright * twinkle * mask * starSkyVis * 0.84;
        sky += starLight;
      }

      vec2 moonCenter = moonPos() + parallax * 0.14;
      vec2 md = (uv - moonCenter) * vec2(aspect, 1.0);
      float moonVis = smoothstep(0.32, 0.88, uNight) * (1.0 - totalCloud * 0.72) * uMoonArc.z;
      if (moonVis > 0.01) {
        float lit = moonFraction();
        float radius = mix(0.025, 0.030, smoothstep(0.55, 1.25, aspect));
        vec2 pMoon = md / radius;
        float d = length(pMoon);
        // 近处一圈杏白，外侧的雾光融进夜空。云层仍在月亮前面经过。
        float glow = moonVis * lit;
        float side = uMoonPhase < 0.5 ? 1.0 : -1.0;
        // 月牙向上托起，月晕偏向亮侧。
        float tilt = mix(0.70, 0.31, lit);
        vec2 axis = vec2(cos(tilt), -sin(tilt));
        vec2 local = vec2(side * pMoon.x, pMoon.y);
        float offset = 0.66 * (1.0 - smoothstep(0.05, 0.88, lit));
        float rim = max(0.0, length(local - axis * offset) - (0.93 - offset));
        sky += glow * (vec3(1.00, 0.83, 0.57) * (0.21 * exp(-rim * 3.0))
                     + vec3(0.93, 0.84, 0.92) * (0.16 * exp(-d * d * 0.21))
                     + vec3(0.52, 0.66, 1.00) * (0.13 * exp(-d * d * 0.040)));
        if (d < 1.3 && lit > 0.0) {
          vec2 face = vec2(dot(local, axis), dot(local, vec2(-axis.y, axis.x)));
          float feather = min(0.16, max(0.050, 1.65 / (radius * uRes.y)));
          // 凸月略向满月靠拢，保留新月、两弦和满月的时刻与方向。
          float fullness = mix(lit, smoothstep(0.0, 1.0, lit), smoothstep(0.5, 0.82, lit));
          float mask = moonMask(face, fullness, feather);
          // 圆盘决定外缘，月相只分配盘内明暗。暗面保留一点冷色地照，新月时淡出。
          float disc = 1.0 - smoothstep(1.0 - feather, 1.0 + feather, d);
          float bright = clamp(mask, 0.0, disc);
          float shadow = (disc - bright) * smoothstep(0.0, 0.065, lit);
          vec3 paint = moonPaint(pMoon);
          vec3 shade = mix(vec3(0.145, 0.190, 0.275), vec3(0.57, 0.62, 0.72), lit);
          shade += (paint - vec3(1.04, 0.98, 0.86)) * 0.24;
          // 暗面只保留原有地照色差的 25%，边沿再淡一点。借夜空和月晕的颜色，遮住盘后的星点。
          float earthshine = 0.25 * (1.0 - smoothstep(1.0 - 2.0 * feather, 1.0 + feather, d));
          shade = mix(sky - starLight, shade, earthshine);
          // 只在盘内的过渡带掺一点灰紫，让暖白自然过渡到蓝灰。
          float middle = 4.0 * bright * shadow * smoothstep(0.0, 0.10, 1.0 - fullness)
                       * smoothstep(0.0, feather, 1.0 - d);
          sky += vec3(0.017, -0.010, 0.048) * middle * moonVis
               + (paint - sky) * bright * min(1.0, moonVis * 1.085)
               + (shade - sky) * shadow * moonVis;
        }
      }
    }

    // 日漫哑光水粉云层（告别糊状电脑雾气：横向轻扫手绘卷云 + 上蓬松下平缓 3 阶水粉扁平积云）
    float mainCover = clamp(uCloudMid * 0.62 + uCloudLow * 0.88, 0.0, 1.0);

    // 1) 高空横向拉丝手绘卷云（对齐母带左右远空舒展轻云丝，晴天自动避开正中标语区）
    float highBand = smoothstep(uLakeTop + 0.03, uLakeTop + 0.18, uv.y) * smoothstep(0.92, 0.52, uv.y);
    if (highBand > 0.004) {
      float sideBias = mix(0.14 * exp(-pow((uv.x - 0.5) * 2.5, 2.0)), 0.0, smoothstep(0.32, 0.72, uCloudHigh));
      vec2 highUv = vec2(p.x * 0.92 - drift * 0.36, p.y * 5.8 + 0.55) + parallax * 0.30;
      float streakWarp = (noise(vec2(highUv.x * 1.6, highUv.y * 0.65)) - 0.5) * 0.35;
      float highNoise = fbm(vec2(highUv.x + streakWarp, highUv.y) + vec2(4.2, 1.1));
      float highThresh = mix(0.67, 0.44, clamp(uCloudHigh, 0.0, 1.0)) + sideBias;
      // 略收紧过渡带，呈现轻盈干笔横扫云丝而非模糊白雾
      float highCloud = smoothstep(highThresh, highThresh + 0.15, highNoise) * highBand;
      if (highCloud > 0.004) {
        vec3 highCol = mix(uCloudShade, uCloudLit, 0.90);
        highCol = mix(highCol, vec3(1.0, 0.80, 0.66), uDuskWeight * 0.55 * (1.0 - uNight * 0.6));
        sky = mix(sky, highCol, highCloud * (0.28 + uCloudHigh * 0.26) * (1.0 - uNight * 0.35));
      }
    }

    // 2) 中低层 3 阶哑光水粉日漫扁平积云（上缘清脆蓬松、下缘平缓收齐、2–3 阶明暗水粉块；阴雨时自动柔化为江南层云幕）
    float bankBot = smoothstep(uLakeTop + 0.008, uLakeTop + 0.095, uv.y);
    float bankTop = smoothstep(mix(0.86, 0.97, mainCover), mix(0.48, 0.68, mainCover), uv.y);
    float bank = bankBot * bankTop;
    if (bank > 0.004) {
      // 横向略拉宽做舒展的日漫扁平云形
      vec2 mainUv = vec2(p.x * 1.48 - drift, p.y * 2.55) + parallax * 0.78;
      float n1 = fbm(mainUv);
      float n2 = fbm(mainUv * 2.10 + vec2(drift * 0.28 + 1.7, -drift * 0.04 + 0.45));
      float density = n1 * 0.70 + n2 * 0.30;

      // 晴天与普通多云护住正中标语留白，云朵自然分布在远山上方两侧与中低空
      float centerClear = mix(0.18 * exp(-pow((uv.x - 0.5) * 2.35, 2.0)), 0.0, smoothstep(0.45, 0.82, mainCover));
      // 向上略微抬高阈值，营造“下缘平缓托底、上缘拱出圆润云顶峰包”的动漫云剪影
      float topSculpt = smoothstep(0.18, 0.76, skyY) * mix(0.14, 0.04, smoothstep(0.55, 0.92, mainCover));
      float threshold = mix(0.68, 0.30, mainCover) + centerClear + topSculpt;

      // 关键：晴/多云收紧边缘至 0.075（清脆柔和的水粉平涂边，告别糊状棉雾），阴雨自动放柔为 0.18 柔和云幕
      float edgeSoft = mix(0.075, 0.18, smoothstep(0.62, 0.94, mainCover));
      // 云底多一点柔化，让云顶比云底更清脆利落
      float localSoft = edgeSoft * mix(1.35, 0.92, smoothstep(0.05, 0.34, skyY));
      float cloudAlpha = smoothstep(threshold, threshold + localSoft, density) * bank;

      if (cloudAlpha > 0.005) {
        vec2 lightStep = normalize(uSunPos - uv + 0.001) * 0.058;
        float nLit = fbm(mainUv + lightStep);
        // 综合太阳方向立体感 + 云顶朝天受光 + 云底平缓暗部
        float litRaw = clamp((density - nLit) * 2.85 + 0.40 + (skyY - 0.15) * 0.52 - uCloudLow * 0.18, 0.0, 1.0);
        // 3 阶柔和哑光水粉明暗块（云底影 → 温润云身 → 奶油受光顶，阶间柔过渡无锯齿）
        float stepMid = smoothstep(0.26, 0.42, litRaw);
        float stepHi  = smoothstep(0.60, 0.76, litRaw);
        float gouacheTone = mix(stepMid * 0.50 + stepHi * 0.50, smoothstep(0.16, 0.84, litRaw), smoothstep(0.72, 0.95, mainCover));

        // 晴天云影偏清澈粉彩蓝灰（绝不脏黑），拂晓/日落偏温润薰衣草紫灰
        vec3 cleanShade = mix(uCloudShade, mix(uMid, vec3(0.74, 0.83, 0.95), 0.45), (1.0 - uNight) * (1.0 - uDuskWeight) * (1.0 - mainCover * 0.55) * 0.32);
        vec3 cloudCol = mix(cleanShade, uCloudLit, gouacheTone);

        // 拂晓与日落：云底迎霞暖橘粉亮边 + 云冠浅金反光，呈现典型治愈系日漫朝晚霞层次
        float duskAmt = uDuskWeight * (1.0 - uNight * 0.58);
        float warmEdge = (smoothstep(0.52, 0.86, litRaw) * 0.65 + (1.0 - smoothstep(0.04, 0.28, skyY)) * 0.45) * duskAmt;
        cloudCol = mix(cloudCol, mix(vec3(1.0, 0.74, 0.58), vec3(1.0, 0.84, 0.72), stepHi), clamp(warmEdge * 0.55, 0.0, 0.62));
        cloudCol += mix(uSunColor, vec3(1.0, 0.70, 0.50), uDuskWeight) * exp(-sunDist * 2.6) * uSunIntensity * (0.24 + uDuskWeight * 0.22);

        float alphaCap = mix(0.84, 0.93, smoothstep(0.55, 0.92, mainCover));
        sky = mix(sky, cloudCol, clamp(cloudAlpha * alphaCap, 0.0, 0.94));
      }
    }

    // 低空微雾融合（晴天清透，雾雨天柔化山脚）
    float lowMist = exp(-max(0.0, uv.y - uLakeTop) * 16.0) * max(0.0, uHaze - 0.04) * 0.48;
    sky = mix(sky, uHorizon, lowMist);

    if (uLightning > 0.01) {
      float lGlow = smoothstep(uLakeTop, uLakeTop + 0.35, uv.y) * exp(-abs(uv.x - 0.36) * 3.5);
      sky += vec3(0.75, 0.85, 1.0) * uLightning * lGlow * 0.55;
    }
    return sky;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 parallax = vec2((uMouse.x - 0.5) * 0.006 + uPanOffset * 0.14, (uMouse.y - 0.5) * 0.004);
    vec3 col;

    if (uv.y >= uLakeTop) {
      col = evalSky(uv, aspect, parallax);
    } else if (uv.y >= uFloorTop) {
      // === 西湖实时水面（日漫水粉风：晴天“风行水上”柔和风带+呼吸微光 / 夕阳水粉碎金·波光粼粼 / 静谧月波与塔影） ===
      float depthT = clamp((uLakeTop - uv.y) / max(0.01, uLakeTop - uFloorTop), 0.0, 1.0);
      float perspZ = 1.0 / (0.085 + depthT * 0.915);
      float windFac = clamp(uWindSpeed / 3.8, 0.0, 1.45);
      // 无风（<0.3 m/s）时湖面接近镜面：纹理、风带、波光都收起，倒影更多；到 2 m/s 恢复常态
      float calmK = 1.0 - smoothstep(0.3, 2.0, uWindSpeed);
      float windDrift = uWaterDrift;

      // 1) 双频水平长波肌理（随风速风向舒缓流动，保留干净宽水粉横笔感）
      float band1 = fbm(vec2(uv.x * 1.65 * aspect - windDrift * 0.58, perspZ * 4.0 + uTime * 0.06));
      float band2 = noise(vec2(uv.x * 4.6 * aspect + windDrift * 0.38, perspZ * 11.5 - uTime * 0.14));
      float ripple = (band1 - 0.5) * 0.62 + (band2 - 0.5) * 0.38;

      float lakeHaze = clamp(uHaze * 1.20, 0.0, 1.0);
      // 精准识别降雨态（雪天 uWetness=0.34、雾天 0.25 不触发雨面重塑，降雨 >=0.55 平滑进入江南烟雨湖色）
      float rainAmt = smoothstep(0.38, 0.72, uWetness);
      // 对齐终版原画外湖实测基色 rgb(114,196,246)：晴天清透蔚蓝；雨天褪去亮蓝，沉为烟雨银青/黛青灰
      vec3 dayFar = mix(vec3(0.45, 0.77, 0.96), vec3(0.49, 0.61, 0.70), lakeHaze);
      vec3 dayNear = mix(vec3(0.28, 0.64, 0.90), vec3(0.36, 0.50, 0.62), lakeHaze);
      dayFar = mix(dayFar, vec3(0.55, 0.62, 0.68), rainAmt * 0.86);
      dayNear = mix(dayNear, vec3(0.28, 0.37, 0.46), rainAmt * 0.86);
      vec3 dayWater = mix(dayFar, dayNear, smoothstep(0.0, 0.88, depthT));
      vec3 waterTint = mix(dayWater, vec3(0.055, 0.105, 0.205), uNight);

      vec3 midLake = mix(uMid, vec3(dot(uMid, vec3(0.299, 0.587, 0.114))), mix(0.02, 0.34, max(lakeHaze, rainAmt)));
      vec3 horLake = mix(uHorizon, vec3(dot(uHorizon, vec3(0.299, 0.587, 0.114))), rainAmt * 0.32);
      vec3 skyMirror = mix(horLake, midLake, clamp(depthT * 0.56 + ripple * 0.055, 0.0, 1.0));
      skyMirror = mix(skyMirror, uCloudLit, (uCloudMid * 0.26 + uCloudHigh * 0.14) * (1.0 - uNight * 0.70) * (0.24 + rainAmt * 0.12));

      // 阴雨漫射光下中近湖面对灰白低云的柔和铅银反射更均匀
      float reflWeight = mix(mix(0.54, 0.24, depthT), mix(0.62, 0.38, depthT), rainAmt) + calmK * 0.12 * (1.0 - rainAmt);
      vec3 water = mix(waterTint, skyMirror, reflWeight);

      // 第三版的日间湖色。以雷峰塔为横向基准，竖屏与摇镜仍在同一片湖上取景。
      // 只校正清透水色的偏差，天空倒映、云量、逆光与风带继续取本帧结果。
      float lakePaint = uAutumnLake * smoothstep(6.0, 17.5, uSunAlt) *
        (1.0 - smoothstep(0.06, 0.33, uHaze)) * (0.38 + 0.62 * uSunPass);
      float lx = (uv.x-uPagodaX)*aspect + 0.605;
      float wash = smoothstep(0.03, 1.12, lx) * (1.0-smoothstep(1.18,1.85,lx)*0.38);
      float nearFade = smoothstep(0.29, 0.84, depthT);
      vec3 west = mix(vec3(-6.0,-10.0,-4.0), vec3(0.0,-3.0,-1.4), nearFade);
      vec3 east = mix(vec3(-25.0,-18.0,-4.1), vec3(-1.0,-3.0,-1.5), nearFade);
      vec3 middle = vec3(4.3,3.5,1.25) * smoothstep(.11,.31,depthT) * (1.0-smoothstep(.44,.74,depthT));
      water += (mix(west,east,wash)+middle+vec3(.9,1.25,.25)) * (lakePaint / 255.0);

      // 宽笔的蓝色深浅被更细的横笔打断，漂移和起伏都沿用风带的时间与方向。
      float pool = noise(vec2(lx*7.4-windDrift*.58, depthT*26.0+uTime*.06));
      float grain = noise(vec2(lx*27.0+windDrift*.38,depthT*85.0-uTime*.14));
      float stroke = noise(vec2(lx*51.0-windDrift*.88,depthT*183.0+uTime*.36));
      float brush = (pool-.5)*.029+(grain-.5)*.021+(stroke-.5)*.014;
      water += vec3(1.0,.66,.35)*brush*lakePaint*(1.0-.82*calmK)*(.66+.38*windFac);

      // 细碎的水平水粉笔痕，依附原来的双频长波；无风时和波纹一起收起。
      float fleck = noise(vec2(lx*12.0+windDrift*.38,depthT*342.0+uTime*.36));
      float thread = smoothstep(.73,.965,fleck)*smoothstep(.48,.81,stroke);
      water += vec3(1.0,.84,.51)*(thread*.054+(fleck-.5)*.008)*lakePaint*(1.0-calmK)*min(1.0,windFac*1.3);

      // 2) “风行水上”微风暗纹带（晴天绸缎风影；雨天转为阵风雨势压水面的柔和哑光色差块）
      float gustMacro = fbm(vec2(uv.x * 1.35 * aspect - windDrift * 0.72, perspZ * 3.0 + uTime * 0.05));
      float gustFine = noise(vec2(uv.x * 5.8 * aspect - windDrift * 1.15, perspZ * 17.5 + sin(uv.x * 5.2 + uTime * 0.42) * 0.38));
      float windBand = smoothstep(0.44, 0.78, gustMacro) * smoothstep(0.28, 0.76, gustFine);
      float bandZone = smoothstep(0.03, 0.16, depthT) * (1.0 - smoothstep(0.92, 1.0, depthT) * 0.28);
      vec3 windShadeCol = mix(vec3(0.18, 0.49, 0.78), vec3(0.24, 0.29, 0.45), uDuskWeight * 0.88);
      windShadeCol = mix(windShadeCol, vec3(0.20, 0.27, 0.35), rainAmt * 0.85);
      windShadeCol = mix(windShadeCol, vec3(0.035, 0.075, 0.165), uNight);
      water = mix(water, windShadeCol, windBand * bandZone * mix(1.0, 0.90, lakePaint) * (0.055 + 0.052 * windFac) * (1.0 - rainAmt * 0.32) * (1.0 - calmK * 0.85));

      // 雨天专属：大块概括的阵风雨势压水影 + 符合透视的哑光细密雨澜（彻底打破塑料死平滑感）
      if (rainAmt > 0.01) {
        float squall = smoothstep(0.36, 0.76, fbm(vec2(uv.x * 1.55 * aspect - windDrift * 1.05 + depthT * 0.45, perspZ * 2.2 + uTime * 0.08)));
        vec3 squallCol = mix(vec3(0.20, 0.27, 0.34), vec3(0.04, 0.07, 0.13), uNight);
        water = mix(water, squallCol, squall * rainAmt * (0.11 + 0.05 * depthT) * (1.0 - uNight * 0.45));

        // 透视细密横纹雨澜（近密远柔，无屏幕均匀雪花噪点）
        float rTexA = noise(vec2(uv.x * 26.0 * aspect - windDrift * 0.5, perspZ * 56.0 + uTime * 2.4));
        float rTexB = noise(vec2(uv.x * 38.0 * aspect + windDrift * 0.4, perspZ * 78.0 - uTime * 3.1));
        float rainSheen = (rTexA * 0.58 + rTexB * 0.42 - 0.5) * smoothstep(0.05, 0.55, depthT);
        water += vec3(rainSheen * 0.036 * rainAmt * (1.0 - uNight * 0.65));
      }

      // 3) 晴天局部受光区：开阔外湖 + 苏堤右侧 + 北里湖近水（呼吸式起伏微闪，克制留白绝不铺满白线）
      float clearAmt = (1.0 - uNight * 0.92) * (1.0 - uWetness * 0.85) * (1.0 - lakeHaze * 0.62);
      // 浅色水带是天光的倒影，阴天也有一点；亮点波光是太阳的反光，云厚了就没有
      float sheenAmt = clearAmt * mix(0.35, 1.0, uSunPass);
      float glintAmt = clearAmt * mix(0.05, 1.0, uSunPass) * (1.0 - calmK * 0.6);
      float sunCenter = clamp(uSunPos.x, 0.20, 0.68);
      float mainPatch = 0.28 + 0.72 * exp(-pow((uv.x - sunCenter) * 1.48, 2.0));
      float rightSudiPatch = exp(-pow((uv.x - 0.92) * 3.0, 2.0)) * smoothstep(0.68, 0.06, depthT);
      float beiliNearPatch = smoothstep(0.56, 0.82, depthT) * (1.0 - smoothstep(0.92, 1.0, depthT) * 0.35);
      float lightPatch = clamp(mainPatch + rightSudiPatch * 0.62 + beiliNearPatch * 0.42, 0.0, 1.12);
      float sheenZone = smoothstep(0.02, 0.14, depthT) * (1.0 - smoothstep(0.92, 1.0, depthT) * 0.35);

      // 同色系略浅的浅天青长横水粉带（随波柔缓游走）
      float wideSheen = smoothstep(0.53, 0.82, band1 * 0.68 + band2 * 0.32);
      vec3 paleSheenCol = mix(vec3(0.80, 0.95, 1.0), vec3(1.0, 0.84, 0.68), uDuskWeight * 0.85);
      paleSheenCol = mix(paleSheenCol, vec3(0.54, 0.68, 0.88), uNight);
      water = mix(water, paleSheenCol, wideSheen * sheenZone * lightPatch * sheenAmt * mix(0.145, 0.12, lakePaint));

      // 呼吸式稀疏细水光：双反向横波相乘，让每一丝水光柔和亮起、拉长再融回湖蓝（而非机械平移）
      float waveA = noise(vec2(uv.x * 10.5 * aspect - windDrift * 0.88, perspZ * 36.0 + uTime * 0.36));
      float waveB = noise(vec2(uv.x * 12.0 * aspect + windDrift * 0.44, perspZ * 42.0 - uTime * 0.52));
      float breathGlint = smoothstep(0.56, 0.84, waveA * waveB * 1.55) * smoothstep(0.38, 0.72, band1);
      float nearWaveA = noise(vec2(uv.x * 14.0 * aspect + windDrift * 0.62, perspZ * 50.0 - uTime * 0.44));
      float nearWaveB = noise(vec2(uv.x * 15.5 * aspect - windDrift * 0.48, perspZ * 54.0 + uTime * 0.58));
      float nearGlint = smoothstep(0.58, 0.86, nearWaveA * nearWaveB * 1.55) * (beiliNearPatch * 0.68 + rightSudiPatch * 0.55);
      float glintFade = smoothstep(0.03, 0.14, depthT) * (1.0 - smoothstep(0.94, 1.0, depthT) * 0.35);
      vec3 glintCol = mix(vec3(0.91, 0.98, 1.0), vec3(1.0, 0.88, 0.74), uDuskWeight * 0.85);
      // 让双向波光连续明灭，秋日笔触只调节一成亮度，避免打断水光。
      float cut = smoothstep(.58,.88,stroke) * smoothstep(.40,.75,grain);
      float openWater = smoothstep(1.38,1.7,lx) + .37*beiliNearPatch;
      float glintInk = mix(1.0, .049 + cut * (.39 + openWater * .68), lakePaint * .10);
      water += glintCol * glintInk * (breathGlint + nearGlint) * lightPatch * glintFade * glintAmt * (0.125 + 0.045 * windFac);

      // 柔和底波明暗呼吸（雨天细密雨澜已按透视单独处理，避免屏幕级均匀噪点）
      water += vec3(ripple * (0.018 + 0.010 * windFac) * (1.0 - uNight * 0.65) * (1.0 - rainAmt * 0.45) * (1.0 - calmK * 0.7));

      // 4) 夕阳西照·日漫水粉碎金「波光粼粼」（覆盖完整黄金时刻至落日余晖，冷紫波谷 + 暖琥珀/奶油金箔水平闪动笔触）
      float lowSunArc = smoothstep(-3.4, 0.2, uSunAlt) * (1.0 - smoothstep(7.5, 16.0, uSunAlt));
      float sunsetVis = clamp(max(uDuskWeight * 0.95, lowSunArc * uSunIntensity * 1.15), 0.0, 1.0)
        * (1.0 - uNight * 0.92) * (1.0 - uWetness * 0.82) * (1.0 - lakeHaze * 0.50) * uSunPass;
      if (sunsetVis > 0.01) {
        // 光带中心自然落在外湖开阔水域（宝石山朝西南，避开右侧银杏完全遮挡）
        float corridorX = mix(clamp(uSunPos.x, 0.26, 0.72), 0.50, 0.30);
        float dxSun = (uv.x - corridorX) * aspect;
        float coreW = mix(0.085, 0.30, pow(depthT, 0.85));
        float broadW = mix(0.24, 0.62, depthT);
        float corePath = exp(-(dxSun * dxSun) / (coreW * coreW));
        float broadPath = exp(-(dxSun * dxSun) / (broadW * broadW));
        float shimmerZone = smoothstep(0.015, 0.12, depthT) * (1.0 - smoothstep(0.90, 1.0, depthT) * 0.35);

        // 冷暖碰撞：光带周边的波谷微沉暮紫青灰，把碎金反衬得清透高级
        float troughMask = smoothstep(0.52, 0.24, band1 * 0.65 + band2 * 0.35);
        water = mix(water, vec3(0.24, 0.27, 0.43), troughMask * broadPath * shimmerZone * sunsetVis * 0.18);

        // 第一层：宽扁水粉金箔横笔（近宽远细，两层错速横波相干产生约 1.5–2.2s 温柔明灭）
        float f1a = noise(vec2(uv.x * aspect * 15.5 - windDrift * 0.75, perspZ * 42.0 + uTime * 0.62));
        float f1b = noise(vec2(uv.x * aspect * 19.0 + windDrift * 0.42, perspZ * 48.0 - uTime * 0.84));
        float goldFoil = smoothstep(0.50, 0.76, f1a * f1b * 1.68);

        // 第二层：核心光道内更清亮细腻的奶油金白高光丝（错拍闪烁，真正“粼粼”波光）
        float f2a = noise(vec2(uv.x * aspect * 27.0 + windDrift * 0.55, perspZ * 72.0 - uTime * 1.05));
        float f2b = noise(vec2(uv.x * aspect * 31.0 - windDrift * 0.68, perspZ * 78.0 + uTime * 0.78));
        float sparkTip = smoothstep(0.56, 0.80, f2a * f2b * 1.72);

        // 柔和底光带 + 琥珀金箔 + 奶油金白尖光
        vec3 amberGold = vec3(1.0, 0.70, 0.36);
        vec3 creamGold = vec3(1.0, 0.94, 0.78);
        vec3 shimmer =
          amberGold * (broadPath * 0.085 + corePath * 0.14) +
          amberGold * goldFoil * (0.28 * broadPath + 0.52 * corePath) +
          creamGold * sparkTip * corePath * 0.62;
        water += shimmer * shimmerZone * sunsetVis;
      }

      // 5) 夜晚：雷峰塔与远岸暖金灯柱水面倒影 + 晴朗月夜极轻银蓝月波
      if (uLampGlow > 0.01) {
        float lfDx = abs(uv.x - uPagodaX) * aspect;
        float lfReach = exp(-depthT * 10.2) * smoothstep(0.34, 0.04, depthT);
        float lfRefl = exp(-lfDx * 54.0) * lfReach * (0.66 + 0.34 * sin(perspZ * 12.0 + uTime * 2.4));
        float bankRefl = exp(-depthT * 13.0) * (0.35 + 0.65 * noise(vec2(uv.x * 48.0, uTime * 0.4)));
        water += vec3(1.0, 0.76, 0.40) * (lfRefl * 0.46 + bankRefl * 0.13) * uLampGlow;
      }

      // 倒月：跟着天上的月亮走，亮度随月相（新月没有月光），与天上的月亮同时出现
      float moonLit = moonFraction();
      float nightMoonVis = smoothstep(0.32, 0.88, uNight) * (1.0 - uWetness * 0.85) * (1.0 - clamp(uCloudMid * 0.55 + uCloudLow * 0.75, 0.0, 1.0) * 0.75)
        * uMoonArc.z * smoothstep(0.08, 0.5, moonLit) * mix(0.6, 1.0, moonLit);
      if (nightMoonVis > 0.02) {
        float moonDx = (uv.x - moonPos().x) * aspect;
        float moonW = mix(0.06, 0.18, depthT);
        float moonPath = exp(-(moonDx * moonDx) / (moonW * moonW)) * smoothstep(0.04, 0.22, depthT) * smoothstep(0.88, 0.30, depthT);
        float m1 = noise(vec2(uv.x * aspect * 18.0 - windDrift * 0.5, perspZ * 46.0 + uTime * 0.42));
        float m2 = noise(vec2(uv.x * aspect * 22.0 + windDrift * 0.35, perspZ * 52.0 - uTime * 0.56));
        float moonGlint = smoothstep(0.56, 0.82, m1 * m2 * 1.65);
        water += vec3(0.68, 0.80, 0.96) * moonGlint * moonPath * nightMoonVis * 0.20;
      }

      // 远岸柔和天光水雾过渡（雨天放宽烟雨过渡带，让远湖自然融出“水天一色”而非一条硬白边）
      float mistDecay = mix(10.5, 4.6, rainAmt);
      float shoreMist = exp(-depthT * mistDecay) * (0.07 * mix(0.55, 1.0, smoothstep(0.04, 0.20, uHaze)) + uHaze * 0.50 + rainAmt * 0.14) * (1.0 - uNight * 0.55);
      water = mix(water, horLake, clamp(shoreMist, 0.0, 0.82));

      // 江南烟雨远湖斜向淡雨帘（2–3 道极淡宽幅水汽随风掠过远湖，保留清透感绝不发脏）
      if (rainAmt > 0.01) {
        float slantX = uv.x * aspect * 2.4 + (1.0 - depthT) * 0.55 * sign(uWindDirX + 0.001) - uCurtainDrift;
        float curtain = smoothstep(0.46, 0.84, fbm(vec2(slantX, depthT * 0.75 + 2.3)));
        float farZone = smoothstep(0.76, 0.04, depthT);
        vec3 curtainCol = mix(horLake * 1.04, vec3(0.76, 0.82, 0.88), 0.25) * (1.0 - uNight * 0.68);
        water = mix(water, curtainCol, curtain * farZone * rainAmt * 0.14 * (1.0 - uNight * 0.55));
      }
      col = water;
    } else {
      // === 透视浅灰哑光水泥天台地面（对齐图 1 极柔和砖缝，无硬黑线） ===
      float horizonY = uLakeTop;
      float dy = max(0.012, horizonY - uv.y);
      float wz = 7.4 / dy;
      float wx = (uv.x - 0.5 + uPanOffset * 0.4) * aspect * wz * 0.92;
      float wzNear = 7.4 / max(0.012, horizonY);
      float wzFar = 7.4 / max(0.012, horizonY - uFloorTop);
      float depthF = clamp((wz - wzNear) / max(0.001, wzFar - wzNear), 0.0, 1.0);
      vec2 tileCoord = vec2(wx, wz) * 0.52;
      vec2 cellId = floor(tileCoord);
      vec2 cellUv = fract(tileCoord);

      float blockVar = (hash(cellId) - 0.5) * 0.042;
      float macroTex = (fbm(tileCoord * 0.45 + vec2(3.1, 7.4)) - 0.5) * 0.058;
      float microGrain = (noise(tileCoord * 14.0) - 0.5) * 0.036;
      vec3 concrete = uFloorBase + vec3(blockVar + macroTex + microGrain);

      if (uSnowFloor > 0.01) {
        // 杭州湿雪：砖面保持微潮露砖，薄雪主要集中在靠女儿墙根背风带与零星将化残痕
        float nearWall = smoothstep(0.045, 0.0, max(0.0, uFloorTop - uv.y));
        float snowPatch = smoothstep(0.56, 0.86, fbm(tileCoord * 0.85 + vec2(9.2, 2.4)));
        float snowAmt = clamp(nearWall * 0.52 + snowPatch * 0.28, 0.0, 0.62) * min(1.0, uSnowFloor * 2.0);
        concrete = mix(concrete, vec3(0.92, 0.95, 0.99) * (1.0 - uNight * 0.62), snowAmt);
      }

      float distFade = mix(1.0, 0.52, depthF);
      float seamW = mix(0.020, 0.042, depthF);
      float gx = min(cellUv.x, 1.0 - cellUv.x);
      float gy = min(cellUv.y, 1.0 - cellUv.y);
      float seam = (1.0 - smoothstep(0.0, seamW, min(gx, gy))) * distFade;
      float bevel = (smoothstep(seamW, seamW * 2.2, cellUv.y) * (1.0 - smoothstep(seamW * 2.2, seamW * 3.8, cellUv.y))) * distFade * 0.035;
      concrete = mix(concrete, uFloorShadowCol, seam * 0.30) + vec3(bevel);

      float fresnel = pow(clamp(uv.y / uFloorTop, 0.0, 1.0), 1.9);
      float skyReflT = clamp((uFloorTop - uv.y) / max(uFloorTop, 0.01), 0.0, 1.0);
      vec3 reflSky = mix(uHorizon, uMid, smoothstep(0.0, 0.75, skyReflT));
      reflSky = mix(reflSky, uCloudLit, (uCloudMid * 0.6 + uCloudLow * 0.4) * 0.25 * (1.0 - uNight * 0.6));
      float reflAmt = mix(0.07 + fresnel * 0.18, 0.20 + fresnel * 0.38, uWetness);
      concrete = mix(concrete, reflSky, reflAmt);

      float wallDist = max(0.0, uFloorTop - uv.y);
      float wallAO = exp(-wallDist * 58.0) * (0.24 + uNight * 0.12);
      concrete *= (1.0 - wallAO);

      // 护栏极细立柱的冷蓝斜投影
      float sunSkew = clamp((0.5 - uSunPos.x) * 1.15, -1.5, 1.5);
      float projX = fract((uv.x + wallDist * sunSkew) * 9.0);
      float postBar = 1.0 - smoothstep(0.0, 0.055, abs(projX - 0.5));
      float railShadowFade = smoothstep(0.0, 0.01, wallDist) * exp(-wallDist * 14.0) * uSunIntensity * uSunFront * (1.0 - uWetness * 0.6);
      concrete = mix(concrete, uFloorShadowCol, postBar * railShadowFade * 0.20);

      float sunWarm = smoothstep(0.2, 0.9, uv.x) * uSunIntensity * 0.05;
      concrete += uSunColor * sunWarm;
      col = concrete;
    }

    // 极微 ±0.5 LSB 单色三角抖动，肉眼完全不可见但可防止 8-bit 屏夜空深蓝渐变出现横向色带
    float dither = (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 19.3) - 1.0) * (0.65 / 255.0);
    gl_FragColor = vec4(clamp(col + vec3(dither), 0.0, 1.0), 1.0);
  }
`;

export function createSkyWaterRenderer(canvas) {
  const gl =
    canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" }) ||
    canvas.getContext("webgl", { alpha: false, antialias: false }) ||
    canvas.getContext("experimental-webgl", { alpha: false, antialias: false });

  let program = null;
  let uLoc = {};
  let contextLost = false;

  const UNIFORMS = [
    "uRes", "uTime", "uFloorTop", "uLakeTop", "uAutumnLake", "uZenith", "uMid", "uHorizon",
    "uCloudLit", "uCloudShade", "uFloorBase", "uFloorShadowCol",
    "uSunPos", "uSunColor", "uSunIntensity", "uDuskWeight",
    "uCloudHigh", "uCloudMid", "uCloudLow",
    "uWindSpeed", "uWindDirX", "uNight", "uMoonPhase", "uLampGlow", "uHaze",
    "uWetness", "uSnowFloor", "uLightning", "uMouse", "uPanOffset",
    "uPagodaX", "uSunFront", "uSunAlt",
    "uCloudDrift", "uWaterDrift", "uCurtainDrift", "uSunPass", "uMoonArc",
  ];

  // 风逐帧平滑并累加成移动量：切天气、刷新实时风速时只是渐渐变快变慢，不会整片跳位
  let lastElapsed = null;
  let windNow = null;
  let dirNow = 1;
  let sunPassNow = null;
  const drift = { cloud: 0, water: 0, curtain: 0 };

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn("WebGL shader compile error:", gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function initProgram() {
    if (!gl) return;
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VS_SRC));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS_SRC));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("WebGL program link error:", gl.getProgramInfoLog(program));
      program = null;
      return;
    }
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    uLoc = {};
    UNIFORMS.forEach((n) => {
      uLoc[n] = gl.getUniformLocation(program, n);
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  if (gl) {
    initProgram();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      contextLost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      contextLost = false;
      initProgram();
    });
  }

  return {
    available: Boolean(gl),
    resize(w, h, glDpr) {
      // 上限保护：5K/6K 大屏下将 WebGL 天湖着色器封顶在 ~2560×1440（368 万像素），柔云水波零锯齿且 GPU 功耗砍半
      const rawW = Math.max(1, Math.floor(w * glDpr));
      const rawH = Math.max(1, Math.floor(h * glDpr));
      const maxPixels = 2560 * 1440;
      const scale = rawW * rawH > maxPixels ? Math.sqrt(maxPixels / (rawW * rawH)) : 1;
      canvas.width = Math.max(1, Math.floor(rawW * scale));
      canvas.height = Math.max(1, Math.floor(rawH * scale));
      if (gl && !contextLost) gl.viewport(0, 0, canvas.width, canvas.height);
    },
    render({ elapsed, sky, worldLight, theme, state, sampleOnly = false }) {
      if (!gl || !program || contextLost) return;
      gl.uniform2f(uLoc.uRes, canvas.width, canvas.height);
      gl.uniform1f(uLoc.uTime, elapsed);
      gl.uniform1f(uLoc.uFloorTop, FLOOR_TOP_FRAC);
      gl.uniform1f(uLoc.uLakeTop, LAKE_TOP_FRAC);
      const paint=state.season==="ginkgo" ? worldLight.sunStrength*Math.max(0,1-4*worldLight.weatherMute) : 0;
      gl.uniform1f(uLoc.uAutumnLake,paint);
      gl.uniform3fv(uLoc.uZenith, sky.z);
      gl.uniform3fv(uLoc.uMid, sky.m);
      gl.uniform3fv(uLoc.uHorizon, sky.hor);
      gl.uniform3fv(uLoc.uCloudLit, sky.cl);
      gl.uniform3fv(uLoc.uCloudShade, sky.cs);
      gl.uniform3fv(uLoc.uFloorBase, theme.floorBase);
      gl.uniform3fv(uLoc.uFloorShadowCol, theme.floorShadow);
      gl.uniform2f(uLoc.uSunPos, sky.sunX, sky.sunY);
      gl.uniform3fv(uLoc.uSunColor, sky.sun);
      gl.uniform1f(uLoc.uSunIntensity, sky.sunI);
      gl.uniform1f(uLoc.uDuskWeight, worldLight.duskWeight);
      gl.uniform1f(uLoc.uCloudHigh, state.cloudHigh);
      gl.uniform1f(uLoc.uCloudMid, state.cloudMid);
      gl.uniform1f(uLoc.uCloudLow, state.cloudLow);
      // 云层放过的阳光：云量 35% 以下全晴，80% 以上近乎无直射光
      const c = Math.max(0, Math.min(1, (state.cloudCover - 0.35) / 0.45));
      const sunPassTarget = 1 - c * c * (3 - 2 * c);
      // 图标取色使用静止云层，不能推进或重置主场景的风、水波和云影。
      if (!sampleOnly) {
        const dt = lastElapsed == null ? 0 : Math.max(0, Math.min(0.25, elapsed - lastElapsed));
        lastElapsed = elapsed;
        const dirTarget = (state.windDirX < 0 ? -1 : 1) * Math.max(0.25, Math.abs(state.windDirX));
        if (windNow == null) {
          windNow = state.windSpeed;
          dirNow = dirTarget;
          sunPassNow = sunPassTarget;
        }
        const ease = Math.min(1, dt / 2.5);
        windNow += (state.windSpeed - windNow) * ease;
        dirNow += (dirTarget - dirNow) * ease;
        sunPassNow += (sunPassTarget - sunPassNow) * ease;
        const sgn = dirNow < 0 ? -1 : 1;
        drift.cloud += dt * (0.0085 + windNow * 0.0014) * dirNow;
        drift.water += dt * (0.14 * Math.min(1, windNow / 2) + windNow * 0.036) * dirNow;
        drift.curtain += dt * (0.038 + windNow * 0.005) * sgn;
      }
      gl.uniform1f(uLoc.uWindSpeed, windNow);
      gl.uniform1f(uLoc.uWindDirX, dirNow);
      gl.uniform1f(uLoc.uCloudDrift, sampleOnly ? 0 : drift.cloud);
      gl.uniform1f(uLoc.uWaterDrift, drift.water);
      gl.uniform1f(uLoc.uCurtainDrift, drift.curtain);
      gl.uniform1f(uLoc.uSunPass, sampleOnly ? sunPassTarget : sunPassNow);
      const moon = sky.moon || { progress: 0.75, up: 1, peak: 0.8 };
      gl.uniform3f(uLoc.uMoonArc, moon.progress, moon.peak, moon.up);
      gl.uniform1f(uLoc.uPagodaX, sky.pagodaX);
      gl.uniform1f(uLoc.uSunFront, sky.sunFront);
      gl.uniform1f(uLoc.uSunAlt, sky.altDeg);
      gl.uniform1f(uLoc.uNight, worldLight.night);
      gl.uniform1f(uLoc.uMoonPhase, sky.moonPhase);
      gl.uniform1f(uLoc.uLampGlow, sky.lampGlow);
      gl.uniform1f(uLoc.uHaze, state.haze);
      gl.uniform1f(uLoc.uWetness, worldLight.wetness);
      gl.uniform1f(uLoc.uSnowFloor, worldLight.snowCover);
      gl.uniform1f(uLoc.uLightning, state.lightning);
      gl.uniform2f(uLoc.uMouse, state.mouseX, state.mouseY);
      gl.uniform1f(uLoc.uPanOffset, state.panYawDeg / 90);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
