import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { whatsappConfig, acceptedMessageId, WHATSAPP_TEST_PHONE } from '../lib/purchasing/whatsapp.mjs';
const orderId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const context={mode:'twilio-trial',orderId,test:true,to:WHATSAPP_TEST_PHONE};
const reply={...context,provider:'twilio',messageId:'SM'+'a'.repeat(32),status:'queued'};
test('trial cannot enable real dispatches, invalid endpoints or unknown providers',()=>{
  const env={N8N_WHATSAPP_MODE:'twilio-trial',N8N_WHATSAPP_WEBHOOK_URL:'https://example.n8n.cloud/webhook/trial',N8N_WHATSAPP_WEBHOOK_SECRET:'test',SUPABASE_SERVICE_ROLE_KEY:'test',N8N_WHATSAPP_LIVE_ENABLED:'true'};
  assert.equal(whatsappConfig(env).configured,true);
  assert.equal(whatsappConfig(env).liveEnabled,false);
  for(const url of ['http://example.com/webhook/a','https://example.com/webhook-test/a','https://user:pass@example.com/webhook/a','https://example.com/webhook/a?secret=x']) assert.equal(whatsappConfig({...env,N8N_WHATSAPP_WEBHOOK_URL:url}).configured,false);
  assert.equal(whatsappConfig({...env,N8N_WHATSAPP_MODE:'other'}).configured,false);
});
test('only provider acknowledgements matching the exact order, mode and destination count',()=>{
  assert.equal(acceptedMessageId(reply,context),reply.messageId);
  for(const change of [{provider:'meta'},{orderId:'other'},{test:false},{mode:'twilio'},{to:'56911111111'},{messageId:'SMwrong'},{status:'failed'},{status:'undelivered'},{status:'unknown'}]) assert.equal(acceptedMessageId({...reply,...change},context),null);
  for(const invalid of [null,{},'OK',{messageId:reply.messageId}]) assert.equal(acceptedMessageId(invalid,context),null);
  assert.equal(acceptedMessageId({...reply,test:false},{...context,test:false}),null);
  const meta={...context,mode:'meta'};
  assert.equal(acceptedMessageId({...reply,...meta,provider:'meta',messageId:'wamid.test'},meta),'wamid.test');
});
test('importable workflows reject tampered destinations, modes and live trial requests before sending',async()=>{
  for(const mode of ['meta','twilio','twilio-trial']){
    const file=mode==='meta'?'bigger-whatsapp.json':`bigger-whatsapp-${mode}.json`;
    const flow=JSON.parse(await readFile(new URL('../integrations/n8n/'+file,import.meta.url)));
    const validate=new Function('$json',flow.nodes.find(n=>n.name==='Validar pedido').parameters.jsCode);
    const payload={...context,mode,message:'Prueba',idempotencyKey:orderId+':test'};
    assert.equal(validate({body:payload})[0].json.to,WHATSAPP_TEST_PHONE);
    for(const change of [{mode:'invalid'},{to:'56911111111'},{orderId:'invalid'},{test:'true'},{idempotencyKey:'invalid'}]) assert.throws(()=>validate({body:{...payload,...change}}));
    if(mode==='twilio-trial') assert.throws(()=>validate({body:{...payload,test:false,idempotencyKey:orderId+':live'}}));
    else assert.throws(()=>validate({body:{...payload,message:'x'.repeat(mode==='twilio'?1601:4097)}}));
    assert.equal(flow.nodes.find(n=>n.name.startsWith('Enviar')).retryOnFail,false);
    assert.equal(flow.nodes[0].parameters.authentication,'headerAuth');
    assert.equal(flow.active,false);
  }
});
