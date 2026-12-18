import { eaveLight, lampLevel } from "./lamps.js";
// 画布范围对应母图 [1086,1182) × [778,846)。同一比例映射前后层、屋顶和猫的行走位置。
const layers=await Promise.all(["back","front"].map(async name=>{
  const image=new Image();
  image.src=new URL("../../assets/roof/house-"+name+".webp",import.meta.url).href;
  try {await image.decode()} catch {
    image.src=new URL("../../assets/roof/house-"+name+".png",import.meta.url).href;
    await image.decode();
  }
  return {image,canvas:document.createElement("canvas"),key:""};
}));

// 以母图的墙脚、门洞、檐口为基准，坐标单位均为母图像素。
const sourceLeft=1109.7,rightEdge=1178.12,sourceSpan=rightEdge-sourceLeft;
const sourceLow=806.05,sourceHigh=789.01;
const padTop=8;
const postX=1114.65,postY=843.14,sourceBackX=1097,sourceBackY=831.75;
const low=807.8,high=792.65,peak=780.25;

export function houseGeometry(g,pl,m) {
  const hBox=pl?.hBox ?? g.h*45/941;
  const planterLeftX=pl?.leftX ?? m.X(1021.5);
  const planterGroundY=pl?.groundY ?? g.h*847/941;
  const planterBackGroundY=pl?.backGroundY ?? planterGroundY-34*hBox/45;
  const scale=Math.min(hBox/45,g.w*.26/88);
  const side=planterLeftX-(pl?.backLeftX ?? planterLeftX-37*scale);
  const right=planterLeftX-side*11/37;
  const point=(u,v)=>({x:right+(u-1175)*scale,y:planterGroundY-4*hBox/45+(v-843)*scale});
  const RF=point(1175,842.15),LF=point(postX,postY);
  // 屋面保留排水坡度，两条进深边与花坛侧沿同向。
  const vpY=pl?.vpY??g.h*.475;
  const t=Math.max(.055,Math.min(.145,(planterGroundY-planterBackGroundY)/Math.max(40,planterGroundY-vpY)));
  const depth=(planterGroundY-hBox-vpY)*t;
  // 由母图最高点反推屋面进深。前柱和屋高保持母图比例。
  const dy=high-peak,dx=dy*side/depth;
  const left=1091.3+dx,span=rightEdge-left;
  const pitch=(low-high)/span;
  // 母图后柱占 1097 至 1100，净开口约 14.65。按花坛侧沿 37:30 换算进深，
  // 竖屏随屋檐方向缩短横向投影，宽屏不超出原稿后板。
  const wallDepth=(postX-sourceBackX)/Math.max(dx,dy*37/30);
  const backX=postX-dx*wallDepth,backY=postY-dy*wallDepth;
  const LB=point(backX,backY);
  // 前后板的外沿分别向檐角内退相同的距离，随屋檐进深一起投影。
  const boardX=backX+dx;
  const door=point((boardX+backX)/2,(postY+backY)/2-2);
  const roofLF=point(left,low),roofRF=point(rightEdge,high);
  const roofRB=point(rightEdge-dx,high-dy),roofLB=point(left-dx,low-dy);
  return {
    dx,dy,backX,backY,boardX,left,span,pitch,RF,LF,LB,
    RB:point(1175+backX-postX,842.15+backY-postY),
    RFT:point(1175,high+(rightEdge-1175)*pitch+4.3),
    LFT:point(postX,low-(postX-left)*pitch+4.7),RBT:roofRB,LBT:roofLB,
    roofLF,roofRF,roofLB,roofRB,roofThick:4.6*scale,frontW:RF.x-LF.x,
    doorCx:door.x,doorCy:door.y,doorLeftX:LB.x,hBox,sc:scale,
    planterLeftX,planterGroundY,planterBackGroundY,
    spriteRect:{...point(1086,778),w:96*scale,h:68*scale,splitU:(boardX-1086)/96,
      doorLeftX:LB.x,doorRightX:point(boardX,postY).x,doorTopY:roofLF.y+3*scale,doorCy:door.y}
  };
}

