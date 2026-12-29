// Real browser, wiki, Web Audio, cookie, ForgeShare bridge and Vault routing.
// Synthetic samples only. Host approval, system store and provider are doubles.
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {installBridge} from '../plugins/forgeshare/helper/Bridge.mjs';
import {AudioVault} from '../plugins/forgeshare/experiments/audio/AudioVault.mjs';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const plugins=await Promise.all(['audiosuite','audiosuite-forge','forgeshare/experiments/audio'].map(async p=>JSON.parse(await read('plugins/'+p+'/staging/plugin.json'))));
const note={title:'Note',text:'<$forge-audio src="./clip.wav" speech="yes"/>','start-seconds':'0.5','end-seconds':'1.5'};
const html=(await read('core/empty.html')).replace(/(<script class="tiddlywiki-tiddler-store" type="application\/json">\[)/,(_,x)=>x+[...plugins,note,{title:'$:/DefaultTiddlers',text:'Note'}].map(t=>JSON.stringify(t).replace(/</g,'\\u003C')).join(',')+',');
// Quiet middle second between two groups of pulses.
const audio=Buffer.alloc(64044);
audio.write('RIFF');audio.writeUInt32LE(64036,4);audio.write('WAVEfmt ',8);
audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);
audio.writeUInt32LE(16000,24);audio.writeUInt32LE(32000,28);audio.writeUInt16LE(2,32);
audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(64000,40);
for(let i=0;i<32000;i+=16)if(i<7800||i>24200)audio.writeInt16LE(15000,44+i*2);
const root=await mkdtemp(join(tmpdir(),'forge-speech-'));
const server=createServer((req,res)=>{
 if(req.url==='/clip.wav'){res.setHeader('Content-Type','audio/wav');res.end(audio);}
 else if(req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);}
 else{res.writeHead(404);res.end();}
});
let state={},posted,allowed=false;
const vault=new AudioVault({root,lock:async()=>()=>{},library:async()=>({entries:[{id:'one'}]}),
 store:{read:async()=>structuredClone(state),write:async data=>{state=structuredClone(data);}},
 approveOnce:async()=>allowed,
 fetcher:async(url,opts)=>{
  if(url.endsWith('/transcriptions')){
   posted=Buffer.from(await opts.body.get('file').arrayBuffer());
   return Response.json({text:'hello'});
  }
  return Response.json({choices:[{message:{content:'Hello.'}}]});
 }});
const connection=await vault.saveConnection({name:'Trial',provider:'openai',model:'test',secret:'test-only'});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
installBridge(server,(op,token,input)=>op==='pair'?vault.pair('one',input.label,token):vault.call('one',token,op,input),{origins:()=>[origin]});
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage(),unexpected=[];
 page.setDefaultTimeout(7500);
 await page.route(/^https?:/,r=>{
  if(new URL(r.request().url()).origin===origin)return r.continue();
  unexpected.push(r.request().url());return r.abort();
 });
 page.on('dialog',d=>d.accept());
 await page.goto(origin);
 await page.evaluate(()=>fetch('/_forgeshare/bridge/pair',{method:'POST',headers:{'X-ForgeShare':'1','Content-Type':'application/json'},body:JSON.stringify({label:'Trial'})}).then(r=>r.json()));
 await vault.approve((await vault.pending())[0].id,[connection.id],[]);
 await page.getByText('Load connections',{exact:true}).click();
 await page.waitForFunction(()=>Object.values($tw.modules.execute('$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/audio-cache.js').waveformCache).some(v=>v.audioBuffer));
 const send=page.getByText('Transcribe selection',{exact:false}).first();
 await send.click();
 await page.getByText('Stopped. Check ForgeShare',{exact:false}).waitFor();
 assert.equal(posted,undefined);
 allowed=true;await send.click();
 await page.getByText('Edit punctuation',{exact:true}).click();
 await page.waitForFunction(()=>$tw.wiki.filterTiddlers('[has[raw-transcript]]').length===1);
 const result=await page.evaluate(()=>{
  const edited=$tw.wiki.getTiddler($tw.wiki.filterTiddlers('[has[raw-transcript]]')[0]).fields;
  const raw=$tw.wiki.getTiddler(edited['raw-transcript']).fields;
  return [edited.text,raw.text,raw['start-seconds'],raw['end-seconds'],raw.type];
 });
 assert.deepEqual(result,['Hello.','hello','0.5','1.5','text/plain']);
 assert.equal(posted.length,32044);assert.ok(posted.subarray(44).every(b=>!b));
 assert.deepEqual(unexpected,[]);
 console.log('Chrome: denied request, exact 1 s crop, raw + edited notes, no external browser calls OK');
}finally{await browser.close();server.close();await rm(root,{recursive:true,force:true});}
