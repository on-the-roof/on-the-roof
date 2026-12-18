// 世界真相层：实时杭州天文（太阳高度角/方位角/月相）、Open-Meteo 气象实况与降级兜底、全站唯一共享状态

import { CLEAR_WEATHER, FLAGS, ROOF_LAT, ROOF_LON } from "./config.js";

export function detectDefaultSeason() {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 4) return "sakura";
  if (m >= 5 && m <= 6) return "hydrangea";
  if (m >= 7 && m <= 9) return "plane";
  return "ginkgo";
}

export function isWeekendNow() {
  return getCrowdLevel() > 0;
}

// 法定节假日与调休（按国务院办公厅每年 11 月前后发布的次年安排；每年需补一行，未登记的年份退回只认周末）
// off：放假区间，work：调休上班日，golden：黄金周（湖上最热闹）。日期写成 月*100+日
const CN_HOLIDAYS = {
  2026: {
    off: [[101, 103], [215, 223], [404, 406], [501, 505], [619, 621], [925, 927], [1001, 1007]],
    work: [104, 214, 228, 509, 920, 1010],
    golden: [[215, 223], [501, 505], [1001, 1007]],
  },
  2027: {
    off: [[101, 103], [205, 213], [403, 405], [501, 505], [609, 609], [915, 915], [1001, 1007]],
    work: [131, 214, 508, 926, 1009],
    golden: [[205, 213], [501, 505], [1001, 1007]],
  },
};

export function hzDateParts(ms = Date.now()) {
  const d = new Date(ms + 8 * 3600000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), dow: d.getUTCDay() };
}

// 客流档：0 工作日（含调休上班）/ 1 周末 / 2 小长假 / 3 春节、五一、国庆黄金周
export function getCrowdLevel(ms = Date.now()) {
  const p = hzDateParts(ms);
  const key = p.month * 100 + p.day;
  const cal = CN_HOLIDAYS[p.year];
  const inRange = (list) => list.some(([a, b]) => key >= a && key <= b);
  if (cal) {
    if (inRange(cal.golden)) return 3;
    if (cal.work.includes(key)) return 0;
    if (inRange(cal.off)) return 2;
  }
  return p.dow === 0 || p.dow === 6 ? 1 : 0;
}

export function getLocalRoofHour() {
  const hz = new Date(Date.now() + 8 * 3600000);
  return hz.getUTCHours() + hz.getUTCMinutes() / 60;
}

export function formatTime(h) {
  // 避免浮点误差把整分显示为上一分钟。
  const minutes = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-7);
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

// 简化版天文太阳位置公式（精度 ~0.2°）：返回高度角 alt（度）与方位角 az（正北顺时针 0–360°）
export function solarPosition(ms, lat = ROOF_LAT, lon = ROOF_LON) {
  const R = Math.PI / 180;
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * R;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = (gmst * 15 + lon) * R - ra;
  const la = lat * R;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(ha), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.cos(ha) * Math.sin(la));
  return { alt: alt / R, az: ((az / R) + 360) % 360 };
}

