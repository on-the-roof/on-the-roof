// 天台地砖只绘制可见窄带。投影跟随近景底板的裁切，树影、积雪和水洼在其上独立绘制。
export const floorStart = 779;
const vertex = `
attribute vec2 point;
varying vec2 uv;
void main() {
  gl_Position = vec4(point,0.,1.);
  uv = point * .5 + .5;
}`;
const fragment = `
precision highp float;
varying vec2 uv;
uniform vec4 frame;
uniform vec4 light;
uniform float wet;

float hash(vec2 p) {
  vec3 t = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
  t += dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float wash(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
float stroke(float n,float edge) {
  return smoothstep(edge-.035,edge+.035,n);
}
float line(float d, float r, float aa) {
  return 1.-smoothstep(max(0.,r-aa),r+aa,abs(d));
}
void main(){
  // 在 1672 × 941 母图坐标里做反透视，横缝依次经过 904、867、836。
  float x=frame.x+uv.x*frame.y;
  float y=942.7-uv.y*frame.z;
  float depth=y-410.;
  float stepX=114.*depth/531.;
  float stepY=depth*depth/6175.;
  vec2 grid=vec2((x-842.)/stepX,6175./depth-12.5);
  vec2 p=grid*vec2(112.,40.);
  float grain=hash(floor(p*1.3))-.5;
  float tooth=wash(p/vec2(3.4,1.7))-.5;
  vec2 joint=(fract(grid+.5)-.5)*vec2(stepX,stepY)+.28*tooth;
  vec2 tile=floor(grid);
  float tone=hash(tile)-.5;
  float hue=hash(tile+71.)-.5;

  // 干刷的断口沿着砖面展开。大块铺色，小块提亮，留少量偏紫的石粉。
  vec2 q=vec2(p.x-.85*p.y,p.y+.082*p.x);
  float broad=wash(q/vec2(69.,23.));
  float brush=wash(q/vec2(31.,9.)+37.);
  float dry=wash(q/vec2(9.,2.6)+18.);
  float mark=brush*.65+dry*.17+broad*.18+tooth*.056;
  float fleck=stroke(mark,.68)*(.48+.52*dry)+.26*stroke(dry+tooth*.13,.85);
  float mineral=stroke(1.-mark,.69)+.25*stroke(1.-dry,.86);
  float value=11.*tone+19.*(broad-.5)+7.*(brush-.5)+3.*tooth+2.1*grain;
  float night=light.x, dusk=light.y, mute=light.z, sun=light.w;
  float cool=clamp(2.5*mute+.23*wet,0.,1.);
  float back=smoothstep(.02,.82,uv.y);
  vec3 base=mix(vec3(201.,180.,177.),vec3(225.,195.,178.),back);
  base+=vec3(7.,3.,-4.)*hue;
  base=mix(base,mix(vec3(149.,154.,165.),vec3(185.,184.,184.),back),cool);
  base=mix(base,mix(vec3(147.,122.,137.),vec3(195.,153.,143.),back),dusk*(1.-cool*.65));
  base=mix(base,vec3(38.,49.,73.)+vec3(10.,10.,12.)*back,night);
  base-=wet*vec3(19.,16.,13.)*(1.-.7*night);
  vec3 finish=vec3(value)+vec3(13.,10.,5.)*fleck*(.55+.45*sun)-vec3(10.,6.,2.)*mineral;
  finish+=vec3(8.,5.,-2.)*(stroke(.6*broad+.4*mark,.63)-.22);
  // 缝线及细小的倒角亮边在低分辨率下按像素宽度抗锯齿。
  float aa=clamp(.52*frame.w,.36,1.45);
  float side=sqrt(1.+pow(abs(x-842.)/depth,2.));
  float seam=max(line(joint.x/side,.53,aa),line(joint.y,.56,aa));
  float lip=max(line(joint.x/side-1.,.45,aa),line(joint.y+1.,.43,aa));
  float intensity=.23+.60*brush+.38*tooth+.28*(1.-back);
  finish+=intensity*(vec3(9.,8.,6.)*lip-vec3(25.,21.,17.)*seam)*min(1.,.65/aa);
  finish-=vec3(26.,22.,17.)*exp(-.6*frame.z*(1.-uv.y));
  gl_FragColor=vec4((base+finish*(1.-.62*night)*(1.-.28*wet))/255.,1.);
}`;

function setup(canvas) {
  const gl=canvas.getContext("webgl",{alpha:false,depth:false,antialias:false,preserveDrawingBuffer:true});
  if (!gl) return null;
  const program=gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    console.warn("地面着色器不可用，沿用旧底板",gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const loc=gl.getAttribLocation(program,"point");
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const uniform=name=>gl.getUniformLocation(program,name);
  const frame=uniform("frame"),light=uniform("light"),wet=uniform("wet");
  let previous="";
  return (width,height,m,w,s)=>{
    if (gl.isContextLost()) return null;
    const key=[width,height,m.ox,m.P,w,s.cacheKey].join("/");
    if (key!==previous) {
      if (canvas.width!==width) canvas.width=width;
      if (canvas.height!==height) canvas.height=height;
      gl.viewport(0,0,width,height);
      gl.uniform4f(frame,-m.ox*1672/m.P,w*1672/m.P,941*(1-floorStart/900),w*1672/m.P/width);
      gl.uniform4f(light,s.night,s.duskWeight,s.weatherMute,s.sunStrength);
      gl.uniform1f(wet,s.wetness);
      gl.drawArrays(gl.TRIANGLES,0,3);
      previous=key;
    }
    return canvas;
  };
}
let render;
export function paving(ctx,w,h,m,s) {
  if (render===undefined) {
    const canvas=document.createElement("canvas");
    canvas.addEventListener("webglcontextlost",e=>e.preventDefault());
    canvas.addEventListener("webglcontextrestored",()=>{render=setup(canvas);});
    render=setup(canvas);
  }
  return render?.(ctx.canvas.width,Math.ceil(ctx.canvas.height*(1-m.Y(floorStart)/h)),m,w,s);
}
