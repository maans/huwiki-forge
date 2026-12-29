(function(){
"use strict";
// <$forge-audio-score tune="ABC tiddler" src="./recording.mp3" note="..."/>
// The selected passage lives in the note's start-seconds and end-seconds, the
// same fields AudioSuite's waveform uses. Bar times live in a separate tiddler,
// in ABC Musik's format, so marking bars never redraws the note being used.
const Widget=require("$:/core/modules/widgets/widget.js").widget;
const Align=require("$:/plugins/huwiki/audiosuite-abc/align.js");
const Listen=require("$:/plugins/huwiki/audiosuite-abc/listen.js");
const COLOURS=["#1f5fd0","#b4540a","#1c7a4f","#7a3fb0"];
// Choices about the view last until the page is reloaded.
const view={sound:true,pitch:true,loud:false,follow:true,zoom:1};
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
  this.places=Align.places(Plan.collect(tune).voices);
  this.played=Align.notes(ABC.parseOnly(this.source)[0]).sort((a,b)=>a.start-b.start);
 }catch(e){return fail(tr("Noderne kan ikke læses.","The notation cannot be read."));}
 let bpm=0;try{bpm=tune.getBpm();}catch(e){}
 const beat=(()=>{try{return tune.getBeatLength();}catch(e){return .25;}})();
 this.secondsPerWhole=60/(bpm>0?bpm:120)/(beat||.25);
 this.beat=beat||.25;
 try{this.flats=(tune.getKeySignature().accidentals||[]).some(a=>a.acc==="flat");}catch(e){}
 this.history=[];this.rects=[];this.systems=[];this.visit=-1;this.pending=-1;this.shown={};this.listenTo="recording";

 // One place for playback, then the score with the recording under every line.
 const head=el("div","forge-score-head");box.appendChild(head);
 const transport=el("div","forge-score-transport");
 const back=button("⏮",tr("Forrige takt","Previous bar"),()=>this.step(-1)),forward=button("⏭",tr("Næste takt","Next bar"),()=>this.step(1));
 back.setAttribute("aria-label",back.title);forward.setAttribute("aria-label",forward.title);
 this.playButton=button("",tr("Mellemrum virker, når knappen er valgt","Space works while this button is selected"),()=>this.toggle(),"forge-score-play");
 this.clock=el("span","forge-score-clock");
 transport.append(back,this.playButton,forward,this.clock);
 this.overview=el("canvas","forge-score-overview");this.overview.title=tr("Klik for at gå til et sted i optagelsen","Click to go to a place in the recording");
 head.append(transport,this.overview);
 const seek=event=>{const b=this.overview.getBoundingClientRect(),d=this.duration();if(b.width&&d){this.player.currentTime=Math.max(0,Math.min(d-.01,(event.clientX-b.left)/b.width*d));this.stopAt=null;this.follow();}};
 this.overview.addEventListener("pointerdown",event=>{if(event.button||!this.player)return;this.overview.setPointerCapture(event.pointerId);seek(event);});
 this.overview.addEventListener("pointermove",event=>{if(this.player&&this.overview.hasPointerCapture(event.pointerId))seek(event);});
 const bar=el("div","forge-score-tools");box.appendChild(bar);
 const listen=el("span","forge-score-choice");listen.setAttribute("role","group");listen.setAttribute("aria-label",tr("Lyt til","Listen to"));
 this.listenButtons=[["recording",tr("Optagelse","Recording")],["notes",tr("Noder","Notes")],["both",tr("Begge","Both")]].map(([id,text])=>{
  const b=button(text,id==="notes"?tr("Hør noderne i optagelsens tempo","Hear the notes at the recording's tempo"):"",()=>this.listen(id));b.dataset.listen=id;listen.appendChild(b);return b;});
 this.loopButton=button(tr("🔁 Gentag","🔁 Loop"),tr("Gentag de valgte takter","Repeat the selected bars"),()=>{this.loop=!this.loop;this.loopButton.setAttribute("aria-pressed",String(this.loop));if(this.loop&&!this.selection()&&this.visit>=0)this.select(this.visit,this.visit);this.show();});
 this.loopButton.setAttribute("aria-pressed","false");
 const speed=el("label","forge-score-speed",tr("Tempo ","Speed "));
 this.speed=el("select");for(const v of [50,60,70,80,90,100]){const o=el("option","",v+" %");o.value=String(v/100);this.speed.appendChild(o);}
 this.speed.value="1";this.speed.onchange=()=>this.applySpeed();speed.appendChild(this.speed);
 this.wholeButton=button(tr("Hele stykket","Whole piece"),tr("Fjern markeringen af takter","Clear the selected bars"),()=>this.clear());
 bar.append(listen,this.loopButton,speed,this.wholeButton);
 const look=el("div","forge-score-tools forge-score-look");box.appendChild(look);
 look.appendChild(el("span","",tr("Vis:","Show:")));
 for(const [key,text] of [["sound",tr("Lydbølge","Waveform")],["pitch",tr("Tone","Pitch")],["loud",tr("Styrke","Loudness")],["follow",tr("Følg med","Follow")]]){
  const label=el("label"),input=el("input");input.type="checkbox";input.checked=view[key];input.dataset.view=key;
  input.onchange=()=>{view[key]=input.checked;if(key!=="follow")this.paint();};label.append(input," "+text);look.appendChild(label);
 }
 const smaller=button("−",tr("Mindre noder","Smaller notes"),()=>this.zoom(-1)),larger=button("+",tr("Større noder","Larger notes"),()=>this.zoom(1));
 smaller.setAttribute("aria-label",smaller.title);larger.setAttribute("aria-label",larger.title);
 this.largeButton=button(tr("⛶ Stort overblik","⛶ Large view"),"",()=>this.large(!this.isLarge));
 look.append(smaller,larger,this.largeButton);
 this.status=el("p","forge-score-status");box.appendChild(this.status);
 this.chooser=el("div","forge-score-chooser");box.appendChild(this.chooser);
 this.paper=el("div","forge-score-paper");box.appendChild(this.paper);
 const help=el("p","forge-score-help",tr("Klik på en takt for at høre den. Træk hen over flere takter for at vælge et stykke. Klik i lydbølgen for at starte præcis dér. Tonekurven viser, hvad der høres. De lyse felter viser, hvad der står i noderne.","Click a bar to hear it. Drag across several bars to select a passage. Click in the waveform to start exactly there. The pitch curve shows what is heard. The pale blocks show what is written."));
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
 const fine=this.fine=el("details","forge-score-adjust forge-score-fine");
 fine.appendChild(el("summary","",tr("Klip præcist i bølgeformen (AudioSuite)","Edit the exact passage in the waveform (AudioSuite)")));
 const holder=el("div");fine.appendChild(holder);box.appendChild(fine);
 this.children=[audio];audio.render(holder,null);
 // In a file:// wiki the browser asks for the audio file once. Show that first.
 const chooser=holder.querySelector("label");if(chooser)this.chooser.appendChild(chooser);
 const player=this.player=audio.player;
 if(!player){head.hidden=bar.hidden=look.hidden=adjust.hidden=help.hidden=true;fine.open=true;}
 else for(const type of ["play","pause","seeking","seeked","loadedmetadata","ratechange","timeupdate"])player.addEventListener(type,()=>{
  if(!this.player)return;
  waveform();
  if(type==="loadedmetadata"){this.applySpeed();this.measureTimes();this.paint();}
  if(type!=="timeupdate")this.silence();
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
 this.keys=event=>{if(event.key==="Escape"&&this.isLarge)this.large(false);};doc.addEventListener("keydown",this.keys);
 this.box=box;
 // The waveform editor decodes the recording. Share its result.
 this.waiting=setInterval(()=>{
  const buffer=audio.editor&&audio.editor._audioBuffer;if(!buffer)return;
  clearInterval(this.waiting);waveform();this.samples=Listen.mono(buffer);this.peak=Listen.peak(this.samples);this.paint();this.hear();
 },200);
 this.show();
};

// ---- Drawing -----------------------------------------------------------
// Every line of music is one block: bar numbers, notation and the recording.
// All of them share the same horizontal positions, taken from the engraved
// notes, so a vertical line is one moment everywhere.
AudioScore.prototype.draw=function(ABC){
 const paper=this.paper,width=this.drawnWidth=paper.clientWidth;
 this.rects=[];this.systems=[];this.heads=[];paper.textContent="";
 if(!width)return;
 const doc=this.document,small=width<560,zoom=view.zoom*(small?.85:1),page=doc.createElement("div");paper.appendChild(page);
 const units=width/zoom,preferred=Math.max(1,Math.min(6,Math.round(units/(small?200:205))));
 const tune=ABC.renderAbc(page,this.source,{add_classes:true,oneSvgPerLine:true,staffwidth:Math.max(220,units-24),
  paddingleft:12,paddingright:12,paddingtop:4,paddingbottom:4,wrap:{minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:preferred}})[0];
 for(const svg of page.querySelectorAll("svg")){
  const drawn=svg.getBBox();svg.setAttribute("viewBox",[0,drawn.y-6,units,drawn.height+12].join(" "));
  svg.removeAttribute("height");svg.removeAttribute("width");svg.style.cssText="display:block;width:100%;height:auto";
  svg.parentNode.style.cssText="";
 }
 page.style.cssText=""; // The engraver fixes the height, before the recording is added.
 for(const line of tune.lines||[]){
  if(!line.staff)continue;
  const first=line.staff.flatMap(s=>s.voices.flat()).find(e=>e.abselem?.elemset?.[0]?.closest);if(!first)continue;
  const holder=first.abselem.elemset[0].closest("svg").parentNode;
  holder.className="forge-score-system";
  const labels=doc.createElement("div");labels.className="forge-score-labels";holder.insertBefore(labels,holder.firstChild);
  const lanes=doc.createElement("canvas");lanes.className="forge-score-lanes";holder.appendChild(lanes);
  const frame=holder.getBoundingClientRect(),x=v=>(v-frame.left)/frame.width;
  const system={holder,labels,lanes,bars:[]},anchors=new Map();
  // The first voice places the bar lines. Every voice helps place the beats.
  let left=null,current=null;
  const close=right=>{if(current!==null)system.bars.push({measure:current,left,right});left=right;current=null;};
  line.staff.forEach((staff,si)=>staff.voices.forEach((voice,vi)=>{for(const event of voice){
   const node=event.abselem?.elemset?.[0];if(!node||!node.getBoundingClientRect)continue;
   const box=node.getBoundingClientRect(),place=event.el_type==="note"&&this.places.get(event.startChar);
   if(place){
    const head=(node.querySelector(".abcjs-notehead")||node).getBoundingClientRect(),list=anchors.get(place.measure)||[];
    list.push({at:place.at,x:x(head.left)});anchors.set(place.measure,list);
    if(event.pitches)this.heads.push({node,measure:place.measure,from:place.at,to:place.at+place.length});
    if(!si&&!vi){if(left===null)left=x(box.left)-.008;if(current===null)current=place.measure;}
   }else if(!si&&!vi&&event.el_type==="bar"&&current!==null)close(x(box.right));
   else if(!si&&!vi&&event.el_type==="bar"&&left!==null)left=x(box.right);
  }}));
  if(current!==null)close(1);
  system.bars.forEach((bar,i)=>{
   const list=(anchors.get(bar.measure)||[]).sort((a,b)=>a.at-b.at||a.x-b.x),points=[];
   for(const p of list)if(!points.length||p.at>points[points.length-1].at+1e-6&&p.x>points[points.length-1].x)points.push(p);
   const after=system.bars[i+1],nextFirst=after&&(anchors.get(after.measure)||[]).sort((a,b)=>a.at-b.at||a.x-b.x)[0];
   if(!points.length||points[0].at>1e-6)points.unshift({at:0,x:bar.left});
   points.push({at:Infinity,x:nextFirst?nextFirst.x:bar.right});
   bar.points=points;bar.system=system;this.addBar(bar);
  });
  system.cursor=doc.createElement("div");system.cursor.className="forge-score-cursor";system.cursor.hidden=true;holder.appendChild(system.cursor);
  this.systems.push(system);
 }
 this.visit=-2;this.paint();this.follow();this.show();
};
// Horizontal position (0 to 1) for a moment in a bar, and back again.
AudioScore.prototype.toX=function(bar,visit,time){
 const b=this.bars[visit],length=this.form[visit].length,at=(time-b.start)/(b.end-b.start||1)*length,p=bar.points;
 for(let i=1;i<p.length;i++){const end=Math.min(p[i].at,length);if(at<=end||i===p.length-1)return p[i-1].x+(p[i].x-p[i-1].x)*Math.max(0,Math.min(1,(at-p[i-1].at)/(end-p[i-1].at||1)));}
 return bar.right;
};
AudioScore.prototype.toTime=function(bar,visit,x){
 const b=this.bars[visit],length=this.form[visit].length,p=bar.points;let at=length;
 for(let i=1;i<p.length;i++)if(x<=p[i].x||i===p.length-1){const end=Math.min(p[i].at,length);at=p[i-1].at+(end-p[i-1].at)*Math.max(0,Math.min(1,(x-p[i-1].x)/(p[i].x-p[i-1].x||1)));break;}
 return b.start+at/length*(b.end-b.start);
};
// A repeated bar shows the recording of the time that was played or chosen last.
AudioScore.prototype.visitOf=function(measure){
 const v=this.shown[measure];return v!==undefined&&this.form[v]?.measure===measure?v:this.form.findIndex(f=>f.measure===measure);
};
AudioScore.prototype.duration=function(){return this.player&&Number.isFinite(this.player.duration)?this.player.duration:0;};
function clock(seconds,tr){
 const s=Math.round(Math.max(0,seconds)*10)/10,m=Math.floor(s/60+1e-9);
 return m+":"+(s-m*60<10?"0":"")+(s-m*60).toFixed(1).replace(".",tr(",","."));
}
function prepare(canvas,height){
 const width=canvas.clientWidth,ratio=Math.min(3,devicePixelRatio||1);
 canvas.style.height=height+"px";canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
 const c=canvas.getContext("2d");c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);return {c,width};
}
AudioScore.prototype.paint=function(){
 if(!this.player||!this.bars)return;
 for(const system of this.systems)this.paintSystem(system);
 this.paintOverview();
};
AudioScore.prototype.paintSystem=function(system){
 const tr=this.tr,doc=this.document;
 system.labels.textContent="";
 for(const bar of system.bars){
  const visit=this.visitOf(bar.measure);if(visit<0)continue;
  const times=this.form.map((f,i)=>f.measure===bar.measure?i:-1).filter(i=>i>=0),label=doc.createElement("span"),number=doc.createElement("b");
  number.textContent=bar.measure;label.style.left=bar.left*100+"%";label.style.maxWidth=(bar.right-bar.left)*100+"%";
  label.append(number," "+(this.bars[visit].exact?"":"≈ ")+clock(this.bars[visit].start,tr)+(times.length>1?tr(" · "+(times.indexOf(visit)+1)+". gang"," · time "+(times.indexOf(visit)+1)):""));
  system.labels.appendChild(label);
 }
 const rows=[];if(view.sound)rows.push(["sound",58]);if(view.pitch)rows.push(["pitch",112]);if(view.loud)rows.push(["loud",38]);
 system.lanes.hidden=!rows.length;if(!rows.length)return;
 const height=rows.reduce((h,r)=>h+r[1]+6,0),{c,width}=prepare(system.lanes,height);if(!width)return;
 c.font="11px system-ui,sans-serif";c.textBaseline="middle";
 let top=0;
 const placed=this.bars.some(b=>b.exact);
 for(const [kind,size] of rows){
  c.fillStyle="#f4f6fa";c.fillRect(0,top,width,size);
  if(kind==="sound")this.paintSound(c,width,top,size,system);
  else if(kind==="loud")this.paintLoud(c,width,top,size,system);
  else this.paintPitch(c,width,top,size,system,placed);
  c.fillStyle="#445";c.textAlign="left";c.font="600 11px system-ui,sans-serif";
  c.fillText({sound:tr("Lyd","Sound"),pitch:tr("Tone","Pitch"),loud:tr("Styrke","Loud")}[kind],6,top+10);c.font="11px system-ui,sans-serif";
  top+=size+6;
 }
 c.strokeStyle="#9aa3b5";c.lineWidth=1;c.beginPath();
 for(const bar of system.bars){const x=Math.round(bar.right*width)-.5;c.moveTo(x,0);c.lineTo(x,height-6);}c.stroke();
};
AudioScore.prototype.columns=function(system,width,draw){
 for(const bar of system.bars){
  const visit=this.visitOf(bar.measure);if(visit<0||!(this.bars[visit].end>this.bars[visit].start))continue;
  const from=Math.floor(bar.points[0].x*width),to=Math.min(width,Math.ceil(bar.points[bar.points.length-1].x*width));
  let time=this.toTime(bar,visit,from/width);
  for(let x=from;x<to;x++){const next=this.toTime(bar,visit,(x+1)/width);draw(x,time,next,x===from);time=next;}
 }
};
AudioScore.prototype.paintSound=function(c,width,top,size,system){
 if(!this.samples){this.note(c,width,top,size);return;}
 const mid=top+size/2,half=(size/2-3)/(this.peak||1);c.fillStyle="#6f84ab";
 this.columns(system,width,(x,a,b)=>{const [lo,hi]=Listen.range(this.samples,a,b);c.fillRect(x,mid-hi*half,1,Math.max(1,(hi-lo)*half));});
};
AudioScore.prototype.paintLoud=function(c,width,top,size,system){
 if(!this.samples){this.note(c,width,top,size);return;}
 c.fillStyle="#c9d5ec";
 this.columns(system,width,(x,a,b)=>{const h=Listen.loudness(this.samples,(a+b)/2,this.peak)*(size-4);c.fillRect(x,top+size-h,1,h);});
};
AudioScore.prototype.note=function(c,width,top,size,text){
 c.fillStyle="#667";c.textAlign="center";c.fillText(text||(this.audio.editor?this.tr("Indlæser lyden …","Loading the audio …"):this.tr("Vælg lydfilen ovenfor for at se den her","Choose the audio file above to see it here")),width/2,top+size/2);
};
AudioScore.prototype.paintPitch=function(c,width,top,size,system,placed){
 const shift=this.shift(),rows=[];
 for(const bar of system.bars){
  const visit=this.visitOf(bar.measure),f=this.form[visit];if(!f)continue;
  this.played.forEach((n,i)=>{if(n.start>=f.start-1e-6&&n.start<f.start+f.length-1e-6)rows.push({n,i,bar,visit});});
 }
 if(!rows.length)return;
 const low=Math.min(...rows.map(r=>r.n.pitch))+shift-2,high=Math.max(...rows.map(r=>r.n.pitch))+shift+2,y=p=>top+size-6-(p-low)/(high-low)*(size-20)+0;
 c.lineWidth=1;c.textAlign="left";
 for(let p=Math.ceil(low/12)*12;p<=high;p+=12){c.strokeStyle="#d3d9e6";c.beginPath();c.moveTo(0,y(p));c.lineTo(width,y(p));c.stroke();c.fillStyle="#778";if(y(p)>top+27)c.fillText(Listen.name(p,this.flats),6,y(p)-7);}
 const thick=Math.max(4,Math.min(9,(size-20)/(high-low)));
 let last={};
 for(const r of rows){
  const f=this.form[r.visit],from=Align.time(this.bars,this.form,r.n.start,r.visit),to=Align.time(this.bars,this.form,Math.min(r.n.start+r.n.duration,f.start+f.length),r.visit);
  const x0=this.toX(r.bar,r.visit,from)*width,x1=Math.max(x0+3,this.toX(r.bar,r.visit,to)*width-1.5),pitch=r.n.pitch+shift,colour=COLOURS[r.n.part%COLOURS.length];
  c.globalAlpha=.2;c.fillStyle=colour;c.fillRect(x0,y(pitch)-thick/2,x1-x0,thick);c.globalAlpha=1;
  const name=Listen.name(pitch,this.flats);
  if(last[r.n.part]!==name&&x1-x0>22){c.fillStyle=colour;c.fillText(name,x0,Math.max(top+6,y(pitch)-thick/2-7));}
  last[r.n.part]=name;
  const heard=this.heard&&this.heard[r.i];if(!heard||!placed)continue;
  c.strokeStyle=colour;c.lineWidth=2;c.lineJoin="round";c.beginPath();let down=false;
  for(const [time,value] of heard){
   if(value===null||time>to){down=false;continue;}
   const px=this.toX(r.bar,r.visit,time)*width,py=Math.max(top+1,Math.min(top+size-1,y(value)));
   if(down)c.lineTo(px,py);else c.moveTo(px,py);down=true;
  }
  c.stroke();c.lineWidth=1;
 }
 if(!placed)this.note(c,width,top,size,this.tr("Placér takterne for at se tonekurven","Place the bars to see the pitch curve"));
 else if(this.samples&&!this.heard){c.fillStyle="#667";c.textAlign="right";c.fillText(this.tr("Lytter efter tonerne …","Listening for the pitches …"),width-6,top+10);}
};
AudioScore.prototype.paintOverview=function(){
 const duration=this.duration(),{c,width}=prepare(this.overview,46);if(!width||!duration)return;
 const r=this.region();
 if(r){c.fillStyle="rgba(120,170,255,.3)";c.fillRect(r.start/duration*width,0,(r.end-r.start)/duration*width,46);}
 if(this.samples){const mid=23,half=20/(this.peak||1);c.fillStyle="#aebbd8";for(let x=0;x<width;x+=3){const [lo,hi]=Listen.range(this.samples,x/width*duration,(x+2)/width*duration);c.fillRect(x,mid-hi*half,2,Math.max(1,(hi-lo)*half));}}
 c.fillStyle="#fff";c.globalAlpha=.55;for(const b of this.bars)c.fillRect(Math.round(b.start/duration*width),40,1,6);c.globalAlpha=1;
 c.fillStyle="#ffb84d";c.fillRect(Math.min(width-2,this.time()/duration*width),0,2,46);
};
// Measure the sounding pitch of every written note, a little at a time.
AudioScore.prototype.hear=async function(){
 const job=this.job={};this.heard=null;
 if(!this.samples||!this.bars.some(b=>b.exact)){this.paint();return;}
 const notes=this.played.map(n=>({pitch:n.pitch,from:Align.time(this.bars,this.form,n.start),to:Align.time(this.bars,this.form,Math.min(n.start+n.duration,this.form[this.form.length-1].start+this.form[this.form.length-1].length-1e-6))}));
 const work=Listen.follow(this.samples,notes,this.shift());let state,last=performance.now();
 while(!(state=work.next()).done){
  if(performance.now()-last<14)continue;
  await new Promise(done=>setTimeout(done));last=performance.now();
  if(this.job!==job||!this.player)return;
 }
 this.heard=state.value;this.paint();
};
AudioScore.prototype.addBar=function(bar){
 const {measure,system}=bar,tr=this.tr,rect=this.document.createElement("div");
 rect.className="forge-score-bar";rect.tabIndex=0;rect.style.left=bar.left*100+"%";rect.style.width=(bar.right-bar.left)*100+"%";
 for(const [k,v] of Object.entries({role:"button","aria-label":tr("Takt ","Bar ")+measure,"data-measure":measure}))rect.setAttribute(k,String(v));
 rect.addEventListener("pointerdown",event=>{
  if(event.button)return;
  // Touch keeps the pointer on the first bar unless it is released.
  if(rect.hasPointerCapture&&rect.hasPointerCapture(event.pointerId))rect.releasePointerCapture(event.pointerId);
  this.dragging={from:measure,to:measure,extend:event.shiftKey,x:event.clientX};this.preview();
 });
 rect.addEventListener("pointerenter",()=>{if(this.dragging){this.dragging.to=measure;this.dragging.moved=true;this.preview();}});
 rect.addEventListener("pointerup",event=>{
  event.preventDefault();const drag=this.dragging,lanes=system.lanes.getBoundingClientRect();
  if(drag&&!drag.moved&&!drag.extend&&!system.lanes.hidden&&event.clientY>=lanes.top&&this.player){
   this.dragging=null;const visit=this.visitOf(measure);this.stopAt=null;
   this.player.currentTime=this.toTime(bar,visit,(event.clientX-lanes.left)/lanes.width);this.start();this.follow();this.show();return;
  }
  this.finishDrag();
 });
 rect.addEventListener("keydown",event=>{
  if(event.key!=="Enter"&&event.key!==" ")return;
  event.preventDefault();event.stopPropagation();this.dragging={from:measure,to:measure,extend:event.shiftKey};this.finishDrag();
 });
 system.holder.appendChild(rect);bar.rect=rect;this.rects.push(bar);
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

// ---- View and playback -------------------------------------------------
AudioScore.prototype.zoom=function(by){view.zoom=Math.max(.6,Math.min(1.8,Math.round((view.zoom+by*.15)*100)/100));this.drawScore();};
AudioScore.prototype.large=function(on){
 this.isLarge=on;this.box.classList.toggle("forge-score-large",on);
 this.largeButton.textContent=on?this.tr("✕ Luk stort overblik","✕ Close large view"):this.tr("⛶ Stort overblik","⛶ Large view");
};
AudioScore.prototype.step=function(by){
 if(!this.player)return;
 const time=this.player.currentTime;let visit=Align.at(this.bars,time);
 if(visit<0)visit=time<this.bars[0].start?-1:this.bars.length;
 // Back first returns to the start of the bar that is playing.
 const to=by>0?visit+1:visit<this.bars.length&&visit>=0&&time-this.bars[visit].start>.6?visit:visit-1;
 const bar=this.bars[Math.max(0,Math.min(this.bars.length-1,to))];this.stopAt=null;
 this.player.currentTime=bar.start;this.follow();this.show();
};
// Play the written notes with a simple built-in tone, at the recorded times.
AudioScore.prototype.listen=function(what){
 this.listenTo=what;this.silence();
 if(this.player)this.player.muted=what==="notes";
 if(what!=="recording"&&!this.sound){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(Context){this.sound=new Context();this.volume=this.sound.createGain();this.volume.connect(this.sound.destination);}
 }
 if(this.sound){this.sound.resume();this.volume.gain.value=what==="both"?.45:.7;}
 this.show();if(this.player&&!this.player.paused)this.run();
};
AudioScore.prototype.silence=function(){
 for(const v of this.voices||[])try{v.stop();}catch(e){}
 this.voices=[];this.sent=null;
};
AudioScore.prototype.schedule=function(){
 const player=this.player;if(!player||player.paused||player.seeking||this.listenTo==="recording"||!this.sound||this.sound.state!=="running")return;
 const now=player.currentTime,rate=player.playbackRate||1,until=now+.14*rate,from=this.sent===null||this.sent===undefined?now-.03:this.sent;
 for(const n of this.played){
  const time=Align.time(this.bars,this.form,n.start);if(time<from||time>=until)continue;
  const seconds=Math.max(.08,(Align.time(this.bars,this.form,n.start+n.duration)-time)/rate),at=this.sound.currentTime+Math.max(0,(time-now)/rate);
  const tone=this.sound.createOscillator(),gain=this.sound.createGain();tone.type="triangle";tone.frequency.value=440*Math.pow(2,(n.pitch+this.shift()-69)/12);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.3,at+.008);gain.gain.setTargetAtTime(.09,at+.01,.25);gain.gain.setTargetAtTime(0,at+seconds*.92,.03);
  tone.connect(gain);gain.connect(this.volume);tone.start(at);tone.stop(at+seconds+.2);this.voices.push(tone);tone.onended=()=>{this.voices=this.voices.filter(v=>v!==tone);};
 }
 this.sent=until;
};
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
  this.follow();this.schedule();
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
 if(changed&&at&&this.shown[bar.measure]!==visit){this.shown[bar.measure]=visit;this.paintSystem(at.system);}
 for(const s of this.systems)if(s.cursor){
  const here=!!at&&s===at.system;if(s.cursor.hidden===here)s.cursor.hidden=!here;
  if(here)s.cursor.style.left=this.toX(at,visit,time)*100+"%";
 }
 const place=bar?(time-bar.start)/(bar.end-bar.start||1)*this.form[visit].length+1e-4:-1;
 for(const h of this.heads||[])h.node.classList.toggle("forge-score-sounding",!!bar&&h.measure===bar.measure&&place>=h.from&&place<h.to);
 this.clock.textContent=clock(time,this.tr)+" / "+clock(this.duration(),this.tr);
 this.paintOverview();
 if(changed){
  for(const b of this.rects)b.rect.classList.toggle("forge-score-now",b===at);
  if(at&&view.follow&&!player.paused){
   const box=at.system.holder.getBoundingClientRect(),head=this.playButton.parentNode.parentNode.getBoundingClientRect();
   if(box.bottom>innerHeight||box.top<head.bottom)at.system.holder.scrollIntoView({block:"start",behavior:"smooth"});
  }
  this.showStatus();
 }
};

