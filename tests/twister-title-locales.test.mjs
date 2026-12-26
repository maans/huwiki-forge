import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';

const require=createRequire(import.meta.url);
const {TiddlyWiki}=require('tiddlywiki/boot/boot.js');
const json=async name=>JSON.parse(await readFile(new URL('../'+name,import.meta.url),'utf8'));
const pages=[
 ['Twister · Historieværksted','Twister · Story workshop','Twister · Historieværksted'],
 ['Twister · Bibliotek','Twister · Story library','Twister · Bibliotek'],
 ['Story · Vejledning','Story · Guide','Story · Vejledning'],
 ['Story · Animationer','Story · Animations','Story · Animationer'],
 ['Twister · Twine-eksempler','Twister · Twine examples','Twister · Twine-eksempler']
];

function elements(node,predicate){
 const matches=[];
 if(node.nodeType===1&&!node.isRaw&&predicate(node))matches.push(node);
 for(const child of node.childNodes||[])matches.push(...elements(child,predicate));
 return matches;
}
const hasClass=(node,name)=>node.className.split(/\s+/).includes(name);
function languageSelect(widget){
 if(widget.selectTitle==='$:/language')return widget;
 for(const child of widget.children||[]){const result=languageSelect(child);if(result)return result;}
}

test('native language switching refreshes Twister headings and Open labels without renaming tiddlers or user stories',async()=>{
 const folder=await mkdtemp(path.join(os.tmpdir(),'twister-title-locales-'));
 try{
  const tw=TiddlyWiki();tw.boot.argv=[folder];
  await new Promise(resolve=>tw.boot.boot(resolve));
  const plugin=await json('plugins/story-studio/dist/plugin.json');
  tw.wiki.addTiddler(plugin);
  // The animations link appears once the optional AniMus package is present.
  tw.wiki.addTiddler({title:'$:/plugins/huwiki/musical',text:''});
  tw.wiki.readPluginInfo();
  tw.wiki.registerPluginTiddlers('plugin',[plugin.title]);
  tw.wiki.unpackPluginTiddlers();
  tw.wiki.addTiddlers(await json('editions/shared/libraries.json'));
  tw.wiki.addTiddlers(await json('editions/twister/tiddlers/twine-examples.json'));
  const danish=tw.loadPluginFolder(path.join(path.dirname(require.resolve('tiddlywiki/package.json')),'languages/da-DK'));
  tw.wiki.addTiddler(danish);tw.wiki.readPluginInfo();
  const story={title:'Min egen historie',caption:'An author-owned caption',text:'Et afsnit skrevet af eleven.'};
  tw.wiki.addTiddler(story);
  const titles=[...pages.map(([title])=>title),story.title];
  tw.wiki.addTiddler({title:'$:/StoryList',list:titles});
  tw.wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});
  tw.wiki.addTiddler({title:'$:/config/Tiddlers/TitleLinks',text:'yes'});
  const originalStory=JSON.stringify(tw.wiki.getTiddler(story.title).fields);
  const document=tw.fakeDocument,container=document.createElement('div');
  const view=tw.wiki.makeWidget(tw.wiki.parseText('text/vnd.tiddlywiki',`
<$list filter="[list[$:/StoryList]]">
<section data-test-title=<<currentTiddler>>>{{||$:/core/ui/ViewTemplate/title}}</section>
</$list>
<$let tv-story-list="$:/StoryList" tv-history-list="$:/HistoryList" tv-enable-drag-and-drop="no">
{{$:/core/ui/SideBar/Open}}
</$let>
<div data-test-navigation="twister">{{$:/plugins/huwiki/story-studio/sidebar}}</div>`),{document});
  view.render(container,null);
  const menu=document.createElement('div');
  const dropdown=tw.wiki.makeWidget(tw.wiki.parseTiddler('$:/snippets/minilanguageswitcher'),{document});
  dropdown.render(menu,null);
  const select=languageSelect(dropdown);
  assert.ok(select,'The test uses TiddlyWiki’s actual language selector');
  for(const [language,column] of [['en-GB',1],['da-DK',2],['en-GB',1]]){
   select.getSelectDomNode().value='$:/languages/'+language;
   select.handleChangeEvent({});
   await new Promise(resolve=>setImmediate(resolve));
   view.refresh({'$:/language':{modified:true}});
   assert.equal(tw.wiki.getTiddlerText('$:/language'),'$:/languages/'+language);
   const expected=[...pages.map(page=>page[column]),story.title];
   const headings=elements(container,node=>node.tagName==='h2'&&hasClass(node,'tc-title'));
   assert.deepEqual(headings.map(node=>node.textContent.trim()),expected,language+' native title cascade');
   const [open]=elements(container,node=>hasClass(node,'tc-sidebar-tab-open'));
   assert.ok(open,'The actual Open sidebar is rendered');
   const links=elements(open,node=>node.tagName==='a');
   assert.deepEqual(links.map(node=>node.textContent.trim()),expected,language+' Open labels');
   assert.deepEqual(links.map(node=>decodeURIComponent(node.getAttribute('href').slice(1))),titles,language+' Open link targets');
   const [navigation]=elements(container,node=>node.getAttribute('data-test-navigation')==='twister');
   const navigationLinks=elements(navigation,node=>node.tagName==='a');
   assert.deepEqual(navigationLinks.map(node=>node.textContent.trim()),
    [...expected.slice(0,4),language==='da-DK'?'Twine-eksempler':'Twine examples'],language+' Twister navigation labels');
   assert.deepEqual(navigationLinks.map(node=>decodeURIComponent(node.getAttribute('href').slice(1))),
    pages.map(([title])=>title),language+' Twister navigation targets');
   for(const title of titles){
    const [frame]=elements(container,node=>node.getAttribute('data-test-title')===title);
    assert.ok(elements(frame,node=>node.tagName==='a'&&decodeURIComponent(node.getAttribute('href')||'')==='#'+title).length,
     language+' title link still points to '+title);
    assert.equal(tw.wiki.getTiddler(title).fields.title,title);
   }
   assert.deepEqual(tw.wiki.getTiddlerList('$:/StoryList'),titles,'Language changes preserve the open tiddlers');
   assert.equal(JSON.stringify(tw.wiki.getTiddler(story.title).fields),originalStory,'User-authored story data is unchanged');
   for(const [canonical,english] of pages)assert.equal(tw.wiki.getTiddler(english),undefined,'No translated duplicate of '+canonical);
  }
 }finally{await rm(folder,{recursive:true,force:true});}
});
