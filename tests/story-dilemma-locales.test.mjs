import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const root=new URL('../',import.meta.url),read=path=>readFile(new URL(path,root),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value)),modules={};
const samples=[{slug:'returneringen',scenes:29,endings:12,routes:44},{slug:'vennen',scenes:25,endings:12,routes:16},{slug:'ulykken',scenes:23,endings:10,routes:16},{slug:'robin-hood',scenes:29,endings:16,routes:16},{slug:'pillen',scenes:29,endings:16,routes:16},{slug:'redningsbaaden',scenes:29,endings:16,routes:16},{slug:'laegen',scenes:29,endings:16,routes:16},{slug:'dommeren',scenes:29,endings:16,routes:16},{slug:'vagten',scenes:29,endings:16,routes:16},{slug:'doedshjaelp',scenes:29,endings:16,routes:16}];
for(const name of ['model','interop','reader']){
 const exports={};
 vm.runInNewContext(await read('plugins/story-studio/src/'+name+'.js'),{exports,console,require:title=>modules[title.split('/').at(-1).replace(/\.js$/,'')]},{filename:name+'.js'});
 modules[name]=exports;
}
const {model,interop,reader}=modules;
const source=async(slug,language)=>model.normalize(JSON.parse(await read('stories/dilemmas/source/'+(language==='en'?'en/':'')+slug+'.json')));
function mechanics(project){
 return plain({mode:project.mode,start:project.start,variables:project.variables,passages:project.passages.map(scene=>({
  id:scene.id,ending:scene.ending,x:scene.x,y:scene.y,
  choices:scene.choices.map(({id,target,condition,effects})=>({id,target,condition,effects}))
 }))});
}
function payload(html){
 const match=/<script\b(?=[^>]*\bid="forge-story-data")[^>]*>([\s\S]*?)<\/script>/i.exec(html);
 assert.ok(match,'The published reader retains its importable story');return JSON.parse(match[1]);
}
function allRoutes(project){
 const session=reader.createSession(project),initial=plain(session.snapshot()),routes=[],visited=new Set();
 function visit(path=[]){
  const scene=session.scene();assert.ok(!path.includes(scene.id),'A translated route must not loop');
  visited.add(scene.id);const route=[...path,scene.id];
  if(scene.ending){routes.push(route);return;}
  for(const choice of session.choices()){
   const before=plain(session.snapshot());session.choose(choice.id);
   assert.equal(session.scene().id,choice.target);visit(route);
   session.back();assert.deepEqual(plain(session.snapshot()),before,'Back restores the previous decision before exploring an alternative');
  }
 }
 visit();assert.deepEqual(plain(session.snapshot()),initial);assert.equal(session.canBack(),false);
 assert.equal(visited.size,project.passages.length);return routes;
}

test('English source stories translate every scene and choice while preserving mechanics and giving each version its own identity',async()=>{
 const identities=new Set(),ifids=new Set();
 for(const sample of samples){
  const [da,en]=await Promise.all([source(sample.slug,'da'),source(sample.slug,'en')]);
  assert.deepEqual(plain(model.validate(en)),[]);
  assert.equal(en.id,'dilemma-'+sample.slug+'-en');assert.equal(en.language,'en');
  assert.equal(en.metadata.translationOf,da.id);assert.equal(en.metadata.classroom,true);
  assert.equal(en.passages.length,sample.scenes);assert.equal(en.passages.filter(scene=>scene.ending).length,sample.endings);
  assert.deepEqual(mechanics(en),mechanics(da),'A translation must preserve every branch, condition and effect');
  for(const project of [da,en]){
   assert.ok(!identities.has(project.id));identities.add(project.id);
  }
  assert.match(en.metadata.ifid,/^[A-F0-9-]{36}$/i);assert.notEqual(en.metadata.ifid,da.metadata.ifid);
  assert.ok(!ifids.has(en.metadata.ifid));ifids.add(en.metadata.ifid);
  for(let i=0;i<en.passages.length;i++){
   const scene=en.passages[i],original=da.passages[i];
   assert.notEqual(scene.name,original.name);assert.notEqual(scene.text,original.text);
   assert.match(scene.text,/\*\*Talk together:\*\*/);
   assert.doesNotMatch(scene.text,/\b(?:Tal sammen|Brug \*\*Tilbage|Prøv et andet valg)\b/);
   assert.equal(scene.image,'','The source remains readable; artwork is added by the build');
   for(const choice of scene.choices)assert.match(choice.label,/^We\s+\S/);
  }
 }
 assert.equal(identities.size,samples.length*2);assert.equal(ifids.size,samples.length);
});

test('all English story routes reach the same distinct outcomes and support Back as their Danish originals',async()=>{
 let count=0;
 for(const sample of samples){
  const [da,en]=await Promise.all([source(sample.slug,'da'),source(sample.slug,'en')]);
  const routes=allRoutes(en);assert.equal(routes.length,sample.routes);
  assert.deepEqual(routes,allRoutes(da));
  assert.equal(new Set(routes.map(route=>route.at(-1))).size,sample.endings);
  assert.ok(routes.every(route=>route.length>=4&&route.length<=5));
  const consequences=en.passages.filter(scene=>scene.ending).map(scene=>scene.text.split('**Talk together:**')[0].trim());
  assert.equal(new Set(consequences).size,sample.endings,'Translated endings still describe distinct consequences');
  count+=routes.length;
 }
 assert.equal(count,samples.reduce((sum,sample)=>sum+sample.routes,0));
});

