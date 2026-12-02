import {useEffect,useRef,useState,type ReactNode} from 'react';
import {privateVideoFile} from './private-file';
import {localMediaFile} from '../templates/local-media';
import {SceneFilePicker} from './SceneFilePicker';

export type SceneReferencesMap=Record<string,{id:string;localId?:string;identity?:string;useDefault?:boolean}|undefined>;
export type Portraits=Record<string,string|undefined>;
type Props={
 roles:string[]; references:SceneReferencesMap;
 onSave:(role:string,file:File)=>Promise<void>;
 children:(portraits:Portraits,edit:()=>void)=>ReactNode;
};
export const roleLabel=(role:string)=>role.charAt(0).toUpperCase()+role.slice(1);

export function SceneReferences({roles,references,onSave,children}:Props){
 const [portraits,setPortraits]=useState<Portraits>({});
 const [editing,setEditing]=useState<boolean|null>(null),[saving,setSaving]=useState('');
 const [issue,setIssue]=useState(''),[retry,setRetry]=useState(0),[unavailable,setUnavailable]=useState(false);
 const heading=useRef<HTMLButtonElement>(null),lock=useRef(false);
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
 const expanded=editing??!complete;
 function edit(){setEditing(true);heading.current?.focus({preventScroll:true});heading.current?.scrollIntoView({block:'center'});}
 async function save(role:string,file:File){
  if(lock.current)return;
  lock.current=true;setSaving(role);setIssue('');
  try{await onSave(role,file);setEditing(null);}
  catch{setIssue('Couldn’t save the '+role+' photo. Choose it again to retry.');}
  finally{lock.current=false;setSaving('');}
 }
 return <>
  {roles.length>0&&<section className="vp-reference-setup">
   <button type="button" ref={heading} aria-expanded={expanded} aria-controls="vp-reference-fields" onClick={()=>setEditing(!expanded)}>
    {complete?'Reference photos saved':'Your reference photos'} <span aria-hidden="true">{expanded?'▴':'▾'}</span>
   </button>
   <div id="vp-reference-fields" hidden={!expanded}>
    <p>Add one clear photo of each person. We’ll reuse it in their scenes.</p>
    <div className="vp-reference-roles">{roles.map(role=><div key={role}>
     <strong>{roleLabel(role)}</strong>
     {current[role]&&<img src={current[role]} alt={roleLabel(role)+' reference'}/>}
     <SceneFilePicker label={(current[role]?'Replace ':'Add ')+role+' photo'} disabled={!!saving} onPick={file=>void save(role,file)}/>
    </div>)}</div>
    {saving&&<p role="status">Saving {saving} photo…</p>}
    {!saving&&keys!==loadedKey&&<p role="status">Loading reference photos…</p>}
    {issue&&<p role="alert">{issue}</p>}
    {unavailable&&<p role="alert">A reference photo couldn’t load. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry loading photos</button></p>}
   </div>
  </section>}
  <div inert={!!saving}>{children(current,edit)}</div>
 </>;
}
