import {useEffect,useRef,useState,type ReactNode} from 'react';
import {privateVideoFile} from './private-file';
import {localMediaFile} from '../templates/local-media';
import {SceneFilePicker} from './SceneFilePicker';
import {UserRound,Check} from 'lucide-react';

export type SceneReferencesMap=Record<string,{id:string;localId?:string;identity?:string;useDefault?:boolean}|undefined>;
export type Portraits=Record<string,string|undefined>;
type Props={
 roles:string[]; references:SceneReferencesMap; count:number; resumeScenes?:boolean;
 onSave:(role:string,file:File)=>Promise<void>;
 children:(portraits:Portraits,edit:()=>void)=>ReactNode;
};
export const roleLabel=(role:string)=>role.charAt(0).toUpperCase()+role.slice(1);

export function SceneReferences({roles,references,count,resumeScenes=false,onSave,children}:Props){
 const [portraits,setPortraits]=useState<Portraits>({});
 const [editing,setEditing]=useState(()=>!resumeScenes&&roles.some(role=>!references[role]||references[role]?.useDefault||['left','right','unselected'].includes(references[role]?.identity||''))),[saving,setSaving]=useState('');
 const [issue,setIssue]=useState(''),[retry,setRetry]=useState(0),[unavailable,setUnavailable]=useState(false);
 const lock=useRef(false);
 const files=useRef(new Map<string,Blob>());
 const keys=JSON.stringify(roles.map(role=>{
  const r=references[role];
  return r&&!r.useDefault&&!['left','right','unselected'].includes(r.identity||'')?[role,r.id||'',r.localId||'']:[role,'',''];
 }));
 const [loadedKey,setLoadedKey]=useState('');
 useEffect(()=>{
  let active=true;
  const urls:string[]=[];
  setUnavailable(false);
  async function load(){
   const entries=await Promise.all((JSON.parse(keys) as string[][]).map(async ([role,id,localId])=>{
    if(!id&&!localId)return [role,undefined] as const;
    try{
     const mediaKey=id||localId;
     const blob=files.current.get(mediaKey)??(id?await privateVideoFile('/api/video-personalise?action=media&id='+encodeURIComponent(id)):await localMediaFile(localId));
     if(!active)return [role,undefined] as const;
     files.current.set(mediaKey,blob);
     const url=URL.createObjectURL(blob);urls.push(url);
     return [role,url] as const;
    }catch{if(active)setUnavailable(true);return [role,undefined] as const;}
   }));
   if(active){
    const used=new Set((JSON.parse(keys) as string[][]).map(([,id,localId])=>id||localId));
    for(const key of files.current.keys())if(!used.has(key))files.current.delete(key);
    setPortraits(Object.fromEntries(entries));setLoadedKey(keys);
   }
  }
  void load();
  return ()=>{active=false;urls.forEach(URL.revokeObjectURL);};
 },[keys,retry]);
 const current=loadedKey===keys?portraits:{};
 const complete=roles.every(role=>!!current[role]);
 const expanded=roles.length>0&&(editing||!resumeScenes&&loadedKey===keys&&!complete);
 function edit(){setEditing(true);}
 async function save(role:string,file:File){
  if(lock.current)return;
  lock.current=true;setSaving(role);setIssue('');
  try{await onSave(role,file);}
  catch{setIssue('Couldn’t save the '+role+' photo. Choose it again to retry.');}
  finally{lock.current=false;setSaving('');}
 }
 return <>
  {roles.length>0&&<section className={'vp-reference-setup'+(expanded?'':' vp-photos-added')} aria-label="Your photos">
   {expanded?<div>
    <h3>Let’s personalise your invitation</h3>
    <p>{roles.length>1?'Add a separate photo for each person. Choose photos where their faces are easy to see.':'Upload a clear photo of the '+roles[0]+'.'}</p>
    <div className="vp-reference-roles">{roles.map(role=><div key={role}>
     {current[role]?<img src={current[role]} alt={roleLabel(role)+' photo'}/>:<UserRound aria-hidden="true"/>}
     <SceneFilePicker portrait label={current[role]?'Change photo':'Add photo'} accessibleLabel={(current[role]?'Replace ':'Add ')+role+' photo'} disabled={!!saving} onPick={file=>void save(role,file)}/>
     <strong>{roleLabel(role)}</strong>
    </div>)}</div>
    {saving&&<p role="status">Saving {saving} photo…</p>}
    {!saving&&keys!==loadedKey&&<p role="status">Loading your photos…</p>}
    {issue&&<p role="alert">{issue}</p>}
    {unavailable&&<p role="alert">A photo couldn’t load. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry loading photos</button></p>}
    <button className="vp-primary" type="button" disabled={!!saving||!complete&&!resumeScenes} onClick={()=>setEditing(false)}>Continue</button>
    <small>Upload once. {count===1?'Use in this scene.':'Use across all '+count+' scenes.'}</small>
   </div>:<button type="button" onClick={edit}><span>{complete&&<Check size={16}/>} {complete?'Photos added':'Your photos'}</span> · Edit</button>}
  </section>}
  {!expanded&&children(current,edit)}
 </>;
}
