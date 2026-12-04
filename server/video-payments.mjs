import {isFreeVideo} from '../shared/video-access.mjs';
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {db,HttpError} from './core.mjs';
import {createRazorpayOrder,paymentsConfigured,publicKeyId,razorpayAuth,verifyCheckoutSignature} from './payments.mjs';
import {videoQuote,videoOffer,VIDEO_CURRENCY,PHOTO_FEES} from '../shared/video-pricing.mjs';

const table='video_invitation_orders';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function videoInvitationId(id){if(typeof id!=='string'||!uuid.test(id))throw new HttpError(400,'Reload your saved invitation before continuing.');return id.toLowerCase();}
export function promoDigest(code){return createHash('sha256').update(String(code||'').trim().toUpperCase()).digest('hex');}
export function validVideoPromo(code,env=process.env){
 const expected=String(env.VIDEO_TEST_PROMO_SHA256||'').trim();
 return typeof code==='string'&&code.trim().length>=8&&code.length<=100&&/^[a-f0-9]{64}$/.test(expected)&&timingSafeEqual(Buffer.from(promoDigest(code),'hex'),Buffer.from(expected,'hex'));
}
export function videoPrice(env=process.env,templateId,at=Date.now(),plan='original'){const quote=videoQuote(templateId,at,plan);return {...videoOffer(templateId,at),amount:quote.totalPaise,quote,currency:VIDEO_CURRENCY,configured:quote.totalPaise===0||paymentsConfigured(env)};}
// Oonjal grants issued before the switch to paid checkout remain valid.
const hasFreeAccess=row=>!PHOTO_FEES[row?.photo_plan]&&row?.free_access===true&&(isFreeVideo(row.template_id)||row.template_id==='film-oonjal-v1');
const unlocked=row=>!!row&&(hasFreeAccess(row)||['captured','complimentary'].includes(row.status));
function heldQuote(row){
 return {amount:row.total_paise,quote:row.base_paise==null?null:{basePaise:row.base_paise,taxBps:row.tax_bps,taxPaise:row.tax_paise,totalPaise:row.total_paise,taxLabel:'GST',currency:VIDEO_CURRENCY}};
}
function checkoutSnapshot(row){
 return Object.fromEntries(['photo_plan','total_paise','base_paise','tax_bps','tax_paise','razorpay_order_id','checkout_token','checkout_started_at'].map(key=>[key,row[key]??null]));
}
function previousCheckout(row,orderId){
 return Object.keys(PHOTO_FEES).map(plan=>row?.photo_checkouts?.[plan]).find(attempt=>attempt?.razorpay_order_id===orderId);
}
function matchesColumn(column,value){return '&'+column+'='+(value==null?'is.null':'eq.'+encodeURIComponent(value));}
function checkoutState(row){
 return matchesColumn('status',row.status)+matchesColumn('photo_plan',row.photo_plan)+matchesColumn('razorpay_order_id',row.razorpay_order_id)+matchesColumn('checkout_token',row.checkout_token)+matchesColumn('photo_checkouts->>revision',row.photo_checkouts?.revision);
}
function purchaseDetails(row,env,templateId,at){
 const plan=row?.photo_plan||'original';
 const price=videoPrice(env,row?.template_id||templateId,at,plan),reserved=row&&(!isFreeVideo(row.template_id)||PHOTO_FEES[plan])&&(row.razorpay_order_id||unlocked(row));
 if(hasFreeAccess(row)&&!isFreeVideo(row.template_id)){
  const quote={...price.quote,basePaise:0,taxBps:0,taxPaise:0,totalPaise:0};
  return {...price,photoPlan:row.photo_plan??null,basePaise:0,amount:0,quote,invitationId:row.id,unlocked:true,status:row.status,discount:0};
 }
 const amount=reserved?row.total_paise:price.amount;
 const quote=reserved?(row.base_paise!=null?{basePaise:row.base_paise,taxBps:row.tax_bps,taxPaise:row.tax_paise,totalPaise:amount,taxLabel:'GST',currency:VIDEO_CURRENCY}:null):price.quote;
 const savedQuotes=Object.fromEntries(Object.keys(PHOTO_FEES).filter(plan=>row?.photo_checkouts?.[plan]).map(plan=>[plan,heldQuote(row.photo_checkouts[plan])]));
 return {...price,savedQuotes,photoPlan:row?.photo_plan??null,amount,quote,priceLocked:Boolean(reserved),invitationId:row?.id,unlocked:unlocked(row),status:row?.status||'pending',discount:row?.status==='complimentary'?amount:0};
}

