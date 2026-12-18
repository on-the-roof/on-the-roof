import { shadowPower } from "./shadows.js";

// 近景与白猫共用一帧的光照。接触色始终贴底，向外偏移的日影由太阳控制。
const lights=new WeakMap();
export function contactLight(theme,shadow,light) {
  const power=shadowPower(shadow,light);
  const sun={
    x:Math.tanh(.98*shadow.lateral)/.545,
    y:Math.max(0,shadow.forward/2.93),
    power,
    ambient:1-.27*light.night-.13*light.wetness,
    ink:[37,45,68].map((v,i)=>Math.round(v-[19,19,21][i]*light.night)).join(",")
  };
  lights.set(theme,sun);
  return sun;
}

const blue="74,102,156";
function wash(rgb,a) {
  return "rgba("+rgb+","+Math.min(1,Math.max(0,a))+")";
}

// 椭圆的外缘按接触面的曲率逐渐变淡。外圈的色相保持一致，防止出现脏黑晕。
function oval(ctx,x,y,rx,ry,rgb,a,core) {
  if(a<.002)return;
  ctx.save();
  ctx.translate(x,y);ctx.scale(rx,ry);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,wash(rgb,a));
  g.addColorStop(core,wash(rgb,a*.96));
  g.addColorStop((core+1)/2,wash(rgb,a*.48));
  g.addColorStop(1,wash(rgb,0));
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// 沿真实底边画一条软带，起点往墙内压少许，避免小数缩放露出亮缝。
function seam(ctx,x,y,endX,endY,width,ink,opacity,hardness=.16) {
  const len=Math.hypot(endX-x,endY-y);
  if(len<.01||opacity<.002)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(endY-y,endX-x));
  const g=ctx.createLinearGradient(0,0,0,width);
  g.addColorStop(0,wash(ink,opacity));
  g.addColorStop(hardness,wash(ink,opacity*.93));
  g.addColorStop((1+hardness)*.5,wash(ink,opacity*.36));
  g.addColorStop(1,wash(ink,0));
  ctx.fillStyle=g;ctx.fillRect(0,-.65,len,width+.65);
  ctx.restore();
}

export function planterFoot(ctx,pm,sun) {
  const {leftX:x,backLeftX:left,backGroundY:back,groundY:y,rightEdge:right}=pm;
  const sc=pm.hBox/45;
  ctx.save();
  // 午后，前墙只有窄带落在地面；长影主要藏在猫屋和银杏影里。
  if(sun.power>.002&&sun.y>0) {
    const dx=5.3*sc*sun.x,dy=3.08*sc*sun.y;
    ctx.fillStyle=wash(blue,.36*sun.power);
    ctx.beginPath();ctx.moveTo(left,back);ctx.lineTo(x,y);ctx.lineTo(right,y);
    ctx.lineTo(right+Math.max(0,dx),y+dy);
    ctx.lineTo(x+dx,y+dy);ctx.lineTo(left+dx,back+dy);
    ctx.closePath();ctx.fill();
  }
  seam(ctx,left,back,x,y,3.5*sc,sun.ink,.25*sun.ambient);
  seam(ctx,x,y,right,y,3.05*sc,sun.ink,.25*sun.ambient);
  oval(ctx,x-1.8*sc,y-.2*sc,10*sc,3.1*sc,sun.ink,.16*sun.ambient,.28);
  ctx.restore();
}

function houseFoot(ctx,hg,sun) {
  const {sc,LF,RF,LB}=hg;
  ctx.save();ctx.translate(LF.x,LF.y);
  ctx.scale(sc,sc);
  const x=(LB.x-LF.x)/sc,y=(LB.y-LF.y)/sc;
  const end=(RF.x-LF.x)/sc,far=(RF.y-LF.y)/sc;
  // 门洞保留地砖。后墙与前墙分开压暗，前墙下缘向右微收。
  oval(ctx,10+sun.x*6,-3+sun.y,35,9,blue,.18*sun.power,.58);
  oval(ctx,-6,-5,18,9.5,sun.ink,.18*sun.ambient,.28);
  seam(ctx,x,y,-.3,y-.9,3.2,sun.ink,.57*sun.ambient);
  seam(ctx,0,0,end,far,3.65,sun.ink,.31*sun.ambient);
  seam(ctx,0,-.18,end,far-.18,1.64,sun.ink,.49*sun.ambient);
  oval(ctx,.5,.1,4.6,1.9,sun.ink,.25*sun.ambient,.32);
  oval(ctx,end-.6,far+.12,5.1,2.2,sun.ink,.30*sun.ambient,.33);
  ctx.restore();
}

function bedFoot(ctx,point,sc,sun) {
  ctx.save();ctx.translate(point.x,point.y);ctx.scale(sc,sc);
  // 坐垫中心对应母图 (354,854)。下弧在中心下方 11.2，垫底不随睡姿抬起。
  oval(ctx,12.8*Math.max(-1.16,Math.min(1.16,sun.x)),6.55+2*sun.y,28.5,6.25,blue,.73*sun.power,.83);
  oval(ctx,0,6.75,30,8.05,sun.ink,.28*sun.ambient,.54);
  oval(ctx,0,5.55,28.5,8.4,sun.ink,.60*sun.ambient,.79);
  ctx.restore();
}

function bowlFoot(ctx,point,sc,sun) {
  ctx.save();ctx.translate(point.x,point.y);ctx.scale(sc,sc);
  oval(ctx,4.6*sun.x,1.2+sun.y,13.8,3.7,blue,.36*sun.power,.63);
  oval(ctx,0,1.5,14.2,4.45,sun.ink,.35*sun.ambient,.46);
  oval(ctx,0,1.2,11.1,3.45,sun.ink,.58*sun.ambient,.71);
  ctx.restore();
}

// 地面的阴影先于物件和白猫绘制，避免进食时叠到猫脸上。收垫后不在院子里留影。
export function objectFeet(ctx,theme,hg,bed,bedScale,bowl) {
  const sun=lights.get(theme);
  if(!sun)return;
  houseFoot(ctx,hg,sun);
  if(bed)bedFoot(ctx,bed,bedScale,sun);
  bowlFoot(ctx,bowl,hg.sc,sun);
}
