import {useEffect,useRef,useState} from 'react';
import {Share2} from 'lucide-react';
import {type Portraits} from './SceneReferences';
import {copyScenePrompt} from './scene-share';
import {assistHeaders} from './assist';
import {templateToken} from '../templates/api';

type Props={sheetUrl:string;slot:string;roles:string[];portraits:Portraits;sample?:string;prompt:string;onEdit:()=>void;onCreate:()=>void};
type Sheet={prompt:string;key:string;file:File;url:string};
export function SceneChatGPT({sheetUrl,slot,roles,portraits,sample,prompt,onEdit,onCreate}:Props){
 const [sheet,setSheet]=useState<Sheet>(),[failed,setFailed]=useState(''),[retry,setRetry]=useState(0);
 const [manual,setManual]=useState(false),[copy,setCopy]=useState(''),[status,setStatus]=useState('');
 const [sharing,setSharing]=useState(false),lock=useRef(false);
 const field=useRef<HTMLTextAreaElement>(null);
 const missing=roles.filter(role=>!portraits[role]);
 const key=JSON.stringify([sheetUrl,roles.map(role=>portraits[role]),prompt]);
 const ready=sheet?.key===key?sheet:undefined;
 function manualShare(){
  setManual(true);setStatus('Save the scene sheet below and attach it in a new ChatGPT chat.');
 }
 useEffect(()=>{
  let active=true,url='';
  setSheet(undefined);setFailed('');setStatus('');setCopy('');setManual(false);
  if(missing.length)return;
  void (async()=>{
   const token=await templateToken();
   const res=await fetch(sheetUrl,{headers:{...assistHeaders(),...(token?{Authorization:'Bearer '+token}:{})},cache:'no-store'});
   if(!res.ok)throw Error('Scene sheet unavailable');
   const text=decodeURIComponent(res.headers.get('X-Scene-Prompt')||'');
   if(!text)throw Error('Scene prompt unavailable');
   const file=new File([await res.blob()],slot+'-chatgpt.png',{type:'image/png'});
   if(active){url=URL.createObjectURL(file);setSheet({key,file,url,prompt:text});}
  })().catch(()=>{if(active)setFailed(key);});
  return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[key,sheetUrl,slot,retry]);
 async function share(){
  if(!ready||lock.current)return;
  onCreate();
  const files=[ready.file];
  try{
   if(!navigator.share||!navigator.canShare?.({files})){manualShare();return;}
   lock.current=true;setSharing(true);setStatus('');
   // Invoke on the tap itself. Reading images after the tap loses activation on iOS.
   await navigator.share(navigator.canShare({files,text:ready.prompt})?{files,text:ready.prompt}:{files});
   setStatus('When your image is ready, save it in ChatGPT and upload it below.');
  }catch(e){if((e as Error).name!=='AbortError')manualShare();}
  finally{lock.current=false;setSharing(false);}
 }
 async function copyPrompt(){
  if(await copyScenePrompt(ready?.prompt||prompt)){setCopy('Prompt copied');return;}
  setCopy('Select and copy the prompt below.');requestAnimationFrame(()=>{field.current?.focus();field.current?.select();});
 }
 return <div className="vp-chatgpt">
  {missing.length?<button type="button" onClick={onEdit}>Add {missing.join(' and ')} reference {missing.length===1?'photo':'photos'}</button>:
   failed===key?<p role="alert">Couldn’t prepare this scene. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:
   <button type="button" className="vp-primary vp-create-image" disabled={!ready||sharing} onClick={()=>void share()}><Share2 size={17} aria-hidden="true"/>{ready?'Create image':'Preparing scene…'}</button>}
  <p>{status||'Choose ChatGPT in the share menu. Send the scene in a new chat, then upload the transparent PNG here.'}</p>
  <details open={manual} onToggle={e=>setManual(e.currentTarget.open)}><summary>Other ways to open in ChatGPT</summary>
   {/Instagram/i.test(navigator.userAgent)&&<p>For file downloads, use Instagram’s menu to open this invitation in Safari or Chrome. Sign in with the same account to resume.</p>}
   {ready?<><a className="vp-sample-link" download={ready.file.name} href={ready.url}>Save scene sheet</a>
    <p>Start a new chat in <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT</a>, attach the saved sheet and send “Create the illustration described below the photos.”</p></>:
    <p>Open <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT</a> and attach your {roles.join(' and ')} {roles.length===1?'photo':'photos'}{sample&&<> first, then the <a href={sample} target="_blank" rel="noopener noreferrer" download>style sample</a> last</>}.</p>}
   <button type="button" onClick={()=>void copyPrompt()}>Copy ChatGPT prompt</button>
   {copy&&<p role="status">{copy}</p>}
   <textarea ref={field} aria-label="Scene prompt" readOnly rows={3} value={ready?.prompt||prompt} onFocus={e=>e.currentTarget.select()}/>
  </details>
 </div>;
}
