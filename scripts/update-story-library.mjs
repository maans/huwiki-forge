/** Refresh the offline Twister catalogue from IFDB. No runtime proxy or keys. */
import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const destination=path.join(root,'plugins/story-studio/data/library-catalog.json');
export const query='system:Twine';
export const examples=[
 ...[
  ['returneringen','De ekstra 5.000 kroner','The Extra 5,000 Kroner'],
  ['vennen','Min ven søger jobbet','My Friend Wants the Job'],
  ['ulykken','På vej til ulykken','On the Way to the Accident'],
  ['robin-hood','Robin Hood – pengenes pris','Robin Hood – The Price of a Gift'],
  ["doedshjaelp", "Et ønske, et ansvar", "A Wish, a Responsibility"],
  ["vagten", "Under vagtens tvang", "Under the Guard’s Coercion"],
  ["dommeren", "Dommen og datteren", "The Verdict and the Daughter"],
  ["laegen", "Den sjette patient", "The Sixth Patient"],
  ["redningsbaaden", "Hvem bliver i båden?", "Who Stays in the Boat?"],
  ["pillen", "Den sidste pille", "The Last Pill"]
 ].flatMap(([slug,danish,english])=>['da','en'].map(language=>{
  const id='dilemma-'+slug+(language==='en'?'-en':'');
  return {id:'example:'+id,source:'example',example:id,title:language==='da'?danish:english,author:'TiddlyWiki Forge',url:'https://forge.xn--mns-ula.dk/stories/dilemmas/'+(language==='en'?'en/':'')+slug+'/',sourceUrl:'https://www.kristeligt-dagblad.dk/religion/10-moralske-dilemmaer-der-udfordrer-din-samvittighed',system:'Forge',language,license:language==='da'?'MIT (ny tekst og forgreninger)':'MIT (new text and branching)',licenseUrl:'https://forge.xn--mns-ula.dk/stories/dilemmas/LICENSE.txt'};
 })),
 ...[
  ['hulen','Platons hulelignelse','Plato’s Cave'],
  ['ringen','Gyges’ ring','The Ring of Gyges'],
  ['skibet','Theseus’ skib','The Ship of Theseus'],
  ['kaploebet','Achilleus og skildpadden','Achilles and the Tortoise']
 ].flatMap(([slug,danish,english])=>['da','en'].map(language=>{
  const id='filosofi-'+slug+(language==='en'?'-en':'');
  return {id:'example:'+id,source:'example',example:id,title:language==='da'?danish:english,author:'TiddlyWiki Forge',url:'https://forge.xn--mns-ula.dk/stories/filosofi/'+(language==='en'?'en/':'')+slug+'/',system:'Forge',language,license:language==='da'?'MIT (ny tekst og forgreninger)':'MIT (new text and branching)'};
 })),
 {id:'example:quack',source:'example',example:'quack',title:'Quack of Duckness',author:'Leon Arnott',url:'https://twine2.neocities.org/Quack_of_Duckness.html',system:'Harlowe 3.2.2',published:'2020-08-22',language:'en',license:'Public domain (story); Zlib (Harlowe)',licenseUrl:'https://twine2.neocities.org/#introduction_example-stories',edition:'twister-quack'},
 {id:'example:couloirs',source:'example',example:'couloirs',title:'Histoire de couloirs',author:'lightlogic',url:'https://lightlogic.github.io/twine-stories/HistoiresCouloirs/',system:'SugarCube 2.37.3',published:'2026-09-27',language:'fr',license:'CC0 (story); BSD-2-Clause (SugarCube)',licenseUrl:'https://github.com/lightlogic/twine-stories/blob/9a1820c1030a322924d144225b48ba9969d307c2/LICENSE',adaptation:'text',edition:'twister-couloirs'},
 {id:'example:tbc',source:'example',example:'tbc',title:'The Basics of TBC',author:'Leon Arnott',url:'https://twine2.neocities.org/The_Basics_of_TBC',sourceUrl:'https://twine2.neocities.org/The_Basics_of_TBC.html',system:'Harlowe 3.2.2',language:'en',license:'Public domain (story); Zlib (Harlowe)',licenseUrl:'https://twine2.neocities.org/#introduction_example-stories'},
 {id:'example:chapbook-variables',source:'example',example:'chapbook-variables',title:'Setting and Showing Variables in Chapbook',author:'Twine Cookbook contributors',url:'https://twinery.org/cookbook/settingandshowing/chapbook/chapbook_settingandshowing.html',sourceUrl:'https://github.com/iftechfoundation/twine-cookbook/tree/master/pages/settingandshowing/chapbook',system:'Chapbook 2.3.1',language:'en',license:'CC BY-SA 4.0 (example); MIT (Chapbook)',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',rights:'same-license',adaptation:'chapbook'},
 {id:'example:mad-wizard',source:'example',ifdbId:'ifdb:c6s5q0znqj68xwi',example:'mad-wizard',title:'Keep of the Mad Wizard',author:'Felix Pleșoianu',url:'https://notimetoplay.itch.io/keep-of-the-mad-wizard',sourceUrl:'https://notimetoplay.org/games/mad-wizard/mad-wizard-20190410.zip',system:'SugarCube 2.24.0',language:'en',license:'Artistic-2.0 (story); OFL-1.1 (NovaCut); BSD-2-Clause (SugarCube)',licenseUrl:'https://opensource.org/license/artistic-2-0',adaptation:'itch'},
 {id:'example:one-king',source:'example',ifdbId:'ifdb:jephaktzt5svmav1',title:'One King to Loot them All',author:'Onno Brouwer',url:'https://www.springthing.net/2024/play_online/OneKingToLootThemAll/one-king-twine.html',sourceUrl:'https://ifarchive.org/indexes/if-archive/games/source/twine/#one-king-twine.zip',system:'SugarCube 2.36.1',language:'en',license:'CC BY-NC-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-nc-sa/4.0/',rights:'noncommercial'},
 {id:'example:spectrap',source:'example',ifdbId:'ifdb:29ku1042cky7ri9d',title:'The Spectrap',author:'Alex Ball',url:'https://alexball.me.uk/if/spectrap/',sourceUrl:'https://github.com/alex-ball/if-twee/blob/master/spectrap.tw',system:'Harlowe 1.2.2',language:'en',license:'CC BY-NC-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-nc-sa/4.0/',rights:'noncommercial'}
];
function finite(value){return typeof value==='number'&&Number.isFinite(value);}
export function normalizeGame(game){
 if(!game||typeof game.tuid!=='string'||!/^[a-z0-9]{1,64}$/i.test(game.tuid)||typeof game.title!=='string'||!game.title.trim())throw Error('Invalid IFDB game entry');
 const row={id:'ifdb:'+game.tuid,source:'ifdb',title:game.title.trim(),author:String(game.author||''),url:'https://ifdb.org/viewgame?id='+game.tuid,system:String(game.devsys||'Twine'),published:String(game.published?.machine||'')};
 if(finite(game.averageRating)&&game.averageRating>=0&&game.averageRating<=5)row.rating=game.averageRating;
 if(finite(game.numRatings)&&game.numRatings>=0)row.ratingCount=Math.floor(game.numRatings);
 if(finite(game.playTimeInMinutes)&&game.playTimeInMinutes>0)row.minutes=game.playTimeInMinutes;
 return row;
}
export function validateCatalog(catalog){
 if(catalog?.schema!=='forge-story-library-1'||!/^\d{4}-\d{2}-\d{2}$/.test(catalog.updated)||!Array.isArray(catalog.entries))throw Error('Invalid story library snapshot');
 const ids=new Set();
 for(const row of catalog.entries){
  if(!['ifdb','example'].includes(row.source)||!row.id||ids.has(row.id)||typeof row.title!=='string'||!row.title||!/^https:\/\//.test(row.url))throw Error('Invalid or duplicate catalogue entry: '+row.id);
  ids.add(row.id);
 }
 const rows=catalog.entries.filter(row=>row.source==='ifdb');
 if(catalog.count!==rows.length||!rows.length)throw Error('IFDB catalogue count does not match');
 const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
 if(catalog.sha256!==hash)throw Error('IFDB catalogue checksum does not match');
 if(JSON.stringify(catalog.entries.filter(row=>row.source==='example'))!==JSON.stringify(examples))throw Error('The bundled import examples are stale');
 return catalog;
}
export async function fetchCatalog(fetcher=fetch,{delay=1000,maxPages=200,now=new Date()}={}){
 const entries=[],seen=new Set(),pageFingerprints=new Set();
 let completed=false,pages=0;
 for(let page=1;page<=maxPages;page++){
  const url=new URL('https://ifdb.org/search');
  url.searchParams.set('json','');url.searchParams.set('game','');url.searchParams.set('searchfor',query);url.searchParams.set('sortby','ttl');url.searchParams.set('pg',String(page));
  const response=await fetcher(url.href,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('IFDB page '+page+' returned HTTP '+response.status+'; existing snapshot is unchanged');
  const data=await response.json();
  if(!data||!Array.isArray(data.games))throw Error('IFDB page '+page+' did not contain a games array');
  pages++;
  if(!data.games.length){completed=true;break;}
  const fingerprint=data.games.map(game=>game.tuid).join(',');
  if(pageFingerprints.has(fingerprint))throw Error('IFDB repeated a page; refusing to publish an incomplete snapshot');
  pageFingerprints.add(fingerprint);
  for(const game of data.games){const row=normalizeGame(game);if(!seen.has(row.id)){seen.add(row.id);entries.push(row);}}
  console.log('IFDB page '+page+': '+data.games.length+' entries ('+entries.length+' unique)');
  // IFDB removes flagged games after pagination: a short page is not the end.
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
 }
 if(!completed)throw Error('IFDB page limit reached; existing snapshot is unchanged');
 const catalog={schema:'forge-story-library-1',updated:now.toISOString().slice(0,10),source:{name:'IFDB',url:'https://ifdb.org/',query,api:'https://ifdb.org/api/search',license:'CC BY 3.0 US',licenseUrl:'https://creativecommons.org/licenses/by/3.0/us/',attribution:'IFDB contributors',implementation:'https://github.com/iftechfoundation/ifdb/blob/273a4d9cbba30aba5e388bb5af61cd1a9e89aae6/www/search'},count:entries.length,pages,sha256:createHash('sha256').update(JSON.stringify(entries)).digest('hex'),entries:[...examples,...entries]};
 return validateCatalog(catalog);
}
async function main(){
 if(process.argv.includes('--fetch')){
  const catalog=await fetchCatalog();
  let previous;try{previous=JSON.parse(await readFile(destination,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  if(previous?.count&&catalog.count<previous.count*0.8)throw Error('IFDB catalogue unexpectedly shrank by over 20%; review before replacing it');
  await mkdir(path.dirname(destination),{recursive:true});
  await writeFile(destination+'.tmp',JSON.stringify(catalog,null,2)+'\n');
  await rename(destination+'.tmp',destination);
  console.log('Saved '+catalog.count+' IFDB entries and '+examples.length+' import examples, '+catalog.updated);
 }else{
  const catalog=validateCatalog(JSON.parse(await readFile(destination,'utf8')));
  console.log('Story library snapshot verified: '+catalog.count+' IFDB entries, '+catalog.updated);
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await main();
