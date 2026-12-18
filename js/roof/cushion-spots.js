// 只在出屋或叼垫途中放晴时选址。开场沿用母图，晴天里风、光和猫的走动不改变落点。
import { getSceneGeometry } from "../camera.js";
import { sampleSkyColors, computeWorldLight, getSunShadow } from "../world-light.js";
import { assetStore } from "../assets.js";
import { drawGroundShadows, shadowPower } from "./shadows.js";
import { bedScale } from "./cushion.js";

function yard(g,h) {
  const sc=bedScale(g);
  // 整块垫子及左边放垫子的猫都在画面内，右边给门口转身留出空间。
  // 猫屋、花坛和食碗均在这条右界以外。
  const right=h.LB.x-(g.w<520?44:54)*sc;
  const left=Math.min(right,Math.max(44*sc,38,h.doorCx-360*sc));
  const top=g.railBottomY+g.floorH*.20;
  const bottom=Math.max(top+5*sc,Math.min(g.railBottomY+g.floorH*.66,
    g.h-(left<200?52:16)-14*sc));
  return {left,right,top,bottom,sc};
}

// 复用天台自己的投影，在小画布上只画阴影，按垫子覆盖的范围比较明暗。
function sunlight(g,area) {
  const sky=sampleSkyColors(getSceneGeometry(g.w,g.h));
  const light=computeWorldLight(sky),shadow=getSunShadow(sky);
  const power=shadowPower(shadow,light);
  if(power<.006)return ()=>0;
  const {left,right,top,bottom,sc}=area;
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil((right-left)/sc+64);
  canvas.height=Math.ceil((bottom-top)/sc+28);
  const ctx=canvas.getContext("2d");
  ctx.scale(1/sc,1/sc);
  ctx.translate(32*sc-left,14*sc-top);
  drawGroundShadows(ctx,g,shadow,light,assetStore.plant,0);
  const {data,width}=ctx.getImageData(0,0,canvas.width,canvas.height);
  return (x,y)=>{
    const col=32+Math.round((x-left)/sc),row=14+Math.round((y-top)/sc);
    let shade=0;
    for(const dy of [-6,0,6])for(const dx of [-20,-10,0,10,20])
      shade+=data[4*((row+dy)*width+col+dx)+3];
    return 1-shade/(15*255);
  };
}

function setSpot(g,bed,area,x,y) {
  const {left,right,top,bottom}=area;
  bed.rx=x/g.w;
  bed.depth=(y-g.railBottomY)/g.floorH;
  bed.spot={w:g.w,h:g.h,u:(x-left)/Math.max(.01,right-left),v:(y-top)/(bottom-top)};
}

function clearance(x,y,ball,sc) {
  return Math.hypot((x-ball.x)/(32*sc+14*ball.scale),(y-ball.y)/(13*sc+14*ball.scale));
}

export function chooseSpot(g,bed,h,ball) {
  const area=yard(g,h);
  const {left,right,top,bottom,sc}=area;
  const sun=sunlight(g,area);
  // 五次中约有一次会走远些。窄屏按实际可用空间收短，避开上一次的位置。
  const far=Math.random()<.2;
  const reach=Math.min((g.w<520?16:148)*sc,(right-left)*.68);
  let best=null;
  for(let i=0;i<10;i++)for(let j=0;j<6;j++){
    // 近处、远处各取一半样本，手机上优先靠门且不压住入口的那几块砖。
    const u=((i%5)+Math.random())/5;
    const x=right-(i<5?u*reach:reach+u*(right-left-reach));
    const y=top+(bottom-top)*(j+Math.random())/6;
    if(clearance(x,y,ball,sc)<1)continue;
    const apart=Math.hypot(x-bed.rx*g.w,2.5*(y-g.railBottomY-bed.depth*g.floorH));
    const repeat=apart<Math.min(47*sc,.3*reach+.36*(bottom-top));
    const near=right-x<reach;
    // 同一距离内更喜欢阳光，留一些随机性，避免反复挑中同一处光斑。
    const score=(repeat?0:3)+(near===far?0:4)+2.4*sun(x,y)+Math.random();
    if(!best||score>best.score)best={x,y,score};
  }
  if(best)setSpot(g,bed,area,best.x,best.y);
  else findSpace(g,bed,area,ball,right,top);
}

// 重新布局沿用同一个相对落点。换画幅后若碰到毛线球，找最近的空位。
export function restoreSpot(g,bed,h,ball) {
  const area=yard(g,h);
  const {left,right,top,bottom,sc}=area;
  const x=left+bed.spot.u*(right-left),y=top+Math.max(0,Math.min(1,bed.spot.v))*(bottom-top);
  if(bed.spot.w===g.w && bed.spot.h===g.h)return;
  if(clearance(x,y,ball,sc)>=1){setSpot(g,bed,area,x,y);return;}
  findSpace(g,bed,area,ball,x,y);
}

// 小屏上毛线球有时会占据整片首选区域。先找同一区域内的空位，必要时再向护栏或前景挪。
function findSpace(g,bed,area,ball,x,y) {
  const {left,right,top,bottom,sc}=area;
  let best=null;
  for(let i=0;i<=10;i++)for(let j=-1;j<=7;j++){
    const px=left+(right-left)*i/10;
    const py=j<0?g.railBottomY+6*sc:j>6?g.h-18*sc:top+(bottom-top)*j/6;
    const gap=clearance(px,py,ball,sc);
    const cost=Math.hypot(px-x,(py-y)*2.5)+(j<0||j>6?g.w:0)+(gap<1?4*g.w*(2-gap):0);
    if(!best||cost<best.cost)best={x:px,y:py,cost};
  }
  setSpot(g,bed,area,best.x,best.y);
}
