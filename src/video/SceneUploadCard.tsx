import './scene-uploads.css';
import {Check,UserRound,UsersRound} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {SceneFilePicker} from './SceneFilePicker';
import {SceneChatGPT} from './SceneChatGPT';
import {SceneNavigation,SceneProgress} from './SceneNavigation';
import type {Portraits} from './SceneReferences';
import {videoCustomerMessage} from '../../shared/video-customer-message.mjs';
import {TransferProgress} from './TransferProgress';

type Props={
 sheetUrl:string; slot:string; label:string; index:number; count:number; reference?:string; prompt:string;
 roles:string[]; portraits:Portraits; onEditReferences:()=>void;
 selected?:{id:string;mode:string}; selectedURL?:string; checkedId?:string;
 pending?:{id:string;url:string;localId?:string}; busy:boolean; uploadError?:string;
 cutoutError?:string; onRetryCutout:()=>void; uploading:boolean; savedPhotoError:boolean; onReloadPhoto:()=>void;
 onUpload:(file:File)=>Promise<void>; onRetryUpload:()=>Promise<void>;
 footer:HTMLElement|null; personalised:number; onBack:()=>void; onNext:(choice?:'studio')=>Promise<void>;
};
export function SceneUploadCard(p:Props){
 const [message,setMessage]=useState(''),[requested,setRequested]=useState(false);
 const [saving,setSaving]=useState(false);
 const lock=useRef(false),title=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{title.current?.focus({preventScroll:true});title.current?.closest('.vp-form-body')?.scrollTo({top:0});},[p.slot]);
 const hasImage=!!(p.pending?.id||p.selected);
 const displayed=p.pending?.url||p.selectedURL;
 const failed=!!p.uploadError||!!p.pending&&!p.pending.id&&!p.uploading;
 const busy=p.busy||saving;
 async function next(original:boolean){
  if(busy||lock.current)return;
  lock.current=true;setSaving(true);setMessage('');
  try{await p.onNext(original?'studio':undefined);}
  catch{setMessage('Couldn’t save this scene. Please try again.');}
  finally{lock.current=false;setSaving(false);}
 }
 const Icon=p.roles.length>1?UsersRound:UserRound;
 return <article className="vp-scene-upload" aria-label={p.label} aria-busy={saving}>
  <SceneProgress index={p.index} count={p.count} personalised={p.personalised}/>
  <h3 ref={title} tabIndex={-1}>{p.label}</h3>
  <div className="vp-image-choices">
   <figure><div className="vp-choice-art">{p.reference?<img src={p.reference} alt={p.label+' original illustration'}/>:<Icon aria-hidden="true"/>}</div><figcaption>Original</figcaption></figure>
   <figure className={hasImage?'vp-selected-image':''}><div className="vp-choice-art">{displayed?<img src={displayed} alt={p.label+' personalised illustration'}/>:<><Icon aria-hidden="true"/><span>Your illustration</span></>}</div><figcaption>{hasImage&&<Check size={15}/>}Personalised</figcaption></figure>
  </div>
  {p.uploading?<div role="progressbar" aria-label="Uploading your picture…"><TransferProgress label="Saving your illustration…"/></div>:
   failed?<div role="alert">{videoCustomerMessage(p.uploadError,'Your upload didn’t finish.')} {p.pending?.localId&&<button type="button" disabled={busy} onClick={()=>void p.onRetryUpload()}>Retry upload</button>}</div>:
   p.cutoutError?<div role="alert">{p.cutoutError} <button type="button" onClick={p.onRetryCutout}>Retry illustration</button></div>:
   p.savedPhotoError&&p.selected&&!displayed?<button type="button" onClick={p.onReloadPhoto}>Reload illustration</button>:null}
  <div className="vp-scene-actions">
   <SceneChatGPT sheetUrl={p.sheetUrl} slot={p.slot} roles={p.roles} portraits={p.portraits} sample={p.reference} prompt={p.prompt} onEdit={p.onEditReferences} onCreate={()=>setRequested(true)} secondary={requested||hasImage} disabled={busy}/>
   <SceneFilePicker label={hasImage?'Replace illustration':'Upload created image'} secondary={!requested||hasImage} disabled={busy} onPick={file=>{setMessage('');void p.onUpload(file);}}/>
   <button type="button" className="vp-skip-scene" disabled={busy} onClick={()=>void next(true)}>Keep original &amp; skip</button>
  </div>
  {message&&<p role="alert">{message}</p>}
  <SceneNavigation target={p.footer} previous={p.index>0?p.onBack:p.onEditReferences} busy={busy} canContinue={hasImage||p.checkedId==='studio'} label={p.index+1===p.count?'Review invitation':'Next scene'} next={()=>void next(!hasImage)}/>
 </article>;
}
