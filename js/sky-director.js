// 天空编排：决定飞鸟、飞机、流星「什么时候」出现（怎么画见 atmo-fx.js；风筝只看天气，也在那边）
//
// 飞鸟：只要天空变得适合飞（白天进站、夜里拖到白天、雨雪转晴），1.5 秒后就来一群，
//   同时一只起飞、约 12.5s 穿过标语 ROOF 的 O；一群鸟全部消失 20 秒后来下一群。
// 飞机：第一次约 12s（夜里 5s），之后 8–15 分钟一架。流星：晴朗深夜 9s，之后难得一见。

import { worldState } from "./world-state.js";

const BIRD_DELAY = 1.5; // 天空转为适合飞行后多久来第一群；拖动时间滑块途经白天时也起防抖作用
const BIRD_GAP = 20; // 一群鸟消失后隔多久来下一群
const rand = (a, b) => a + Math.random() * (b - a);

// 当天真实日落前后的归鸟窗口
function isDuskFlockTime() {
  const ss = worldState.sunsetHour;
  return worldState.hour >= ss - 0.6 && worldState.hour <= ss + 0.4;
}

// cue: { lakeBirds(arrival), threadBird, duskFlock(arrival), plane(opening), meteor }，返回 true 表示已出场
export function createSkyDirector(cue) {
  let t = 0;
  let birdsWereOk = false;
  let wasBusyBirds = false;
  let arrival = false; // 下一群是否为「刚转为白天」的第一群
  let nextBird = Infinity;
  let nextPlane = -1;
  let nextMeteor = 9;
  let planeFlown = false;

  return {
    update(dt, { ready, birdsOk, planeOk, meteorOk, isNight, busyBirds, busyPlane }) {
      if (!ready) return;
      t += dt;

      // --- 飞鸟 ---
      if (birdsOk && !birdsWereOk) {
        arrival = true;
        nextBird = t + BIRD_DELAY;
        if (!planeFlown && t > 5) nextPlane = t + 12;
      } else if (wasBusyBirds && !busyBirds) {
        nextBird = t + BIRD_GAP;
      }
      birdsWereOk = birdsOk;
      wasBusyBirds = busyBirds;

      if (birdsOk && !busyBirds && t >= nextBird) {
        const flock = isDuskFlockTime() && (arrival || Math.random() < 0.6);
        const ok = flock ? cue.duskFlock(arrival) : cue.lakeBirds(arrival);
        // 第一群必有一只穿过 ROOF 的 O，之后偶尔再来
        if (ok && (arrival || Math.random() < 0.25)) cue.threadBird();
        if (ok) arrival = false;
        else nextBird = t + 2;
      }

      // --- 飞机 ---
      if (nextPlane < 0) nextPlane = isNight ? 5 : 12;
      if (planeOk && !busyPlane && t >= nextPlane) {
        if (cue.plane(!planeFlown)) {
          planeFlown = true;
          nextPlane = t + rand(480, 900);
        } else {
          nextPlane = t + 30;
        }
      }

      // --- 流星 ---
      if (meteorOk && t >= nextMeteor) {
        cue.meteor();
        nextMeteor = t + rand(480, 1200);
      }
    },
  };
}
