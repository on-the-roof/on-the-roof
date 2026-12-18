// 北山街 5120 × 520 长卷上的树底中心。沿用原图集、尺寸、配色和前后次序。
const positions = {
  backForest: {298:[269,332], 475:[458,357]},
  frontForest: {265:[237,419], 495:[421,412]},
  swayTrees: {185:[630,457], 640:[371,248]}
};

export function liftLeftGrove(layout, season) {
  if (season !== 'ginkgo') return layout;
  const result = {...layout};
  for (const [layer, moves] of Object.entries(positions)) {
    result[layer] = layout[layer].map(tree => {
      const anchor = moves[tree.x];
      return anchor ? {...tree, x:anchor[0], y:anchor[1]} : tree;
    });
  }
  return result;
}
