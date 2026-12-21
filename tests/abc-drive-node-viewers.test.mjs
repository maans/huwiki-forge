import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=new URL('../plugins/abc/src/',import.meta.url);
function setup(){
 const assets={},views={},projector={},fit=[];
 runInNewContext(readFileSync(new URL('projector-sources.js',src),'utf8'),{exports:assets,URL});
 function require(name){return name.endsWith('projector-sources.js')?assets:name.endsWith('drive-fit.js')?{fit:(frame,url)=>{fit.push(url);return ()=>{};}}:{};}
 runInNewContext(readFileSync(new URL('song-views.js',src),'utf8'),{exports:views,URL,require});
 runInNewContext(readFileSync(new URL('projector.js',src),'utf8'),{exports:projector,URL,require});
 function node(tag){return {tag,children:[],style:{setProperty(){}},classList:{add(){},toggle(){}},setAttribute(k,v){this[k]=v;},appendChild(n){this.children.push(n);n.parentNode=this;return n;},removeChild(n){this.children.splice(this.children.indexOf(n),1);},get firstChild(){return this.children[0];},remove(){if(this.parentNode)this.parentNode.removeChild(this);},set textContent(v){this.children=[];this.text=v;},get textContent(){return this.text||'';},addEventListener(){},ownerDocument:doc};}
 const doc={createElement:node,defaultView:{}};
 const elements=(root,tag)=>[...(root.tag===tag?[root]:[]),...root.children.flatMap(n=>elements(n,tag))];
 return {assets,views,projector,fit,node,elements};
}
test('cropped songbook entries load their own external Google preview, not the original two-song spread or an inline image',()=>{
 const {views,fit,node,elements}=setup();
 const cut='$:/musik/esb-side/001/originalSpread',preview='https://drive.google.com/file/d/croppedSinglePage/preview';
 const wiki={getTiddler:title=>title===cut?{fields:{_canonical_uri:preview,type:'image/webp',text:''}}:null};
 const host=node('div');
 const api=views.pdf(host,{wiki,title:'Synthetic song',choice:{esbNr:'001',esbIds:['originalSpread','otherSpread'],songBook:'Efterskolesangbogen'}});
 assert.equal(elements(host,'iframe')[0].src,preview);
 assert.equal(elements(host,'img').length,0);
 assert.equal(elements(host,'a')[0].href,'https://drive.google.com/file/d/croppedSinglePage/view');
 assert.deepEqual(fit,[preview]);
 api.next();
 assert.equal(elements(host,'iframe')[0].src,'https://drive.google.com/file/d/otherSpread/preview');
});
test('Google PDF originals override old local page image references in projectors; Drive iframe remains interactive',()=>{
 const {assets,projector,node,elements}=setup();
 const preview='https://drive.google.com/file/d/remotePdf/preview';
 const rows={score:{type:'application/pdf',_canonical_uri:preview,'repertoire-pdf-pages':'old','repertoire-pdf-page-count':'2'},old:{type:'image/jpeg',text:'YWJjZA=='}};
 const wiki={getTiddler:title=>rows[title]?{fields:rows[title]}:null};
 const deck=assets.pdfDeck(wiki,{id:'pdf',ref:'score',label:'Score'},'Example','da');
 assert.equal(deck.externalViewer,true);assert.equal(deck.manualDocument,true);assert.equal(deck.slides.length,1);assert.equal(deck.pageCount,2);
 const host=node('div');projector.renderSlide(host,deck.slides[0],{wiki});
 assert.equal(elements(host,'iframe')[0].src,preview);
 assert.equal(elements(host,'object').length,0);assert.equal(elements(host,'img').length,0);
 assert.equal(assets.drivePreview('https://example.test/drive.google.com/file/d/fake/preview'),'');
 delete rows.score._canonical_uri;rows.score.text='YWJjZA==';
 const legacy=assets.pdfDeck(wiki,{id:'pdf',ref:'score',label:'Score'},'Example','da');
 assert.equal(legacy.manualDocument,false);assert.equal(legacy.slides[0].imageTitle,'old');
});
