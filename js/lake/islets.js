// 小瀛洲与湖心亭独立绘制。轮廓按定稿 1672 × 941 坐标的四倍记录，原点为 (729,457)。
// 素材裁切和倒影仍取原图水线。只在投影时按各自的水线中心缩放、上移。
export const frames={
  isletFar:{x:775,y:463,w:128,h:40,water:500,depth:.80,scale:.90,lift:14},
  isletNear:{x:868,y:525,w:94,h:38,water:560,depth:.66,scale:.80,lift:35}
};
const layers=new Map();
function draw(g,d,color){
  g.fillStyle=color;g.fill(new Path2D(d));
}
function tint(g,x,y,x1,y1,...colors){
  const grad=g.createLinearGradient(x,y,x1,y1);
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
  return grad;
}
function far(g){
  // 右后方两重树冠及下探的枝条。
  draw(g,'M363 124Q367 91 392 76Q406 57 426 55Q423 30 452 38Q471 33 475 48Q485 27 500 37Q513 34 531 39Q549 43 543 53Q577 51 572 75Q589 75 605 65Q622 54 636 66Q662 63 654 91Q682 91 674 115Q695 132 679 149Q672 161 655 150Q644 158 632 151L619 168L383 170Z',tint(g,510,41,539,163,'#c8bf54','#a5b05a','#709a78','#497d78'));
  draw(g,'M551 115Q552 84 584 81Q605 55 630 63Q657 66 654 93Q679 92 674 115Q696 130 680 150Q671 158 659 150Q643 158 634 148L617 164L546 159Z',tint(g,597,72,630,155,'#d8c95c','#82a076','#51857d'));
  draw(g,'M585 82Q591 68 607 66Q615 57 629 66Q645 61 650 77L632 75Q651 92 645 100L630 91Q616 96 620 107Q608 104 603 94L588 105L595 84Z',tint(g,610,64,628,105,'#f0d554','#b3b458'));
  draw(g,'M595 166Q602 154 604 128Q610 134 602 166ZM554 165L546 144L560 165ZM496 168L492 144L502 166Z','#456f71');
  // 山脊左侧的三团亮叶与压在下方的蓝绿背阴面。
  draw(g,'M200 141Q189 119 210 102Q209 85 226 81Q237 65 249 76Q255 59 273 71L293 83Q297 63 310 55Q315 36 339 42Q348 27 359 45Q387 41 391 67Q404 69 410 81L425 143L409 168L244 167L239 147Q222 155 213 145Z',tint(g,276,54,308,167,'#f3da57','#bbc057','#709d70','#52847a'));
  draw(g,'M200 143Q193 115 208 103Q215 103 214 91Q217 83 225 83Q232 67 249 76Q255 59 273 71L289 80Q267 75 282 92Q261 86 270 108Q244 104 246 133L235 117L226 145L219 126L210 140L209 126Z',tint(g,224,82,246,145,'#ffe55e','#e6d560','#b1b761'));
  draw(g,'M276 117Q279 97 294 82Q295 68 309 60Q316 37 339 42Q347 29 358 45Q378 41 386 58L365 55Q350 61 352 81Q366 70 374 88Q354 84 342 104L334 92Q318 94 314 114Q301 96 276 117Z',tint(g,329,45,345,109,'#f7de56','#e1d261','#b3b857'));
  draw(g,'M271 153Q258 131 286 126Q291 112 307 114Q318 95 338 117Q318 118 313 135L307 153L302 140Q284 146 280 156L279 142Z',tint(g,300,112,305,159,'#d9c95b','#a4b165'));
  draw(g,'M349 145Q373 95 402 83Q453 67 509 88Q558 93 579 130Q585 151 576 166L355 169Z',tint(g,455,83,471,169,'#adc05b','#759b79','#407c75'));
  // 中间最高处是两片有缺口的黄绿冠顶。
  draw(g,'M360 118Q357 99 374 92Q374 83 390 84Q400 78 404 69Q405 55 428 55Q422 31 449 38Q467 31 476 48Q483 34 494 35Q499 29 508 39Q527 34 538 45L543 56Q525 48 516 65Q539 61 547 76Q524 71 529 90Q497 69 493 90L470 101L463 85L448 108L432 97L414 114L396 107L392 124L380 111Z',tint(g,415,50,482,130,'#f8de55','#e2d35f','#b7bc5d'));
  draw(g,'M429 96Q450 77 447 66Q460 72 465 56Q476 63 466 79L476 87L462 88L465 99L446 90Z','#c8c05b');
  draw(g,'M377 160Q379 133 406 137Q410 116 430 123Q438 99 468 99Q481 83 501 98Q487 101 486 116Q509 101 536 122Q514 120 509 147L498 139L478 151L473 132Q464 140 453 128Q449 146 429 143L422 162L414 150Q401 142 394 163Z',tint(g,400,111,506,144,'#e3d35c','#c7c159','#88a166'));
  draw(g,'M343 147Q341 126 362 128Q374 122 382 135L363 140L355 152Z','#a9b55c');
  draw(g,'M541 122Q550 101 565 101Q581 95 594 121L573 120L561 131L557 118Z','#afb55c');
  // 上层亮叶和下方枝影交错，压住叶片之间的直缝。
  draw(g,'M471 65Q480 40 505 42Q514 32 530 46Q505 41 514 63L502 57L488 74L481 68L469 83Z','#e4d056');
  draw(g,'M432 123Q439 109 457 112Q470 103 493 111Q485 114 477 130L469 121Q452 138 442 137L445 122Z','#d5c65a');
  draw(g,'M314 85Q322 70 334 75L345 90L334 87L326 104L321 89L308 97Z','#e6d35b');
  draw(g,'M521 98Q530 79 545 89Q566 79 579 99Q568 94 562 103Q551 94 543 111Z','#85a074');
  draw(g,'M237 155Q241 114 263 114Q250 134 257 145L248 142L241 158Z','#7ea275');
  draw(g,'M542 159Q566 141 576 152L580 113Q607 113 595 155L590 166L570 158Z',tint(g,585,119,579,165,'#89a274','#537e73'));
  draw(g,'M229 162Q323 164 396 166L469 168L608 163Q658 157 654 174Q640 180 570 178Q416 186 290 174L205 167Z',tint(g,230,163,614,183,'#80a17a','#5c8a6e','#43747a'));
  draw(g,'M244 167L316 167L335 172L300 175L267 172ZM341 172L410 172L443 176L371 179L340 176Z','#babb58');
  draw(g,'M419 176L557 174L513 179L434 182Z','#7b995f');
}
function near(g){
  // 湖心亭是三组树丛，中央最高，向左伸出的树梢下留一道水色。
  draw(g,'M573 380Q566 360 577 353Q575 337 595 333Q604 321 610 311Q615 301 638 310Q648 292 665 311Q678 307 689 323Q699 304 719 305Q720 280 739 291Q745 275 765 284Q774 280 777 294Q801 289 800 309Q821 321 816 338Q826 328 843 323Q854 314 872 323Q896 321 892 337Q912 335 910 359Q928 375 910 396Q892 384 888 405L630 407Q630 380 612 388Q597 395 585 383Z',tint(g,709,298,727,405,'#edd552','#c8c451','#749a70','#47796e'));
  draw(g,'M573 380Q565 359 582 348Q575 330 602 325Q608 297 638 310Q650 291 664 311Q681 304 690 323Q675 327 677 347Q658 340 648 358L639 350L622 376L617 357L604 372L601 363Q589 369 585 384Z',tint(g,615,318,626,383,'#ffe459','#f5d657','#c3bd52'));
  draw(g,'M619 396Q617 368 640 362Q671 340 692 352Q708 364 702 403L647 408Z',tint(g,651,351,666,407,'#b6b651','#568467'));
  draw(g,'M626 377Q638 351 665 357Q681 346 694 367Q670 358 659 379L651 369L634 382Z','#d6c558');
  draw(g,'M678 350Q681 317 700 316Q705 302 721 305Q719 280 739 291Q742 276 759 283Q773 279 779 295Q803 287 800 311Q820 316 815 349Q836 378 807 405L695 406Q677 376 678 350Z',tint(g,734,304,755,408,'#eed450','#9ba551','#477b6e'));
  draw(g,'M688 345Q688 306 721 306Q720 282 739 291Q742 276 761 283Q774 278 778 295Q801 287 800 311Q778 302 765 324Q791 318 801 340Q782 332 771 351L769 337Q749 333 737 354L732 339Q711 346 702 366L705 342Z',tint(g,743,300,762,359,'#ffe957','#f4d34b','#b6b346'));
  draw(g,'M695 402Q698 370 728 365Q754 347 780 366Q802 363 802 403Z',tint(g,745,354,746,405,'#a6af51','#518467'));
  draw(g,'M701 399Q701 379 721 377Q734 355 760 362Q775 358 786 376Q761 365 756 391L747 379L729 394L723 386L711 400Z',tint(g,733,361,750,400,'#e4d04a','#a5ad53'));
  draw(g,'M792 390Q807 347 838 334Q857 315 878 328Q899 324 897 344Q914 343 911 360Q927 377 910 394Q890 381 888 407L797 404Z',tint(g,849,320,863,404,'#dfcf56','#9fad5e','#53857b'));
  draw(g,'M798 363Q799 345 822 343Q837 316 854 324Q867 313 885 331L893 340Q869 336 881 360Q864 345 853 363L840 351Q817 350 819 370Z',tint(g,843,325,859,365,'#f4da58','#beb553'));
  draw(g,'M815 392Q818 378 833 377Q844 367 853 384L836 382L825 397Z','#a7b357');
  draw(g,'M675 357Q671 348 686 336Q707 337 716 325Q721 351 692 352L688 368Z','#bcc359');
  draw(g,'M711 332Q714 316 729 311Q735 291 760 296L754 310L768 317L751 320L744 338Q738 324 729 336L724 325Z','#f9d74c');
  draw(g,'M766 323Q789 306 801 331L785 325L777 341Z','#ebc948');
  draw(g,'M595 359Q609 327 625 341L630 335L637 349L620 360L615 351L604 372Z','#f5d555');
  draw(g,'M838 350Q856 329 876 343L866 350L879 362L855 354L851 366Z','#d3c354');
  draw(g,'M720 404Q742 401 755 378L756 396L769 389L770 406ZM791 404L800 390L802 404Z','#547c6e');
  draw(g,'M562 411Q602 402 663 404L763 406L865 403Q919 402 911 417Q816 425 706 418L623 417Z',tint(g,586,405,862,415,'#85a369','#668e60','#467578'));
  draw(g,'M614 407L664 407L678 414L626 417ZM685 409L747 411L771 419L698 418Z','#bfc249');
}
export function islet(name){
  if(layers.has(name))return layers.get(name);
  const f=frames[name],c=document.createElement('canvas');
  c.width=f.w*4;c.height=f.h*4;
  const g=c.getContext('2d');
  g.translate((729-f.x)*4,(457-f.y)*4);
  if(name==='isletFar')far(g);else near(g);
  g.resetTransform();g.globalCompositeOperation='source-atop';
  g.fillStyle=name==='isletNear'?'rgba(53,83,195,.079)':'rgba(54,92,177,.056)';
  g.fillRect(0,0,c.width,c.height);
  g.globalCompositeOperation='source-over';
  layers.set(name,c);return c;
}

