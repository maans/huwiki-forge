/** Reproducible, offline-capable native readers and editable classroom stories. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const base=path.join(root,'stories/dilemmas');
const check=process.argv.includes('--check');
const origin='https://forge.xn--mns-ula.dk';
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
const stories=[
 {slug:'returneringen',theme:'amber',topic:'Penge · Ansvar',minutes:'20–35',description:'En ny medarbejder giver jer 5.000 kroner for meget tilbage. Hvad gør I med fejlen — og med pengene?',alt:'En kunde med en kvittering står over for en ekspedient ved en computerbutiks disk.'},
 {slug:'vennen',theme:'teal',topic:'Venskab · Retfærdighed',minutes:'25–30',description:'Jeres ven vil gerne have jobbet. En anden ansøger er bedre kvalificeret. Hvad skal tælle, når I vælger?',alt:'To ansøgere venter uden for et mødelokale, hvor ansøgningerne ligger på bordet.'},
 {slug:'ulykken',theme:'blue',topic:'Omsorg · Pligt',minutes:'15–25',description:'Et menneske venter på hjælp. Undervejs møder redderen sin tilskadekomne onkel. Hvor ligger ansvaret?',alt:'En redder står ved sin ambulance og taler med en ældre mand ved en landevej.'}
];
const editUrl=slug=>origin+'/demo/?edition=twister-dilemma-'+slug+'&lang=da';
async function output(relative,text){
 const dest=path.join(base,relative);
 if(check){if(await readFile(dest,'utf8')!==text)throw Error('Stale classroom artifact: stories/dilemmas/'+relative);}
 else{await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,text);}
}
const json=value=>JSON.stringify(value,null,2)+'\n';
for(const entry of stories){
 const source=JSON.parse(await readFile(path.join(base,'source',entry.slug+'.json'),'utf8'));
 const project=model.normalize(source);
 project.metadata.classroom=true;
 project.metadata.theme=entry.theme;
 project.passages.find(p=>p.id===project.start).image='data:image/webp;base64,'+(await readFile(path.join(base,'assets',entry.slug+'.webp'))).toString('base64');
 const errors=model.validate(project).filter(e=>e.level==='error');
 if(errors.length)throw Error(entry.slug+': '+errors.map(e=>e.message).join('; '));
 entry.title=project.title;
 entry.decisions=entry.slug==='returneringen'?'3–4':'3';
 entry.endings=project.passages.filter(p=>p.ending).length;
 await output(entry.slug+'/project.json',json(project));
 await output(entry.slug+'/story.json',json(model.toTiddlers(project)));
 // The public page adds only a collection link; the reader itself is the exact
 // shared publisher/runtime used by Twister's preview and HTML download.
 const html=publisher.publish(project,wiki)
  .replace('<header class="reader-toolbar">','<header class="reader-toolbar"><a class="collection-home" href="'+origin+'/stories/dilemmas/">Dilemmaer til klassen</a>')
  .replace('</head>','<meta name="description" content="'+escape(entry.description)+'"></head>')
  .replace('<footer class="reader-credit">','<footer class="reader-credit"><a href="'+escape(editUrl(entry.slug))+'">Redigér historien i Twister</a> · <a href="'+origin+'/stories/dilemmas/vejledning.html#'+entry.slug+'">Lærervejledning og kilde</a> · ');
 await output(entry.slug+'/index.html',html+'\n');
}
const logo='<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 19V12M12 12L5 5M12 12L19 5" stroke="currentColor" stroke-width="1.7"/><circle cx="5" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg></span>';
const masthead='<header class="masthead"><a class="brand" href="./">'+logo+'Twister</a><nav aria-label="Hovedmenu"><a href="vejledning.html">Til læreren</a><a class="studio-link" href="'+origin+'/demo/?edition=twister&amp;lang=da">Åbn værkstedet →</a></nav></header>';
const sourceLink='https://www.kristeligt-dagblad.dk/religion/10-moralske-dilemmaer-der-udfordrer-din-samvittighed';
const footer='<footer class="collection-footer"><p>Nye fortællinger og forgreninger fra TiddlyWiki Forge. Grundsituationerne er inspireret af Matilde Hørmand Pallesens <a href="'+sourceLink+'">10 moralske dilemmaer</a>, Kristeligt Dagblad.</p><a href="vejledning.html">Vejledning, kilder og redigering →</a></footer>';
function page(title,description,body){return '<!doctype html>\n<html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="'+escape(description)+'"><title>'+escape(title)+'</title><style>'+collectionCss+'</style></head><body><div class="shell">'+masthead+body+footer+'</div></body></html>\n';}
const cards=stories.map((s,i)=>'<a class="story-card" href="'+s.slug+'/" aria-label="Åbn '+escape(s.title)+'"><figure class="cover"><img src="assets/'+s.slug+'.webp" alt="'+escape(s.alt)+'" width="1672" height="941"></figure><div class="card-copy"><p class="story-kicker"><span>0'+(i+1)+'</span>'+s.topic+'</p><h3>'+escape(s.title)+'</h3><p class="story-description">'+escape(s.description)+'</p><p class="story-meta">'+s.decisions+' beslutninger · ca. '+s.minutes+' min. med samtale</p><div class="story-action">Åbn historien<span aria-hidden="true">→</span></div></div></a>').join('\n');
await output('index.html',page('Dilemmaer til klassen · Twister','Tre illustrerede historier med fælles valg, diskussion og flere mulige afslutninger. Åbn dem direkte på tavlen eller i grupper.',
 '<main><section class="hero"><div><p class="eyebrow">Twister · Fælles fortællinger</p><h1>Hvad vælger <em>I?</em></h1></div><div class="hero-intro"><p>Én situation. Flere mulige veje. Læs højt, tal sammen, og lad jeres beslutninger forme historien.</p><span class="pill">3 historier · plads til uenighed</span></div></section><section aria-labelledby="story-heading"><div class="section-heading"><h2 id="story-heading">Vælg en historie</h2><p>Spil på tavlen eller i grupper</p></div><div class="stories">'+cards+'</div></section><section class="how" aria-labelledby="how-heading"><div class="how-intro"><h2 id="how-heading">Giv valget<br>lidt tid.</h2><p>Historien venter på jer.</p></div><ol class="steps"><li><span class="step-number">1</span><h3>Læs og tal</h3><p>Læs scenen højt. Hør flere begrundelser, før I vælger.</p></li><li><span class="step-number">2</span><h3>Vælg sammen</h3><p>Stem, eller find et fælles valg. Se, hvad jeres handling fører til.</p></li><li><span class="step-number">3</span><h3>Prøv en anden vej</h3><p>Brug Tilbage. Ændr et valg, og sammenlign det, der sker.</p></li></ol></section></main>'));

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
const guides=[];
for(const s of stories){
 const text=await readFile(path.join(base,'guides',s.slug+'-guide.md'),'utf8');
 guides.push('<details class="guide" id="'+s.slug+'"><summary>'+escape(s.title)+'<small>'+s.endings+' afslutninger · viser handlingens udfald</small></summary><div class="guide-body"><div class="guide-actions"><a href="'+s.slug+'/">Åbn historien →</a><a href="'+escape(editUrl(s.slug))+'">Redigér historien i Twister</a></div><p>Historien åbner direkte under <strong>Skriv</strong> i en Twister-wiki. Brug <strong>Flere muligheder → Gem wiki</strong> for at beholde hele wikien med jeres ændringer.</p>'+markdown(text)+'</div></details>');
}
const guideLinks=stories.map(s=>'<a href="'+s.slug+'/">'+escape(s.title)+'<span>'+s.decisions+' beslutninger · '+s.endings+' afslutninger →</span></a>').join('');
await output('vejledning.html',page('Lærervejledning · Dilemmaer til klassen','Forslag til klasse- og gruppespil, diskussionsspørgsmål, forløb og redigering i Twister.',
 '<main><section class="teacher-hero"><p class="eyebrow">Til læreren</p><h1>Gode grunde.<br>Forskellige valg.</h1><p>Brug historierne som en fælles samtale. Lad eleverne begrunde et valg, se følgen og gå tilbage for at undersøge en anden mulighed.</p></section><div class="teacher-start">'+guideLinks+'</div><p>På fælles tavle kan én elev læse, en anden samle argumenter og en tredje betjene valgene. I grupper kan rollerne gå på skift. Bed også en elev forklare det stærkeste argument for en anden mulighed.</p><p><strong>Praktisk:</strong> Åbn historien direkte i browseren. Fuld skærm giver plads på tavlen. Tilbage genåbner tidligere valg. Ingen valg har en tidsgrænse.</p><p>Har I allerede en Twister-wiki åben, så find historien i dens <strong>Bibliotek → Dilemmaer til klassen</strong>. Vælg <strong>Læs historien → Lav din egen kopi</strong> for at redigere den i samme wiki. De øvrige historier bliver bevaret, og <strong>Gem wiki</strong> gemmer dem alle sammen.</p><section aria-label="Lærervejledninger">'+guides.join('\n')+'</section><section class="source-note"><h2>Kilder og bearbejdning</h2><p>Grundsituationerne bygger på Returneringen, Venskaber og forpligtelser og Redderens onkel i Matilde Hørmand Pallesens artikel <a href="'+sourceLink+'">10 moralske dilemmaer, der udfordrer din samvittighed</a>, Kristeligt Dagblad. Dialog, forgreninger, spørgsmål og afslutninger er nyskrevne til disse historier. Illustrationerne er AI-genereret til samlingen.</p><p>Originalartiklen beholder sine rettigheder. Den nye tekst og forgreningerne udgives under <a href="LICENSE.txt">MIT</a>. <a href="assets/README.md">Billedproveniens</a>.</p></section></main><script>function openGuide(){var id=decodeURIComponent(location.hash.slice(1));var target=document.getElementById(id);if(target&&target.tagName==="DETAILS")target.open=true;}window.addEventListener("hashchange",openGuide);openGuide();window.addEventListener("beforeprint",function(){document.querySelectorAll("details.guide").forEach(function(d){d.open=true;});});</script>'));
console.log((check?'Verified':'Built')+' classroom collection: '+stories.map(s=>s.title+' ('+s.endings+' endings)').join(', '));
