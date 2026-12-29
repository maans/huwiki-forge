/* On-demand Edition demo: exactly the same default composition as Assembler,
 * without requiring a download or maintaining duplicate generated HTML files.
 * The generated TiddlyWiki remains editable and can be saved with its native saver.
 */
import {assembleHtml,loadOfficialCore} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki,resolveEditionId} from '../assembler/compose.mjs?v=repertoire-016-abcms-backing';
import {initialDemoLanguage,createDemoBanner} from './i18n.mjs?v=20261226-drive3';
import {createDriveSaver} from '../assembler/drive-demo.mjs?v=20261226-demo';

const params=new URL(location.href).searchParams;
const $=id=>document.getElementById(id);
const banner=createDemoBanner({document,location,history,language:initialDemoLanguage(location.href,navigator)});
const iframe=$('wiki');

// Always obtain a fresh Edition recipe when opening a public demo. A previously
// cached manifest can otherwise reintroduce plugins removed from Forge main.
// Keep bulky media cacheable while refreshing small edition layout fixes.
// Everything else is checked with the server: unchanged files are not sent again.
let everythingAgain=false;
const fetchFreshEditionManifest=(resource,options)=>{
 const url=new URL(resource,location.href);
 const isEditionManifest=/\/editions\/[^/]+\/manifest\.json$/.test(url.pathname);
 const isPluginRegistry=/\/library\/plugins\/registry\.json$/.test(url.pathname);
 const isEditionCatalog=/\/catalog\/editions\.json$/.test(url.pathname);
 const isAssemblerLocale=/\/catalog\/assembler-i18n\.json$/.test(url.pathname);
 const isAniMusVideoExportPlugin=/\/plugins\/animus-video-export\/dist\/plugin\.json$/.test(url.pathname);
 const isTurnAroundVideoExport=/\/editions\/turn-around\/tiddlers\/video-export\.json$/.test(url.pathname);
 const isAniMusAudioPlugin=/\/plugins\/musical\/dist\/plugin\.json$/.test(url.pathname);
 const isMuseScoreImporter=/\/plugins\/musescore-import\/dist\/plugin\.json$/.test(url.pathname);
 const isDuoHome=/\/editions\/akustisk-elektrisk-repertoire\/tiddlers\/config\.json$/.test(url.pathname);
 const isAbcAudioPlugin=/\/plugins\/abc\/dist\/plugin\.json$/.test(url.pathname);
 // Keep the registry and Repertoire package on the same release (beta updates frequently).
 const isMusicPackage=/\/(?:plugins\/music\/dist\/plugin|editions\/music\/tiddlers\/config|editions\/shared\/jingle)\.json$/.test(url.pathname);
 const isRepertoirePlugin=/\/plugins\/repertoire\/dist\/plugin\.json$/.test(url.pathname);
 const isAniMusScriptExample=/\/plugins\/animus-example-fyrtoejet\/dist\/plugin\.json$/.test(url.pathname);
 const isAniMusCaptionPlugin=/\/plugins\/animus-caption-i18n\/dist\/plugin\.json$/.test(url.pathname);
 const isTurnAroundCaptions=/\/editions\/turn-around\/tiddlers\/captions-da\.json$/.test(url.pathname);
 const isTurnAroundLayoutFix=/\/editions\/turn-around\/tiddlers\/layout-fix\.json$/.test(url.pathname);
 const isGraphStudioPlugin=/\/plugins\/graph-studio\/dist\/plugin\.json$/.test(url.pathname);
 const isGraphEditionTiddlers=/\/editions\/graph\/tiddlers\/(?:seed|config)\.json$/.test(url.pathname);
 const isCutoutEditorPlugin=/\/plugins\/cutout\/dist\/plugin\.json$/.test(url.pathname);
 // The registry and the two Twister packages are fetched from the same release.
 const isTwisterPlugin=/\/plugins\/story-[a-z]+\/dist\/plugin\.json$/.test(url.pathname);
 const isTwisterSeed=/\/editions\/twister\/tiddlers\/seed\.json$/.test(url.pathname);
 const isSitePublisherPlugin=/\/plugins\/site-publisher\/dist\/plugin\.json$/.test(url.pathname);
 if(url.origin===location.origin&&(everythingAgain||isEditionManifest||isPluginRegistry||isEditionCatalog||isAssemblerLocale||isAniMusVideoExportPlugin||isTurnAroundVideoExport||isAniMusAudioPlugin||isMuseScoreImporter||isDuoHome||isMusicPackage||isAbcAudioPlugin||isRepertoirePlugin||isSitePublisherPlugin||isAniMusScriptExample||isCutoutEditorPlugin||isTurnAroundLayoutFix||isAniMusCaptionPlugin||isTurnAroundCaptions||isGraphEditionTiddlers||isGraphStudioPlugin||isTwisterPlugin||isTwisterSeed)){
  url.searchParams.set('_forge_demo',String(Date.now()));
  return fetch(url.href,{...options,cache:'no-store'});
 }
 return fetch(resource,url.origin===location.origin?{...options,cache:'no-cache'}:options);
};

