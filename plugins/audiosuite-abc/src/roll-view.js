/*\
title: $:/plugins/huwiki/audiosuite-abc/roll-view.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// The piano roll below each line of the score, for mouse, keyboard, Apple Pencil
// and fingers. It changes the ABC text through roll.js and holds no music itself.
//
// Pointers: a mouse or a pencil moves a note at once. A finger first chooses a
// note by a tap and then moves it, so that a page can always be scrolled.
const Roll=require("$:/plugins/huwiki/audiosuite-abc/roll.js");
const Align=require("$:/plugins/huwiki/audiosuite-abc/align.js");
const Bends=require("$:/plugins/huwiki/audiosuite-abc/bends.js");
const BLACK=[1,3,6,8,10],LETTERS={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const settings={tool:"choose",length:1/8,many:false,key:true};
// Bends whose notes were erased, by note. They return with Undo.
const lost=new Map();
exports.install=function(proto,{COLOURS}){
proto.rollModules=function(){
 if(!this.rollSet){try{this.rollSet={ABC:this.ABC,Plan:this.Plan,Model:require("$:/plugins/huwiki/abc/editor-model.js")};}catch(e){return null;}}
 return this.rollSet;
};
proto.readRoll=function(){
 const m=this.rollModules();this.roll=null;if(!m)return;
 try{this.roll=Roll.read(m,Align,this.source);}catch(e){return;}
 // The sound can lie octaves from the written pitch, for some clefs.
 this.roll.offset={};
 for(const x of this.roll.items){if(x.kind!=="note"||this.roll.offset[x.voice]!==undefined)continue;
  const bar=this.sheet.find(b=>b.measure===x.measure);if(!bar)continue;
  const near=this.writtenNotes.filter(n=>Math.abs(n.start-bar.start-x.at)<1e-4&&!((n.pitch-x.midi)%12));
  if(near.some(n=>n.pitch===x.midi))this.roll.offset[x.voice]=0;else if(near.length===1)this.roll.offset[x.voice]=near[0].pitch-x.midi;
 }
 this.rollChosen=(this.rollChosen||[]).filter(id=>this.roll.find(id));
};
const place=x=>[x.voice,x.measure,Math.round(x.at*1e4)].join("/");
proto.rollFind=function(anchor){return anchor&&this.roll?this.roll.items.filter(x=>place(x)===anchor.place&&(anchor.midi===undefined||x.midi===anchor.midi)).concat(this.roll.items.filter(x=>place(x)===anchor.place))[0]:null;};
proto.rollCurrent=function(){return this.roll&&this.roll.find((this.rollChosen||[])[this.rollChosen.length-1]);};
proto.rollNotes=function(){return (this.rollChosen||[]).map(id=>this.roll.find(id)).filter(x=>x&&x.kind==="note");};
proto.rollChoose=function(ids,options={}){
 this.rollChosen=ids.slice();const x=this.rollCurrent();if(x)this.rollAnchor={place:place(x),midi:x.midi};
 for(const s of this.systems||[])for(const el of s.rollNotes||[]){const on=ids.includes(el.item.id);el.node.classList.toggle("forge-roll-chosen",on);el.node.setAttribute("aria-pressed",String(on));el.node.tabIndex=x&&el.item.id===x.id?0:-1;}
 const starts=new Set(ids.map(id=>this.roll.find(id)?.event.start));for(const h of this.heads||[])h.node.classList.toggle("forge-score-picked",starts.has(h.start));
 if(x&&x.kind==="note"&&this.rollLength&&Array.from(this.rollLength.options).some(o=>Math.abs(Number(o.value)-x.length)<1e-6)){this.rollLength.value=String(x.length);settings.length=x.length;}
 if(options.focus!==false)this.rollFocus(options.scroll);
 this.showRoll();
};
proto.rollFocus=function(scroll){
 const x=this.rollCurrent();if(!x)return;
 for(const s of this.systems||[])for(const el of s.rollNotes||[])if(el.item.id===x.id){el.node.tabIndex=0;el.node.focus({preventScroll:true});if(scroll)this.rollReveal(el.node);return;}
};
// The buttons at the top must not cover the note that is changed.
proto.rollReveal=function(node){
 const r=node.getBoundingClientRect(),top=Math.max(0,this.head.getBoundingClientRect().bottom),by=r.top<top+30?r.top-top-70:r.bottom>innerHeight-24?r.bottom-innerHeight+70:0;
 if(by)(this.isLarge?this.box:window).scrollBy({top:by});
};
const WHY={
 room:["Der er ikke plads. Takten er fuld, og den næste tone bliver ikke slettet.","There is no room. The bar is full, and the next note is never deleted."],
 rhythm:["Det giver en længde, der ikke kan skrives som én node. Prøv en anden længde.","That gives a length that cannot be written as one note. Try another length."],
 tuplet:["Trioler og punkterede par (> og <) kan flyttes op og ned, men får deres længde i ABC-teksten under Noder.","Triplets and broken pairs (> and <) can be moved up and down, but get their length in the ABC text under Score."],
 lyrics:["Så ville sangteksten flytte til andre toner. Ret det under Noder, hvor teksten kan ses.","The lyrics would then move to other notes. Change it under Score, where the words are visible."],
 slur:["Tonen er begyndelsen eller slutningen af en bue. Fjern buen i ABC-teksten under Noder først.","The note begins or ends a slur. Remove the slur in the ABC text under Score first."],
 symbol:["Der står en becifring eller et tegn over det næste sted. Ret det under Noder.","There is a chord symbol or a sign over the next place. Change it under Score."],
 range:["Tonen er for høj eller for lav.","The note is too high or too low."],
 nothing:["Vælg først en tone.","Choose a note first."],
 text:["Det kan pianorullen ikke skrive sikkert her. Ret det i ABC-teksten under Noder.","The piano roll cannot write that safely here. Change it in the ABC text under Score."]
};
proto.rollSay=function(da,en){if(this.rollNote){this.rollNote.textContent=da?this.tr(da,en):"";this.rollNote.classList.toggle("forge-roll-problem",!!da);}};
// Try a change, and write it to the tune. Undo is shared with the score editor.
proto.rollDo=function(work,options={}){
 const m=this.rollModules();if(!m||!this.roll)return false;let result;
 try{result=work(m);}catch(e){if(!e.roll)throw e;const why=WHY[e.message]||WHY.text;this.rollSay(why[0],why[1]);return false;}
 if(!result)return false;
 this.rollSay();
 if(result.source!==this.source){
  if(!this.draftMode){this.rollPast=this.rollPast||[];this.rollPast.push({source:this.source,anchor:this.rollAnchor});this.rollFuture=[];}
  this.rollWrite(result.source);
 }
 this.rollChoose(result.ids.filter(id=>this.roll.find(id)),options);
 return true;
};
proto.rollWrite=function(source){
 const wiki=this.wiki,old=wiki.getTiddler(this.tuneTitle);if(!old)return;
 this.newSource(source);
 wiki.addTiddler(new $tw.Tiddler(old,old.fields["abc-source"]!==undefined?{"abc-source":source}:{text:source},this.draftMode?{}:wiki.getModificationFields()));
 // At once, so that Undo knows every step, however quickly they come.
 this.rollEditor()?.adopt?.(source);
};
const names=score=>score.writtenNotes.map(n=>{const measure=Number(n.key.split(".")[0]),bar=score.sheet.find(b=>b.measure===measure);return {key:n.key,measure,at:n.start-(bar?bar.start:0),part:n.part||0};});
proto.rollNames=function(){return names(this);};
// New notes, and the bends stay with the notes they were made for.
proto.newSource=function(source,keepView){
 const before=this.writtenNotes?names(this):null;if(!this.setSource(source))return false;
 if(before)this.carryBends(before);
 if(!keepView){if(this.player&&this.player.silent)this.player.resize(this.silentLength());this.measureTimes();this.drawScore();this.hear();}
 return true;
};
proto.carryBends=function(before){
 const all=this.bends(),kept=lost.get(this.noteTitle)||{};lost.set(this.noteTitle,kept);
 if(!Object.keys(all).length&&!Object.keys(kept).length)return;
 const text=Bends.format(Roll.carry(all,before,names(this),kept));if(text===Bends.format(all))return;
 this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getTiddler(this.bendTitle()),{title:this.bendTitle(),type:"text/plain",text}));this.bendCache=null;
};
proto.rollEditor=function(){return this.draftMode&&this.box.closest(".tc-tiddler-frame")?.querySelector(".huwabc-edit-workshop")?.huwabcEditor;};
proto.rollUndo=function(redo){
 const shared=this.rollEditor();this.rollSay();
 if(shared){if(redo?shared.canRedo():shared.canUndo()){redo?shared.redo():shared.undo();const next=this.tools.getSource(this.wiki,this.tuneTitle);if(next!==this.source)this.newSource(next);}}
 else{const from=redo?this.rollFuture:this.rollPast,to=redo?(this.rollPast=this.rollPast||[]):(this.rollFuture=this.rollFuture||[]),last=(from||[]).pop();if(!last)return;to.push({source:this.source,anchor:this.rollAnchor});this.rollWrite(last.source);if(last.anchor)this.rollAnchor=last.anchor;}
 const x=this.rollFind(this.rollAnchor);this.rollChoose(x?[x.id]:[],{scroll:true});
};
// ---- What can be done with the chosen notes -----------------------------
proto.rollMove=function(by){
 const ids=this.rollNotes().map(x=>x.id);
 if(this.rollDo(m=>Roll.move(m,Align,this.source,ids,by),{scroll:true})&&ids.length)this.rollHear();
};
proto.rollSetLength=function(duration){
 settings.length=duration;const list=this.rollNotes().sort((a,b)=>b.event.start-a.event.start);if(!list.length)return;
 const places=list.map(x=>({place:place(x),midi:x.midi}));
 this.rollDo(m=>{let source=this.source,seen=new Set();for(const x of list){if(seen.has(x.event.start))continue;seen.add(x.event.start);source=Roll.length(m,Align,source,x.id,duration).source;}
  const now=Roll.read(m,Align,source);return {source,ids:places.reverse().map(p=>now.items.find(x=>x.kind==="note"&&place(x)===p.place&&x.midi===p.midi)?.id).filter(x=>x!==undefined)};});
};
proto.rollStretch=function(by){
 const x=this.rollNotes().slice(-1)[0];if(!x)return this.rollDo(()=>{const e=Error("nothing");e.roll=true;throw e;});
 const room=by>0?Roll.room(this.rollModules(),Align,this.source,x.id):2,list=Roll.LENGTHS.filter(l=>l>=1/32&&Math.abs(l*64%1)<1e-6&&!(l<1/16&&l%(1/32)>1e-6));
 const next=by>0?list.find(l=>l>x.length+1e-6&&l<=room+1e-6):list.filter(l=>l<x.length-1e-6).pop();
 if(!next)return this.rollSay(...WHY.room);
 this.rollSetLength(next);
};
proto.rollErase=function(){const ids=this.rollNotes().map(x=>x.id);this.rollDo(m=>Roll.erase(m,Align,this.source,ids));};
// The pitch used last in the same voice, for a note that is written with keys.
proto.rollNearPitch=function(x){
 const same=this.roll.items.filter(y=>y.voice===x.voice&&y.kind==="note"),before=same.filter(y=>y.measure<x.measure||y.measure===x.measure&&y.at<x.at);
 return (before[before.length-1]||same[0]||{midi:67}).midi;
};
proto.rollPut=function(x,after,duration,midi){
 const room=x.length-after,length=Roll.nearest(Math.min(duration,room),1/64,room);
 if(this.rollDo(m=>Roll.write(m,Align,this.source,x.id,after,length,midi)))this.rollHear();
};
proto.rollHear=function(midi){
 const x=this.rollNotes()[0];if(midi===undefined){if(!x)return;midi=x.midi;}
 if(!this.sound){const was=this.listenTo;this.listen("notes");this.listen(was);}if(!this.sound)return;
 if(this.player&&!this.player.paused)return;
 this.silence();this.sound.resume();this.volume.gain.value=.7;
 const at=this.sound.currentTime+.01,tone=this.sound.createOscillator(),gain=this.sound.createGain();
 tone.type="triangle";tone.frequency.value=440*Math.pow(2,(midi+(x?this.roll.offset[x.voice]||0:0)+this.shift()-69)/12);
 gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.3,at+.01);gain.gain.setTargetAtTime(0,at+.18,.06);tone.connect(gain);gain.connect(this.volume);tone.start(at);tone.stop(at+.6);this.voices.push(tone);
};
// ---- Buttons ------------------------------------------------------------
proto.editRoll=function(){
 const tr=this.tr,el=this.el,button=this.button,row=el("div","forge-score-tools forge-roll-tools"),tools=el("span","forge-score-choice");
 this.rollTools=[["choose",tr("⬚ Markér","⬚ Choose"),tr("Vælg toner, flyt dem, og træk i enden for at ændre længden","Choose notes, move them, and drag the end to change the length")],["write",tr("✎ Skriv","✎ Write"),tr("Tryk i en pause for at skrive en tone. Træk til højre for en længere tone.","Press in a rest to write a note. Drag to the right for a longer note.")]]
  .map(([id,text,title])=>{const b=button(text,title,()=>{settings.tool=id;this.showRoll();});b.dataset.roll=id;tools.appendChild(b);return b;});
 const names=[[1/32,"1/32"],[1/16,"1/16"],[3/32,"1/16 ·"],[1/8,"1/8"],[3/16,"1/8 ·"],[1/4,"1/4"],[3/8,"1/4 ·"],[1/2,"1/2"],[3/4,"1/2 ·"],[1,"1/1"]];
 const length=el("label","",tr("Længde ","Length ")),pick=this.rollLength=el("select");for(const [v,t] of names){const o=el("option","",t);o.value=String(v);pick.appendChild(o);}
 pick.value=String(settings.length);pick.onchange=()=>this.rollSetLength(Number(pick.value));length.appendChild(pick);
 const act=(id,text,title,action)=>{const b=button(text,title,action);b.dataset.act=id;b.setAttribute("aria-label",title);return b;};
 const by=n=>settings.key?{steps:n}:{semitones:n};
 this.rollButtons=[
  act("up","▲",tr("Flyt op","Move up"),()=>this.rollMove(by(1))),act("down","▼",tr("Flyt ned","Move down"),()=>this.rollMove(by(-1))),
  act("shorter","⇤",tr("Kortere","Shorter"),()=>this.rollStretch(-1)),act("longer","⇥",tr("Længere","Longer"),()=>this.rollStretch(1)),
  act("rest",tr("Pause","Rest"),tr("Gør tonen til en pause","Make the note a rest"),()=>this.rollErase()),
  act("hear","🔊",tr("Hør tonen","Hear the note"),()=>this.rollHear())];
 this.rollMany=button(tr("＋ Flere","＋ Several"),tr("Vælg flere toner ved at trykke på dem eller trække en ramme","Choose several notes by pressing them or dragging a frame"),()=>{settings.many=!settings.many;this.showRoll();});this.rollMany.dataset.act="many";
 const key=el("label"),box=el("input");box.type="checkbox";box.checked=settings.key;box.onchange=()=>{settings.key=box.checked;};key.append(box," "+tr("Følg tonearten","Follow the key"));
 this.rollBack=act("undo","↶",tr("Fortryd","Undo"),()=>this.rollUndo(false));this.rollAgain=act("redo","↷",tr("Gentag ændring","Redo"),()=>this.rollUndo(true));
 this.rollWhat=el("strong","forge-roll-what");this.rollNote=el("p","forge-score-note");this.rollNote.setAttribute("role","status");
 row.append(tools,length,...this.rollButtons,this.rollMany,key,this.rollBack,this.rollAgain,this.rollWhat);
 const help=el("details","forge-roll-help");help.append(el("summary","",tr("Sådan gør du","How to")),el("p","forge-score-help",tr(
  "Mus og Apple Pencil: Træk en tone op eller ned. Træk i dens højre ende for at ændre længden. Træk en ramme om flere toner. Dobbeltklik i en pause for at skrive en tone. Fingre: Tryk på en tone, og træk den derefter. Uden for tonen ruller siden som altid. Tastatur: ← → vælger, Shift vælger flere, ↑ ↓ flytter et trin, Shift+↑ ↓ en halv tone, Alt+↑ ↓ en oktav, + og − ændrer længden, 1–5 vælger den, A–G skriver en tone, Delete laver en pause, mellemrum afspiller, og Cmd/Ctrl+Z fortryder.",
  "Mouse and Apple Pencil: Drag a note up or down. Drag its right end to change the length. Drag a frame around several notes. Double-click in a rest to write a note. Fingers: Tap a note, and then drag it. Outside the note the page scrolls as always. Keyboard: ← → chooses, Shift chooses several, ↑ ↓ moves a step, Shift+↑ ↓ a semitone, Alt+↑ ↓ an octave, + and − change the length, 1–5 choose it, A–G write a note, Delete makes a rest, Space plays, and Cmd/Ctrl+Z undoes.")));
 this.editBar.append(row,this.rollNote,help);
 this.readRoll();const x=this.rollFind(this.rollAnchor);this.rollChosen=x?[x.id]:[];
};
proto.rollName=function(x,midi){const shown=(midi===undefined?x.midi:midi)+(this.roll.offset[x.voice]||0)+this.turn();return this.nameOf(shown);};
proto.showRoll=function(){
 if(this.editor!=="roll"||!this.rollTools)return;
 const tr=this.tr,list=this.rollNotes(),x=this.rollCurrent(),shared=this.rollEditor();
 for(const b of this.rollTools)b.setAttribute("aria-pressed",String(b.dataset.roll===settings.tool));
 this.rollMany.setAttribute("aria-pressed",String(settings.many));
 for(const s of this.systems||[])if(s.rollLane){s.rollLane.classList.toggle("forge-roll-write",settings.tool==="write");s.rollLane.classList.toggle("forge-roll-many",settings.many);}
 for(const b of this.rollButtons)b.disabled=!list.length;
 this.rollBack.disabled=shared?!shared.canUndo():!(this.rollPast||[]).length;this.rollAgain.disabled=shared?!shared.canRedo():!(this.rollFuture||[]).length;
 this.rollWhat.textContent=!this.roll?tr("Pianorullen kan ikke læse noderne.","The piano roll cannot read the notes."):list.length>1?list.length+tr(" toner"," notes"):x?tr("Takt ","Bar ")+x.measure+", "+(x.kind==="note"?this.rollName(x):tr("pause","rest")):"";
};
// ---- Drawing ------------------------------------------------------------
proto.rollRows=function(system){
 const rows=[];if(!this.roll)return rows;
 for(const bar of system.bars){const visit=this.visitOf(bar.measure),f=this.form[visit];if(!f)continue;
  for(const x of this.roll.items)if(x.measure===bar.measure)rows.push({x,bar,visit,pitch:x.kind==="note"?x.midi+(this.roll.offset[x.voice]||0)+this.shift():null});}
 return rows;
};
proto.rollScale=function(system){
 const p=this.rollRows(system).filter(r=>r.pitch!==null).map(r=>r.pitch);let low=p.length?Math.min(...p)-4:55,high=p.length?Math.max(...p)+4:76;
 while(high-low<16){high++;if(high-low<16)low--;}
 return [low,high,Math.max(210,Math.min(460,Math.round((high-low)*10)+16))];
};
proto.paintRoll=function(c,width,top,size,system){
 const rows=this.rollRows(system),[low,high]=system.scale=this.rollScale(system),y=p=>top+size-8-(p-low)/(high-low)*(size-16),off=this.shift()-this.turn(),step=(size-16)/(high-low);
 system.toPitch=py=>low+(top+size-8-py)/(size-16)*(high-low);system.toY=y;system.notes=[];
 for(let p=Math.ceil(low);p<=high;p++){if(BLACK.includes((((p-off)%12)+12)%12)){c.fillStyle="#e6eaf3";c.fillRect(0,y(p)-step/2,width,step);}}
 c.strokeStyle="#d3d9e6";c.lineWidth=1;
 for(const bar of system.bars){const visit=this.visitOf(bar.measure),f=this.form[visit];if(!f)continue;for(let at=this.beat;at<f.length-1e-6;at+=this.beat){const x=Math.round(this.toX(bar,visit,Align.time(this.bars,this.form,f.start+at,visit))*width)-.5;c.beginPath();c.moveTo(x,top);c.lineTo(x,top+size);c.stroke();}}
 c.textAlign="left";for(let p=Math.ceil((low-off)/12)*12+off;p<=high;p+=12){c.strokeStyle="#aab4ca";c.beginPath();c.moveTo(0,y(p)+step/2);c.lineTo(width,y(p)+step/2);c.stroke();c.fillStyle="#667";c.fillText(this.nameOf(p-off),4,y(p));}
 // What is heard in the recording lies behind the notes.
 if(this.heard&&this.bars.some(b=>b.exact)){c.strokeStyle="#c98a2b";c.lineWidth=2;c.globalAlpha=.75;
  for(const bar of system.bars){const visit=this.visitOf(bar.measure),f=this.form[visit];if(!f)continue;
   this.played.forEach((n,i)=>{if(n.start<f.start-1e-6||n.start>=f.start+f.length-1e-6||!this.heard[i])return;let down=false;c.beginPath();for(const [t,v] of this.heard[i]){if(v===null){down=false;continue;}const px=this.toX(bar,visit,t)*width,py=Math.max(top+1,Math.min(top+size-1,y(v)));if(down)c.lineTo(px,py);else c.moveTo(px,py);down=true;}c.stroke();});}
  c.globalAlpha=1;c.lineWidth=1;}
 this.placeRoll(system,rows,width,top,size,y,step);
};
proto.placeRoll=function(system,rows,width,top,size,y,step){
 const lane=system.rollLane;if(!lane)return;lane.style.top=system.lanes.offsetTop+top+"px";lane.style.height=size+"px";
 const sign=[width,top,size,this.source.length,this.form.length].concat(rows.map(r=>r.x.id+","+r.pitch+","+r.visit+","+Math.round(this.bars[r.visit].start*1000)+","+Math.round(this.bars[r.visit].end*1000))).join();
 if(system.rollSign===sign&&system.rollNotes)return;
 const inside=lane.contains(this.document.activeElement);system.rollSign=sign;lane.textContent="";system.rollNotes=[];
 const voices=this.roll?this.roll.voices:[],middle=voices.map(v=>{const p=rows.filter(r=>r.x.voice===v&&r.pitch!==null).map(r=>r.pitch).sort((a,b)=>a-b);return p.length?p[p.length>>1]:null;});
 const [low,high]=system.scale;
 for(const r of rows){
  const f=this.form[r.visit],time=at=>Align.time(this.bars,this.form,f.start+Math.min(at,f.length),r.visit),x0=this.toX(r.bar,r.visit,time(r.x.at))*width,x1=this.toX(r.bar,r.visit,time(r.x.at+r.x.length))*width;
  const part=voices.indexOf(r.x.voice),note=r.pitch!==null,pitch=note?r.pitch:middle[part]===null?(low+high)/2:middle[part],h=note?Math.max(8,Math.min(15,step-1)):10;
  const node=this.el("div",note?"forge-roll-note":"forge-roll-note forge-roll-rest");node.setAttribute("role","button");node.tabIndex=-1;node.setAttribute("aria-pressed","false");
  node.setAttribute("aria-label",this.tr("Takt ","Bar ")+r.x.measure+", "+(note?this.rollName(r.x):this.tr("pause","rest"))+", "+Math.round(r.x.length*64)/64);
  node.dataset.id=r.x.id;node.style.left=x0+"px";node.style.width=Math.max(5,x1-x0-1.5)+"px";node.style.top=y(pitch)-top-h/2+"px";node.style.height=h+"px";node.style.setProperty("--roll",COLOURS[Math.max(0,part)%COLOURS.length]);
  if(note&&x1-x0>26)node.appendChild(this.el("span","",this.rollName(r.x)));
  if(note)node.appendChild(this.el("i","forge-roll-edge"));
  lane.appendChild(node);system.rollNotes.push({item:r.x,node,x0,x1,row:r,middle:pitch});
 }
 const chosen=this.rollChosen||[];if(this.roll)this.rollChoose(chosen,{focus:inside});
};
proto.rollLanes=function(){
 for(const s of this.systems||[]){if(s.rollLane)s.rollLane.remove();s.rollLane=null;s.rollNotes=null;s.rollSign=null;if(this.editor==="roll")this.addRollLane(s);}
};
const position=(lane,event)=>{const b=lane.getBoundingClientRect();return {x:event.clientX-b.left,y:event.clientY-b.top};};
proto.addRollLane=function(s){
 const lane=s.rollLane=this.el("div","forge-roll");lane.setAttribute("role","group");lane.setAttribute("aria-label",this.tr("Pianorulle","Piano roll"));s.holder.appendChild(lane);
 const found=node=>{const n=node&&node.closest&&node.closest(".forge-roll-note");return n?s.rollNotes.find(e=>e.node===n):null;};
 const pitchAt=py=>Math.round(s.toPitch(py+s.lane.top)),within=(e,px)=>{ // Position in the bar, in whole notes.
  const f=this.form[e.row.visit],t=this.toTime(e.row.bar,e.row.visit,Math.max(0,Math.min(1,px/s.lane.width))),b=this.bars[e.row.visit];return Math.max(0,Math.min(f.length,Align.within(b,f.length,t)));};
 // The rest at a place. With several parts, the one that usually plays there.
 const restAt=p=>(s.rollNotes||[]).filter(e=>e.item.kind==="rest"&&p.x>=e.x0-2&&p.x<=e.x1+2).sort((a,b)=>Math.abs(s.toY(a.middle)-s.lane.top-p.y)-Math.abs(s.toY(b.middle)-s.lane.top-p.y))[0];
 const grid=()=>Math.min(1/16,settings.length>=1/16?1/16:1/32);
 const inKey=(midi,item)=>{if(!settings.key)return midi;const keys=item.event.key||{},scale=Object.keys(LETTERS).map(l=>(LETTERS[l]+(keys[l]||0)+12)%12);for(const d of [0,-1,1,-2,2])if(scale.includes((((midi+d)%12)+12)%12))return midi+d;return midi;};
 const start=(e,p)=>{const after=within(e,p.x)-e.item.at,g=grid();return Math.max(0,Math.min(e.item.length-g,Math.floor(after/g+1e-6)*g));};
 let job=null;
 const ghost=(x0,x1,py,text)=>{if(!job.ghost){job.ghost=this.el("div","forge-roll-ghost");lane.appendChild(job.ghost);}job.ghost.style.cssText=`left:${x0}px;width:${Math.max(4,x1-x0)}px;top:${py-6}px;height:12px`;job.ghost.textContent=text||"";};
 const end=()=>{if(!job)return;if(job.ghost)job.ghost.remove();if(job.frame)job.frame.remove();for(const e of s.rollNotes||[]){e.node.style.transform="";e.node.classList.remove("forge-roll-moving");}job=null;};
 // Pencil: Safari would scroll. Fingers keep the page's own scrolling.
 lane.addEventListener("touchstart",event=>{if(Array.from(event.changedTouches).some(t=>t.touchType==="stylus")||job&&job.kind!=="tap")event.preventDefault();},{passive:false});
 lane.addEventListener("contextmenu",event=>event.preventDefault());
 lane.addEventListener("pointerdown",event=>{
  if(event.button||!s.lane||!this.roll||job)return;
  const p=position(lane,event),e=found(event.target),finger=event.pointerType==="touch",add=event.shiftKey||event.metaKey||event.ctrlKey||settings.many,chosen=this.rollChosen||[],was=e&&chosen.includes(e.item.id);
  event.stopPropagation();this.rollSay();
  const hold=()=>{event.preventDefault();lane.setPointerCapture(event.pointerId);};
  job={kind:"tap",p,e,add,was,pointer:event.pointerId,finger};
  if(settings.tool==="write"&&(!e||e.item.kind==="rest")){const r=restAt(p);if(!r){this.rollSay("Her er ingen pause. Gør først en tone kortere, eller lav den til en pause.","There is no rest here. First shorten a note, or make it a rest.");job=null;return;}
   hold();const after=start(r,p),midi=inKey(pitchAt(p.y)-this.shift()-(this.roll.offset[r.item.voice]||0),r.item);job={kind:"write",p,r,after,midi,duration:Math.min(settings.length,r.item.length-after),pointer:event.pointerId};
   job.draw=()=>{const f=this.form[r.row.visit],x=at=>this.toX(r.row.bar,r.row.visit,Align.time(this.bars,this.form,f.start+at,r.row.visit))*s.lane.width;ghost(x(r.item.at+after),x(r.item.at+after+job.duration),s.toY(midi+this.shift()+(this.roll.offset[r.item.voice]||0))-s.lane.top,this.rollName(r.item,midi));};job.draw();return;}
  if(!e||e.item.kind==="rest"){if(!finger||settings.many){hold();job.kind="frame";}return;}
  if(finger&&!was)return; // A tap chooses. The page may still scroll.
  hold();
  if(!was){this.rollChoose(add?chosen.concat(e.item.id):[e.item.id]);job.fresh=true;}
  if(event.target.classList.contains("forge-roll-edge")){job.kind="edge";job.room=Roll.room(this.rollModules(),Align,this.source,e.item.id);job.duration=e.item.length;}
  else{job.kind="move";job.midi=e.item.midi;job.from=pitchAt(p.y);}
 });
 lane.addEventListener("pointermove",event=>{
  if(!job||event.pointerId!==job.pointer)return;const p=position(lane,event);
  if(!job.moved&&Math.hypot(p.x-job.p.x,p.y-job.p.y)<(event.pointerType==="touch"?7:4))return;job.moved=true;
  if(job.kind==="write"){const at=within(job.r,p.x)-job.r.item.at-job.after,room=job.r.item.length-job.after;job.duration=p.x>job.p.x+6?Roll.nearest(at,grid(),room)||job.duration:Math.min(settings.length,room);job.draw();}
  else if(job.kind==="frame"){
   if(!job.frame){job.frame=this.el("div","forge-roll-frame");lane.appendChild(job.frame);}
   const x0=Math.min(p.x,job.p.x),x1=Math.max(p.x,job.p.x),y0=Math.min(p.y,job.p.y),y1=Math.max(p.y,job.p.y);job.frame.style.cssText=`left:${x0}px;top:${y0}px;width:${x1-x0}px;height:${y1-y0}px`;
   job.ids=(s.rollNotes||[]).filter(e=>{const top=e.node.offsetTop,h=e.node.offsetHeight;return e.item.kind==="note"&&e.x1>x0&&e.x0<x1&&top+h>y0&&top<y1;}).map(e=>e.item.id);
   for(const e of s.rollNotes)e.node.classList.toggle("forge-roll-chosen",job.ids.includes(e.item.id)||job.add&&(this.rollChosen||[]).includes(e.item.id));
  }else if(job.kind==="edge"){
   job.duration=Roll.nearest(within(job.e,p.x)-job.e.item.at,1/32,job.room);
   const f=this.form[job.e.row.visit],x1=this.toX(job.e.row.bar,job.e.row.visit,Align.time(this.bars,this.form,f.start+job.e.item.at+job.duration,job.e.row.visit))*s.lane.width;
   ghost(job.e.x0,x1,job.e.node.offsetTop+job.e.node.offsetHeight/2,"");
  }else if(job.kind==="move"){
   const semitones=pitchAt(p.y)-job.from,by=settings.key!==event.shiftKey?{steps:Math.round(semitones*7/12)}:{semitones},m=this.rollModules();
   const amount=by.steps||by.semitones||0;if(amount===job.amount&&!!by.steps===!!job.by?.steps)return;job.amount=amount;job.by=by;
   for(const e of s.rollNotes){if(!(this.rollChosen||[]).includes(e.item.id)||e.item.kind!=="note")continue;const to=amount?Roll.target(m.Model,e.item,by):e.item.midi;e.node.style.transform=`translateY(${s.toY(to)-s.toY(e.item.midi)}px)`;e.node.classList.add("forge-roll-moving");const label=e.node.querySelector("span");if(label)label.textContent=this.rollName(e.item,to);
    if(e===job.e){this.rollWhat.textContent=this.tr("Takt ","Bar ")+e.item.measure+", "+this.rollName(e.item,to);if(amount)this.rollHear(to);}}
  }
 });
 const finish=event=>{
  if(!job||event.pointerId!==job.pointer)return;const j=job,cancelled=event.type!=="pointerup";end();
  if(cancelled){this.rollRestore();return;}
  if(j.kind==="write"){this.rollPut(j.r.item,j.after,j.duration,j.midi);return;}
  if(j.kind==="edge"&&j.moved){if(!this.rollDo(m=>Roll.length(m,Align,this.source,j.e.item.id,j.duration)))this.rollRestore();return;}
  if(j.kind==="move"&&j.moved){if(j.amount){const ids=this.rollNotes().map(x=>x.id);if(!this.rollDo(m=>Roll.move(m,Align,this.source,ids,j.by)))this.rollRestore();}else this.rollRestore();return;}
  if(j.kind==="frame"&&j.moved){this.rollChoose(j.add?[...new Set((this.rollChosen||[]).concat(j.ids||[]))]:j.ids||[]);return;}
  // A press without moving.
  if(!j.e){if(!j.add)this.rollChoose([]);this.rollTapped(s,j,restAt(j.p));return;}
  const chosen=this.rollChosen||[];
  if(!j.fresh)this.rollChoose(j.add?(j.was?chosen.filter(id=>id!==j.e.item.id):chosen.concat(j.e.item.id)):[j.e.item.id]);
  if(j.e.item.kind==="note"){if(!j.add||!j.was)this.rollHear();}else this.rollTapped(s,j,j.e);
 };
 lane.addEventListener("pointerup",finish);lane.addEventListener("pointercancel",finish);
 // Two presses in a rest write a note there, with any tool.
 this.rollTapped=(system,j,r)=>{
  const now=performance.now(),last=this.rollTap;this.rollTap={at:now,x:j.p.x,y:j.p.y,system};
  if(!last||last.system!==system||now-last.at>450||Math.hypot(last.x-j.p.x,last.y-j.p.y)>24||!r)return;
  this.rollTap=null;const write=system.rollWrite;write(j.p,r);
 };
 s.rollWrite=(p,r)=>{const after=start(r,p);this.rollPut(r.item,after,settings.length,inKey(pitchAt(p.y)-this.shift()-(this.roll.offset[r.item.voice]||0),r.item));};
 lane.addEventListener("keydown",event=>this.rollKey(event));
};
// Back to how it was, after something that was not possible.
proto.rollRestore=function(){for(const s of this.systems||[])s.rollSign=null;this.paint();};
proto.rollStep=function(by,extend){
 const x=this.rollCurrent(),list=this.roll.items.filter(y=>!x||y.voice===x.voice).sort((a,b)=>a.measure-b.measure||a.at-b.at||b.midi-a.midi);if(!list.length)return;
 const at=x?list.indexOf(x):by>0?-1:list.length,next=list[Math.max(0,Math.min(list.length-1,at+by))];
 this.rollChoose(extend?(this.rollChosen||[]).filter(id=>id!==next.id).concat(next.id):[next.id],{scroll:true});if(next.kind==="note")this.rollHear(next.midi);
};
proto.rollKey=function(event){
 if(event.isComposing||!this.roll)return;const k=event.key,x=this.rollCurrent(),command=event.metaKey||event.ctrlKey,by=k==="ArrowUp"?1:-1;let done=true;
 if(k==="Escape")this.rollChoose([]);
 else if(command&&k.toLowerCase()==="z")this.rollUndo(event.shiftKey);
 else if(command&&k.toLowerCase()==="y")this.rollUndo(true);
 else if(command&&k.toLowerCase()==="a")this.rollChoose(this.roll.items.filter(y=>y.kind==="note"&&(!x||y.voice===x.voice)).map(y=>y.id));
 else if(command)done=false;
 else if(k==="ArrowLeft"||k==="ArrowRight"){if(event.altKey)this.rollStretch(k==="ArrowRight"?1:-1);else this.rollStep(k==="ArrowRight"?1:-1,event.shiftKey);}
 else if(k==="ArrowUp"||k==="ArrowDown")this.rollMove(event.altKey?{semitones:12*by}:event.shiftKey?{semitones:by}:{steps:by});
 else if(k==="+"||k==="="||k==="-"||k==="−")this.rollStretch(k==="-"||k==="−"?-1:1);
 else if(/^[1-5]$/.test(k)){const d=[1,1/2,1/4,1/8,1/16][Number(k)-1];settings.length=d;this.rollLength.value=String(d);this.rollSetLength(d);}
 else if(k==="Delete"||k==="Backspace"||k==="0")this.rollErase();
 else if(/^[a-g]$/i.test(k)&&x&&!event.altKey){
  const near=x.kind==="note"?x.midi:this.rollNearPitch(x),keys=x.item.key||x.event.key||{},pc=LETTERS[k.toUpperCase()]+(keys[k.toUpperCase()]||0);let midi=pc+12*Math.round((near-pc)/12);
  if(x.kind==="rest")this.rollPut(x,0,settings.length,midi);else this.rollMove({semitones:midi-near});
 }
 else if(k==="Enter"){if(x&&x.kind==="rest")this.rollPut(x,0,settings.length,this.rollNearPitch(x));else this.rollHear();}
 else if(k===" ")this.toggle();
 else done=false;
 if(done){event.preventDefault();event.stopPropagation();}
};
};
})();
