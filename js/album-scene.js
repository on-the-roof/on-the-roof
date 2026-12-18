// 播歌自动切景：播放天台自制 EP 时，每首歌把天台带到它自己的时刻与天气（规范见 MUSIC_PLAN.md §四.3）
// - 只认带 scene 字段的曲目（自制碟）；收藏碟不触发
// - 时间沿正方向推进（往前超过 12 小时才倒着走），一律约 3 秒，跳多少首、跨多少小时都一样；
//   只有从最后一首循环回第一首（05 → 01，「一夜好眠 → 明早十点」）放慢到约 9 秒
// - 天气数值插值渐变；雨雪粒子本身会淡入淡出
// - 用户一动面板（时段 / 滑块 / 天气 / Live / 快捷键）就交还控制权：这首剩下的时间（含 04 中途转晴）不再自动改画面，
//   但只要开播一首（装碟、点下一首、歌单里选，包括重点正在放的这首，以及播完自动接上）就照常跳到那首的画面
// - 退碟或暂停超过 3 分钟，恢复到播放之前的画面；暂停期间画面不动
import { applyWeatherPreset, fetchLiveWeather, getLocalRoofHour, hourForSunAlt, worldState } from "./world-state.js";

const WEATHER_FIELDS = ["cloudCover", "cloudHigh", "cloudMid", "cloudLow", "haze", "windSpeed", "precipitation", "rainIntensity"];
const PAUSE_RESTORE_MS = 3 * 60 * 1000;
const SHORT_MS = 3000;
const LONG_MS = 9000;

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function readWeather() {
  const out = { weather: worldState.weather };
  for (const k of WEATHER_FIELDS) out[k] = worldState[k];
  return out;
}

// 借 applyWeatherPreset 取预设数值，再把 worldState 原样还回去
function presetValues(key) {
  const saved = readWeather();
  applyWeatherPreset(key);
  const out = readWeather();
  Object.assign(worldState, saved);
  return out;
}

function sceneHour(scene) {
  if (typeof scene.sunAlt === "number") return hourForSunAlt(scene.sunAlt);
  return scene.hour;
}

