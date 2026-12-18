// 转场期间水岸不动。以最近一次精算的水纹为底，按当前天光重着色，
// 避免从大画布逐帧读回像素。每层只有一份底图和一张可复用的着色画布。
const mirrors=new Map();

// 慢拖时两个输入事件可能相隔超过主站的 60 毫秒。按住期间不反复重算，
// 仅控制倒影缓存，不接管时钟、手势和切歌的状态。
const slider=document.getElementById("timeSlider");
let pointer=null;
let touched=false;
slider?.addEventListener("pointerdown",e=>{if(e.isPrimary){pointer=e.pointerId;touched=false;}});
let lastInput=-Infinity;
slider?.addEventListener("input",()=>{
  touched=pointer!==null;
  lastInput=performance.now();
});
function release(e){
  if(e.pointerId===pointer)pointer=null;
}
window.addEventListener("pointerup",release,true);
window.addEventListener("pointercancel",release,true);
window.addEventListener("blur",()=>{pointer=null;});

function relight(slot,light){
  const {image,origin}=slot;
  const out=slot.canvas??=document.createElement("canvas");
  if(out.width!==image.width)out.width=image.width;
  if(out.height!==image.height)out.height=image.height;
  const ctx=out.getContext("2d");
  const exposure=l=>l.ambientExposure*(1-.24*l.backlit)*(1-.12*l.wetness);
  const brightness=Math.pow(exposure(light)/exposure(origin),.76);
  const saturation=(1-.42*light.night-.26*light.weatherMute)/(1-.42*origin.night-.26*origin.weatherMute);
  ctx.save();
  ctx.globalCompositeOperation="copy";
  ctx.filter="brightness("+brightness.toFixed(3)+") saturate("+saturation.toFixed(3)+")";
  ctx.drawImage(image,0,0);
  ctx.filter="none";
  ctx.globalCompositeOperation="source-atop";
  const amount=Math.min(.4,Math.abs(light.night-origin.night)*.23+
    Math.abs(light.duskWeight-origin.duskWeight)*.14+Math.abs(light.weatherMute-origin.weatherMute)*.24);
  if(amount>.001){
    ctx.globalAlpha=amount;
    ctx.fillStyle="rgb("+light.ambientColor.map(c=>Math.round(c*255)).join(",")+")";
    ctx.fillRect(0,0,out.width,out.height);
  }
  ctx.restore();
  return out;
}

let worker;
let serial=0;
let supported=typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined" && typeof createImageBitmap==="function";
const heavy=new Set(["sudi","isletFar","isletNear","gushan"]);

// 每层只认最新一次请求。连续切歌、拖动滑块或接管天气时，释放过期结果。
function finish(name,id,bitmap){
  const slot=mirrors.get(name);
  if(slot?.job?.id!==id){bitmap?.close();return;}
  const {render,light,store}=slot.job;
  slot.job=null;
  const image=bitmap??render();
  const ctx=slot.canvas.getContext("2d");
  ctx.save();
  ctx.globalCompositeOperation="copy";
  ctx.drawImage(image,0,0);
  ctx.restore();
  slot.image.close?.();
  slot.image=image;
  slot.origin=light;
  store.readyVersion++;
}

function disableWorker(){
  supported=false;
  worker?.terminate();
  worker=null;
  for(const [name,slot] of mirrors)if(slot.job)finish(name,slot.job.id);
}

async function refine(name,slot,job,sources){
  const images=[];
  try{
    if(!worker){
      worker=new Worker(new URL("./water-worker.js",import.meta.url),{type:"module"});
      worker.onmessage=({data})=>finish(data.name,data.id,data.bitmap);
      worker.onerror=disableWorker;
    }
    for(const source of sources)images.push(await createImageBitmap(source));
    if(slot.job===job){
      worker.postMessage({name,id:job.id,images},images);
      return;
    }
  }catch{
    if(slot.job===job)disableWorker();
  }
  for(const image of images)image.close();
}

// 冷启动用原算法。快速变光时按底图调色，落定后分帧提交精算。
// 不支持后台画布的浏览器也不会把所有水影堆在同一帧。
export function reflectionPass(moving,store){
  moving ||= (pointer!==null && touched) || performance.now()-lastInput<90;
  let restored=false;
  return {
    pending:false,
    preview(name){
      const slot=mirrors.get(name);
      if(!slot)return false;
      if(moving)return true;
      if(!slot.preview)return false;
      if(restored){this.pending=true;return true;}
      restored=true;
      return false;
    },
    paint(name,light,preview,render,source,near){
      const slot=mirrors.get(name)??{};
      const settle=slot.preview&&!preview;
      slot.job=null;
      slot.preview=preview;
      if(preview){
        const canvas=relight(slot,light);
        return slot.sheet?{...slot.sheet,canvas}:canvas;
      }
      if(settle && supported && heavy.has(name)){
        relight(slot,light);
        slot.job={id:++serial,light,render,store};
        refine(name,slot,slot.job,near?[source,near]:[source]);
        return slot.canvas;
      }
      const value=render();
      slot.image?.close?.();
      slot.image=value.canvas??value;
      slot.sheet=value.canvas?value:null;
      slot.origin=light;
      mirrors.set(name,slot);
      return value;
    }
  };
}
