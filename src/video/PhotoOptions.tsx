import {PHOTO_FEES} from '../../shared/video-pricing.mjs';
import {formatRupees} from '../shop';
import {photoQuote,paidPhotoPlan,type PhotoPlan,type VideoPurchase} from './checkout';

const options:{id:PhotoPlan;label:string;description:string;action:string}[]=[
 {id:'original',label:'Keep original photos',description:'Use the existing template images without replacing them.',action:'Continue with original photos'},
 {id:'diy',label:'Add your photos yourself',description:'Use ChatGPT to create personalised images and upload them yourself.',action:'Continue with DIY personalisation'},
 {id:'oneclick',label:'Let AI personalise for you',description:"Upload your couple photos once. We'll create all the personalised scene images for you to review.",action:'Continue with AI personalisation'}
];
type Props={templateId:string;plan:PhotoPlan|null;purchase:VideoPurchase|null;guest:boolean;busy:boolean;access:boolean;onSelect:(plan:PhotoPlan)=>void;onContinue:()=>void};
export function PhotoOptions({templateId,plan,purchase,guest,busy,access,onSelect,onContinue}:Props){
 const paid=paidPhotoPlan(purchase);
 const selected=options.find(o=>o.id===plan);
 const checkingOrder=plan!=='original'&&!guest&&!purchase;
 const choices=<fieldset className="vp-photo-plans"><legend>Personalise with your photos</legend>
  <p className="vp-plan-intro">Choose how you want to personalise your invitation video.</p>
  {options.map(({id,label,description})=>{
   const quote=photoQuote(templateId,id,purchase);
   const fee=PHOTO_FEES[id];
   return <label key={id} className="vp-plan-option">
    <input type="radio" name="photo-plan" value={id} checked={plan===id} disabled={busy||!!paid&&id!=='original'&&id!==paid} onChange={()=>onSelect(id)}/>
    <span className="vp-plan-content">
     <span className="vp-plan-heading"><strong>{label}</strong><b className="vp-plan-fee">{fee?'+'+formatRupees(fee):'Free'}</b></span>
     {id==='oneclick'&&<span className="vp-plan-badge">Easiest option</span>}
     <span className="vp-plan-description">{description}</span>
     <span className="vp-plan-price"><span>Including GST</span><strong>{formatRupees(quote.amount)}</strong></span>
    </span>
   </label>;
  })}
  {selected&&!access&&<button type="button" className="vp-primary" disabled={busy||checkingOrder} onClick={onContinue}>{checkingOrder?'Checking your order…':selected.action}</button>}
 </fieldset>;
 if(access&&selected)return <details className="vp-plan-change"><summary>{selected.label} · Change option</summary>{choices}</details>;
 return choices;
}
