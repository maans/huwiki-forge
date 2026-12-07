import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';

const require=createRequire(import.meta.url);
const {TiddlyWiki}=require('tiddlywiki/boot/boot.js');
const state='$:/state/twister/first-story-tutorial/step';
const file=JSON.parse(await readFile(new URL('../editions/twister/tiddlers/tutorial.json',import.meta.url),'utf8'));
const tutorial=file.find(t=>t.title==='Twister · Lær at lave en historie');
const stylesheet=file.find(t=>t.title==='$:/styles/twister-first-story-tutorial');
const progress=[...tutorial.text.matchAll(/<div class="tt-progress" aria-label="[^"]+">[\s\S]*?<\/div>/g)].map(m=>m[0]);

function elements(node,test){
 const found=[];
 if(node.nodeType===1&&!node.isRaw&&test(node))found.push(node);
 for(const child of node.childNodes||[])found.push(...elements(child,test));
 return found;
}
const hasClass=(node,cls)=>String(node.className||'').split(/\s+/).includes(cls);

test('Danish and English Twister steps keep one live current, completed and upcoming marker',async()=>{
 assert.equal(progress.length,2,'both localized progress bars exist');
 assert.ok(stylesheet.text.includes('button.tt-step {'),'upcoming steps inherit the default button style');
 for(const cls of ['tt-step-current','tt-step-complete'])
  assert.ok(stylesheet.text.includes('button.'+cls),'style for '+cls);
 const folder=await mkdtemp(path.join(os.tmpdir(),'twister-progress-'));
 try{
  const tw=TiddlyWiki();
  tw.boot.argv=[folder];
  await new Promise(resolve=>tw.boot.boot(resolve));
  const document=tw.fakeDocument;
  for(const [language,markup] of [['da',progress[0]],['en',progress[1]]]){
   tw.wiki.addTiddler({title:state,text:'0'});
   const root=document.createElement('div');
   const widget=tw.wiki.makeWidget(tw.wiki.parseText('text/vnd.tiddlywiki',markup),{document});
   widget.render(root,null);
   for(const step of [0,1,3,7,8,2]){
    tw.wiki.addTiddler({title:state,text:String(step)});
    widget.refresh({[state]:{modified:true}});
    const buttons=elements(root,n=>n.tagName==='button'&&hasClass(n,'tt-step'));
    assert.equal(buttons.length,9,language+' step '+step+' shows exactly nine navigation buttons');
    for(let i=0;i<9;i++){
     const button=buttons[i];
     const expected=i<step?'tt-step-complete':i===step?'tt-step-current':'tt-step-upcoming';
     assert.ok(hasClass(button,expected),language+' step '+step+' button '+i+' has '+expected);
     assert.equal(button.getAttribute('aria-current')||null,i===step?'step':null,'current step is accessible');
    }
   }
  }
 }finally{await rm(folder,{recursive:true,force:true});}
});
