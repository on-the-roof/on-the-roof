// 输入仅为当前场景的透明素材，沿用正式绘制的取色、波纹和柔边。
import {lakeMirror,reflectIsland} from "./water.js";
import {reflect} from "./sudi.js";

self.onmessage=({data:{id,name,images}})=>{
  try {
    let result;
    if(name==="sudi")result=reflect(...images);
    else {
      const image=images[0];
      const source=new OffscreenCanvas(image.width,image.height);
      source.getContext("2d").drawImage(image,0,0);
      result=name==="gushan"?reflectIsland(source):lakeMirror(name,source);
    }
    // 苏堤的画布会复用，下一轮绘制仍从空白像素开始。
    const bitmap=result.transferToImageBitmap();
    self.postMessage({id,name,bitmap},[bitmap]);
  }catch{
    self.postMessage({id,name});
  }finally{
    for(const image of images)image.close();
  }
};
