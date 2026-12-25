/** Keep the surrounding demo UI in step with the wiki without rebuilding it. */
export function initialDemoLanguage(href,navigator={}){
 const params=new URL(href).searchParams;
 const explicit=params.get('lang')?.toLowerCase();
 if(explicit==='fr'&&params.get('edition')==='abcmusicstudio')return 'fr';
 const preferred=navigator.languages?.find(x=>/^(da|en)(-|$)/i.test(x))||navigator.language||'en';
 return explicit==='da'||(explicit!=='en'&&/^da(-|$)/i.test(preferred))?'da':'en';
}

// Danish, English, French
const DRIVE_NOTES={
 idle:['Prøv wikien her. Gem den på Drev med dine ændringer, eller hent den med TiddlyWikis Gem-knap.','Try this wiki here. Save it to Drive with your changes, or download it with TiddlyWiki’s Save button.','Essayez le wiki ici. Enregistrez-le sur Drive avec vos modifications, ou téléchargez-le avec le bouton Enregistrer de TiddlyWiki.'],
 opened:['Vælg en mappe i TiddlyDock-fanen. Lad demoen være åben imens.','Choose a folder in the TiddlyDock tab. Keep this demo open meanwhile.','Choisissez un dossier dans l’onglet TiddlyDock. Gardez cette démo ouverte.'],
 sent:['Wikien er sendt til TiddlyDock. Vælg en mappe dér. Nye ændringer her kommer ikke med.','The wiki was sent to TiddlyDock. Choose a folder there. Later changes here are not included.','Le wiki a été envoyé à TiddlyDock. Choisissez-y un dossier. Les modifications ultérieures ne seront pas incluses.'],
 lost:['TiddlyDock mistede forbindelsen, før wikien var sendt. Klik Gem på Drev igen.','TiddlyDock lost the connection before the wiki was sent. Choose Save to Drive again.','TiddlyDock a perdu la connexion avant l’envoi du wiki. Cliquez de nouveau sur Enregistrer sur Drive.'],
 blocked:['Browseren spærrede for den nye fane. Tillad pop op-vinduer for Forge, og prøv igen.','The browser blocked the new tab. Allow pop-ups for Forge and try again.','Le navigateur a bloqué le nouvel onglet. Autorisez les pop-ups pour Forge et réessayez.'],
 failed:['Wikien kunne ikke læses. Brug TiddlyWikis Gem-knap i stedet.','The wiki could not be read. Use TiddlyWiki’s Save button instead.','Le wiki n’a pas pu être lu. Utilisez le bouton Enregistrer de TiddlyWiki.']
};

export function createDemoBanner({document,location,history,language}){
 const $=id=>document.getElementById(id);
 let lang=language,state='building',drive='',edition=null,observedWiki=null,listener=null;
 function render(){
  const da=lang==='da',fr=lang==='fr';
  document.documentElement.lang=lang;
  $('status').textContent={
   building:da?'Bygger demo…':fr?'Préparation de la démo…':'Building demo…',
   ready:da?'Demo klar':fr?'Démo prête':'Demo ready',
   error:da?'Kunne ikke åbne demo':fr?'Impossible d’ouvrir la démo':'Could not open demo'
  }[state];
  $('note').textContent=(DRIVE_NOTES[drive]||DRIVE_NOTES.idle)[da?0:fr?2:1];
  $('drive').textContent=da?'Gem på Drev':fr?'Enregistrer sur Drive':'Save to Drive';
  $('drive').disabled=state!=='ready';
  $('customize').textContent=da?'Tilpas og hent':fr?'Personnaliser et télécharger':'Customize & download';
  const destination=new URL('../assembler/',location.href);
  if(edition)destination.searchParams.set('edition',edition.id);
  destination.searchParams.set('lang',fr?'en':lang);
  $('customize').href=destination.href;
  if(edition){
   $('name').textContent=edition.display?.[lang]?.name||edition.name;
   document.title='TiddlyWiki Forge · '+$('name').textContent;
  }
 }
 function synchronize(){
  const wikiLanguage=observedWiki.getTiddlerText('$:/language','$:/languages/en-GB');
  lang=wikiLanguage.startsWith('$:/languages/da')?'da':edition?.id==='abcmusicstudio'&&wikiLanguage.startsWith('$:/languages/fr')?'fr':'en';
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
  setDrive(value){drive=value;render();},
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
