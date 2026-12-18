// 第三版母图 1672 × 941。横向每 8 像素记一处轮廓，单位为从画面顶部向下的像素。
// 银杏挡住的中右段按邻近山势补绘。镜头转动只移动投影，不重新描山。
const west=[
  404,405,407,408,409,411,408,407,404,402,400,400,401,403,405,407,411,413,414,415,
  416,415,415,414,413,411,410,407,405,403,402,401,401,403,404,405,407,409,410,411,
  412,414,415,415,417,417,418,417,415,414,413,411,410,408,408,407,408,409,409,410,
  412,411,408,406,401,398,396,393,391,389,387,386,387,389,391,394,397,399,402,405,
  408,408,407,406,405,404,404,403,403,405,405,407,408,408,409,409,411,412,413,414,
  413,412,411,409,408,405,403,401,397,395,394,393,392,393,393,396,399,401,404,406,
  408,410,411,409,407,405,403,401,400,397,394,393,393,392,394,396,398,399,401,401,
  399,397,395,392,391,388,388
];
const east=[413,411,410,408,406,405,405,404,406,407,409,411,412,412,411,410,409,408];
const clamp=v=>Math.min(1,Math.max(0,v));
function smooth(t){
  t=clamp(t);
  return t*t*(3-2*t);
}
function heightAt(row,x){
  const t=Math.max(0,Math.min(row.length-1,x/8)),i=Math.floor(t),s=t-i;
  const a=row[Math.max(0,i-1)],b=row[i],c=row[Math.min(row.length-1,i+1)],d=row[Math.min(row.length-1,i+2)];
  return b+.5*s*(c-a+s*(2*a-5*b+4*c-d+s*(3*(b-c)+d-a)));
}

