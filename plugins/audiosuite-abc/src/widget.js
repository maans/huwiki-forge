(function(){
"use strict";
// <$forge-audio-score tune="ABC tiddler" src="./recording.mp3" note="..."/>
// The selected passage lives in the note's start-seconds and end-seconds, the
// same fields AudioSuite's waveform uses. Bar times live in a separate tiddler,
// in ABC Musik's format, so marking bars never redraws the note being used.
const Widget=require("$:/core/modules/widgets/widget.js").widget;
const Align=require("$:/plugins/huwiki/audiosuite-abc/align.js");
const SVG="http://www.w3.org/2000/svg";
function optional(name){return $tw.modules.titles[name]?require(name):null;}
function AudioScore(tree,options){this.initialise(tree,options);}
AudioScore.prototype=Object.create(Widget.prototype);
AudioScore.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.children=[];
 const doc=this.document,box=doc.createElement("section");
 box.className="forge-score";parent.insertBefore(box,next);this.domNodes.push(box);
 if(!$tw.browser||doc!==document)return;
 const da=this.wiki.getTiddlerText("$:/language","").startsWith("$:/languages/da");
 const tr=this.tr=(d,e)=>da?d:e;
 const el=(tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
 const button=(text,title,action,cls)=>{const b=el("button","forge-score-button "+(cls||""),text);b.type="button";if(title)b.title=title;b.onclick=action;return b;};
 const fail=text=>{const p=el("p","forge-score-problem",text);p.setAttribute("role","status");box.appendChild(p);};
 const tools=optional("$:/plugins/huwiki/abc/loader.js"),Plan=optional("$:/plugins/huwiki/abc/repeat-plan.js"),Recording=optional("$:/plugins/huwiki/abc/mini-recording.js");
 if(!tools||!Plan||!Recording)return fail(tr("Installér ABC Musik, og genåbn wikien.","Install ABC Music and reopen the wiki."));
 const tuneTitle=this.getAttribute("tune","");
 this.source=tuneTitle?tools.getSource(this.wiki,tuneTitle):"";
 this.noteTitle=this.getAttribute("note",this.getVariable("currentTiddler"));
 this.syncTitle=Recording.syncTitle(this.noteTitle);
 if(!this.source)return fail(tr("Vælg en melodi med tune=\"…\". Den skal være skrevet i ABC.","Choose a tune with tune=\"…\". It must be written in ABC."));
 let ABC,tune;
 try{
  ABC=require("$:/plugins/huwiki/abc/vendor/abcjs.js");
  const plan=Plan.build(ABC,this.source,null);
  tune=ABC.parseOnly(this.source)[0];
  if(!plan.order.length)throw Error();
  this.form=Align.form(plan);
  this.charMeasure=new Map();
  for(const voice of Plan.collect(tune).voices)voice.measures.forEach((m,i)=>m.events.forEach(e=>{if(e.el_type==="note")this.charMeasure.set(e.startChar,i+1);}));
 }catch(e){return fail(tr("Noderne kan ikke læses.","The notation cannot be read."));}
 let bpm=0;try{bpm=tune.getBpm();}catch(e){}
 const beat=(()=>{try{return tune.getBeatLength();}catch(e){return .25;}})();
 this.secondsPerWhole=60/(bpm>0?bpm:120)/(beat||.25);
 this.notes=()=>Align.notes(ABC.parseOnly(this.source)[0]);
 this.history=[];this.rects=[];this.visit=-1;this.pending=-1;

 // Score first, then the tools musicians use most, then the recording itself.
 this.paper=el("div","forge-score-paper");box.appendChild(this.paper);
 const bar=el("div","forge-score-tools");box.appendChild(bar);
 this.playButton=button("",tr("Mellemrum virker, når knappen er valgt","Space works while this button is selected"),()=>this.toggle(),"forge-score-play");
 this.loopButton=button(tr("🔁 Gentag","🔁 Loop"),tr("Gentag de valgte takter","Repeat the selected bars"),()=>{this.loop=!this.loop;this.loopButton.setAttribute("aria-pressed",String(this.loop));if(this.loop&&!this.selection()&&this.visit>=0)this.select(this.visit,this.visit);this.show();});
 this.loopButton.setAttribute("aria-pressed","false");
 const speed=el("label","forge-score-speed",tr("Tempo ","Speed "));
 this.speed=el("select");for(const v of [50,60,70,80,90,100]){const o=el("option","",v+" %");o.value=String(v/100);this.speed.appendChild(o);}
 this.speed.value="1";this.speed.onchange=()=>this.applySpeed();speed.appendChild(this.speed);
 this.wholeButton=button(tr("Hele stykket","Whole piece"),tr("Fjern markeringen af takter","Clear the selected bars"),()=>this.clear());
 bar.append(this.playButton,this.loopButton,speed,this.wholeButton);
 this.status=el("p","forge-score-status");box.appendChild(this.status);
 const help=el("p","forge-score-help",tr("Klik på en takt for at høre den i optagelsen. Træk hen over flere takter for at vælge et stykke.","Click a bar to hear it in the recording. Drag across several bars to select a passage."));
 box.appendChild(help);

 const adjust=this.adjust=el("details","forge-score-adjust");
 adjust.appendChild(el("summary","",tr("Få noder og optagelse til at passe sammen","Match the notation to the recording")));
 this.message=el("p","forge-score-message");this.message.setAttribute("role","status");
 this.findButton=button(tr("Find takterne automatisk","Find the bars automatically"),tr("Sammenligner tonerne i noderne med optagelsen. Alt sker i din browser.","Compares the written notes with the recording. Everything happens in your browser."),()=>this.find(),"forge-score-find");
 this.markButton=button("",tr("Tryk, når du hører takten begynde","Press when you hear the bar begin"),()=>this.mark());
 this.undoButton=button(tr("Fortryd","Undo"),"",()=>this.undo());
 this.resetButton=button(tr("Fjern alle","Remove all"),tr("Fjern alle placerede takter","Remove every placed bar"),()=>this.store([]));
 const actions=el("div","forge-score-tools");actions.append(this.findButton,this.markButton,this.undoButton,this.resetButton);
 adjust.append(this.message,actions,el("p","forge-score-help",tr("Er en takt placeret forkert? Klik på den i noderne, afspil lidt før, og tryk på knappen, når du hører den begynde. Du kan også trykke dig gennem hele stykket.","Is a bar in the wrong place? Click it in the score, play from just before it and press the button when you hear it begin. You can also tap through the whole piece.")));
 adjust.addEventListener("toggle",()=>{if(adjust.open&&this.pending<0)this.pending=0;this.show();});
 box.appendChild(adjust);

 const audio=this.audio=this.makeChildWidget({type:"forge-audio",attributes:{
  src:{type:"string",value:this.getAttribute("src","")},note:{type:"string",value:this.noteTitle},
  speech:{type:"string",value:this.getAttribute("speech","")}},children:[]});
 this.children=[audio];audio.render(box,null);
 const player=this.player=audio.player;
 if(!player){bar.hidden=adjust.hidden=help.hidden=true;}
 else for(const type of ["play","pause","seeked","loadedmetadata","ratechange","timeupdate"])player.addEventListener(type,()=>{
  if(!this.player)return;
  waveform();
  if(type==="loadedmetadata"){this.applySpeed();this.measureTimes();}
  this.follow();if(type!=="timeupdate")this.show();if(!player.paused)this.run();
 });
 const waveform=()=>{const e=audio.editor;if(!e||e.forgeScore)return;e.forgeScore=true;const play=e._playRegion;e._playRegion=function(){const r=play.call(this);setTimeout(()=>self.run());return r;};};
 const self=this;this.waveform=waveform;
 this.drawScore=()=>this.draw(ABC);
 this.measureTimes();this.drawScore();
 this.observer=new ResizeObserver(()=>{
  const width=this.paper.clientWidth;
  if(width&&Math.abs(width-this.drawnWidth)>24){clearTimeout(this.resizing);this.resizing=setTimeout(()=>this.player!==undefined&&this.drawScore(),120);}
 });
 this.observer.observe(this.paper);
 this.show();
};

// ---- Drawing -----------------------------------------------------------
AudioScore.prototype.draw=function(ABC){
 const paper=this.paper,width=this.drawnWidth=paper.clientWidth||700,small=width<560;
 paper.textContent="";
 const page=this.document.createElement("div");paper.appendChild(page);
 const scale=small?.85:1,staffwidth=Math.max(260,(Math.min(width,1000)-(small?12:30))/scale);
 const tune=ABC.renderAbc(page,this.source,{add_classes:true,staffwidth,scale,
  paddingleft:small?4:12,paddingright:small?4:12,paddingtop:6,paddingbottom:6,
  wrap:{minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:small?2:4}})[0];
 const svg=page.querySelector("svg");this.rects=[];this.svg=svg;if(!svg)return;
 // Show exactly the drawn music, whatever scale and margins the engraver chose.
 const drawn=svg.getBBox(),pad=8/scale;
 svg.setAttribute("viewBox",[drawn.x-pad,drawn.y-pad,drawn.width+2*pad,drawn.height+2*pad].join(" "));
 svg.style.cssText="width:"+Math.min(width-2,(drawn.width+2*pad)*scale)+"px;height:auto;max-width:100%";
 page.style.cssText="";
 const wrappers=[...svg.querySelectorAll(".abcjs-staff-wrapper")];
 const boxOf=event=>{const nodes=(event.abselem?.elemset||[]).filter(n=>n&&n.getBBox);if(!nodes.length)return null;
  const all=nodes.map(n=>n.getBBox());return {left:Math.min(...all.map(b=>b.x)),right:Math.max(...all.map(b=>b.x+b.width))};};
 (tune.lines||[]).filter(line=>line.staff).forEach((line,index)=>{
  const system=wrappers[index];if(!system)return;
  const area=system.getBBox(),voice=line.staff[0].voices[0];
  let left=null,measure=0;
  for(const event of voice){
   const box=boxOf(event);if(!box)continue;
   if(event.el_type==="note"){
    const own=this.charMeasure.get(event.startChar);
    if(own){measure=own;if(left===null)left=box.left-6;}
   }else if(event.el_type==="bar"){
    if(measure)this.addBar(measure,left,box.right,area);
    left=box.right;measure=0;
   }
  }
  if(measure)this.addBar(measure,left,area.x+area.width,area);
 });
 this.cursor=this.document.createElementNS(SVG,"line");this.cursor.setAttribute("class","forge-score-cursor");
 this.cursor.setAttribute("visibility","hidden");svg.appendChild(this.cursor);
 this.lastKey="";this.follow();this.show();
};
AudioScore.prototype.addBar=function(measure,left,right,area){
 const rect=this.document.createElementNS(SVG,"rect"),tr=this.tr;
 const values={x:left,y:area.y-3,width:Math.max(4,right-left),height:area.height+6,rx:3,class:"forge-score-bar",tabindex:0,role:"button","aria-label":tr("Takt ","Bar ")+measure,"data-measure":measure};
 for(const [k,v] of Object.entries(values))rect.setAttribute(k,String(v));
 const item={measure,rect,left,right,top:area.y-3,bottom:area.y+area.height+3};
 rect.addEventListener("pointerdown",event=>{
  if(event.button)return;
  // Touch keeps the pointer on the first bar unless it is released.
  if(rect.hasPointerCapture&&rect.hasPointerCapture(event.pointerId))rect.releasePointerCapture(event.pointerId);
  this.dragging={from:measure,to:measure,extend:event.shiftKey};this.preview();
 });
 rect.addEventListener("pointerenter",()=>{if(this.dragging){this.dragging.to=measure;this.preview();}});
 rect.addEventListener("pointerup",event=>{event.preventDefault();this.finishDrag();});
 rect.addEventListener("keydown",event=>{
  if(event.key!=="Enter"&&event.key!==" ")return;
  event.preventDefault();event.stopPropagation();this.dragging={from:measure,to:measure,extend:event.shiftKey};this.finishDrag();
 });
 this.svg.appendChild(rect);this.rects.push(item);
 if(!this.cancelDrag){
  this.cancelDrag=event=>{if(this.dragging&&!(event.target.closest&&event.target.closest(".forge-score-bar"))){this.dragging=null;this.show();}};
  this.document.addEventListener("pointerup",this.cancelDrag);this.document.addEventListener("pointercancel",this.cancelDrag);
 }
};
AudioScore.prototype.preview=function(){
 const low=Math.min(this.dragging.from,this.dragging.to),high=Math.max(this.dragging.from,this.dragging.to);
 for(const b of this.rects)b.rect.classList.toggle("forge-score-chosen",b.measure>=low&&b.measure<=high);
};
AudioScore.prototype.finishDrag=function(){
 const drag=this.dragging;this.dragging=null;if(!drag||!this.player)return;
 const old=this.selection();
 if(drag.extend&&old){
  const all=this.bars.filter(b=>b.measure===drag.to),near=all.sort((a,b)=>Math.abs(a.visit-old.from)-Math.abs(b.visit-old.from))[0];
  if(near)this.select(Math.min(old.from,near.visit),Math.max(old.to,near.visit),true);
  return;
 }
 const low=Math.min(drag.from,drag.to),high=Math.max(drag.from,drag.to);
 // Clicking the same bar again goes to the next time it is played.
 const same=old&&low===high&&old.from===old.to&&this.bars[old.from].measure===low;
 const from=Align.choose(this.bars,low,same?old.from:old?old.from-1:-1);
 if(from<0)return;
 let to=from;
 if(high!==low){const end=this.bars.find(b=>b.visit>from&&b.measure===high);if(end)to=end.visit;}
 if(this.adjust.open){this.pending=from;}
 this.select(from,to,true);
};

// ---- Times and selection ----------------------------------------------
AudioScore.prototype.marks=function(){
 const t=this.wiki.getTiddler(this.syncTitle);
 try{const x=JSON.parse(t&&t.fields["repertoire-audio-sync"]||"[]");return Array.isArray(x)?x.filter(m=>m&&Number.isFinite(m.time)&&m.time>=0&&Number.isInteger(m.measure)):[];}catch(e){return [];}
};
AudioScore.prototype.measureTimes=function(){
 const duration=this.player&&Number.isFinite(this.player.duration)?this.player.duration:0;
 this.bars=Align.bars(this.marks(),this.form,this.secondsPerWhole,duration);
};
AudioScore.prototype.region=function(){
 const f=this.wiki.getTiddler(this.noteTitle)?.fields||{},start=Number(f["start-seconds"])||0,end=Number(f["end-seconds"])||0;
 return end>start?{start,end}:null;
};
// Bars that are mostly inside the passage, also when it was drawn in the waveform.
AudioScore.prototype.selection=function(){
 const r=this.region();if(!r)return null;
 const inside=this.bars.filter(b=>{const shared=Math.min(b.end,r.end)-Math.max(b.start,r.start);return shared>.5*Math.min(b.end-b.start,r.end-r.start)&&shared>0;});
 return inside.length?{from:inside[0].visit,to:inside[inside.length-1].visit}:null;
};
AudioScore.prototype.setRegion=function(start,end){
 const utils=require("$:/plugins/NoteStreams/AudioSuite/js/audio-utils.js"),old=this.wiki.getTiddler(this.noteTitle);if(!old)return;
 const fields={};
 for(const [name,value] of [["start",start],["end",end]]){
  const s=value===undefined?undefined:utils.toMillisPrecision(value);
  fields[name+"-seconds"]=s===undefined?undefined:String(s);fields[name+"-timecode"]=s===undefined?undefined:utils.formatTime(s);
 }
 if(Object.keys(fields).every(k=>old.fields[k]===fields[k]))return;
 this.wiki.addTiddler(new $tw.Tiddler(old,fields));
};
AudioScore.prototype.select=function(from,to,play){
 const a=this.bars[from],b=this.bars[to];
 if(!(b.end>a.start)){this.status.textContent=this.tr("Takten ligger efter optagelsens slutning.","That bar is after the end of the recording.");return;}
 this.setRegion(a.start,b.end);
 // A single bar is a starting point. A longer selection is a passage.
 this.stopAt=to>from||this.loop?b.end:null;
 if(play){this.player.currentTime=a.start;this.start();this.follow();}
 this.show();
};
AudioScore.prototype.clear=function(){this.stopAt=null;this.setRegion(undefined,undefined);this.show();};

// ---- Playback ----------------------------------------------------------
AudioScore.prototype.applySpeed=function(){if(!this.player)return;this.player.preservesPitch=true;this.player.defaultPlaybackRate=this.player.playbackRate=Number(this.speed.value)||1;};
AudioScore.prototype.start=function(){
 const p=this.player.play();
 if(p)p.catch(e=>{if(this.player&&e.name!=="AbortError")this.status.textContent=this.tr("Optagelsen kan ikke afspilles.","The recording cannot be played.");});
};
AudioScore.prototype.toggle=function(){
 const player=this.player;if(!player)return;
 if(!player.paused){player.pause();return;}
 const r=this.region(),s=this.selection();
 this.stopAt=null;
 if(r&&(this.loop||s&&s.to>s.from)){
  this.stopAt=r.end;if(player.currentTime<r.start-.01||player.currentTime>=r.end-.03)player.currentTime=r.start;
 }else if(player.ended)player.currentTime=0;
 this.start();
};
AudioScore.prototype.run=function(){
 if(this.frame)return;
 const step=()=>{
  this.frame=0;const player=this.player,editor=this.audio.editor;if(!player)return;
  this.follow();
  if(!player.paused||editor&&editor._isPlayingRegion)this.frame=requestAnimationFrame(step);
 };
 this.frame=requestAnimationFrame(step);
};
AudioScore.prototype.time=function(){
 const editor=this.audio.editor;
 return editor&&editor._isPlayingRegion?Number(editor._regionPlayhead)||0:this.player.currentTime;
};
AudioScore.prototype.follow=function(){
 const player=this.player;if(!player||!this.bars)return;
 if(!player.paused){
  const r=this.region();
  if(this.loop&&r&&player.currentTime>=r.end)player.currentTime=r.start;
  else if(!this.loop&&this.stopAt!==null&&this.stopAt!==undefined&&player.currentTime>=this.stopAt){const end=this.stopAt;this.stopAt=null;player.pause();player.currentTime=Math.max(0,end-.001);}
 }
 const time=this.time(),visit=Align.at(this.bars,time),bar=this.bars[visit],changed=visit!==this.visit;
 this.visit=visit;
 const at=bar&&this.rects.find(b=>b.measure===bar.measure);
 if(this.cursor){
  if(at){
   const x=at.left+(at.right-at.left)*Math.min(1,(time-bar.start)/(bar.end-bar.start||1));
   for(const [k,v] of [["x1",x],["x2",x],["y1",at.top],["y2",at.bottom],["visibility","visible"]])this.cursor.setAttribute(k,v);
  }else this.cursor.setAttribute("visibility","hidden");
 }
 if(changed){
  for(const b of this.rects)b.rect.classList.toggle("forge-score-now",b===at);
  if(at&&!player.paused){const box=at.rect.getBoundingClientRect();if(box.bottom>innerHeight||box.top<0)at.rect.scrollIntoView({block:"nearest",behavior:"smooth"});}
  this.showStatus();
 }
};

// ---- Placing the bars --------------------------------------------------
AudioScore.prototype.store=function(marks,keepHistory){
 if(!keepHistory){this.history.push(this.marks());if(this.history.length>100)this.history.shift();}
 const chosen=this.selection(),old=this.wiki.getTiddler(this.syncTitle);
 const order=JSON.stringify(this.form.map(b=>b.measure));
 this.wiki.addTiddler(new $tw.Tiddler(old||{title:this.syncTitle},{"repertoire-audio-sync":JSON.stringify(marks),"repertoire-audio-order":order}));
 this.measureTimes();
 if(chosen&&this.bars[chosen.to].end>this.bars[chosen.from].start)this.setRegion(this.bars[chosen.from].start,this.bars[chosen.to].end);
 this.visit=-2;this.follow();this.show();
};
AudioScore.prototype.undo=function(){if(this.history.length){this.store(this.history.pop(),true);this.message.textContent=this.tr("Fortrudt.","Undone.");}};
AudioScore.prototype.mark=function(){
 const visit=Math.max(0,this.pending),bar=this.form[visit];if(!bar||!this.player)return;
 const time=Math.round(this.player.currentTime*1000)/1000;
 // A new mark replaces marks that would now be out of order.
 const marks=Align.downbeats(this.marks(),this.form).filter(m=>m.visit<visit?m.time<time:m.visit>visit&&m.time>time).map(m=>({time:m.time,measure:this.form[m.visit].measure,visit:m.visit}));
 marks.push({time,measure:bar.measure,visit});marks.sort((a,b)=>a.visit-b.visit);
 this.pending=Math.min(this.form.length-1,visit+1);
 this.message.textContent=this.tr("Takt ","Bar ")+bar.measure+this.tr(" begynder ved "," begins at ")+time.toFixed(2).replace(".",this.tr(",","."))+" s.";
 this.store(marks);
};
AudioScore.prototype.find=async function(){
 const tr=this.tr,buffer=this.audio.editor&&this.audio.editor._audioBuffer;
 if(!buffer){this.message.textContent=this.audio.editor?tr("Optagelsen indlæses stadig. Prøv igen om lidt.","The recording is still loading. Try again shortly."):tr("Vælg først lydfilen under noderne. Browseren skal have lov til at læse den.","First choose the audio file below the score. The browser needs permission to read it.");return;}
 this.findButton.disabled=true;
 try{
  // Average down to about 11 kHz mono: plenty for pitches and attacks.
  const ratio=buffer.sampleRate/Align.RATE,samples=new Float32Array(Math.floor(buffer.length/ratio));
  for(let c=0;c<buffer.numberOfChannels;c++){
   const data=buffer.getChannelData(c);
   for(let i=0;i<samples.length;i++){const a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio));let sum=0;for(let k=a;k<b;k++)sum+=data[k];samples[i]+=sum/(b-a)/buffer.numberOfChannels;}
  }
  const work=Align.follow(samples,this.notes(),this.form);let state,last=performance.now();
  while(!(state=work.next()).done){
   if(performance.now()-last<40)continue;
   this.message.textContent=tr("Lytter efter takterne … ","Listening for the bars … ")+Math.round(Math.min(.99,state.value)*100)+" %";
   await new Promise(done=>setTimeout(done));last=performance.now();
   if(!this.player)return;
  }
  const result=state.value;this.store(result.marks);this.pending=0;
  let text=tr("Alle "+result.marks.length+" takter er placeret. Lyt efter, og ret dem, der ikke passer.","All "+result.marks.length+" bars are placed. Listen, and correct any that do not fit.");
  if(result.quality>.65)text=tr("Optagelsen ligner ikke noderne ret meget. Kontrollér takterne, eller tryk Fortryd.","The recording is not much like the notation. Check the bars, or press Undo.");
  else if(result.shift){const n=Math.abs(result.shift);text+=" "+tr("Optagelsen lyder "+n+(n===1?" halvtone ":" halvtoner ")+(result.shift>0?"højere":"lavere")+" end noderne.","The recording sounds "+n+(n===1?" semitone ":" semitones ")+(result.shift>0?"higher":"lower")+" than written.");}
  this.message.textContent=text;
 }catch(e){
  this.message.textContent={
   "silent":tr("Der er ingen lyd at finde takter i.","There is no sound to find bars in."),
   "too-long":tr("Optagelsen er over 10 minutter. Placér takterne med knappen.","The recording is longer than 10 minutes. Place the bars with the button."),
   "no-notes":tr("Melodien har ingen toner.","The tune has no notes.")
  }[e.message]||tr("Takterne blev ikke fundet. Placér dem med knappen.","The bars were not found. Place them with the button.");
 }finally{this.findButton.disabled=false;this.show();}
};

