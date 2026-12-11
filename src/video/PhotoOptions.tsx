import {photoFee} from '../../shared/video-pricing.mjs';
import {formatRupees} from '../shop';
import {photoQuote,paidPhotoPlan,type PhotoPlan,type VideoPurchase} from './checkout';

export const photoOptions:{id:PhotoPlan;label:string;description:string;action:string}[]=[
 {id:'original',label:'Keep original photos',description:'The film you watched, with your names. No new photos needed.',action:'Continue with original photos'},
 {id:'diy',label:'Personalise with ChatGPT',description:'Create images in ChatGPT and upload them.',action:'Continue with ChatGPT'},
 {id:'oneclick',label:'Let AI personalise for you',description:'Upload your photos once. Review the scenes we create.',action:'Continue with AI personalisation'}
];
type Props={templateId:string;plan:PhotoPlan|null;purchase:VideoPurchase|null;busy:boolean;access:boolean;onSelect:(plan:PhotoPlan)=>void};
export function PhotoOptions({templateId,plan,purchase,busy,access,onSelect}:Props){
 const paid=paidPhotoPlan(purchase);
 const promo=!!paid&&purchase?.status==='complimentary';
 const selected=photoOptions.find(o=>o.id===plan);
 const choices=<fieldset className="vp-photo-plans"><legend>Personalise with your photos</legend>
  {photoOptions.map(({id,label,description})=>{
   const quote=photoQuote(templateId,id,purchase);
   const fee=photoFee(templateId,id);
   return <label key={id} className="vp-plan-option">
    <input type="radio" name="photo-plan" value={id} checked={plan===id} disabled={busy||!!paid&&!promo&&id!=='original'&&id!==paid} onChange={()=>onSelect(id)}/>
    <span className="vp-plan-content">
     <span className="vp-plan-heading"><strong>{label}</strong><b className="vp-plan-fee">{promo?'Promo applied':fee?'+'+formatRupees(fee):'Free'}</b></span>
     <span className="vp-plan-description">{description}</span>
     <span className="vp-plan-price">{id==='oneclick'&&<span className="vp-plan-badge">Easiest option</span>}<span>Including GST</span><strong>{formatRupees(promo?0:quote.amount)}</strong></span>
    </span>
   </label>;
  })}
 </fieldset>;
 if(access&&selected)return <details className="vp-plan-change"><summary>{plan==='oneclick'&&<strong>{selected.label}</strong>}<span>Change photo option</span></summary>{choices}</details>;
 return choices;
}
