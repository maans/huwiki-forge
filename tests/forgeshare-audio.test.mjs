import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AudioVault} from '../plugins/forgeshare/experiments/audio/AudioVault.mjs';
async function setup(t,approve=()=>true){
 const root=await mkdtemp(join(tmpdir(),'audio-vault-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const requests=[],dialogs=[];let state={};
 const vault=new AudioVault({root,lock:async()=>()=>{},library:async()=>({entries:[{id:'one'}]}),
  store:{read:async()=>structuredClone(state),write:async data=>{state=structuredClone(data);}},
  approveOnce:async info=>{dialogs.push(info);return approve(vault,info);},
  fetcher:async(url,options)=>{
   requests.push({url,options});
   return Response.json(url.endsWith('/transcriptions')?{text:'Raw'}:{choices:[{message:{content:'Edited.'}}]});
  }});
 const c=await vault.saveConnection({name:'Trial',provider:'openai',model:'test',secret:'test-only'});
 const {token}=await vault.pair('one','test');
 await vault.approve((await vault.pending())[0].id,[c.id],[]);
 const payload={connectionId:c.id,startMs:125,endMs:1125,pcm:Buffer.alloc(32000).toString('base64'),consent:true};
 return {vault,requests,dialogs,payload,call:(change={},wiki='one')=>vault.call(wiki,token,'audio-transcribe',{...payload,...change}),
  edit:text=>vault.call('one',token,'audio-edit',{connectionId:c.id,text,consent:true})};
}
test('chat permission alone never sends audio, editing needs its own native confirmation',async t=>{
 const x=await setup(t,()=>false);
 await assert.rejects(x.call());await assert.rejects(x.edit('Text'));
 assert.deepEqual(x.dialogs.map(d=>d.edit),[false,true]);assert.equal(x.requests.length,0);
});
test('revoking while native consent is pending blocks the transfer',async t=>{
 const x=await setup(t,async v=>{await v.revoke((await v.read()).grants[0].id);return true;});
 await assert.rejects(x.call());assert.equal(x.requests.length,0);
});
test('reject other wiki, missing consent, unapproved connection, bad format, duration or URL',async t=>{
 const x=await setup(t);
 for(const change of [{consent:false},{startMs:125.5},{endMs:10126},{startMs:-1},{endMs:125},{pcm:'AAA='},{connectionId:'no'},{url:'https://example.invalid'},{model:'other'}])
  await assert.rejects(x.call(change));
 await assert.rejects(x.call({},'other'));
 assert.equal(x.dialogs.length+x.requests.length,0);
});
test('one canonical WAV, fixed endpoint and separate text request, no audio in edit',async t=>{
 const x=await setup(t);
 assert.deepEqual(await x.call(),{raw:'Raw',startMs:125,endMs:1125});
 const {url,options}=x.requests[0];
 assert.equal(url,'https://api.openai.com/v1/audio/transcriptions');
 assert.equal(options.redirect,'error');
 const b=Buffer.from(await options.body.get('file').arrayBuffer());
 assert.equal(b.length,32044);assert.equal(b.readUInt32LE(24),16000);assert.equal(b.readUInt32LE(40),32000);
 assert.deepEqual(await x.edit('Raw'),{edited:'Edited.'});
 assert.equal(x.requests.length,2);assert.ok(!x.requests[1].options.body.includes(x.payload.pcm));
 assert.deepEqual(x.dialogs.map(d=>d.edit),[false,true]);
 await x.call();await assert.rejects(x.call());assert.equal(x.requests.length,3);
});
test('no retries, provider secrets and errors never returned to the wiki',async t=>{
 const x=await setup(t);let n=0;
 x.vault.fetcher=async()=>{n++;return Response.json({text:'test-only'});};
 await assert.rejects(x.call(),/^Error: Audio request denied or unavailable$/);
 x.vault.fetcher=async()=>{n++;throw Error('test-only');};
 await assert.rejects(x.call(),/^Error: Audio request denied or unavailable$/);
 assert.equal(n,2);
});
