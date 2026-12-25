/* "Gem på Drev" from an open demo.
 *
 * TiddlyDock passes the Edition id unchanged to drive-bridge.html. The prefix
 * below tells the bridge to fetch the wiki from the demo tab that opened
 * TiddlyDock instead of building a fresh one. The wiki goes directly between
 * two same-origin Forge windows; it is never placed in an address.
 */
import {editionDriveUrl} from './drive-link.mjs';

export const OPEN_DEMO='open-demo-';
export const MAX_BYTES=40000000;
export const demoDriveUrl=(editionId,language)=>editionDriveUrl(OPEN_DEMO+editionId,language);

const TEXT={
 da:{lost:'Forbindelsen til demoen blev afbrudt, og intet er gemt. Gå tilbage til demo-fanen, og klik Gem på Drev igen.',large:'Wikien er større end TiddlyDocks grænse på 40 MB.'},
 en:{lost:'The connection to the demo was lost, and nothing was saved. Return to the demo tab and choose Save to Drive again.',large:'The wiki is larger than TiddlyDock’s 40 MB limit.'}
};

/** Runs in the bridge, inside TiddlyDock. Never falls back to a fresh Edition. */
export function fetchOpenDemo(win,config,{timeout=15000}={}) {
 const text=TEXT[config.language==='da-DK'?'da':'en'],editionId=config.editionId.slice(OPEN_DEMO.length);
 return new Promise((resolve,reject)=>{
  let demo=null;try{demo=win.top.opener;}catch(_){}
  if(!demo||demo.closed)return reject(Error(text.lost));
  const id=win.crypto.randomUUID();
  const finish=(done,value)=>{clearTimeout(timer);win.removeEventListener('message',receive);done(value);};
  const timer=setTimeout(()=>finish(reject,Error(text.lost)),timeout);
  function receive(event) {
   if(event.source!==demo||event.origin!==win.location.origin||event.data?.id!==id)return;
   if(event.data.type==='forge-demo-error')finish(reject,Error(String(event.data.message).slice(0,400)));
   if(event.data.type!=='forge-demo-wiki')return;
   const {html,name}=event.data;
   if(new Blob([html]).size>MAX_BYTES)return finish(reject,Error(text.large));
   finish(resolve,{html,name});
  }
  win.addEventListener('message',receive);
  demo.postMessage({type:'forge-demo-request',id,editionId},win.location.origin);
 });
}

/** The wiki exactly as TiddlyWiki's own Save button would write it. */
export function serializeWiki(wiki,fallbackName) {
 const template=wiki.getTiddlerText('$:/config/SaveWikiButton/Template','$:/core/save/all').trim()||'$:/core/save/all';
 const html=wiki.renderTiddler('text/plain',template);
 const name=(wiki.renderTiddler('text/plain','$:/SiteTitle')||fallbackName).replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim();
 return {html,name:(name||fallbackName).slice(0,95)};
}

/** Runs in the demo page. */
export function createDriveSaver({window:win,button,getWiki,getEdition,getLanguage,onState}) {
 let dock=null,watch=null;
 const stop=()=>{win.clearInterval(watch);watch=null;};
 function click() {
  const edition=getEdition();
  if(!edition||!getWiki())return;
  stop();
  // No "noopener": the new tab must be able to ask this one for the wiki.
  dock=win.open(demoDriveUrl(edition.id,getLanguage()==='da'?'da':'en'),'_blank');
  if(!dock){onState('blocked');return;}
  onState('opened');
  // Reads as closed both when the tab is closed and when sign-in cut the link.
  watch=win.setInterval(()=>{if(dock.closed){stop();onState('lost');}},1000);
 }
 function receive(event) {
  const data=event.data,edition=getEdition();
  if(event.origin!==win.location.origin||data?.type!=='forge-demo-request'||typeof data.id!=='string')return;
  // Only a tab this page opened, and only for the Edition shown here.
  let fromDock=false;try{fromDock=!!dock&&event.source.top===dock;}catch(_){}
  if(!fromDock||data.editionId!==edition?.id)return;
  try {
   event.source.postMessage({type:'forge-demo-wiki',id:data.id,...serializeWiki(getWiki(),edition.name)},win.location.origin);
   stop();onState('sent');
  } catch(error) {
   stop();onState('failed');
   event.source.postMessage({type:'forge-demo-error',id:data.id,message:String(error?.message||error)},win.location.origin);
  }
 }
 button.addEventListener('click',click);
 win.addEventListener('message',receive);
}
