// 坐标按 1672 × 941 的定稿记录。中段被银杏遮住，沿用两座石桥的原始横向锚点。
export const left=874,right=1730,unit=(right-left)/2880;
const width=2880,height=320;
const anchors=[[874,451.9],[925,459.1],[976,465.3],[1026,472.6],[1078,479.1],
  [1120,483.8],[1265,505],[1444,533.7],[1558,550.2],[1610,557.8],[1672,566.1],[1730,574.1]];
export function water(x){
  for(let i=1;i<anchors.length;i++){
    const [a,b]=anchors[i-1],[c,d]=anchors[i];
    if(x<=c)return b+(x-a)*(d-b)/(c-a);
  }
  return anchors.at(-1)[1];
}
const top=water(left)-72*unit;
const slope=(water(right)-water(left)-187*unit)/(right-left);
const rawY=(x,y)=>(y-top-(x-left)*slope)/unit;
const roadWidth=x=>1.85+4.25*((x-left)/(right-left));
const bridges=[[left+901*unit,19.7,5.35,8.5,4.3],[left+1915*unit,23.3,7.5,10.6,6]];
function deck(x){
  let y=water(x)-roadWidth(x);
  for(const [center,r,h] of bridges){
    const t=(x-center)/r;
    if(Math.abs(t)<1)y-=h*(1+Math.cos(Math.PI*t))*.5;
  }
  return y;
}
function stone(x,extra=0){
  for(const [center,,,r,h] of bridges){
    const t=(x-center)/(r+extra);
    if(Math.abs(t)<1)return water(x)-(h+extra)*Math.sqrt(1-t*t);
  }
  return water(x);
}
function canvas(h=height){
  if(typeof document==="undefined")return new OffscreenCanvas(width,h);
  const c=document.createElement('canvas');c.width=width;c.height=h;return c;
}
function brush(c){
  const g=c.getContext('2d');
  g.setTransform(1/unit,-slope/unit,0,1/unit,-left/unit,(left*slope-top)/unit);
  return g;
}
function fill(g,d,color){
  g.fillStyle=color;g.fill(new Path2D(d));
}
function wash(g,h,colors){
  const p=g.createLinearGradient(-.08,0,.12,h);
  colors.forEach((col,i)=>p.addColorStop(i/(colors.length-1),col));
  return p;
}
function strip(g,a,b,floor,base,color){
  g.beginPath();
  for(let x=a;x<=b;x+=.25)g.lineTo(x,floor(x));
  for(let x=b;x>=a;x-=.25)g.lineTo(x,base(x));
  g.closePath();g.fillStyle=color;g.fill();
}
// 画面两端按母图逐簇定位。中心横坐标、树顶、冠宽、树下透光高度、倾向和前后排。
const grove=[
  [880,444.7,12,1,.5],[891,443,12,.7,-1],[899,440.2,10.5,.5,1],
  [903,444.8,10,1.3,0,1],[915,445.1,12,.25,-.4],[928,447.6,12,.9,0],
  [932,445.4,10,1.25,.6],[943,452,8.2,1.6,.4],[951,451.5,12,1.6,-.4,1],[957,446.9,20,1.3,-.6],
  [975,452.6,13,1.3,-.4,1],[982,446.8,15,2.1,-1],[994,450,17,1.45,.7],
  [1010,456.7,13,1.3,.3,1],[1016,450.5,16,2,-.6],[1023,453,13,2.2,-.5],[1017,454,14,2.3,1,1],
  [1038,454.4,18,1.9,-1],[1045,450.5,14,2.3,1],[1060,454.1,21,3.4,.8],[1050,457.2,16,1.8,-.7,1],
  [1079,461.4,13,2.5,-.2],[1087,459.2,17,3.1,-.6],[1093,463,16,2.6,-1.1,1],
  [1103,471,9.3,1.8,.2],[1116,457,20,3.1,.7],[1125,458,14,3,-.8,1],
  [1168,470,18,2.9,.7],[1178,467,20,3.5,1.2],[1188,475,12,1.9,-.6,1],
  [1201,469,22,3.6,-1],[1209,472,16,2.8,1],[1228,479,19,2.1,1,1],
  [1241,471,22,3.1,-.8],[1255,476,19,2.5,-1.2],[1264,483,15,3,.8,1],
  [1285,477,22,4,-1.2],[1295,481,21,3.4,-.5],[1305,485,18,3.2,.5,1],
  [1326,489,18,3.6,1.2],[1339,480,28,3.3,-1.2],[1354,485,23,3.4,-.4],
  [1367,496,22,3.5,.7,1],[1389,490,25,3,-1.1],[1402,496,23,2.7,.6,1],[1417,489,20,4,.2],
  [1469,499,19,3.2,1],[1484,493,28,4.6,-1.4],[1496,501,26,3.2,-1,1],
  [1512,501,27,4.5,.7],[1527,508,17,3.8,-1],[1542,516,23,4.1,1.5],
  [1563,527.6,19,3.2,.7,1],[1572,524.4,22,4,-1.2],[1582,527.8,17,4.6,1],
  [1600,521.3,19,3.2,-1.1],[1614,515.5,26,4.2,.7],[1629,520.6,19,5,-1],
  [1613,525.2,18,4.4,-.9,1],[1631,522,23,4.4,-1.5,1],
  [1650,510.9,25,4,.8],[1662,510.2,26,5.3,-.9],[1654,527,19,5.4,-.9,1],[1665,528.3,17,4.1,1.3,1],
  [1684,514,28,4.6,-1.1],[1699,522,22,4,-1,1],[1718,521,23,3,1]
];
function willow(g,[x,y,w,gap,tilt,front],i){
  const foot=deck(x)+(front ? .56:.23)*roadWidth(x);
  const h=foot-gap-y,k=(x-left)/(right-left);
  g.save();g.translate(x,foot);
  g.scale((x===1600||x===1650||x===1662 ? .49:1)*(.62+k*1.05),foot-y);
  if(![1629,1614,1016,928].includes(x))fill(g,'M-.68 0Q-.17 -.24 -.76 -.54L.17 -.58Q.24 -.21 .58 0Z',k<.4?'#6b716d':'#625760');
  g.restore();
  g.save();g.translate(x,y);g.transform(w,0,tilt,h,0,0);
  if(i%3===2)g.scale(-1,1);
  const shade=front?['#d1c45c','#9fa859','#7b9268','#587f72']:['#dfce64','#b4b459','#8fa061','#719076'];
  fill(g,'M-.49 .83Q-.54 .54 -.38 .32Q-.35 .13 -.2 .14Q-.05 -.06 .08 .04Q.27 .02 .31 .2Q.56 .33 .47 .87L.37 .79L.32 .94L.19 .86L.12 .95L0 .87L-.11 .96L-.24 .82L-.38 .92Z',wash(g,.97,shade));
  // 弧形叶束留出青绿阴面，远端只读出大的明暗关系。
  const n=w<13?3:5;
  for(let j=0;j<n;j++){
    const a=(j/(n-1)-.5)*.82,b=a*.63;
    const start=.12+.64*a*a+.04*Math.cos(i+j),tip=.94+.06*Math.sin(7*i+4*j)-.46*a*a;
    g.fillStyle=wash(g,tip,[j%2?'#dfce60':'#b4b651',shade[1],shade[3]]);
    g.beginPath();g.moveTo(b,start);g.bezierCurveTo(a-.13,.4,a-.09,tip-.16,a,tip);
    g.quadraticCurveTo(a+.16,.48,b,start);g.fill();
  }
  g.scale(1,(front ? .92:.82)+.14*Math.sin(i*5.4));
  const sun=wash(g,.75,[i%3?'#f2d860':'#e8d45d','#d3c453','#96a350']);
  fill(g,i%2?
    'M-.5 .68Q-.48 .21 -.29 .2Q-.22 .065 -.12 .11Q.01 -.07 .12 .06Q.32 .02 .36 .25Q.48 .29 .48 .51Q.34 .32 .25 .35L.31 .59Q.16 .35 .07 .32Q.16 .53 .08 .72Q.03 .39 -.05 .3Q-.23 .4 -.21 .71Q-.32 .52 -.22 .32Q-.41 .48 -.42 .74L-.44 .51Z':
    'M-.48 .73Q-.48 .29 -.29 .22Q-.18 .02 -.07 .07Q.06 -.06 .15 .08Q.34 .07 .39 .26Q.46 .31 .46 .49L.31 .33L.34 .55Q.26 .34 .16 .31Q.23 .45 .17 .59Q.08 .23 -.02 .29Q-.09 .34 -.09 .74Q-.2 .53 -.12 .27Q-.3 .36 -.32 .68L-.34 .4Z',sun);
  if(w>14){
    g.globalAlpha=.72;
    fill(g,'M-.38 .82Q-.42 .31 -.05 .17Q-.3 .42 -.38 .82M.08 .74Q.18 .43 .04 .27Q.29 .37 .08 .74M.39 .72Q.38 .3 .2 .2Q.48 .3 .39 .72Z',wash(g,.8,['#b7b45c','#849960','#67886b']));
    fill(g,'M-.51 .79Q-.51 .27 -.24 .17Q-.42 .45 -.51 .79M-.23 .62Q-.22 .14 .02 .14Q-.13 .27 -.23 .62M-.02 .11Q.22 .11 .15 .53Q.09 .29 -.02 .11Z',sun);
    g.globalAlpha=.8;
    fill(g,'M-.42 .6Q-.41 .14 -.12 .16Q-.33 .27 -.42 .6M-.26 .5Q-.23 .08 .06 .09Q-.17 .2 -.26 .5M.07 .11Q.31 .1 .3 .47Q.22 .21 .07 .11Z',wash(g,.53,['#f8de6c','#e2cb56','#bec052']));
  }
  g.restore();
}

