import { CLEAR_WEATHER } from "./config.js";
import { getLocalRoofHour, observedWeather } from "./world-state.js";
import { computeWorldLight, sampleSkyColors } from "./world-light.js";

export function createFavicon(canvas, renderer) {
  const link = document.querySelector('link[rel="icon"]');
  if (!link || !renderer.available) return () => {};
  const cat = new Image();
  cat.src = new URL("../assets/favicon-cat.webp", import.meta.url);
  const icon = document.createElement("canvas");
  const ctx = icon.getContext("2d");
  const gl = canvas.getContext("webgl");
  let lastMinute = -1;
  let lastReading;
  let lastColors;

  // 在正常绘制之前借用同一张画布，下一次全屏绘制会覆盖取色区。
  // 40 × 100 的虚拟视口只画左下角 21 × 32 像素，一次读回三条取色带。
  function sample(cam, theme) {
    const state = {
      ...(observedWeather || { ...CLEAR_WEATHER, weather: "clear" }),
      hour: getLocalRoofHour(), lightning: 0, mouseX: 0.5, mouseY: 0.5, panYawDeg: 0,
    };
    const sky = sampleSkyColors(cam, state);
    const pixels = new Uint8Array(21 * 32 * 4);
    gl.enable(gl.SCISSOR_TEST);
    try {
      gl.viewport(-4, -63, 40, 100);
      gl.scissor(0, 0, 21, 32);
      renderer.render({ elapsed: 5, sky, worldLight: computeWorldLight(sky, state), theme, state, sampleOnly: true });
      gl.readPixels(0, 0, 21, 32, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } finally {
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    // 02 版的三个高度约为距顶 6%、24%、36%。取中位数，滤掉星点和云丝。
    return [31, 13, 1].map(row => {
      const channels = [0, 1, 2].map(k =>
        Array.from({ length: 21 }, (_, i) => pixels[(row * 21 + i) * 4 + k]).sort((a, b) => a - b)[10]
      );
      return "rgb(" + channels.join(",") + ")";
    });
  }

  return (cam, theme) => {
    const minute = Math.floor(Date.now() / 60000);
    const size = devicePixelRatio > 1 ? 32 : 16;
    if (minute === lastMinute && observedWeather === lastReading && size === icon.width) return;
    if (!cat.complete || !cat.naturalWidth || !ctx?.roundRect || !gl || gl.isContextLost() || canvas.width < 21 || canvas.height < 32) return;
    const colors = sample(cam, theme);
    lastMinute = minute;
    lastReading = observedWeather;
    if (lastColors === colors.join() && size === icon.width) return;
    lastColors = colors.join();
    icon.width = icon.height = size;
    ctx.imageSmoothingQuality = "high";
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, Math.round(size * 0.21875));
    ctx.clip();
    const paint = ctx.createLinearGradient(0, 0, 0, size);
    [0, 0.6, 1].forEach((stop, i) => paint.addColorStop(stop, colors[i]));
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(cat, -0.064 * size, 0.031 * size, 1.67 * size, 1.67 * size);
    link.href = icon.toDataURL();
  };
}
