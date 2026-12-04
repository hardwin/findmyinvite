import {useEffect,useState} from 'react';
import {videoRequest} from './request';
import {privateVideoFile} from './private-file';
import {SceneReferences,type SceneReferencesMap} from './SceneReferences';
import {SceneNavigation,SceneProgress} from './SceneNavigation';
type Scene={slot:string;id:string;state:'processing'|'ready'|'failed';retryable:boolean};
type Status={started:boolean;approved:boolean;scenes:Scene[]};
type Props={invitationId:string;templateId:string;roles:string[];labels:Record<string,string>;samples:Record<string,string|undefined>;footer:HTMLElement|null;index:number;onIndex:(index:number)=>void;references:SceneReferencesMap;saveReference:(role:string,file:File)=>Promise<void>;save:()=>Promise<void>;onApproved:(scenes:Scene[])=>Promise<void>};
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
 const reviewKey='fmi-video-reviewed:'+p.invitationId;
 const [seen,setSeen]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem(reviewKey)||'{}')||{};}catch{return {};}});
 useEffect(()=>{try{localStorage.setItem(reviewKey,JSON.stringify(seen));}catch{}},[reviewKey,seen]);
 const args={invitationId:p.invitationId,templateId:p.templateId};
 const endpoint='/api/video-personalise?action=oneclick-';
 useEffect(()=>{let active=true,timer:ReturnType<typeof setTimeout>,checks=0;
  async function refresh(){
   try{
    const status=await videoRequest<Status>(endpoint+'status&'+new URLSearchParams(args));
    if(!active)return;
    setBatch(status);setError('');
    if(status.started&&status.scenes.some(s=>s.state==='processing')){
     if(++checks%6===0)await videoRequest(endpoint+'resume',args);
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
 const scenes=batch?.scenes||[],index=Math.min(p.index,Math.max(0,scenes.length-1)),scene=scenes[index];
 const remaining=scenes.findIndex(s=>s.state!=='ready'||!seen[s.id]);
 const last=index===scenes.length-1;
 return <section className="vp-oneclick">
  {!batch?<p role="status">Loading your illustrations…</p>:!batch.started?<SceneReferences count={Object.keys(p.labels).length} roles={p.roles} references={p.references} onSave={p.saveReference}>{portraits=><button type="button" className="vp-primary" disabled={busy||p.roles.some(r=>!portraits[r])} onClick={()=>void act('start')}>Create my illustrations</button>}</SceneReferences>:scene&&
   <article className="vp-scene-upload" aria-label={p.labels[scene.slot]}>
    <SceneProgress index={index} count={scenes.length} personalised={scenes.filter(s=>s.state==='ready').length}/>
    <h3>{p.labels[scene.slot]}</h3>
    <div className="vp-image-choices">
     {p.samples[scene.slot]&&<figure><div className="vp-choice-art"><img alt={p.labels[scene.slot]+' original illustration'} src={p.samples[scene.slot]}/></div><figcaption>Original</figcaption></figure>}
     <figure><div className="vp-choice-art">{scene.state==='ready'?<Preview key={scene.id} id={scene.id} label={p.labels[scene.slot]+' personalised illustration'} onLoad={id=>setSeen(prev=>prev[id]?prev:{...prev,[id]:true})}/>:<span role="status">{scene.state==='failed'?'Image needs attention':'Creating your illustration…'}</span>}</div><figcaption>Personalised</figcaption></figure>
    </div>
    {scene.retryable&&<button type="button" disabled={busy} onClick={()=>void act('retry',scene.slot)}>Retry this illustration</button>}
    {scene.state==='failed'&&!scene.retryable&&<p>Contact support with your order for help with this scene.</p>}
    <SceneNavigation target={p.footer} previous={index>0?()=>p.onIndex(index-1):undefined} busy={busy}
     label={!last?'Next scene':remaining>=0&&remaining!==index?'Review remaining scenes':'Approve illustrations'}
     canContinue={scene.state==='ready'&&!!seen[scene.id]}
     next={()=>{if(!last)p.onIndex(index+1);else if(remaining>=0)p.onIndex(remaining);else void act('approve');}}/>
   </article>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
