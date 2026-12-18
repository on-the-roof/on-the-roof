// 四列分别是工作日、周末、小长假和黄金周。数值是晴天全湖的美术调度量，穿桥船另计。
// 航线按出场顺序排列，前两条横跨午夜。换班时摇橹船先回岸，画舫留在外湖。
const hours = [
  [0,    2,  2,  2,  2],
  [4.5,  2,  2,  2,  2],
  [6,    4,  6,  7,  8],
  [8,   11, 16, 19, 23],
  [10,  21, 32, 39, 46],
  [11.5,22, 33, 40, 48],
  [13,  18, 28, 35, 42],
  [15,  22, 33, 40, 48],
  [16.5,20, 30, 37, 45],
  [18,  13, 20, 25, 30],
  [19,   8, 13, 16, 20],
  [20.5, 7, 11, 14, 17],
  [22,   4,  6,  8, 10],
  [23,   3,  4,  5,  6],
  [24,   2,  2,  2,  2],
];

export function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function boatCount(hour, month, crowd) {
  const col = crowd + 1;
  let i = 1;
  while (i < hours.length - 1 && hour > hours[i][0]) i++;
  const a = hours[i - 1], b = hours[i];
  const value = a[col] + (b[col] - a[col]) * smooth(a[0], b[0], hour);
  // 冬季少约两成，保留深夜两条远船航线。盛夏午后歇息，入夜后慢慢散。
  if (month === 12 || month <= 2) return 2 + (value - 2) * .78;
  if (month >= 6 && month <= 8) {
    const noon = smooth(11.5, 13, hour) - smooth(13, 15, hour);
    const evening = smooth(18, 20, hour) - smooth(21, 23.5, hour);
    return value * (1 - .16 * noon + .15 * evening);
  }
  return value;
}
