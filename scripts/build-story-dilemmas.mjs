/** Reproducible, offline-capable native readers and editable classroom stories. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

// The classroom collection owns the style preference. Authoring data stays unchanged.
function illustrationStyle() {
 const key='twister.dilemmas.art';
 let style=new URLSearchParams(location.search).get('art');
 try { style=style || localStorage.getItem(key); } catch {}
 return ['painted','abstract'].includes(style) ? style : 'pen';
}
function setupGallery(getStyle) {
 const select=document.getElementById('dilemma-art');
 function refresh(style){
  select.value=style;
  document.querySelectorAll('.story-card').forEach(card=>{
   const image=card.querySelector('img');
   const original=image.dataset.original || image.getAttribute('src');
   image.dataset.original=original;
   image.onerror=()=>{image.onerror=null;image.src=original;};
   image.src=style==='pen'?original:original.replace('assets/','assets/archive/2026-12-12-'+style+'/');
   const link=new URL(card.href);
   link.searchParams.set('art',style);
   card.href=link.href;
  });
 }
 select.onchange=()=>{
  const style=select.value;
  try {localStorage.setItem('twister.dilemmas.art',style);} catch {}
  const url=new URL(location.href);
  url.searchParams.set('art',style);
  try {history.replaceState(history.state,'',url);} catch {}
  refresh(style);
 };
 refresh(getStyle());
}
function artControl(lang) {
 const da=lang==='da';
 return '<label style="display:inline-flex;align-items:center;gap:.65em;flex-wrap:wrap;margin:0 0 1.25rem;font-weight:600">'+
  (da?'Billedstil for alle 10 dilemmaer':'Illustrations for all 10 dilemmas')+
  '<select id="dilemma-art" style="font:inherit;font-size:16px;min-height:44px;background:white;color:#203d3d;border:1px solid #64736c;border-radius:8px;padding:0 .7em">'+
  '<option value="pen">'+(da?'Pennetegninger':'Pen drawings')+'</option>'+
  '<option value="painted">'+(da?'Malede billeder':'Paintings')+'</option>'+
  '<option value="abstract">'+(da?'Abstrakte billeder':'Abstract illustrations')+'</option></select></label>';
}
function applyStyle(getStyle,base,slug){
 const style=getStyle();
 const home=document.querySelector('.collection-home');
 if(home && location.search.includes('art='))home.href+='?art='+style;
 return style==='pen'?'':base+'assets/archive/2026-12-12-'+style+'/'+slug+'.webp';
}
function styleReader(html,lang,slug){
 const marker='artwork.src=scene.image || cover.image;';
 if(!html.includes(marker))throw Error('Missing classroom image hook');
 const prefix=lang==='en'?'../../':'../';
 return html.replace(marker,()=>`
        var fallback=scene.image || cover.image;
        var selected=(${applyStyle})(${illustrationStyle},'${prefix}','${slug}');
        if(selected)artwork.onerror=function(){artwork.onerror=null;artwork.src=fallback;};
        artwork.src=selected || fallback;`);
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const base=path.join(root,'stories/dilemmas');
const check=process.argv.includes('--check');
const origin='https://forge.xn--mns-ula.dk';
const collectionRoot=origin+'/stories/dilemmas/';
const modules={};
for(const name of ['model','interop','reader','publisher']){
 const exports={};
 vm.runInNewContext(await readFile(path.join(root,'plugins/story-studio/src/'+name+'.js'),'utf8'),{exports,console,require:title=>{const key=title.split('/').at(-1).replace(/\.js$/,'');if(!modules[key])throw Error('Missing module: '+title);return modules[key];}},{filename:name+'.js'});
 modules[name]=exports;
}
const {model,publisher,reader}=modules;
const css=await readFile(path.join(root,'plugins/story-studio/src/reader.css'),'utf8');
const license=await readFile(path.join(root,'plugins/story-studio/LICENSE'),'utf8');
const collectionCss=await readFile(path.join(base,'assets/collection.css'),'utf8');
const wiki={getTiddlerText:(title,fallback='')=>title.endsWith('/reader.css')?css:title.endsWith('/LICENSE')?license:fallback};
const escape=reader.escapeHtml;
const sourceLink='https://www.kristeligt-dagblad.dk/religion/10-moralske-dilemmaer-der-udfordrer-din-samvittighed';
const stories=[
 {slug:'returneringen',theme:'amber',minutes:'20–35',decisions:'3–4',da:{topic:'Penge · Ansvar',description:'En ny medarbejder giver jer 5.000 kroner for meget tilbage. Hvad gør I med fejlen — og med pengene?',alt:'En kunde med en kvittering står over for en ekspedient ved en computerbutiks disk.'},en:{topic:'Money · Responsibility',description:'A new employee refunds 5,000 kroner too much. What will you do about the mistake and the money?',alt:'A customer holding a receipt faces a sales assistant at the counter of a computer shop.'}},
 {slug:'vennen',theme:'teal',minutes:'25–30',decisions:'3',da:{topic:'Venskab · Retfærdighed',description:'Jeres ven vil gerne have jobbet. En anden ansøger er bedre kvalificeret. Hvad skal tælle, når I vælger?',alt:'To ansøgere sidder over for en ansættelsesansvarlig ved et bord med to ansøgninger.'},en:{topic:'Friendship · Fairness',description:'Your friend wants the job. Another applicant is better qualified. What should matter when you choose?',alt:'Two applicants sit opposite a hiring manager at a table with two applications.'}},
 {slug:'ulykken',theme:'blue',minutes:'15–25',decisions:'3',da:{topic:'Omsorg · Pligt',description:'Et menneske venter på hjælp. Undervejs møder redderen sin tilskadekomne onkel. Hvor ligger ansvaret?',alt:'En redder står ved sin ambulance og taler med en ældre mand ved en landevej.'},en:{topic:'Care · Duty',description:'Someone is waiting for help. On the way, an ambulance worker finds her injured uncle. Where does her responsibility lie?',alt:'An ambulance worker stands beside an ambulance and talks to an older man by a country road.'}},
 {slug:'robin-hood',theme:'amber',minutes:'25–40',decisions:'3',da:{topic:'Hensigt · Ansvar',description:'En røver giver hele udbyttet til et børnehjem. I ved, hvem han er. Hvem skylder I en forklaring?',alt:'En frivillig og børnehjemmets leder taler ved et bord, mens to unge ser på vintertøj i baggrunden.'},en:{topic:'Intention · Responsibility',description:'A robber gives all the proceeds to a children’s home. You know who he is. Who deserves to hear what you know?',alt:'A volunteer and the home’s manager talk by a table while two young residents look at winter clothing behind them.'}},
 {"slug": "pillen", "theme": "teal", "minutes": "30–45", "decisions": "3", "da": {"topic": "Liv · Ligeværd", "description": "Hvad kan begrunde, at ét menneske får muligheden for at leve, når begge har lige meget på spil?", "alt": "To venner ved et enkelt læ på en ø med en lukket medicinæske imellem sig."}, "en": {"topic": "Life · Equal worth", "description": "What could justify giving one person the chance to live when both have equally much at stake?", "alt": "Two friends at a simple island shelter with a closed medicine tin between them."}},
 {"slug": "redningsbaaden", "theme": "blue", "minutes": "30–45", "decisions": "3", "da": {"topic": "Liv · Ligeværd", "description": "Hvem kan have ret til at træffe en beslutning, der bestemmer over andres liv?", "alt": "Et tæt udsnit af voksne passagerer i samtale i en overfyldt redningsbåd."}, "en": {"topic": "Life · Equal worth", "description": "Who could have the right to make a decision that determines other people’s lives?", "alt": "A close view of adult passengers talking in an overcrowded lifeboat."}},
 {"slug": "laegen", "theme": "teal", "minutes": "30–45", "decisions": "3", "da": {"topic": "Pligt · Samtykke", "description": "Hvilket ansvar har en læge over for hver enkelt, når hensynet til én koster fem andre livet?", "alt": "En læge lytter til en vågen patient ved hans seng."}, "en": {"topic": "Duty · Consent", "description": "What does a doctor owe each person when protecting one costs five others their lives?", "alt": "A doctor listens to a conscious patient beside his bed."}},
 {"slug": "dommeren", "theme": "amber", "minutes": "30–45", "decisions": "3", "da": {"topic": "Retfærdighed · Omsorg", "description": "Kan ansvar for ens eget barn begrunde, at et uskyldigt menneske dømmes?", "alt": "En dommer ved et brev og en indrammet børnetegning før et retsmøde."}, "en": {"topic": "Justice · Care", "description": "Can responsibility for your own child justify convicting an innocent person?", "alt": "A judge with a letter and a framed child’s drawing before a hearing."}},
 {"slug": "vagten", "theme": "blue", "minutes": "30–45", "decisions": "3", "da": {"topic": "Tvang · Ansvar", "description": "Hvordan kan vi tale om handling og ansvar, når et menneske tvinges af en anden?", "alt": "En far og hans to voksne sønner står sammen over for en vagt."}, "en": {"topic": "Coercion · Responsibility", "description": "How can we discuss action and responsibility when one person is coerced by another?", "alt": "A father and his two adult sons stand together facing a guard."}},
 {"slug": "doedshjaelp", "theme": "teal", "minutes": "30–45", "decisions": "3", "da": {"topic": "Omsorg · Selvbestemmelse", "description": "Hvordan kan man tage et ønske om at dø alvorligt uden at overse lidelse, omsorg eller egne grænser?", "alt": "To voksne ægtefæller lytter til hinanden i en dagligstue."}, "en": {"topic": "Care · Autonomy", "description": "How can a wish to die be taken seriously without overlooking suffering, care or personal boundaries?", "alt": "Two adult spouses listen to one another in a sitting room."}}
];
const locales={
 da:{
  folder:'',guide:'vejledning.html',collection:'Dilemmaer til klassen',nav:'Hovedmenu',teacher:'Til læreren',studio:'Åbn værkstedet →',
  edit:'Redigér historien i Twister',readerGuide:'Lærervejledning og kilde',open:'Åbn historien',openLabel:'Åbn ',
  hubDescription:'Ti illustrerede historier med fælles valg, diskussion og flere mulige afslutninger. Åbn dem direkte på tavlen eller i grupper.',
  eyebrow:'Twister · Fælles fortællinger',hero:'Hvad vælger <em>I?</em>',intro:'Én situation. Flere mulige veje. Læs højt, tal sammen, og lad jeres beslutninger forme historien.',pill:'10 historier · plads til uenighed',choose:'Vælg en historie',play:'Læs på tavlen eller i grupper',
  decisions:'beslutninger',endings:'afslutninger',spoilers:'viser handlingens udfald',duration:s=>'ca. '+s.minutes+' min. med samtale',
  howTitle:'Giv valget<br>lidt tid.',howIntro:'Historien venter på jer.',steps:[['Læs og tal','Læs scenen højt. Hør flere begrundelser, før I vælger.'],['Vælg sammen','Stem, eller find et fælles valg. Se, hvad jeres handling fører til.'],['Prøv en anden vej','Brug Tilbage. Ændr et valg, og sammenlign det, der sker.']],
  footer:'Nye fortællinger og forgreninger fra TiddlyWiki Forge. Grundsituationerne er inspireret af Matilde Hørmand Pallesens <a href="'+sourceLink+'">10 moralske dilemmaer</a>, Kristeligt Dagblad.',footerLink:'Vejledning, kilder og redigering →',
  guideTitle:'Lærervejledning · Dilemmaer til klassen',guideDescription:'Forslag til klasse- og gruppespil, diskussionsspørgsmål, forløb og redigering i Twister.',guideHero:'Gode grunde.<br>Forskellige valg.',guideIntro:'Brug historierne som en fælles samtale. Lad eleverne begrunde et valg, se følgen og gå tilbage for at undersøge en anden mulighed.',
  roles:'På fælles tavle kan én elev læse, en anden samle argumenter og en tredje betjene valgene. I grupper kan rollerne gå på skift. Bed også en elev forklare det stærkeste argument for en anden mulighed.',
  practical:'<strong>Praktisk:</strong> Åbn historien direkte i browseren. Fuld skærm giver plads på tavlen. Tilbage genåbner tidligere valg. Ingen valg har en tidsgrænse.',
  existingWiki:'Har I allerede en Twister-wiki åben, så find historien i dens <strong>Bibliotek → Dilemmaer til klassen</strong>. Vælg <strong>Læs historien → Lav din egen kopi</strong> for at redigere den i samme wiki. De øvrige historier bliver bevaret, og <strong>Gem wiki</strong> gemmer dem alle sammen.',
  editHelp:'Historien åbner direkte under <strong>Skriv</strong> i en Twister-wiki. Brug <strong>Flere muligheder → Gem wiki</strong> for at beholde hele wikien med jeres ændringer.',guides:'Lærervejledninger',sources:'Kilder og bearbejdning',
  sourceCredit:'Grundsituationerne bygger på Returneringen, Venskaber og forpligtelser, Redderens onkel, Robin Hood, Dødelig sygdom, Overfyldt redningsbåd, Lægens dilemma, Dommerens kidnappede datter, Vagten i koncentrationslejren og Aktiv dødshjælp i Matilde Hørmand Pallesens artikel <a href="'+sourceLink+'">10 moralske dilemmaer, der udfordrer din samvittighed</a>, Kristeligt Dagblad. Dialog, forgreninger, spørgsmål og afslutninger er nyskrevne til disse historier. Illustrationerne er AI-genereret til samlingen.',
  rights:prefix=>'Originalartiklen beholder sine rettigheder. Den nye tekst og forgreningerne udgives under <a href="'+prefix+'LICENSE.txt">MIT</a>. <a href="'+prefix+'assets/README.md">Billedproveniens</a>.'
 },
 en:{
  folder:'en/',guide:'guide.html',collection:'Classroom dilemmas',nav:'Main menu',teacher:'For teachers',studio:'Open the writing studio →',
  edit:'Edit this story in Twister',readerGuide:'Teacher guide and source',open:'Open the story',openLabel:'Open ',
  hubDescription:'Ten illustrated stories with shared choices, discussion and different possible endings. Play together on a shared screen or in small groups.',
  eyebrow:'Twister · Shared stories',hero:'What will <em>you</em> choose?',intro:'One situation. Several possible paths. Read aloud, talk together and let your decisions shape the story.',pill:'10 stories · room to disagree',choose:'Choose a story',play:'Play on a shared screen or in groups',
  decisions:'decisions',endings:'endings',spoilers:'includes story outcomes',duration:s=>'about '+s.minutes+' min. with discussion',
  howTitle:'Give the choice<br>some time.',howIntro:'The story will wait for you.',steps:[['Read and discuss','Read the scene aloud. Hear different reasons before choosing.'],['Choose together','Vote or reach a joint decision. See where your action leads.'],['Try another path','Use Back. Change a choice and compare what happens.']],
  footer:'New stories and branches by TiddlyWiki Forge. The starting situations are inspired by Matilde Hørmand Pallesen’s <a href="'+sourceLink+'" lang="da">10 moralske dilemmaer</a> (10 moral dilemmas), Kristeligt Dagblad.',footerLink:'Guides, sources and editing →',
  guideTitle:'Teacher guide · Classroom dilemmas',guideDescription:'Suggestions for classroom and group play, discussion prompts, routes and editing in Twister.',guideHero:'Good reasons.<br>Different choices.',guideIntro:'Use the stories to start a shared conversation. Ask students to explain a choice, see its consequences and go back to explore another possibility.',
  roles:'On a shared screen, one student can read, another gather arguments and a third make the choices. In groups, students can take turns in these roles. Also ask a student to explain the strongest argument for a different option.',
  practical:'<strong>Getting started:</strong> Open the story directly in the browser. Full screen gives you more room on a shared display. Back reopens earlier choices. There is no time limit for making a choice.',
  existingWiki:'If you already have a Twister wiki open, find the story under <strong>Library → Classroom dilemmas</strong>. Choose <strong>Read story → Make your own copy</strong> to edit it in the same wiki. Your other stories are kept, and <strong>Save wiki</strong> saves them all together.',
  editHelp:'The story opens directly under <strong>Write</strong> in a Twister wiki. Choose <strong>More options → Save wiki</strong> to keep the whole wiki with your changes.',guides:'Teacher guides',sources:'Sources and adaptation',
  sourceCredit:'The starting situations draw on Returneringen, Venskaber og forpligtelser, Redderens onkel, Robin Hood, Dødelig sygdom, Overfyldt redningsbåd, Lægens dilemma, Dommerens kidnappede datter, Vagten i koncentrationslejren and Aktiv dødshjælp in Matilde Hørmand Pallesen’s article <a href="'+sourceLink+'" lang="da">10 moralske dilemmaer, der udfordrer din samvittighed</a> (10 moral dilemmas that challenge your conscience), Kristeligt Dagblad. The dialogue, branches, questions and endings were written for these new stories. These English editions translate the Danish classroom stories. The illustrations were generated with AI for the collection.',
  rights:prefix=>'The original article retains its copyright. The new story text, translations and branches are released under <a href="'+prefix+'LICENSE.txt">MIT</a>. <a href="'+prefix+'assets/README.md">Image provenance</a>.'
 }
};
const editUrl=(slug,lang)=>origin+'/demo/?edition=twister-dilemma-'+slug+(lang==='en'?'-en':'')+'&lang='+lang;
const storyUrl=(slug,lang)=>collectionRoot+locales[lang].folder+slug+'/';
const guideUrl=(lang)=>collectionRoot+locales[lang].folder+locales[lang].guide;
const alternateLinks=(da,en)=>'<link rel="alternate" hreflang="da" href="'+da+'"><link rel="alternate" hreflang="en" href="'+en+'">';
async function output(relative,text){
 const dest=path.join(base,relative);
 if(check){if(await readFile(dest,'utf8')!==text)throw Error('Stale classroom artifact: stories/dilemmas/'+relative);}
 else{await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,text);}
}
const json=value=>JSON.stringify(value,null,2)+'\n';
const logo='<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 19V12M12 12L5 5M12 12L19 5" stroke="currentColor" stroke-width="1.7"/><circle cx="5" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/></svg></span>';
function page(lang,title,description,body,isGuide=false){
 const c=locales[lang];
 const teacherLink=isGuide?'':'<a href="'+c.guide+'">'+c.teacher+'</a>';
 const masthead='<header class="masthead"><a class="brand" href="./">'+logo+'Twister</a><nav aria-label="'+c.nav+'">'+teacherLink+'<a class="studio-link" href="'+origin+'/demo/?edition=twister&amp;lang='+lang+'">'+c.studio+'</a></nav></header>';
 const footer='<footer class="collection-footer"><p>'+c.footer+'</p><a href="'+c.guide+'">'+c.footerLink+'</a></footer>';
 const alternates=isGuide?alternateLinks(guideUrl('da'),guideUrl('en')):alternateLinks(collectionRoot,collectionRoot+'en/');
 return '<!doctype html>\n<html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="'+escape(description)+'">'+alternates+'<title>'+escape(title)+'</title><style>'+collectionCss+'</style></head><body><div class="shell">'+masthead+body+footer+'</div></body></html>\n';
}

// A deliberately small renderer for the trusted, checked-in teacher guides.
// Raw HTML is escaped. No runtime Markdown library or external CDN is needed.
function inline(value){return escape(value).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,'<a href="$2">$1</a>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');}
function markdown(text){
 const lines=text.replace(/\r/g,'').split('\n'),out=[];
 for(let i=0;i<lines.length;){
  const line=lines[i];
  if(!line.trim()){i++;continue;}
  const heading=/^(#{1,4})\s+(.+)$/.exec(line);
  if(heading){const level=Math.min(heading[1].length+1,5);out.push('<h'+level+'>'+inline(heading[2])+'</h'+level+'>');i++;continue;}
  if(line.startsWith('|')&&/^\|[\s:|\-]+\|$/.test(lines[i+1]||'')){
   const cells=v=>v.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());
   out.push('<table><thead><tr>'+cells(line).map(v=>'<th scope="col">'+inline(v)+'</th>').join('')+'</tr></thead><tbody>');i+=2;
   while(i<lines.length&&lines[i].startsWith('|')){out.push('<tr>'+cells(lines[i++]).map(v=>'<td>'+inline(v)+'</td>').join('')+'</tr>');}out.push('</tbody></table>');continue;
  }
  if(/^(?:\d+\.\s+|-\s+)/.test(line)){
   const ordered=/^\d+\./.test(line),tag=ordered?'ol':'ul',pattern=ordered?/^\d+\.\s+/:/^-\s+/;
   out.push('<'+tag+'>');while(i<lines.length&&pattern.test(lines[i]))out.push('<li>'+inline(lines[i++].replace(pattern,''))+'</li>');out.push('</'+tag+'>');continue;
  }
  const paragraph=[];while(i<lines.length&&lines[i].trim()&&!/^#{1,4}\s|^\||^(?:\d+\.\s+|-\s+)/.test(lines[i]))paragraph.push(lines[i++]);
  if(!paragraph.length)paragraph.push(lines[i++]);out.push('<p>'+inline(paragraph.join(' '))+'</p>');
 }
 return out.join('\n');
}
const guideScript='<script>function openGuide(){var id;try{id=decodeURIComponent(location.hash.slice(1));}catch(_){id="";}var target=document.getElementById(id);if(target&&target.tagName==="DETAILS")target.open=true;}window.addEventListener("hashchange",openGuide);openGuide();window.addEventListener("beforeprint",function(){document.querySelectorAll("details.guide").forEach(function(d){d.open=true;});});</script>';
const built=[];
for(const [lang,c] of Object.entries(locales)){
 const localized=[];
 for(const entry of stories){
  const source=JSON.parse(await readFile(path.join(base,'source',c.folder,entry.slug+'.json'),'utf8'));
  const project=model.normalize(source),s={...entry,...entry[lang]};
  if(project.language!==lang)throw Error('Unexpected story language: '+lang+'/'+entry.slug);
  project.metadata.classroom=true;
  project.metadata.theme=entry.theme;
  project.passages.find(p=>p.id===project.start).image='data:image/webp;base64,'+(await readFile(path.join(base,'assets',entry.slug+'.webp'))).toString('base64');
  const errors=model.validate(project).filter(e=>e.level==='error');
  if(errors.length)throw Error(lang+'/'+entry.slug+': '+errors.map(e=>e.message).join('; '));
  s.title=project.title;s.endings=project.passages.filter(p=>p.ending).length;
  localized.push(s);
  await output(c.folder+entry.slug+'/project.json',json(project));
  await output(c.folder+entry.slug+'/story.json',json(model.toTiddlers(project)));
  // Apply collection artwork only to the public classroom readers.
  const html=styleReader(publisher.publish(project,wiki),lang,entry.slug)
   .replace('<header class="reader-toolbar">','<header class="reader-toolbar"><a class="collection-home" href="'+collectionRoot+c.folder+'">'+c.collection+'</a>')
   .replace('</head>','<meta name="description" content="'+escape(s.description)+'">'+alternateLinks(storyUrl(entry.slug,'da'),storyUrl(entry.slug,'en'))+'</head>')
   .replace('<footer class="reader-credit">','<footer class="reader-credit"><a href="'+escape(editUrl(entry.slug,lang))+'">'+c.edit+'</a> · <a href="'+guideUrl(lang)+'#'+entry.slug+'">'+c.readerGuide+'</a> · ');
  await output(c.folder+entry.slug+'/index.html',html+'\n');
 }
 const assetsPrefix=lang==='en'?'../':'';
 const cards=localized.map((s,i)=>'<a class="story-card" href="'+s.slug+'/" aria-label="'+c.openLabel+escape(s.title)+'"><figure class="cover"><img src="'+assetsPrefix+'assets/'+s.slug+'.webp" alt="'+escape(s.alt)+'" width="1200" height="800"></figure><div class="card-copy"><p class="story-kicker"><span>0'+(i+1)+'</span>'+s.topic+'</p><h3>'+escape(s.title)+'</h3><p class="story-description">'+escape(s.description)+'</p><p class="story-meta">'+s.decisions+' '+c.decisions+' · '+c.duration(s)+'</p><div class="story-action">'+c.open+'<span aria-hidden="true">→</span></div></div></a>').join('\n');
 const steps=c.steps.map((step,i)=>'<li><span class="step-number">'+(i+1)+'</span><h3>'+step[0]+'</h3><p>'+step[1]+'</p></li>').join('');
 await output(c.folder+'index.html',page(lang,c.collection+' · Twister',c.hubDescription,
  '<main><section class="hero"><div><p class="eyebrow">'+c.eyebrow+'</p><h1>'+c.hero+'</h1></div><div class="hero-intro"><p>'+c.intro+'</p><span class="pill">'+c.pill+'</span></div></section><section aria-labelledby="story-heading"><div class="section-heading"><h2 id="story-heading">'+c.choose+'</h2><p>'+c.play+'</p></div>'+artControl(lang)+'<div class="stories">'+cards+'</div><script>('+setupGallery+')('+illustrationStyle+');</script></section><section class="how" aria-labelledby="how-heading"><div class="how-intro"><h2 id="how-heading">'+c.howTitle+'</h2><p>'+c.howIntro+'</p></div><ol class="steps">'+steps+'</ol></section></main>'));
 const guides=[];
 for(const s of localized){
  const text=await readFile(path.join(base,'guides',c.folder,s.slug+'-guide.md'),'utf8');
  guides.push('<details class="guide" id="'+s.slug+'"><summary>'+escape(s.title)+'<small>'+s.endings+' '+c.endings+' · '+c.spoilers+'</small></summary><div class="guide-body"><div class="guide-actions"><a href="'+s.slug+'/">'+c.open+' →</a><a href="'+escape(editUrl(s.slug,lang))+'">'+c.edit+'</a></div><p>'+c.editHelp+'</p>'+markdown(text)+'</div></details>');
 }
 const guideLinks=localized.map(s=>'<a href="'+s.slug+'/">'+escape(s.title)+'<span>'+s.decisions+' '+c.decisions+' · '+s.endings+' '+c.endings+' →</span></a>').join('');
 await output(c.folder+c.guide,page(lang,c.guideTitle,c.guideDescription,
  '<main><section class="teacher-hero"><p class="eyebrow">'+c.teacher+'</p><h1>'+c.guideHero+'</h1><p>'+c.guideIntro+'</p></section><div class="teacher-start">'+guideLinks+'</div><p>'+c.roles+'</p><p>'+c.practical+'</p><p>'+c.existingWiki+'</p><section aria-label="'+c.guides+'">'+guides.join('\n')+'</section><section class="source-note"><h2>'+c.sources+'</h2><p>'+c.sourceCredit+'</p><p>'+c.rights(assetsPrefix)+'</p></section></main>'+guideScript,true));
 built.push(lang+': '+localized.map(s=>s.title+' ('+s.endings+' endings)').join(', '));
}
console.log((check?'Verified':'Built')+' classroom collections: '+built.join('; '));