// 只在几何变化时展开一次木纹。屋面按四角插值，檐板、立柱和门洞分别取样，避免墙壁随屋顶倾斜。
function woodSurface(part,hg,front) {
  const {dx,dy,backX,backY,boardX,left,span,pitch}=hg;
  const key=[dx,dy].join('/');
  if(part.shape===key)return part.surface;
  const c=document.createElement("canvas");
  c.width=part.image.naturalWidth;c.height=part.image.naturalHeight;
  const ctx=c.getContext("2d");
  ctx.drawImage(part.image,0,0);
  const pixels=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
  const W=96*6,H=(68+padTop)*6;
  const out=ctx.createImageData(W,H),dst=new Uint32Array(out.data.buffer);
  for(let i=0;i<W;i++){
    const x=1086+(i+.5)/6;
    const frontY=low-(x-left)*pitch;
    const vEdge=1+(x-left)/dx;
    const edge=x<left?low-dy*(1-vEdge):frontY;
    for(let j=0;j<H;j++){
      const y=778-padTop+(j+.5)/6;
      let sx=x,sy=y;
      if(!front){
        // 整块后板跟随后柱移动，不横向拉伸柱边和木纹。
        if(x<backX||x>postX+1||y<edge+3.5||y>backY)continue;
        sx=sourceBackX+(x-backX);
        sy=Math.max(803,sourceBackY+(y-backY));
      }else if(y<edge){
        // 沿进深方向反推原稿木纹在屋面上的位置。
        const v=1-(frontY-y)/(dy+dx*pitch);
        const u=(x-left+dx*(1-v))/span;
        if(v<0||u<0||u>1)continue;
        sx=1090.05+19.65*v+u*(63.63+4.79*v);
        sy=794.85+11.2*v-u*(14.6+2.44*v);
      }else if(x<left){
        if(vEdge<0||y>edge+4.9)continue;
        sx=1090.05+19.65*vEdge;
        sy=794.85+11.2*vEdge+(y-edge);
      }else{
        // 檐板保持原厚。用相同的立柱脚线定位木墙，避免板缝随斜顶歪斜。
        if(x>rightEdge)continue;
        if(y<frontY+4.8){
          sx=sourceLeft+(x-left)*sourceSpan/span;
          sy=sourceLow-(sx-sourceLeft)*(sourceLow-sourceHigh)/sourceSpan+y-frontY;
        }else if(x>=boardX && x<=1175.05){
          // 只延展左沿到第一道板缝的木纹，其余板缝保持原位。
          const seam=1120.65;
          if(x<seam)sx=postX+(x-boardX)*(seam-postX)/(seam-boardX);
          const oldY=sourceLow-(sx-sourceLeft)*(sourceLow-sourceHigh)/sourceSpan;
          const step=Math.max(0,Math.min(1,(y-frontY-4.8)/12));
          sy=y+(oldY-frontY)*(1-step);
        }else continue;
      }
      const tx=Math.floor((sx-1086)*c.width/96);
      const ty=Math.floor((sy-778)*c.height/68);
      if(tx>=0&&tx<c.width&&ty>=0&&ty<c.height)dst[j*W+i]=pixels[ty*c.width+tx];
    }
  }
  c.width=W;c.height=H;ctx.putImageData(out,0,0);
  if(!front){
    // 柱后逐渐压暗，保持木纹可见，让后板隐在檐影里。
    ctx.globalCompositeOperation="source-atop";
    const shade=ctx.createLinearGradient((backX-1086)*6,0,(postX-1086)*6,0);
    shade.addColorStop(0,"rgba(87,60,57,.04)");
    shade.addColorStop(1,"rgba(63,47,53,.14)");
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,W,H);
  }
  part.shape=key;part.surface=c;
  return c;
}

export function paintHouse(ctx,hg,theme,weather,isFront) {
  const {x,w}=hg.spriteRect;
  const y=hg.spriteRect.y-padTop*hg.sc,h=hg.spriteRect.h+padTop*hg.sc;
  const part=layers[isFront?1:0],{canvas}=part;
  const dpr=Math.min(4,2*(window.devicePixelRatio||1));
  const W=Math.ceil(w*dpr),H=Math.ceil(h*dpr);
  const night=theme.w.night,dusk=theme.w.dusk;
  const key=[hg.dx,hg.dy,W,H,Math.round(night*100),Math.round(dusk*100),weather].join("-");
  if(part.key!==key){
    canvas.width=W;canvas.height=H;
    const c=canvas.getContext("2d");
    c.imageSmoothingQuality="high";
    c.drawImage(woodSurface(part,hg,isFront),0,0,W,H);
    c.globalCompositeOperation="source-atop";
    const wash=(color,alpha)=>{
      c.fillStyle=color;c.globalAlpha=Math.max(0,Math.min(1,alpha));c.fillRect(0,0,W,H);
    };
    wash("#646786",({rain:.32,fog:.21,cloudy:.17,snow:.17})[weather]||0);
    wash("#b36d62",dusk*.45);
    wash("#152445",night*.86);
    c.save();
    c.scale(W/96,H/(68+padTop));
    c.translate(-1086,padTop-778);
    eaveLight(c,hg,isFront,lampLevel(night));
    c.restore();
    part.key=key;
  }
  ctx.drawImage(canvas,x,y,w,h);
}
