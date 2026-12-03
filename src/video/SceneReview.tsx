type Props={
 scenes:{slot:string;label:string}[];
 pending:Record<string,{id:string;localId?:string}>;
 images:Record<string,{url:string}>;
 checks:Record<string,string>;
 issues:Record<string,string>;
 onEdit:(slot:string)=>void;
 onRetry:(id:string)=>void;
};

export function SceneReview({scenes,pending,images,checks,issues,onEdit,onRetry}:Props){
 if(!scenes.length)return null;
 return <section className="vp-final-scenes" aria-label="Scene images">
  <h3>Scene images</h3>
  {scenes.map(({slot,label})=>{
   const p=pending[slot],issue=p?.id&&issues[p.id];
   const status=issue|| (p?(p.id?'Removing background…':'Upload unfinished'):
    checks[slot]==='studio'?'Template drawing':images[slot]?'Picture ready':checks[slot]&&!checks[slot].startsWith('choosing-')?'Loading picture…':'Choose artwork');
   return <div key={slot} className="vp-final-scene">
    {images[slot]&&!p&&<img src={images[slot].url} alt={label+' picture'}/>}
    <div><strong>{label}</strong><small>{status}</small></div>
    {issue&&<button type="button" onClick={()=>onRetry(p.id)}>Retry</button>}
    <button type="button" aria-label={'Edit '+label+' image'} onClick={()=>onEdit(slot)}>Edit</button>
   </div>;
  })}
 </section>;
}
