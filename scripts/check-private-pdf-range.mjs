// Actual PDF.js parser/render smoke against Forge's pinned pair in Node. No Drive, keys or fixture files.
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
const adapter=await readFile(resolve(root,'plugins/media-services/src/pdf-range.js'),'utf8');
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

const data=fixture(),requests=[];
function loadCjs(content){const module={exports:{}};new Function('module','exports','require',content.toString())(module,module.exports,require);return module.exports;}
loadCjs(worker);
const engine=loadCjs(pdfjs),module=loadCjs(adapter);
let closed=false;
const reader={size:data.length,mime:'application/pdf',async read(start,length,{signal}={}){
 if(closed||signal?.aborted)throw Error('Closed reader');
 assert.ok(length<=1024*1024);requests.push({start,length});return Uint8Array.from(data.subarray(start,start+length));
},close(){closed=true;}};
const doc=module.open({pdfjs:engine,reader,reference:{size:data.length,mime:reader.mime}});
try{
 const pdf=await doc.ready,p1=await doc.guard(pdf.getPage(1)),p2=await doc.guard(pdf.getPage(2));
 const a=await doc.guard(p1.getTextContent()),b=await doc.guard(p2.getTextContent());
 const viewport=p2.getViewport({scale:0.5}),canvas=canvasLib.createCanvas(viewport.width,viewport.height);
 await doc.guard(p2.render({canvas,viewport}).promise);
 const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 assert.equal(pdf.numPages,2);assert.equal(a.items.map(x=>x.str).join(''),'First page');assert.equal(b.items.map(x=>x.str).join(''),'Second page');
 assert.ok(pixels.some((v,i)=>i%4!==3&&v<128),'rendered page should contain text');
 const transferred=requests.reduce((sum,r)=>sum+r.length,0);
 assert.ok(requests.some(r=>r.start>20*1024*1024));assert.ok(transferred<data.length/4,'unexpected eager download');
 console.log(JSON.stringify({version:engine.version,pages:pdf.numPages,rendered:true,fileBytes:data.length,transferred,requests:requests.length},null,2));
}finally{doc.close();}
