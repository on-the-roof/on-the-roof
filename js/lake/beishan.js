// 北山街长卷。相机和素材加载器共用房屋、灯光、树冠与偏航锚点。
import { SCENE_ASSETS } from "../config.js";
const street=SCENE_ASSETS.beishan;
const mod=street.modular;

// 在 5120 × 520 长卷上以每栋底边中心为锚点。左边两栋成组，中段留给树冠。
mod.villaLayout=[
  {x:1330,y:334,h:122,idx:0,shade:.98},
  {x:1907,y:337,h:135,idx:1,shade:.99},
  {x:3245,y:343,h:133,idx:2,shade:.98},
  {x:3520,y:235,h:78,idx:3,shade:.97}
];

// 坡顶折线和窗户中心按原图集各自裁出的四张图量取，随房屋一起缩放。
const shapes=[
  {w:476,h:226,top:[[1,114],[237,0],[474,107]],bottom:[[1,116],[115,151],[474,108]],light:[240,182]},
  {w:479,h:217,top:[[1,118],[172,18],[302,15],[477,121]],bottom:[[1,119],[104,144],[477,122]],light:[284,91]},
  {w:487,h:198,top:[[79,11],[384,1],[485,104]],bottom:[[79,12],[166,130],[485,105]],light:[86,80]},
  {w:497,h:211,top:[[1,109],[173,19],[251,1],[349,55],[414,78],[495,114]],bottom:[[1,110],[246,136],[317,127],[425,148],[495,115]]}
];
street.villas=mod.villaLayout.map(({x,y,h,idx})=>{
  const s=shapes[idx],k=h/s.h;
  const at=([px,py])=>[x+(px-s.w/2)*k,y-h+py*k];
  // 第四栋只在树后露出屋脊，夜里不在树梢加灯。
  const [wx,wy]=s.light?at(s.light):[x,street.naturalH];
  return {u:wx/street.naturalW,v:wy/street.naturalH,roofTop:s.top.map(at),roofBot:s.bottom.map(at)};
});

// 保留树种、原始配色和独立风动。低处接住屋檐，较高的树丛错开烟囱和老虎窗。
function move(group,from,x,y,h) {
  const item=group.find(t=>t.x===from);
  if(!item)throw Error("未找到北山街树冠 "+from);
  Object.assign(item,{x,y,h});
}
const {backForest:back,frontForest:front,swayTrees:wind}=mod;
// 在树冠下垫几簇背阴香樟，风动及窄屏平移时墙脚也不会透出水色。
const undergrowth=[825,1030,1876].map((x,i)=>({
  x,y:497+(i%3)*5,h:257,type:"c",idx:[0,2,4][i%3],flip:i%2===1,shade:.93
}));
back.unshift(...undergrowth);
move(back,95,90,415,392);
move(back,310,298,416,329);
move(back,675,674,439,238);
move(back,1180,1210,442,253);
move(back,1410,1420,455,211);
move(back,1645,1490,447,264);
move(back,1845,1670,446,261);
move(back,2120,2110,449,231);
move(back,2385,2315,440,284);
move(back,2635,2550,440,307);
move(back,2845,2810,442,290);
move(back,3110,3080,447,254);
move(back,3390,3420,451,282);
move(back,3690,3675,430,298);
move(back,4560,4520,427,290);
move(back,4860,4830,426,336);
move(back,5060,5100,420,324);
move(front,1215,1144,520,240);
move(front,1490,1525,520,241);
move(front,1775,1710,520,246);
move(front,2025,1812,520,217);
move(front,2305,2200,520,265);
move(front,2820,2450,520,253);
move(front,3045,2990,520,245);
move(front,3325,3460,520,265);
move(front,3620,3695,520,287);
move(wind,1380,1448,499,208);
move(wind,1900,2055,499,216);
move(wind,3185,3085,493,195);
front.push({x:1220,y:475,type:"c",idx:3,h:178,flip:false,shade:.97});
front.push({x:1420,y:451,type:"p",idx:3,h:156,flip:true,shade:1});
front.push({x:1876,y:479,type:"p",idx:3,h:187,flip:true,shade:.99});
front.push({x:2830,y:466,type:"p",idx:3,h:258,flip:false,shade:.98});
front.push({x:3245,y:481,type:"c",idx:3,h:188,flip:true,shade:1});
front.push({x:3520,y:440,type:"p",idx:1,h:249,flip:true,shade:1});
front.push({x:3620,y:424,type:"c",idx:1,h:250,flip:false,shade:.98});