// 校正中央岸线偏低的 7 像素，塔灯和山体共用原相机坐标。
export const bankLift=22/380;
const W=5120,H=380,unit=941*.132*1.005/H,x0=836-W*unit/2;
const y0=470.5+(941*(.475-.5)+2)*1.005-(312+bankLift*H)*unit;
const screenX=x=>(x-x0)/unit,screenY=y=>(y-y0)/unit;
function canvas(w,h){
  const c=document.createElement("canvas");
  c.width=w;c.height=h;
  return c;
}
// 全景共用一个坐标系，每层只分配有内容的矩形。镜头平移时不重新生成笔触。
function sheet(name,depth,top,bottom,left=0,right=W){
  const x=Math.floor(left),y=Math.floor(screenY(top));
  const raw=canvas(Math.ceil(right)-x,Math.ceil(screenY(bottom))-y);
  return {name,depth,x,y,raw};
}
function brush(layer,target=layer.raw){
  const g=target.getContext('2d');
  g.setTransform(1/unit,0,0,1/unit,-x0/unit-layer.x,-y0/unit-layer.y);
  return g;
}
function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
function curve(p,x){
  let j=2;
  while(j<p.length-2&&x>p[j])j+=2;
  const t=clamp((x-p[j-2])/(p[j]-p[j-2]));
  return p[j-1]+(p[j+1]-p[j-1])*t;
}
function oval(g,x,y,w,h,angle,color){
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,angle,0,Math.PI*2);g.fill();
}
function band(g,a,b,colors,horizontal=false){
  const t=horizontal?g.createLinearGradient(a,0,b,0):g.createLinearGradient(0,a,0,b);
  colors.forEach(([v,c])=>t.addColorStop(v,c));return t;
}
// 山谷内部沿三道不同的折线走。外轮廓由最接近天际线的那一层接管。
const crest=[1168,388,1186,390,1226,405,1278,411,1330,398,1360,400,1410,412,1460,405,1498,409,1536,413];
const ridges=[
  [0,404,44,410,93,416,154,415,260,400,310,408,349,419,365,418,441,407,485,412,535,404,604,413,651,407,718,403,800,413,895,392,982,411,1051,392,1112,401,1190,410,1280,411,1343,397,1410,412,1460,405,1501,409,1540,413,1580,417,1635,412,1677,407],
  [0,418,45,410,93,400,150,414,206,421,254,422,290,416,318,411,366,417,401,422,439,415,473,408,535,418,650,424,692,417,744,412,788,420,829,426,889,414,926,419,984,410,1025,417,1110,404,1177,404,1214,412,1280,419,1350,415,1410,412,1460,421,1539,412,1582,404,1634,411,1677,419],
  [0,437,177,441,333,438,388,427,420,424,462,415,484,410,533,394,568,385,640,407,665,416,695,422,747,430,803,437,900,441,954,431,1014,417,1041,413,1082,408,1112,400,1170,388,1220,407,1280,424,1370,423,1490,428,1550,434,1677,427]
];
// 山谷内缘用母图坐标单独定位。正值表示中山低于远山，负值表示中山遮住远山。
// 仅校正后两层，塔后主峰和前山的坐标保持原样。
const valleys=[
  [125,154,435,456,
   [125,-9,154,-1,160,0,174,3,191,7,205,11,219,12,236,17,246,19,254,20,268,16,285,11,294,6,306,1,315,-2,345,-6,366,-1,381,3,398,6,414,5,426,7,436,10,456,16]],
  [643,668,1084,1108,
   [643,22,681,21,699,17,716,13,730,8,743,4,751,4,760,6,780,6,798,7,815,13,826,16,844,18,859,20,874,21,894,23,907,23,924,22,940,15,956,8,974,1.5,987,3,1003,7,1016,8,1034,11,1056,16,1084,16,1108,13]]
];
function ridge(n,x){
  const heights=ridges.map(row=>curve(row,x));
  const top=outline(x);
  let gap=heights[n]-Math.min(...heights);
  if(n<2)for(const [a,b,c,d,offsets] of valleys){
    if(x<=a||x>=d)continue;
    const weight=smooth((x-a)/(b-a))*smooth((d-x)/(d-c));
    // 平滑交会处，让淡远的山脊比前景林梢更平缓。
    const delta=(curve(offsets,x-4)+2*curve(offsets,x)+curve(offsets,x+4))*.25;
    const target=Math.max(0,n===0?-delta:delta);
    gap+=weight*(target-gap);
  }
  return top+gap;
}
const palettes=[
  [[0,'#93c3f7'],[.38,'#92c4f7'],[1,'#a0ccf1']],
  [[0,'#71b3ed'],[.42,'#77b4ee'],[1,'#95c4e7']],
  [[0,'#5ba3e0'],[.43,'#5ba5e3'],[.65,'#64a9e0'],[1,'#83bddc']]
];
function outline(x){
  return x<=1168?heightAt(west,x):x>=1536?heightAt(east,x-1536):curve(crest,x);
}
function mountain(n){
  const layer=sheet(['远山','中山','近山'][n],[.89,.67,.48][n],381,447);
  const g=brush(layer),rng=random(275+n);
  const noise=[0,0],edge=new Float64Array(W),roughness=[.14,.34,1][n];
  g.beginPath();
  for(let u=0;u<W;u++){
    const x=x0+unit*u;
    const y=ridge(n,x);
    noise[0]=noise[0]*.77+(rng()-.5)*.62;
    noise[1]=noise[1]*.94+(rng()-.5)*.21;
    // 前山保留树梢的毛边，后两道山只留较缓的笔触。
    edge[u]=y+(noise[0]+noise[1])*roughness;
    g.lineTo(x,edge[u]);
  }
  g.lineTo(1678,446);g.lineTo(-6,446);g.closePath();g.clip();
  g.fillStyle=band(g,390,440,palettes[n]);g.fillRect(-6,380,1685,69);
  // 颜料深浅随山体转折，较远的山谷留白更多。
  const wash=n===0?[[0,'#97c7ff04'],[.22,'#6bb3ff12'],[.251,'#bedbff2a'],[.28,'#6bb3ff12'],[.4,'#91bfff0c'],[.46,'#6faeea13'],[.51,'#adcff910'],[.54,'#60a8ee2a'],[.59,'#87bcf608'],[.64,'#5099ed1d'],[1,'#c6ddff32']]:
    n===1?[[0,'#509de427'],[.06,'#389bf04c'],[.11,'#3990dc20'],[.163,'#6eaff109'],[.214,'#67b0fc10'],[.248,'#b2d1f238'],[.265,'#89bded1a'],[.414,'#5394db15'],[.445,'#4393d921'],[.48,'#2b85d854'],[.51,'#68a5e00e'],[.56,'#6ba6e016'],[.7,'#4999de1e'],[1,'#9ad6ff2a']]:
    [[0,'#bad6e140'],[.267,'#70abc716'],[.309,'#c0dcd434'],[.34,'#5095cc00'],[.38,'#2980db2e'],[.51,'#489bd600'],[.55,'#489bd600'],[.594,'#5eb0fb3f'],[.612,'#7dc0ff40'],[.69,'#91caff42'],[1,'#a7cde532']];
  g.fillStyle=band(g,0,1672,wash,true);g.fillRect(-6,380,1685,69);
  if(n<2){
    // 从各自山脊向山腰收蓝，谷底仍透出浅色。原色只画一次，天气继续由世界系统管理。
    const pigment=g.createLinearGradient(0,0,0,n===0?16:14);
    pigment.addColorStop(0,n===0?'#3178cf10':'#267dc40f');
    pigment.addColorStop(.36,n===0?'#357fe20b':'#3187ce09');
    pigment.addColorStop(1,'#4189dc00');
    g.save();g.fillStyle=pigment;
    for(let i=0;i<W;i++){
      g.setTransform(1,0,0,1/unit,i,(edge[i]-y0)/unit-layer.y);
      g.fillRect(0,0,1,17);
    }
    g.restore();
  }
  for(let i=0;i<1850;i++){
    const x=rng()*1684-6;
    const y=(n<2?edge[Math.max(0,Math.min(W-1,Math.round(screenX(x))))]:curve(ridges[n],x))+rng()*45;
    const angle=curve(ridges[n],x+7)>curve(ridges[n],x-7)?.42:-.39;
    oval(g,x,y,2+rng()*14,.55+rng()*4,angle+rng()*.24,rng()<.54?'#c8e1fa08':'#387cbb06');
  }
  return layer;
}
const towerX=569.5,eave=i=>409.1+i*5.05;
// 直接按新塔檐定位，作息、亮度和开关继续取自主站。
export function towerLights(ctx,cam,lamp){
  if(!lamp||lamp<=.02)return;
  const x=cam.hillsX+cam.hillsW*screenX(towerX)/W;
  const scale=cam.hillsH/(H*unit);
  const y=cam.hillsY+cam.hillsH*screenY(eave(0))/H;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  const glow=ctx.createRadialGradient(0,10,1,0,10,33);
  glow.addColorStop(0,'rgba(255,208,122,.46)');
  glow.addColorStop(.55,'rgba(255,192,98,.16)');
  glow.addColorStop(1,'rgba(255,184,90,0)');
  ctx.globalAlpha=lamp;ctx.fillStyle=glow;ctx.fillRect(-33,-23,66,66);
  ctx.fillStyle='rgba(255,228,158,.90)';
  for(let i=0;i<5;i++){
    const width=6.4+i*1.45;
    ctx.fillRect(-width/2,eave(i)-eave(0)-.4,width,1.25);
  }
  ctx.restore();
}
function pagoda(){
  const layer=sheet('雷峰塔',.39,394,438,screenX(555),screenX(584)),g=brush(layer);
  g.translate(towerX,0);g.scale(1.06,1);
  g.fillStyle='#f1dbb0';g.fillRect(-.68,397,1.36,11.5);
  oval(g,0,398,.67,1.65,0,'#fce6b1');
  for(let i=4;i>=0;i--){
    const y=eave(i),w=7.9+i*.61;
    g.fillStyle=band(g,-w,w,[[0,'#b69c84'],[.25,'#ecd2ad'],[.6,'#f2dcb6'],[.63,'#ac9383'],[1,'#998576']],true);
    g.fillRect(-w*.72,y,w*1.44,6);
    g.fillStyle='#674e43ed';g.fillRect(-w*.81,y,w*1.62,1.56);
    for(let j=-2;j<=2;j++)g.fillRect(j*w*.241-.28,y+1.9,.5,1.35);
    g.beginPath();g.moveTo(-w,y-.5);
    g.quadraticCurveTo(-2,y-1,-1,y-(i===0?5:2.85));
    g.lineTo(1,y-(i===0?5:2.85));g.quadraticCurveTo(2,y-1,w,y-.5);
    g.lineTo(w-.7,y+.85);g.lineTo(-w+.7,y+.85);g.closePath();
    g.strokeStyle='#957762';g.lineWidth=.56;g.stroke();
    g.fillStyle=band(g,-w,w,[[0,'#cfad88'],[.46,'#eed0a0'],[.62,'#b39b87'],[1,'#927d72']],true);g.fill();
  }
  return layer;
}
import {tops,edge,groups} from './groves.js';
// 同一套树团在不同天气下重新着色。只存地形，不存天气、投影和水面。
const water=x=>curve(edge,x);
function foliage(points){
  const p=new Path2D();
  for(const row of points){
    const end=row.length;
    for(let i=0;i<end;i+=2){
      const j=(i+2)%end,k=(i+end-2)%end;
      if(!i)p.moveTo((row[k]+row[i])/2,(row[k+1]+row[i+1])/2);
      // 用短弧保留叶团转折，避免小树梢被长控制边削平。
      p.lineTo(.66*row[i]+.34*row[k],.66*row[i+1]+.34*row[k+1]);
      p.quadraticCurveTo(row[i],row[i+1],.66*row[i]+.34*row[j],.66*row[i+1]+.34*row[j+1]);
    }
    p.closePath();
  }
  return p;
}
// 塔基从深色树梢的几处凹口露出。两端接回已确认的坡线。
const footTops=[555.5,425,558,426,560.5,429.5,562,429.4,563.5,428.8,566,431.3,568.5,430.2,570,431.4,572.4,433.5,573.3,430.1,578.4,430.9,579.2,426.5,582.5,426];
const crownInk=['#498ca4','#5193a6','#609ba6','#70a5a5','#82aca2','#96b395','#a6bb93','#b7c28f','#d6cc71','#f4d152','#7db2bb','#81b6c7'];
// 每组为树心、梢高、冠幅、向下融进林荫的距离、叶色、偏斜量。按遮挡顺序落笔。
const clusters=[
  // 后坡有几团较淡的蓝绿，向塔后收低。
  [
    [454,427,16,15,5],[465.4,430.35,19,19,4],[475.35,430.65,17,18,4],[487,427,18,30,5],[493.6,425.35,18,29,5],
    [503.25,421.65,19,25,11],[518,422.3,18,15,4],[525,416,23,35,11],[535.65,415.3,22,34,11],[547,420,16,14,3],
    [555,424,16,14,2],[567,428,19,15,1],[578,426,17,12,2],[587.65,423.65,19,14,1],[599,428,17,14,2],
    [611,429,14,17,5],[619.3,430.3,16,16,4],[631.3,432.3,19,12,5],[640.65,435,15,9,3],[649.3,433.3,17,21,6],[658.35,436.7,14,18,4],[672,433,19,14,4]
  ],
  // 浅绿的树顶沿山脊错落，在两侧斜坡间留出青色暗面。
  [
    [458,435,13,14,1],[470.75,437,17,12,4],[477.6,436,14,10,6],[487.3,432.3,14,18,5],[495,431.3,14,18,7],
    [499.6,430.3,13,15,6],[507,426.7,12,21,6],[511.95,424,15,26,6],[516.95,425.7,8,13,6],[522.95,427.35,15,13,5],
    [532.95,426.15,12,14,6],[539.3,423.35,14,12,6],[545.5,420.95,9,17,6],[546.95,424.5,8,10,3],[557.75,426,12,14,4],
    [562.65,429.9,9,11,1],[569,430,8,12,1],[576.35,429.7,11,10,2],[584.7,426.35,12,14,1],[591.3,426.5,12,11,0],
    [599.3,428.3,12,13,2],[605.3,431.7,12,10,2],[615.7,435.75,14,13,3],[623,432.85,10,12,3],[634.65,436.4,14,13,3],
    [640.25,437.35,10,11,2],[651.25,436.6,10,11,5],[663.35,439.35,13,13,1],[674,436,16,14,5]
  ],
  // 这排的暗冠压进后排的向阳面，切开相连的大色块。
  [
    [478.7,439.7,13,14,4],[486.7,435.8,8,15,1,1],[496.7,436.2,7,14,2],[501,434.5,11,15,2],[505.65,437,11,9,2],
    [513,433,11,12,2],[517.8,432.5,6,10,3],[522.3,430.7,9,14,2],[527,427.7,9,11,1,1],
    [537.2,430.4,13,10,1,1],[545.7,424.5,10,16,4],[550.65,429,12,12,3],[557.35,427,9,13,2],[563.7,429.7,9,13,1],
    [568.65,431.35,9,12,2],[575,432.65,12,11,2],[581.65,432.7,12,15,2],[585.95,431.35,11,12,1],[597.4,431,12,8,2],
    [604,433.35,12,11,2],[611.65,436.75,12,8,2],[619.65,435.3,10,7,2],[624.25,435.35,8,14,1],[632.65,437.35,13,11,2],[643.3,439.7,12,11,1],
    [654.7,441,11,9,3],[662,440.6,11,7,3]
  ],
  // 临水中层从左向右分成几丛，塔正下方压低并留出暗谷。
  [
    [461.35,442.35,17,15,4],[471.35,440.35,11,14,3],[481.65,439.7,12,12,2],[494.4,437.7,10,10,3],[501.7,441,14,12,3],
    [508.3,441.4,11,15,2],[515.3,439.4,15,17,3],[522.7,437,11,11,2],[528.6,435.65,11,13,3],
    [541.5,433.75,14,11,5],[547,432.95,12,13,4,1],[552.7,435.3,10,12,2],[560.7,432.6,11,12,2],
    [566,435.2,13,13,1],[575.65,434.3,14,10,1],[583.35,436,10,9,4],[586.3,434,12,12,5],
    [592.3,437.3,13,13,2],[597.3,437.15,13,16,5],[605.25,439,9,10,5],[608.6,440,8,12,4],[614.3,441.3,13,9,1],
    [625,440.3,14,14,0],[629.6,442,12,11,3],[636.3,442.65,12,9,1],[649.7,444.7,12,8,2],[656.3,443.7,13,13,2]
  ],
  // 前排树脚隐进岸线，金叶之间保留细窄的深色缺口。
  [
    [459,447,13,9,2],[468,446.4,16,6.3,9],[475,443.8,6,6,9],[482.2,445,13,5,7],[479,447.25,13,8,2,1],[488.7,447.1,10,10,5],
    [492.5,444,4,10,6],[497.25,446.05,12,13,3],[502.3,448.65,7,5,4],[512.35,448.5,11,9,5],[518,446.4,8,14,2],
    [524.4,445.3,9,14,5],[532.35,443.1,11,15,5],[536.95,442.1,8,13,4],[545,444.1,10,12,5],[549.65,445.65,13,8,2],
    [556.7,440,13,10,6],[555,443.5,12,10,2,1],[563.7,444.5,9,13,5],[568,441.3,11,20,5],[574.75,444,11,17,6],
    [580.05,441.95,14,18,5],[583.8,441,12,12,5],[583.3,445.2,10,8,2],[589.3,446.35,9,11,2,1],[594.7,442.5,9,13,5],
    [600,443.4,10,11,2,1],[608.7,446,12,12,1],[618.65,444.65,13,12,1],[627.35,444.35,13,8,1],[639.7,446.35,13,12,1],[648.65,446,8,5,5,1],[660,444.3,13,6,1]
  ]
];
function paintFoothill(g,layer){
  const patch=sheet('塔下树冠',layer.depth,409,461,screenX(444),screenX(685));
  const p=brush(patch),rng=random(5714);
  p.fillStyle='#4d90a5';p.fillRect(444,410,241,50);
  layer.sunLeaves=[];
  for(const row of clusters)for(const [x,y,w,h,t,lean=0] of row){
    const r=w/2,shift=(lean||(-.97+rng()*.75))*w*(.09+rng()*.23),k=.17+rng()*.18;
    const path=new Path2D();
    path.moveTo(x-r+shift,y+h);
    path.bezierCurveTo(x-r+shift,y+h*.54,x-r*.93,y+h*k,x-r*.57,y+h*.18);
    path.quadraticCurveTo(x-r*.26,y-h*.05,x+r*.08,y+.18);
    path.bezierCurveTo(x+r*.32,y-.26,x+r*.9,y+h*.12,x+r*.88,y+h*k);
    path.bezierCurveTo(x+r*1.14,y+h*.46,x+r+shift,y+h*.66,x+r+shift,y+h);
    path.closePath();
    const slope=rng()*.65-.48;
    const ink=p.createLinearGradient(x+r*slope,y,x-r*slope,y+h);
    ink.addColorStop(0,crownInk[t]);ink.addColorStop(.215,crownInk[t]+'f3');
    ink.addColorStop(.745,'#498ba3fa');ink.addColorStop(1,'#508fa400');
    p.fillStyle=ink;p.fill(path);
    if(t>=6&&t<=9)layer.sunLeaves.push({path,x,y,w,h,t});
  }
  p.globalCompositeOperation='destination-in';
  p.fillStyle=band(p,445,683,[[0,'#0000'],[.09,'#000'],[.88,'#000'],[1,'#0000']],true);
  p.fillRect(442,407,245,56);
  g.save();g.resetTransform();g.drawImage(patch.raw,patch.x-layer.x,patch.y-layer.y);g.restore();
}
function lightFoothill(g,layer,side){
  // 只在金叶的顶端铺迎光色，沿用原有太阳强度与方向。
  for(const {path,x,y,w,h,t} of layer.sunLeaves){
    g.save();g.clip(path);
    const sun=g.createLinearGradient(x+side*w*.3,y,x-side*w*.05,y+h*.32);
    sun.addColorStop(0,t>7?'#fff092ad':'#ffe58139');sun.addColorStop(1,'#ffe58100');
    g.fillStyle=sun;g.fillRect(x-w,y-1,2*w,h*.52);g.restore();
  }
}