// 只接合远岸前的第一段石驳岸。桥孔、行人脚点、前后排柳树和水影仍使用苏堤原坐标。
function landing(g){
  const ink=g.createLinearGradient(left,0,left+33,0);
  ink.addColorStop(0,'#d9d684');ink.addColorStop(.38,'#ddd394c4');ink.addColorStop(1,'#e8c89f00');
  strip(g,left,left+33,x=>deck(x)-Math.max(0,1-(x-left)/5)*1.15,x=>water(x)-.14,ink);
}
// 堤头的几棵柳树距离最远，迎水一面折成淡青，树梢向左舒展。
function landingLeaves(g,x,y,w,depth){
  g.save();g.translate(x,y);g.scale(w,(deck(x)-y)*.96);
  g.globalAlpha=.69*depth;
  fill(g,'M-.54 .89Q-.51 .22 -.33 .24Q-.26 .05 -.1 .14Q-.02 -.09 .18 .09Q.39 .06 .47 .47Q.23 .28 .17 .48Q-.03 .22 -.16 .65Q-.28 .41 -.36 .83Z',wash(g,.95,['#f3d964','#c8c46b','#92af89']));
  g.globalAlpha=.76*depth;
  fill(g,'M-.53 .93Q-.43 .28 -.19 .48Q-.09 .23 .03 .41Q.25 .18 .48 .61L.41 .93L.19 .83L.04 1L-.13 .86L-.29 .97Z',wash(g,1,['#cfcf78','#aeb989','#73a4af']));
  g.restore();
}

