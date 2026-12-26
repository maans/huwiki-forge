import vm from 'node:vm';
import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {assembleHtml, loadEdition} from '../assembler/assemble.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const base='$:/plugins/huwiki/story-studio/';
const info={title:'$:/plugins/huwiki/story-studio',name:'Twister · Story Studio',description:'Write, map, play and publish branching stories; read classroom dilemmas and import or export Twine and Twee.',version:'0.6.1',author:'TiddlyWiki Forge',license:'Mixed: see LICENSE and adapter provenance','plugin-type':'plugin',type:'application/json','core-version':'>=5.4.1',dependents:'$:/plugins/flibbles/vis-network $:/plugins/huwiki/site-publisher'};
const storyModel={};
vm.runInNewContext(await readFile(path.join(root,'plugins/story-studio/src/model.js'),'utf8'),{exports:storyModel});
const tiddlers={};
for(const name of ['model','interop','reader','publisher','preview','library','library-ui','editor']) tiddlers[base+name+'.js']={title:base+name+'.js',type:'application/javascript','module-type':name==='editor'?'widget':'library',text:await readFile(path.join(root,'plugins/story-studio/src/'+name+'.js'),'utf8')};
const {validateCatalog,examples}=await import('./update-story-library.mjs');
const catalogText=await readFile(path.join(root,'plugins/story-studio/data/library-catalog.json'),'utf8');
validateCatalog(JSON.parse(catalogText));
tiddlers[base+'library/catalog']={title:base+'library/catalog',type:'application/json',text:catalogText};
// Classroom artwork is already published by Forge. The library links to those
// files so the plugin does not carry every picture twice (Danish and English).
// Standalone readers and story.json keep their embedded, offline artwork.
const artworkUrls=new Map();
for(const folder of ['stories/dilemmas/assets/','stories/filosofi/assets/']) for(const file of (await readdir(path.join(root,folder))).filter(name=>name.endsWith('.webp'))) {
 artworkUrls.set('data:image/webp;base64,'+(await readFile(path.join(root,folder,file))).toString('base64'),'https://forge.xn--mns-ula.dk/'+folder+file);
}
const linkArtwork=text=>text.replace(/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/g,data=>{
 const url=artworkUrls.get(data);
 if(!url)throw Error('Library artwork has no matching published file. Rebuild the classroom stories first.');
 return url;
});
for(const id of ['quack','couloirs']) tiddlers[base+'library/examples/'+id]={title:base+'library/examples/'+id,type:'application/json',text:await readFile(path.join(root,'editions/twister-'+id+'/tiddlers/story.json'),'utf8')};
for(const id of ['returneringen','vennen','ulykken','robin-hood','doedshjaelp','vagten','dommeren','laegen','redningsbaaden','pillen']) for(const language of ['da','en']) {
 const key='dilemma-'+id+(language==='en'?'-en':'');
 tiddlers[base+'library/examples/'+key]={title:base+'library/examples/'+key,type:'application/json',text:linkArtwork(await readFile(path.join(root,'stories/dilemmas/'+(language==='en'?'en/':'')+id+'/story.json'),'utf8'))};
}
// The philosophy readers carry their editable native project in the standard export.
for(const entry of examples.filter(item => item.example?.startsWith('filosofi-'))) {
 const page = await readFile(path.join(root, new URL(entry.url).pathname, 'index.html'), 'utf8');
 const project = JSON.parse(page.match(/id="forge-story-data">([^<]+)<\/script>/)[1]);
 const title = base+'library/examples/'+entry.example;
 tiddlers[title] = {title,type:'application/json',text:linkArtwork(JSON.stringify(storyModel.toTiddlers(project)))};
}
for(const file of ['tbc.html','chapbook-variables.twee','mad-wizard.html']){
 const id=file.split('.')[0];
 const title=base+'library/files/'+id;
 tiddlers[title]={title,type:'text/plain',filename:file,text:await readFile(path.join(root,'fixtures/twine-library',file),'utf8')};
}
// Adapt a verified compiler inside Twister's own module. No source plugin is
// edited or overridden, and its UI startup registration is never copied.
const siteSourcePath='plugins/site-publisher/src/publisher.js';
const siteSource=await readFile(path.join(root,siteSourcePath),'utf8');
const siteHash='621cdf868098c63526982a63d22dca3aed2a72fa572ab6d9dcc5c2f1542b3a75';
if(createHash('sha256').update(siteSource).digest('hex')!==siteHash)throw Error('SitePublisher source changed. Review Twister adapter compatibility before rebuilding; do not modify SitePublisher for Twister.');
const startupOffset=siteSource.lastIndexOf('exports.startup=function(){');
if(startupOffset<0)throw Error('Verified SitePublisher startup boundary is missing.');
const siteBody=siteSource.slice(0,startupOffset)
 .replace('title: $:/plugins/huwiki/site-publisher/startup.js','title: '+base+'site-adapter.js')
 .replace('module-type: startup','module-type: library')
 .replace('exports.name="huwiki-sitepublisher";\nexports.platforms=["browser"];\nexports.after=["startup"];\nexports.synchronous=true;\n','');
