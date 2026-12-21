const assert=require('node:assert/strict');
const PDF=require('../plugins/repertoire/src/pdf-score.js');
function host(){const win={location:new URL('https://wiki.example/music.html'),addEventListener(){},removeEventListener(){}};const elements=[];const doc={defaultView:win,createElement(tag){return {tag,classList:{add(){}},setAttribute(){},remove(){},contentWindow:{postMessage(){throw Error('must not send Drive commands')}}};}};return {ownerDocument:doc,elements,appendChild(el){elements.push(el)}};}
for(const source of ['https://drive.google.com/file/d/abc-123/view?resourcekey=foo','https://drive.google.com/open?id=abc-123','https://drive.google.com/file/d/abc-123/preview']){
 const h=host(),p=PDF.mount(h,{source});assert.equal(p.info().external,true);assert.equal(p.info().ready,true);assert.equal(p.info().count,0);assert.match(p.element.src,/^https:\/\/drive.google.com\/file\/d\/abc-123\/preview/);assert.equal(p.next(),false);p.setSpread(1);p.destroy();
}
for(const source of ['https://evil.example/file/d/abc-123/view','http://drive.google.com/file/d/abc-123/view','https://drive.google.com/file/d/abc-123/other']){
 const h=host(),p=PDF.mount(h,{source});assert.equal(p.info().ready,false);assert.equal(p.info().external,false);assert.match(h.elements[0].textContent,/samme websted/);
}
const p=PDF.mount(host(),{source:'/score.pdf',wiki:{getTiddlerText(){return '/viewer.html';}}});assert.equal(p.info().external,false);assert.equal(new URL(p.element.src).searchParams.get('file'),'https://wiki.example/score.pdf');
console.log('7 PDF routing cases passed');
