import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async(name,requires={})=>{const code=await readFile(new URL('../plugins/media-services/src/'+name,import.meta.url),'utf8'),exports={};new Function('exports','require',code)(exports,id=>requires[id]);return exports;};
const refs=await load('media-reference.js'),provider=await load('private-pdf-provider.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs});
const reference={version:1,storage:'tiddlydock',id:'DriveFile12345',mime:'application/pdf',size:50,revision:'a'.repeat(64)};
test('explicit host provider checks exact reference and pinned engine version',async()=>{const reader={reference,size:50,mime:reference.mime,read(){},close(){}},engine={version:'6.4.299',getDocument(){},PDFDataRangeTransport(){}};const p=provider.create({bridge:{async openRangeReader(ref){assert.deepEqual(ref,reference);return reader;}},loadPinnedPdfjs:async()=>engine});assert.equal(await p.openReader(reference),reader);assert.equal(await p.loadPdfjs(),engine);});
test('mismatched reader is closed and wrong engine rejected',async()=>{let closes=0;const p=provider.create({bridge:{async openRangeReader(){return {reference:{...reference,revision:'b'.repeat(64)},size:50,mime:reference.mime,read(){},close(){closes++;}};}},loadPinnedPdfjs:async()=>({version:'other'})});await assert.rejects(p.openReader(reference),/mismatch/);assert.equal(closes,1);await assert.rejects(p.loadPdfjs(),/Pinned/);});
