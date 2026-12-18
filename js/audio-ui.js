// UI 标语自适应、时钟与实况读数、色卡复制、?lab 调试抽屉与 Web Audio 环境声景

import { FLAGS, I18N } from "./config.js";
import { loadPlantAsset } from "./assets.js";
import { rgbToHex } from "./world-light.js";
import { viewOffsetY } from "./viewport.js";
import {
  applyWeatherPreset,
  detectDefaultSeason,
  fetchLiveWeather,
  formatTime,
  getCrowdLevel,
  getLocalRoofHour,
  hourForSunAlt,
  worldState,
} from "./world-state.js";


const DAY_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function initAudioAndUI({ getCam, sampleSky, onStateChange, onCatLeap, onCatRoll, onCatWatch, onTriggerGust, onToggleDiscs, onDrawerOpen }) {
  const heroEl = document.getElementById("hero");
  const liveWeather = document.getElementById("liveWeather");
  const liveCondition = document.getElementById("liveCondition");
  const liveTemperature = document.getElementById("liveTemperature");
  const clockH = document.getElementById("clockH");
  const clockM = document.getElementById("clockM");
  const btnView = document.getElementById("btnView");
  const exitView = document.getElementById("exitView");
  const dateText = document.getElementById("dateText");
  const meteoRest = document.getElementById("meteoRest");
  const statusLabel = document.getElementById("statusLabel");
  const timeSlider = document.getElementById("timeSlider");
  const timeSliderReadout = document.getElementById("timeSliderReadout");
  const envDrawer = document.getElementById("envDrawer");
  const btnToggleDrawer = document.getElementById("btnToggleDrawer");
  const btnLive = document.getElementById("btnLive");
  const btnSound = document.getElementById("btnSound");
  const yarnBallHit = document.getElementById("yarn-ball-hit");

  // 实况与预览共用同一个时钟。
  function tickClock() {
    const hzNow = new Date(Date.now() + 8 * 3600000);
    dateText.textContent = `${DAY_NAMES[hzNow.getUTCDay()]} ${String(hzNow.getUTCDate()).padStart(2, "0")} ${MONTH_NAMES[hzNow.getUTCMonth()]}`;
    const hour = worldState.live ? getLocalRoofHour() : worldState.hour;
    // 只更新数字，切换时间或播放音乐时不重启冒号的呼吸。
    const time = formatTime(hour);
    clockH.textContent = time.slice(0, 2);
    clockM.textContent = time.slice(3);
    timeSliderReadout.textContent = time + (FLAGS.labMode ? ` · SUN ${Math.round(sampleSky().altDeg)}°` : "");
    if (!worldState.scrubbing) timeSlider.value = String(hour);
    timeSlider.setAttribute("aria-valuetext", time);
  }

  let clockTimer = null;
  function scheduleClock() {
    if (document.hidden) {
      clockTimer = null;
      return;
    }
    tickClock();
    clockTimer = setTimeout(scheduleClock, 60000 - (Date.now() % 60000) + 5);
  }
  scheduleClock();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (clockTimer) {
        clearTimeout(clockTimer);
        clockTimer = null;
      }
    } else if (!clockTimer) {
      scheduleClock();
    }
  });

  // === 2. 标语块位置锚定到远山山顶上方 ===
  function placeHero() {
    if (!heroEl) return;
    const cam = getCam();
    const peakY = cam.hillsY + cam.hillsH * 0.56;
    const gap = Math.max(24, cam.h * (cam.w < 641 ? 0.125 : 0.09));
    // 标语是 fixed，按屏幕可视区底边算：画布可能比可视区高（地址栏底下、iPhone 铺满整机时上下都多出一截）
    const peakOnScreen = peakY - viewOffsetY();
    heroEl.style.setProperty("--hero-bottom", `${Math.round((window.innerHeight || cam.h) - peakOnScreen + gap)}px`);
  }

  // 取杭州当天太阳落到地平线上方 3° 的时刻，和唱片切景共用算法。
  let sunsetDay = -1;
  let sunsetHour = 0;
  function presetHour(value) {
    if (value !== "sunset") return Number(value);
    const now = Date.now();
    const day = Math.floor((now + 8 * 3600000) / 86400000);
    if (day !== sunsetDay) {
      sunsetHour = hourForSunAlt(3, now);
      sunsetDay = day;
    }
    return sunsetHour;
  }

  const timeButtons = [...document.querySelectorAll("[data-time]")];
  const matchesTime = (button) => Math.abs(worldState.hour - presetHour(button.dataset.time)) < 0.025;

  // 计算右下角状态胶囊的展示名称（默认 Live；切换时段/天气后显示当前状态）
  function getStatusLabel() {
    const dict = I18N.en;
    if (worldState.live) return dict.live;

    const h = ((worldState.hour % 24) + 24) % 24;
    const preset = timeButtons.find(matchesTime);
    const timePreset = preset ? dict[preset.dataset.i18n] : "";

    const weatherNames = {
      clear: dict.wClear,
      cloudy: dict.wCloudy,
      fog: dict.wFog,
      rain: dict.wRain,
      snow: dict.wSnow,
    };
    const weatherName = weatherNames[worldState.weather] || dict.wClear;
    if (timePreset && worldState.weather === "clear") return timePreset;
    return `${timePreset || formatTime(h)} · ${weatherName}`;
  }

  // 右下角状态胶囊文字纵向空气轻翻（与左下角曲名保持同一动效语法；拖拽时间滑块时静默直出）
  function setStatusLabelText(nextText) {
    if (!statusLabel || statusLabel.textContent === nextText) return;
    statusLabel.textContent = nextText;
    if (worldState.scrubbing) return;
    statusLabel.classList.remove("is-swapping");
    void statusLabel.offsetWidth;
    statusLabel.classList.add("is-swapping");
  }

  // === 3. 同步状态胶囊、护字暗晕与实况行 ===
  function updateStatusUI(glAvailable = true) {
    const sky = sampleSky();
    worldState.currentHex = rgbToHex(sky.m);
    setStatusLabelText(getStatusLabel());
    if (btnToggleDrawer) btnToggleDrawer.classList.toggle("is-manual", !worldState.live);

    // 随天空亮度微调极轻护字晕，保证雾白/亮云下依然清透好读
    const skyLum = sky.m[0] * 0.299 + sky.m[1] * 0.587 + sky.m[2] * 0.114;
    const veilOpacity = Math.max(0.25, Math.min(1.25, (skyLum - 0.18) * 1.45));
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--veil-opacity", veilOpacity.toFixed(2));

    // 标语、实况行、落款与左上角标题全部融入昼/昏/夜场景光照（夜晚收柔为静谧月光银白，告别刺眼纯白）
    const nightW = Math.max(0, Math.min(1, sky.night || 0));
    const alt = sky.altDeg ?? 20;
    const duskW = Math.max(0, Math.min(1, ((alt + 6) / 7))) * (1 - Math.max(0, Math.min(1, (alt - 6) / 9))) * (1 - nightW * 0.65);
    const dayW = Math.max(0, 1 - nightW - duskW * 0.55);
    const wSum = Math.max(0.001, dayW + duskW + nightW);
    const wd = dayW / wSum;
    const wu = duskW / wSum;
    const wn = nightW / wSum;

    // 白天纯云白 (255,255,255) → 黄昏暖暮奶油白 (255,245,234) → 夜晚静谧月光银蓝 (206,219,240)
    const hr = Math.round(255 * wd + 255 * wu + 206 * wn);
    const hg = Math.round(255 * wd + 245 * wu + 219 * wn);
    const hb = Math.round(255 * wd + 234 * wu + 240 * wn);
    rootStyle.setProperty("--hero-rgb", `${hr}, ${hg}, ${hb}`);
    rootStyle.setProperty("--hero-peak", (1.0 - nightW * 0.24).toFixed(2));
    rootStyle.setProperty("--meteo-alpha", (0.88 - nightW * 0.28).toFixed(2));
    rootStyle.setProperty("--mark-alpha", (0.60 - nightW * 0.18).toFixed(2));

    const glowR = Math.round(255 * wd + 255 * wu + 182 * wn);
    const glowG = Math.round(255 * wd + 232 * wu + 208 * wn);
    const glowB = Math.round(255 * wd + 202 * wu + 248 * wn);
    const glowA = (0.34 * wd + 0.38 * wu + 0.30 * wn).toFixed(2);
    rootStyle.setProperty("--hero-glow", `rgba(${glowR}, ${glowG}, ${glowB}, ${glowA})`);

    // 胶囊描边与高光随昼夜变化，展开面板只调整底色与文字。
    rootStyle.setProperty("--ui-pill-border", `rgba(${hr}, ${hg}, ${hb}, ${(0.24 - nightW * 0.13).toFixed(2)})`);
    rootStyle.setProperty("--ui-pill-border-hover", `rgba(${hr}, ${hg}, ${hb}, ${(0.42 - nightW * 0.20).toFixed(2)})`);
    rootStyle.setProperty("--ui-pill-ink", `rgba(${hr}, ${hg}, ${hb}, ${(0.92 - nightW * 0.14).toFixed(2)})`);
    rootStyle.setProperty("--ui-chip-active-border", `rgba(${hr}, ${hg}, ${hb}, ${(0.46 - nightW * 0.25).toFixed(2)})`);
    rootStyle.setProperty("--ui-chip-active-bg", `rgba(${hr}, ${hg}, ${hb}, ${(0.22 - nightW * 0.08).toFixed(2)})`);
    rootStyle.setProperty("--ui-chip-bg", `rgba(${hr}, ${hg}, ${hb}, ${(0.10 - nightW * 0.04).toFixed(2)})`);
    rootStyle.setProperty("--ui-chip-hover-bg", `rgba(${hr}, ${hg}, ${hb}, ${(0.18 - nightW * 0.06).toFixed(2)})`);
    rootStyle.setProperty("--ui-kbd-border", `rgba(${hr}, ${hg}, ${hb}, ${(0.22 - nightW * 0.10).toFixed(2)})`);
    rootStyle.setProperty("--ui-disc-rim", `rgba(${hr}, ${hg}, ${hb}, ${(0.38 - nightW * 0.18).toFixed(2)})`);
    rootStyle.setProperty("--ui-glass-bg", `rgba(14, 24, 42, ${(0.88 + nightW * 0.04).toFixed(2)})`);
    rootStyle.setProperty("--ui-pill-bg", `rgba(14, 24, 42, ${(0.44 + nightW * 0.12).toFixed(2)})`);
    rootStyle.setProperty("--ui-pill-bg-hover", `rgba(14, 24, 42, ${(0.56 + nightW * 0.12).toFixed(2)})`);
    rootStyle.setProperty("--ui-glass-sheen-top", `rgba(${hr}, ${hg}, ${hb}, ${(0.20 - nightW * 0.12).toFixed(2)})`);
    rootStyle.setProperty("--ui-glass-sheen-mid", `rgba(${hr}, ${hg}, ${hb}, ${(0.04 - nightW * 0.02).toFixed(2)})`);
    rootStyle.setProperty("--ui-glass-spec-top", `rgba(${hr}, ${hg}, ${hb}, ${(0.42 - nightW * 0.25).toFixed(2)})`);
    rootStyle.setProperty("--ui-glass-spec-side", `rgba(${hr}, ${hg}, ${hb}, ${(0.16 - nightW * 0.10).toFixed(2)})`);
    // 只压低唱片文字附近的亮度，夜里保留湖面细节。
    rootStyle.setProperty("--shelf-shade", (0.58 - nightW * 0.31).toFixed(2));

    const dict = I18N.en;
    const reading = worldState.live ? worldState.liveReading : null;
    const wStr = dict.weatherMap[reading?.weather ?? worldState.weather] || dict.weatherMap.clear;
    const tempStr = reading ? ` ${reading.temp}°C` : "";
    const synced = !worldState.live || reading !== null;
    liveWeather.hidden = !reading;
    if (reading) {
      liveCondition.textContent = wStr;
      liveTemperature.textContent = `${reading.temp}°C`;
    }
    if (meteoRest) {
      meteoRest.textContent = synced ? `${wStr}${tempStr} · WIND ${(worldState.live && worldState.windSpeedReal != null ? worldState.windSpeedReal : worldState.windSpeed).toFixed(1)} M/S` : "SYNCING";
    }
    tickClock();

    if (!glAvailable) {
      document.body.style.background = `linear-gradient(180deg, ${rgbToHex(sky.z)} 0%, ${rgbToHex(sky.m)} 55%, ${rgbToHex(sky.hor)} 100%)`;
    }
  }

  function syncDrawerChips() {
    if (btnLive) btnLive.classList.toggle("active", worldState.live);
    timeButtons.forEach((b) => {
      b.classList.toggle("active", !worldState.live && matchesTime(b));
    });
    document.querySelectorAll("[data-weather]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-weather") === worldState.weather);
    });
    document.querySelectorAll("[data-season]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-season") === worldState.season);
    });
    document.querySelectorAll("[data-holiday]").forEach((b) => {
      b.classList.toggle("active", (b.getAttribute("data-holiday") === "true") === Boolean(worldState.holiday));
    });
    envDrawer.querySelectorAll(".d-chip:not([id^=btnCat])").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.classList.contains("active")));
    });
    setStatusLabelText(getStatusLabel());
    if (btnToggleDrawer) btnToggleDrawer.classList.toggle("is-manual", !worldState.live);
  }

  function applyLanguage() {
    const dict = I18N.en;
    updateSoundButton();
    if (yarnBallHit) yarnBallHit.setAttribute("aria-label", dict.rollYarn);
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k]) el.textContent = dict[k];
    });
    updateStatusUI();
  }

  // === 4. 双通道 Web Audio 天台真实声景（通道 A：高空微风/阵风联动银杏叶/雨幕+微雨滴/远山鸟鸣；通道 B：独立小猫呼噜与轻喵，播放时自动温柔闪避背景风） ===
  let audioCtx = null;
  let masterComp = null;
  let ambientGain = null;
  let ambientDuckGain = null;
  let headphoneFilter = null;
  let headphoneGain = null;
  let headphoneDucked = false;
  let slotSfxCtx = null;
  let catSfxGain = null;
  let windFilter = null;
  let windGain = null;
  let leafFilter = null;
  let leafGain = null;
  let rainFilter = null;
  let rainGain = null;
  let purrNoiseBuffer = null;
  let meowTimer = null;
  let birdTimer = null;
  let raindropTimer = null;
  let soundOn = false;

  // 独立小猫音效播放时，温柔闪避背景环境声（彻底消除低频互相打架）
  function duckAmbient(durSec = 2.0) {
    if (!audioCtx || !ambientDuckGain || !soundOn) return;
    const now = audioCtx.currentTime;
    ambientDuckGain.gain.cancelScheduledValues(now);
    ambientDuckGain.gain.setTargetAtTime(0.42, now, 0.12);
    ambientDuckGain.gain.setTargetAtTime(1.0, now + Math.max(0.6, durSec - 0.3), 0.45);
  }

  // 戴上 / 摘下耳机的 0.5s 耳罩低通隔音过渡（只柔化外界风声雨声，绝不擅自开启白噪音）
  function setHeadphoneDuck(active) {
    headphoneDucked = Boolean(active);
    if (!audioCtx || !headphoneFilter || !headphoneGain) return;
    const now = audioCtx.currentTime;
    const tau = headphoneDucked ? 0.18 : 0.16;
    headphoneFilter.frequency.cancelScheduledValues(now);
    headphoneGain.gain.cancelScheduledValues(now);
    headphoneFilter.frequency.setTargetAtTime(headphoneDucked ? 680 : 20000, now, tau);
    headphoneGain.gain.setTargetAtTime(headphoneDucked ? 0.24 : 1.0, now, tau);
  }

  // 吸入式 CD 机极轻机械微声（~35ms 柔和滚轮吸入 + 干脆微咬合；即使用户未开白噪音也能独立轻响）
  function playSlotInClick(kind = "in") {
    try {
      let ctx = audioCtx && audioCtx.state === "running" ? audioCtx : null;
      let dest = ctx ? masterComp || ctx.destination : null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!slotSfxCtx) slotSfxCtx = new AC();
        if (slotSfxCtx.state === "suspended") slotSfxCtx.resume().catch(() => {});
        ctx = slotSfxCtx;
        dest = ctx.destination;
      }
      const now = ctx.currentTime;

      if (kind === "eject") {
        // 极轻的退碟滚轮轻滑声（~36ms）
        const dur = 0.036;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          const t = i / data.length;
          data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.16;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1400, now);
        bp.frequency.exponentialRampToValueAtTime(720, now + dur);
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.055, now);
        noise.connect(bp);
        bp.connect(g);
        g.connect(dest);
        noise.start(now);
        return;
      }

      // 1) 柔和吸入摩擦（~48ms 极轻低频滚轮气声）
      const slideDur = 0.048;
      const slideBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * slideDur), ctx.sampleRate);
      const slideData = slideBuf.getChannelData(0);
      for (let i = 0; i < slideData.length; i++) {
        const t = i / slideData.length;
        slideData[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.22;
      }
      const slideSrc = ctx.createBufferSource();
      slideSrc.buffer = slideBuf;
      const slideBp = ctx.createBiquadFilter();
      slideBp.type = "bandpass";
      slideBp.frequency.setValueAtTime(620, now);
      slideBp.frequency.exponentialRampToValueAtTime(1280, now + slideDur);
      slideBp.Q.value = 1.3;
      const slideGain = ctx.createGain();
      slideGain.gain.setValueAtTime(0.065, now);
      slideSrc.connect(slideBp);
      slideBp.connect(slideGain);
      slideGain.connect(dest);
      slideSrc.start(now);

      // 2) 落槽轻咬合（28ms 干脆柔和 tik，不刺耳）
      const clickAt = now + 0.032;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(310, clickAt);
      osc.frequency.exponentialRampToValueAtTime(118, clickAt + 0.028);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.0001, clickAt);
      oscGain.gain.linearRampToValueAtTime(0.075, clickAt + 0.003);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, clickAt + 0.03);
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(clickAt);
      osc.stop(clickAt + 0.035);
    } catch {}
  }

  function updateSoundButton(status = btnSound?.dataset.bgmState || "waiting") {
    if (!btnSound) return;
    btnSound.dataset.bgmState = status;
    btnSound.setAttribute("aria-pressed", String(status === "playing"));
    btnSound.title = status === "playing" ? I18N.en.soundOn : I18N.en.soundOff;
  }

  // 生成无接缝双声道自然粉红/褐红混合噪声缓冲（8 秒循环，首尾 0.5 秒等功率交叉淡化，彻底告别 3 秒循环节拍感）
  function createSeamlessStereoNoise(ctx, seconds = 8) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const fade = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(len + fade);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.18) * 0.065;
      }
      const out = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fade) {
          const t = i / fade;
          const a = Math.sin(t * Math.PI * 0.5);
          const b = Math.cos(t * Math.PI * 0.5);
          out[i] = raw[i] * a + raw[len + i] * b;
        } else {
          out[i] = raw[i];
        }
      }
    }
    return buf;
  }

  // 抚摸小猫时的柔和低沉呼噜声（独立 catSfxGain 通道 + 触发背景微风闪避；若尚未开声音则主动全打开！）
  function playCatPurr(kind = "nuzzle") {
    if (!soundOn) {
      ensureAudioStarted().then((ok) => {
        if (ok) playCatPurr(kind);
      });
      return;
    }
    if (!audioCtx || audioCtx.state !== "running" || !catSfxGain) return;
    try {
      const now = audioCtx.currentTime;
      const breathDur = kind === "soft" ? 2.0 : 2.1;
      const cycles = kind === "roll" ? 2 : 1;
      const totalDur = cycles * breathDur + 0.35;
      duckAmbient(totalDur);

      // 1) 主声源：纯无音高低频自然粉红噪声（绝不使用锯齿/三角振荡器，彻底消灭电子音高感）
      if (!purrNoiseBuffer) {
        purrNoiseBuffer = createSeamlessStereoNoise(audioCtx, 3);
      }
      const noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = purrNoiseBuffer;
      noiseSrc.loop = true;

      // 2) 双级串联极低 Q（0.65）柔和低通滤波（24dB/oct 平滑滚降，彻底零共振振铃、零管道回音）
      const lp1 = audioCtx.createBiquadFilter();
      lp1.type = "lowpass";
      lp1.frequency.setValueAtTime(145, now);
      lp1.Q.setValueAtTime(0.65, now);

      const lp2 = audioCtx.createBiquadFilter();
      lp2.type = "lowpass";
      lp2.frequency.setValueAtTime(185, now);
      lp2.Q.setValueAtTime(0.65, now);

      // 极轻柔的 240Hz 气流气声分支（低 Q=0.8，让笔记本小喇叭也能听出毛茸茸颗粒而不刺耳）
      const airFilter = audioCtx.createBiquadFilter();
      airFilter.type = "bandpass";
      airFilter.frequency.setValueAtTime(240, now);
      airFilter.Q.setValueAtTime(0.8, now);
      const airGain = audioCtx.createGain();
      airGain.gain.setValueAtTime(0.18, now);

      // 3) 23.5Hz 柔和气流振幅调制（带极慢有机微漂移，把低沉气流切成柔软的呼噜颗粒）
      const purrAmGain = audioCtx.createGain();
      purrAmGain.gain.setValueAtTime(0.58, now);
      const purrLfo = audioCtx.createOscillator();
      purrLfo.type = "sine";
      purrLfo.frequency.setValueAtTime(kind === "soft" ? 22.5 : 23.8, now);
      const purrLfoDepth = audioCtx.createGain();
      purrLfoDepth.gain.setValueAtTime(0.42, now);

      const driftLfo = audioCtx.createOscillator();
      driftLfo.type = "sine";
      driftLfo.frequency.setValueAtTime(0.32, now);
      const driftDepth = audioCtx.createGain();
      driftDepth.gain.setValueAtTime(1.4, now);
      driftLfo.connect(driftDepth);
      driftDepth.connect(purrLfo.frequency);

      purrLfo.connect(purrLfoDepth);
      purrLfoDepth.connect(purrAmGain.gain);

      // 4) 缓慢舒展的 2.0–2.1s 呼吸包络（吸气低沉略闷 → 呼气温润饱满）
      const envGain = audioCtx.createGain();
      const peak = kind === "soft" ? 0.44 : kind === "roll" ? 0.58 : 0.50;
      envGain.gain.setValueAtTime(0.0001, now);

      for (let c = 0; c < cycles; c++) {
        const t0 = now + c * breathDur;
        // 慢吸气（约 0.95s，略轻略闷）
        lp1.frequency.setValueAtTime(125, t0);
        lp1.frequency.linearRampToValueAtTime(145, t0 + breathDur * 0.28);
        lp1.frequency.linearRampToValueAtTime(120, t0 + breathDur * 0.46);

        envGain.gain.linearRampToValueAtTime(peak * 0.68, t0 + breathDur * 0.26);
        envGain.gain.linearRampToValueAtTime(peak * 0.28, t0 + breathDur * 0.46);

        // 慢呼气（约 1.1s，温润饱满、缓缓收尾）
        lp1.frequency.linearRampToValueAtTime(168, t0 + breathDur * 0.72);
        lp1.frequency.linearRampToValueAtTime(125, t0 + breathDur * 0.96);

        envGain.gain.linearRampToValueAtTime(peak, t0 + breathDur * 0.70);
        envGain.gain.linearRampToValueAtTime(c === cycles - 1 ? 0.0001 : peak * 0.18, t0 + breathDur);
      }

      const mainMix = audioCtx.createGain();
      mainMix.gain.value = 1.0;

      noiseSrc.connect(lp1);
      lp1.connect(lp2);
      lp2.connect(mainMix);

      noiseSrc.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(mainMix);

      mainMix.connect(purrAmGain);
      purrAmGain.connect(envGain);
      envGain.connect(catSfxGain);

      noiseSrc.start(now);
      purrLfo.start(now);
      driftLfo.start(now);
      noiseSrc.stop(now + totalDur);
      purrLfo.stop(now + totalDur);
      driftLfo.stop(now + totalDur);
    } catch {}
  }

  // 天台独立通道偶发轻柔小猫“喵呜～”（双共振峰元音滑音，同时轻度闪避背景风）
  function playCatMeow() {
    if (!soundOn || !audioCtx || audioCtx.state !== "running" || document.hidden || !catSfxGain) return;
    try {
      const now = audioCtx.currentTime;
      const dur = 0.46 + Math.random() * 0.16;
      duckAmbient(dur + 0.35);
      const startF = 510 + Math.random() * 55;
      const peakF = startF * (1.28 + Math.random() * 0.12);
      const endF = startF * (0.82 + Math.random() * 0.08);

      const src = audioCtx.createOscillator();
      src.type = "sawtooth";
      src.frequency.setValueAtTime(startF, now);
      src.frequency.exponentialRampToValueAtTime(peakF, now + dur * 0.34);
      src.frequency.exponentialRampToValueAtTime(endF, now + dur);

      const vib = audioCtx.createOscillator();
      vib.frequency.value = 5.2;
      const vibG = audioCtx.createGain();
      vibG.gain.value = 10;
      vib.connect(vibG);
      vibG.connect(src.frequency);

      const f1 = audioCtx.createBiquadFilter();
      f1.type = "bandpass";
      f1.frequency.setValueAtTime(680, now);
      f1.frequency.exponentialRampToValueAtTime(980, now + dur * 0.36);
      f1.frequency.exponentialRampToValueAtTime(540, now + dur);
      f1.Q.value = 3.2;

      const f2 = audioCtx.createBiquadFilter();
      f2.type = "bandpass";
      f2.frequency.setValueAtTime(1450, now);
      f2.frequency.exponentialRampToValueAtTime(1950, now + dur * 0.38);
      f2.frequency.exponentialRampToValueAtTime(1120, now + dur);
      f2.Q.value = 4.2;

      const softLP = audioCtx.createBiquadFilter();
      softLP.type = "lowpass";
      softLP.frequency.value = 2100;

      const env = audioCtx.createGain();
      const peak = 0.055 + Math.random() * 0.015;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + dur * 0.22);
      env.gain.linearRampToValueAtTime(peak * 0.78, now + dur * 0.62);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const g1 = audioCtx.createGain();
      const g2 = audioCtx.createGain();
      g1.gain.value = 0.85;
      g2.gain.value = 0.35;

      src.connect(f1);
      src.connect(f2);
      f1.connect(g1);
      f2.connect(g2);
      g1.connect(softLP);
      g2.connect(softLP);
      softLP.connect(env);
      env.connect(catSfxGain);

      src.start(now);
      vib.start(now);
      src.stop(now + dur + 0.04);
      vib.stop(now + dur + 0.04);
    } catch {}
  }

  // 白天晴/多云偶发的遥远宝石山林间雀鸟清啼（2–3 声极轻柔短促滑音，打破白噪单调感）
  function playDistantBird() {
    if (!soundOn || !audioCtx || audioCtx.state !== "running" || document.hidden || !ambientGain) return;
    if (worldState.weather === "rain" || worldState.weather === "snow") return;
    if (worldState.hour < 6.0 || worldState.hour > 18.6) return;
    try {
      const now = audioCtx.currentTime;
      const notes = Math.random() < 0.55 ? 2 : 3;
      const basePitch = 2850 + Math.random() * 900;
      const panner = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = (Math.random() - 0.5) * 1.1;
        panner.connect(ambientGain);
      }
      const dest = panner || ambientGain;

      for (let i = 0; i < notes; i++) {
        const t0 = now + i * (0.14 + Math.random() * 0.07);
        const dur = 0.075 + Math.random() * 0.04;
        const osc = audioCtx.createOscillator();
        osc.type = "sine";
        const fStart = basePitch * (0.94 + Math.random() * 0.14);
        const fEnd = fStart * (i === notes - 1 ? 0.84 : 1.16);
        osc.frequency.setValueAtTime(fStart, t0);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

        const g = audioCtx.createGain();
        const peak = 0.011 + Math.random() * 0.007;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + dur * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(g);
        g.connect(dest);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    } catch {}
  }

  // 雨天近景随机微雨滴粒子（水洼/金属护栏/猫屋铁皮顶的极细微 15ms 滴答气泡感）
  function triggerRaindrop() {
    if (!soundOn || !audioCtx || audioCtx.state !== "running" || document.hidden || !ambientGain) return;
    if (worldState.weather !== "rain") return;
    if (Math.random() > 0.42) return;
    try {
      const now = audioCtx.currentTime;
      const dur = 0.014 + Math.random() * 0.012;
      const f0 = 950 + Math.random() * 1450;
      const osc = audioCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.56, now + dur);

      const g = audioCtx.createGain();
      const peak = 0.006 + Math.random() * 0.008;
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      if (audioCtx.createStereoPanner) {
        const pan = audioCtx.createStereoPanner();
        pan.pan.value = (Math.random() - 0.5) * 1.3;
        osc.connect(g);
        g.connect(pan);
        pan.connect(ambientGain);
      } else {
        osc.connect(g);
        g.connect(ambientGain);
      }
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch {}
  }

  function stopAmbientSchedulers() {
    if (meowTimer) { clearTimeout(meowTimer); meowTimer = null; }
    if (birdTimer) { clearTimeout(birdTimer); birdTimer = null; }
    if (raindropTimer) { clearInterval(raindropTimer); raindropTimer = null; }
  }

  function scheduleAmbientMeow(firstDelay = false) {
    if (meowTimer) { clearTimeout(meowTimer); meowTimer = null; }
    if (!soundOn) return;
    const quiet = worldState.weather === "rain" || worldState.hour >= 22 || worldState.hour < 6;
    const ms = firstDelay
      ? (10 + Math.random() * 6) * 1000
      : (quiet ? 48 + Math.random() * 34 : 30 + Math.random() * 24) * 1000;
    meowTimer = setTimeout(() => {
      if (!soundOn) return;
      playCatMeow();
      scheduleAmbientMeow(false);
    }, ms);
  }

  function scheduleDistantBird(firstDelay = false) {
    if (birdTimer) { clearTimeout(birdTimer); birdTimer = null; }
    if (!soundOn) return;
    const ms = firstDelay
      ? (4 + Math.random() * 5) * 1000
      : (16 + Math.random() * 20) * 1000;
    birdTimer = setTimeout(() => {
      if (!soundOn) return;
      playDistantBird();
      scheduleDistantBird(false);
    }, ms);
  }

  function ensureRaindropTicker() {
    if (raindropTimer) { clearInterval(raindropTimer); raindropTimer = null; }
    if (soundOn && worldState.weather === "rain") {
      raindropTimer = setInterval(triggerRaindrop, 65);
    }
  }

  function updateAudioMood() {
    if (!audioCtx || !ambientGain || !soundOn) return;
    const now = audioCtx.currentTime;
    const isRain = worldState.weather === "rain";
    const isSnow = worldState.weather === "snow";
    const windSpd = Math.max(0.5, Math.min(12, worldState.windSpeed || 2.5));
    const windK = Math.min(1.4, 0.52 + windSpd * 0.10);

    // 1) 高空微风底噪（雪天吸声效应压到极静谧 175Hz；晴天温润柔和不抢小猫低频）
    windFilter?.frequency.setTargetAtTime(isSnow ? 175 : 210 + windSpd * 18, now, 0.6);
    windGain?.gain.setTargetAtTime((isSnow ? 0.065 : isRain ? 0.085 : 0.105) * windK, now, 0.6);

    // 2) 银杏树叶高频沙沙（3.6kHz 真实干叶摩擦频段，随风速调节，下雪天静默吸声）
    leafFilter?.frequency.setTargetAtTime(3400 + windSpd * 110, now, 0.6);
    leafGain?.gain.setTargetAtTime((isRain ? 0.014 : isSnow ? 0.004 : 0.032) * windK, now, 0.6);

    // 3) 江南雨幕底层（仅雨天柔和渐入，叠加随机微雨滴粒子）
    rainFilter?.frequency.setTargetAtTime(1280 + windSpd * 45, now, 0.5);
    rainGain?.gain.setTargetAtTime(isRain ? 0.14 : 0.0001, now, 0.5);

    ambientGain.gain.setTargetAtTime(1.0, now, 0.4);
    ensureRaindropTicker();
  }

  // 统一启动双通道音频引擎（供右上角音量按钮与“点击小猫主动全打开”共用）
  async function ensureAudioStarted() {
    if (soundOn && audioCtx && audioCtx.state === "running") return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    updateSoundButton("loading");
    try {
      if (!audioCtx) {
        audioCtx = new AC();
        const stereoNoise = createSeamlessStereoNoise(audioCtx, 8);
        const src = audioCtx.createBufferSource();
        src.buffer = stereoNoise;
        src.loop = true;

        // 末端轻压限：自然粘合四层声景与小猫互动声，永不破音
        masterComp = audioCtx.createDynamicsCompressor();
        masterComp.threshold.value = -16;
        masterComp.knee.value = 18;
        masterComp.ratio.value = 3;
        masterComp.attack.value = 0.015;
        masterComp.release.value = 0.25;
        masterComp.connect(audioCtx.destination);

        // 通道 A：天台环境声景（带独立闪避节点 + 听歌时的耳罩低通隔音节点）
        ambientDuckGain = audioCtx.createGain();
        ambientDuckGain.gain.value = 1.0;
        headphoneFilter = audioCtx.createBiquadFilter();
        headphoneFilter.type = "lowpass";
        headphoneFilter.frequency.value = headphoneDucked ? 680 : 20000;
        headphoneFilter.Q.value = 0.7;
        headphoneGain = audioCtx.createGain();
        headphoneGain.gain.value = headphoneDucked ? 0.24 : 1.0;
        ambientGain = audioCtx.createGain();
        ambientGain.gain.value = 0.0001;
        ambientGain.connect(ambientDuckGain);
        ambientDuckGain.connect(headphoneFilter);
        headphoneFilter.connect(headphoneGain);
        headphoneGain.connect(masterComp);

        // 通道 B：小猫独立互动声（完全不走环境滤波，零干扰）
        catSfxGain = audioCtx.createGain();
        catSfxGain.gain.value = 1.0;
        catSfxGain.connect(masterComp);

        // 1) 高空微风底噪：双异步 LFO（12s 大阵风 + 4.3s 微扰），呈现真实自然风息
        windFilter = audioCtx.createBiquadFilter();
        windFilter.type = "lowpass";
        windFilter.frequency.value = 230;
        windFilter.Q.value = 0.7;
        windGain = audioCtx.createGain();
        windGain.gain.value = 0.10;

        const gustLfo = audioCtx.createOscillator();
        gustLfo.type = "sine";
        gustLfo.frequency.value = 0.085;
        const gustWindDepth = audioCtx.createGain();
        gustWindDepth.gain.value = 75;
        gustLfo.connect(gustWindDepth);
        gustWindDepth.connect(windFilter.frequency);

        const turbLfo = audioCtx.createOscillator();
        turbLfo.type = "sine";
        turbLfo.frequency.value = 0.23;
        const turbDepth = audioCtx.createGain();
        turbDepth.gain.value = 26;
        turbLfo.connect(turbDepth);
        turbDepth.connect(windFilter.frequency);

        gustLfo.start();
        turbLfo.start();

        src.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(ambientGain);

        // 2) 银杏树叶高频沙沙（3.6kHz 干燥叶片频段，与大阵风 LFO 联动：风来叶响、风过叶静）
        leafFilter = audioCtx.createBiquadFilter();
        leafFilter.type = "bandpass";
        leafFilter.frequency.value = 3600;
        leafFilter.Q.value = 1.6;
        leafGain = audioCtx.createGain();
        leafGain.gain.value = 0.03;

        const gustLeafDepth = audioCtx.createGain();
        gustLeafDepth.gain.value = 0.018;
        gustLfo.connect(gustLeafDepth);
        gustLeafDepth.connect(leafGain.gain);

        src.connect(leafFilter);
        leafFilter.connect(leafGain);
        leafGain.connect(ambientGain);

        // 3) 江南烟雨远景雨幕（仅雨天渐入，叠加随机微雨滴粒子）
        rainFilter = audioCtx.createBiquadFilter();
        rainFilter.type = "lowpass";
        rainFilter.frequency.value = 1350;
        rainFilter.Q.value = 0.65;
        rainGain = audioCtx.createGain();
        rainGain.gain.value = 0.0001;

        src.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(ambientGain);

        src.start();
      }
      if (audioCtx.state !== "running") await audioCtx.resume();
      soundOn = audioCtx.state === "running";
      updateSoundButton(soundOn ? "playing" : "waiting");
      if (soundOn) {
        updateAudioMood();
        scheduleDistantBird(true);
        scheduleAmbientMeow(true);
      }
      return soundOn;
    } catch {
      soundOn = false;
      updateSoundButton("waiting");
      return false;
    }
  }

  if (btnSound) {
    btnSound.addEventListener("click", async () => {
      if (btnSound.dataset.bgmState === "loading") return;
      if (soundOn) {
        soundOn = false;
        stopAmbientSchedulers();
        updateSoundButton("off");
        ambientGain?.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.35);
        return;
      }
      await ensureAudioStarted();
    });
  }

  // === 5. 右下角状态胶囊、氛围抽屉与快捷键 ===
  function setDrawerOpen(open) {
    if (open) {
      onDrawerOpen?.();
      syncDrawerChips();
      updateStatusUI();
    } else if (envDrawer.contains(document.activeElement)) {
      btnToggleDrawer.focus({ preventScroll: true });
    }
    envDrawer.inert = !open;
    envDrawer.classList.toggle("open", open);
    document.body.classList.toggle("drawer-open", open);
    if (open && document.documentElement.classList.contains("kbd-nav")) {
      const selected = worldState.live ? btnLive : timeButtons.find(matchesTime);
      (selected || btnLive).focus({ preventScroll: true });
    }
    btnToggleDrawer?.classList.toggle("open", open);
    btnToggleDrawer?.setAttribute("aria-expanded", String(open));
  }

  // 仅隐藏界面，时间、环境声、音乐和场景动画继续运行。退出用独立按钮，避免误点猫或控件。
  const viewLayers = document.querySelectorAll(".stage-ui, .corner-lab, .corner-disc, #floor-interact");
  function setViewOnly(enabled) {
    if (enabled) {
      onDrawerOpen?.();
      setDrawerOpen(false);
    }
    document.body.classList.toggle("view-only", enabled);
    viewLayers.forEach((layer) => { layer.inert = enabled; });
    exitView.hidden = !enabled;
    (enabled ? exitView : btnToggleDrawer).focus({ preventScroll: true });
  }
  btnView.addEventListener("click", () => setViewOnly(true));
  exitView.addEventListener("click", () => setViewOnly(false));

  btnToggleDrawer?.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = !envDrawer?.classList.contains("open");
    setDrawerOpen(willOpen);
  });

  document.addEventListener("click", (e) => {
    const corner = document.getElementById("cornerLab");
    if (corner && !corner.contains(e.target)) {
      setDrawerOpen(false);
    }
  });

  btnLive?.addEventListener("click", () => {
    worldState.live = true;
    worldState.hour = getLocalRoofHour();
    worldState.season = detectDefaultSeason();
    worldState.crowd = getCrowdLevel();
    worldState.holiday = worldState.crowd > 0;
    loadPlantAsset(worldState.season, onStateChange);
    fetchLiveWeather(() => {
      syncDrawerChips();
      updateStatusUI();
      updateAudioMood();
      onStateChange?.();
    });
    syncDrawerChips();
    updateStatusUI();
    updateAudioMood();
    onStateChange?.();
  });

  timeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      worldState.live = false;
      worldState.hour = presetHour(btn.dataset.time);
      syncDrawerChips();
      updateStatusUI();
      onStateChange?.();
    });
  });

  let scrubTimer = null;
  timeSlider?.addEventListener("input", () => {
    worldState.live = false;
    worldState.scrubbing = true;
    worldState.hour = parseFloat(timeSlider.value);
    syncDrawerChips();
    updateStatusUI();
    onStateChange?.();
    if (scrubTimer) clearTimeout(scrubTimer);
    scrubTimer = setTimeout(() => {
      worldState.scrubbing = false;
      scrubTimer = null;
      onStateChange?.();
    }, 60);
  });
  timeSlider?.addEventListener("change", () => {
    if (scrubTimer) {
      clearTimeout(scrubTimer);
      scrubTimer = null;
    }
    worldState.scrubbing = false;
    onStateChange?.();
  });

  document.querySelectorAll("[data-weather]").forEach((btn) => {
    btn.addEventListener("click", () => {
      worldState.live = false;
      applyWeatherPreset(btn.getAttribute("data-weather"));
      syncDrawerChips();
      updateStatusUI();
      updateAudioMood();
      onStateChange?.();
    });
  });

  document.querySelectorAll("[data-season]").forEach((btn) => {
    btn.addEventListener("click", () => {
      worldState.season = btn.getAttribute("data-season");
      loadPlantAsset(worldState.season, onStateChange);
      syncDrawerChips();
      updateStatusUI();
      onStateChange?.();
    });
  });

  document.querySelectorAll("[data-holiday]").forEach((btn) => {
    btn.addEventListener("click", () => {
      worldState.holiday = btn.getAttribute("data-holiday") === "true";
      // 手动切换只有两档：日常 = 工作日，节假日 = 按黄金周的热闹程度演示；回到“实时”再按日历自动判断
      worldState.crowd = worldState.holiday ? 3 : 0;
      syncDrawerChips();
      updateStatusUI();
      onStateChange?.();
    });
  });

  document.getElementById("btnCatLeap")?.addEventListener("click", () => onCatLeap?.());
  document.getElementById("btnCatRoll")?.addEventListener("click", () => onCatRoll?.());
  document.getElementById("btnCatWatch")?.addEventListener("click", () => onCatWatch?.());

  window.addEventListener("keydown", (e) => {
    const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat;
    if (plainKey && !FLAGS.plateMode && e.key.toLowerCase() === "h" && !e.target?.matches?.("textarea, input:not([type=range])")) {
      setViewOnly(exitView.hidden);
      return;
    }
    if (!exitView.hidden) {
      if (e.key === "Escape") setViewOnly(false);
      return;
    }
    if (e.key === "Escape") {
      setDrawerOpen(false);
    }
    const typing = /INPUT|TEXTAREA/.test(e.target?.tagName || "");
    if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === "c" || e.key === "C") {
        setDrawerOpen(!envDrawer?.classList.contains("open"));
      } else if (e.key === "d" || e.key === "D") {
        onToggleDiscs?.();
      } else if (e.key === "a" || e.key === "A") {
        // 快捷键 A：一键切到晴天早上 10:00
        worldState.live = false;
        worldState.hour = 10;
        applyWeatherPreset("clear");
        syncDrawerChips();
        updateStatusUI();
        updateAudioMood();
        onStateChange?.();
      } else if (e.key === "n" || e.key === "N") {
        // 快捷键 N：切换黑夜
        worldState.live = false;
        worldState.hour = 20.6;
        syncDrawerChips();
        updateStatusUI();
        updateAudioMood();
        onStateChange?.();
      } else if (e.key === "r" || e.key === "R") {
        // 快捷键 R：切换下雨
        worldState.live = false;
        applyWeatherPreset("rain");
        syncDrawerChips();
        updateStatusUI();
        updateAudioMood();
        onStateChange?.();
      } else if (e.key === "s" || e.key === "S") {
        // 快捷键 S：切换下雪
        worldState.live = false;
        applyWeatherPreset("snow");
        syncDrawerChips();
        updateStatusUI();
        updateAudioMood();
        onStateChange?.();
      }
    }
    if (e.shiftKey && (e.key === "G" || e.key === "g") && !typing) {
      onTriggerGust?.();
    }
  });

  return {
    placeHero,
    updateStatusUI,
    syncDrawerChips,
    applyLanguage,
    updateAudioMood,
    playCatPurr,
    setHeadphoneDuck,
    playSlotInClick,
    setDrawerOpen,
  };
}
