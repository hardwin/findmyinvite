import {Upload} from 'lucide-react';
import {PHOTO_ACCEPT} from '../../shared/template-image.mjs';

type Props={label:string; disabled?:boolean; secondary?:boolean; onPick:(file:File)=>void};

export function SceneFilePicker({label,disabled,secondary,onPick}:Props){
 return <label className={'vp-file-picker'+(secondary?' vp-file-secondary':'')}>
  <Upload size={16} aria-hidden="true"/><span>{label}</span>
  <input type="file" accept={PHOTO_ACCEPT} disabled={disabled} aria-label={label} onChange={event=>{
   const file=event.currentTarget.files?.[0];
   event.currentTarget.value='';
   if(file)onPick(file);
  }}/>
 </label>;
}
