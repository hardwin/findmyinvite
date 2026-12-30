import {TrackedFilmCompositor} from './tracked-film-compositor.mjs';
let compositor:any=null;
(window as any).videoRender={
 async init(master:any,content:any,photos={}){
  compositor?.dispose();
  compositor=new TrackedFilmCompositor(document.getElementById('film'));
  await compositor.load(master,content,{externalBackground:true,photos});
  compositor.validateText();
 },
 async frame(index:number,backgroundUrl:string,_petals:string,_layer:string,maskUrl:string,_direct=true,format='image/png',personalUrl?:string){
  if(!compositor)throw Error('Renderer not initialized');
  await compositor.render(index,{backgroundUrl,maskUrl,personalUrl});
  return (document.getElementById('film') as HTMLCanvasElement).toDataURL(format,0.97).split(',')[1];
 }
};
