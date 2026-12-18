import { getPlateMap } from "../camera.js";
import { railTop, cables, foot, posts } from "./railing.js";

// 晴天由同一束直射光控制。阴天散射光占主导，雨雪、雾和夜间不留日影。
export function shadowPower(s, light) {
  return s.strength * light.sunStrength * Math.max(0, 1 - light.weatherMute * 4)
    * (1 - light.wetness) * (1 - light.night);
}

function railShadow(ctx,m,w,h,s,power) {
  if (s.forward <= 0) return;
  const sx=m.P/1672, sy=h/941;
  const dx=174*Math.tanh(.98*s.lateral);
  const dy=6.65*s.forward;
  const y=foot+.65;
  const alpha=power*Math.min(1,dy/5);
  ctx.save();
  ctx.translate(m.ox,0);
  ctx.scale(sx,sy);
  ctx.fillStyle="#536fa3";
  // 同一截立柱的顶端、上索、下索按各自距地高度落在同一条斜线上。
  ctx.globalAlpha=.40*alpha;
  ctx.beginPath();
  for (const level of [railTop,...cables]) {
    const at=y+dy*(foot-level)/(foot-railTop);
    const width=level===railTop?2.35:1.62;
    ctx.rect(0,at-width/2,1672,width);
  }
  ctx.fill();
  // 斜线宽度沿法线计算，上午和下午都保持柔和的边缘。
  const len=Math.hypot(dx,dy);
  const radius=1.89+2.35*dy/len*sy/sx;
  const nx=dy/len*radius, ny=-dx/len*radius;
  ctx.globalAlpha=.67*alpha;
  for (const x of posts.slice(1,-1)) {
    if (m.ox+Math.max(x,x+dx)*sx < -8 || m.ox+Math.min(x,x+dx)*sx > w+8) continue;
    const paint=ctx.createLinearGradient(x-nx,y-ny,x+nx,y+ny);
    for(const [t,a] of [[0,0],[.26,.91],[.5,1],[.74,.91],[1,0]]) paint.addColorStop(t,"rgba(76,104,156,"+a+")");
    ctx.fillStyle=paint;
    ctx.beginPath();
    ctx.moveTo(x-nx,y-ny);
    ctx.lineTo(x+nx,y+ny);
    ctx.lineTo(x+dx+nx,y+dy+ny);
    ctx.lineTo(x+dx-nx,y+dy-ny);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// 树冠从上面看有纵深。按母图分出左伸、主冠、右枝及近处垂下的叶团，
// 用团心、半宽、半深和倾斜量描述。团与团之间留出不规则的透光空隙。
const groups=[
  [560,874,62,9,-.06],[607,875,32,7,.12],[632,878,62,12,.12],[686,867,62,15,-.09],
  [601,864,34,6,.03],[705,848,50,9,-.1],[751,844,47,10,-.12],
  [754,865,38,18,.16],[734,881,34,14,.2],[701,895,41,12,-.19],
  [666,902,39,7,.08],[756,901,27,10,.16],[793,882,25,12,-.14],
  [814,851,52,17,-.22],[854,852,39,17,.18],[886,833,46,12,-.13],
  [938,827,38,10,-.18],[858,878,49,13,.07],[898,890,54,11,.15],
  [947,857,39,23,-.29],[980,838,41,14,.07],[1027,826,34,14,-.12],
  [1063,841,68,17,-.06],[1086,824,42,11,-.11],[994,859,46,14,.16],
  [944,884,61,20,-.1],[966,900,65,11,.09],[919,906,51,12,-.13],
  [878,918,44,12,-.18],[905,923,24,9,.16],[1018,901,61,13,-.05],[1068,920,46,12,.12],[1031,915,20,9,.31],
  [1093,903,51,10,-.1],[1146,903,33,12,.15],[1092,886,48,13,-.1],
  [1131,869,58,13,-.13],[1161,849,71,14,.16],[1228,852,63,14,-.08],
  [1262,865,52,16,.2],[1234,883,39,12,-.21],[1283,895,29,16,.26],[1307,905,17,6,.21],
  [1340,877,57,13,.1],[1375,861,30,14,-.17],[1426,876,38,10,-.14],
  [1463,884,30,7,.07]
];
const bounds={x:450,y:790,w:1080,h:165};
let crown;
function makeCrown() {
  const scale=1.5;
  const canvas=()=> {
    const a=document.createElement("canvas");
    a.width=Math.ceil(bounds.w*scale);
    a.height=Math.ceil(bounds.h*scale);
    return a;
  };
  const mask=canvas(), b=mask.getContext("2d");
  b.scale(scale,scale);
  b.translate(-bounds.x,-bounds.y);
  let seed=37821;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // 固定种子，每片叶的扇缘只绘一次，风吹时移动投影，不在帧间重抽位置。
  b.fillStyle="#5871a2";
  for (const [x,y,rx,ry,tilt] of groups) {
    b.save();
    b.translate(x,y);
    b.transform(1,tilt,0,1,0,0);
    b.globalAlpha=.93;
    b.beginPath();
    b.ellipse(0,0,rx*.77,ry*.72,0,0,Math.PI*2);
    b.fill();
    const count=Math.round(12+rx*.32);
    for (let i=0;i<count;i++) {
      const a=(i+random())/count*Math.PI*2;
      const d=.66+.36*random();
      const u=Math.cos(a)*rx*d,v=Math.sin(a)*ry*d;
      const radius=7+random()*10;
      b.save();
      b.translate(u,v);
      b.scale(radius,radius*.29);
      b.rotate(a);
      b.globalAlpha=.64+.35*random();
      b.beginPath();
      b.moveTo(-.94,0);
      b.bezierCurveTo(-.36,-.16,.24,-.96,.79,-.72);
      b.quadraticCurveTo(1.19,-.53,.92,-.09);
      b.lineTo(.74,0);
      b.quadraticCurveTo(1.17,.05,.95,.48);
      b.bezierCurveTo(.66,1.1,-.11,.38,-.94,0);
      b.fill();
      b.restore();
    }
    b.restore();
  }
  // 主冠冷蓝稍深，外缘薄一层，砖缝仍可透出。
  b.save();
  b.resetTransform();
  b.globalCompositeOperation="source-in";
  const wash=b.createLinearGradient(0,17*scale,0,148*scale);
  for (const [t,c] of [[0,"#536e9e"],[.48,"#4a71ab"],[.75,"#5276b1"],[1,"#6c7396"]]) wash.addColorStop(t,c);
  b.fillStyle=wash;
  b.fillRect(0,0,mask.width,mask.height);
  b.globalCompositeOperation="destination-in";
  const fade=b.createLinearGradient(32*scale,0,1050*scale,0);
  for (const [t,a] of [[0,.62],[.17,.83],[.44,1],[.72,.99],[.89,.8],[1,.54]]) fade.addColorStop(t,"rgba(0,0,0,"+a+")");
  b.fillStyle=fade;
  b.fillRect(0,0,mask.width,mask.height);
  // 在主冠中留出分叉间的透光孔，边缘用大小不同的叶隙打散。
  b.restore();
  b.globalCompositeOperation="destination-out";
  const windows=[
    [920,855,48,12],[1039,884,42,12],[1091,862,22,7],[1201,879,37,10],
    [1324,858,19,5],[1162,836,21,5],[825,870,15,4],[776,846,14,3],
    [742,876,15,3.5],[852,904,34,10],[994,921,18,7],[953,919,18,5],
    [1048,851,8,2.4],[925,825,21,4],[736,899,12,3],[1255,868,12,3],
    [889,876,8,2],[950,864,11,2.5],[704,867,10,3.1],[1068,834,19,4.8],[696,876,6,1.8],[985,884,6,1.7],
    [1182,899,14,3],[1397,867,11,3],[1110,892,8,2.5],[628,862,9,3]
  ];
  b.fillStyle="#000";
  for(const [x,y,rx,ry] of windows) {
    b.save();
    b.translate(x,y);
    b.transform(1,(random()-.5)*.18,0,1,0,0);
    b.beginPath();b.ellipse(0,0,rx*.70,ry*.64,0,0,Math.PI*2);b.fill();
    for(let i=0;i<21;i++) {
      const a=i*2.4,d=.46+random()*.61;
      const u=Math.cos(a)*d*rx,v=Math.sin(a)*d*ry;
      b.beginPath();
      b.ellipse(u,v,Math.min(rx*.65,6+random()*12),.75+random()*Math.min(2.6,ry*.48),random()*.57-.28,0,Math.PI*2);
      b.fill();
    }
    b.restore();
  }
  // 枝梢伸进亮处，打破闭合的椭圆边缘。
  b.globalCompositeOperation="source-over";
  for (const [x,y,rx,ry] of windows) {
    b.fillStyle="#5472a6";
    if(rx<12) continue;
    const angle=random()*6.28;
    for(let i=0;i<(rx>27?9:4);i++) {
      const a=angle+(random()-.5)*2.2+(i%2?Math.PI:0);
      const u=x+Math.cos(a)*rx*(.82+random()*.41), v=y+Math.sin(a)*ry*(.78+random()*.43);
      b.save();
      b.translate(u,v);
      b.scale(Math.min(rx*.65,8+random()*17),Math.min(ry*.74,1.5+random()*2.8));
      b.rotate(.8*random()-.4+(i%2?Math.PI:0));
      b.globalAlpha=.54+.38*random();
      b.beginPath();b.moveTo(-.91,-.32);
      b.quadraticCurveTo(.1,-.62,1,-.13);
      b.lineTo(.57,.06);b.lineTo(.82,.26);
      b.quadraticCurveTo(.2,.63,-.94,.24);b.fill();
      b.restore();
    }
  }
  const result=canvas(),out=result.getContext("2d");
  // 柔化只在生成缓存时执行，远缘多一层淡淡的半影。
  out.filter="blur(4.2px)";
  out.globalAlpha=.46;
  out.drawImage(mask,0,0);
  out.filter="blur(0.54px)";
  out.globalAlpha=.9;
  out.drawImage(mask,0,0);
  return result;
}

export function drawGroundShadows(ctx,g,s,light,plant,sway) {
  const power=shadowPower(s,light);
  if(power<.006)return;
  const m=getPlateMap(g.w,g.h);
  railShadow(ctx,m,g.w,g.h,s,power);
  const r=plant.rect;
  if(!r || !plant.bakedTree || !plant.planter || s.forward<=-.35)return;
  if(!crown)crown=makeCrown();
  const sx=r.w/521, sy=Math.min(g.h/941,r.h/445);
  const root=r.x+.559*r.w;
  const lateral=Math.tanh(s.lateral*.98);
  const depth=s.forward/2.93;
  // 影心随太阳方位和高度变化。树根固定，远端的摆幅大于靠根处。
  const cx=root+sx*662*lateral-r.h*sway*.75;
  const portrait=Math.max(0,Math.min(1,(.95-g.w/g.h)/.5));
  const cy=plant.planter.backGroundY+sy*(62*depth+portrait*11);
  const skew=(lateral+.545)*.88-sway*3;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,g.h*(foot+1)/941,g.w,g.h);
  ctx.clip();
  ctx.translate(cx,cy);
  ctx.transform(sx,0,sx*skew,sy*(.67+.29*depth),0,0);
  ctx.globalAlpha=(.735-.06*portrait)*power*Math.min(1,(s.forward+.35)*1.55);
  ctx.drawImage(crown,bounds.x-1000,bounds.y-875,bounds.w,bounds.h);
  ctx.restore();
}