function bank(){
  const layer=sheet('山脚林带',.31,409,461),g=brush(layer),rng=random(267);
  const paths=groups.map(foliage);
  g.save();
  g.beginPath();g.moveTo(-6,tops[1]);
  for(let x=0;x<=1678;x+=.5){
    const detail=x>1118&&x<1542?(.82*Math.sin(x*.43)+.49*Math.cos(x*.84)):0;
    g.lineTo(x,(x>=555.5&&x<=582.5?curve(footTops,x):curve(tops,x))+detail);
  }
  for(let x=1678;x>=-6;x-=.5)g.lineTo(x,water(x)+.86);
  g.closePath();g.clip();
  // 深处的常绿林有几处偏蓝的凹口，金色树簇之间要留得出空。
  const tones=['#74a5a9','#89afa6','#9fb597','#b4bc88','#d4c574','#f5d061'];
  g.fillStyle=band(g,0,1672,[[0,'#60a0b8'],[.073,'#5699b1'],[.159,'#589aaa'],[.26,'#5093a8'],[.36,'#508fa4'],[.42,'#5a9db1'],[.53,'#61a4c0'],[.64,'#5ba1ba'],[.91,'#609fba'],[1,'#559ab5']],true);
  g.fillRect(-6,410,1685,52);
  for(let i=0;i<paths.length;i++){
    g.fillStyle=tones[i];g.fill(paths[i],'evenodd');
  }
  // 补全银杏冠后的岸坡，转动镜头时依然是一条完整的远岸。
  g.save();g.beginPath();g.moveTo(1118,414);g.lineTo(1541,414);
  for(let y=416;y<=461;y++)g.lineTo(1542+Math.sin(y*.52)*3,y);
  for(let y=461;y>=414;y--)g.lineTo(1118+Math.cos(y*.58)*4,y);
  g.closePath();g.clip();
  for(let j=0;j<3;j++){
    for(let x=1113;x<1550;){
      const r=4+rng()*6,y=curve(tops,x)+j*6-1;
      const ink=band(g,y,y+r*1.55,[[0,j===2&&rng()<.2?tones[4]:tones[1+Math.floor(rng()*3)]],[.7,tones[0]],[1,'#5099b4']]);
      for(let i=0;i<6;i++)oval(g,x+(i-2.5)*r*.34,y+r*(.36+rng()*.39),r*.45,r*.69,-.53,ink);
      x+=r*(1.12+rng()*.48);
    }
  }
  g.restore();
  // 深浅叶团交界留一圈过渡色，暗处也能辨出各自的树梢。
  g.save();g.globalAlpha=.28;
  for(let i=0;i<paths.length;i++){
    g.strokeStyle=tones[i];g.lineJoin='round';g.lineWidth=i<3?1.1:.74;g.stroke(paths[i]);
  }
  g.restore();
  for(let x=-6;x<1678;x+=4+rng()*7){
    const top=curve(tops,x),base=water(x);
    const r=2.2+rng()*4;
    const y=top+(base-top)*(.22+rng()*.64);
    const ink=band(g,y-r,y+r,[[0,'#c9dcad1a'],[.51,'#69a29709'],[1,'#1967941c']]);
    oval(g,x,y,r*1.3,r,-.49,ink);
  }
  // 临水灌木稍微盖住前排树脚，大的金叶簇之间留出几道蓝绿凹处。
  for(const [x,r,h] of [[34,8,5],[50,7,4],[65,4,7],[76,5,5],[99,8,4],[111,4,3],[139,6,5],[160,7,4],[186,5,6],[204,5,5],[221,4,5],[243,7,6],[269,7,5],[288,5,6],[304,5,5],[323,7,5],[343,6,6],[358,6,4],[392,5,8],[405,7,6],[417,6,8],[470,4,3],[482,6,4],[493,5,6],[511,6,6],[527,6,5],[539,5,7],[550,4,4],[569,6,6],[587,6,5],[599,5,6],[622,6,4],[687,6,4],[727,4,3],[812,5,3],[843,6,4],[1013,5,5],[1036,6,4],[1096,6,4],[1554,6,4],[1575,7,6],[1598,4,3],[1642,5,6]]){
    const y=water(x),ink=band(g,y-h,y,[[0,'#bed08b97'],[.48,'#78a69a94'],[1,'#397ea658']]);
    oval(g,x,y-h*.32,r,h*.62,-.52,ink);
    oval(g,x+r*.67,y-h*.35,r*.6,h*.39,-.66,ink);
  }
  paintFoothill(g,layer);
  // 沿岸脚压一层很薄的青色。浅色岸缘断续出现，苏堤起点后方不描白线。
  for(let x=-6;x<1679;x++){
    const y=water(x);
    g.fillStyle=band(g,y-2.3,y+.9,[[0,'#4687a000'],[.34,'#639aa12a'],[.55,'#92b2ae66'],[.84,'#bee0db88'],[1,'#b5d5e399']]);
    g.fillRect(x,y-2.3,1.05,3.3);
  }
  for(const [a,b] of [[1,33],[43,91],[104,148],[181,213],[232,252],[278,322],[344,376],[390,423],[457,497],[504,614],[629,646],[675,752],[771,834],[843,864],[997,1044],[1088,1110],[1541,1588],[1617,1677]]){
    const y=water((a+b)*.5);
    oval(g,(a+b)*.5,y+.08,(b-a)*.53,.41+.25*rng(),(water(b)-water(a))/(b-a),'#f2dfb68e');
  }
  g.restore();
  const soft=canvas(layer.raw.width,layer.raw.height),sg=soft.getContext('2d');
  sg.filter='blur(2.3px)';sg.drawImage(layer.raw,0,0);
  g.save();g.resetTransform();g.globalCompositeOperation='source-atop';g.globalAlpha=.36;
  g.drawImage(soft,0,0);g.restore();
  layer.tips=paths.slice(-3);
  return layer;
}
function warmTips(g,layer,side){
  // 光只落在真实叶团内侧。随太阳方向移动，阴雨和夜晚由原有日照强度关闭。
  for(const [i,p] of layer.tips.entries()){
    g.save();g.clip(p,'evenodd');
    g.fillStyle=['#ffdd7518','#ffdf721a','#ffdf772f'][i];g.fillRect(-6,411,1685,51);
    g.translate(-side*1.45,1.45);
    const lit=new Path2D(p);lit.rect(-10,402,1700,80);
    g.fillStyle='#fff19651';g.fill(lit,'evenodd');g.restore();
  }
}