// ---- Texts -------------------------------------------------------------
AudioScore.prototype.showStatus=function(){
 const tr=this.tr,bar=this.bars[this.visit],s=this.selection(),parts=[];
 if(bar){
  const times=this.bars.filter(b=>b.measure===bar.measure);
  parts.push(tr("Takt ","Bar ")+bar.measure+(times.length>1?tr(" ("+(times.indexOf(bar)+1)+". gang)"," (time "+(times.indexOf(bar)+1)+")"):""));
 }
 if(s){const a=this.bars[s.from].measure,b=this.bars[s.to].measure;parts.push(tr("Valgt: takt ","Selected: bar ")+a+(s.to>s.from?"–"+b:""));}
 if(!this.bars.some(b=>b.exact))parts.push(tr("Takterne er kun anslået. Åbn feltet herunder for at få dem til at passe.","The bars are only estimated. Open the section below to match them."));
 this.status.textContent=parts.join(" · ");
};
AudioScore.prototype.show=function(){
 if(!this.playButton)return;
 const tr=this.tr,s=this.selection(),player=this.player;
 for(const b of this.rects)b.rect.classList.toggle("forge-score-chosen",!!s&&this.bars.slice(s.from,s.to+1).some(x=>x.measure===b.measure));
 const passage=s&&(this.loop||s.to>s.from);
 this.playButton.textContent=player&&!player.paused?tr("⏸ Pause","⏸ Pause"):passage?tr("▶ Afspil valgte takter","▶ Play selected bars"):tr("▶ Afspil","▶ Play");
 this.wholeButton.disabled=!this.region();
 const at=this.form[Math.max(0,this.pending)],placed=this.bars.filter(b=>b.exact).length;
 this.markButton.textContent=tr("Takt ","Bar ")+(at?at.measure:1)+tr(" begynder nu"," begins now");
 this.undoButton.disabled=!this.history.length;this.resetButton.disabled=!placed;
 if(!this.message.textContent)this.message.textContent=placed?tr(placed+" af "+this.form.length+" takter er placeret.",placed+" of "+this.form.length+" bars are placed."):tr("Ingen takter er placeret endnu.","No bars are placed yet.");
 this.showStatus();
};
AudioScore.prototype.refresh=function(changed){
 const attrs=this.computeAttributes(),tune=this.getAttribute("tune","");
 if(attrs.tune||attrs.src||attrs.note||attrs.speech||changed["$:/language"]||changed[tune]||(!this.player&&changed[this.noteTitle])){this.refreshSelf();return true;}
 const result=this.refreshChildren(changed);
 if(this.player&&changed[this.syncTitle]){this.measureTimes();this.visit=-2;this.follow();}
 if(this.player&&(changed[this.syncTitle]||changed[this.noteTitle])){
  const r=this.region();if(this.stopAt&&r)this.stopAt=r.end;
  this.show();if(this.audio.editor&&this.audio.editor._isPlayingRegion)this.run();
 }
 return result;
};
AudioScore.prototype.onDestroy=function(){
 this.player=undefined;this.dragging=null;
 this.observer?.disconnect();clearTimeout(this.resizing);
 if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;
 if(this.cancelDrag){this.document.removeEventListener("pointerup",this.cancelDrag);this.document.removeEventListener("pointercancel",this.cancelDrag);this.cancelDrag=null;}
};
exports["forge-audio-score"]=AudioScore;
})();
