import { getPlateMap } from "../camera.js";
import { colStr, themeMix } from "../world-light.js";

// 扶手、两根横索和柱脚都在同一张 1672 × 941 的近景上。窄屏裁切，不重新均分柱距。
// 母图的纵坐标扣去主站画布放大后在下沿产生的约 1.5 像素位移。
export const railTop = 743;
const cables = [762.4, 784.1];
const edge = 800.5;
const foot = 807.9;
const posts = [-3, 163, 329, 493, 667, 833, 999, 1169, 1335, 1502, 1674];

function metalPalette(theme, light) {
  const muted = Math.min(1, light.weatherMute * 2.55 + light.wetness * .2);
  const color = (day, dusk, night, alpha=1) => {
    const rgb = themeMix(theme, day, dusk, night);
    // 雨雾下压低亮度、去掉金色反光，保留阴面的蓝灰。
    const grey = rgb[0]*.28 + rgb[1]*.55 + rgb[2]*.17;
    const cold = [.72,.77,.85];
    return colStr(rgb.slice(0,3).map((v,i)=>v+(grey*cold[i]-v)*muted),alpha);
  };
  return {
    dark: color("#8587a0","#786d85","#303d55"),
    shade: color("#a7afc1","#9f8c9a","#485673"),
    body: color("#d1ced0","#c4a5a0","#5a6984"),
    white: color("#f8f5eb","#ffe2ba","#94a3bd"),
    gleam: color("#fffefa","#fff1d7","#91a1bd"),
    gold: color("#ffebca","#ffc78e","#7586a5"),
    reflectedClear: color("#f0c69f","#c49584","#525f7d",0),
    reflected: color("#f0c69f","#c49584","#525f7d"),
    stone: color("#dbc0b3","#b48d89","#303d58"),
    stoneHi: color("#f7d7b3","#e2b099","#465571"),
    wire: color("#fff6e0","#f9d4b0","#90a4c2",.52),
    wireShade: color("#8995a9","#796f86","#415372",.30),
    contact: color("#545f87","#584963","#141c32",.58),
    frost: colStr(themeMix(theme,"#f4f9ff","#e6d2d6","#607498"),Math.min(.94,light.snowCover*1.88)),
  };
}
function gradient(ctx,x,y,x1,y1,stops) {
  const g=ctx.createLinearGradient(x,y,x1,y1);
  for (const [t,c] of stops) g.addColorStop(t,c);
  return g;
}
function oval(ctx,x,y,rx,ry,ink) {
  ctx.fillStyle=ink;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fill();
}

// 墙顶只占一条暖灰石沿。其前缘与地面相接，先画墙顶，再叠原有墙根薄雪。
export function drawCoping(ctx,w,h,theme,light,wallFoot) {
  const m=getPlateMap(w,h);
  const c=metalPalette(theme,light);
  const end=wallFoot*941/900;
  ctx.save();
  ctx.translate(m.ox,0);
  ctx.scale(m.P/1672,h/941);
  ctx.fillStyle=gradient(ctx,0,edge,0,end,[[0,c.gold],[.08,c.stoneHi],[.38,c.stone],[1,c.stone]]);
  ctx.fillRect(0,edge,1672,end-edge+.25);
  for (let i=0;i<43;i++) {
    const x=41*i+12*Math.cos(i*8.1);
    const y=edge+1.2+Math.abs(6*Math.sin(4.8*i));
    ctx.globalAlpha=.045+.048*Math.abs(Math.cos(3.7*i));
    ctx.fillStyle=i%3===1?c.dark:c.gold;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+23+15*Math.sin(i),y-.2);
    ctx.lineTo(x+14,y+2.1);
    ctx.lineTo(x-8,y+3.2);
    ctx.fill();
  }
  if (light.snowCover>.05) {
    ctx.globalAlpha=.86;
    ctx.fillStyle=c.frost;
    ctx.fillRect(0,edge-.25,1672,3.5);
  }
  ctx.restore();
}