// 逐列从着色后的树脚向下翻，保留西岸的金叶、塔身和远岸的蓝色。
// 继续使用原场景按风速、雨雪雾、昼夜控制的透明度与全景延展。
// 树脚附近是宽而浅的暖灰，向下收成一束细光。塔檐的亮笔之间保留水色。
function towerWash(mirror,src,w,axis){
  const unitY=unit*2,center=screenX(towerX)*.5,left=Math.floor(center)-44;
  const out=mirror.out;
  if(!out.towerWash){
    const image=canvas(88,out.height),ctx=image.getContext('2d');
    out.towerWash={image,x:left/w,w:image.width/w};
    mirror.glints={ctx,frame:ctx.createImageData(image.width,image.height)};
  }
  const {ctx,frame}=mirror.glints,p=frame.data;
  ctx.clearRect(0,0,frame.width,frame.height);
  p.fill(0);
  // 从已经过世界光照的塔身取样。背光和夜色下不额外点灯。
  let red=0,green=0,blue=0,count=0;
  for(let row=411;row<=428;row++)for(let col=-5;col<=3;col++){
    const i=4*(Math.floor(screenY(row)*.5)*w+Math.floor(center+col));
    if(src[i+3]<128)continue;
    red+=src[i];green+=src[i+1];blue+=src[i+2];count++;
  }
  if(!count)return;
  red/=count;green/=count;blue/=count;
  const light=clamp((green-48)/132)*clamp((red-blue+8)/45);
  if(light<.001)return;
  // 以当地水线为零点。数值依次为深度、横向偏移、半宽、笔触厚度、亮度。
  const eaves=[[15.1,-1.2,6,1.45,.185],[21.1,-.7,6.25,2.02,.483],
    [29.2,-1.65,6,1.89,.484],[38.65,-2,5.9,1.63,.33],[46.45,-1.2,4.2,1.33,.46],
    [52.75,-1.7,4.1,1.12,.35],[59.6,-1.4,3.8,1.3,.24]];
  const fall=val=>Math.exp(-val*val);
  for(let y=0;y<frame.height;y++){
    const depth=(y+.5+161-axis[Math.floor(center)])*unitY;
    if(depth<-.5||depth>67)continue;
    const ripple=Math.sin(y*.49)*.53+Math.sin(y*1.31)*.33;
    const shore=.38*fall((depth-.6)/7.85);
    const middle=.505*fall((depth-25.2)/11.7)+.197*fall((depth-40.5)/13);
    const width=9.35-4.1*smooth((depth-9)/43);
    for(let x=0;x<frame.width;x++){
      const dx=(left+x+.5-center)*unitY-ripple;
      const broad=shore*fall(dx/12.3)+.049*fall((depth-11)/5.8)*fall((dx+1)/5.5);
      const body=middle*fall((dx+1.1)/width);
      let stroke=0;
      for(const [dy,c,r,h,a] of eaves){
        if(Math.abs(depth-dy)<h*3)stroke+=a*fall((depth-dy)/h)*fall(((dx-c)/r)**2);
      }
      const density=clamp(broad+body+stroke);
      if(density<.002)continue;
      const i=4*(y*frame.width+x);
      p[i]=red+41;p[i+1]=green+15-9*fall((depth-20)/11);p[i+2]=blue+6-33*fall(depth/16)+18*fall((depth-31)/12);
      p[i+3]=255*density*light*smooth((depth+.5)/1.1)*smooth((66-depth)/7);
    }
  }
  ctx.putImageData(frame,0,0);
}