function pave(g,sun){
  strip(g,left,right,deck,stone,'#8b8182');
  strip(g,left,right,deck,x=>stone(x,.76)-.39,'#d5b59e');
  strip(g,left,right,deck,x=>deck(x)+roadWidth(x)*.62,'#f1cba6');
  const power=Math.max(0,Math.min(1,sun?.power||0));
  if(power>.005){
    g.save();
    g.globalAlpha=power;
    strip(g,left,right,deck,x=>deck(x)+roadWidth(x)*.3,'#ffebbf');
    strip(g,left,right,deck,stone,'transparent');g.clip();
    const side=Math.tanh(sun.side);
    for(const [x,y,w,,,front] of grove){
      const u=x+side*w*.32;
      g.globalAlpha=power*(front ? .24:.40)*(x<1128 ? .44:1);
      g.fillStyle='#687796';g.beginPath();
      g.ellipse(u,deck(u)+roadWidth(u)*.31,w*.45,roadWidth(u)*.24,.117,0,Math.PI*2);g.fill();
    }
    g.restore();
  }
}
let source;
function layers(){
  if(source)return source;
  const back=canvas(),front=canvas();
  const bg=brush(back),fg=brush(front);
  grove.forEach((tree,i)=>{
    const g=tree[5]?fg:bg;
    if(tree[0]>983)return willow(g,tree,i);
    const [x,y,w,gap,tilt,front]=tree;
    const depth=Math.max(0,1-(x-left)/112);
    g.save();g.globalAlpha=1-.24*depth;
    willow(g,[x,y,w,gap*.8,tilt-1.1*depth,front],i);
    g.restore();
    landingLeaves(g,x,y,w,depth);
  });
  const road=[];
  for(let i=0;i<=width;i+=2){
    const x=left+i*unit;
    road.push([i,rawY(x,deck(x)+roadWidth(x)*.29)]);
  }
  source={back,front,road};
  return source;
}