// 反射以实际水线为轴，与岛身共享当天的光照和雾色。
export function lakeMirror(name,source){
  const f=frames[name],axis=(f.water-f.y)*4;
  const out=document.createElement('canvas');
  out.width=source.width;out.height=108;
  const g=out.getContext('2d');
  for(let y=0;y<out.height;y++){
    const offset=4.2*Math.sin(y*.19)+2.6*Math.sin(y*.57);
    const sample=Math.max(0,axis-1-Math.floor(y*1.24));
    g.globalAlpha=(1-y/out.height)**1.22*(.79+.13*Math.sin(.25*y)+.07*Math.sin(.6*y));
    g.drawImage(source,0,sample,out.width,1,offset,y,out.width,1);
  }
  g.globalCompositeOperation='source-atop';
  g.fillStyle='rgba(64,138,167,.18)';g.fillRect(0,0,out.width,out.height);
  return out;
}
export function waterMarks(g,isl,alpha,seconds){
  // 水线两侧错落的窄弧只在风小、天亮时可见。
  g.save();g.translate(isl.x+isl.width*.5,isl.waterY);
  const span=isl.width*.5;
  for(const side of [-1,1])for(let k=0;k<3;k++){
    const s=span*(.98+k*.24)+Math.sin(seconds*.67+k)*1.6;
    const x=side*s;
    const end=x-side*(8+k*3);
    const paint=g.createLinearGradient(end,0,x,0);
    paint.addColorStop(0,'rgba(224,244,255,0)');paint.addColorStop(1,'#e4f6ff');
    g.globalAlpha=alpha*(1-k*.22);
    g.strokeStyle=paint;g.lineWidth=k===0?1.3:.79;
    g.beginPath();g.moveTo(end,-1-k*.64);
    g.quadraticCurveTo(x+side*5,0,end,2+k*1.18);g.stroke();
  }
  g.restore();
}
// 石塔轮廓只在首次绘制时解析，倒影线程导入本模块时无需创建路径。
let towerPaths;
function getTowerPaths() {
  return towerPaths ??= {
    reflection: new Path2D("M-3.5 0L3.6 0L2 4L2.3 7L1.4 12L.3 22L-1.7 14L-1.3 8Z"),
    glint: new Path2D("M-2.7 0L0 0L-.55 6L.3 7L-.35 19L-1.6 13L-1 8L-2.2 5Z"),
    body: new Path2D("M-7 .2L-5 -1.8L-3 -2.3L-3 -5Q-4 -7 -2.8 -10L-2.4 -11L-4 -11.5L-1.6 -13L-.5 -19L.6 -19L1.6 -13L3.7 -11.3L2.4 -11L2.8 -9Q3.8 -7 3 -5L3.6 -2L5 -1.6L6 .2Z"),
    side: new Path2D("M1.2 -13L2.7 -10L2.5 -7L3.9 -2L1 -2.1L1 -5L1.5 -7L.7 -11Z"),
    base: new Path2D("M-6 0L5.8 -.4L5.2 .8L-5.5 .8Z"),
    ledges: new Path2D("M-4 -11.4L3.7 -11.4L2.5 -10.5L-2.9 -10.5ZM-3.2 -6.6L3.1 -6.9L3 -6.2L-3 -6Z"),
    highlights: new Path2D("M-6 -.6L-4.5 -1.8L.4 -2.3L.7 -.7ZM-3.7 -11.8L-.6 -13.6L.5 -11.7ZM-1.1 -14L-.6 -19L.3 -19L.3 -14Z"),
    snow: new Path2D("M-4 -11.5L0 -13.2L4 -11.5Z"),
  };
}

