import './scene-uploads.css';
import {Check,UserRound,UsersRound} from 'lucide-react';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {SceneFilePicker} from './SceneFilePicker';
import {SceneChatGPT} from './SceneChatGPT';
import type {Portraits} from './SceneReferences';
import {videoCustomerMessage} from '../../shared/video-customer-message.mjs';
import {privateVideoFile} from './private-file';
import {videoRequest} from './request';
import {TransferProgress} from './TransferProgress';

type Props={
 slot:string; label:string; index:number; count:number; reference?:string; prompt:string;
 roles:string[]; portraits:Portraits; onEditReferences:()=>void;
 selected?:{id:string;mode:string}; selectedURL?:string; subject:string; checkedId?:string;
 pending?:{id:string;url:string;localId?:string}; busy:boolean; uploadError?:string; onClearError:()=>void;
 savedPhotoError:boolean; onReloadPhoto:()=>void;
 onUpload:(file:File)=>Promise<void>; onRetryUpload:()=>Promise<void>;
 onPick:(personal:boolean)=>void; onBack:()=>void; onNext:(choice?:'studio'|{id:string;mode:'cutout'|'prepared'})=>Promise<void>;
};
type CutoutState={ready:boolean;failed?:boolean;started?:boolean};
const endpoint='/api/video-personalise?action=';
export function SceneUploadCard(p:Props){
 const [message,setMessage]=useState(''),[guideOpen,setGuideOpen]=useState(false);
 const [image,setImage]=useState(''),[cutoutError,setCutoutError]=useState(''),[retry,setRetry]=useState(0);
 const [loadedURL,setLoadedURL]=useState(''),[brokenURL,setBrokenURL]=useState('');
 const lock=useRef(false);
 const [saving,setSaving]=useState(false);
 const [confirmedId,setConfirmedId]=useState('');
 const [personal,setPersonal]=useState(p.checkedId==='choosing-studio'?false:!!p.pending||!!p.selected||p.checkedId==='choosing-upload');
 const uploadId=personal?p.pending?.id:undefined;
 const resultPanel=useRef<HTMLElement>(null);
 useEffect(()=>{
  let live=true,timer:ReturnType<typeof setTimeout>,objectURL='';
  const stop=()=>{live=false;clearTimeout(timer);if(objectURL)URL.revokeObjectURL(objectURL);};
  setImage('');setCutoutError('');
  async function show(id:string,suffix:string){
   const blob=await privateVideoFile(endpoint+'media&id='+encodeURIComponent(id)+suffix);
   if(live){objectURL=URL.createObjectURL(blob);setImage(objectURL);}
  }
  if(!uploadId)return stop;
  const url=endpoint+'cutout&id='+encodeURIComponent(uploadId);
  const check=async(first:boolean)=>{
   try{
    let status=await videoRequest<CutoutState>(url);
    if(!live)return;
    if(first&&!status.ready&&(status.started===false||retry>0&&status.failed))status=await videoRequest<CutoutState>(url,{});
    if(!live)return;
    if(status.failed)throw Error('The background could not be removed. Retry or upload another image.');
    if(status.ready)await show(uploadId,'&cutout=1');
    else timer=setTimeout(()=>void check(false),2500);
   }catch(e){if(live)setCutoutError(videoCustomerMessage((e as Error).message,'Your upload is saved. Retry to check this image.'));}
  };
  void check(true);return stop;
 },[uploadId,retry]);
 const choice=uploadId&&image?{id:uploadId,mode:'cutout' as const}:undefined;
 const reviewId=uploadId||p.selected?.id;
 const confirmed=!!reviewId&&confirmedId===reviewId;
 const resultURL=p.pending?image:p.selectedURL;
 const uploadFailed=!!p.uploadError||!!p.pending&&!uploadId&&!p.busy;
 const loadFailed=!!resultURL&&brokenURL===resultURL||!!p.selected&&!p.pending&&!p.selectedURL&&p.savedPhotoError;
 const hasUpload=personal&&!!(p.pending||p.selected||p.busy||p.uploadError);
 const stage=!hasUpload?'choose':p.busy?'uploading':uploadFailed||cutoutError||loadFailed?'error':
  resultURL&&loadedURL===resultURL?'review':uploadId&&!image?'removing':'loading';
 const progressLabel=stage==='uploading'?'Uploading your picture…':stage==='removing'?'Removing the background…':'Loading your scene image…';
 const processing=stage==='uploading'||stage==='removing'||stage==='loading';
 useLayoutEffect(()=>{
  const panel=resultPanel.current;
  if(!panel)return;
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'nearest',behavior:'instant'});
 },[stage]);
 async function next(){
  if(p.busy||lock.current||(personal&&(stage!=='review'||!confirmed)))return;
  lock.current=true;setSaving(true);setMessage('');
  try{await p.onNext(personal?choice:'studio');}catch{setMessage('Couldn’t save this scene. Please try again.');}finally{lock.current=false;setSaving(false);}
 }
 const displayed=personal?resultURL:p.pending?.url||p.selectedURL;
 const Icon=p.subject.includes(' and ')?UsersRound:UserRound;
 function pick(next:boolean){
  if(next===personal||saving)return;
  setPersonal(next);setConfirmedId('');setMessage('');p.onClearError();p.onPick(next);
 }
 function retryImage(){
  if(uploadFailed){
   if(!uploadId&&p.pending?.localId)void p.onRetryUpload();
   else p.onClearError();
  }else if(uploadId){
   setCutoutError('');setImage('');setRetry(n=>n+1);
  }else{
   setBrokenURL('');p.onReloadPhoto();
  }
 }
 const artwork=<div className="vp-image-choices" role="group" aria-label={'Choose artwork for '+p.label}>
   <button type="button" aria-pressed={!personal} disabled={p.busy} onClick={()=>pick(false)}>
    <span className="vp-choice-art">{p.reference?<img src={p.reference} alt={p.label+' template artwork'}/>:<Icon aria-hidden="true"/>}</span>
    <span>Our drawing</span>{!personal&&<Check className="vp-pick-check" aria-hidden="true"/>}
   </button>
   <button type="button" aria-pressed={personal} disabled={p.busy} onClick={()=>pick(true)}>
    <span className="vp-choice-art vp-personal-art">{displayed?<img src={displayed} alt={p.label+' personal image'} onLoad={()=>setLoadedURL(displayed)} onError={()=>setBrokenURL(displayed)}/>:<Icon aria-hidden="true"/>}</span>
    <span>My photo</span>{personal&&<Check className="vp-pick-check" aria-hidden="true"/>}
   </button>
  </div>;
 const canCreate=p.roles.length>0&&p.roles.every(role=>!!p.portraits[role]);
 const instructions=<SceneChatGPT slot={p.slot} roles={p.roles} portraits={p.portraits} sample={p.reference} prompt={p.prompt} onEdit={p.onEditReferences} onCreate={()=>pick(true)}/>;
 const uploadButton=<SceneFilePicker label={hasUpload?'Replace picture':'Add picture from ChatGPT'} secondary={hasUpload} disabled={p.busy||saving} onPick={file=>{
  pick(true);setConfirmedId('');setMessage('');void p.onUpload(file);
 }}/>;
 return <article className="vp-scene-upload" aria-label={p.label} aria-busy={saving} inert={saving}>
  <p className="vp-eyebrow">Scene {p.index+1} of {p.count}</p><h3>{p.label}</h3>
  {hasUpload?<section ref={resultPanel} tabIndex={-1} className="vp-scene-result" aria-label={'Image review for '+p.label}>
   {processing&&<div className="vp-scene-progress" role="progressbar" aria-label={progressLabel}><TransferProgress label={progressLabel}/></div>}
   {stage==='error'&&<>
    <p role="alert">{videoCustomerMessage(p.uploadError||cutoutError,uploadFailed?'Your upload didn’t finish. Try again or choose a picture.':'Your scene image couldn’t load.')}</p>
    <div className="vp-result-actions">
     {(!uploadFailed||p.pending?.localId&&!uploadId)&&<button type="button" onClick={retryImage}>Retry</button>}
     {uploadFailed&&p.uploadError&&(uploadId||!p.pending&&p.selected)&&<button type="button" onClick={p.onClearError}>Use previous picture</button>}
     {uploadButton}
    </div>
   </>}
   {stage==='review'&&<p className="vp-review-status" role="status"><Check size={18} aria-hidden="true"/>{choice||p.selected?.mode==='cutout'?'Background removed':'Ready to review'}</p>}
   {resultURL&&<div hidden={stage!=='review'}>{artwork}</div>}
   {stage==='review'&&<>
    <label className="vp-scene-agreement">
     <input type="checkbox" required checked={confirmed} onChange={e=>setConfirmedId(e.target.checked&&reviewId?reviewId:'')}/>
     <span>I confirm that the image is correct for this scene.</span>
    </label>
    <button type="button" className="vp-primary vp-confirm-scene" disabled={!confirmed||saving} onClick={()=>void next()}>{saving?'Saving…':'Click to Proceed'}</button>
    {message&&<p role="alert">{message}</p>}
   </>}
  </section>:artwork}
  {(personal||canCreate)&&(hasUpload?<details className="vp-upload-guide" onToggle={e=>setGuideOpen(e.currentTarget.open)}><summary>Upload instructions</summary>{guideOpen&&instructions}</details>:instructions)}
  <div className="vp-scene-tools">
   {(!hasUpload||stage==='review')&&uploadButton}
   {hasUpload&&stage!=='review'&&<button type="button" disabled={p.busy} onClick={()=>pick(false)}>Use our drawing</button>}
   {p.index>0&&<button type="button" disabled={p.busy} onClick={p.onBack}>Previous scene</button>}
   {!personal&&<button type="button" className="vp-primary" disabled={p.busy} onClick={()=>void next()}>{saving?'Saving…':'Next'}</button>}
  </div>
  {!personal&&message&&<p role="alert">{message}</p>}
 </article>;
}
