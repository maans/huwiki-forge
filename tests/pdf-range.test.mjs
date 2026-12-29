import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../plugins/media-services/src/pdf-range.js',import.meta.url),'utf8');
const exports={};new Function('exports',source)(exports);
const MiB=1024*1024;
function setup({size=25*MiB,short=false,deny=false}={}){
 let transport,options,destroys=0,closes=0,reads=[],responses=[],errors=[];
 class Range{
  constructor(length,initial,done){assert.equal(length,size);assert.equal(initial,null);assert.equal(done,false);transport=this;}
  onDataRange(begin,out){responses.push({begin,length:out.length,first:out[0],last:out.at(-1)});}
 }
 const pdfjs={PDFDataRangeTransport:Range,getDocument(o){options=o;return {promise:Promise.resolve({numPages:2}),async destroy(){destroys++;}};}};
 const reader={size,mime:'application/pdf',async read(start,length,{signal}){assert.equal(signal.aborted,false);reads.push({start,length});if(deny)throw Error('Permission revoked');return new Uint8Array(short?length-1:length).fill(start%251);},close(){closes++;}};
 const doc=exports.open({pdfjs,reader,reference:{mime:reader.mime,size},onError:e=>errors.push(e.message)});
 return {doc,transport,options,reads,responses,errors,stats:()=>({destroys,closes})};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('private PDF.js range transport has no URL or eager-fetch fallback; splits large requested interval',async()=>{const x=setup();await x.doc.ready;assert.equal(x.options.disableAutoFetch,true);assert.equal(x.options.disableStream,true);assert.equal(x.options.url,undefined);assert.equal(x.options.data,undefined);x.transport.requestDataRange(10,10+2*MiB+3);await tick();assert.deepEqual(x.reads,[{start:10,length:MiB},{start:10+MiB,length:MiB},{start:10+2*MiB,length:3}]);assert.deepEqual(x.responses,[{begin:10,length:2*MiB+3,first:10,last:(10+2*MiB)%251}]);x.doc.close();await tick();assert.deepEqual(x.stats(),{destroys:1,closes:1});});
test('late permission failure rejects guarded page rendering and closes reader',async()=>{const x=setup({deny:true});await x.doc.ready;const guarded=x.doc.guard(new Promise(()=>{}));x.transport.requestDataRange(0,10);await assert.rejects(guarded,/Permission revoked/);await tick();assert.deepEqual(x.errors,['Permission revoked']);assert.equal(x.responses.length,0);assert.deepEqual(x.stats(),{destroys:1,closes:1});});
test('short response and oversized range fail closed',async()=>{const x=setup({short:true});await x.doc.ready;const pending=x.doc.guard(new Promise(()=>{}));x.transport.requestDataRange(0,100);await assert.rejects(pending,/length mismatch/);const y=setup({size:100*MiB});await y.doc.ready;const pending2=y.doc.guard(new Promise(()=>{}));y.transport.requestDataRange(0,33*MiB);await assert.rejects(pending2,/bounds/);assert.equal(y.reads.length,0);});
test('closed reader cancels queued render requests without delivery',async()=>{const x=setup();await x.doc.ready;x.transport.requestDataRange(0,100);x.doc.close();x.transport.requestDataRange(100,200);await tick();assert.equal(x.reads.length,0);await assert.rejects(x.doc.guard(new Promise(()=>{})),/closed/);assert.deepEqual(x.stats(),{destroys:1,closes:1});});
