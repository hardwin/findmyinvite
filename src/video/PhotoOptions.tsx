import {PHOTO_FEES} from '../../shared/video-pricing.mjs';
import {formatRupees} from '../shop';
import {photoQuote,paidPhotoPlan,type PhotoPlan,type VideoPurchase} from './checkout';

const options:{id:PhotoPlan;label:string;description:string}[]=[
 {id:'original',label:'Original artwork',description:'Use the template illustrations.'},
 {id:'diy',label:'DIY with ChatGPT',description:'Create and upload your own scene images.'},
 {id:'oneclick',label:'One-click image creation',description:'Upload your photos once. Review the scenes we create.'}
];
type Props={templateId:string;plan:PhotoPlan|null;purchase:VideoPurchase|null;guest:boolean;busy:boolean;access:boolean;onSelect:(plan:PhotoPlan)=>void;onContinue:()=>void};
export function PhotoOptions({templateId,plan,purchase,guest,busy,access,onSelect,onContinue}:Props){
 const paid=paidPhotoPlan(purchase);
 const selected=options.find(o=>o.id===plan);
 const choices=<fieldset className="vp-photo-plans"><legend>Choose your scene artwork</legend>
  {options.map(({id,label,description})=>{
   const quote=photoQuote(templateId,id,purchase);
   const fee=PHOTO_FEES[id];
   return <label key={id} className="vp-plan-option">
    <input type="radio" name="photo-plan" value={id} checked={plan===id} disabled={busy||!!paid&&id!=='original'&&id!==paid} onChange={()=>onSelect(id)}/>
    <span><strong>{label}</strong><small>{description}</small></span>
    <div className="vp-plan-price">
     {quote.breakdown&&<small>{formatRupees(quote.breakdown.basePaise-fee)} template + {formatRupees(fee)} artwork{quote.breakdown.taxPaise>0&&<> + {formatRupees(quote.breakdown.taxPaise)} GST</>}</small>}
     <b>Total {formatRupees(quote.amount)}</b>
    </div>
   </label>;
  })}
  {plan&&!access&&<button type="button" className="vp-primary" disabled={busy||plan!=='original'&&!guest&&!purchase} onClick={onContinue}>{plan==='original'?'Continue with original artwork':guest?'Sign in to continue':!purchase?'Checking your order…':'Pay '+formatRupees(photoQuote(templateId,plan,purchase).amount)+' and start'}</button>}
 </fieldset>;
 if(access&&selected)return <details className="vp-plan-change"><summary>{selected.label} · Change artwork</summary>{choices}</details>;
 return choices;
}
