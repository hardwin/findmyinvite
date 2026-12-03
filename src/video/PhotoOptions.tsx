import {videoQuote} from '../../shared/video-pricing.mjs';
import type {PhotoPlan,VideoPurchase} from './checkout';

const options:{id:PhotoPlan;label:string;price:string;description:string}[]=[
 {id:'original',label:'Original artwork',price:'Base price',description:'Use the illustrations included with this template.'},
 {id:'diy',label:'DIY with ChatGPT',price:'Base price + ₹99',description:'Use your reference photos in ChatGPT and upload each finished scene.'},
 {id:'oneclick',label:'One-click image creation',price:'Base price + ₹299',description:'Upload your reference photos once. We create the scenes for you to review.'}
];
type Props={templateId:string;plan:PhotoPlan|null;purchase:VideoPurchase|null;guest:boolean;busy:boolean;access:boolean;onSelect:(plan:PhotoPlan)=>void;onContinue:()=>void};
export function PhotoOptions({templateId,plan,purchase,guest,busy,access,onSelect,onContinue}:Props){
 const locked=purchase?.photoPlan;
 const priorPurchase=!!purchase?.unlocked&&!locked;
 const selected=options.find(o=>o.id===plan);
 if(access&&selected)return <p className="vp-plan-active">{selected.label} · Included with your order</p>;
 const total=locked&&purchase?.priceLocked?purchase.amount:videoQuote(templateId,Date.now(),plan||'original').totalPaise;
 return <fieldset className="vp-photo-plans"><legend>Choose your scene artwork</legend>
  {options.map(o=><label key={o.id} className="vp-plan-option">
   <input type="radio" name="photo-plan" value={o.id} checked={plan===o.id} disabled={busy||!!locked&&o.id!==locked||priorPurchase&&o.id==='oneclick'} onChange={()=>onSelect(o.id)}/>
   <span><strong>{o.label}</strong><small>{o.description}</small></span><b>{o.price}</b>
  </label>)}
  {plan&&<button type="button" className="vp-primary" disabled={busy||!guest&&!purchase} onClick={onContinue}>{plan==='original'?'Continue with original artwork':guest?'Sign in to continue':!purchase?'Checking your order…':'Pay ₹'+(total/100).toLocaleString('en-IN',{maximumFractionDigits:2})+' and start'}</button>}
  {plan&&plan!=='original'&&<small>The total includes GST and your invitation video.</small>}
 </fieldset>;
}