let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM,VirtualConsole}=createRequire(import.meta.url)(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to verify English reader rendering and navigation'};

test('collection, guide and reader links preserve the content language without separate language switches',domOptions,async()=>{
 const origin='https://forge.xn--mns-ula.dk';
 for(const language of ['da','en']){
  const folder=language==='en'?'en/':'',guide=folder+(language==='en'?'guide.html':'vejledning.html');
  const editUrl=slug=>origin+'/demo/?edition=twister-dilemma-'+slug+(language==='en'?'-en':'')+'&lang='+language;
  for(const page of [folder,guide,...samples.map(sample=>folder+sample.slug+'/')]){
   const file=!page||page.endsWith('/')?page+'index.html':page;
   const dom=new JSDOM(await read('stories/dilemmas/'+file),{url:origin+'/stories/dilemmas/'+page});
   try{
    const document=dom.window.document;
    const links=[...document.querySelectorAll('a')],hasLink=href=>assert.ok(links.some(link=>link.href===href),'Navigation retains '+href);
    assert.equal(document.documentElement.lang,language);
    assert.equal(document.querySelector('.language-switch,a[hreflang],[data-guide-language]'),null,'Language selection belongs to the native wiki toolbar');
    for(const link of document.querySelectorAll('nav a,.reader-credit a'))assert.doesNotMatch(link.textContent.trim(),/^(?:English|Dansk)$/);
    for(const link of document.querySelectorAll('a[href*="/demo/"],a[href*="/assembler/"]'))assert.equal(new URL(link.href).searchParams.get('lang'),language);
    if(language==='en')assert.doesNotMatch(document.querySelector('main')?.textContent||'',/Hent redigerbart Twister-projekt|Åbn historien|Ro på/);
    if(page===folder||page===guide){
     hasLink(origin+'/stories/dilemmas/'+guide);
     hasLink(origin+'/demo/?edition=twister&lang='+language);
     const teacherLinks=[...document.querySelectorAll('.masthead nav a')].filter(link=>link.textContent.trim()===(language==='en'?'For teachers':'Til læreren'));
     assert.equal(teacherLinks.length,page===folder?1:0,'The teacher link is shown only when the guide is not already open');
     if(page===folder)assert.equal(teacherLinks[0].href,origin+'/stories/dilemmas/'+guide);
     for(const sample of samples){
      hasLink(origin+'/stories/dilemmas/'+folder+sample.slug+'/');
      if(page===guide)hasLink(editUrl(sample.slug));
     }
    }else{
     const slug=page.slice(folder.length,-1);
     hasLink(origin+'/stories/dilemmas/'+folder);
     hasLink(editUrl(slug));
     hasLink(origin+'/stories/dilemmas/'+guide+'#'+slug);
    }
   }finally{dom.window.close();}
  }
 }
});

for(const sample of samples)test(sample.slug+': the English public reader renders discussion prompts, alternative outcomes and imports in English',domOptions,async()=>{
 const html=await read('stories/dilemmas/en/'+sample.slug+'/index.html'),project=payload(html),errors=[];
 const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error.message));
 const dom=new JSDOM(html,{url:'https://forge.test/stories/dilemmas/en/'+sample.slug+'/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(window){window.scrollTo=()=>{};}});
 try{
  const document=dom.window.document,session=reader.createSession(project);
  const buttons=()=>[...document.querySelectorAll('#story .choices .choice')];
  const heading=()=>document.querySelector('#story h1').textContent;
  const checkScene=()=>{
   assert.equal(heading(),session.scene().name);
   assert.match(document.querySelector('#story .discussion')?.textContent||'',/^Talk together:/);
   assert.deepEqual(buttons().map(button=>(button.getAttribute('aria-label')||'').replace(/^[A-D]\.\s*/,'')),plain(session.choices().map(choice=>choice.label)));
  };
  assert.equal(project.language,'en');assert.equal(project.id,'dilemma-'+sample.slug+'-en');
  assert.equal(document.getElementById('back').textContent,'Back');
  assert.equal(document.getElementById('restart').textContent,'Restart');
  assert.equal(document.querySelector('figcaption').textContent,'One situation. Several paths.');
  assert.equal(buttons().length,4);checkScene();
  while(!session.scene().ending){const choice=session.choices()[0];session.choose(choice.id);buttons()[0].click();checkScene();}
  const firstEnding=heading();
  assert.equal(document.querySelector('.ending').textContent,'Your path ends here.');
  const again=document.querySelector('.try-another');assert.equal(again.textContent,'Try a different choice');
  again.click();session.back();checkScene();
  const alternative=session.choices()[1];session.choose(alternative.id);buttons()[1].click();checkScene();
  assert.notEqual(heading(),firstEnding,'Going back permits a genuinely different ending');
  const imported=interop.parseTwineHtml(html,dom.window.DOMParser);
  assert.deepEqual(plain(imported.warnings),[]);assert.equal(imported.project.language,'en');assert.equal(imported.project.title,project.title);
  assert.deepEqual(mechanics(imported.project),mechanics(project));
  assert.equal(imported.project.passages[0].text,project.passages[0].text);
  assert.equal(imported.project.passages[0].image,project.passages[0].image);
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(errors,[]);
 }finally{dom.window.close();}
});
