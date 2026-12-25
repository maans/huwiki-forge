import {loadOfficialCore,assembleHtml} from './assemble.mjs';
import {loadChoices,composeWiki} from './compose.mjs';
import {OPEN_DEMO,fetchOpenDemo} from './drive-demo.mjs';
export async function buildDriveWiki(config,{baseUrl=import.meta.url,fetcher=fetch}={}) {
 if(!config||!/^[a-z0-9][a-z0-9-]{0,99}$/.test(config.editionId||'')||!['da-DK','en-GB'].includes(config.language))throw Error('Invalid Forge selection');
 const [choices,core]=await Promise.all([loadChoices(baseUrl,fetcher),loadOfficialCore(baseUrl,fetcher)]);
 const result=await composeWiki({choices,editionId:config.editionId,language:config.language},fetcher);
 const html=assembleHtml(core.html,result.tiddlers);
 if(new TextEncoder().encode(html).length>40000000)throw Error('Den valgte wiki er større end TiddlyDocks grænse på 40 MB.');
 return {html,name:result.tiddlers.find(t=>t.title==='$:/SiteTitle')?.text||result.manifest.name||config.editionId};
}
// A demo that is open in another tab is fetched as it is; a card is built fresh.
const prepare=(config,win)=>String(config?.editionId||'').startsWith(OPEN_DEMO)?fetchOpenDemo(win,config):buildDriveWiki(config);
export function attachDriveBridge(win,build=prepare) {
 const nonce=decodeURIComponent(win.location.hash.slice(1));let started=false;
 if(win.parent===win||!/^[a-f0-9-]{36}$/i.test(nonce))return;
 win.addEventListener('message',async event=>{
  if(started||event.source!==win.parent||!/^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/.test(event.origin)||
    event.data?.type!=='forge-drive-build'||event.data.nonce!==nonce)return;
  started=true;
  try {const result=await build(event.data.config,win);win.parent.postMessage({type:'forge-drive-html',nonce,...result},event.origin);}
  catch(error){win.parent.postMessage({type:'forge-drive-error',nonce,message:String(error.message||error).slice(0,500)},event.origin);}
 });
 // The ready signal contains only a one-use nonce; no file content or credentials.
 win.parent.postMessage({type:'forge-drive-ready',nonce},'*');
}