function drawPost(ctx,x,c,litSide,snow) {
  ctx.save();
  ctx.translate(x,0);
  ctx.scale(litSide,1);
  // 底座与石面的接触色单独收在柱脚下，不把长投影画进护栏。
  oval(ctx,-1.6,foot+1.65,7.1,1.33,c.contact);
  ctx.globalAlpha=.61;
  oval(ctx,-2.5,foot+1.75,5.2,1.04,c.contact);
  ctx.globalAlpha=1;
  oval(ctx,0,foot+.4,5.2,1.87,c.dark);
  oval(ctx,.2,foot,5.2,1.52,gradient(ctx,-5,0,5,0,[[0,c.dark],[.33,c.shade],[.55,c.reflected],[.83,c.gold],[1,c.reflected]]));
  ctx.fillStyle=gradient(ctx,-3.4,0,3.4,0,[[0,c.shade],[.3,c.shade],[.5,c.body],[.68,c.gleam],[.86,c.white],[1,c.gold]]);
  ctx.fillRect(-3.25,railTop,6.5,foot-railTop+.35);
  // 横索从柱后穿过。柱面的金属反光上下连续，接点不另画投影。
  ctx.fillStyle=gradient(ctx,0,foot-13,0,foot,[[0,c.reflectedClear],[1,c.reflected]]);
  ctx.globalAlpha=.36;
  ctx.fillRect(-3.25,foot-13,6.5,13);
  ctx.globalAlpha=.6;
  ctx.fillStyle=gradient(ctx,-3.25,0,3.25,0,[[0,c.dark],[.39,c.dark],[.78,c.reflected],[1,c.gold]]);
  ctx.fillRect(-3.25,foot-2.05,6.5,2.64);
  ctx.globalAlpha=1;
  // 略鼓的柱头盖住扶手接缝，右侧带一笔暖反光。
  const cap=ctx.createRadialGradient(2.05,railTop-2.65,.48,.65,railTop-1.85,5.2);
  for (const [t,ink] of [[0,c.gleam],[.43,c.white],[.65,c.gold],[.83,c.body],[1,c.shade]]) cap.addColorStop(t,ink);
  oval(ctx,0,railTop-.64,4.07,4.43,cap);
  oval(ctx,1.55,railTop-2.69,1.48,.87,c.gleam);
  oval(ctx,1.97,railTop+.56,1.12,1.98,c.white);
  if (snow) oval(ctx,0,railTop-4.32,3.85,1.39,c.frost);
  ctx.restore();
}

export function drawRailing(ctx,w,h,theme,light,sky) {
  const m=getPlateMap(w,h);
  const c=metalPalette(theme,light);
  const snow=light.snowCover>.05;
  const scaleX=m.P/1672;
  const scaleY=h/941;
  ctx.save();
  ctx.translate(m.ox,0);
  ctx.scale(scaleX,scaleY);
  for (const y of cables) {
    ctx.fillStyle=c.wireShade;
    ctx.fillRect(0,y-.15,1672,1.49);
    ctx.fillStyle=c.wire;
    ctx.fillRect(0,y-1.02,1672,1.34);
  }
  ctx.fillStyle=gradient(ctx,0,railTop-1.65,0,railTop+2.16,[
    [0,c.white],[.26,c.white],[.46,c.gold],[.66,c.body],[.83,c.shade],[1,c.dark]
  ]);
  ctx.fillRect(0,railTop-1.65,1672,3.81);
  for (let i=1;i<posts.length;i++) {
    const start=posts[i-1], span=posts[i]-start;
    const u=.46+.24*Math.sin(i*2.8);
    ctx.globalAlpha=.82;
    ctx.fillStyle=gradient(ctx,start,0,start+span,0,[
      [0,c.shade],[u*.68,c.body],[u,c.gold],[.88,i%2?c.white:c.shade],[1,c.white]
    ]);
    ctx.fillRect(start+3,railTop-.65,span-6,1.08);
    ctx.fillStyle=i%3===1?c.gold:c.gleam;
    ctx.fillRect(start+span*u,railTop-1.68,span*.22,.75);
    ctx.globalAlpha=1;
    if (snow) {
      ctx.fillStyle=c.frost;
      ctx.fillRect(start,railTop-2.55,span*u,1.57);
      ctx.fillRect(start+span*(u+.06),railTop-2.55,span*(.94-u),1.57);
    }
  }
  // 竖屏时只裁掉画外各跨，柱子本身随高度缩放，避免超宽屏拉扁柱头。
  const side=sky.sunDelta<0?-1:1;
  for (const x of posts.slice(1,-1)) {
    if (m.ox+x*scaleX < -10 || m.ox+x*scaleX > w+10) continue;
    drawPost(ctx,x,c,side*scaleY/scaleX,snow);
  }
  ctx.restore();
}

export { cables, foot, posts };
