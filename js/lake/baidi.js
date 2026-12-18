import {left,surface,thick,water,mapToSheet} from "./baidi-geometry.js";
import {autumnTrees,gradient} from "./baidi-trees.js";

function path(g,d,ink){
  g.fillStyle=ink;g.fill(new Path2D(d));
}
function strip(g,top,base,ink){
  g.beginPath();
  for(let x=left;x<=882;x++)g.lineTo(x,top(x));
  for(let x=882;x>=left;x--)g.lineTo(x,base(x));
  g.closePath();g.fillStyle=ink;g.fill();
}
function masonry(g,power){
  strip(g,surface,water,"#877e84");
  strip(g,surface,x=>water(x)-.94,"#b79783");
  strip(g,surface,x=>water(x)-thick(x)*.43,"#e2bc9d");
  strip(g,surface,x=>surface(x)+.76,"#f3daba");
  if(power>0){
    g.globalAlpha=power*.73;
    strip(g,surface,x=>water(x)-1.16,"#ffd4a9");
    strip(g,surface,x=>surface(x)+.82,"#fff0c8");
    g.globalAlpha=1;
  }
}
// 明暗两层的暖石拱，桥脚水线 677，拱洞宽 31，留空给船和水面。
function bridge(g,power){
  path(g,"M874 673 Q881 673 890 668 C902 661 917 661 929 668 Q938 674 950 673 L950 677 L925 677 C919 665.3 900 665.3 894 677 L874 677.7Z","#ae887b");
  path(g,"M874 673.8 Q883 672 889 669 C902 661 917 661 930 669 Q939 674 950 673.6 L950 676.1 L928 676.7 C919 663.2 899.7 663.2 891.2 676.9 L874 676.7Z","#e8c1a2");
  g.globalAlpha=.42+power*.52;
  path(g,"M872 673 Q881 673 890 667.6 C902 660.4 917 660.4 929 667.6 Q938 673 951 673 L950 674.8 Q939 675 928 669.7 C916 662.8 902 662.8 891 669.7 Q882 675 872 675Z","#ffe4b7");
  path(g,"M878 672.5 Q888 670 896 665.1 Q909 660.4 923 665.1 C912 662.4 903 662.9 896 666.4 Q884 672.6 878 672.5Z","#fff2d2");
  path(g,"M923 668 Q929 673 932 676.5 L926 676.5 Q923 671.4 919 669Z","#ffd8ab");
  g.globalAlpha=1;
  for(const [x,y,h] of [[885.6,671.8,5.3],[902.5,664.2,3.9],[927.8,669.6,3.4]]){
    g.fillStyle="#c49e88";g.fillRect(x-.64,y-h,1.28,h+.28);
    g.fillStyle="#ffe3bc";g.fillRect(x-.09,y-h,.76,h);
    g.fillRect(x-.85,y-h-.15,1.7,1.1);
  }
}
const crowns=[[91,149,1],[155,242,1],[278,311,.86],[305,386,.97],[421,437,.35],
  [452,544,1],[570,578,.28],[592,626,.75],[640,701,.89],[720,782,.9],[809,831,.68],[838,859,.53]];
function shade(g,sun){
  const {side,reach,power}=sun;
  if(power<.005||reach<-.3)return;
  const dx=Math.tanh(side*.85);
  g.save();
  strip(g,surface,water,"rgba(0,0,0,0)");
  g.clip();
  const opacity=power*Math.min(1,Math.max(0,(reach+.3)*1.9));
  // 树荫从路面越过临水石沿，间隙里漏下两三块暖光。
  for(const [a,b,k] of crowns){
    const w=b-a,h=thick(a),offset=dx*(w*.26+3);
    const grad=gradient(g,a+offset*.4,surface(a),b+offset*.4,surface(b),[[0,"rgba(79,100,146,0)"],[.12,"#667d9d"],[.76,"#637795"],[1,"rgba(85,98,140,0)"]]);
    g.globalAlpha=opacity*k*.75;g.fillStyle=grad;
    g.beginPath();g.moveTo(a-2,surface(a)-2);g.lineTo(b+1,surface(b)-2);
    g.lineTo(b+offset,water(b+offset)+1);g.lineTo(a+offset-3,water(a+offset)+1);g.fill();
    g.globalAlpha=opacity*k*.38;
    for(let n=0;n<5;n++){
      const x=a+(n+.5)*w/5+offset*.5;
      g.beginPath();g.ellipse(x,surface(x)+h*.46,w*.17,h*(.48+.14*Math.sin(n+a)),-.1,0,Math.PI*2);g.fill();
    }
    g.globalAlpha=opacity*.36;g.fillStyle="#ffe2bd";
    for(const u of [.29,.84]){
      const x=a+w*u+offset*.65;
      g.beginPath();g.ellipse(x,surface(x)+h*.67,w*.034,h*.106,-.14,0,Math.PI*2);g.fill();
    }
  }
  g.restore();
}
export function solarKey(light){
  const a=light.bankSun;
  return a&&a.power>.005?[Math.round(a.power*24),Math.round(a.side*8),Math.round(a.reach*6)].join("."):"soft";
}
export function composeBank(mod,spec,season,light,drawOther){
  const sun=light.bankSun||{side:0,power:0,reach:0};
  // 仅在晴天使用。与日照一起收弱，晚霞、夜色及其他天气仍走原始调色。
  const amount=season==="ginkgo"&&light.clearSky?Math.round(24*light.sunStrength*(1-light.duskWeight))/24:0;
  if(!mod.treeLayer||mod.treeSeason!==season||mod.peachAmount!==amount){
    mod.peachAmount=amount;
    mod.treeLayer=season==="ginkgo"?autumnTrees(amount):drawOther();
    mod.treeSeason=season;
  }
  const canvas=mod.bankCanvas??=document.createElement("canvas");
  if(canvas.width!==3200){canvas.width=3200;canvas.height=380}
  const g=canvas.getContext("2d");g.resetTransform();g.clearRect(0,0,3200,380);
  mapToSheet(g);masonry(g,sun.power);shade(g,sun);bridge(g,sun.power);
  g.resetTransform();g.drawImage(mod.treeLayer,0,0);
  return canvas;
}