// 逐列按实际落水点取样。叶影向上提，省去完整树干的二次镜像，零星水平水纹穿过下缘。
export function reflect(back,front){
  source??={};
  const merged=source.merged??=canvas(),g=merged.getContext('2d');
  g.clearRect(0,0,width,height);
  g.drawImage(back,0,0);g.drawImage(front,0,0);
  const blur=source.blur??=canvas(),b=blur.getContext('2d',{willReadFrequently:true});
  b.clearRect(0,0,width,height);
  b.filter='blur(4px)';b.drawImage(merged,0,0);
  const src=b.getImageData(0,0,width,height).data;
  const out=source.out??=canvas(176),r=out.getContext('2d'),data=source.data??=r.createImageData(width,out.height);
  const p=data.data;
  p.fill(0);
  const axis=source.axis??=Float32Array.from({length:width},(_,i)=>{
    const x=left+i*unit;return rawY(x,water(x));
  });
  for(let i=0;i<width;i++){
    const t=i/width,d=48+108*t,offset=Math.round(axis[i]-72-187*t)+16;
    for(let k=0;k<d;k++){
      const y=k+offset,phase=y+.475*i;
      const u=i+Math.round(1.6*Math.sin(phase*.36)+.85*Math.sin(phase*.74));
      if(u<0||u>=width||y<0||y>=out.height)continue;
      const v=Math.round(axis[u]-Math.min(k*(.68+.2*t),23+79*t)-(4+12*t)-1.4*Math.sin(phase*.35));
      if(v<0||v>=height)continue;
      const a=(u+v*width)*4,j=(i+y*width)*4;
      const alpha=(1-(k/d)**2.1)*(.89+.07*Math.sin(phase*.27)+.04*Math.sin(phase*.79))*(1-.35*k/d);
      p[j]=src[a]*.96;p[j+1]=src[a+1]*.98;p[j+2]=src[a+2]*.86+25;
      p[j+3]=src[a+3]*alpha*(.79+.18*Math.cos(i*.17))*Math.min(1,i/28);
    }
  }
  r.putImageData(data,0,0);return out;
}
export function bakeSudi(entry,light,grade,mirror){
  const {road,back,front}=layers();
  const spec={...entry.spec,road,edgeBlend:false,calibration:{exposure:1,contrast:1,saturation:1}};
  const bank=source.bank??=canvas();
  const g=bank.getContext('2d');g.resetTransform();g.clearRect(0,0,width,height);brush(bank);
  pave(g,light.bankSun);landing(g);
  g.resetTransform();g.drawImage(back,0,0);
  entry.baked=grade(bank,spec,light,entry.baked);
  const near=grade(front,spec,light,entry.autumn?.near);
  entry.autumn={spec,near,mirror:mirror(()=>reflect(entry.baked,near),near)};
}
export function drawReflection(g,entry,cam,light,state){
  if(!entry.autumn)return;
  g.save();
  const calm=1-Math.min(1,state.windSpeed/10);
  g.globalAlpha=(.28+.33*calm)*(1-.69*light.night)*(1-.74*light.weatherMute);
  g.transform(cam.w/width,(cam.y1-cam.y0)/width,0,cam.h/height,cam.x0,cam.y0);
  g.drawImage(entry.autumn.mirror,0,-16);g.restore();
}
