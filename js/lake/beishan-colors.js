// 北山街秋色。按原图集叶片的明度取色，保留原来的边缘和遮挡。
const levels = [150, 185, 210, 230, 247];
const tones = {
  // 后排高树与白堤前的风动树冠。
  269: ['#805e36','#b88532','#d29830','#ecb539','#fcd44f'],
  371: ['#745930','#a36e2a','#cd8126','#ed9e2e','#ffc547'],
  // 近坡从橄榄绿过渡到深青绿，右侧梢头留少量金黄。
  421: ['#184b49','#295c51','#476f50','#658b48','#91a548'],
  630: ['#184e49','#32604c','#59804b','#939636','#e8b53b'],
  // 堤头下方、正中红枫前的低枝和长卷右端。保留绿荫里的冷色。
  995: ['#47573e','#975133','#c26439','#e77e43','#f79751'],
  2470: ['#75453b','#9f4736','#c75537','#e5733f','#f68d4c'],
  4830: ['#67503a','#995035','#c9633d','#e97d47','#fa9953']
};

function palette(colors) {
  const rgb = colors.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16)));
  const table = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v++) {
    let i = 1;
    while (i < levels.length - 1 && v > levels[i]) i++;
    const t = Math.max(0, Math.min(1, (v - levels[i-1]) / (levels[i] - levels[i-1])));
    for (let j = 0; j < 3; j++) table[3*v+j] = rgb[i-1][j]*(1-t) + rgb[i][j]*t;
  }
  return table;
}

export function autumnFoliage(item, season, planes, fallback) {
  const colors = season === 'ginkgo' && tones[item.x];
  if (!colors || item.type === 'c') return fallback;
  const source = planes[item.idx];
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  const table = palette(colors);
  // 左端风动树上只暖化临坡的一簇，右边和底下仍留黄绿。色块随原树冠一起摆动。
  const accents = item.x === 630 && palette(['#754632','#9c4b33','#bd5935','#dd703e','#f39651']);
  for (let p = 0; p < pixels.length; p+=4) {
    if (!pixels[p+3]) continue;
    const index = 3*Math.round(.299*pixels[p] + .587*pixels[p+1] + .114*pixels[p+2]);
    pixels[p] = table[index];
    pixels[p+1] = table[index+1];
    pixels[p+2] = table[index+2];
    if (accents) {
      const u = (p/4 % canvas.width) / canvas.width;
      const v = Math.floor(p/4 / canvas.width) / canvas.height;
      // 上缘从左侧向冠心斜升，沿原图的叶簇暗缝过渡，保留右半边的金叶。
      const x = u-.32, y = v-.33 + x*.65;
      const edge = (x/.29)**2 + (y/.205)**2;
      const t = Math.max(0, Math.min(1, (1.26-edge)*1.6));
      const w = t*t*(3-2*t);
      for (let j=0; j<3; j++) pixels[p+j] += (accents[index+j]-pixels[p+j])*w;
    }
    pixels[p+3] = Math.round(pixels[p+3]*.99);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