// ---- Placing the bars --------------------------------------------------
AudioScore.prototype.shift=function(){return Number(this.wiki.getTiddler(this.syncTitle)?.fields["audio-shift"])||0;};
AudioScore.prototype.store=function(marks,keepHistory,shift=this.shift()){
 if(!keepHistory){this.history.push([this.marks(),this.shift()]);if(this.history.length>100)this.history.shift();}
 const chosen=this.selection(),old=this.wiki.getTiddler(this.syncTitle);
 const order=JSON.stringify(this.form.map(b=>b.measure));
 this.wiki.addTiddler(new $tw.Tiddler(old||{title:this.syncTitle},{"repertoire-audio-sync":JSON.stringify(marks),"repertoire-audio-order":order,"audio-shift":shift&&marks.length?String(shift):undefined}));
 this.measureTimes();
 if(chosen&&this.bars[chosen.to].end>this.bars[chosen.from].start)this.setRegion(this.bars[chosen.from].start,this.bars[chosen.to].end);
 this.visit=-2;this.follow();this.show();
};
AudioScore.prototype.undo=function(){if(this.history.length){const [marks,shift]=this.history.pop();this.store(marks,true,shift);this.message.textContent=this.tr("Fortrudt.","Undone.");}};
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
 const tr=this.tr,samples=this.samples;
 if(!samples){this.message.textContent=this.audio.editor?tr("Optagelsen indlæses stadig. Prøv igen om lidt.","The recording is still loading. Try again shortly."):tr("Vælg først lydfilen over noderne. Browseren skal have lov til at læse den.","First choose the audio file above the score. The browser needs permission to read it.");return;}
 this.findButton.disabled=true;
 try{
  const work=Align.follow(samples,this.played,this.form);let state,last=performance.now();
  while(!(state=work.next()).done){
   if(performance.now()-last<40)continue;
   this.message.textContent=tr("Lytter efter takterne … ","Listening for the bars … ")+Math.round(Math.min(.99,state.value)*100)+" %";
   await new Promise(done=>setTimeout(done));last=performance.now();
   if(!this.player)return;
  }
  const result=state.value;this.store(result.marks,false,result.quality>.65?0:result.shift);this.pending=0;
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
  const tempo=Math.round(60/((bar.end-bar.start)/this.form[this.visit].length*this.beat));
  parts.push(tr("Takt ","Bar ")+bar.measure+(times.length>1?tr(" ("+(times.indexOf(bar)+1)+". gang)"," (time "+(times.indexOf(bar)+1)+")"):"")+(bar.exact&&Number.isFinite(tempo)?tr(" · tempo ca. "," · tempo about ")+tempo:""));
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
 this.playButton.textContent=player&&!player.paused?"⏸ Pause":passage?tr("▶ Afspil valgte takter","▶ Play selected bars"):tr("▶ Afspil","▶ Play");
 this.wholeButton.disabled=!this.region();
 for(const b of this.listenButtons)b.setAttribute("aria-pressed",String(b.dataset.listen===this.listenTo));
 this.paintOverview();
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
 if(this.player&&changed[this.syncTitle]){this.measureTimes();this.visit=-2;this.paint();this.follow();this.hear();}
 if(this.player&&(changed[this.syncTitle]||changed[this.noteTitle])){
  const r=this.region();if(this.stopAt&&r)this.stopAt=r.end;
  this.show();if(this.audio.editor&&this.audio.editor._isPlayingRegion)this.run();
 }
 return result;
};
AudioScore.prototype.onDestroy=function(){
 this.silence();if(this.sound){this.sound.close();this.sound=null;}
 clearInterval(this.waiting);this.job=null;
 if(this.keys){this.document.removeEventListener("keydown",this.keys);this.keys=null;}
 this.player=undefined;this.dragging=null;
 this.observer?.disconnect();clearTimeout(this.resizing);
 if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;
 if(this.cancelDrag){this.document.removeEventListener("pointerup",this.cancelDrag);this.document.removeEventListener("pointercancel",this.cancelDrag);this.cancelDrag=null;}
};
exports["forge-audio-score"]=AudioScore;
})();
