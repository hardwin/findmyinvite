import {useCallback,useEffect,useRef,useState} from 'react';
import {Clock3,ImageOff,LoaderCircle} from 'lucide-react';
import {interrupted,videoRequest} from './request';
import {SceneReferences,type SceneReferencesMap} from './SceneReferences';
import {SceneNavigation,SceneProgress} from './SceneNavigation';
type Scene={slot:string;id:string;state:'queued'|'processing'|'ready'|'failed'|'original';retryable:boolean;reason?:string;preview?:string};
type Status={started:boolean;approved:boolean;scenes:Scene[]};
type Props={invitationId:string;templateId:string;roles:string[];labels:Record<string,string>;samples:Record<string,string|undefined>;footer:HTMLElement|null;index:number;onIndex:(index:number)=>void;references:SceneReferencesMap;saveReference:(role:string,file:File)=>Promise<void>;save:()=>Promise<void>;onApproved:(scenes:Scene[])=>Promise<void>};
function Preview({id,label,preview,onPreview,onLoad}:{id:string;label:string;preview?:string;onPreview:(id:string,url:string)=>void;onLoad:(id:string)=>void}){
 const [error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{if(preview&&!retry)return;
  let active=true;setError(false);
  void videoRequest<{preview:string}>('/api/video-personalise?action=media&review=1&id='+id).then(result=>{
   if(active){onPreview(id,result.preview);setRetry(0);}
  }).catch(()=>{if(active)setError(true);});
  return ()=>{active=false;};
 },[id,preview,retry,onPreview]);
 return error?<><small>Couldn’t load this preview.</small><button type="button" onClick={()=>setRetry(n=>n+1)}>Reload image</button></>:preview?<img src={preview} alt={label} onLoad={()=>onLoad(id)} onError={()=>setError(true)}/>:<small>Loading image…</small>;
}
function failureMessage(reason?:string){
 if(reason==='character-sheet')return 'We couldn’t create a character sheet from one of your saved portraits.';
 if(reason==='image-quality')return 'The illustration didn’t have a clear outline for this scene.';
 if(reason==='preparation')return 'We couldn’t prepare the saved photos for this scene.';
 if(reason==='submission')return 'The image service couldn’t accept this scene.';
 if(reason==='unconfirmed')return 'We couldn’t confirm that the image service started this scene.';
 return 'The image service didn’t return a usable illustration for this scene.';
}
export function OneClickPhotos(p:Props){
 const [batch,setBatch]=useState<Status>(),[actionPending,setActionPending]=useState(''),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const acting=useRef(false),revision=useRef(0);
 const previews=useRef(new Map<string,string>());
 function applyStatus(status:Status){
  for(const scene of status.scenes)if(scene.preview)previews.current.set(scene.id,scene.preview);
  setBatch({...status,scenes:status.scenes.map(scene=>({...scene,preview:previews.current.get(scene.id)}))});
 }
 const rememberPreview=useCallback((id:string,url:string)=>{
  previews.current.set(id,url);
  setBatch(old=>old&&({...old,scenes:old.scenes.map(s=>s.id===id?{...s,preview:url}:s)}));
 },[]);
 const busy=!!actionPending;
 const reviewKey='fmi-video-reviewed:'+p.invitationId;
 const [seen,setSeen]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem(reviewKey)||'{}')||{};}catch{return {};}});
 useEffect(()=>{try{localStorage.setItem(reviewKey,JSON.stringify(seen));}catch{}},[reviewKey,seen]);
 const args={invitationId:p.invitationId,templateId:p.templateId};
 const endpoint='/api/video-personalise?action=oneclick-';
 useEffect(()=>{let active=true,timer:ReturnType<typeof setTimeout>,checks=0;
  async function refresh(){
   const requested=revision.current;
   try{
    const status=await videoRequest<Status>(endpoint+'status&'+new URLSearchParams({...args,knownPreviews:[...previews.current.keys()].join(',')}));
    if(!active)return;
    if(requested!==revision.current||acting.current){timer=setTimeout(refresh,3000);return;}
    applyStatus(status);setError('');
    if(status.started&&status.scenes.some(s=>s.state==='processing'||s.state==='queued')){
     if(++checks%6===0)await videoRequest(endpoint+'resume',args);
     if(active)timer=setTimeout(refresh,3000);
    }
   }catch{if(active){setError('Couldn’t check your scene images. Your order is saved.');timer=setTimeout(refresh,6000);}}
  }
  void refresh();return()=>{active=false;clearTimeout(timer);};
 },[p.invitationId,p.templateId,reload]);
 async function act(action:string,slot?:string){
  if(acting.current)return;acting.current=true;revision.current++;setActionPending(action);setError('');
  try{
   if(action==='start')await p.save();
   const next=await videoRequest<Status>(endpoint+action,{...args,slot});applyStatus(next);
   if(action==='approve')await p.onApproved(next.scenes);else setReload(n=>n+1);
  }catch(e){setError((e as Error).message);if(interrupted(e))setReload(n=>n+1);}finally{acting.current=false;revision.current++;setActionPending('');}
 }
 const scenes=batch?.scenes||[],index=Math.min(p.index,Math.max(0,scenes.length-1)),scene=scenes[index];
 const needsReview=(s:Scene)=>s.state!=='original'&&(s.state!=='ready'||!seen[s.id]);
 const remaining=scenes.findIndex(needsReview);
 const otherRemaining=scenes.findIndex((s,i)=>i!==index&&needsReview(s));
 const readyElsewhere=scenes.findIndex((s,i)=>i!==index&&s.state==='ready'&&!seen[s.id]);
 const last=index===scenes.length-1;
 return <section className="vp-oneclick">
  {!batch?<p role="status">Loading your illustrations…</p>:!batch.started?<SceneReferences count={Object.keys(p.labels).length} roles={p.roles} references={p.references} onSave={p.saveReference}>{portraits=><button type="button" className="vp-primary" disabled={busy||p.roles.some(r=>!portraits[r])} onClick={()=>void act('start')}>Create my illustrations</button>}</SceneReferences>:scene&&
   <article className="vp-scene-upload" aria-label={p.labels[scene.slot]}>
    <SceneProgress index={index} count={scenes.length} personalised={scenes.filter(s=>s.state==='ready'||s.state==='original').length} ready/>
    <h3>{p.labels[scene.slot]}</h3>
    <div className="vp-image-choices">
     {p.samples[scene.slot]&&<figure><div className="vp-choice-art"><img alt={p.labels[scene.slot]+' original illustration'} src={p.samples[scene.slot]}/></div><figcaption>Original</figcaption></figure>}
     {scene.state!=='original'&&<figure><div className="vp-choice-art">{scene.state==='ready'?<Preview key={scene.id} id={scene.id} preview={scene.preview} onPreview={rememberPreview} label={p.labels[scene.slot]+' personalised illustration'} onLoad={id=>setSeen(prev=>prev[id]?prev:{...prev,[id]:true})}/>:<span className="vp-scene-status" role="status">{scene.state==='failed'?<ImageOff aria-hidden="true"/>:scene.state==='queued'?<Clock3 aria-hidden="true"/>:<LoaderCircle aria-hidden="true"/>}{scene.state==='failed'?'Illustration unavailable':scene.state==='queued'?'In the queue':'Creating illustration…'}</span>}</div><figcaption>Personalised</figcaption></figure>}
    </div>
    {scene.state==='original'&&<p>Original illustration selected for this scene.</p>}
    {scene.state==='queued'&&<p>We’ll create this illustration automatically when it’s your turn.</p>}
    {scene.state==='failed'&&<div className="vp-scene-actions"><p>{failureMessage(scene.reason)} {scene.retryable?'Retry with your saved photos, or use the original.':'You can use the original illustration to finish your invitation.'}</p>
     {scene.retryable&&<button type="button" className="vp-primary" disabled={busy} onClick={()=>void act('retry',scene.slot)}>{actionPending==='retry'?'Retrying illustration…':'Retry this illustration'}</button>}
     <button type="button" disabled={busy} onClick={()=>void act('original',scene.slot)}>Use original for this scene</button></div>}
    {readyElsewhere>=0&&scene.state!=='ready'&&scene.state!=='original'&&<button type="button" onClick={()=>p.onIndex(readyElsewhere)}>View a ready illustration</button>}
    <SceneNavigation target={p.footer} previous={index>0?()=>p.onIndex(index-1):undefined} busy={actionPending==='approve'}
     label={!last?'Next scene':otherRemaining>=0?'Review remaining scenes':remaining<0?'Approve illustrations':scene.state==='failed'?'Choose an illustration':'Waiting for this scene'}
     canContinue={!last||otherRemaining>=0||remaining<0&&!busy}
     next={()=>{if(!last)p.onIndex(index+1);else if(otherRemaining>=0)p.onIndex(otherRemaining);else if(remaining<0)void act('approve');}}/>
   </article>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
