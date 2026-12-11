import {invitationSceneFrame,maaplaCompositorContent} from '../../shared/oonjal-photo.mjs';
export class SceneCompositor {
 constructor(canvas){this.canvas=canvas;this.disposed=false;this.loaded=false;}
 async load(master,content,{photos={},externalBackground=false,softwareExport=false}={}){
  this.master=master;this.photos=photos;this.content=content;
  const frame=document.createElement('iframe');this.frame=frame;
  frame.title='Personalised invitation';frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  frame.style.cssText='position:absolute;left:0;top:0;width:720px;height:1280px;border:0;transform-origin:0 0;pointer-events:none';
  this.canvas.style.visibility='hidden';this.canvas.insertAdjacentElement('afterend',frame);
  const resize=()=>{frame.style.transform=`scale(${this.canvas.getBoundingClientRect().width/720})`;};
  this.observer=new ResizeObserver(resize);this.observer.observe(this.canvas);resize();
  const loaded=new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=()=>reject(Error('The invitation could not load.'));});
  frame.src=invitationSceneFrame(master,photos)+'?design='+encodeURIComponent(master.sceneDesign)+(externalBackground?'&lite=0':'')+(externalBackground&&softwareExport?'&software=1':'');
  await loaded;if(this.disposed)return;
  const ready=frame.contentWindow.fmiFilmReady;if(!ready)throw Error('The invitation could not start.');
  this.film=await ready;if(this.disposed){this.film.destroy();return;}
  const studioPhotos=Object.fromEntries(Object.entries(master.defaultCharacterArt||{}).map(([slot,art])=>[slot,{mode:'prepared',url:art.path}]));
  this.rules=await this.film.init(maaplaCompositorContent(master,content,photos),{...studioPhotos,...photos},externalBackground);
  if(this.disposed)return;
  this.video=this.film.video;this.loaded=true;
 }
 setContent(content){this.content=content;this.pending=Promise.resolve(this.film.setContent(maaplaCompositorContent(this.master,content,this.photos)));this.pending.catch(()=>{});}
 async render(frame,options){await this.pending;if(this.disposed)return;this.rules=await this.film.render(frame,options);}
 activateMedia(){return this.film?.activateMedia?.();}
 async setPlayback(play,frame){
  if(!this.loaded||!this.film?.setPlayback)return;
  await this.film.setPlayback(play,frame);
  if(!this.disposed)this.playing=!this.video.paused;
 }
 validateText(){this.film.validate();}
 dispose(){this.disposed=true;this.loaded=false;this.observer?.disconnect();this.film?.destroy();this.frame?.remove();this.canvas.style.visibility='';}
}
