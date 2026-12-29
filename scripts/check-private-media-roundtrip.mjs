// Cross-repository direct media round-trip test. Mock Drive/Apps Script; real PDF.js.
// Run from Forge: node scripts/check-private-pdf-range.mjs
// Optional PDFJS_VENDOR_DIR; requires @napi-rs/canvas for Node rendering.
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url),canvasLib=require('@napi-rs/canvas');
for(const k of ['DOMMatrix','ImageData','Path2D'])globalThis[k]=canvasLib[k];
// Node 24 lacks these built-ins used by the pinned modern PDF.js build.
// Test-only adaptation; physical iPad/browser compatibility remains a gate.
if(!Map.prototype.getOrInsertComputed)Object.defineProperty(Map.prototype,'getOrInsertComputed',{value:function(k,fn){if(!this.has(k))this.set(k,fn(k));return this.get(k);}});
if(!Map.prototype.getOrInsert)Object.defineProperty(Map.prototype,'getOrInsert',{value:function(k,v){if(!this.has(k))this.set(k,v);return this.get(k);}});
if(!Uint8Array.prototype.toHex)Object.defineProperty(Uint8Array.prototype,'toHex',{value:function(){return Buffer.from(this).toString('hex');}});
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dir=process.env.PDFJS_VENDOR_DIR||resolve(root,'plugins/instantwiki/vendor');
const pdfjs=await readFile(resolve(dir,'pdf.js')),worker=await readFile(resolve(dir,'pdf-worker.js'));
assert.equal(createHash('sha256').update(pdfjs).digest('hex'),'4c16d74f623721a3558c5f58cecbda395639b2d4009bca57a120d197127808da');
assert.equal(createHash('sha256').update(worker).digest('hex'),'dbf93a537161174993a4549944ed83f61064412c75ecc3a82983e434936ca324');

