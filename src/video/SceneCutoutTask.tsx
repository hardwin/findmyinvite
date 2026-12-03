import {useEffect,useRef} from 'react';
import {videoRequest} from './request';

type Status={ready:boolean;failed?:boolean;started?:boolean};
type Props={id:string;retry:number;onReady:()=>void;onError:(message:string)=>void};

// Watch the saved media, independently of which scene or form step is open.
export function SceneCutoutTask({id,retry,onReady,onError}:Props){
 const callbacks=useRef({onReady,onError});callbacks.current={onReady,onError};
 useEffect(()=>{
  let active=true,checks=0,timer:ReturnType<typeof setTimeout>;
  const url='/api/video-personalise?action=cutout&id='+encodeURIComponent(id);
  async function check(first:boolean){
   try{
    // The signed completion callback normally finishes the image. Reconcile
    // occasionally with the provider in case callback delivery was delayed.
    let status=await videoRequest<Status>(url+(++checks%8?'&stored=1':''));
    if(!active)return;
    if(first&&!status.ready&&(status.started===false||retry>0&&status.failed)){
     status=await videoRequest<Status>(url+(retry?'':'&initial=1'),{});
    }
    if(!active)return;
    if(status.ready){callbacks.current.onReady();return;}
    if(status.failed)throw Error('Upload a transparent PNG or retry preparing this picture.');
    timer=setTimeout(()=>void check(false),checks<3?700:1800);
   }catch(e){if(active)callbacks.current.onError((e as Error).message);}
  }
  void check(true);
  return ()=>{active=false;clearTimeout(timer);};
 },[id,retry]);
 return null;
}