// 下午太阳高度 → 当天钟点（二分；太阳一整天都够不到这个高度时取最接近的端点）
export function hourForSunAlt(targetDeg, ms = Date.now()) {
  const { year, month, day } = hzDateParts(ms);
  const day0 = Date.UTC(year, month - 1, day);
  const altAt = (h) => solarPosition(day0 + (h - 8) * 3600000).alt;
  let lo = 12;
  let hi = 20;
  if (altAt(lo) < targetDeg) return lo;
  if (altAt(hi) > targetDeg) return hi;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (altAt(mid) > targetDeg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function computeMoonPhase(nowMs = Date.now()) {
  const knownNewMoon = Date.UTC(2026, 0, 18, 19, 52, 0);
  const synodic = 29.53058867 * 86400000;
  return ((((nowMs - knownNewMoon) % synodic) + synodic) % synodic) / synodic;
}

// 月亮在天上的“弧线进度”：用真实月相推出月亮的赤经赤纬，再算它此刻走到了升起→落下这段弧的哪里。
// 镜头朝西南，真实方位常在画面外；这里借景处理：只要月亮在地平线上，就沿画面内一条弧从左（东升）走到右（西落）。
export function moonArc(ms, lat = ROOF_LAT, lon = ROOF_LON) {
  const R = Math.PI / 180;
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * R;
  const q = 280.459 + 0.98564736 * d;
  const sunL = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const lm = sunL + computeMoonPhase(ms) * 2 * Math.PI;
  const e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(lm), Math.cos(lm));
  const dec = Math.asin(Math.sin(e) * Math.sin(lm));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  let ha = (gmst * 15 + lon) * R - ra;
  ha = Math.atan2(Math.sin(ha), Math.cos(ha));
  const h0 = Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat * R) * Math.tan(dec))));
  const edge = Math.min(ha + h0, h0 - ha); // 距升起或落下还有多远（弧度）
  return {
    progress: Math.max(0, Math.min(1, (ha + h0) / (2 * h0))),
    up: edge <= 0 ? 0 : Math.min(1, edge / 0.15),
    peak: Math.max(0.35, Math.min(1, (90 - Math.abs(lat - dec / R)) / 60)),
  };
}

export function isMidAutumnNight(sky) {
  if (sky.night < 0.4) return false;
  const m = new Date().getMonth() + 1;
  return (m === 9 || m === 10) && Math.abs(sky.moonPhase - 0.5) < 0.08;
}

// 雨的档位按天气码分（接口的当前降水量是短时累计，不适合拿来分档）：
// 毛毛雨、冻毛毛雨、小雨、冻小雨、小阵雨 → 0；中雨、中阵雨、雷暴 → 1；大雨、暴雨在画面上也按中雨（1）
export function rainIntensityOf(code) {
  return [51, 53, 55, 56, 57, 61, 66, 80].includes(code) ? 0 : 1;
}

// 晴间多云（码 2）也算晴：云多少由云量单独决定，照样有云，但不按阴天压暗褪色（美化原则见 SITE_BIBLE.md §四）
export function mapWmoToWeather(code) {
  if (code === 0 || code === 1 || code === 2) return "clear";
  if (code === 45 || code === 48) return "fog";
  if (code === 3) return "cloudy";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return "clear";
}

function parseIsoHour(isoStr, fallback) {
  if (!isoStr || isoStr.indexOf("T") === -1) return fallback;
  const hm = isoStr.split("T")[1].split(":");
  return parseInt(hm[0], 10) + parseInt(hm[1], 10) / 60;
}

let residualPinned = false; // URL 指定了残雪厚度时不让实况改它

// 全局唯一状态容器
export const worldState = {
  lang: "en",
  live: !FLAGS.plateMode,
  hour: FLAGS.plateMode ? 10.5 : getLocalRoofHour(),
  sunriseHour: 6.75,
  sunsetHour: 17.15,
  weather: FLAGS.plateMode ? "cloudy" : "clear",
  weatherCode: 0,
  season: detectDefaultSeason(),
  holiday: getCrowdLevel() > 0,
  crowd: getCrowdLevel(),
  ...(FLAGS.plateMode
    ? { cloudCover: 0.68, cloudHigh: 0.45, cloudMid: 0.68, cloudLow: 0.42, haze: 0.34, windSpeed: 2.0, precipitation: 0 }
    : CLEAR_WEATHER),
  humidity: 62,
  rainIntensity: 1, // 雨的档位，切景渐变时要有初值才能插值
  snowfall: 0,
  snowRecentCm: 0,
  hoursSinceSnow: Infinity,
  snowResidual: 0, // 雪停后留下的残雪厚度（断桥残雪），由实况降雪记忆算出
  windDirDeg: 240,
  windDirX: -0.8,
  windFromX: 0.8,
  lightning: 0.0,
  liveReading: null,
  mouseX: 0.5,
  mouseY: 0.5,
  targetMouseX: 0.5,
  targetMouseY: 0.5,
  // 2.5D 虚拟相机偏航角（支持移动端轻滑动或未来左右摇镜）
  panYawDeg: 0,
  targetPanYawDeg: 0,
  currentHex: "#2F82EC",
  lastGustMs: 0,
  gustPeakSpeed: 0,
  worldObjects: [],
};