let blobUrl;
let currentEdition=null;
createDriveSaver({window,button:$('drive'),getWiki:()=>iframe.contentWindow?.$tw?.wiki,getEdition:()=>currentEdition,getLanguage:()=>banner.language,onState:banner.setDrive});
window.addEventListener('message',event=>{
 if(event.source!==iframe.contentWindow||event.origin!==location.origin)return;
 const data=event.data;
 if(data?.type==='forge-animus-fullscreen'&&typeof data.active==='boolean')iframe.classList.toggle('forge-animation-expanded',data.active);
});
function onWikiLoad(){
 iframe.classList.remove('forge-animation-expanded');
 banner.setState('ready');
 iframe.style.display='block';
 // This frame is our own same-origin assembled wiki. If a reader navigates it
 // elsewhere, leave that page alone and stop observing the previous wiki.
 try{banner.attachWiki(iframe.contentWindow?.$tw?.wiki);}
 catch(_){banner.detachWiki();}
}
async function start(){
 try{await build();}
 catch(error){
  // Just after a release, some files can still be the previous ones. Fetch all
  // of them once more, past every cache, before giving up.
  if(everythingAgain||!/version mismatch/.test(error?.message||''))throw error;
  everythingAgain=true;await build();
 }
}
async function build(){
 let editionId=params.get('edition')||'';
 // Fetch the same catalog and compose with the same defaults as Assembler:
 // no extra packages, materials, theme override or user-provided title.
 const choices=await loadChoices(new URL('../assembler/',location.href).href,fetchFreshEditionManifest);
 editionId=resolveEditionId(choices,editionId);
 const edition=choices.editions.find(e=>e.id===editionId);
 if(!edition)throw Error(banner.language==='da'?'Ukendt Edition. Vælg en Edition på Forge-forsiden.':'Unknown Edition. Choose an Edition on the Forge homepage.');
 banner.setEdition(edition);
 currentEdition=edition;
 const [core,assembled]=await Promise.all([
  loadOfficialCore(location.href),
  composeWiki({choices,editionId,language:({da:'da-DK',en:'en-GB',fr:'fr-FR'})[banner.language]},fetchFreshEditionManifest)
 ]);
 if(assembled.manifest.id!==editionId)throw Error('Unexpected Edition build');
 const html=assembleHtml(core.html,assembled.tiddlers);
 blobUrl=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
 iframe.addEventListener('load',onWikiLoad);
 iframe.src=blobUrl;
}
start().catch(error=>{
 banner.setState('error');
 $('error').textContent=error.message||String(error);
 $('error').style.display='block';
});
window.addEventListener('pagehide',event=>{
 banner.detachWiki();
 iframe.removeEventListener('load',onWikiLoad);
 if(blobUrl&&!event.persisted)URL.revokeObjectURL(blobUrl);
});
window.addEventListener('pageshow',event=>{
 if(blobUrl&&event.persisted){iframe.addEventListener('load',onWikiLoad);onWikiLoad();}
});

