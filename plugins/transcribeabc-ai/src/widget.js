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
const Voices=require("$:/plugins/huwiki/transcribeabc-ai/voices.js"),Connection=require("$:/plugins/huwiki/transcribeabc-ai/connection.js");
const Align=require("$:/plugins/huwiki/audiosuite-abc/align.js"),Listen=require("$:/plugins/huwiki/audiosuite-abc/listen.js");
const BARS=4,open=new Set(),chosen={voices:3,smallest:8,by:"ai"};
function VoicesWidget(tree,options){this.initialise(tree,options);}
VoicesWidget.prototype=Object.create(Widget.prototype);
VoicesWidget.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();
 const doc=this.document,box=this.box=doc.createElement("section");box.className="forge-voices";parent.insertBefore(box,next);this.domNodes.push(box);
 if($tw.browser&&doc===document)this.draw();
};
VoicesWidget.prototype.refresh=function(changed){
 const after=this.computeAttributes();if(after.tune||changed["$:/language"]){if(!this.busy){this.refreshSelf();return true;}}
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
  const toggle=button(tr("✨ Flere stemmer","✨ More voices"),"forge-voices-open",()=>{if(this.busy)return;open.has(this.tune)?open.delete(this.tune):open.add(this.tune);this.draw();});
  toggle.setAttribute("aria-expanded",String(open.has(this.tune)));box.appendChild(toggle);if(!open.has(this.tune))return;
 }
 const panel=el("div","forge-voices-panel");box.appendChild(panel);
 panel.appendChild(el("p","",tr("Wikien lytter efter alle toner i optagelsen, takt for takt. Din AI fordeler dem i stemmer. Du får et nyt kort, og dette nummer bliver ikke ændret.","The wiki listens for every note in the recording, bar by bar. Your AI sorts them into voices. You get a new card, and this tune is not changed.")));
 const row=el("div","forge-voices-row"),pick=(label,list,value,set)=>{const l=el("label","",label+" "),s=el("select");for(const [v,t] of list){const o=el("option","",t);o.value=v;s.appendChild(o);}s.value=String(value);s.onchange=()=>set(s.value);l.appendChild(s);row.appendChild(l);return s;};
 pick(tr("Stemmer","Voices"),[["2",tr("2: melodi og bas","2: melody and bass")],["3",tr("3: melodi, midte og bas","3: melody, middle and bass")],["4",tr("4: sopran, alt, tenor og bas","4: soprano, alto, tenor and bass")]],chosen.voices,v=>{chosen.voices=Number(v);});
 pick(tr("Mindste node","Smallest note"),[["8","1/8"],["16","1/16"]],chosen.smallest,v=>{chosen.smallest=Number(v);});
 pick(tr("Fordelt af","Sorted by"),[["ai",tr("din AI","your AI")],["wiki",tr("wikien selv, uden AI","the wiki itself, without AI")]],chosen.by,v=>{chosen.by=v;this.draw();});
 panel.appendChild(row);
 const who=el("p","forge-voices-help");panel.appendChild(who);
 const write=button(tr("Skriv stemmerne","Write the voices"),"forge-voices-write",()=>this.work(write)),links=el("div","forge-voices-row");links.appendChild(write);panel.appendChild(links);
 this.say=el("p","forge-voices-say");this.say.setAttribute("role","status");panel.appendChild(this.say);
 if(chosen.by==="wiki"){who.textContent=tr("Et groft udkast: den øverste tone bliver melodi og den nederste bas. Intet forlader din browser.","A rough draft: the highest note becomes the melody and the lowest the bass. Nothing leaves your browser.");return;}
 links.appendChild(button(tr("Skift AI","Change AI"),"",()=>this.dispatchEvent({type:"tm-navigate",navigateTo:"HUWiki AI · Forbindelser"})));
 who.textContent=tr("Ser efter din AI-forbindelse …","Looking for your AI connection …");
 write.disabled=true;
 const alive=()=>who.isConnected;
 const look=async()=>{
  const c=await Connection.current();if(!alive())return true;this.found=c;write.disabled=!c||this.busy;join.hidden=true;
  if(c)who.textContent="✓ "+c.name+" · "+c.model+". "+tr("Din AI får en liste over de toner, wikien hører, ikke lyden. Det kan koste lidt af din API-saldo.","Your AI is given a list of the notes the wiki hears, not the sound. It may cost a little API credit.");
  return !!c;
 };
 const join=button(tr("Brug mine AI'er fra ForgeShare","Use my AIs from ForgeShare"),"forge-voices-write",async()=>{
  join.hidden=true;try{await Connection.join(text=>{who.textContent=text;},alive);}catch(e){this.say.textContent=e.message;join.hidden=false;return;}
  if(!await look()&&alive())explain();
 });join.hidden=true;links.insertBefore(join,write);
 const explain=async()=>{
  const state=await Connection.state();if(!alive())return;join.hidden=state!=="ask";
  who.textContent=state==="ask"?tr("Wikien kan bruge de AI'er, du har i ForgeShare. Du giver lov én gang. Nøglerne bliver i ForgeShare.","The wiki can use the AIs you have in ForgeShare. You allow it once. The keys stay in ForgeShare.")
   :state==="empty"?tr("Der er ingen AI i ForgeShare endnu. Vælg Forbindelser → Åbn nøgleboks → Tilføj en AI. Så er den klar her.","There is no AI in ForgeShare yet. Choose Connections → Open vault → Add an AI. It is then ready here.")
   :tr("Der er ingen AI-forbindelse endnu. Åbn wikien fra ForgeShare, eller vælg en AI under Skift AI.","There is no AI connection yet. Open the wiki from ForgeShare, or choose an AI under Change AI.");
  // An AI that is added meanwhile is noticed.
  if(state==="empty")while(alive()){await new Promise(done=>setTimeout(done,4000));if(!alive()||await look())return;}
 };
 look().then(found=>{if(!found)explain();});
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
 return {ABC,form,marks,notes:Align.perform(Align.notes(ABC.parseOnly(source)[0]),written,form),lengths:form.map(f=>f.length),info:{key:key[1]+(key[2]||""),meter:line("M","4/4"),tempo:line("Q",""),smallest:chosen.smallest,voices:chosen.voices,
  labels:{2:[this.tr("Melodi","Melody"),this.tr("Bas","Bass")],3:[this.tr("Melodi","Melody"),this.tr("Midte","Middle"),this.tr("Bas","Bass")],4:[this.tr("Sopran","Soprano"),this.tr("Alt","Alto"),this.tr("Tenor","Tenor"),this.tr("Bas","Bass")]}[chosen.voices]}};
};
VoicesWidget.prototype.work=async function(write){
 if(this.busy)return;const tr=this.tr,say=text=>{this.say.textContent=text;},ai=chosen.by==="ai"?this.found:null;if(chosen.by==="ai"&&!ai)return;
 this.busy=true;write.disabled=true;
 try{
  const known=this.prepare(),{ABC,form,lengths,info}=known,fields=this.wiki.getTiddler(this.tune).fields;
  say(tr("Læser lyden …","Reading the sound …"));
  const player=require("$:/plugins/huwiki/audiosuite-abc/widget.js")["forge-audio-score"].prototype,samples=Listen.mono(await player.decode.call(this,String(fields["repertoire-audio"]).trim()));
  const bars=Align.bars(known.marks,form,2.4,samples.length/Align.RATE).map((b,i)=>({...b,length:form[i].length}));
  const work=Voices.listen(samples);let state,last=performance.now();
  while(!(state=work.next()).done){if(performance.now()-last<40)continue;say(tr("Lytter efter alle toner … ","Listening for every note … ")+Math.round(state.value*100)+" %");await new Promise(done=>setTimeout(done));last=performance.now();}
  const cells=Voices.cells(state.value,bars,info.smallest),draft=Voices.draft(cells,info.voices,info.key),result=draft.slice(),kept=[];
  if(ai){
   info.melody=Voices.melody(known.notes,form,info.key,info.smallest);
   for(let from=0;from<bars.length;from+=BARS)await this.ask(ai,known,cells,from,Math.min(bars.length,from+BARS),result,kept,say);
  }
  this.keep(known,cells,bars,result,kept,ai);
 }catch(e){
  const text={"too-long":tr("Optagelsen er over 5 minutter. Klip den kortere.","The recording is longer than 5 minutes. Cut it shorter."),silent:tr("Der er ingen lyd i optagelsen.","There is no sound in the recording."),choose:tr("Wikien må ikke læse lyden herfra. Gem optagelsen i wikien først.","The wiki may not read the sound from there. Keep the recording in the wiki first."),
   "no-bars-marked":tr("Vis først wikien, hvor takterne er i optagelsen.","First show the wiki where the bars are in the recording."),"not-json":tr("AI'en svarede ikke med noder. Prøv igen, eller vælg en større model.","The AI did not answer with notes. Try again, or choose a larger model."),"no-bars":tr("AI'en svarede ikke med noder. Prøv igen, eller vælg en større model.","The AI did not answer with notes. Try again, or choose a larger model.")}[e.message];
  say(text||(e.asked?tr("AI'en svarede ikke: ","The AI did not answer: "):tr("Stemmerne kunne ikke skrives: ","The voices could not be written: "))+e.message);
 }finally{this.busy=false;write.disabled=false;}
};
// Four bars at a time. Bars with a wrong length are sent back once. What is
// still wrong is taken from the wiki's own draft, and the card says so.
VoicesWidget.prototype.ask=async function(ai,known,cells,from,to,result,kept,say){
 const {ABC,info}=known,tr=this.tr,n=info.voices,where=tr("takt ","bars ")+(from+1)+"–"+to+tr(" af "," of ")+cells.length;
 const send=async messages=>{await Connection.turn(ai,s=>say(tr("Venter ","Waiting ")+s+tr(" sekunder, før ForgeShare tager imod igen …"," seconds until ForgeShare accepts more …")));say(ai.model+tr(" fordeler tonerne: "," sorts the notes: ")+where+" …");try{return await ai.ask(messages);}catch(e){e.asked=true;throw e;}};
 const messages=Voices.question(info,cells,from,to);let bars,answer;
 try{answer=await send(messages);bars=Voices.read(answer,n);}
 catch(e){
  if(to-from<2||e.asked&&!(ai.vault&&to-from===BARS))throw e;
  const middle=from+Math.ceil((to-from)/2);await this.ask(ai,known,cells,from,middle,result,kept,say);return this.ask(ai,known,cells,middle,to,result,kept,say);
 }
 let wrong=Voices.problems(ABC,bars,cells,from,to,n,info.smallest);
 if(wrong.length){
  try{const again=Voices.read(await send([...messages,{role:"assistant",content:String(answer)},{role:"user",content:Voices.correction(wrong)}]),n);for(const b of new Set(wrong.map(p=>p.bar)))if(again[b])bars[b]=again[b];}catch(e){}
  wrong=Voices.problems(ABC,bars,cells,from,to,n,info.smallest);
 }
 const bad=new Set(wrong.map(p=>p.bar));for(let b=from;b<to;b++)if(bad.has(b))kept.push(b+1);else result[b]=bars[b];
};
VoicesWidget.prototype.keep=function(known,cells,bars,result,kept,ai){
 const tr=this.tr,{ABC,info,lengths}=known,wiki=this.wiki,before=wiki.getTiddler(this.tune).fields;let title=this.tune+" · "+info.voices+tr(" stemmer"," voices");const base=title;for(let n=2;wiki.tiddlerExists(title)||wiki.isShadowTiddler(title);n++)title=base+" "+n;
 const abc=Voices.score({...info,title},result,lengths),check=Voices.check(Align.notes(ABC.parseOnly(abc)[0]),cells,lengths,info.smallest),list=l=>l.join(", ");
 const text=[tr("Et udkast skrevet ud fra optagelsen til ","A draft written from the recording of ")+"[["+this.tune+"]]"+tr(" af "," by ")+(ai?ai.name+" ("+ai.model+")":tr("wikien selv, uden AI","the wiki itself, without AI"))+".","",
  "* "+tr(check.heard+" af "+check.notes+" toner kan høres i optagelsen."+(check.doubt.length?" Se efter i takt "+list(check.doubt)+".":""),check.heard+" of "+check.notes+" notes can be heard in the recording."+(check.doubt.length?" Look at bar "+list(check.doubt)+".":"")),
  "* "+tr("Kontrollen finder toner, der er for meget. Den kan ikke se, om en tone mangler. Lyt derfor selv, især efter melodien.","The check finds notes that should not be there. It cannot see whether a note is missing. So listen yourself, above all for the melody.")];
 if(kept.length)text.push("* "+tr("AI'ens svar passede ikke i takt "+list(kept)+". Dér står wikiens eget udkast.","The AI's answer did not fit in bar "+list(kept)+". The wiki's own draft is there."));
 wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title,tags:["ABC"],type:"text/vnd.tiddlywiki",text:text.join("\n"),"abc-source":abc,"repertoire-audio":before["repertoire-audio"],"repertoire-audio-sync":JSON.stringify(bars.map((b,i)=>({time:Math.round(b.start*1000)/1000,measure:i+1,visit:i}))),"audiosuite-view":"recording","voices-from":this.tune,"voices-by":ai?ai.provider+" "+ai.model:"wiki"},wiki.getModificationFields()));
 open.delete(this.tune);wiki.deleteTiddler("$:/temp/huwiki/ai/work/"+this.tune);this.dispatchEvent({type:"tm-navigate",navigateTo:title});if(this.box.isConnected)this.draw();
};
exports["forge-ai-voices"]=VoicesWidget;
})();
