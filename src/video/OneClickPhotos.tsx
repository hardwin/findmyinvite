import {useEffect,useState} from 'react';
import {videoRequest} from './request';
import {privateVideoFile} from './private-file';
import {SceneReferences,type SceneReferencesMap} from './SceneReferences';
type Scene={slot:string;id:string;state:'processing'|'ready'|'failed';retryable:boolean};
type Status={started:boolean;approved:boolean;scenes:Scene[]};
type Props={invitationId:string;templateId:string;roles:string[];labels:Record<string,string>;references:SceneReferencesMap;saveReference:(role:string,file:File)=>Promise<void>;save:()=>Promise<void>;onApproved:(scenes:Scene[])=>Promise<void>};
function Preview({id,label,onLoad}:{id:string;label:string;onLoad:(id:string)=>void}){
 const [url,setUrl]=useState(''),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true,object='';setError(false);
  void privateVideoFile('/api/video-personalise?action=media&cutout=1&id='+id).then(blob=>{if(active){object=URL.createObjectURL(blob);setUrl(object);}}).catch(()=>{if(active)setError(true);});
  return ()=>{active=false;if(object)URL.revokeObjectURL(object);};
 },[id,retry]);
 return error?<button type="button" onClick={()=>setRetry(n=>n+1)}>Reload image</button>:url?<img src={url} alt={label} onLoad={()=>onLoad(id)} onError={()=>setError(true)}/>:<small>Loading image…</small>;
}
export function OneClickPhotos(p:Props){
 const [batch,setBatch]=useState<Status>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const [seen,setSeen]=useState<Record<string,boolean>>({});
 const args={invitationId:p.invitationId,templateId:p.templateId};
 const endpoint='/api/video-personalise?action=oneclick-';
 useEffect(()=>{let active=true,timer:ReturnType<typeof setTimeout>,checks=0;
  async function refresh(){
   try{
    const status=await videoRequest<Status>(endpoint+'status&'+new URLSearchParams(args));
    if(!active)return;
    setBatch(status);setError('');
    if(status.started&&status.scenes.some(s=>s.state==='processing')){
     if(++checks%10===0||checks===1&&status.scenes.every(s=>s.state==='processing'))await videoRequest(endpoint+'resume',args);
     if(active)timer=setTimeout(refresh,3000);
    }
   }catch{if(active){setError('Couldn’t check your scene images. Your order is saved.');timer=setTimeout(refresh,6000);}}
  }
  void refresh();return()=>{active=false;clearTimeout(timer);};
 },[p.invitationId,p.templateId,reload]);
 async function act(action:string,slot?:string){
  if(busy)return;setBusy(true);setError('');
  try{
   await p.save();
   const next=await videoRequest<Status>(endpoint+action,{...args,slot});setBatch(next);
   if(action==='approve')await p.onApproved(next.scenes);else setReload(n=>n+1);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="vp-oneclick"><h3>One-click image creation</h3>
  {!batch?<p role="status">Checking saved images…</p>:!batch.started?<SceneReferences roles={p.roles} references={p.references} onSave={p.saveReference}>{portraits=><button type="button" className="vp-primary" disabled={busy||p.roles.some(r=>!portraits[r])} onClick={()=>void act('start')}>Create all scene images</button>}</SceneReferences>:
   <><p>Review each illustration before creating your video.</p><div className="vp-generated-grid">{batch.scenes.map(s=><figure key={s.id}>
    {s.state==='ready'?<Preview id={s.id} label={p.labels[s.slot]} onLoad={id=>setSeen(prev=>prev[id]?prev:{...prev,[id]:true})}/>:<p role="status">{s.state==='failed'?'Image needs attention':'Creating image…'}</p>}
    <figcaption>{p.labels[s.slot]}</figcaption>{s.retryable&&<button type="button" disabled={busy} onClick={()=>void act('retry',s.slot)}>Retry this image</button>}
    {s.state==='failed'&&!s.retryable&&<small>Contact support with your order for help with this scene.</small>}
   </figure>)}</div><button type="button" className="vp-primary" disabled={busy||batch.scenes.some(s=>s.state!=='ready'||!seen[s.id])} onClick={()=>void act('approve')}>{batch.approved?'Continue with approved images':'Approve scene images and continue'}</button></>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
