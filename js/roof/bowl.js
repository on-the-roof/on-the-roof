// 两层共用一个画幅，前沿只在白猫进食时盖回嘴尖。
const layers=await Promise.all(["bowl","bowl-front"].map(async name=>{
  const image=new Image();
  image.src=new URL("../../assets/roof/"+name+".webp",import.meta.url).href;
  try{await image.decode()}catch{
    image.src=new URL("../../assets/roof/"+name+".png",import.meta.url).href;
    await image.decode();
  }
  const canvas=document.createElement("canvas");
  canvas.width=512;canvas.height=320;
  return {canvas,image,key:""};
}));
// 粮在白瓷内壁以内，前沿和低头的猫另画。固定每粒的位置，避免天气切换时抖动。
function kibble(c){
  c.save();
  c.beginPath();c.ellipse(256,68,212,41,0,0,Math.PI*2);c.clip();
  c.fillStyle="#71412a";
  c.beginPath();c.ellipse(256,95,197,45,0,0,Math.PI*2);c.fill();
  const colors=["#bd7136","#d68d48","#a8562a","#cd8141","#ad5c30"];
  for(let row=0;row<3;row++){
    const count=8+row;
    for(let i=0;i<count;i++){
      const k=i+row*13;
      const x=256+(i-(count-1)/2)*39+Math.sin(k*4)*5;
      const y=54+row*24+Math.cos(k*2.7)*5+((x-256)/40)**2*1.15;
      c.save();c.translate(x,y);c.rotate(.37*Math.sin(k*1.9));
      const light=c.createLinearGradient(0,-16,0,16);
      light.addColorStop(0,"#f2bd76");
      light.addColorStop(.32,colors[k%colors.length]);
      light.addColorStop(1,"#67311d");
      c.fillStyle=light;c.beginPath();
      c.ellipse(0,0,20+Math.cos(k)*3,15,0,0,Math.PI*2);c.fill();
      c.restore();
    }
  }
  c.restore();
}

function porcelain(theme,weather,front) {
  const part=layers[front?1:0],{canvas,image}=part;
  const night=Math.round(theme.w.night*100),dusk=Math.round(theme.w.dusk*100);
  const key=[night,dusk,weather].join("/");
  if(part.key===key)return canvas;
  const c=canvas.getContext("2d");
  c.clearRect(0,0,512,320);c.drawImage(image,0,0);
  if(!front)kibble(c);
  c.save();c.globalCompositeOperation="source-atop";
  function wash(color,alpha){
    c.fillStyle=color;c.globalAlpha=alpha;c.fillRect(0,0,512,320);
  }
  wash("#8692ad",({rain:.34,fog:.24,cloudy:.18,snow:.22})[weather]||0);
  wash("#c9806b",dusk*.0043);wash("#213453",night*.0084);
  c.restore();part.key=key;
  return canvas;
}
export function paintBowl(ctx,point,sc,theme,weather,sun,front=false){
  ctx.save();ctx.translate(point.x,point.y);ctx.scale(sc,sc);
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(porcelain(theme,weather,front),-13.25,-13.6,27.2,17.2);
  ctx.restore();
}
