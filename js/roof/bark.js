import {gradeLayer} from '../lake/scene-light.js';
import {gradeLayer as gradeBark} from '../world-light.js';

// 只针对 1254 方形的净叶银杏。树冠、花坛、投影和猫的遮挡仍走原路径。
const box={x:512,y:960,w:360,h:294};
const smooth=(a,b,v)=>{
  const t=Math.min(1,Math.max(0,(v-a)/(b-a)));
  return t*t*(3-2*t);
};
function sun(light){
  const {side=0,power=0}=light.bankSun||{};
  const strength=power*(1-smooth(.01,.16,light.weatherMute))*(1-light.duskWeight);
  return [strength*smooth(.02,.60,-side),strength*smooth(.12,1.4,side)];
}
export function barkKey(light){
  return sun(light).map(v=>Math.round(v*32)).join('.');
}
const maps=new WeakMap();
function materials(source){
  if(maps.has(source))return maps.get(source);
  const {x,y,w,h}=box;
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');g.drawImage(source,-x,-y);
  const data=g.getImageData(0,0,w,h).data;
  const shade=g.createImageData(w,h),dawn=g.createImageData(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const p=4*(j*w+i),r=data[p],green=data[p+1],blue=data[p+2],a=data[p+3];
    if(!a)continue;
    const tx=x+i,ty=y+j;
    const broad=tx<720;
    // 下部木质区域，避开树枝边垂下的黄叶。
    const wood=smooth(broad?982:969,broad?1015:1007,ty)*(1-smooth(78,96,green-blue))*smooth(35,49,blue);
    if(!wood)continue;
    // 亮部收回到相邻树皮的棕色，保留木纹起伏和根部暗槽。
    const excess=Math.max(0,r-164);
    const base=164+13*(1-Math.exp(-excess/15));
    const loss=Math.max(0,r-base);
    if(loss>0){
      const t=smooth(175,241,r);
      shade.data[p]=base;
      shade.data[p+1]=green-loss*(.65+.19*t);
      shade.data[p+2]=blue-loss*(.39+.20*t);
      shade.data[p+3]=255*wood;
    }
    // 早晨斜光落在另一侧。保留树根分叉，直射光从两簇树叶间透下。
    const axis=broad?628:778;
    const u=(tx-axis)/(broad?55:30),v=ty+(broad?-.71:.75)*(tx-axis);
    const side=smooth(-1.06,-.72,u)*(1-smooth(-.65,.04,u));
    const band=(at,size)=>1-smooth(size*.45,size,Math.abs(v-at));
    const strength=side*wood*(broad ? .49 : .44)*Math.max(band(broad?1101:1054,24),band(broad?1180:1122,35),band(1210,22));
    if(strength>.001){
      dawn.data[p]=r+67;dawn.data[p+1]=green+53;dawn.data[p+2]=blue+31;
      dawn.data[p+3]=255*strength;
    }
  }
  const texture=pixels=>{
    const a=document.createElement('canvas');a.width=w;a.height=h;
    a.getContext('2d').putImageData(pixels,0,0);return a;
  };
  const result={shade:texture(shade),dawn:texture(dawn)};
  maps.set(source,result);
  return result;
}
export function paintTree(source,spec,light,reuse){
  const canvas=gradeLayer(source,spec,light,reuse);
  if(source.naturalWidth!==1254||source.naturalHeight!==1254||!/\/ginkgo-pure\.(webp|png)$/.test(source.currentSrc||source.src))return canvas;
  const [afternoon,morning]=sun(light);
  if(afternoon>=.9999)return canvas;
  const m=materials(source);
  const g=canvas.getContext('2d'),barkSpec={...spec,snowFX:null,edgeBlend:false};
  g.save();g.globalCompositeOperation='source-atop';
  g.globalAlpha=1-afternoon;
  m.shadowLayer=gradeBark(m.shade,barkSpec,light,m.shadowLayer);
  g.drawImage(m.shadowLayer,box.x,box.y);
  if(morning>.001){
    g.globalAlpha=morning;
    m.dawnLayer=gradeBark(m.dawn,barkSpec,light,m.dawnLayer);
    g.drawImage(m.dawnLayer,box.x,box.y);
  }
  g.restore();
  return canvas;
}
