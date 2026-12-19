import type {PrismaClient,PaymentCheckout} from '@prisma/client';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {isPaidPlan,grantSubscription,subscriptionTransaction,subscriptionError as fail} from './subscriptions.ts';
import type {PaidPlan} from './subscriptions.ts';

type Config={keyId:string;secret:string;webhookSecret:string;mode:'TEST'|'LIVE'};
type Link={id:string;reference_id:string;amount:number;amount_paid:number;currency:string;status:string;short_url:string};
type Gateway={create:(row:PaymentCheckout)=>Promise<unknown>;fetch:(id:string)=>Promise<unknown>};
const days=30;
const UUID=/^[a-f0-9-]{36}$/i;
const providerId=/^plink_[A-Za-z0-9]+$/;
export function paymentConfig():Config|null{
 const keyId=process.env.RAZORPAY_KEY_ID??'',secret=process.env.RAZORPAY_KEY_SECRET??'',webhookSecret=process.env.RAZORPAY_WEBHOOK_SECRET??'';
 if(process.env.PAYMENTS_ENABLED!=='true'||!secret||!webhookSecret)return null;
 const mode=keyId.startsWith('rzp_test_')&&process.env.NODE_ENV!=='production'?'TEST':keyId.startsWith('rzp_live_')&&process.env.PAYMENTS_ALLOW_LIVE==='true'?'LIVE':null;
 return mode?{keyId,secret,webhookSecret,mode}:null;
}
function price(plan:PaidPlan){
 const n=Number(process.env[plan==='PLUS'?'PLUS_PRICE_PAISE':'PRO_PRICE_PAISE']??(plan==='PLUS'?19900:39900));
 return Number.isInteger(n)&&n>=100&&n<=10000000?n:null;
}
export function plans(){
 const config=paymentConfig();
 return [{plan:'FREE',amount:0,currency:'INR',days:null,available:true},{plan:'PLUS',amount:price('PLUS'),currency:'INR',days,available:!!config&&price('PLUS')!==null,mode:config?.mode??null},{plan:'PRO',amount:price('PRO'),currency:'INR',days,available:!!config&&price('PRO')!==null,mode:config?.mode??null}];
}
function configRequired(){const config=paymentConfig();if(!config)throw fail(503,'PAYMENTS_DISABLED','Paid checkout is not enabled yet.');return config}
function secureUrl(value:unknown):string{
 if(typeof value!=='string')throw fail(502,'GATEWAY_RESPONSE','Invalid checkout link.');
 let url:URL;try{url=new URL(value)}catch{throw fail(502,'GATEWAY_RESPONSE','Invalid checkout link.')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!['rzp.io','rzp.in','razorpay.com','www.razorpay.com','pay.razorpay.com'].includes(url.hostname))throw fail(502,'GATEWAY_RESPONSE','Invalid checkout link.');
 return url.href;
}
export function parseLink(value:unknown,row:PaymentCheckout):Link{
 if(!value||typeof value!=='object')throw fail(502,'GATEWAY_RESPONSE','Invalid gateway response.');
 const link=value as Link;
 if(!providerId.test(link.id)||row.providerId&&row.providerId!==link.id||link.reference_id!==row.id||link.amount!==row.amount||link.currency!==row.currency||!Number.isInteger(link.amount_paid)||link.amount_paid<0||link.amount_paid>row.amount||!['created','partially_paid','paid','expired','cancelled'].includes(link.status)||link.status==='paid'&&link.amount_paid!==row.amount)throw fail(502,'GATEWAY_MISMATCH','Payment details do not match the checkout.');
 return {...link,short_url:secureUrl(link.short_url)};
}
export function webhookSignature(body:Buffer,signature:string|undefined,secret:string){
 if(!secret||!signature||! /^[a-f0-9]{64}$/i.test(signature))return false;
 return timingSafeEqual(createHmac('sha256',secret).update(body).digest(),Buffer.from(signature,'hex'));
}
function gateway(config:Config):Gateway{
 async function request(path:string,method='GET',body?:unknown){
  try{
   const res=await fetch('https://api.razorpay.com/v1/payment_links'+path,{method,headers:{Authorization:'Basic '+Buffer.from(config.keyId+':'+config.secret).toString('base64'),'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(10000),...(body?{body:JSON.stringify(body)}:{})});
   if(!res.ok)throw Error('Gateway rejected request');return await res.json();
  }catch{throw fail(502,'GATEWAY_UNAVAILABLE','Payment gateway could not confirm this request. Check payment history before retrying.')}
 }
 return {create:row=>request('','POST',{amount:row.amount,currency:row.currency,reference_id:row.id,description:'BNB Learning '+row.plan+' - 30 day pass',accept_partial:false,callback_url:(process.env.WEB_ORIGIN??'http://localhost:5173').split(',')[0].trim()+'/?payment=return',callback_method:'get',expire_by:Math.floor(row.expiresAt.getTime()/1000),notify:{sms:false,email:false},reminder_enable:false}),fetch:id=>{if(!providerId.test(id))throw fail(400,'INVALID_PAYMENT','Invalid payment identifier.');return request('/'+id)}};
}
const select={id:true,plan:true,amount:true,currency:true,days:true,state:true,checkoutUrl:true,expiresAt:true,paidAt:true,createdAt:true} as const;
export async function paymentHistory(db:PrismaClient,userId:string){return db.paymentCheckout.findMany({where:{userId},orderBy:{createdAt:'desc'},take:50,select})}
// Only a verified provider response can change payment state or create a grant.
export async function applyProviderLink(db:PrismaClient,id:string,mode:string,value:unknown){
 return subscriptionTransaction(db,async tx=>{
  const row=await tx.paymentCheckout.findUnique({where:{id}});
  if(!row||row.mode!==mode||!isPaidPlan(row.plan))throw fail(404,'PAYMENT_NOT_FOUND','Payment not found.');
  const link=parseLink(value,row);
  if(row.state==='PAID')return tx.paymentCheckout.findUniqueOrThrow({where:{id},select});
  if(link.status==='paid'){
   await grantSubscription(tx,row.userId,row.plan,row.days,'payment:'+row.id);
   return tx.paymentCheckout.update({where:{id},data:{state:'PAID',paidAt:new Date(),activeKey:null,providerId:link.id,checkoutUrl:null},select});
  }
  if(row.state==='EXPIRED'||row.state==='CANCELLED')return tx.paymentCheckout.findUniqueOrThrow({where:{id},select});
  const terminal=link.status==='expired'||link.status==='cancelled';
  return tx.paymentCheckout.update({where:{id},data:{providerId:link.id,state:link.status==='expired'?'EXPIRED':link.status==='cancelled'?'CANCELLED':'PENDING',checkoutUrl:terminal?null:link.short_url,...(terminal?{activeKey:null}:{})},select});
 });
}
export async function createCheckout(db:PrismaClient,userId:string,body:unknown){
 const data=body as {plan?:unknown;expectedAmount?:unknown}|null;
 if(!data||!isPaidPlan(data.plan))throw fail(400,'INVALID_PLAN','Select Plus or Pro.');
 const plan=data.plan,config=configRequired(),amount=price(plan);
 if(amount===null)throw fail(503,'PRICE_PENDING','This plan has not been priced yet.');
 if(data.expectedAmount!==amount)throw fail(409,'PRICE_CHANGED','Plan price changed. Refresh before purchasing.');
 const result=await subscriptionTransaction(db,async tx=>{
  const active=await tx.paymentCheckout.findUnique({where:{activeKey:userId}});
  if(active){
   if(active.state==='CREATING'&&!active.providerId&&active.expiresAt<=new Date())await tx.paymentCheckout.update({where:{id:active.id},data:{state:'EXPIRED',activeKey:null}});
   else {if(active.plan!==plan||active.amount!==amount||active.mode!==config.mode)throw fail(409,'CHECKOUT_PENDING','Resolve the existing checkout in payment history first.');return {row:active,created:false}}
  }
  const row=await tx.paymentCheckout.create({data:{userId,plan,amount,mode:config.mode,activeKey:userId,expiresAt:new Date(Date.now()+60*60000)}});
  return {row,created:true};
 });
 if(!result.created)return db.paymentCheckout.findUniqueOrThrow({where:{id:result.row.id},select});
 // Persist intent before network I/O. If the response is lost, retain the pending intent instead of issuing another payable link.
 const link=await gateway(config).create(result.row);
 return applyProviderLink(db,result.row.id,config.mode,link);
}
export async function refreshCheckout(db:PrismaClient,userId:string,id:string){
 if(!UUID.test(id))throw fail(404,'PAYMENT_NOT_FOUND','Payment not found.');
 const row=await db.paymentCheckout.findFirst({where:{id,userId}});
 if(!row)throw fail(404,'PAYMENT_NOT_FOUND','Payment not found.');
 if(row.state==='PAID'||row.state==='CANCELLED'||row.state==='EXPIRED')return db.paymentCheckout.findUniqueOrThrow({where:{id},select});
 if(!row.providerId){
  if(row.expiresAt<=new Date())await db.paymentCheckout.updateMany({where:{id,state:'CREATING',providerId:null},data:{state:'EXPIRED',activeKey:null}});
  return db.paymentCheckout.findUniqueOrThrow({where:{id},select});
 }
 const config=configRequired();
 if(config.mode!==row.mode)throw fail(409,'PAYMENT_MODE','Payment is in a different gateway mode.');
 return applyProviderLink(db,id,config.mode,await gateway(config).fetch(row.providerId));
}
export async function handlePaymentWebhook(db:PrismaClient,body:unknown,signature:string|undefined){
 const config=configRequired();
 if(!Buffer.isBuffer(body)||!webhookSignature(body,signature,config.webhookSecret))throw fail(400,'INVALID_SIGNATURE','Invalid webhook signature.');
 let event;try{event=JSON.parse(body.toString('utf8'))}catch{throw fail(400,'INVALID_EVENT','Invalid webhook.')}
 if(event?.event!=='payment_link.paid')return;
 const entity=event?.payload?.payment_link?.entity;
 if(typeof entity?.reference_id!=='string'||!UUID.test(entity.reference_id)||typeof entity?.id!=='string'||!providerId.test(entity.id))throw fail(400,'INVALID_EVENT','Invalid payment event.');
 const row=await db.paymentCheckout.findUnique({where:{id:entity.reference_id}});
 if(!row)return; // Other business payment links do not belong to this app.
 if(row.mode!==config.mode)throw fail(409,'PAYMENT_MODE','Payment is in a different gateway mode.');
 if(row.state==='PAID')return;
 const link=await gateway(config).fetch(entity.id);
 await applyProviderLink(db,row.id,config.mode,link);
}