// 兼容：如果在 ?lab 预览模式下想默认 10:00 晴朗，可按 URL 参数覆盖；正常打开默认 Live 实时对接杭州天气与时间
(function applyUrlOverrides() {
  const sp = new URLSearchParams(location.search);
  const t = sp.get("time");
  const w = sp.get("weather");
  const s = sp.get("season");
  if (t !== null && !Number.isNaN(parseFloat(t))) {
    worldState.live = false;
    worldState.hour = parseFloat(t);
  }
  if (w && ["clear", "cloudy", "fog", "rain", "snow"].includes(w)) {
    worldState.live = false;
    applyWeatherPreset(w);
  }
  if (s && ["sakura", "hydrangea", "plane", "ginkgo"].includes(s)) {
    worldState.season = s;
  }
  // 固定时间的对照链接可单独预览四档客流，不覆盖实况日历。
  const crowd = sp.get("crowd");
  if (!worldState.live && /^[0-3]$/.test(crowd)) {
    worldState.crowd = Number(crowd);
    worldState.holiday = worldState.crowd > 0;
  }
  // 预览残雪：?residual=0.4（0–0.5）
  const r = parseFloat(sp.get("residual"));
  if (!Number.isNaN(r)) {
    worldState.snowResidual = Math.max(0, Math.min(0.5, r));
    residualPinned = true;
  }
})();

export function applyWeatherPreset(weatherKey) {
  worldState.weather = weatherKey;
  if (weatherKey === "clear") {
    Object.assign(worldState, CLEAR_WEATHER);
  } else if (weatherKey === "cloudy") {
    worldState.cloudCover = 0.68;
    worldState.cloudHigh = 0.45;
    worldState.cloudMid = 0.72;
    worldState.cloudLow = 0.44;
    worldState.haze = 0.28;
    worldState.windSpeed = 3.8;
    worldState.precipitation = 0;
  } else if (weatherKey === "fog") {
    worldState.cloudCover = 0.72;
    worldState.cloudHigh = 0.35;
    worldState.cloudMid = 0.55;
    worldState.cloudLow = 0.58;
    worldState.haze = 0.75;
    worldState.windSpeed = 1.6;
    worldState.precipitation = 0;
  } else if (weatherKey === "rain") {
    worldState.cloudCover = 0.9;
    worldState.cloudHigh = 0.4;
    worldState.cloudMid = 0.82;
    worldState.cloudLow = 0.88;
    worldState.haze = 0.55;
    worldState.windSpeed = 6.2;
    worldState.precipitation = 3.6;
    worldState.rainIntensity = 1; // 面板选的雨是中雨
  } else if (weatherKey === "snow") {
    worldState.cloudCover = 0.78;
    worldState.cloudHigh = 0.45;
    worldState.cloudMid = 0.72;
    worldState.cloudLow = 0.65;
    worldState.haze = 0.46;
    worldState.windSpeed = 2.6;
    worldState.precipitation = 1.2;
  }
}

export function updateWindVector(headingAz) {
  const rightAz = headingAz + 90;
  worldState.windFromX = Math.cos(((worldState.windDirDeg - rightAz) * Math.PI) / 180);
  worldState.windDirX = -worldState.windFromX;
}

