// 净叶银杏校色。沿用动态光照和树影，取消灰蓝内圈，轻微柔化透明边缘。
import { gradeLayer as baseGrade } from "../world-light.js";

// 按第三版母图的树冠明暗分布对齐净叶银杏。每个节点为输入亮度、目标亮度、蓝通道减量。
// 保留叶团之间的层次，不根据轮廓给叶尖额外加深。
function makeCurve(stops) {
  const g = new Float32Array(2551), b = new Float32Array(2551);
  for (let n = 1; n < stops.length; n++) {
    const [start, y0, b0] = stops[n - 1], [end, y1, b1] = stops[n];
    for (let i = start * 10; i <= end * 10; i++) {
      const f = (i / 10 - start) / (end - start);
      b[i] = b0 + f * (b1 - b0);
      g[i] = (y0 + f * (y1 - y0) - i / 10 + 0.0722 * b[i]) / 0.7152;
    }
  }
  return {g,b};
}
const curve = makeCurve([[90,90,0],[133,137,0],[148,148,0],[164,154,5],[172,162,9],
    [178,168,14],[189,176,19],[197,186,21],[204,198,22],[215,213,24],
    [222,220,24],[223.6,222.5,24],[225.6,227,24],[228,231,24],[250,250,0]]);
const sample = document.createElement("canvas");
const sampler = sample.getContext("2d", {willReadFrequently:true});

export function gradeLayer(source, spec, light, reuse) {
  const match = /\/ginkgo-pure\.(webp|png)$/.exec(source.currentSrc || source.src || "");
  if (!match) return baseGrade(source, spec, light, reuse);
  const edgeBlend = {...spec.edgeBlend, featherPx:0.85, lightWrapAlpha:0};
  const canvas = baseGrade(source, {...spec, edgeBlend}, light, reuse);
  const {width, height} = canvas, limit = Math.ceil(height * 0.84);

  if (sample.width !== width || sample.height !== limit) {
    sample.width = width;
    sample.height = limit;
  }
  sampler.globalCompositeOperation = "copy";
  sampler.drawImage(canvas, 0, 0);
  const frame = sampler.getImageData(0, 0, width, limit);
  const p = frame.data;
  for (let y = 0; y < limit; y++) {
    const crown = Math.min(1, (0.84 - y / height) / 0.06);
    for (let i = y * width * 4, end = i + width * 4; i < end; i += 4) {
      if (!p[i+3]) continue;
      const r = p[i], g = p[i+1], b = p[i+2];
      if (g - b <= 16 || r <= g) continue;
      const level = Math.round((0.2126*r + 0.7152*g + 0.0722*b) * 10);
      const weight = crown * Math.min(1, (g-b-16)/28, (r-g)/8);
      p[i+1] = g + curve.g[level] * weight;
      p[i+2] = b - curve.b[level] * weight;
    }
  }
  canvas.getContext("2d").putImageData(frame, 0, 0);
  return canvas;
}
