import test from 'node:test';
import assert from 'node:assert/strict';
import {attachDriveBridge,buildDriveWiki} from '../assembler/drive-bridge.mjs';
import {editionDriveUrl} from '../assembler/drive-link.mjs';
import {demoDriveUrl,fetchOpenDemo} from '../assembler/drive-demo.mjs';
const nonce='12345678-1234-1234-1234-123456789abc';
const origin='https://example-script.googleusercontent.com';
test('Forge card carries the selected Edition and language directly to the folder flow',()=>{
 const url=new URL(editionDriveUrl('music','en'));
 assert.equal(url.searchParams.get('create'),'forge');assert.equal(url.searchParams.get('edition'),'music');assert.equal(url.searchParams.get('lang'),'en');
 assert.equal(url.searchParams.has('choose'),false);assert.throws(()=>editionDriveUrl('../secret'));
});
test('bridge requires exact parent, Google origin and nonce, and builds only once',async()=>{
 const sent=[];let listener,calls=0;
 const parent={postMessage:(data,target)=>sent.push({data,target})};
 const win={parent,location:{hash:'#'+nonce},addEventListener:(_,fn)=>listener=fn};
 attachDriveBridge(win,async config=>{calls++;assert.equal(config.editionId,'music');return {html:'assembled',name:'Music'};});
 const event={source:parent,origin,data:{type:'forge-drive-build',nonce,config:{editionId:'music'}}};
 await listener({...event,source:{}});await listener({...event,origin:'https://evil.example'});await listener({...event,data:{...event.data,nonce:'wrong'}});
 assert.equal(calls,0);await listener(event);await listener(event);assert.equal(calls,1);
 assert.equal(sent.at(-1).data.html,'assembled');assert.equal(sent.at(-1).target,origin);
});
test('invalid Edition input cannot start any asset requests',async()=>{
 let calls=0;
 await assert.rejects(()=>buildDriveWiki({editionId:'../../file',language:'da-DK'},{fetcher:()=>{calls++;}}),/selection/);
 assert.equal(calls,0);
});
test('bridge reports a build error without HTML or automatic repeated builds',async()=>{
 const sent=[];let listener;
 const parent={postMessage:(data,target)=>sent.push({data,target})};
 attachDriveBridge({parent,location:{hash:'#'+nonce},addEventListener:(_,fn)=>listener=fn},async()=>{throw Error('Unknown Edition');});
 await listener({source:parent,origin,data:{type:'forge-drive-build',nonce,config:{}}});
 assert.equal(sent.at(-1).data.type,'forge-drive-error');assert.equal(sent.at(-1).data.message,'Unknown Edition');assert.equal(sent.at(-1).data.html,undefined);
});

const forge='https://forge.example',demoConfig={editionId:'open-demo-music',language:'da-DK'};
function bridgeWindow(opener){
 const listeners=new Set();
 return {top:{opener},location:{origin:forge},crypto:globalThis.crypto,addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn),emit:event=>[...listeners].forEach(fn=>fn(event)),listeners};
}
test('an open demo reaches TiddlyDock as an accepted Edition choice',()=>{
 const id=new URL(demoDriveUrl('music','da')).searchParams.get('edition');
 assert.equal(id,'open-demo-music');assert.match(id,/^[a-z0-9][a-z0-9-]{0,99}$/);
});
test('the bridge returns the wiki from the opening demo and ignores other senders',async()=>{
 const sent=[],demo={closed:false,postMessage:(data,target)=>sent.push({data,target})},win=bridgeWindow(demo);
 const result=fetchOpenDemo(win,demoConfig),{id}=sent[0].data;
 assert.deepEqual(sent[0],{data:{type:'forge-demo-request',id,editionId:'music'},target:forge});
 win.emit({source:{},origin:forge,data:{type:'forge-demo-wiki',id,html:'fake'}});
 win.emit({source:demo,origin:'https://evil.example',data:{type:'forge-demo-wiki',id,html:'fake'}});
 win.emit({source:demo,origin:forge,data:{type:'forge-demo-wiki',id,html:'my edited wiki',name:'Musik'}});
 assert.deepEqual(await result,{html:'my edited wiki',name:'Musik'});assert.equal(win.listeners.size,0);
});
test('a lost demo is an error and never a fresh Edition',async()=>{
 await assert.rejects(()=>fetchOpenDemo(bridgeWindow(null),demoConfig),/intet er gemt/);
 await assert.rejects(()=>fetchOpenDemo(bridgeWindow({closed:false,postMessage(){}}),demoConfig,{timeout:5}),/intet er gemt/);
});
