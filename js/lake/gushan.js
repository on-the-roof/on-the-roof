// 用母图坐标绘制秋季孤山。透明边缘和白堤右端共用同一坐标系，水影单独合成。
export const frame={left:904,top:584,width:384,height:120,scale:4};
const shore=[[943,677],[951,678],[962,683.2],[977,686.5],[993,689],[1011,691.4],[1027,692],[1046,695.3],[1064,696.3],[1080,698],[1103,699],[1144,700],[1177,700],[1211,699],[1235,697],[1258,692],[1279,685]];
function water(x){
  for(let i=1;i<shore.length;i++){
    const [a,b]=shore[i-1],[c,d]=shore[i];
    if(x<=c)return b+(x-a)*(d-b)/(c-a);
  }
  return 685;
}
function paint(g,d,color){
  g.fillStyle=color;
  g.fill(new Path2D(d));
}
function wash(g,x,y,r,h,colors){
  const t=g.createLinearGradient(x,y,x+r,y+h);
  colors.forEach((c,i)=>t.addColorStop(i/(colors.length-1),c));
  return t;
}
// 按后坡、桥头、临水前坡分组。每组记录中心、顶点、宽高、叶色。
const ridge=[
 [987,609,55,45,1],[972,616,45,38,0],[1012,621,55,47,2],
 [1049,604,62,49,2],[1089,601,54,45,3],[1128,603,58,53,3],
 [1161,612,66,48,2],[1192,619,62,51,3],[1225,634,54,46,2],[1250,649,43,35,3]
];
const hill=[
 [945,632,38,32,0],[980,628,48,44,2],[1008,625,51,41,2],
 [1050,619,44,43,2],[1081,621,62,51,3],[1114,623,72,54,4],
 [1150,632,78,50,3],[1190,635,64,48,3],[1233,649,59,39,4],
 [1258,660,39,26,2],[933,643,42,21,0],[953,639,45,28,1]
];
const front=[
 [994,647,41,30,1],[1009,649,35,31,2],[1033,636,45,39,1],
 [1072,651,42,37,4],[1102,651,48,37,3],[1135,658,52,34,3],
 [1169,651,63,43,4],[1194,650,52,42,3],[1223,658,59,36,2],[1251,663,42,27,3],
 [974,659,43,22,0],[992,647,36,25,1],[1022,642,46,29,1],[1049,650,36,24,2],[1088,663,37,23,3]
];
// 同一层叶团只用三四个明度。暗部偏青，受光面从柠黄过渡到橄榄绿。
const colors=[
 ['#e0d660','#c8c859','#8caa61','#4c826b'],
 ['#d8d056','#b8be56','#6e985e','#457c6b'],
 ['#b3ba56','#95a95a','#638b63','#42756e'],
 ['#929e58','#859b61','#547d62','#396a67'],
 ['#758f58','#64885e','#416f61','#366764']
];
function grove(g,[x,y,w,h,k],rand){
  const [sun,lit,mid,deep]=colors[k];
  g.save();g.translate(x,y);
  const r=w*.5;
  g.save();g.scale(r/50,h/50);
  paint(g,'M-48 33Q-53 23 -37 17Q-34 7 -19 7Q-4 -4 9 5Q25 1 31 13Q44 11 45 26Q55 38 36 40Q21 49 6 46Q-6 55 -17 44Q-34 49 -37 41Q-50 44 -48 33Z',wash(g,-9,4,7,41,[lit,mid,deep]));
  g.restore();
  // 不规则成簇的短笔触，靠近树底的叶色更冷。亮面断开，让相邻树冠之间透出阴影。
  function cluster(px,py,s,color,angle){
    g.save();g.translate(px,py);g.rotate(angle);g.scale(s,s*(.73+rand()*.34));
    paint(g,'M-1 .35Q-1.1 -.06 -.61 -.14Q-.81 -.72 -.28 -.6Q-.12 -1.09 .21 -.62Q.63 -.86 .67 -.31Q1.14 -.26 .89 .12Q.72 .42 .39 .12Q.45 .64 .07 .51L-.11 .19Q-.13 .66 -.54 .71L-.52 .28Q-.91 .64 -1 .35Z',color);
    g.restore();
  }
  for(let row=0;row<4;row++){
    const width=[.94,.87,.83,.54][row]*r;
    const n=[6,5,5,3][row],s=w*(.14+rand()*.032);
    for(let i=0;i<n;i++){
      const f=(i+.48+rand()*.34)/n*2-1;
      const u=width*f-h*.05;
      const v=h*([.72,.5,.31,.125][row]+f*f*.12+(rand()-.5)*.20);
      const alpha=.66+rand()*.34;
      g.globalAlpha=alpha;
      cluster(u,v,s*(.73+rand()*.39),[deep,mid,lit,sun][row],f*.37-.38+rand()*.32);
      if(row>0)cluster(u-s*.49,v+s*.46,s*.71,[deep,mid,lit,lit][row],-.58+rand()*.45);
    }
  }
  g.restore();
}
let layer;
export function autumnIsland(){
  if(layer)return layer;
  const {width,height,left,top,scale}=frame;
  const canvas=document.createElement("canvas");
  canvas.width=width*scale;canvas.height=height*scale;
  const g=canvas.getContext("2d");
  g.scale(scale,scale);g.translate(-left,-top);
  let seed=4297;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const draw=trees=>trees.forEach(t=>grove(g,t,rand));
  // 岛岸从桥头右侧起伏下探，最左一簇枝叶悬在拱肩上方。
  const land=new Path2D('M943 677Q954 675 945 670Q942 669 935 655L978 632L1050 619L1116 615L1178 630L1234 651L1279 685');
  for(let i=shore.length-2;i>=0;i--)land.lineTo(...shore[i]);
  land.closePath();
  g.fillStyle=wash(g,1060,626,0,71,['#718f59','#40786b','#427475','#60844c']);g.fill(land);
  // 按定稿的冠顶起伏收住后坡。右侧被银杏遮住的部分延续已有坡形。
  const skyline='M911 657Q913 644 919 644Q923 643 925 636Q929 629 933 633Q937 628 941 632Q945 634 948 630L952 632Q952 623 958 621Q960 614 964 617Q966 612 970 614Q974 611 978 616Q981 608 985 611Q989 609 991 614Q994 608 998 613Q1006 611 1007 621Q1011 619 1015 622Q1017 618 1022 622Q1024 613 1029 609L1033 610Q1034 605 1039 609Q1046 598 1050 604Q1056 601 1061 606L1068 611Q1075 602 1082 600L1095 589L1288 589L1288 704L911 704Z';
  g.save();g.clip(new Path2D(skyline));
  paint(g,'M918 655Q932 624 956 616L982 602L999 605L1012 619L1025 614L1044 595L1080 599L1094 624L1062 647L985 641L953 652Z',
    wash(g,966,614,98,-4,['#d3cb55','#a1b151','#8da260']));
  draw(ridge);draw(hill);
  // 桥头向湖面伸出几片下垂的叶丛，留出桥侧的水隙。
  const brush=(x,y,s,angle,color,alpha)=>{
    g.save();g.translate(x,y);g.rotate(angle);g.scale(s,s);g.globalAlpha=alpha;
    paint(g,'M-11 4Q-11 1 -7 0Q-12 -4 -4 -3Q-6 -9 -1 -6Q3 -10 4 -5Q10 -5 7 0Q13 2 9 4L5 3Q5 9 1 5L-1 2Q-2 9 -6 8L-6 4Q-10 7 -11 4Z',color);
    g.restore();
  };
  for(const [x,y,s,angle,tint] of [
    [938,658,.82,-.2,'#528663'],[940,661,.72,-.36,'#518064'],[946,665,.58,-.2,'#49765e'],
    [951,669,.63,-.1,'#427266'],[955,670,.40,-.7,'#658d55'],
    [947,642,.86,-.45,'#c1c35a'],[961,641,.74,-.25,'#b4bc58'],[976,624,.9,-.28,'#d5cf60'],
    [992,633,.84,-.6,'#b6bf5a'],[1002,621,.61,.22,'#c6c856'],[1025,628,.96,-.3,'#b3b956'],
    [1042,615,.85,-.4,'#adba57'],[1075,631,.89,-.51,'#819f5f']
  ])brush(x,y,s,angle,tint,.86);
  for(const [x,y,s,a,c] of [
    [929,641,.68,-.56,'#e1d557'],[936,638,.89,-.36,'#d8cd54'],[941,641,.78,-.47,'#c7c357'],
    [951,637,.66,-.1,'#c6bf57'],[962,621,.76,-.24,'#dad058'],[971,619,.78,-.26,'#d5cc55'],
    [1002,617,.78,.26,'#b0b255'],[1048,607,.85,-.38,'#a5b453'],[1056,609,.77,.16,'#9dab54']
  ])brush(x,y,s,a,c,.94);
  g.restore();
  // 前坡留少量斜干，全在前排叶片下方。桥头下面留空，不遮住拱洞。
  g.save();g.clip(land);
  for(const [x,y,w,h] of front){
    const root=water(x)-2.6,lean=(rand()-.65)*.48;
    if([1072,1135,974,1053,994].includes(x))continue;
    g.save();g.translate(x,root);g.transform(1,0,x===1022 ? .38 : x===1033 ? -.19 : x===1009 ? .24 : lean,1,0,0);g.scale(w/93,(root-y)/42);
    paint(g,'M-1 0Q-1 -6 -6 -13L-10 -22Q-5 -16 -4 -13L-2 -25Q-2 -15 1 -9L7 -15L9 -22Q9 -14 2 -7L1 0Z','#49575a');
    g.restore();
  }
  g.restore();
  // 冷绿背光面随坡起伏，让临水枝条从叶片之间间断露出。
  for(const [x,y,s] of [[986,676,.97],[1006,673,1.2],[1030,678,1.12],[1051,682,1.08],[1093,683,1.4],[1122,688,1.06]])
    brush(x,y,s,-.34,'#49786a',.68);
  draw(front);
  for(const [x,y,s,angle,c] of [
    [967,668,.69,-.28,'#d5cd5b'],[981,664,.80,-.24,'#c7c358'],[978,673,.69,-.53,'#bfc358'],
    [988,655,.77,.13,'#c9c95b'],[995,661,.75,.11,'#bdc158'],[1016,665,.83,-.51,'#babb51'],
    [1027,648,.73,-.37,'#c0c455'],[1042,653,.92,.12,'#afb651'],[1048,666,.83,-.32,'#789c57'],
    [1034,660,.99,-.4,'#94ac56'],[1060,659,.74,-.5,'#91a95b'],[1082,676,.81,-.44,'#829f5d'],
    [1100,663,.94,.25,'#92a05d'],[1137,669,.92,-.22,'#78945f']
  ])brush(x,y,s,angle,c,.84);
  // 湖岸由细薄的草坡、间断的黄绿受光边和少量贴水灌丛构成。
  for(const [x,y,w,h,k] of [[961,672,12,6,2],[1064,692,12,4,2],[1076,691,13,5,3],[1194,689,30,10,2],[1263,676,25,10,3]])grove(g,[x,y,w,h,k],rand);
  g.save();g.clip(land);
  for(let x=943;x<1279;){
    const len=3+rand()*17, next=x+len, dy=rand()*1.9+.8;
    const a=water(x),b=water(next);
    g.globalAlpha=.84+rand()*.16;
    g.fillStyle=['#bdba45','#e3d348','#89a44a','#577e50','#a8ac44'][Math.floor(rand()*5)];
    g.beginPath();g.moveTo(x,a+.25);g.lineTo(x+.2,a-dy);g.lineTo(x+.59*len,(a+b)*.5-dy*.77);
    g.lineTo(next,b-dy*.75);g.lineTo(next,b+.3);g.closePath();g.fill();
    x+=len-.36;
  }
  g.restore();
  for(const [x,len] of [[949,9],[963,11],[986,12],[1002,15],[1053,10],[1067,8],[1087,9],[1120,13],[1170,11],[1201,9]]){
    const y=water(x);
    g.save();g.translate(x,y-.6);g.scale(len,1);
    paint(g,'M0 0Q.18 -1.5 .38 -.7L.73 -1L1 .4L.34 .87Z','#d5cb4d');
    g.restore();
  }
  // 近岸的亮叶向左下探，斜枝藏在叶底。沿水线留出细碎的金色草尖。
  for(const [x,y,s,a,c] of [
    [967,623,.88,-.62,'#e2d860'],[980,622,.77,-.28,'#d7d15c'],[995,629,.82,-.37,'#b4bd57'],
    [1002,632,.6,-.14,'#babc58'],[1015,625,.63,-.32,'#aab052'],[1034,620,.87,-.46,'#a8b354'],
    [978,668,.84,-.55,'#c8c74e'],[991,654,.89,-.35,'#c7c659'],[999,661,.8,-.12,'#bec25a'],
    [1019,653,.94,-.42,'#c4c252'],[1028,645,1.02,-.37,'#c3c357'],[1040,652,.8,-.33,'#abb552'],
    [1052,665,.8,.1,'#80994f'],[1072,676,.72,-.51,'#7a985c'],[1083,683,.9,-.48,'#65885d'],
    [1098,665,.87,-.4,'#809c60'],[1112,671,.8,.06,'#79995e'],[1135,673,.89,-.29,'#7d9660']
  ])brush(x,y,s,a,c,.87);
  for(const [x,y,w,h] of [[949,678,8,1],[962,684,11,1.3],[974,687,9,1.7],[989,689,10,1.2],[1016,693,12,1],[1058,696,9,1],[1068,694,11,1.8],[1081,697,9,1.5],[1107,698,6,1]]){
    g.save();g.translate(x,y);g.scale(w,h);
    paint(g,'M-.5 0L-.33 -.63L.16 -.8L.48 -.45L.53 .56L.06 .61L-.47 .53Z','#d7c83b');
    g.restore();
  }
  for(const [x,y,s,a,c] of [
    [935,646,.71,-.29,'#cdcb55'],[926,654,.71,-.53,'#cbca57'],[975,630,1.08,-.29,'#c5c358'],
    [992,619,.97,-.05,'#ceca56'],[989,626,.76,-.46,'#c3c25b'],[1017,636,.74,-.02,'#7e9d5e'],
    [983,670,.91,-.55,'#b5ba54'],[991,657,1.06,-.31,'#c5c558'],[999,655,.88,.02,'#c0be56'],
    [1006,660,.72,-.2,'#b4bc59'],[1015,668,.85,-.62,'#abba58'],[1027,658,.93,-.61,'#bcc353'],
    [1036,651,1,-.19,'#aeb957'],[1055,662,.88,-.46,'#8ca75c'],[1077,676,1.05,-.3,'#849f5f'],
    [1088,673,.97,.28,'#839b61'],[1109,683,.85,.54,'#628562']
  ])brush(x,y,s,a,c,.9);
  // 青灰的背光面与暖色冠顶分开，避免远处林子与前景银杏同色。
  g.globalCompositeOperation='source-atop';
  g.fillStyle=wash(g,980,608,0,90,['rgba(67,117,172,.045)','rgba(56,114,174,.087)','rgba(52,95,151,.12)']);
  g.fillRect(left,top,width,height);g.globalCompositeOperation='source-over';
  layer=canvas;return canvas;
}

