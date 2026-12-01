/** Keep the surrounding demo UI in step with the wiki without rebuilding it. */
export function initialDemoLanguage(href,navigator={}){
 const explicit=new URL(href).searchParams.get('lang')?.toLowerCase();
 const preferred=navigator.languages?.find(x=>/^(da|en)(-|$)/i.test(x))||navigator.language||'en';
 return explicit==='da'||(explicit!=='en'&&/^da(-|$)/i.test(preferred))?'da':'en';
}

export function createDemoBanner({document,location,history,language}){
 const $=id=>document.getElementById(id);
 let lang=language,state='building',edition=null,observedWiki=null,listener=null;
 function render(){
  const da=lang==='da';
  document.documentElement.lang=lang;
  $('status').textContent={
   building:da?'Bygger demo…':'Building demo…',
   ready:da?'Demo klar':'Demo ready',
   error:da?'Kunne ikke åbne demo':'Could not open demo'
  }[state];
  $('note').textContent=da?'Prøv wikien her. Brug TiddlyWikis Gem-knap for at beholde dine ændringer.':'Try this wiki here. Use TiddlyWiki’s Save button to keep your changes.';
  $('customize').textContent=da?'Tilpas og hent':'Customize & download';
  const destination=new URL('../assembler/',location.href);
  if(edition)destination.searchParams.set('edition',edition.id);
  destination.searchParams.set('lang',lang);
  $('customize').href=destination.href;
  if(edition){
   $('name').textContent=edition.display?.[lang]?.name||edition.name;
   document.title='TiddlyWiki Forge · '+$('name').textContent;
  }
 }
 function synchronize(){
  lang=observedWiki.getTiddlerText('$:/language','$:/languages/en-GB').startsWith('$:/languages/da')?'da':'en';
  render();
  const url=new URL(location.href);
  url.searchParams.set('lang',lang);
  // Keep the address shareable without navigating away from an unsaved wiki.
  if(url.href!==location.href)history.replaceState(history.state,'',url.href);
 }
 function detachWiki(){
  if(observedWiki&&listener)observedWiki.removeEventListener('change',listener);
  observedWiki=null;listener=null;
 }
 render();
 return {
  get language(){return lang;},
  setEdition(value){edition=value;render();},
  setState(value){state=value;render();},
  attachWiki(wiki){
   detachWiki();
   if(!wiki?.getTiddlerText||!wiki.addEventListener||!wiki.removeEventListener)return;
   observedWiki=wiki;
   listener=changes=>{if(changes['$:/language'])synchronize();};
   observedWiki.addEventListener('change',listener);
   synchronize();
  },
  detachWiki
 };
}