function fixture(){
 const parts=[],offsets=[0];let length=0;
 function add(value){const b=Buffer.isBuffer(value)?value:Buffer.from(value,'ascii');parts.push(b);length+=b.length;}
 function obj(n,...contents){offsets[n]=length;add(n+' 0 obj\n');for(const c of contents)add(c);add('\nendobj\n');}
 function stream(n,text){obj(n,'<< /Length '+Buffer.byteLength(text)+' >>\nstream\n',text,'\nendstream');}
 add('%PDF-1.7\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>');
 obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>');
 obj(5,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 stream(6,'BT /F1 24 Tf 72 700 Td (First page) Tj ET');
 // Valid, unreferenced stream makes this a large synthetic document without
 // requiring the renderer to fetch unused bytes. Not a real-world scan.
 const pad=Buffer.alloc(25*1024*1024,65);
 obj(7,'<< /Length '+pad.length+' >>\nstream\n',pad,'\nendstream');
 obj(4,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 8 0 R >>');
 stream(8,'BT /F1 24 Tf 72 700 Td (Second page) Tj ET');
 const xref=length;add('xref\n0 9\n0000000000 65535 f \n');
 for(let i=1;i<=8;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return Buffer.concat(parts);
}


const dock=process.env.DOCK_MEDIA_ROOT||resolve(root,'../TiddlyDock/experiments/media-upload');
const fromDock=name=>require(resolve(dock,name));
const data=fixture(),drive=fromDock('MockDriveFixture.cjs')(data.length);
const loadModule=async(name,deps={})=>{const code=await readFile(resolve(root,'plugins/media-services/src',name),'utf8'),exports={};new Function('exports','require',code)(exports,id=>deps[id]);return exports;};
const refs=await loadModule('media-reference.js'),deps={'$:/plugins/huwiki/media-services/media-reference.js':refs};
const importer=await loadModule('direct-media-import.js',deps),providerModule=await loadModule('private-pdf-provider.js',deps),range=await loadModule('pdf-range.js',deps);
function loadCjs(content){const module={exports:{}};new Function('module','exports','require',content.toString())(module,module.exports,require);return module.exports;}
loadCjs(worker);const engine=loadCjs(pdfjs);
const file=new File([data],'Synthetic-large.pdf',{type:'application/pdf'});
let tiddlers=new Map(),writes=0,firstSession=drive.rpc('session-a'),onProgress=[];
const host=fromDock('LargeMediaBridge.js')({rpc:firstSession,chooseFolder:async()=>drive.folder,createHasher:()=>require('hash.js').sha256(),createRpc:o=>fromDock('ResumableRpc.js')({...o,wait:async()=>{}}),transfer:fromDock('ResumableTransfer.js'),isRendererReady:m=>m==='application/pdf',randomNonce:()=> 'a'.repeat(32)});
const wiki={getTiddler:title=>tiddlers.get(title)};
const writeReference=fields=>{writes++;tiddlers.set(fields.title,{fields});};
await assert.rejects(importer.importFile({wiki,bridge:host.bridge,file,title:'PDF',writeReference}),/not ready/);
assert.equal(drive.stats().starts,0);
assert.equal(await host.chooseDestination(),true);
const fields=await importer.importFile({wiki,bridge:host.bridge,file,title:'PDF',writeReference,onProgress:p=>onProgress.push(p)});
assert.equal(writes,1);assert.equal(fields.text,'');assert.equal(drive.stats().starts,1);assert.equal(drive.stats().puts,Math.ceil(data.length/(1024*1024)));assert.deepEqual(drive.bytes(),data);
const ref=refs.fromTiddler(fields);assert.equal(ref.revision,createHash('sha256').update(data).digest('hex'));assert.equal(onProgress.at(-1).done,data.length);
// Serialize only tiddler metadata and reconstruct a fresh wiki session.
const serialized=JSON.stringify([...tiddlers]);assert.ok(serialized.length<1024);assert.ok(!/mock-token|upload_id|destination|reservation|nonce/.test(serialized));
tiddlers=new Map(JSON.parse(serialized));
const reopenedRef=refs.fromTiddler(wiki.getTiddler('PDF').fields);
const bridgeFor=session=>fromDock('RangeBridge.js')({rpc:drive.rpc(session),createReader:fromDock('RangeReader.js')});
await assert.rejects(bridgeFor('other-wiki').openRangeReader(reopenedRef),/not registered/);
const provider=providerModule.create({bridge:bridgeFor('session-b'),loadPinnedPdfjs:async()=>engine});
const reader=await provider.openReader(reopenedRef),before=drive.stats().rangeBytes;
const doc=range.open({pdfjs:await provider.loadPdfjs(),reader,reference:reopenedRef});
try{
 const pdf=await doc.ready,p1=await doc.guard(pdf.getPage(1)),p2=await doc.guard(pdf.getPage(2));
 const a=await doc.guard(p1.getTextContent()),b=await doc.guard(p2.getTextContent());
 const viewport=p2.getViewport({scale:0.5}),canvas=canvasLib.createCanvas(viewport.width,viewport.height);
 await doc.guard(p2.render({canvas,viewport}).promise);
 const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 assert.equal(pdf.numPages,2);assert.equal(a.items.map(x=>x.str).join(''),'First page');assert.equal(b.items.map(x=>x.str).join(''),'Second page');assert.ok(pixels.some((v,i)=>i%4!==3&&v<128));
 assert.ok(drive.stats().rangeBytes-before<data.length/4,'eager retrieval');
 drive.tweak({revoked:true});await assert.rejects(reader.read(0,64),/HTTP 403/);drive.tweak({revoked:false});
 console.log(JSON.stringify({pdfjs:engine.version,pages:pdf.numPages,fileBytes:data.length,uploadChunks:drive.stats().puts,uploadSessions:drive.stats().starts,serializedWikiBytes:Buffer.byteLength(serialized),readBytes:drive.stats().rangeBytes-before,rangeRequests:drive.stats().rangeCalls-1,rendered:true},null,2));
}finally{doc.close();}
