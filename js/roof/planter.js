// 两层共享原图坐标。横向以左墙折角为锚，竖向以前沿为锚，窄屏裁去右端。
const [back, front] = await Promise.all(["back","front"].map(async name => {
  const img = new Image();
  img.src = new URL("../../assets/roof/planter-"+name+".webp", import.meta.url).href;
  try { await img.decode(); } catch {
    img.src = new URL("../../assets/roof/planter-"+name+".png", import.meta.url).href;
    await img.decode();
  }
  return img;
}));

export function paintLayer(ctx, pm, light, isFront) {
  const {leftX:x, backLeftX:x0, backTopY:y0, frontTopY:y, groundY:end, rightEdge:r} = pm;
  const img = isFront ? front : back;
  const width = Math.max(r-x, Math.min(pm.hBox*9.7, (r-x)*1.14));
  ctx.save();
  ctx.imageSmoothingQuality="high";
  // 在缓存画布内贴图。层间保留源稿里窄窄的搭接，避免小数坐标出现裂缝。
  const bands = [[0,115,y0,y],[115,209,y,end]];
  for (const [sy,sh,dy,bottom] of bands) {
    const h=bottom-dy+(sy===0 ? .45:0);
    if (!isFront) ctx.drawImage(img,0,sy,157,sh,x0,dy,x-x0+.6,h);
    ctx.drawImage(img,157,sy,1883,sh,x,dy,width,h);
  }
  ctx.globalCompositeOperation="source-atop";
  const fill = (color, strength) => {
    ctx.fillStyle=color;
    ctx.globalAlpha=Math.max(0,Math.min(1,strength));
    ctx.fillRect(x0-2,y0-2,r-x0+5,end-y0+5);
  };
  // 光从侧面进入，墙面一侧偏冷，土壤保留树下的阴凉。阴雨和夜间按世界光照退去。
  const shade=ctx.createLinearGradient(x,0,Math.max(x+1,r),0);
  const cold="rgba(58,65,103,.25)",warm="rgba(255,212,154,.06)";
  shade.addColorStop(0,cold);
  shade.addColorStop(.26,"rgba(74,80,117,.18)");
  shade.addColorStop(.78,warm);
  shade.addColorStop(1,"rgba(223,172,134,.04)");
  fill(shade,(.42+.58*light.sunStrength));
  if (!isFront) fill("#404665",.085);
  const foot=ctx.createLinearGradient(0,end-pm.hBox*.19,0,end);
  foot.addColorStop(0,"rgba(40,44,75,0)");
  foot.addColorStop(1,"rgba(40,44,75,.23)");
  fill(foot,1);
  fill("#636985",.20*light.weatherMute+.15*light.wetness);
  fill("#b36969",light.duskWeight*.34);
  fill("#162344",light.night*.85);
  ctx.restore();
}

// 按母图留出大块土面，簇间有疏密，三四片亮叶只在部分叶簇点出。
export function scatter(ctx,pm,p,cfg,pal,leaf,rng) {
  const {innerFrontLeftX:l,innerFrontY:y,rightEdge:r,topDepth:d} = pm;
  const w=r-l;
  const stems=cfg.trunkUs.map(u=>p.rect.x+p.rect.w*u);
  ctx.save();
  for(const tx of stems) {
    const length=Math.min(40,p.rect.w*.078);
    ctx.save();
    ctx.translate(tx,y-2.8);
    ctx.scale(length,4.2);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,"rgba(47,29,33,.65)");
    shade.addColorStop(1,"rgba(47,29,33,0)");
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  if(cfg.fall) {
    const density=Math.min(1,w/370);
    for(const [u,v,count] of [[.025,.6,4],[.115,.22,3],[.16,.7,6],[.23,.38,2],[.395,.29,3],[.49,.74,5],[.61,.38,3],[.69,.73,6],[.81,.25,2],[.92,.49,5],[.98,.81,2]]) {
      for(let i=0;i<Math.round(count*density);i++) {
        const lx=l+w*u+(rng()-.5)*Math.min(w*.09,33);
        const ly=y-d*(.085+.32*v)+(rng()-.5)*4;
        if(stems.some(tx=>Math.abs(tx-lx)<p.rect.w*.034))continue;
        const colors=rng()<.35?pal.hi:pal.mid;
        leaf(ctx,lx,ly,3.6+rng()*4.25,rng()*5.8,.36+rng()*.19,colors[i%colors.length],"rgba(53,35,38,.32)",cfg.shape);
      }
    }
  }
  ctx.restore();
}

// 只投在墙面，亮斑随太阳改变位置、方向和强度，跟随银杏轻微摆动。
export function sunFlecks(ctx,pm,rect,light,shadow,sway) {

  const power=light.sunStrength*shadow.strength*Math.max(0,1-light.weatherMute*2);
  if(power<.01)return;
  const {leftX:x,innerFrontY:y,groundY:bottom,hBox:h}=pm;
  const dir=Math.max(-1.38, Math.min(1.38,shadow.lateral*1.5));
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,pm.rightEdge-x,bottom-y);ctx.clip();
  ctx.translate(rect.centerX+rect.w*(sway*.46+dir*.042),y);
  ctx.transform(1,0,dir,1,0,0);
  ctx.scale(h/45,h/45);
  for(const [cx,cy,rx,ry,opacity] of [
    [-69,5,13,12,.32],[-61,13,5,10,.26],[-20,5,10,12,.32],
    [25,11,15,24,.49],[40,6,6,13,.38],[18,30,5,8,.27],
    [82,2,17,24,.48],[100,5,7,11,.29],[143,4,20,13,.22]
  ]){
    ctx.save();
    ctx.translate(cx,cy);ctx.scale(rx,ry);
    const glow=ctx.createRadialGradient(0,0,.29,0,0,1);
    glow.addColorStop(0,"#ffdaa0");glow.addColorStop(.62,"rgba(255,208,153,.79)");
    glow.addColorStop(1,"rgba(255,209,147,0)");
    ctx.globalAlpha=power*opacity;
    ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  ctx.restore();
}
