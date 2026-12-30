/*\
title: $:/plugins/huwiki/transcribeabc-ai/widget.js
type: application/javascript
module-type: widget
\*/
(function(){
"use strict";
// <$forge-ai-voices tune="..."/>: more voices for a tune that has a recording
// and bar times. open="yes" leaves out the button that unfolds it. The tune itself is never changed. The result is a new card.
const Widget=require("$:/core/modules/widgets/widget.js").widget;
const Voices=require("$:/plugins/huwiki/transcribeabc-ai/voices.js"),Connection=require("$:/plugins/huwiki/transcribeabc-ai/connection.js"),Progress=require("$:/plugins/huwiki/transcribeabc-ai/progress.js");
const Transcribe=require("$:/plugins/huwiki/audiosuite-abc/transcribe.js"),Align=require("$:/plugins/huwiki/audiosuite-abc/align.js"),Listen=require("$:/plugins/huwiki/audiosuite-abc/listen.js");
// What is going on for each tune. It is kept while the wiki redraws the card.
const BARS=4,jobs=new Map(),open=new Set(),chosen={voices:3,smallest:8,by:"ai",care:"fast"};
// Gemini, and OpenAI from GPT-6. OpenAI's earlier small models do not think unasked.
const thinks=c=>!!c&&c.vault&&(c.provider==="gemini"||c.provider==="openai"&&Number((/^gpt-(\d+)/.exec(c.model)||[])[1])>=6);
function VoicesWidget(tree,options){this.initialise(tree,options);}
VoicesWidget.prototype=Object.create(Widget.prototype);
VoicesWidget.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();
 const doc=this.document,box=this.box=doc.createElement("section");box.className="forge-voices";parent.insertBefore(box,next);this.domNodes.push(box);
 if($tw.browser&&doc===document)this.draw();
};
VoicesWidget.prototype.refresh=function(changed){
 const after=this.computeAttributes();if(after.tune||changed["$:/language"]){this.refreshSelf();return true;}
 return false;
};
VoicesWidget.prototype.draw=function(){
 const doc=this.document,box=this.box,da=this.wiki.getTiddlerText("$:/language","").startsWith("$:/languages/da"),tr=this.tr=(d,e)=>da?d:e;
 this.tune=this.getAttribute("tune",this.getVariable("currentTiddler"));box.textContent="";
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const button=(text,cls,action)=>{const b=el("button","forge-voices-button "+cls,text);b.type="button";b.onclick=action;return b;};
 // Behind ✨ in the toolbar the panel is already open.
 if(this.getAttribute("open")==="yes")box.appendChild(el("h3","forge-voices-title",tr("Flere stemmer","More voices")));
 else{
  const toggle=button(tr("✨ Flere stemmer","✨ More voices"),"forge-voices-open",()=>{open.has(this.tune)?open.delete(this.tune):open.add(this.tune);this.draw();});
  toggle.setAttribute("aria-expanded",String(open.has(this.tune)));box.appendChild(toggle);if(!open.has(this.tune))return;
 }
 const panel=el("div","forge-voices-panel");box.appendChild(panel);
 panel.appendChild(el("p","",tr("Wikien lytter efter alle toner i optagelsen, takt for takt. Din AI fordeler dem i stemmer. Du får et nyt kort, og dette nummer bliver ikke ændret.","The wiki listens for every note in the recording, bar by bar. Your AI sorts them into voices. You get a new card, and this tune is not changed.")));
 const row=el("div","forge-voices-row"),pick=(label,list,value,set)=>{const l=el("label","",label+" "),s=el("select");for(const [v,t] of list){const o=el("option","",t);o.value=v;s.appendChild(o);}s.value=String(value);s.onchange=()=>set(s.value);l.appendChild(s);row.appendChild(l);return s;};
 pick(tr("Stemmer","Voices"),[["2",tr("2: melodi og bas","2: melody and bass")],["3",tr("3: melodi, midte og bas","3: melody, middle and bass")],["4",tr("4: sopran, alt, tenor og bas","4: soprano, alto, tenor and bass")]],chosen.voices,v=>{chosen.voices=Number(v);});
 pick(tr("Mindste node","Smallest note"),[["8","1/8"],["16","1/16"]],chosen.smallest,v=>{chosen.smallest=Number(v);});
 pick(tr("Fordelt af","Sorted by"),[["ai",tr("din AI","your AI")],["wiki",tr("wikien selv, uden AI","the wiki itself, without AI")]],chosen.by,v=>{chosen.by=v;this.draw();});
 // For models that think longer of their own accord when nobody asks for less.
 const care=pick(tr("Tænketid","Thinking time"),[["fast",tr("kort: hurtigt","short: quick")],["long",tr("lang: grundigt","long: thorough")]],chosen.care,v=>{chosen.care=v;}).parentNode;care.hidden=true;
 panel.appendChild(row);
 const who=el("p","forge-voices-help");panel.appendChild(who);
 const write=button(tr("Skriv stemmerne","Write the voices"),"forge-voices-write",()=>this.work()),links=el("div","forge-voices-row");links.appendChild(write);panel.appendChild(links);
 this.say=el("p","forge-voices-say");this.say.setAttribute("role","status");panel.appendChild(this.say);
 const state=jobs.get(this.tune)||{};jobs.set(this.tune,state);state.redraw=()=>{if(box.isConnected&&panel.isConnected)this.draw();};
 if(state.job)Progress.show(doc,panel,state.job,tr);
 else if(state.said)this.say.textContent=state.said;
 if(state.failed)Progress.failed(doc,panel,{...state.failed,actions:[...(state.failed.keep?[[tr("Gem udkastet alligevel","Keep the draft anyway"),()=>{const keep=state.failed.keep;state.failed=null;keep(this);}]]:[]),
  [tr("Prøv igen","Try again"),()=>{if(chosen.by!=="ai"||this.found)this.work();},true],[tr("Skift AI","Change AI"),()=>this.dispatchEvent({type:"tm-navigate",navigateTo:"HUWiki AI · Forbindelser"})],[tr("Lad wikien selv skrive et udkast","Let the wiki write a draft itself"),()=>this.work(true)]]});
 write.disabled=!!state.job;
 if(chosen.by==="wiki"){who.textContent=tr("Et groft udkast: den øverste tone bliver melodi og den nederste bas. Intet forlader din browser.","A rough draft: the highest note becomes the melody and the lowest the bass. Nothing leaves your browser.");return;}
 links.appendChild(button(tr("Skift AI","Change AI"),"",()=>this.dispatchEvent({type:"tm-navigate",navigateTo:"HUWiki AI · Forbindelser"})));
 who.textContent=tr("Ser efter din AI-forbindelse …","Looking for your AI connection …");
 write.disabled=true;
 const alive=()=>who.isConnected;
 const look=async()=>{
  const c=await Connection.current();if(!alive())return true;this.found=c;write.disabled=!c||!!state.job;join.hidden=true;care.hidden=!thinks(c);
  // Another AI is chosen: the old one is not to go on.
  if(state.job&&c&&state.job.ai&&state.job.ai!==Connection.key(c))state.job.stop();
  if(c)who.textContent="✓ "+c.name+" · "+c.model+". "+tr("Din AI får en liste over de toner, wikien hører, ikke lyden. ","Your AI is given a list of the notes the wiki hears, not the sound. ")+(Progress.slow(c.provider)?tr("Den kører på din egen computer og koster ikke noget, men er langsommere.","It runs on your own computer and costs nothing, but is slower."):tr("Det kan koste lidt af din API-saldo.","It may cost a little API credit."));
  return !!c;
 };
 const join=button(tr("Brug mine AI'er fra ForgeShare","Use my AIs from ForgeShare"),"forge-voices-write",async()=>{
  join.hidden=true;try{await Connection.join(text=>{who.textContent=text;},alive);}catch(e){this.say.textContent=e.message;join.hidden=false;return;}
  if(!await look()&&alive())explain();
 });join.hidden=true;links.insertBefore(join,write);
 const explain=async()=>{
  const now=await Connection.state();if(!alive())return;join.hidden=now!=="ask";
  who.textContent=now.startsWith("say ")?now.slice(4):now==="ask"?tr("Wikien kan bruge de AI'er, du har i ForgeShare. Du giver lov én gang. Nøglerne bliver i ForgeShare.","The wiki can use the AIs you have in ForgeShare. You allow it once. The keys stay in ForgeShare.")
   :now==="empty"?tr("Der er ingen AI i ForgeShare endnu. Vælg Forbindelser → Åbn nøgleboks → Tilføj en AI. Så er den klar her.","There is no AI in ForgeShare yet. Choose Connections → Open vault → Add an AI. It is then ready here.")
   :tr("Der er ingen AI-forbindelse endnu. Åbn wikien fra ForgeShare, eller vælg en AI under Skift AI.","There is no AI connection yet. Open the wiki from ForgeShare, or choose an AI under Change AI.");
  // An AI that is added meanwhile is noticed.
  if(now==="empty"||now.startsWith("say "))while(alive()){await new Promise(done=>setTimeout(done,4000));if(!alive()||await look())return;}
 };
 look().then(found=>{if(!found)explain();});Connection.watch(alive,look);
};
// Everything known about the tune before the listening begins.
VoicesWidget.prototype.prepare=function(){
 const fields=this.wiki.getTiddler(this.tune).fields,source=Align.steady(String(fields["abc-source"])),ABC=require("$:/plugins/huwiki/abc/vendor/abcjs.js"),Plan=require("$:/plugins/huwiki/abc/repeat-plan.js");
 const plan=Plan.build(ABC,source,null);let order;try{order=JSON.parse(fields["repertoire-audio-order"]||"null");}catch(e){}
 const written=Align.form(plan),form=Align.validOrder(order,plan)?Align.played(plan,order):written;
 let marks=[];try{marks=JSON.parse(fields["repertoire-audio-sync"]||"[]");}catch(e){}
 if(Align.downbeats(marks,form).length<2)throw Error("no-bars-marked");
 const line=(name,otherwise)=>{const m=new RegExp("^"+name+":\\s*(.*?)\\s*(?:%.*)?$","m").exec(fields["abc-source"]);return m&&m[1]||otherwise;};
 const key=/^([A-G][#b]?)\s*(m(?:in|aj|ix)?[a-z]*|dor[a-z]*|phr[a-z]*|lyd[a-z]*|loc[a-z]*|aeo[a-z]*|ion[a-z]*)?/i.exec(line("K","C"))||["","C",""];
 const parsed=ABC.parseOnly(source)[0],named=!Transcribe.readSymbols?[]:Transcribe.readSymbols(parsed,written,chosen.smallest),chords=form.map(f=>named[written.findIndex(w=>w.measure===f.measure)]||[]);
 return {ABC,form,marks,chords,notes:Align.perform(Align.notes(parsed),written,form),lengths:form.map(f=>f.length),info:{key:key[1]+(key[2]||""),meter:line("M","4/4"),tempo:line("Q",""),smallest:chosen.smallest,voices:chosen.voices,
  chords,labels:{2:[this.tr("Melodi","Melody"),this.tr("Bas","Bass")],3:[this.tr("Melodi","Melody"),this.tr("Midte","Middle"),this.tr("Bas","Bass")],4:[this.tr("Sopran","Soprano"),this.tr("Alt","Alto"),this.tr("Tenor","Tenor"),this.tr("Bas","Bass")]}[chosen.voices]}};
};
// alone: this once without the AI.
VoicesWidget.prototype.work=async function(alone){
 const tr=this.tr,tune=this.tune,state=jobs.get(tune),use=chosen.by==="ai"&&!alone,ai=use?this.found:null;if(!state||state.job||use&&!ai)return;
 const job=state.job=Progress.job(this.wiki,tune),say=text=>{job.text=text;},rest=()=>job.race(new Promise(done=>setTimeout(done)));job.slow=!!ai&&Progress.slow(ai.provider);job.ai=Connection.key(ai);job.thorough=thinks(ai)&&chosen.care==="long";state.failed=null;state.said="";
 say(tr("Læser lyden …","Reading the sound …"));state.redraw();let finish=null;
 try{
  const known=this.prepare();known.fitted=new Set();known.thorough=job.thorough;const {ABC,form,lengths,info}=known,fields=this.wiki.getTiddler(tune).fields;
  const player=require("$:/plugins/huwiki/audiosuite-abc/widget.js")["forge-audio-score"].prototype,samples=Listen.mono(await job.race(player.decode.call(this,String(fields["repertoire-audio"]).trim())));
  const bars=Align.bars(known.marks,form,2.4,samples.length/Align.RATE).map((b,i)=>({...b,length:form[i].length}));
  // Lead Sheet hears single notes better, when it is installed.
  const ear="$:/plugins/huwiki/leadsheet/ear.js",Ear=$tw.modules.titles[ear]?require(ear):null,parts=Ear?2:1;let last=performance.now();
  const hear=async(work,part)=>{let step;while(!(step=work.next()).done){if(performance.now()-last<40)continue;say(tr("Lytter efter alle toner … ","Listening for every note … ")+Math.round((part+step.value)/parts*100)+" %");await rest();last=performance.now();}return step.value;};
  let cells=Voices.cells(await hear(Voices.listen(samples),0),bars,info.smallest);
  if(Ear)try{cells=Voices.gather(await hear(Ear.listen(samples,0),1),bars,info.smallest,cells);}catch(e){if(e.message!=="no-notes")throw e;}
  const draft=Voices.draft(cells,info.voices,info.key),result=draft.slice(),kept=[];
  if(ai){
   info.melody=Voices.melody(known.notes,form,info.key,info.smallest);job.total=bars.length;
   // A model on one's own computer is given less at a time, so something happens.
   const size=job.slow?2:BARS;
   for(let from=0;from<bars.length;from+=size){
    const to=Math.min(bars.length,from+size);await this.ask(ai,known,cells,from,to,result,kept,say,job);job.done=to;
    // Not one usable bar so far: more of the same will not help.
    if(kept.length===to&&to>=Math.min(BARS,bars.length))throw Error("gave-up");
   }
  }
  // A bar that got no chord symbols keeps those that are on the tune.
  for(let b=0;b<result.length;b++)if(known.chords[b]?.length&&!result[b][0].includes('"'))result[b]=result[b].map((text,v)=>v?text:Transcribe.symbols(text,known.chords[b]));
  const made=this.made(known,cells,result);finish=widget=>widget.keep(known,made,bars,kept,ai);
  const right=bars.length-kept.length,sure=made.check.heard/Math.max(1,made.check.notes);
  if(ai&&(right*2<bars.length||sure<.6)){
   state.failed={title:ai.model+tr(" kunne ikke løse opgaven ordentligt."," could not do it properly."),keep:finish,reason:right*2<bars.length?tr("Kun "+right+" af "+bars.length+" takter blev brugbare.","Only "+right+" of "+bars.length+" bars were usable."):tr("Kun "+made.check.heard+" af "+made.check.notes+" toner kan høres i optagelsen. Resten ser ud til at være gættet.","Only "+made.check.heard+" of "+made.check.notes+" notes can be heard in the recording. The rest seem to be guesses.")};finish=null;
  }
 }catch(e){
  const text={"too-long":tr("Optagelsen er over 5 minutter. Klip den kortere.","The recording is longer than 5 minutes. Cut it shorter."),silent:tr("Der er ingen lyd i optagelsen.","There is no sound in the recording."),choose:tr("Wikien må ikke læse lyden herfra. Gem optagelsen i wikien først.","The wiki may not read the sound from there. Keep the recording in the wiki first."),
   "no-bars-marked":tr("Vis først wikien, hvor takterne er i optagelsen.","First show the wiki where the bars are in the recording."),stopped:tr("Stoppet. Der er ikke lavet noget kort.","Stopped. No card was made.")}[e.message];
  if(text)state.said=text;
  else if(e.asked||e.message==="gave-up")state.failed={title:ai.model+tr(" kunne ikke løse opgaven."," could not do it."),reason:e.asked?Progress.why(e,tr):tr("Den svarede, men ingen af takterne kunne bruges. En større model klarer det ofte bedre.","It answered, but none of the bars could be used. A larger model often does better.")};
  else state.said=tr("Stemmerne kunne ikke skrives: ","The voices could not be written: ")+e.message;
 }
 state.job=null;job.end();if(finish)finish(this);state.redraw();
};
// Four bars at a time. Bars with a wrong length are sent back once. What is
// still wrong is taken from the wiki's own draft, and the card says so.
VoicesWidget.prototype.ask=async function(ai,known,cells,from,to,result,kept,say,job){
 const {ABC,info,fitted}=known,tr=this.tr,n=info.voices,where=tr("takt ","bars ")+(from+1)+"–"+to+tr(" af "," of ")+cells.length;
 const sorting=ai.model+tr(" fordeler tonerne: "," sorts the notes: ")+where+" …";
 const send=async messages=>{await job.race(Connection.turn(ai,s=>say(tr("Venter ","Waiting ")+s+tr(" sekunder, før ForgeShare tager imod igen …"," seconds until ForgeShare accepts more …"))));say(sorting);try{return await job.race(ai.ask(messages,{signal:job.signal,effort:job.thorough?undefined:"low",halted:()=>job.halted,go:()=>say(sorting),wait:()=>say(tr("Venter på, at ForgeShare bliver færdig med det forrige svar …","Waiting for ForgeShare to finish the previous answer …"))}));}catch(e){if(e.message!=="stopped")e.asked=true;throw e;}};
 const messages=Voices.question(info,cells,from,to);let bars,answer;
 try{answer=await send(messages);bars=Voices.read(answer,n,info.key);}
 catch(e){
  if(e.message==="stopped"||e.asked&&e.message!=="empty"&&!(ai.vault&&to-from===BARS))throw e;
  // A single bar that cannot be read is written by the wiki instead. When not
  // even one has gone well, the model cannot do this, and is not asked again.
  if(to-from<2){if(kept.length===from)throw Error("gave-up");kept.push(from+1);return;}
  const middle=from+Math.ceil((to-from)/2);await this.ask(ai,known,cells,from,middle,result,kept,say,job);return this.ask(ai,known,cells,middle,to,result,kept,say,job);
 }
 const judge=()=>{const lengths=Voices.problems(ABC,bars,cells,from,to,n,info.smallest),off=new Set(lengths.map(p=>p.bar));return [...lengths,...Voices.content(ABC,bars,cells,from,to,info.key,info.smallest).filter(p=>!off.has(p.bar))];};
 let wrong=judge();
 if(wrong.length){
  try{const again=Voices.read(await send([...messages,{role:"assistant",content:String(answer)},{role:"user",content:Voices.correction(wrong)}]),n,info.key);for(const b of new Set(wrong.map(p=>p.bar)))if(again[b])bars[b]=again[b];}catch(e){if(e.message==="stopped")throw e;}
  // What is only a little too long or short is made to fit, and the card says so.
  for(const p of judge())if(!p.kind&&bars[p.bar]){const text=Voices.fit(ABC,bars[p.bar][p.voice],p.wanted,info.key,info.smallest);if(text){bars[p.bar][p.voice]=text;fitted.add(p.bar+1);}}
  wrong=judge();
 }
 const bad=new Set(wrong.map(p=>p.bar));for(let b=from;b<to;b++)if(bad.has(b)){kept.push(b+1);fitted.delete(b+1);}else result[b]=bars[b];
};
// The finished score, and how well it fits the sound.
VoicesWidget.prototype.made=function(known,cells,result){
 const {ABC,info,lengths}=known,title=this.newTitle(info),abc=Voices.score({...info,title},result,lengths);
 return {title,abc,check:Voices.check(Align.notes(ABC.parseOnly(abc)[0]),cells,lengths,info.smallest)};
};
VoicesWidget.prototype.newTitle=function(info){
 const tr=this.tr,wiki=this.wiki;let title=this.tune+" · "+info.voices+tr(" stemmer"," voices");const base=title;for(let n=2;wiki.tiddlerExists(title)||wiki.isShadowTiddler(title);n++)title=base+" "+n;
 return title;
};
VoicesWidget.prototype.keep=function(known,made,bars,kept,ai){
 const tr=this.tr,wiki=this.wiki,before=wiki.getTiddler(this.tune).fields,{title,abc,check}=made,list=l=>l.join(", ");
 const text=[tr("Et udkast skrevet ud fra optagelsen til ","A draft written from the recording of ")+"[["+this.tune+"]]"+tr(" af "," by ")+(ai?ai.name+" ("+ai.model+(known.thorough?tr(", lang tænketid",", long thinking time"):"")+")":tr("wikien selv, uden AI","the wiki itself, without AI"))+".","",
  "* "+tr(check.heard+" af "+check.notes+" toner kan høres i optagelsen."+(check.doubt.length?" Se efter i takt "+list(check.doubt)+".":""),check.heard+" of "+check.notes+" notes can be heard in the recording."+(check.doubt.length?" Look at bar "+list(check.doubt)+".":"")),
  "* "+tr("Kontrollen finder toner, der er for meget. Den kan ikke se, om en tone mangler. Lyt derfor selv, især efter melodien.","The check finds notes that should not be there. It cannot see whether a note is missing. So listen yourself, above all for the melody.")];
 if(known.fitted.size)text.splice(2,0,"* "+tr("I takt "+list([...known.fitted])+" passede længden ikke helt, så wikien har rettet den til. Se efter dér.","In bar "+list([...known.fitted])+" the length was a little off, so the wiki made it fit. Look there."));
 if(kept.length)text.splice(2,0,"* "+tr("⚠ AI'en klarede "+(bars.length-kept.length)+" af "+bars.length+" takter. I takt "+list(kept)+" står wikiens eget udkast.","⚠ The AI managed "+(bars.length-kept.length)+" of "+bars.length+" bars. The wiki's own draft is in bar "+list(kept)+"."));
 wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title,tags:["ABC"],type:"text/vnd.tiddlywiki",text:text.join("\n"),"abc-source":abc,"repertoire-audio":before["repertoire-audio"],"repertoire-audio-sync":JSON.stringify(bars.map((b,i)=>({time:Math.round(b.start*1000)/1000,measure:i+1,visit:i}))),"audiosuite-view":"recording","voices-from":this.tune,"voices-by":ai?ai.provider+" "+ai.model:"wiki"},wiki.getModificationFields()));
 open.delete(this.tune);wiki.deleteTiddler("$:/temp/huwiki/ai/work/"+this.tune);this.dispatchEvent({type:"tm-navigate",navigateTo:title});
};
exports["forge-ai-voices"]=VoicesWidget;
})();
