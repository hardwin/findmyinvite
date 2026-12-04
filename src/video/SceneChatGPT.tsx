import {useEffect,useRef,useState} from 'react';
import {Sparkles,X} from 'lucide-react';
import {type Portraits} from './SceneReferences';
import {copyScenePrompt} from './scene-share';
import {assistHeaders} from './assist';
import {templateToken} from '../templates/api';

type Props={sheetUrl:string;slot:string;roles:string[];portraits:Portraits;sample?:string;prompt:string;onEdit:()=>void;onCreate:()=>void;secondary:boolean;disabled:boolean};
type Sheet={prompt:string;key:string;file:File;url:string;original?:File};
export function SceneChatGPT({sheetUrl,slot,roles,portraits,sample,prompt,onEdit,onCreate,secondary,disabled}:Props){
 const [sheet,setSheet]=useState<Sheet>(),[failed,setFailed]=useState(''),[retry,setRetry]=useState(0);
 const [manual,setManual]=useState(false),[copy,setCopy]=useState(''),[status,setStatus]=useState('');
 const [sharing,setSharing]=useState(false),lock=useRef(false);
 const field=useRef<HTMLTextAreaElement>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const missing=roles.filter(role=>!portraits[role]);
 const key=JSON.stringify([sheetUrl,sample,roles.map(role=>portraits[role]),prompt]);
 const ready=sheet?.key===key?sheet:undefined;
 function manualShare(){
  setManual(true);setStatus('Use the steps below to open your request in ChatGPT.');
 }
 useEffect(()=>{
  let active=true,url='';
  setSheet(undefined);setFailed('');setStatus('');setCopy('');setManual(false);
  if(missing.length)return;
  const controller=new AbortController();
  void (async()=>{
   const original=sample?fetch(sample,{signal:controller.signal}).then(async response=>{
    if(!response.ok)return;
    const blob=await response.blob(),ext=blob.type==='image/jpeg'?'jpg':blob.type.split('/')[1];
    if(['webp','png','jpg'].includes(ext))return new File([blob],'01-'+slot+'-style.'+ext,{type:blob.type});
   }).catch(()=>undefined):undefined;
   const token=await templateToken();
   const res=await fetch(sheetUrl,{headers:{...assistHeaders(),...(token?{Authorization:'Bearer '+token}:{})},cache:'no-store',signal:controller.signal});
   if(!res.ok)throw Error('Scene sheet unavailable');
   const text=decodeURIComponent(res.headers.get('X-Scene-Prompt')||'');
   if(!text)throw Error('Scene prompt unavailable');
   const file=new File([await res.blob()],slot+'-chatgpt.png',{type:'image/png'});
   const style=await original;
   if(active){url=URL.createObjectURL(file);setSheet({key,file,url,prompt:text,original:style});}
  })().catch(()=>{if(active)setFailed(key);});
  return ()=>{active=false;controller.abort();if(url)URL.revokeObjectURL(url);};
 },[key,sheetUrl,slot,sample,retry]);
 async function share(){
  if(!ready||lock.current)return;
  let files=[ready.file];
  try{
   if(!navigator.share||!navigator.canShare){manualShare();return;}
   if(ready.original&&navigator.canShare({files:[ready.original,ready.file]}))files=[ready.original,ready.file];
   else if(!navigator.canShare({files})){manualShare();return;}
   lock.current=true;setSharing(true);setStatus('');
   // Invoke on the tap itself. Reading images after the tap loses activation on iOS.
   await navigator.share(navigator.canShare({files,text:ready.prompt})?{files,text:ready.prompt}:{files});
   dialog.current?.close();onCreate();
  }catch(e){if((e as Error).name!=='AbortError')manualShare();}
  finally{lock.current=false;setSharing(false);}
 }
 async function copyPrompt(){
  if(await copyScenePrompt(ready?.prompt||prompt)){setCopy('Prompt copied');return;}
  setCopy('Select and copy the prompt below.');requestAnimationFrame(()=>{field.current?.focus();field.current?.select();});
 }
 return <>
  <button type="button" className={(secondary?'':'vp-primary ')+'vp-create-image'} disabled={disabled} onClick={()=>{setStatus('');setManual(false);dialog.current?.showModal();}}><Sparkles size={17} aria-hidden="true"/>Create with ChatGPT</button>
  <dialog ref={dialog} className="vp-chatgpt-sheet" aria-labelledby="vp-sheet-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
   <div className="vp-chatgpt">
    <header><h3 id="vp-sheet-title">Create your illustration</h3><button type="button" aria-label="Close instructions" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
    <ol><li>Open ChatGPT and send the prepared image request.</li><li>Save the illustration ChatGPT creates.</li><li>Return here and upload it.</li></ol>
    {missing.length?<button type="button" onClick={()=>{dialog.current?.close();onEdit();}}>Add {missing.join(' and ')} {missing.length===1?'photo':'photos'}</button>:
     failed===key?<p role="alert">Couldn’t prepare this illustration. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:
     <button type="button" className="vp-primary" disabled={!ready||sharing} onClick={()=>void share()}>{ready?'Open ChatGPT':'Preparing your request…'}</button>}
    {status&&<p role="status">{status}</p>}
  <details open={manual} onToggle={e=>setManual(e.currentTarget.open)}><summary>Need help?</summary>
   {/Instagram/i.test(navigator.userAgent)&&<p>For file downloads, use Instagram’s menu to open this invitation in Safari or Chrome. Sign in with the same account to resume.</p>}
   {ready?<><a className="vp-sample-link" download={ready.file.name} href={ready.url}>Save prepared request</a>
    <p>Start a new chat in <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" onClick={()=>{dialog.current?.close();onCreate();}}>ChatGPT</a>, attach the saved request and send “Create the illustration described below the photos.”</p></>:
    <p>Open <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT</a> and attach {sample&&<>the <a href={sample} target="_blank" rel="noopener noreferrer" download>style sample</a> first, then </>}{roles.map(role=>'your '+role+' photo').join(', then ')}.</p>}
   <button type="button" onClick={()=>void copyPrompt()}>Copy ChatGPT prompt</button>
   {copy&&<p role="status">{copy}</p>}
   <textarea ref={field} aria-label="Scene prompt" readOnly rows={3} value={ready?.prompt||prompt} onFocus={e=>e.currentTarget.select()}/>
  </details>
   </div>
  </dialog>
 </>;
}
