// 所有轮廓共用定稿画幅的坐标。先把画面位置反算回长卷，运行时仍由相机投影。
export const left=38,right=949,sx=(right-left)/3200,sy=.33;
const start=750,end=677;
const slope=(end-start+(360-88)*sy)/(right-left);
const top=start-360*sy;
export const rawX=x=>(x-left)/sx;
export const rawY=(x,y)=>(y-top-slope*(x-left))/sy;
export function mapToSheet(g) {
  g.setTransform(1/sx,-slope/sy,0,1/sy,-left/sx,(left*slope-top)/sy);
}
const shore=[[38,750],[162,739],[240,732],[330,723.3],[430,714.2],[520,706],[605,698],[710,689],[795,683],[874,677.8],[889,677],[949,677]];
export function water(x) {
  for(let i=1;i<shore.length;i++){
    const [a,b]=shore[i-1],[c,d]=shore[i];
    if(x<=c)return b+(d-b)*(x-a)/(c-a);
  }
  return end;
}
export const thick=x=>7.15-2.9*Math.min(1,(x-100)/780);
export const surface=x=>water(x)-thick(x);
// 以断桥一侧的高柳和锦带桥前的末簇为两端。树冠少收一点，保留相邻枝叶的交叠。
export function treeScale(x) {
  const t=Math.max(0,Math.min(1,(x-180)/(850-180)));
  // 断桥端再压低树冠并收窄，沿堤逐渐减弱，到桥头前两簇保持原尺寸。
  const near=Math.max(0,1-(x-180)/(730-180));
  const trim=.10*Math.min(1,near);
  return {height:.66+.24*t-trim,width:.82+.13*t-trim};
}
export function walk(x) {
  if(x<878||x>941)return surface(x)+thick(x)*.31;
  const t=Math.abs(x-909.5)/31.5;
  return 665.1+9.2*(1+Math.cos(Math.PI*(1-t)))*.5;
}
export function setup(spec){
  spec.contacts=[360,88];
  spec.bridgeArchX=rawX(909.5);
  spec.bridgeArchWaterY=rawY(909.5,677);
  spec.road=[];
  spec.edgeLine=new Float32Array(401);
  for(let i=0;i<=3200;i+=4){
    const x=left+sx*i;
    spec.road.push([i,rawY(x,walk(x))]);
    if(i%8===0)spec.edgeLine[i/8]=rawY(x,water(x));
  }
  // 不能用旧图的大半径羽化处理细柳丝和桥栏，会把它们抹掉。
  spec.edgeBlend=false;
}
