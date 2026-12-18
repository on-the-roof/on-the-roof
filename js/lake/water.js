import {frames} from './islets.js';
import {frame} from './gushan.js';

function sheet(w,h){
  if (typeof document === "undefined") return new OffscreenCanvas(w,h);
  const c=document.createElement("canvas");c.width=w;c.height=h;return c;
}
// 光照已在岛身上算过。这里单独控制水面受风和天气影响的反射强度。
export function opacity(calm,light,weather){
  const wet=weather==='rain'||weather==='snow' ? .45 : weather==='fog' ? .62 : 1;
  return (.61+.25*calm)*wet*(1-.61*light.night);
}

// 从调色后的透明岛层取样。把水边的青色、树冠的暖色和横向碎波分开处理。
// 每次光照变化只画一次，主循环复用湖面缓存。
function mirror(source,axes,height,extent,phase){
  const w=source.width,ground=sheet(w,source.height),g=ground.getContext('2d');
  g.filter='blur(3.6px)';g.drawImage(source,0,0);g.filter='none';
  const src=g.getImageData(0,0,w,source.height).data;
  const out=sheet(w,height),ctx=out.getContext('2d');
  const data=ctx.createImageData(w,height),p=data.data;
  const wide=phase===3;
  // 每列只取实际有叶片的部分。把树冠亮色沿水面拉开，交给水纹切断，避免整座岛翻扣进水里。
  const lit=new Float32Array(w),reach=new Float32Array(w);
  for(let x=0;x<w;x++){
    let warmth=0,total=0,top=0;
    for(let j=5;j<=144&&axes[x]-j>=0;j+=3){
      const i=((axes[x]-j)*w+x)*4;
      if(src[i+3]<90)continue;
      top=j;warmth+=Math.max(0,src[i]-src[i+2]);total++;
    }
    lit[x]=Math.min(1,warmth/(Math.max(total,10)*87));
    reach[x]=Math.min(1,top/127);
  }
  for(let x=0;x<w;x++){
    const axis=axes[x];if(axis<0)continue;
    const start=wide?axis:0;
    const weight=wide ? .92*Math.min(1,Math.max(0,(x/4+frame.left-911)/36)) : phase===1 ? .73 : .82;
    for(let k=0;k<extent;k++){
      const t=k/extent,y=start+k;
      if(y>=height)break;
      const wave=Math.sin(y*.186+phase)+.52*Math.sin(y*.51+phase)+.21*Math.cos(y*1.42);
      const off=wave*(1.4+t*4.2)+1.6*Math.sin(x*.054+y*.13);
      const u=Math.round(x+off);
      if(u<0||u>=w||axes[u]<0)continue;
      const rise=wide ? k*1.5 : Math.min(k*1.34,reach[u]*89);
      const v=Math.round(axes[u]-4-rise+(k>4 ? 2.4*wave+.9*Math.cos(y*.8) : 0));
      if(v<0||v>=source.height)continue;
      const i=4*(v*w+u),j=4*(y*w+x);
      if(!src[i+3])continue;
      const warm=lit[u]*Math.min(1,k/31)*(wide?.86+.09*Math.sin(u*.156)+.07*Math.cos(u*.078):.86+.16*Math.sin(u*.156)+.16*Math.cos(u*.078));
      const light=Math.max(0,Math.min(1,(src[i]-93)/113));
      const band=Math.max(0,Math.sin(y*.31+phase+.22*Math.sin(x*.04)))**6;
      const shimmer=.96+.04*Math.sin(y*.24+phase)+.045*Math.sin(y*.77)-band*(.12+.1*Math.sin(x*.057+y*.21));
      const length=.37+.64*reach[u];
      const fall=wide ? Math.pow(1-t,.84) : Math.max(0,1-(t/length)**2.6)*(.96-.29*t);
      const knee=Math.exp(-k/7.5);
      // 深处保留冷青，金叶多的列露出更亮的竖向倒影。着色后的源图决定昼夜颜色。
      const column=wide?.62:.84;
      const tone=src[i+1]/178;
      p[j]=src[i]*(.54+.16*light)*(1-column)+(65+111*warm)*tone*column+5;
      p[j+1]=src[i+1]*(.89+.10*warm)+(wide?9:1);
      p[j+2]=src[i+2]*.54+(wide?89:99)-36*warm+band*7;
      p[j+3]=src[i+3]*weight*Math.min(1,(1-.1*light+.11*knee)*fall*shimmer);
    }
  }
  ctx.putImageData(data,0,0);
  const softened=sheet(w,height),sg=softened.getContext('2d');
  sg.filter=wide?'blur(2.9px)':'blur(2px)';sg.drawImage(out,0,0);
  return softened;
}
// 两座小岛都从原有的岛身倒影取色。按母图里一笔笔竖向色带的范围控制深浅，
// 重叠处只取更亮的一笔。坐标以各自水线的左端为原点，单位为母图像素。
// 左、右、开始、结束、暖色分量、侧面过渡、上缘过渡、下缘过渡、向右倾斜量。
const farStrokes=[
  [3,29,0,18,.36,3,4,6,-1],[15,28,1,15,.47,3,6,6,1],
  [31,47,2,16,.35,3,5,5,1],[39,47,5,14,.55,1.5,3,4,0],
  [48,66,5,27,.58,2,5,5,2],[51,63,9,26,.64,3,5,5,-1],
  [62,75,7,29,.38,2,6,5,2],[72,75,5,28,.49,1.6,4,4,0],
  [78,91,10,22,.09,2,5,4,0],[95,114,9,25,.46,3,5,6,1],
  [100,104,3,23,.63,1.7,6,5,0],[108,112,5,22,.67,1.4,6,5,-1],
  [115,123,3,19,.51,2,6,6,0]
];
const nearStrokes=[
  [4,16,2.7,13,.89,1.8,4,3,1],[6,21,5,24,.85,2.5,4,7,4],
  [16,31,3,25,.59,2,6,6,0],[25,28,5,22,.69,1,5,5,0],
  [31,50,3,24,.77,2.4,5,5,2],[36,48,7,29,.82,3,4,6,3],
  [45,55,10,26,.54,2,6,6,0],[63,72,4,28,.75,2,6,6,1],
  [71,77,9,22,.44,2,5,6,-1],[80,85,3,24,.67,1.5,6,6,-1],
  [84,89,4,16,.36,2,5,5,-1]
];
function washIslets(base,near){
  const {width:w,height:h}=base;
  const g=base.getContext('2d'),frame=g.getImageData(0,0,w,h),p=frame.data;
  const out=sheet(w,h),ctx=out.getContext('2d'),ink=ctx.createImageData(w,h),dst=ink.data;
  const clamp=v=>Math.min(1,Math.max(0,v));
  const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
  const span=(x,a,b,r)=>ease((x-a+r)/(2*r))*ease((b-x+r)/(2*r));
  const strokes=near?nearStrokes:farStrokes;
  // 水下的颜色继续跟随光照、积雪和季节。原倒影保留细小的色差和贴岸阴面。
  const tint=new Float32Array(w);
  for(let i=0;i<w;i++){
    let a=0,v=0;
    for(let x=Math.max(0,i-12);x<Math.min(w,i+13);x+=3){
      for(let y=4;y<80;y+=4){
        const k=4*(y*w+x);
        a+=p[k+3];v+=p[k+1]*p[k+3];
      }
    }
    tint[i]=a?Math.min(1.06,v/a/177):0;
  }
  for(let j=0;j<h;j++){
    const d=(j+.5)/4;
    for(let i=0;i<w;i++){
      const k=4*(j*w+i),x=(i+.5)/4;
      const ripple=.32*Math.sin(d*1.42+x*.076)+.21*Math.sin(d*2.46+x*.029);
      const u=x+ripple*(.6+d*.039);
      let gold=0;
      for(const [a,b,top,end,l,r,t,f,s] of strokes){
        if(u<a-r-5||u>b+r+5||d<top||d>end)continue;
        const v=u-s*(d-top)/(end-top);
        const w=span(v,a,b,r)*ease((d-top)/t)*ease((end-d)/f);
        gold=Math.max(gold,l*w);
      }
      const shallow=near?span(u,3.9,88,2.2):span(u,3,124,2.6);
      const extension=near?span(u,32,52,3)*6:span(u,47,78,2.5)*9;
      const bottom=(near?24:20)+extension+1.2*Math.sin(x*.22);
      const body=ease((bottom-d)/13)*(.56-.18*ease((d-3)/17));
      const cut=near
        ?span(x,5,47,3)*span(d,11,12,.58)*.33+span(x,28,70,5)*span(d,16.3,17.8,.7)*.46
        :span(x,34,71,3)*span(d,8.6,10,.62)*.32+span(x,77,110,4)*span(d,14,15.2,.56)*.41;
      const fade=shallow*ease((h/4-d)/2);
      const left=near?1-ease((x-18)/36):0;
      const depth=ease((d-4)/8);
      const recess=near?span(x,29,74,4):span(x,45,114,6);
      const amount=fade*(1-cut)*Math.max(body+.14*depth*recess*ease((bottom-d)/10),(.69+.055*left)*gold);
      const light=tint[i]*.77+tint[Math.min(w-45,Math.max(45,i))]*.23,old=p[k+3]/255;
      const mix=old*(.31-.08*depth);
      const wash=amount*.70;
      const alpha=mix+wash;
      if(alpha<=.001)continue;
      const blend=(channel,value)=>(p[k+channel]*mix+value*light*wash)/alpha;
      const warmShallows=left*27*(1-ease(d/9));
      dst[k]=blend(0,63+warmShallows+gold*((near?166:141)+26*left*depth));
      dst[k+1]=blend(1,141+(near?49:43)*gold+8*(1-depth));
      dst[k+2]=blend(2,142-(near?62:58)*gold+15*ease((d-10)/11)-depth*recess*(near?17:30));
      dst[k+3]=255*alpha;
    }
  }
  // 一两笔横向反光借用上方树色，随整层倒影一起受风和雨雾控制。
  const lines=near?[[16,30,1.6,.85,.38],[33,48,1.4,.75,.31],[6,18,9.4,1,.19],[11,28,24.8,.95,.29],[37,51,25.3,1.32,.4],[43,55,30.8,.93,.24],[1,24,36.3,1,.26],[34,48,36.6,1,.24]]
                  :[[39,46,1.55,.82,.45],[58,66,1.7,.72,.25],[34,46,9.5,1.05,.24],[50,67,22.8,1,.19],[87,116,15.5,.85,.11]];
  for(const [a,b,y,hg,power] of lines){
    for(let j=Math.max(0,Math.floor((y-2*hg)*4));j<Math.min(h,(y+2*hg)*4);j++){
      for(let i=Math.max(0,(a-5)*4);i<Math.min(w,(b+5)*4);i++){
        const x=(i+.5)/4,k=4*(j*w+i);
        const strength=power*span(x,a,b,4)*Math.exp(-((((j+.5)/4-y+.28*Math.sin(x*.31))/hg)**2));
        const a0=dst[k+3]/255*(1-strength),total=a0+strength;
        if(total<.002)continue;
        const t=tint[Math.max(35,Math.min(w-36,i))];
        dst[k]=(dst[k]*a0+235*t*strength)/total;
        dst[k+1]=(dst[k+1]*a0+206*t*strength)/total;
        dst[k+2]=(dst[k+2]*a0+129*t*strength)/total;
        dst[k+3]=total*255;
      }
    }
  }
  // 只减淡两座小岛的水影，含末端碎光。水线、岸脚和外层天气衰减保持原样。
  const reflectionOpacity=.70;
  for(let i=3;i<dst.length;i+=4)dst[i]=Math.round(dst[i]*reflectionOpacity);
  ctx.putImageData(ink,0,0);
  return out;
}
export function lakeMirror(name,source){
  const f=frames[name],axis=(f.water-f.y)*4,near=name==='isletNear';
  const height=near?156:126;
  const base=mirror(source,new Int16Array(source.width).fill(axis),height,height,near?2:1);
  return washIslets(base,near);
}
export function reflectIsland(source){
  // 沿孤山的弯岸逐列找最后一片实色，避开桥头悬垂的枝叶。
  const {width:w,height:h}=source,p=source.getContext('2d').getImageData(0,0,w,h).data;
  const axes=new Int16Array(w).fill(-1);
  // 桥头探出水面的树梢也落在水中，沿用桥脚水位，避免岸边竖直截断。
  axes.fill((677-frame.top)*4,0,(951-frame.left)*4);
  for(let x=(943-frame.left)*4;x<w;x++){
    for(let y=h-1;y>(674-frame.top)*4;y--)if(p[(y*w+x)*4+3]>143){axes[x]=y;break}
  }
  return mirror(source,axes,h+152,152,3);
}
// 水纹靠近岸脚，越向外越短、越淡。
export function waterMarks(g,isl,alpha,seconds){
  g.save();g.translate(isl.x+isl.width*.5,isl.waterY);
  const span=isl.width*.5;
  for(const side of [-1,1])for(let k=0;k<3;k++){
    const s=span*(.97+k*.25)+Math.sin(seconds*.67+k)*1.55;
    const x=side*s,end=x-side*(10+k*4);
    const paint=g.createLinearGradient(end,0,x,0);
    paint.addColorStop(0,'rgba(224,244,255,0)');paint.addColorStop(1,'#d8eff5');
    g.globalAlpha=alpha*(1.08-k*.23);g.strokeStyle=paint;g.lineWidth=k===0?1.18:.8;
    g.beginPath();g.moveTo(end,-1-k*.64);
    g.bezierCurveTo(x+side*3,-.8-k*.34,x+side*1.5,1.4+k*.61,end,2+k*1.35);g.stroke();
  }
  g.restore();
}
