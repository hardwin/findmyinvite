import './scene-uploads.css';
import {Check,UserRound,UsersRound} from 'lucide-react';
import {useRef,useState} from 'react';
import {SceneFilePicker} from './SceneFilePicker';
import {SceneChatGPT} from './SceneChatGPT';
import type {Portraits} from './SceneReferences';
import {videoCustomerMessage} from '../../shared/video-customer-message.mjs';
import {TransferProgress} from './TransferProgress';

type Props={
 sheetUrl:string; slot:string; label:string; index:number; count:number; reference?:string; prompt:string;
 roles:string[]; portraits:Portraits; onEditReferences:()=>void;
 selected?:{id:string;mode:string}; selectedURL?:string; subject:string; checkedId?:string;
 pending?:{id:string;url:string;localId?:string}; busy:boolean; uploadError?:string; onClearError:()=>void;
 cutoutError?:string; onRetryCutout:()=>void; uploading:boolean; savedPhotoError:boolean; onReloadPhoto:()=>void;
 onUpload:(file:File)=>Promise<void>; onRetryUpload:()=>Promise<void>;
 onPick:(personal:boolean)=>void; onBack:()=>void; onNext:(choice?:'studio')=>Promise<void>;
};
export function SceneUploadCard(p:Props){
 const [message,setMessage]=useState(''),[guideOpen,setGuideOpen]=useState(false);
 const lock=useRef(false);
 const [saving,setSaving]=useState(false);
 const personal=p.checkedId==='choosing-studio'?false:!!p.pending||!!p.selected||p.checkedId==='choosing-upload';
 const hasUpload=personal&&!!(p.pending||p.selected||p.uploading||p.uploadError);
 const displayed=p.pending?p.pending.url:p.selectedURL;
 const uploadFailed=!!p.uploadError||!!p.pending&&!p.pending.id&&!p.uploading;
 async function next(){
  if(p.busy||lock.current)return;
  lock.current=true;setSaving(true);
  try{await p.onNext(personal?undefined:'studio');}
  catch{setMessage('Couldn’t save this scene. Please try again.');}
  finally{lock.current=false;setSaving(false);}
 }
 const Icon=p.subject.includes(' and ')?UsersRound:UserRound;
 function pick(next:boolean){
  if(next===personal||saving)return;
  setMessage('');p.onClearError();p.onPick(next);
 }
 const artwork=<div className="vp-image-choices" role="group" aria-label={'Choose artwork for '+p.label}>
   <button type="button" aria-pressed={!personal} disabled={p.busy} onClick={()=>pick(false)}>
    <span className="vp-choice-art">{p.reference?<img src={p.reference} alt={p.label+' template artwork'}/>:<Icon aria-hidden="true"/>}</span>
    <span>Our drawing</span>{!personal&&<Check className="vp-pick-check" aria-hidden="true"/>}
   </button>
   <button type="button" aria-pressed={personal} disabled={p.busy} onClick={()=>pick(true)}>
    <span className="vp-choice-art vp-personal-art">{displayed?<img src={displayed} alt={p.label+' personal image'}/>:<Icon aria-hidden="true"/>}</span>
    <span>My photo</span>{personal&&<Check className="vp-pick-check" aria-hidden="true"/>}
   </button>
  </div>;
 const canCreate=p.roles.length>0&&p.roles.every(role=>!!p.portraits[role]);
 const instructions=<SceneChatGPT sheetUrl={p.sheetUrl} slot={p.slot} roles={p.roles} portraits={p.portraits} sample={p.reference} prompt={p.prompt} onEdit={p.onEditReferences} onCreate={()=>pick(true)}/>;
 const uploadButton=<SceneFilePicker label={hasUpload?'Replace picture':'Add picture from ChatGPT'} secondary={hasUpload} disabled={p.busy||saving} onPick={file=>{
  pick(true);setMessage('');void p.onUpload(file);
 }}/>;
 return <article className="vp-scene-upload" aria-label={p.label} aria-busy={saving} inert={saving}>
  <p className="vp-eyebrow">Scene {p.index+1} of {p.count}</p><h3>{p.label}</h3>
  {artwork}
  {hasUpload&&<section className="vp-scene-result" aria-label={'Image status for '+p.label}>
   {p.uploading?<div role="progressbar" aria-label="Uploading your picture…"><TransferProgress label="Saving your picture…"/></div>:
    uploadFailed?<><p role="alert">{videoCustomerMessage(p.uploadError,'Your upload didn’t finish.')}</p>{p.pending?.localId&&<button type="button" onClick={()=>void p.onRetryUpload()}>Retry upload</button>}</>:
    p.cutoutError?<><p role="alert">{p.cutoutError}</p><button type="button" onClick={p.onRetryCutout}>Retry picture preparation</button></>:
    p.pending?.id?<div role="status"><TransferProgress label="Preparing your picture…"/></div>:
    p.savedPhotoError&&!p.selectedURL?<button type="button" onClick={p.onReloadPhoto}>Reload picture</button>:
    <p className="vp-review-status"><Check size={18} aria-hidden="true"/>Picture saved</p>}
  </section>}
  {(personal||canCreate)&&(hasUpload?<details className="vp-upload-guide" onToggle={e=>setGuideOpen(e.currentTarget.open)}><summary>Upload instructions</summary>{guideOpen&&instructions}</details>:instructions)}
  <div className="vp-scene-tools">
   {!p.uploading&&uploadButton}
   {p.index>0&&<button type="button" disabled={p.busy} onClick={p.onBack}>Previous scene</button>}
   {(!personal||p.selected||p.pending?.id)&&<button type="button" className="vp-primary" disabled={p.busy} onClick={()=>void next()}>{saving?'Saving…':'Next'}</button>}
  </div>
  {message&&<p role="alert">{message}</p>}
 </article>;
}
