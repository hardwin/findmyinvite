import {ChevronLeft,ChevronRight} from 'lucide-react';
import {createPortal} from 'react-dom';

type NavigationProps={
 target:HTMLElement|null; previous?:()=>void; next:()=>void;
 label:string; busy:boolean; canContinue:boolean;
};
export function SceneNavigation({target,previous,next,label,busy,canContinue}:NavigationProps){
 if(!target)return null;
 return createPortal(<div className="vp-scene-navigation" role="group" aria-label="Scene navigation">
  <button type="button" disabled={!previous||busy} onClick={previous}><ChevronLeft size={17}/>Previous</button>
  <button type="button" className="vp-primary" disabled={!canContinue||busy} onClick={next}>{label}<ChevronRight size={17}/></button>
 </div>,target);
}
export function SceneProgress({index,count,personalised,ready=false}:{index:number;count:number;personalised:number;ready?:boolean}){
 return <div className="vp-scene-count">
  <div><span>Scene {index+1} of {count}</span><span>{ready?personalised+' of '+count+' ready':personalised+' personalised'}</span></div>
  <progress aria-label="Scene position" max={count} value={index+1}/>
 </div>;
}
