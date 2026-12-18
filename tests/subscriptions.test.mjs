import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {parseLink,webhookSignature,paymentConfig,plans} from '../apps/api/src/payments.ts';
import {allowsPlan} from '../apps/api/src/subscriptions.ts';
test('tier hierarchy cannot unlock a higher required plan',()=>{
 assert.equal(allowsPlan('FREE','FREE'),true);
 assert.equal(allowsPlan('FREE','PLUS'),false);
 assert.equal(allowsPlan('PLUS','PRO'),false);
 assert.equal(allowsPlan('PRO','PLUS'),true);
 assert.equal(allowsPlan('PRO','PRO'),true);
});
test('gateway link must match reference, amount, currency, ID and full paid amount',()=>{
 const row={id:'reference',providerId:'plink_123',amount:25000,currency:'INR'};
 const link={id:'plink_123',reference_id:'reference',amount:25000,amount_paid:25000,currency:'INR',status:'paid',short_url:'https://rzp.io/i/test'};
 assert.equal(parseLink(link,row).status,'paid');
 for(const bad of [{reference_id:'other'},{amount:1},{amount_paid:1},{currency:'USD'},{id:'plink_456'},{status:'unknown'}])assert.throws(()=>parseLink({...link,...bad},row),{code:'GATEWAY_MISMATCH'});
 assert.throws(()=>parseLink({...link,short_url:'https://rzp.io.evil.test/link'},row),{code:'GATEWAY_RESPONSE'});
});
test('webhook HMAC authenticates exact raw bytes and fails closed',()=>{
 const secret='fixture-secret',body=Buffer.from('{"event":"payment_link.paid"}');
 const sig=createHmac('sha256',secret).update(body).digest('hex');
 assert.equal(webhookSignature(body,sig,secret),true);
 assert.equal(webhookSignature(Buffer.concat([body,Buffer.from(' ')]),sig,secret),false);
 assert.equal(webhookSignature(body,'invalid',secret),false);
 assert.equal(webhookSignature(body,sig,''),false);
});
test('payment configuration is opt-in and rejects unapproved live mode',()=>{
 const keys=['PAYMENTS_ENABLED','PAYMENTS_ALLOW_LIVE','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','PLUS_PRICE_PAISE'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  Object.assign(process.env,{PAYMENTS_ENABLED:'false',PAYMENTS_ALLOW_LIVE:'false',RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'fixture',PLUS_PRICE_PAISE:'12300'});
  assert.equal(paymentConfig(),null);assert.equal(plans()[1].available,false);
  process.env.PAYMENTS_ENABLED='true';assert.equal(paymentConfig().mode,'TEST');assert.equal(plans()[1].available,true);
  process.env.RAZORPAY_KEY_ID='rzp_live_fixture';assert.equal(paymentConfig(),null);
 }finally{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}}
});