export function videoPaymentStore(query=db){
 const one=async(path,options)=>(await query(path,options))?.[0]||null;
 return {
  get:id=>one(table+'?id=eq.'+encodeURIComponent(id)+'&select=*'),
  byOrder:async id=>await one(table+'?razorpay_order_id=eq.'+encodeURIComponent(id)+'&select=*')||
   one(table+'?or=('+Object.keys(PHOTO_FEES).map(plan=>'photo_checkouts->'+plan+'->>razorpay_order_id.eq.'+encodeURIComponent(id)).join(',')+')&select=*'),
  byPayment:id=>one(table+'?razorpay_payment_id=eq.'+encodeURIComponent(id)+'&select=*'),
  reserve:(id,owner,template,plan='original')=>one('rpc/fmi_reserve_video_photo_plan',{method:'POST',body:{p_id:id,p_owner:owner,p_template:template,p_plan:plan}}),
  patch:(id,patch,filter='')=>one(table+'?id=eq.'+encodeURIComponent(id)+filter,{method:'PATCH',headers:{Prefer:'return=representation'},body:patch})
 };
}
async function gatewayGet(path,env){
 const response=await fetch('https://api.razorpay.com/v1/'+path,{headers:{Authorization:razorpayAuth(env)},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new HttpError(503,'Payment confirmation is temporarily unavailable. Your draft is saved. Please check payment status again.');
 return response.json();
}
export function videoPaymentService({store=videoPaymentStore(),env=process.env,now=()=>Date.now(),gateway={create:input=>createRazorpayOrder(input,env),get:path=>gatewayGet(path,env)}}={}){
 const publicPurchase=(row,templateId)=>purchaseDetails(row,env,templateId,now());
 async function owned(owner,id,template,reserve=false,plan='original'){
  id=videoInvitationId(id);const row=reserve?await store.reserve(id,owner,template,plan):await store.get(id);
  if(row&&(row.owner_id!==owner||row.template_id!==template))throw new HttpError(404,'Invitation not found.');
  return row;
 }
 async function settle(orderId,paymentId,recoveryId){
  if(!/^order_[A-Za-z0-9]+$/.test(orderId||'')||!/^pay_[A-Za-z0-9]+$/.test(paymentId||''))throw new HttpError(400,'Invalid payment reference.');
  let row=await store.byOrder(orderId);
  if(!row&&uuid.test(recoveryId||''))row=await store.get(recoveryId);
  if(!row)return null;
  const prior=previousCheckout(row,orderId);
  const expected=row.razorpay_order_id===orderId?row:prior||row;
  const payment=await gateway.get('payments/'+paymentId);
  if(payment.id!==paymentId||payment.order_id!==orderId||payment.amount!==expected.total_paise||payment.currency!==VIDEO_CURRENCY)throw new HttpError(409,'The payment does not match this invitation.');
  if(expected.razorpay_order_id&&expected.razorpay_order_id!==orderId||!expected.razorpay_order_id&&(payment.notes?.videoInvitationId!==row.id||payment.notes?.checkoutToken!==row.checkout_token||payment.notes?.ownerId!==row.owner_id))throw new HttpError(409,'The payment does not match this invitation.');
  if(row.razorpay_payment_id&&row.razorpay_payment_id!==paymentId){
   if(prior&&payment.status==='captured'&&!(payment.amount_refunded>0)&&!prior.duplicate_payment_id){
    const history={...row.photo_checkouts,[prior.photo_plan||'original']:{...prior,duplicate_payment_id:paymentId},revision:randomUUID()};
    await store.patch(row.id,{photo_checkouts:history},checkoutState(row));
   }
   throw new HttpError(409,'This invitation already has a payment. Contact support with the second payment reference.');
  }
  if(payment.amount_refunded>0||payment.status==='refunded'){
   if(row.razorpay_payment_id===paymentId)await store.patch(row.id,{status:'refunded',refunded_at:new Date(now()).toISOString()});
   throw new HttpError(409,'This payment has been refunded. Contact support for help with this invitation.');
  }
  if(payment.status!=='captured'||row.status==='refunded')throw new HttpError(409,'Payment is still being confirmed. Check payment status again before retrying.');
  if(row.status==='captured')return row;
  let quoted={};
  if(expected!==row){
   const history={...row.photo_checkouts,revision:randomUUID()};
   delete history[expected.photo_plan||'original'];
   if(row.razorpay_order_id)history[row.photo_plan||'original']=checkoutSnapshot(row);
   quoted={...checkoutSnapshot(expected),free_access:false,photo_checkouts:history};
  }
  row=await store.patch(row.id,{...quoted,status:'captured',razorpay_order_id:orderId,razorpay_payment_id:paymentId,unlocked_at:new Date(now()).toISOString()},checkoutState(row));
  if(!row)throw new HttpError(409,'Payment status changed. Please reload.');
  return row;
 }
 async function recover(row,{beforePromo=false}={}){
  if(!row||!['pending','free'].includes(row.status))return row;
  const orderIds=[row.razorpay_order_id,...Object.keys(PHOTO_FEES).map(plan=>row.photo_checkouts?.[plan]?.razorpay_order_id)].filter(Boolean);
  let awaitingPayment=false;
  for(const orderId of new Set(orderIds)){
   const payments=await gateway.get('orders/'+orderId+'/payments');
   const captured=payments.items?.find(p=>p.status==='captured'&&!p.amount_refunded);
   if(captured)return settle(orderId,captured.id,row.id);
   if(beforePromo&&payments.items?.some(p=>p.status==='authorized'||p.status==='created'))awaitingPayment=true;
  }
  if(beforePromo&&(awaitingPayment||!row.razorpay_order_id&&row.checkout_token&&Date.parse(row.checkout_started_at)>now()-120000))throw new HttpError(409,'Your payment is being confirmed. Check again in a moment.');
  return row;
 }
 async function status(owner,id,template){const row=await owned(owner,id,template);return publicPurchase(hasFreeAccess(row)&&!row.photo_checkouts?.revision?row:await recover(row),template);}
 async function requireAccess(owner,id,template){
  const row=await owned(owner,id,template,isFreeVideo(template));
  if(!unlocked(row))throw new HttpError(402,`Pay ₹${publicPurchase(row,template).amount/100} including GST, or apply a valid promo code to create this invitation.`);
  return row;
 }
 async function requirePlan(owner,id,template,plan){
  const row=await owned(owner,id,template);
  if(row?.photo_plan===plan&&['captured','complimentary'].includes(row.status))return row;
  if(plan==='diy'&&row&&!row.photo_plan&&unlocked(row))return row;
  throw new HttpError(402,'Complete payment for this photo option to continue.');
 }
 async function promo(owner,id,template,code,plan='original'){
  if(!validVideoPromo(code,env))throw new HttpError(400,'That promo code is not valid. Please check it and try again.');
  if(!Object.hasOwn(PHOTO_FEES,plan))throw new HttpError(400,'Choose a photo option.');
  let row=await recover(await owned(owner,id,template,true,plan),{beforePromo:true});
  if(row.status==='refunded')throw new HttpError(409,'Contact support for help with this invitation.');
  if((row.photo_plan||'original')!==plan){
   if(row.status==='complimentary'&&PHOTO_FEES[plan])return switchPromoPlan(owner,id,template,plan);
   row=await switchPhotoPlan(row,plan);
  }
  if(!unlocked(row))row=await store.patch(row.id,{status:'complimentary',promo_sha256:promoDigest(code),unlocked_at:new Date(now()).toISOString()},checkoutState(row))||await owned(owner,id,template);
  if(!unlocked(row)||(row.photo_plan||'original')!==plan)throw new HttpError(409,'Your checkout changed. Reopen Photos to check the selected option.');
  return publicPurchase(row);
 }
 async function switchPromoPlan(owner,id,template,plan){
  if(!Object.hasOwn(PHOTO_FEES,plan)||!PHOTO_FEES[plan])throw new HttpError(400,'Choose a personalisation option.');
  const row=await owned(owner,id,template);
  if(row?.status!=='complimentary')throw new HttpError(409,'This invitation does not have a redeemed full discount.');
  const result=row.photo_plan===plan?row:await switchPhotoPlan(row,plan,{keepPromo:true});
  if(result.status!=='complimentary'||result.photo_plan!==plan)throw new HttpError(409,'Your payment changed. Reopen Photos to check your option.');
  return publicPurchase(result);
 }
 async function switchPhotoPlan(row,plan,{keepPromo=false}={}){
  const canSwitch=keepPromo&&row.status==='complimentary'||row.status==='pending'&&!unlocked(row)||row.status==='free'&&isFreeVideo(row.template_id);
  if(!canSwitch)throw new HttpError(409,'This invitation already has a completed purchase. Reopen Photos to use its artwork.');
  if(!row.razorpay_order_id&&row.checkout_token&&Date.parse(row.checkout_started_at)>now()-120000)throw new HttpError(409,'Checkout is opening. Please try again in a moment.');
  const history={...row.photo_checkouts};
  if(row.razorpay_order_id)history[row.photo_plan||'original']=checkoutSnapshot(row);
  for(const option of Object.keys(PHOTO_FEES)){
   const attempt=history[option];
   if(!attempt)continue;
   const payments=await gateway.get('orders/'+attempt.razorpay_order_id+'/payments');
   const captured=payments.items?.find(p=>p.status==='captured'&&!p.amount_refunded);
   if(captured)return settle(attempt.razorpay_order_id,captured.id,row.id);
   if(payments.items?.some(p=>p.status==='authorized'||p.status==='created'))throw new HttpError(409,'Your payment is being confirmed. Check again in a moment.');
  }
  const q=videoQuote(row.template_id,now(),plan);
  const next=history[plan]||{photo_plan:plan,total_paise:q.totalPaise,base_paise:q.basePaise,tax_paise:q.taxPaise,tax_bps:q.taxBps,razorpay_order_id:null,checkout_token:null,checkout_started_at:null};
  delete history[plan];
  const free=next.total_paise===0;
  const grant=keepPromo?{status:'complimentary',free_access:false,unlocked_at:row.unlocked_at}:{status:free?'free':'pending',free_access:free,unlocked_at:free?new Date(now()).toISOString():null};
  const updated=await store.patch(row.id,{...next,...grant,photo_checkouts:{...history,revision:randomUUID()}},checkoutState(row));
  if(!updated)throw new HttpError(409,'Your checkout changed. Please try again.');
  return updated;
 }
 async function order(owner,id,template,plan='original'){
  if(!Object.hasOwn(PHOTO_FEES,plan))throw new HttpError(400,'Choose a photo option.');
  let row=await owned(owner,id,template,true,plan);
  if((row.photo_plan||'original')!==plan){
   if(!row.photo_plan&&unlocked(row)&&plan==='diy')return publicPurchase(row);
   row=await switchPhotoPlan(row,plan);
  }
  if((isFreeVideo(template)&&!PHOTO_FEES[plan])||hasFreeAccess(row))return publicPurchase(row,template);
  row=await recover(row);
  if(unlocked(row))return publicPurchase(row);
  if(row.status==='refunded')throw new HttpError(409,'Contact support for help with this invitation.');
  if(!paymentsConfigured(env))throw new HttpError(503,'Checkout is temporarily unavailable. Your draft is saved.');
  if(!row.razorpay_order_id){
   const token=randomUUID(),time=new Date(now()).toISOString(),before=encodeURIComponent(new Date(now()-120000).toISOString());
   const quote=videoQuote(template,now(),plan);
   const claimed=await store.patch(row.id,{checkout_token:token,checkout_started_at:time,total_paise:quote.totalPaise,base_paise:quote.basePaise,tax_bps:quote.taxBps,tax_paise:quote.taxPaise},checkoutState(row)+'&or=(checkout_started_at.is.null,checkout_started_at.lt.'+before+')');
   if(!claimed)throw new HttpError(409,'Checkout is already opening. Please wait a moment and try again.');
   // A claim prevents simultaneous tabs creating separate payable orders.
   const created=await gateway.create({amount:quote.totalPaise,currency:VIDEO_CURRENCY,receipt:'v-'+token,notes:{kind:'video-personalise',videoInvitationId:row.id,ownerId:owner,checkoutToken:token,templateId:template,photoPlan:plan}});
   if(!/^order_[A-Za-z0-9]+$/.test(created.id||'')||created.amount!==quote.totalPaise||created.currency!==VIDEO_CURRENCY)throw new HttpError(503,'Checkout could not be verified. Please retry shortly.');
   row=await store.patch(row.id,{razorpay_order_id:created.id},'&checkout_token=eq.'+token+'&status=eq.pending');
   if(!row)throw new HttpError(409,'Your checkout changed. Please try again.');
  }
  return {...publicPurchase(row),keyId:publicKeyId(env),orderId:row.razorpay_order_id};
 }
 async function verify(owner,id,template,response){
  const row=await owned(owner,id,template);
  const orderId=response.razorpay_order_id;
  if(!row||!orderId||row.razorpay_order_id!==orderId&&!previousCheckout(row,orderId))throw new HttpError(400,'Payment does not match your saved invitation.');
  verifyCheckoutSignature({orderId,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature},env);
  return publicPurchase(await settle(orderId,response.razorpay_payment_id,row.id));
 }
 async function webhook(event){
  const paymentId=event?.payload?.refund?.entity?.payment_id;
  if(paymentId&&event.event==='refund.processed'){
   if(!/^pay_[A-Za-z0-9]+$/.test(paymentId))return false;
   const row=await store.byPayment(paymentId);if(!row)return false;
   const current=await gateway.get('payments/'+paymentId);
   if(current.amount_refunded>0)await store.patch(row.id,{status:'refunded',refunded_at:new Date(now()).toISOString()});
   return true;
  }
  const p=event?.payload?.payment?.entity;
  if(p?.status==='captured'){
   try{return !!await settle(p.order_id,p.id,p.notes?.videoInvitationId);}
   catch(e){
    // A delayed/replayed capture notification must acknowledge an already verified refund.
    if(e.status===409&&(await store.byPayment(p.id))?.status==='refunded')return true;
    throw e;
   }
  }
  return false;
 }
 return {status,requireAccess,requirePlan,promo,switchPromoPlan,order,verify,settle,webhook};
}
