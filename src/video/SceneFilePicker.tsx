import {Upload,Plus} from 'lucide-react';
import {PHOTO_ACCEPT} from '../../shared/template-image.mjs';

type Props={label:string; accessibleLabel?:string; portrait?:boolean; disabled?:boolean; secondary?:boolean; onPick:(file:File)=>void};

export function SceneFilePicker({label,accessibleLabel,portrait,disabled,secondary,onPick}:Props){
 const Icon=portrait?Plus:Upload;
 return <label className={'vp-file-picker'+(secondary?' vp-file-secondary':'')}>
  <Icon size={16} aria-hidden="true"/><span>{label}</span>
  <input type="file" accept={PHOTO_ACCEPT} disabled={disabled} aria-label={accessibleLabel||label} onChange={event=>{
   const file=event.currentTarget.files?.[0];
   event.currentTarget.value='';
   if(file)onPick(file);
  }}/>
 </label>;
}
