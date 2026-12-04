import {videoQuote} from '../../shared/video-pricing.mjs';
import {loadRazorpay} from '../payments';
import {analyticsContext} from '../product-analytics';
import {videoRequest as templateApi} from './request';
export type PhotoPlan='original'|'diy'|'oneclick';
export type VideoPurchase={photoPlan?:PhotoPlan|null;invitationId?:string;unlocked:boolean;priceLocked?:boolean;status:string;amount:number;currency:string;discount:number;configured:boolean;savedQuotes?:Partial<Record<PhotoPlan,{amount:number;quote:VideoPurchase['quote']}>>;quote?:{basePaise:number;taxBps:number;taxPaise:number;totalPaise:number;taxLabel:string}|null};
export function paidPhotoPlan(purchase:VideoPurchase|null):PhotoPlan|null{
 if(!purchase?.unlocked)return null;
 if(!purchase.photoPlan)return 'diy';
 return ['captured','complimentary'].includes(purchase.status)?purchase.photoPlan:null;
}
export function photoQuote(templateId:string,plan:PhotoPlan,purchase:VideoPurchase|null){
 const saved=purchase?.priceLocked&&(purchase.photoPlan||'original')===plan?purchase:purchase?.savedQuotes?.[plan];
 if(saved)return {amount:saved.amount,breakdown:saved.quote??null};
 const quote=videoQuote(templateId,Date.now(),plan);
 return {amount:quote.totalPaise,breakdown:quote};
}
const API='/api/video-personalise?action=payment-';
export function videoPurchase(invitationId:string,templateId:string){return templateApi<VideoPurchase>(API+'status&invitationId='+encodeURIComponent(invitationId)+'&templateId='+encodeURIComponent(templateId));}
export function applyVideoPromo(invitationId:string,templateId:string,code:string,photoPlan:PhotoPlan){return templateApi<VideoPurchase>(API+'promo',{invitationId,templateId,code,photoPlan});}
export function switchVideoPromoPlan(invitationId:string,templateId:string,photoPlan:PhotoPlan){return templateApi<VideoPurchase>(API+'photo-plan',{invitationId,templateId,photoPlan});}
export async function checkoutVideo(invitationId:string,templateId:string,photoPlan:PhotoPlan='original'){
 const analytics=analyticsContext();
 const order=await templateApi<VideoPurchase&{keyId:string;orderId:string}>(API+'order',{invitationId,templateId,photoPlan,analytics});
 if(order.unlocked)return order;
 await loadRazorpay();
 return new Promise<VideoPurchase>((resolve,reject)=>{
  let verifying=false,finished=false;
  const fail=(message:string)=>{if(!finished){finished=true;reject(Error(message));}};
  const widget=new window.Razorpay!({key:order.keyId,order_id:order.orderId,amount:order.amount,currency:order.currency,name:'FindMyInvite',description:'Wedding invitation video · edits included',
   handler:async(response:Record<string,string>)=>{
    verifying=true;
    try{
     const result=await templateApi<VideoPurchase>(API+'verify',{...response,invitationId,templateId,analytics});
     finished=true;resolve(result);
    }catch(error){
     try{
      const recovered=await videoPurchase(invitationId,templateId);
      if(recovered.unlocked&&(!recovered.photoPlan||recovered.photoPlan===photoPlan)){finished=true;resolve(recovered);return;}
     }catch{/* The verification response and status lookup can both be interrupted. */}
     fail((error as {status?:number}).status===409?(error as Error).message:'Payment is still being confirmed. Reopen this invitation to check its status.');
    }
   },
   modal:{ondismiss:()=>{if(!verifying&&!finished){finished=true;resolve(order);}}}
  });
  // Razorpay lets customers retry failures inside checkout; dismissal or verified success ends this attempt.
  widget.open();
 });
}
