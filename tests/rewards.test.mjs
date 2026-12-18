import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {parseRedemption,parseRewardCreate,parseFulfillment} from '../apps/api/src/rewards.ts';
const input={rewardId:randomUUID(),idempotencyKey:randomUUID(),expectedCreditCost:10,shipping:{recipient:'Test learner',address:'Test address, City, 123456, India',phone:'+911234567890'}};
test('redemption requires validated request identity, displayed cost and shipping fields',()=>{
 assert.equal(parseRedemption(input).expectedCreditCost,10);
 for(const invalid of [{...input,expectedCreditCost:0},{...input,idempotencyKey:'bad'},{...input,shipping:{...input.shipping,phone:'nope'}},{...input,shipping:{...input.shipping,address:'short'}}])assert.throws(()=>parseRedemption(invalid),{code:'INVALID_REDEMPTION'});
});
test('catalog publication and fulfillment fail closed',()=>{
 const reward={slug:'bnb-shirt',kind:'MERCHANDISE',title:'BNB Shirt',description:'Example reward',creditCost:0,stock:0,active:false};
 assert.equal(parseRewardCreate(reward).active,false);
 assert.throws(()=>parseRewardCreate({...reward,active:true}),{code:'INVALID_REWARD_INPUT'});
 assert.throws(()=>parseRewardCreate({...reward,kind:'SUBSCRIPTION',creditCost:10,active:true}),{code:'INVALID_SUBSCRIPTION_REWARD'});
 assert.equal(parseRewardCreate({...reward,kind:'SUBSCRIPTION',creditCost:10,active:true,subscriptionPlan:'PLUS',subscriptionDays:30}).subscriptionDays,30);
 assert.throws(()=>parseRewardCreate({...reward,stock:-1}),{code:'INVALID_REWARD_INPUT'});
 assert.throws(()=>parseFulfillment({status:'FULFILLED'}),{code:'REFERENCE_REQUIRED'});
 assert.deepEqual(parseFulfillment({status:'FULFILLED',reference:' Delivered '}),{status:'FULFILLED',reference:'Delivered'});
});