// 按已播秒数取当前该用的天气（拖进度条跳过 cue 也能对上）
function weatherAt(scene, sec) {
  let w = scene.weather;
  for (const cue of scene.cues || []) if (sec >= cue.atSec) w = cue.weather;
  return w;
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const wrap24 = (h) => ((h % 24) + 24) % 24;

export function createAlbumScene({ ui, onStateChange, getPlayback }) {
  let active = false; // 是否正由切景接管画面
  let userTookOver = false; // 用户在这首歌里手动改过画面
  let takenOverTrackId = null; // 接管时正在放的那首；换到别的歌就失效
  let snapshot = null; // 播放前的画面
  let currentTrackId = null;
  let currentWeatherKey = null;
  let pauseTimer = 0;
  let anim = null;
  let animRaf = 0;
  let selfDriving = false; // 自己在改画面时不算用户接管
  let lastUiSync = 0;
  let playerState = "idle"; // 播放器最近一次状态，用来判断是不是「本轮播放」中

  function syncUi(full) {
    const now = performance.now();
    if (!full && now - lastUiSync < 200) return;
    lastUiSync = now;
    ui.syncDrawerChips?.();
    ui.updateStatusUI?.();
    if (full) ui.updateAudioMood?.();
  }

  function stopAnim() {
    if (animRaf) cancelAnimationFrame(animRaf);
    animRaf = 0;
    anim = null;
    if (worldState.scrubbing) {
      worldState.scrubbing = false;
      onStateChange?.();
    }
  }

  // 过渡到目标时刻与天气；hourDir: "forward"（叙事推进）或 "shortest"（恢复播放前画面）
  function transitionTo({ hour, weather, weatherValues }, { hourDir = "forward", slow = false, onDone } = {}) {
    stopAnim();
    const fromHour = worldState.hour;
    let delta = 0;
    if (typeof hour === "number") {
      delta = wrap24(hour - fromHour);
      if (hourDir === "shortest" ? delta > 12 : delta > 12.01) delta -= 24;
    }
    const fromW = readWeather();
    const toW = weatherValues || (weather ? presetValues(weather) : null);
    if (toW) worldState.weather = toW.weather; // 雨雪粒子按类别自己淡入淡出

    const duration = reduceMotion.matches ? 0 : slow ? LONG_MS : SHORT_MS;
    const apply = (k) => {
      worldState.hour = wrap24(fromHour + delta * k);
      if (toW) for (const f of WEATHER_FIELDS) worldState[f] = fromW[f] + (toW[f] - fromW[f]) * k;
    };

    if (duration === 0) {
      apply(1);
      onStateChange?.();
      syncUi(true);
      onDone?.();
      return;
    }

    const t0 = performance.now();
    anim = { onDone };
    worldState.scrubbing = true; // 借用滑块的拖动状态：状态胶囊直出不翻，不起雾呼吸
    const step = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      apply(ease(t));
      onStateChange?.();
      syncUi(false);
      if (t < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        animRaf = 0;
        anim = null;
        worldState.scrubbing = false;
        onStateChange?.(); // 落定后整幅重烘
        syncUi(true);
        onDone?.();
      }
    };
    animRaf = requestAnimationFrame(step);
  }

  function takeSnapshot() {
    snapshot = { live: worldState.live, hour: worldState.hour, ...readWeather() };
  }

  function restore() {
    clearTimeout(pauseTimer);
    pauseTimer = 0;
    if (!active) return;
    active = false;
    currentTrackId = null;
    currentWeatherKey = null;
    const snap = snapshot;
    snapshot = null;
    if (!snap) return;
    selfDriving = true;
    const target = snap.live ? getLocalRoofHour() : snap.hour;
    transitionTo(
      { hour: target, weatherValues: snap },
      {
        hourDir: "shortest",
        onDone: () => {
          if (snap.live) {
            worldState.live = true;
            worldState.hour = getLocalRoofHour();
            fetchLiveWeather(() => {
              onStateChange?.();
              syncUi(true);
            });
          }
          onStateChange?.();
          syncUi(true);
          selfDriving = false;
        },
      }
    );
  }

  function enterScene(track, sec, tracks = []) {
    const scene = track.scene;
    const prevId = active ? currentTrackId : null; // 刚装碟或刚从暂停恢复：进场，没有「上一首」
    if (!active) {
      takeSnapshot();
      active = true;
    }
    worldState.live = false;
    const w = weatherAt(scene, sec);
    const isNewTrack = currentTrackId !== track.id;
    currentTrackId = track.id;
    currentWeatherKey = w;
    const target = isNewTrack ? sceneHour(scene) : undefined;
    // 只有「最后一首 → 第一首」这一夜慢放；手动从 01 跳 05、02 跳 05 等大跨度照常 3 秒
    const slow = tracks.length > 1 && prevId === tracks[tracks.length - 1].id && track.id === tracks[0].id;
    transitionTo({ hour: target, weather: w }, { slow });
  }

  // 播放器每次状态变化时调用
  function update({ state, track, tracks, elapsed = 0, trackStarted = false }) {
    playerState = state;
    if (state === "idle") {
      restore();
      userTookOver = false; // 退碟算一轮结束
      takenOverTrackId = null;
      return;
    }
    if (state === "paused") {
      if (active && !pauseTimer) pauseTimer = setTimeout(restore, PAUSE_RESTORE_MS);
      return;
    }
    // playing
    clearTimeout(pauseTimer);
    pauseTimer = 0;
    if (trackStarted) {
      // 点歌就是要一整套听歌体验：不管之前手动调过什么，都重新进场
      userTookOver = false;
      takenOverTrackId = null;
      if (track?.id === currentTrackId) currentTrackId = null; // 点正在放的这首也要重新进场（按当前进度取天气）
    }
    if (userTookOver) {
      if (track?.id === takenOverTrackId) return; // 还是接管时那首（暂停后继续）：不抢画面
      userTookOver = false; // 换歌了：照常跳到新那首的画面
      takenOverTrackId = null;
    }
    if (!track?.scene) {
      restore();
      return;
    }
    if (track.id !== currentTrackId) enterScene(track, elapsed, tracks);
  }

  // 每半秒看一次中途 cue（04 雨停、转晴），以及拖进度条跨过 cue 的情况
  setInterval(() => {
    if (!active || userTookOver || anim || !currentTrackId) return;
    const info = getPlayback?.();
    if (!info || info.state !== "playing" || info.track?.id !== currentTrackId || !info.track.scene) return;
    const w = weatherAt(info.track.scene, info.elapsed);
    if (w !== currentWeatherKey) {
      currentWeatherKey = w;
      transitionTo({ weather: w });
    }
  }, 500);

  // 用户手动改画面：捕获阶段先于面板自己的处理，停掉进行中的过渡，放弃恢复
  function handOver() {
    stopAnim();
    selfDriving = false;
    active = false;
    snapshot = null;
    currentTrackId = null;
    clearTimeout(pauseTimer);
    pauseTimer = 0;
    // 碟在机里（播放或暂停）时动手才算接管这首；没在放就只是普通调面板
    if (playerState !== "idle") {
      userTookOver = true;
      takenOverTrackId = getPlayback?.()?.track?.id ?? null;
    }
  }

  document.addEventListener(
    "click",
    (e) => {
      if (e.target.closest?.("[data-time], [data-weather], #btnLive")) handOver();
    },
    true
  );
  document.getElementById("timeSlider")?.addEventListener("input", handOver, true);
  window.addEventListener(
    "keydown",
    (e) => {
      if (/INPUT|TEXTAREA/.test(e.target?.tagName || "") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!document.body.matches(".view-only, .about-open") && /^[anrsANRS]$/.test(e.key)) handOver();
    },
    true
  );

  return { update, isActive: () => active };
}