export function computeAstro(hour, cam) {
  const h = ((hour % 24) + 24) % 24;
  const { year, month, day } = hzDateParts();
  const ms = Date.UTC(year, month - 1, day) + (h - 8) * 3600000;
  const sp = solarPosition(ms, ROOF_LAT, ROOF_LON);
  const altDeg = sp.alt;

  const sunX = cam.azToX(sp.az) / cam.w;
  const sunY = 1 - cam.elToY(altDeg) / cam.h;
  const sunDelta = ((sp.az - cam.headingAz + 540) % 360) - 180;
  const moonPhase = computeMoonPhase(ms);
  const moon = moonArc(ms);

  // 西湖作息亮灯强度：日落低于 -1.5° 亮起，22:30 后景观灯渐暗，深夜保留极微弱远灯
  let lampGlow = 0;
  if (altDeg < -1.5) {
    const duskRamp = Math.min(1, (-1.5 - altDeg) / 6.5);
    if (h >= 16 && h < 22.5) lampGlow = duskRamp;
    else if (h >= 22.5 && h < 23.5) lampGlow = duskRamp * (1 - (h - 22.5) * 0.78);
    else lampGlow = duskRamp * 0.22;
  }

  return {
    altDeg,
    sunAz: sp.az,
    sunDelta,
    sunX,
    sunY,
    moonPhase,
    moon,
    lampGlow,
    pagodaX: cam.leifengX / cam.w,
  };
}

// 单独保留杭州观测值，手动调时间或切歌都不会覆盖图标底色。
export let observedWeather = null;

