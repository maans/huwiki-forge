import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';

const require=createRequire(import.meta.url);
const {TiddlyWiki}=require('tiddlywiki/boot/boot.js');
const file=JSON.parse(await readFile(new URL('../editions/twister/tiddlers/tutorial.json',import.meta.url),'utf8'));
const guide='$:/twister/guide/';
const pages={da:'Twister · Lær at lave en historie',en:'Twister · Learn to make a story'};
const expected={
 da:['Overtag historien','Hvad står der i beskeden?','Hvad kunne man ellers gøre?','Hvad sker der så?','Spil den!','Din historie kan spilles'],
 en:['Take over the story','What does the message say?','What else could you do?','What happens next?','Play it!','Your story can be played']
};

test('the Twister guide follows what the author actually does, in Danish and English',async()=>{
 const folder=await mkdtemp(path.join(os.tmpdir(),'twister-guide-'));
 try{
  for(const language of ['da','en']){
   const tw=TiddlyWiki();
   tw.boot.argv=[folder];
   await new Promise(resolve=>tw.boot.boot(resolve));
   tw.wiki.addTiddlers(file);
   const shown=step=>{
    const text=tw.wiki.renderTiddler('text/plain',pages[language]);
    expected[language].forEach((heading,index)=>assert.equal(text.includes(heading),index===step,language+' step '+step+': '+heading));
   };
   tw.wiki.addTiddler({title:'$:/language',text:language==='da'?'$:/languages/da-DK':'$:/languages/en-GB'});
   shown(0);
   const templates=file.filter(t=>t.title.startsWith(guide+language+'/'));
   assert.equal(templates.length,4);
   for(const t of templates)tw.wiki.addTiddler({...t,title:t.title.slice((guide+language+'/').length),tags:t['guide-tags']});
   shown(1);
   const start=templates.find(t=>t['forge-passage-id']==='telefonen').title.slice((guide+language+'/').length);
   const update=fields=>tw.wiki.addTiddler(new tw.Tiddler(tw.wiki.getTiddler(start),fields));
   update({text:tw.wiki.getTiddlerText(start).replace(/_+/,'x')});
   shown(2);
   const data=JSON.parse(tw.wiki.getTiddler(start).fields['forge-scene-data']);
   data.choices.push({id:'c',label:'Ring',target:'ny',condition:null,effects:[]});
   const added=start.replace(/telefonen$/,'ny');
   tw.wiki.addTiddler({title:added,text:''});
   update({'forge-scene-data':JSON.stringify(data)});
   shown(3);
   tw.wiki.addTiddler({title:'$:/temp/huwiki/story-studio/played',list:['telefonen']});
   tw.wiki.addTiddler({title:added,text:'Ring ring'});
   shown(4);
   tw.wiki.addTiddler({title:'$:/temp/huwiki/story-studio/played',list:['telefonen','ny']});
   shown(5);
  }
 }finally{await rm(folder,{recursive:true,force:true});}
});

test('the guide pages are short, editable wikitext',()=>{
 for(const title of [...Object.values(pages),'Dilemma på 90 minutter','A dilemma in 90 minutes']){
  const text=file.find(t=>t.title===title).text;
  assert.ok(text.length<2500,title+' stays short');
  assert.ok(text.split('\n').every(line=>line.length<260),title+' has readable lines');
 }
});
