import TemplatePrice from '../TemplatePrice';
import {ClearableField} from '../templates/ClearableField';
import {useState} from 'react';
import type {VideoPurchase} from './checkout';
import {videoQuote,videoOffer} from '../../shared/video-pricing.mjs';
import {OfferCountdown,useBlackFridayOffer} from './BlackFridayOffer';
type Props={templateId:string;purchase:VideoPurchase|null;busy:boolean;onApply:(code:string)=>Promise<void>};
export function VideoPromo({code,setCode,busy,onApply}:{code:string;setCode:(value:string)=>void;busy:boolean;onApply:()=>void}){
 return <details className="vp-promo-details"><summary>Have a promo code?</summary>
  <form className="vp-promo" onSubmit={e=>{e.preventDefault();if(!busy&&code.trim())onApply();}}>
   <label htmlFor="video-promo" className="vp-sr-only">Promo code</label>
   <ClearableField label="promo code" value={code} onClear={()=>setCode('')} disabled={busy}>
    <input id="video-promo" value={code} onChange={e=>setCode(e.target.value)} maxLength={100} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Promo code" disabled={busy}/>
   </ClearableField>
   <button type="submit" disabled={busy||!code.trim()}>Apply</button>
  </form>
 </details>;
}
export function VideoCheckout({templateId,purchase,busy,onApply}:Props){
 const [code,setCode]=useState('');
 const campaign=useBlackFridayOffer(templateId);
 if(purchase?.unlocked||videoQuote(templateId).totalPaise===0)return null;
 const quote=purchase?purchase.quote:videoQuote(templateId),offer=campaign??videoOffer(templateId);
 const money=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2});
 return <div className="vp-checkout" aria-label="Payment options">
  {offer.offerLabel&&(!campaign||quote?.basePaise===offer.basePaise)&&<><p className="di-offer-label">{offer.offerLabel}</p><OfferCountdown seconds={campaign?.secondsLeft}/></>}
  <p className="vp-price-breakdown">{quote&&<span><TemplatePrice amountPaise={quote.basePaise} originalPaise={offer.originalPaise}/> + {quote.taxBps/100}% {quote.taxLabel} {money(quote.taxPaise)}</span>}<span>Total <TemplatePrice amountPaise={purchase?.amount??videoQuote(templateId).totalPaise}/></span></p>
  <VideoPromo code={code} setCode={setCode} busy={busy} onApply={()=>void onApply(code)}/>
 </div>;
}
