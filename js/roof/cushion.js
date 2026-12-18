// 与地面分开，便于切换日夜、移动坐垫及叠画猫身前方的布边。
const image=new Image();
image.src=new URL("../../assets/roof/cushion.webp",import.meta.url).href;
try{await image.decode()}catch{
  image.src=new URL("../../assets/roof/cushion.png",import.meta.url).href;
  await image.decode();
}
const canvas=document.createElement("canvas");
canvas.width=512;canvas.height=208;
const c=canvas.getContext("2d");
let cached="";
function fabric(theme,weather){
  const night=Math.round(theme.w.night*100),dusk=Math.round(theme.w.dusk*100);
  const key=[night,dusk,weather].join("/");
  if(cached===key)return canvas;
  c.clearRect(0,0,512,208);
  c.drawImage(image,0,0);
  c.save();
  c.globalCompositeOperation="source-atop";
  function tint(color,a){
    c.fillStyle=color;c.globalAlpha=a;c.fillRect(0,0,512,208);
  }
  tint("#768095",({rain:.33,fog:.26,cloudy:.18,snow:.21})[weather]||0);
  tint("#cc8874",dusk*.0041);
  tint("#263755",night*.0085);
  c.restore();
  cached=key;
  return canvas;
}
function shade(ctx,x,y,w,h,color){
  ctx.save();ctx.translate(x,y);ctx.scale(w,h);
  const fade=ctx.createRadialGradient(0,0,0,0,0,1);
  fade.addColorStop(0,color);fade.addColorStop(.68,color);fade.addColorStop(1,"rgba(45,48,75,0)");
  ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
// 旧布局已扣除舞台 1.005 的放大。母图中心 (354,854)，可见轮廓约 59 × 23。
export function bedScale(g){return Math.min(g.h/941/1.005,g.w/307);}
export function paintBed(ctx,theme,weather,sun,asleep,front=false,inside=false){
  ctx.save();
  ctx.imageSmoothingQuality="high";
  if(inside)ctx.scale(.35,.31);
  if(front){
    // 用同一张图的前弧盖回猫的最下缘，避免重复描一条颜色不同的线。
    ctx.beginPath();ctx.moveTo(-19,-2.1);
    ctx.bezierCurveTo(-11,1.7,10,1.7,19,-2.1);
    ctx.lineTo(19,13);ctx.lineTo(-19,13);ctx.closePath();ctx.clip();
  }
  const h=asleep?21.8:24.3;
  ctx.drawImage(fabric(theme,weather),-30,12-h,60,h);
  if(asleep&&!front)shade(ctx,0,-.2,16.3,4.1,"rgba(138,78,57,.31)");
  ctx.restore();
}