// smooth：画面渐变过去；inertia：天气类型要连续两次一致才换（默认随 smooth）；onFrame 是渐变期间每帧的回调
export async function fetchLiveWeather(onUpdate, { smooth = false, inertia = smooth, onFrame, observeOnly = false } = {}) {
  // 从预览回到实况时，先等本次观测。后台平滑更新期间仍保留原读数。
  if (!smooth && !observeOnly) worldState.liveReading = null;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${ROOF_LAT}&longitude=${ROOF_LON}` +
    "&current=temperature_2m,relative_humidity_2m,visibility,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,snowfall,wind_speed_10m,wind_direction_10m" +
    "&hourly=wind_gusts_10m,snowfall&past_days=2" +
    "&daily=sunrise,sunset&wind_speed_unit=ms&timezone=Asia%2FShanghai&forecast_days=1";
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    if (!Number.isFinite(d?.current?.temperature_2m) || !Number.isFinite(d.current.weather_code)) {
      throw new Error("缺少实况温度或天气码");
    }
    const c = d.current;
    observedWeather = weatherValues(c, mapWmoToWeather(c.weather_code), c.weather_code, false);
    if (observeOnly) return;

    if (d.hourly && d.hourly.wind_gusts_10m) {
      const gusts = d.hourly.wind_gusts_10m;
      const times = d.hourly.time || [];
      // 只看已经过去的 12 小时（数组后段是今天剩下几小时的预报，不能算进来）
      const nowMs = Date.now();
      let peak = 0;
      for (let i = 0; i < gusts.length; i++) {
        const t = Date.parse((times[i] || "") + "+08:00");
        if (!(t <= nowMs && nowMs - t <= 12 * 3600000)) continue;
        if (gusts[i] > peak) peak = gusts[i];
        if (gusts[i] >= 10) worldState.lastGustMs = t;
      }
      worldState.gustPeakSpeed = peak;
    }

    if (d.daily && d.daily.sunrise && d.daily.sunrise.length) {
      const di = d.daily.sunrise.length - 1;
      worldState.sunriseHour = parseIsoHour(d.daily.sunrise[di], 6.75);
      worldState.sunsetHour = parseIsoHour(d.daily.sunset[di], 17.15);
    }

    // 近 48 小时累计降雪（厘米）：给积雪厚度与雪停后的残雪用；只累计已经过去的小时
    if (d.hourly && d.hourly.snowfall) {
      const nowMs = Date.now();
      const times = d.hourly.time || [];
      let sum = 0;
      let lastSnowMs = 0;
      d.hourly.snowfall.forEach((v, i) => {
        const t = Date.parse((times[i] || "") + "+08:00");
        if (v > 0 && t <= nowMs && nowMs - t <= 48 * 3600000) {
          sum += v;
          if (t > lastSnowMs) lastSnowMs = t;
        }
      });
      worldState.snowRecentCm = sum;
      worldState.hoursSinceSnow = lastSnowMs ? (nowMs - lastSnowMs) / 3600000 : Infinity;
    }

    // 以下画面数值只在 Live 时写入：面板手动选的天气由预设决定，晚到的实况不能覆盖它的风、雨
    if (worldState.live) {
      // 读数来自同一次观测。画面可能还在等待第二次确认，不能用手动预设或过渡中的天气拼接温度。
      worldState.liveReading = {
        weather: mapWmoToWeather(c.weather_code),
        temp: Math.round(c.temperature_2m),
      };
      const target = liveTarget(c, inertia);
      worldState.hour = getLocalRoofHour();
      if (smooth && !reduceMotionMq.matches) {
        tweenLive(target, onFrame, onUpdate);
        return;
      }
      stopLiveTween();
      Object.assign(worldState, target);
    }
    if (onUpdate) onUpdate();
  } catch {
    if (observeOnly) return;
    if (worldState.live) {
      worldState.liveReading = null;
      worldState.hour = getLocalRoofHour();
      if (onUpdate) onUpdate();
    }
  }
}

// —— 断桥残雪：雪停之后，屋顶、岸边、树梢留着逐渐变薄的雪（美化原则见 SITE_BIBLE.md §四）——
// 近 48 小时下过 0.3 cm 以上、现在不在下雪才有；刚停时 0.30–0.45（下得越多越厚，比正在下时的 0.48 薄一点），
// 头 4 小时几乎不化，48 小时化完；6°C 以上化得快一半；雪后下雨直接没有（雨夹残雪的泥泞不好看）

function snowResidualOf(weather, temp) {
  if (weather === "snow" || weather === "rain") return 0;
  const sum = worldState.snowRecentCm || 0;
  const hours = worldState.hoursSinceSnow;
  if (sum < 0.3 || !Number.isFinite(hours)) return 0;
  const peak = Math.min(0.45, 0.30 + sum * 0.03);
  const meltHours = hours * (temp != null && temp > 6 ? 1.5 : 1);
  const t = Math.max(0, Math.min(1, (meltHours - 4) / 44));
  return peak * (1 - t * t * (3 - 2 * t));
}

// —— 实况 → 画面目标值（美化原则见 SITE_BIBLE.md §四）——
// 天气类型的惯性：后台刷新时新类型要连续两次判定一致才切换，避免在晴与多云之间来回闪；
// 打开页面、点 Live、离开很久回来这类取数（inertia=false）不等，立即采用
let pendingWeather = null;

function liveTarget(c, inertia) {
  const code = c.weather_code || 0;
  const readWeather = mapWmoToWeather(code);
  let weather = readWeather;
  let weatherCode = code;
  if (!inertia || readWeather === worldState.weather) {
    pendingWeather = null;
  } else if (pendingWeather === readWeather) {
    pendingWeather = null; // 第二次还是它：切换
  } else {
    pendingWeather = readWeather; // 第一次看到：先记下，类型不动
    weather = worldState.weather;
    weatherCode = worldState.weatherCode;
  }
  return weatherValues(c, weather, weatherCode, weather !== readWeather);
}

function weatherValues(c, weather, weatherCode, held) {
  const rawWind = c.wind_speed_10m != null ? c.wind_speed_10m : 2.8;
  const humidity = c.relative_humidity_2m != null ? c.relative_humidity_2m : 62;
  // 云量上限：晴、多云 85%，留住云的纹理与透亮处；雨雪雾 92%
  const cloudMax = weather === "clear" || weather === "cloudy" ? 0.85 : 0.92;
  let baseHaze;
  if (c.visibility != null && c.visibility > 0) {
    baseHaze = Math.max(0.03, Math.min(0.92, 0.95 - 0.29 * Math.log(c.visibility / 1000)));
  } else {
    baseHaze = Math.max(0, (humidity - 45) / 55) * 0.28;
  }
  // 雾霾按天气设上限：污染造成的低能见度只表现为一点朦胧，雾天也保证雷峰塔与孤山轮廓还在
  const hazeMax = { clear: 0.15, cloudy: 0.35, rain: 0.55, snow: 0.55, fog: 0.75 }[weather] ?? 0.35;
  // 类型还在观望时，云、雾霾、雨这些跟类型配套的量也先不动（否则会出现晴天的云量配着下雨）；风、湿度照常更新
  const keep = held
    ? Object.fromEntries(["cloudCover", "cloudHigh", "cloudMid", "cloudLow", "haze", "precipitation", "rainIntensity", "snowfall", "snowResidual"].map((k) => [k, worldState[k]]))
    : {};
  return {
    weather,
    weatherCode,
    rainIntensity: rainIntensityOf(weatherCode),
    windSpeedReal: rawWind, // 状态胶囊显示实测值
    windSpeed: Math.min(rawWind, 10), // 画面上台风也只是大风
    windDirDeg: c.wind_direction_10m != null ? c.wind_direction_10m : 240,
    humidity,
    precipitation: Math.min(c.precipitation || 0, 3.6), // 大雨暴雨在画面上按中雨处理
    snowfall: c.snowfall || 0,
    snowResidual: residualPinned ? worldState.snowResidual : snowResidualOf(weather, c.temperature_2m),
    cloudCover: Math.max(0.08, Math.min(cloudMax, (c.cloud_cover ?? 30) / 100)),
    cloudHigh: Math.max(0.08, Math.min(cloudMax, (c.cloud_cover_high ?? 25) / 100)),
    cloudMid: Math.max(0.05, Math.min(cloudMax, (c.cloud_cover_mid ?? 22) / 100)),
    cloudLow: Math.max(0.0, Math.min(cloudMax, (c.cloud_cover_low ?? 12) / 100)),
    haze: Math.max(0.03, Math.min(hazeMax, baseHaze + (weather === "fog" ? 0.30 : weather === "rain" ? 0.14 : 0))),
    ...keep,
  };
}

// —— 后台刷新时渐变过去，而不是一下跳到新数值 ——
// 类型（晴/雨/雪…）一开始就换，雨雪粒子自己淡入淡出；云、雾霾、风、雨的档位等连续量约 8 秒插值。
// 渐变中途用户改了面板（不再是 Live）就停下，交给手动
export const LIVE_TWEEN_MS = 8000;
const TWEEN_FIELDS = ["cloudCover", "cloudHigh", "cloudMid", "cloudLow", "haze", "windSpeed", "precipitation", "rainIntensity", "humidity", "snowfall", "snowResidual"];
const reduceMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
let liveTweenRaf = 0;

function stopLiveTween() {
  if (liveTweenRaf) cancelAnimationFrame(liveTweenRaf);
  liveTweenRaf = 0;
}

function tweenLive(target, onFrame, onDone) {
  stopLiveTween();
  const from = {};
  for (const f of TWEEN_FIELDS) from[f] = worldState[f] ?? target[f];
  const fromDir = worldState.windDirDeg ?? target.windDirDeg;
  const dirDelta = ((((target.windDirDeg - fromDir) % 360) + 540) % 360) - 180; // 风向走最短的那边
  // 离散量直接到位
  worldState.weather = target.weather;
  worldState.weatherCode = target.weatherCode;
  worldState.windSpeedReal = target.windSpeedReal;
  const t0 = performance.now();
  const step = (now) => {
    if (!worldState.live) {
      liveTweenRaf = 0;
      return;
    }
    const t = Math.min(1, (now - t0) / LIVE_TWEEN_MS);
    const k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    for (const f of TWEEN_FIELDS) worldState[f] = from[f] + (target[f] - from[f]) * k;
    worldState.windDirDeg = (((fromDir + dirDelta * k) % 360) + 360) % 360;
    onFrame?.(); // 由调用方每帧作废素材缓存，天空与各层跟着一起变
    if (t < 1) {
      liveTweenRaf = requestAnimationFrame(step);
    } else {
      liveTweenRaf = 0;
      onDone?.(); // 落定后整幅重烘、同步面板与声景
    }
  };
  liveTweenRaf = requestAnimationFrame(step);
}

export async function loadWorldObjects() {
  try {
    const res = await fetch("data/world.json");
    if (!res.ok) return [];
    const data = await res.json();
    worldState.worldObjects = Array.isArray(data.objects) ? data.objects : [];
    return worldState.worldObjects;
  } catch {
    return [];
  }
}