function paintTower(g,path,color) {
  g.fillStyle=color;
  g.fill(path);
}

// 三座石塔以远岛为锚点，前后落水高度不同。天气及节日状态由场景传入。
export function towers(g,isl,light,sky,festival,wet,col){
  // 母图下每座塔高约 5 像素。落水点围绕三塔中心收拢，塔身与灯影共用同一尺度。
  const size=.27;
  const paths=getTowerPaths();
  const f=frames.isletFar;
  const sx=isl.width/(f.w*f.scale),sy=isl.height/(f.h*f.scale);
  const centerX=isl.x+isl.width/2;
  const cream=col([255,239,198],[255,198,134],[84,95,120],.99);
  const buff=col([232,200,163],[198,151,129],[54,68,87],.99);
  const shade=col([116,99,100],[118,89,86],[34,47,67],.98);
  const white=col([255,248,216],[255,225,179],[114,124,155],.97);
  const dim=col([77,106,123],[69,75,91],[14,26,42],.66);
  const ring=col([231,250,255],[240,213,191],[70,107,140],.48);
  // 塔群与小瀛洲之间保留一线水面。
  const towerWaterY=isl.waterY-8*sy;
  // 三塔使用相同的局部渐变，仍按各自的位置和缩放绘制。
  const reflection=tint(g,0,0,0,22,buff,'rgba(248,211,155,0)');
  const glint=tint(g,0,0,0,18,cream,'rgba(255,227,177,0)');
  const stone=tint(g,-3,0,3.5,0,cream,buff,shade);
  const ripples=[[1,13],[8,7],[17,14]].map(([v,w])=>[v,w,tint(g,-w,0,w,0,'transparent',ring,'transparent')]);
  for(const [x,y,scale] of [[760.6,517,.99],[808.4,520.7,.91],[784.4,523.8,1.04]]){
    const tx=784.4+(x-784.4)*.76;
    const ty=520.5+(y-520.5)*.8;
    g.save();g.translate(centerX+(tx-f.x-f.w/2)*sx,towerWaterY+(ty-f.water)*sy);
    // 先定位水线，再一起缩放塔身、倒影、积雪和灯光。
    g.scale(sy*scale*size,sy*scale*size);
    g.save();
    // 倒影纵向拉开，保留水面细光。
    g.scale(1.1,1.63);
    g.globalAlpha=wet ? .24 : .58;
    paintTower(g,paths.reflection,reflection);
    paintTower(g,paths.glint,glint);
    for(const [v,w,paint] of ripples){
      g.fillStyle=paint;
      g.fillRect(-w,v,w*2,.75);
    }
    g.restore();
    paintTower(g,paths.body,stone);
    paintTower(g,paths.side,shade);
    paintTower(g,paths.base,dim);
    paintTower(g,paths.ledges,shade);
    paintTower(g,paths.highlights,white);
    if(light.snowCover>.05){
      g.save();g.globalAlpha=Math.min(1,light.snowCover*2);
      paintTower(g,paths.snow,'#e7f4fa');g.restore();
    }
    g.fillStyle=shade;g.beginPath();g.ellipse(-.36,-8,.38,.54,0,0,Math.PI*2);g.fill();
    if(festival||light.night>.45){
      g.globalAlpha=festival ? .94 : sky.lampGlow*.23;
      g.fillStyle='#ffd78e';g.beginPath();g.arc(-.36,-8,.74,0,Math.PI*2);g.fill();
      if(festival){
        g.globalAlpha=.23;g.beginPath();g.ellipse(0,6,1.3,5.3,0,0,Math.PI*2);g.fill();
      }
    }
    g.restore();
  }
}