const siteApi=await readFile(path.join(root,'plugins/story-studio/src/site-adapter-api.js'),'utf8');
const siteAdapter='/* Twister-local adapter, derived from unchanged '+siteSourcePath+'; SHA-256 '+siteHash+'. */\n(function($tw){\n'+siteBody+'\n'+siteApi+'\n})();\n})(Object.create($tw));\n';
tiddlers[base+'site-adapter.js']={title:base+'site-adapter.js',type:'application/javascript','module-type':'library',text:siteAdapter};
tiddlers[base+'adapters/site-source']={title:base+'adapters/site-source',type:'application/json',text:JSON.stringify({path:siteSourcePath,version:'0.1.19-test.2',sha256:siteHash,adapter:base+'site-adapter.js',description:'Build-time derivative in a separate module; original SitePublisher files and startup are unchanged. Retains the source component’s authorship and applicable terms.'})};
tiddlers[base+'styles']={title:base+'styles',type:'text/vnd.tiddlywiki',tags:'$:/tags/Stylesheet',text:await readFile(path.join(root,'plugins/story-studio/src/styles.css'),'utf8')+'\n'+await readFile(path.join(root,'plugins/story-studio/src/library.css'),'utf8')};
tiddlers[base+'reader.css']={title:base+'reader.css',type:'text/plain',text:await readFile(path.join(root,'plugins/story-studio/src/reader.css'),'utf8')};
const examplesLink='<$list filter="[title[Twister · Twine-eksempler]!is[missing]]" variable="exampleGallery">\n<div class="twister-example-link">\n<%if [{$:/language}prefix[$:/languages/da]] %>\n<$link to=<<exampleGallery>>>Twine-eksempler</$link>\n<%else%>\n<$link to=<<exampleGallery>>>Twine examples</$link>\n<%endif%>\n</div>\n</$list>';
// Match Forge's existing native title cascade; canonical names remain link targets.
const shellNames={
 'Twister · Historieværksted':'Twister · Story workshop',
 'Twister · Bibliotek':'Twister · Story library',
 'Story · Vejledning':'Story · Guide',
 'Story · Animationer':'Story · Animations'
};
const localizedLink=title=>`<$tiddler tiddler="${title}"><$let displayField={{{ [{$:/language}prefix[$:/languages/da]then[huwiki-title-da]else[huwiki-title-en]] }}}><$link><$view field=<<displayField>> format="text"><$view field="title" format="text"/></$view></$link></$let></$tiddler>`;
tiddlers['Twister · Historieværksted']={title:'Twister · Historieværksted',type:'text/vnd.tiddlywiki',text:'<$forge-story-studio home="yes"/>'};
tiddlers['Twister · Bibliotek']={title:'Twister · Bibliotek',type:'text/vnd.tiddlywiki',text:'<$forge-story-studio library="yes"/>'};
tiddlers[base+'sidebar']={title:base+'sidebar',type:'text/vnd.tiddlywiki',tags:'$:/tags/SideBar',caption:'Twister',text:Object.keys(shellNames).map(title=>title==='Story · Animationer'?'<%if [[$:/plugins/huwiki/musical]!is[missing]] %>\n'+localizedLink(title)+'\n<%endif%>':localizedLink(title)).join('\n\n')+'\n\n'+examplesLink};
tiddlers['Story · Animationer']={title:'Story · Animationer',type:'text/vnd.tiddlywiki',text:'! AniMus\n\n<%if [[$:/plugins/huwiki/musical]is[missing]] %>\n<%if [{$:/language}prefix[$:/languages/da]] %>\nAnimationer kræver AniMus. Tilføj det fra pluginbiblioteket i [[kontrolpanelet|$:/ControlPanel]].\n<%else%>\nAnimations need AniMus. Add it from the plugin library in the [[control panel|$:/ControlPanel]].\n<%endif%>\n<%else%>\n<$animus-new-project/>\n<%endif%>\n\n<$list filter="[all[tiddlers+shadows]tag[AniMusProjects]sort[title]]"><$link/><br/></$list>\n\n'+localizedLink('Twister · Historieværksted')};
tiddlers['Story · Vejledning']={title:'Story · Vejledning',type:'text/vnd.tiddlywiki',text:`<$list filter="[{$:/language}prefix[$:/languages/da]]" variable="locale">\n\n! Fra idé til læser\n\n# Vælg **Skriv en historie**, skriv en titel, og begynd i den første scene.\n# Skriv tekst og tilføj valg med en tekst og en destinationsscene. Under **Flere muligheder → Historieindstillinger** kan du oprette værdier som en nøgle eller et antal point.\n# Brug **Skriv → Historiekort** til at se forløbet. Træk scenerne, og klik på en scene for at åbne den.\n# Vælg **Prøv**, og afprøv dine valg. Tilbage gendanner også historiens værdier.\n# Vælg **Del** → **Se læserudgaven** for at åbne historien direkte i browseren. Vælg **Fuld skærm** for at skjule værkstedet. **Hent HTML-fil** gemmer en kopi, og **Flere formater** viser de øvrige eksportmuligheder. Forfatternoter følger med i projekt-JSON og den redigerbare wiki; læserudgaven indeholder historiens scener.\n# Brug **Flere muligheder → Gem wiki** for at gemme dit skriveprojekt som en redigerbar HTML-fil.\n\n!! Billeder, præsentationer og animationer\n\nEn scene kan have et indlejret billede eller indhold fra wikien. Vælg en Slideshow-præsentation under scenens indhold. AniMus-animationer kan også bruges, når AniMus er tilføjet fra pluginbiblioteket. Åbn originalen for at redigere den. Ved udgivelse samler Slideshow eller SitePublisher indholdet i læserfilen. Eksterne musik-soundfonts kræver fortsat netadgang; egne indlejrede optagelser følger med.\n\n!! Udveksling\n\nImporter Twee, Twine HTML, en udgivet Twister-historie eller projekt-JSON. Twine HTML bevarer den originale afspiller. Twee-historier bruger det angivne format; de indbyggede formater fremgår under udgivelse. Native historier kan eksporteres som SugarCube-kompatibel Twee og HTML. En avanceret importeret historie redigeres i sit oprindelige sprog.\n\n!! Tekst\n\nSkriv almindelige afsnit. Brug to stjerner omkring fed tekst, en stjerne omkring kursiv og # foran en overskrift. Tilføj historiens valg i valgfeltet.\n\n</$list>\n<$list filter="[{$:/language}!prefix[$:/languages/da]]" variable="locale">\n\n! From idea to reader\n\n# Choose **Write a story**, enter a title, and start writing the first scene.\n# Add choices with a label and a destination. Under **More options → Story settings**, create values such as a key or a score.\n# Use **Write → Story map** to inspect the branches. Drag scenes and click one to edit it.\n# Choose **Try** to try your choices. Back restores the previous variables as well.\n# Choose **Share** → **View reader edition** to open the story directly in the browser. Choose **Full screen** to hide the editor. **Download HTML file** saves a copy, and **More formats** shows the other export options. Author notes remain in project JSON and the editable wiki; the reader receives story scenes.\n# Use **More options → Save wiki** to keep your writing project as an editable HTML file.\n\n!! Pictures, slides and animation\n\nA scene can contain an embedded picture or wiki content. Select a Slideshow deck in the scene editor, then open its original to edit it. AniMus animations also work once AniMus is added from the plugin library. Slideshow or SitePublisher packages that content into the reader file. External music soundfonts still require a network connection; embedded recordings travel with the story.\n\n!! Exchange\n\nImport Twee, Twine HTML, published Twister stories or project JSON. Twine HTML keeps its original runtime. Twee stories use the named format and version. Native stories can be exported as SugarCube-compatible Twee and HTML. Advanced imported stories remain editable in their original language.\n\n!! Text\n\nWrite ordinary paragraphs. Use two stars around bold text, one around emphasis, and # before a heading. Add story choices using the choice form.\n\n</$list>`};
for(const [title,english] of Object.entries(shellNames))Object.assign(tiddlers[title],{
 'forge-display-name':english,'huwiki-title-da':title,'huwiki-title-en':english
});
tiddlers[base+'LICENSE']={title:base+'LICENSE',type:'text/plain',text:await readFile(path.join(root,'plugins/story-studio/LICENSE'),'utf8')};
// Story Studio carries the writing tools and the Danish classroom stories. The
// Twine catalogue and the English stories are separate packages, so an update
// of Story Studio never makes a small wiki large.
const catalog=JSON.parse(catalogText),library=base+'library/';
const packages={
 'story-studio':{info,tiddlers:{}},
 'story-library':{info:{title:'$:/plugins/huwiki/story-library',name:'Twister · Historiekatalog',description:'Search more than 3,400 Twine stories on IFDB and import licensed examples. Adds to the Twister story library.'},tiddlers:{}},
 'story-english':{info:{title:'$:/plugins/huwiki/story-english',name:'Twister · Engelske klassehistorier',description:'The fourteen classroom stories in English. Adds to the Twister story library.'},tiddlers:{}}
};
const owner=title=>!title.startsWith(library)||/\/examples\/(?:dilemma|filosofi)-(?!.*-en$)/.test(title)?'story-studio':title.endsWith('-en')?'story-english':'story-library';
for(const [title,tiddler] of Object.entries(tiddlers))if(title!==library+'catalog')packages[owner(title)].tiddlers[title]=tiddler;
const entryOwner=entry=>/^(?:dilemma|filosofi)-/.test(entry.example||'')?owner(library+'examples/'+entry.example):'story-library';
for(const [id,pack] of Object.entries(packages)) {
 const title=library+'catalog'+(id==='story-studio'?'':'/'+id),entries=catalog.entries.filter(entry=>entryOwner(entry)===id);
 pack.tiddlers[title]={title,type:'application/json',text:JSON.stringify({...catalog,count:entries.filter(entry=>entry.source==='ifdb').length,entries})};
 if(id!=='story-studio')pack.info={...pack.info,version:'0.1.0',author:'TiddlyWiki Forge',license:'See the license of each story','plugin-type':'plugin',type:'application/json','core-version':'>=5.4.1',dependents:info.title};
}
packages['story-studio'].tiddlers[library+'scope']={title:library+'scope',type:'text/plain',text:'classroom'};
for(const [id,pack] of Object.entries(packages)) {
 const plugin=JSON.stringify({...pack.info,text:JSON.stringify({tiddlers:pack.tiddlers})},null,2)+'\n';
 const dest=path.join(root,'plugins',id,'dist/plugin.json');
 await mkdir(path.dirname(dest),{recursive:true});
 if(process.argv.includes('--check')){if(await readFile(dest,'utf8')!==plugin)throw Error('Stale package: '+id);}else await writeFile(dest,plugin);
}
if(process.argv.includes('--html')){
 const {tiddlers:rows}=await loadEdition('https://forge.local/editions/twister/manifest.json',async url=>{try{const data=await readFile(path.join(root,new URL(url).pathname),'utf8');return{ok:true,json:async()=>JSON.parse(data)};}catch(_){return{ok:false,status:404};}});
 const core=await readFile(path.join(root,'core/empty.html'),'utf8');
 for(const [code,language] of [['da','da-DK'],['en','en-GB']]){
  const localized=rows.filter(t=>t.title!=='$:/language').concat({title:'$:/language',text:'$:/languages/'+language});
  await mkdir(path.join(root,'previews/twister'),{recursive:true});
  await writeFile(path.join(root,'previews/twister/'+code+'.html'),assembleHtml(core,localized));
 }
}
console.log('Story Studio '+info.version+' · '+Object.keys(tiddlers).length+' tiddlers');