// 每一列绕自己的岸线压缩翻转，避免左端浮空。只在岛屿光照更新时重算。
export function reflectIsland(baked){
  const {width,height,left,top,scale}=frame;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height+42;
  const g=canvas.getContext('2d');
  g.translate(0,height);g.scale(1,-1);
  for(let x=943;x<1279;x++){
    const anchor=water(x+.5)-top;
    g.drawImage(baked,(x-left)*scale,0,scale,anchor*scale,x-left,height-anchor-anchor*.46,1,anchor*.46);
  }
  g.resetTransform();
  g.globalCompositeOperation='source-atop';
  g.fillStyle='rgba(42,108,146,.26)';g.fillRect(0,0,width,canvas.height);
  // 整条岸线共用一张蒙版。逐列直接合成会把先前画好的列清空。
  const mask=document.createElement('canvas');
  mask.width=width;mask.height=canvas.height;
  const m=mask.getContext('2d');
  for(let x=943;x<1279;x++){
    const y=water(x+.5)-top;
    m.fillStyle=wash(m,0,y,0,31,['#fff','rgba(255,255,255,.39)','rgba(255,255,255,.11)','rgba(255,255,255,0)']);
    m.fillRect(x-left,0,1,canvas.height);
  }
  g.globalCompositeOperation="destination-in";g.drawImage(mask,0,0);
  const out=document.createElement('canvas');
  out.width=width;out.height=canvas.height;
  const og=out.getContext('2d');
  for(let i=89;i<out.height;i++){
    const dx=Math.sin(i*1.7)*1.37+Math.cos(i*.7)*.75;
    og.globalAlpha=.8+.18*Math.sin(i*1.87);
    og.drawImage(canvas,0,i,width,1,dx,i,width,1);
  }
  return out;
}