let mirror;
export function reflectBank(source){
  const w=W/2,h=H/2;
  if(!mirror){
    const sample=canvas(w,h).getContext('2d',{willReadFrequently:true});
    const out=canvas(w,148),g=out.getContext('2d');
    const axis=Float32Array.from({length:w},(_,i)=>screenY(water(x0+(2*i+1)*unit))*.5);
    mirror={sample,out,g,axis,frame:g.createImageData(w,out.height)};
  }
  const {sample,out,g,axis,frame}=mirror;
  sample.clearRect(0,0,w,h);
  sample.filter='blur(1.2px)';sample.drawImage(source,0,0,w,h);
  const src=sample.getImageData(0,0,w,h).data,dst=frame.data;
  dst.fill(0);
  towerWash(mirror,src,w,axis);
  // 金叶区用较长的竖向色块，塔身在更远处露出几笔。分开树色与湖底的明暗。
  const colors=mirror.colors??=new Float32Array(w);
  // 从林带下缘向深水收淡。水中山色逐渐消失，避免把山顶轮廓再描一遍。
  const lengths=mirror.lengths??=Float32Array.from({length:w},(_,i)=>24+2.3*Math.sin(i*.105)+1.8*Math.cos(i*.207)+1.16*Math.sin(i*.357));
  const shoreline=mirror.shoreline??=Float32Array.from({length:w},(_,i)=>{
    const x=x0+(i*2+1)*unit;
    return 0.81+.9*Math.exp(-(((x-544)/94)**2))-.28*Math.exp(-(((x-817)/134)**2));
  });
  for(let x=0;x<w;x++){
    let peak=0,warmth=0;
    for(let j=3;j<22;j++){
      const i=4*((Math.floor(axis[x])-j)*w+x);
      peak=Math.max(peak,src[i]-src[i+2]);warmth+=Math.max(0,src[i]-src[i+2]);
    }
    const density=Math.min(1,(.31*peak+.071*warmth)/103);
    colors[x]=density*density*(.77+.13*Math.sin(x*.34)+.075*Math.cos(x*.19)+.06*Math.sin(x*.65));
  }
  for(let y=0;y<out.height;y++){
    const shift=Math.sin(y*.55)*(.42+y*.017)+Math.sin(y*1.29)*.48;
    const gleam=.94+.06*Math.cos(.62*y);
    for(let x=0;x<w;x++){
      const d=(y+.5)*h*.78/out.height+161-axis[x];
      if(d<-.75||d>=92)continue;
      const u=Math.max(0,Math.min(w-1,Math.round(x+shift)));
      const v=Math.floor(axis[u]-2.8-d*1.03);
      const i=4*(v*w+u),k=4*(y*w+x);
      const gold=colors[u]*smooth((lengths[u]-d)/8)*clamp((d+2)/4);
      const shade=1-gold;
      const fade=1-smooth((d/shoreline[u]-5)/36);
      const amount=Math.max(gold,fade)*(.93+.07*Math.cos(y*.71));
      if(amount<.003)continue;
      dst[k]=src[i]*.19*shade+gold*255;
      dst[k+1]=src[i+1]*.53*shade+gold*189;
      dst[k+2]=src[i+2]*.44*shade+gold*30;
      dst[k+3]=src[i+3]*gleam*amount;
    }
  }
  g.putImageData(frame,0,0);return out;
}
let layers;
export function getLayers(){
  return layers??=[mountain(0),mountain(1),mountain(2),pagoda(),bank()];
}
// 只将局部迎光坡和高处树冠提亮，基础色画布一直保留，避免晴天颜色反复叠加。
function sunlight(layer,light){
  const sun=light.bankSun;
  if(!sun||sun.power<=.005)return;
  // 世界系统给的是投影方向，迎光面取反。
  const g=brush(layer,layer.graded),side=-sun.side;
  g.save();g.globalCompositeOperation='source-atop';g.globalAlpha=clamp(sun.power*1.35)*(.45+.55*smooth(Math.abs(side)/.55));
  if(layer.name==='雷峰塔'){
    const x=towerX;
    g.fillStyle=band(g,x-10,x+10,[[0,'#ffe38c50'],[.45,'#ffdfa048'],[.61,'#ffd77d36'],[.64,'#ffe4a40b'],[1,'#ffd48819']],true);
    if(side<0){g.translate(x*2,0);g.scale(-1,1)}
    g.fillRect(x-12,394,24,45);
    g.fillStyle='#ffeaad8a';g.fillRect(x-.7,397,1.4,10);
    for(let i=0;i<5;i++)oval(g,x-3.4,eave(i)-.5,5.1+i*.48,.65,-.07,'#fff2b6b2');
  }else if(layer.name==='山脚林带'){
    g.save();g.beginPath();g.rect(-10,402,468,70);g.rect(664,402,1024,70);g.clip();
    warmTips(g,layer,side);g.restore();
    lightFoothill(g,layer,side);
  }else if(layer.name==='近山'){
    g.translate(569,386);g.scale(side<0?-1:1,1);
    for(const [x,y,w,h,a] of [[-35,20,45,6,-.58],[-17,24,24,4,-.62],[-65,29,42,6,-.3],[13,7,15,2,.42]]){
      g.save();g.translate(x,y);g.rotate(a);g.scale(w,h);
      const v=g.createRadialGradient(0,0,0,0,0,1);
      v.addColorStop(0,'#ffde8918');v.addColorStop(1,'#ffdf8f00');
      g.fillStyle=v;g.fillRect(-1,-1,2,2);g.restore();
    }
  }
  g.restore();g.resetTransform();
}
export function bakeLandscape(entry,light,gradeLayer){
  const out=entry.baked??=canvas(W,H),g=out.getContext('2d');
  g.clearRect(0,0,W,H);
  for(const layer of getLayers()){
    const depth=layer.depth;
    const featherPx=layer.name==="雷峰塔" ? .68 : layer.name==="山脚林带" ? .76 : depth>.6 ? 2.3 : 1.25;
    const spec={depth,backlitWeight:.68,calibration:{exposure:.95,contrast:1,saturation:1},
      snowFX:{...entry.spec.snowFX,maxV:.93},edgeBlend:{featherPx,fullWidthEdges:layer.raw.width===W}};
    // 晴时不额外加远山滤镜，雾雨按景深增浓。色温、昼夜和积雪交给同一次世界着色。
    const fogDensity=light.fogDensity*(1+depth*light.weatherMute*2.2);
    layer.graded=gradeLayer(layer.raw,spec,{...light,fogDensity},layer.graded);
    sunlight(layer,light);
    g.drawImage(layer.graded,layer.x,layer.y);
  }
}
