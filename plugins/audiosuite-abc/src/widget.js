(function(){
"use strict";
// <$forge-audio-score tune="ABC tiddler" src="./recording.mp3" note="..."/>
// The selected passage lives in the note's start-seconds and end-seconds, the
// same fields AudioSuite's waveform uses. Bar times live in a separate tiddler,
// in ABC Musik's format, so marking bars never redraws the note being used.
const Widget=require("$:/core/modules/widgets/widget.js").widget;
const Align=require("$:/plugins/huwiki/audiosuite-abc/align.js");
const YouTube=require("$:/plugins/huwiki/audiosuite-abc/youtube.js");
const Listen=require("$:/plugins/huwiki/audiosuite-abc/listen.js");
const Transcribe=require("$:/plugins/huwiki/audiosuite-abc/transcribe.js");
const Chords=require("$:/plugins/huwiki/audiosuite-abc/chords.js");
const Film=require("$:/plugins/huwiki/audiosuite-abc/mp4-sound.js");
const Record=require("$:/plugins/huwiki/audiosuite-abc/record.js");
const Bends=require("$:/plugins/huwiki/audiosuite-abc/bends.js");
const Silent=require("$:/plugins/huwiki/audiosuite-abc/silent.js");
const COLOURS=["#1f5fd0","#b4540a","#1c7a4f","#7a3fb0"];
// Choices about the view last until the page is reloaded.
const view={what:"lead",form:"",rhythm:"",press:"bar",sound:true,pitch:true,loud:false,follow:true,zoom:1};
// Files chosen on the computer, by note. They last until the wiki is closed.
const files=new Map();
// What was heard in a recording, by note, so that it is only worked out once.
const heardIn=new Map();
// Notes where the recorder is open, and the metronome as it was used last.
// The tool that is open in the tune's own pencil, and the notes it last saw.
const tools=new Map(),seenSource=new Map();
const recorderOpen=new Set(),metronome={meter:"4/4",tempo:100,count:"1",sound:"light",mic:"",film:""};
const TYPES={mp3:"audio/mpeg",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",flac:"audio/flac",webm:"audio/webm",mp4:"video/mp4",m4v:"video/mp4",mov:"video/quicktime"};
const kind=file=>/^(audio|video)\//.test(file.type)?file.type.split(";")[0]:TYPES[file.name.split(".").pop().toLowerCase()]||"";
const megabytes=(n,tr)=>(n/1048576).toFixed(1).replace(".",tr(",","."))+" MB";
// Is this wiki served by TiddlyWiki on Node.js, as ForgeShare does?
function onServer(){return $tw.wiki.tiddlerExists("$:/plugins/tiddlywiki/tiddlyweb")||$tw.wiki.isShadowTiddler("$:/plugins/tiddlywiki/tiddlyweb/syncer")||!!$tw.modules.titles["$:/plugins/tiddlywiki/tiddlyweb/tiddlywebadaptor.js"];}
function optional(name){return $tw.modules.titles[name]?require(name):null;}
function AudioScore(tree,options){this.initialise(tree,options);}
AudioScore.prototype=Object.create(Widget.prototype);
// Lead Sheet hears several notes at once. Without it the workshop writes one voice.
const Ear=optional("$:/plugins/huwiki/leadsheet/ear.js");
// File Uploads can send a recording to GitHub, to Drive through TiddlyDock, or to the wiki's folder.
const uploads=()=>{const u=optional("$:/plugins/huwiki/file-uploads/safe.js");return u&&u.places?u:null;};
require("$:/plugins/huwiki/audiosuite-abc/roll-view.js").install(AudioScore.prototype,{COLOURS});
// The tune's own pencil: one row of tools. The score editor is ABC Musik's own.
AudioScore.prototype.showTools=function(box,{el,button}){
 const tr=this.tr,fields=this.wiki.getTiddler(this.noteTitle).fields,kept=fields["draft.of"]||this.noteTitle,recorded=!!(String(fields["repertoire-audio"]||"").trim()||String(fields["repertoire-youtube"]||"").trim());
 const list=[["score",tr("🎼 Noder","🎼 Score")],["roll",tr("🎹 Pianorulle","🎹 Piano roll")],["pitch",tr("〰 Bend og vibrato","〰 Bends and vibrato")]];
 if(recorded)list.push(["bars",tr("⏱ Takter i optagelsen","⏱ Bars in the recording")]);
 if(recorded&&/"transcribed-abc"/.test(fields["transcribed-state"]||""))list.push(["write",tr("🎙 Transskribér","🎙 Transcribe")]);
 let now=tools.get(kept)||"score";if(!list.some(x=>x[0]===now))now="score";
 const row=el("div","forge-score-choice forge-edit-tools");row.setAttribute("role","group");row.setAttribute("aria-label",tr("Redigér","Edit"));
 for(const [id,text] of list){const b=button(text,"",()=>{if(id===now)return;tools.set(kept,id);this.refreshSelf();});b.dataset.edit=id;b.setAttribute("aria-pressed",String(id===now));row.appendChild(b);}
 box.appendChild(row);
 const frame=box.closest(".tc-tiddler-frame");frame?.classList.toggle("forge-edit-beside",now!=="score");
 const editor=()=>frame?.querySelector(".huwabc-edit-workshop")?.huwabcEditor;if(now==="score")setTimeout(()=>editor()?.show());else setTimeout(()=>editor()?.hide());
 return now;
};
// Bends keep to their notes, also when the score was changed with another tool.
AudioScore.prototype.followDraft=function(){
 const source=this.tools.getSource(this.wiki,this.tuneTitle),before=seenSource.get(this.noteTitle);seenSource.set(this.noteTitle,source);
 if(!source||!before||before===source||!/bar \d/.test(this.wiki.getTiddlerText(this.bendTitle(),"")))return;
 if(!this.setSource(before))return;const names=this.rollNames();if(!this.setSource(source)){seenSource.set(this.noteTitle,before);return;}
 this.carryBends(names);this.pack();
};
AudioScore.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.children=[];
 const doc=this.document,box=doc.createElement("section");
 box.className="forge-score";this.box=box;parent.insertBefore(box,next);this.domNodes.push(box);
 if(!$tw.browser||doc!==document)return;
 const da=this.wiki.getTiddlerText("$:/language","").startsWith("$:/languages/da");
 const tr=this.tr=(d,e)=>da?d:e;
 const el=(tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
 const button=(text,title,action,cls)=>{const b=el("button","forge-score-button "+(cls||""),text);b.type="button";if(title)b.title=title;b.onclick=action;return b;};
 const fail=text=>{const p=el("p","forge-score-problem",text);p.setAttribute("role","status");box.appendChild(p);};
 const loader=optional("$:/plugins/huwiki/abc/loader.js"),Plan=optional("$:/plugins/huwiki/abc/repeat-plan.js"),Recording=optional("$:/plugins/huwiki/abc/mini-recording.js");
 if(!loader||!Plan||!Recording)return fail(tr("Installér ABC Musik, og genåbn wikien.","Install ABC Music and reopen the wiki."));
 let tuneTitle=this.getAttribute("tune","");
 this.noteTitle=this.getAttribute("note",this.getVariable("currentTiddler"));
 this.syncTitle=Recording.syncTitle(this.noteTitle);
 // In a note's own edit mode everything can be changed. Elsewhere the view is
 // for listening and practising.
 this.editing=this.getVariable("forge-score-edit")==="yes";
 // The card of a tune itself. Everything belongs to the tune and is kept in it.
 this.card=!!tuneTitle&&tuneTitle===this.noteTitle&&!!this.wiki.getTiddler(tuneTitle);
 this.draftMode=this.card&&this.editing&&!!this.wiki.getTiddler(tuneTitle).fields["draft.of"];
 if(this.card){this.unpack();clearTimeout(this.packing);if(this.draftMode)this.pack();else this.packing=setTimeout(()=>{this.packing=0;this.pack();},700);}
 let tool=null;this.tuneTitle=tuneTitle;this.tools=loader;
 if(this.draftMode){
  box.classList.add("forge-score-draft");tool=this.showTools(box,{el,button});
  this.ABC=require("$:/plugins/huwiki/abc/vendor/abcjs.js");this.Plan=Plan;if(!seenSource.has(this.noteTitle))seenSource.set(this.noteTitle,loader.getSource(this.wiki,tuneTitle));
  if(tool==="score")return;
  this.bendCache=null;this.followDraft();this.source=null;
 }
 // The notes are written from the recording when no tune is named.
 this.own=!tuneTitle||this.card&&!!this.wiki.getTiddler(this.syncTitle)?.fields["transcribed-tune"];
 // A YouTube link, or the video already attached to the tune in ABC Music.
 const Tube=optional("$:/plugins/huwiki/abc/mini-youtube.js"),link=this.getAttribute("src","").trim();
 // A recording in the wiki was chosen, here or on the recording itself.
 if(this.wiki.getTiddler(this.syncTitle)?.fields["audio-chosen"]==="yes"){files.delete(this.noteTitle);recorderOpen.delete(this.noteTitle);}
 const choice=files.get(this.noteTitle),picked=this.pickedFile=choice&&choice.instead===link?choice.file:null,kept=this.wiki.getTiddler(this.syncTitle)?.fields["audio-tiddler"];
 const named=tuneTitle&&!link?String(this.wiki.getTiddler(tuneTitle)?.fields["repertoire-audio"]||"").trim():"";
 const src=picked?"":link||(kept&&this.wiki.tiddlerExists(kept)?kept:"")||(named&&(this.wiki.tiddlerExists(named)||this.wiki.isShadowTiddler(named)||/^(https:|\.?\/)/.test(named))?named:"");
 const tube=!picked&&Tube&&(src?Tube.id(src):tuneTitle&&Tube.video(this.wiki,tuneTitle).id);
 if(this.own&&recorderOpen.has(this.noteTitle))return this.showRecorder(box,{el,button});
 if(this.own&&this.card&&!src&&!tube&&!picked)this.own=false;
 const silent=this.draftMode&&!src&&!tube&&!picked;if(silent)this.own=false;
 if(!src&&!tube&&!picked&&!silent){
  const before=this.wiki.getTiddler(this.syncTitle)?.fields["audio-file"],zone=el("div","forge-score-drop");
  if(this.own)zone.appendChild(button(tr("🎙 Optag her","🎙 Record here"),tr("Spil eller syng, og få det som noder","Play or sing, and get it as notes"),()=>this.openRecorder(),"forge-score-pick forge-score-mic"));
  zone.append(el("p","",before&&!this.own?tr("Vælg "+before+" igen. Så passer takterne stadig.","Choose "+before+" again. The bars still match it."):this.own?tr("Vælg en lydfil eller videofil"+(before?" (sidst: "+before+")":"")+", eller træk den hertil. Så skriver wikien noderne.","Choose an audio or video file"+(before?" (last: "+before+")":"")+", or drag it here. The wiki then writes the notes."):tr("Vælg en lydfil eller videofil på din computer, eller træk den hertil.","Choose an audio or video file on your computer, or drag it here.")),
   this.filePicker(el,tr("📁 Vælg en fil","📁 Choose a file")),...this.drivePicker(button),...this.insidePicker(el),el("p","forge-score-help",tr("Filen bliver på din computer og sendes ingen steder hen. Du kan også bruge et link til en YouTube-video.","The file stays on your computer and is sent nowhere. You can also use a link to a YouTube video.")));
  this.fileNote=el("p","forge-score-problem");this.fileNote.setAttribute("role","status");zone.appendChild(this.fileNote);
  // The wiki would otherwise import the file as a new note.
  for(const type of ["dragenter","dragover","dragleave","drop"])zone.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();zone.classList.toggle("forge-score-over",type==="dragenter"||type==="dragover");if(type==="drop"&&event.dataTransfer.files[0])this.pick(event.dataTransfer.files[0]);});
  box.appendChild(zone);return;
 }
 if(!tube&&/^https?:/i.test(src)&&src!==named)return fail(tr("Linket er ikke til en enkelt YouTube-video. Kopiér adressen fra selve videoen.","The link is not to a single YouTube video. Copy the address of the video itself."));
 const fetcher=!picked&&!tube&&uploads()?.fetcher(this.wiki.getTiddler(src));
 if(fetcher){
  // The recording is on Drive, and TiddlyDock can get it.
  const say=el("p","forge-score-help",tr("Henter optagelsen fra Drev …","Getting the recording from Drive …"));say.setAttribute("role","status");box.appendChild(say);
  fetcher().then(()=>{if(say.isConnected)this.refreshSelf();},()=>{say.textContent=tr("Optagelsen kunne ikke hentes fra Drev. Genindlæs wikien, eller vælg filen under TiddlyDock.","The recording could not be fetched from Drive. Reload the wiki, or select the file under TiddlyDock.");});return;
 }
 const from=this.from=picked?picked.name:tube?"YouTube "+tube:src;
 // A workshop writes notes, so its tools are always there.
 this.canEdit=this.editing||this.own&&!this.card;
 // A page that only brings a score and a recording together can also place bars.
 this.canPlace=this.canEdit||!this.card;
 if(this.own){
  const f=this.wiki.getTiddler(this.syncTitle)?.fields||{};
  if(f["transcribed-tune"]&&f["transcribed-from"]===from&&loader.getSource(this.wiki,f["transcribed-tune"]))tuneTitle=f["transcribed-tune"];
  else return this.offerTranscription(box,{el,button,tube,src,picked});
 }
 this.source=loader.getSource(this.wiki,tuneTitle);
 if(!this.source)return fail(tr("Vælg en melodi med tune=\"…\". Den skal være skrevet i ABC.","Choose a tune with tune=\"…\". It must be written in ABC."));
 this.tuneTitle=tuneTitle;this.tools=loader;
 try{this.ABC=require("$:/plugins/huwiki/abc/vendor/abcjs.js");this.Plan=Plan;if(!this.setSource(this.source))throw Error();}
 catch(e){return fail(tr("Noderne kan ikke læses.","The notation cannot be read."));}
 this.history=[];this.rects=[];this.systems=[];this.visit=-1;this.pending=-1;this.shown={};this.listenTo="recording";

 // One place for playback, then the score with the recording under every line.
 const head=this.head=el("div","forge-score-head");box.appendChild(head);
 const screen=this.screen=el("div","forge-score-video");screen.hidden=true;
 const controls=el("div","forge-score-controls"),transport=el("div","forge-score-transport");
 const back=button("⏮\uFE0E",tr("Forrige takt","Previous bar"),()=>this.step(-1)),forward=button("⏭\uFE0E",tr("Næste takt","Next bar"),()=>this.step(1));
 back.setAttribute("aria-label",back.title);forward.setAttribute("aria-label",forward.title);
 this.playButton=button("",tr("Mellemrum virker, når knappen er valgt","Space works while this button is selected"),()=>this.toggle(),"forge-score-play");
 this.clock=el("span","forge-score-clock");
 transport.append(back,this.playButton,forward,this.clock);
 this.overview=el("canvas","forge-score-overview");this.overview.title=tr("Klik for at gå til et sted i optagelsen","Click to go to a place in the recording");
 controls.append(transport,this.overview);head.append(screen,controls);
 this.tapBar=el("div","forge-score-tapbar");this.el=el;this.button=button;this.tapBar.hidden=true;head.append(this.tapBar);
 this.editBar=el("div","forge-score-edit");this.editBar.hidden=true;head.append(this.editBar);this.editor=null;
 this.pencil=button("✏️ "+tr("Redigér","Edit"),tr("Redigér noder, bend, vibrato og takter","Edit notes, bends, vibrato and bars"),()=>this.edit(this.editor?null:this.own?"write":"abc"),"forge-score-pencil");
 // While notes are changed only the buttons stay in sight. The video scrolls away.
 if(this.draftMode&&(tool==="roll"||tool==="pitch")){head.classList.add("forge-score-loose");this.head=el("div","forge-score-head forge-score-beside");this.head.append(transport,this.editBar);head.after(this.head);controls.hidden=false;}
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
 this.pencil.hidden=!this.canEdit||this.draftMode;
 bar.append(this.pencil,listen,this.loopButton,speed,this.wholeButton);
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
 // How much the written quavers swing when they are played. Kept with the tune.
 if(this.card&&!this.draftMode&&!this.canEdit&&this.beat===.25){
  const now=Math.round(Number(this.wiki.getTiddler(this.noteTitle)?.fields["abc-swing"]))||50,l=el("label","forge-score-press","Swing "),pick=el("select","forge-score-swing");
  for(const v of [...new Set([50,55,60,63,67,70,75,now])].sort((a,b)=>a-b)){const o=el("option","",v===50?tr("Lige","Straight"):v+" %"+(v===67?tr(" (triol)"," (triplet)"):""));o.value=v;pick.appendChild(o);}
  pick.value=now;pick.title=tr("Hvor sent den anden ottendedel i et slag kommer, når noderne spilles","How late the second quaver of a beat comes when the notes are played");
  pick.onchange=()=>{const t=this.wiki.getTiddler(this.noteTitle);if(t)this.wiki.addTiddler(new $tw.Tiddler(t,{"abc-swing":pick.value==="50"?undefined:pick.value},this.wiki.getModificationFields()));};
  l.appendChild(pick);look.append(l);
 }
 // The choices behind the notes are under the pencil. This goes straight there.
 if(this.card&&!this.draftMode&&!this.canEdit&&/"transcribed-abc"/.test(this.wiki.getTiddler(this.noteTitle)?.fields["transcribed-state"]||""))look.append(button(tr("🎙 Rytme, swing og form","🎙 Rhythm, swing and form"),tr("Åbner redigering, hvor du kan ændre, hvordan noderne er skrevet","Opens the editor, where you can change how the notes are written"),()=>{
  tools.set(this.noteTitle,"write");if(this.isLarge)this.large(false);this.dispatchEvent({type:"tm-edit-tiddler",tiddlerTitle:this.noteTitle,navigateFromTitle:this.noteTitle});
 },"forge-score-rewrite"));
 if(picked||src&&src===kept&&!link||this.own){
  // Which file this is, and whether it is kept in the wiki.
  const row=el("div","forge-score-tools forge-score-look forge-score-from");row.append(el("span","","🎵 "+this.from),this.filePicker(el,tr("Vælg en anden fil","Choose another file")),...(tube?[]:[...this.drivePicker(button),...this.insidePicker(el)]));
  if(picked){this.keepButton=button(tr("Gem filen i wikien","Keep the file in the wiki")+" ("+megabytes(picked.size,tr)+")",tr("Ellers skal du vælge den igen, næste gang wikien åbnes","Otherwise you choose it again the next time the wiki is opened"),()=>this.keepFile());row.appendChild(this.keepButton);if(picked.recorded)row.appendChild(button(tr("⬇ Hent filen","⬇ Download the file"),tr("Gem optagelsen på din computer","Save the recording on your computer"),()=>Record.download(picked)));}
  this.fileNote=el("span","forge-score-note","");this.fileNote.setAttribute("role","status");row.appendChild(this.fileNote);if(!this.card||picked)box.appendChild(row);
 }
 if(this.own&&!this.card){this.saveRow=el("div","forge-score-keep");this.saveRow.appendChild(button(tr("💾 Gem som nummer …","💾 Save as a tune …"),tr("Saml noder, optagelse og takter på ét kort, som resten af wikien kan bruge","Put notes, recording and bars on one card that the rest of the wiki can use"),()=>this.askSave(),"forge-score-save-open"));box.insertBefore(this.saveRow,look);}
 this.status=el("p","forge-score-status");box.appendChild(this.status);
 this.keyRow=el("div","forge-score-tools forge-score-key");this.keyRow.hidden=true;this.keyText=el("span");
 this.keyButton=button("",tr("Ændrer kun visningen. ABC-teksten bliver, som den er.","Changes only what is shown. The ABC text stays as it is."),()=>{
  this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),{"score-key":this.turn()?undefined:"recording"}));
 });
 this.keyRow.append(this.keyText,this.keyButton);box.appendChild(this.keyRow);
 this.chooser=el("div","forge-score-chooser");box.appendChild(this.chooser);
 this.paper=el("div","forge-score-paper");box.appendChild(this.paper);
 const help=el("p","forge-score-help",tr("Klik på en takt for at høre den. Træk hen over flere takter for at vælge et stykke. Klik i lydbølgen for at starte præcis dér. Klik på tiddlerens blyant for at ændre noder, bends og takter. Tonekurven viser, hvad der høres. De lyse felter viser, hvad der står i noderne.","Click a bar to hear it. Drag across several bars to select a passage. Click in the waveform to start exactly there. Click the tiddler's pencil to change notes, bends and bars. The pitch curve shows what is heard. The pale blocks show what is written."));
 box.appendChild(help);

 const adjust=this.adjust=el("details","forge-score-adjust");
 adjust.appendChild(el("summary","",tr("Få noder og optagelse til at passe sammen","Match the notation to the recording")));
 this.message=el("p","forge-score-message");this.message.setAttribute("role","status");
 this.findButton=button(tr("Find takterne automatisk","Find the bars automatically"),tr("Sammenligner tonerne i noderne med optagelsen. Alt sker i din browser.","Compares the written notes with the recording. Everything happens in your browser."),()=>this.find(),"forge-score-find");
 this.tapButton=button("","",()=>this.tapping?this.stopTapping():this.startTapping(),"forge-score-tap");
 this.markButton=button("",tr("Tryk, når du hører takten begynde","Press when you hear the bar begin"),()=>this.mark(),"forge-score-mark");
 this.undoButton=button(tr("Fortryd","Undo"),"",()=>this.undo());
 this.resetButton=button(tr("Fjern alle","Remove all"),tr("Fjern alle placerede takter","Remove every placed bar"),()=>{this.store([],{order:null});this.pending=this.fromBarOne(0);this.show();});
 this.tapHelp=el("p","forge-score-help",tr("Tryk mellemrum eller M på det første slag i hver takt, eller på hvert slag, hvis du har valgt det. T begynder altid næste takt, også hvis du mister tællingen. Y sætter et enkelt slag inde i takten. Den stiplede takt er den næste. Spiller de noget andet end noderne, fx en gentagelse mere eller en volte, så klik på den takt, der kommer nu. Afslut med Esc.","Press Space or M on the first beat of every bar, or on every beat if you have chosen that. T always begins the next bar, also if you lose count. Y sets a single beat inside the bar. The dashed bar is the next one. If they play something else than the score, such as another repeat or ending, click the bar that comes now. Finish with Esc."));
 const actions=el("div","forge-score-tools");
 if(tube){
  this.findButton.textContent=tr("Find takterne igen","Find the bars again");this.findButton.hidden=true;
  const pick=el("label","forge-score-button forge-score-file",tr("Find takterne ud fra en lydfil","Find the bars from an audio file")),input=el("input");
  input.type="file";input.accept="audio/*,video/*";input.onchange=()=>{const file=input.files[0];input.value="";if(file)this.fromFile(file);};pick.appendChild(input);
  pick.title=tr("Vælg en fil med samme indspilning som videoen. Den bliver på din computer.","Choose a file with the same performance as the video. It stays on your computer.");
  actions.append(this.tapButton,pick);
 }else actions.append(this.findButton,this.tapButton);
 // One press for each bar is enough while the tempo is steady.
 const press=el("label","forge-score-press",tr("Tryk på ","Press on ")),pick=this.pressPick=el("select"),eighths=Math.round(this.form.reduce((m,f)=>Math.max(m,f.length),0)*8);
 for(const [id,text] of [["bar",tr("hver takt","every bar")],["beat",tr("hvert slag","every beat")],...({5:["2+3","3+2"],7:["3+2+2","2+2+3","2+3+2"],8:["3+3+2"],9:["2+2+2+3","3+3+3"],10:["3+2+2+3"],11:["2+2+3+2+2","3+2+2+2+2"]}[eighths]||[]).map(g=>[g,tr("grupperne ","the groups ")+g])]){const o=el("option","",text);o.value=id;pick.appendChild(o);}
 pick.value=view.press;if(!pick.value)pick.value=view.press="bar";pick.title=tr("Hver takt er nok, når tempoet er jævnt. Vælg hvert slag dér, hvor I trækker eller skubber tempoet.","Every bar is enough while the tempo is steady. Choose every beat where you slow down or push.");
 pick.onchange=()=>{view.press=pick.value;};press.appendChild(pick);
 actions.append(this.markButton,this.undoButton,this.resetButton,press);
 this.actions=actions;
 const move=el("div","forge-score-tools");
 this.moveButtons=[button("−0,05 s".replace(",",tr(",",".")),tr("Flyt alle takter lidt tidligere","Move every bar a little earlier"),()=>this.move(-.05)),
  button("+0,05 s".replace(",",tr(",",".")),tr("Flyt alle takter lidt senere","Move every bar a little later"),()=>this.move(.05)),
  button("",tr("Flytter alle takter lige meget","Moves every bar by the same amount"),()=>this.moveHere())];
 move.append(el("span","",tr("Flyt alle:","Move all:")),...this.moveButtons);
 if(this.own)actions.hidden=true;
 adjust.append(this.message,...(this.own?[el("p","forge-score-help",tr("Her flytter du kun noderne i forhold til lyden eller videoen. Taktstregerne retter du under Transskribér.","Here you only move the notes against the sound or video. Correct the bar lines under Transcribe."))]:[]),actions,this.tapHelp,move,el("p","forge-score-help",tr("Er en enkelt takt placeret forkert? Klik på den i noderne, afspil lidt før, og tryk på knappen, når du hører den begynde.","Is a single bar in the wrong place? Click it in the score, play from just before it and press the button when you hear it begin.")));
 adjust.addEventListener("toggle",()=>{if(adjust.open&&this.pending<0)this.pending=this.fromBarOne(0);if(adjust.open&&this.player&&this.canPlace&&this.editor!=="bars")this.edit("bars");this.show();});
 box.appendChild(adjust);
 if(this.draftMode){help.hidden=true;adjust.hidden=tool!=="bars";}

 const fine=this.fine=el("details","forge-score-adjust forge-score-fine");
 fine.appendChild(el("summary","",tr("Klip præcist i bølgeformen (AudioSuite)","Edit the exact passage in the waveform (AudioSuite)")));
 const holder=el("div");fine.appendChild(holder);box.appendChild(fine);
 let audio=this.audio={editor:null},player;
 this.finding=false;if(!this.canPlace){adjust.hidden=true;this.message.hidden=true;box.insertBefore(this.message,this.chooser);}
 if(silent){
  // No recording: the notes themselves are played, at the written tempo.
  fine.hidden=listen.hidden=true;this.listenTo="notes";player=this.player=Silent.mount(this.silentLength());
 }else if(tube){
  // YouTube's rules: the video stays visible, and only its own sound is played.
  fine.hidden=listen.hidden=true;screen.hidden=false;
  player=this.player=YouTube.mount(screen,tube,{tr,login:Tube.loginEnabled(doc),onError:text=>{this.trouble=text;this.show();}});
 }else{
  audio=this.audio=this.makeChildWidget({type:optional("$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/waveform-editor-widget.js")&&this.widgetClasses["forge-audio"]?"forge-audio":"forge-score-audio",attributes:{
   src:{type:"string",value:src},note:{type:"string",value:this.noteTitle},
   speech:{type:"string",value:this.getAttribute("speech","")}},children:[]});
  this.children=[audio];audio.render(holder,null);
  // In a file:// wiki the browser asks for the audio file once. Show that first.
  const chooser=holder.querySelector("label");if(chooser)this.chooser.appendChild(chooser);
  player=this.player=audio.player;
  if(!optional("$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/waveform-editor-widget.js"))fine.hidden=true;
  if(player&&player.tagName==="VIDEO"){screen.hidden=false;player.controls=true;screen.appendChild(player);}
 }
 head.classList.toggle("forge-score-with-video",!screen.hidden);
 if(!player){head.hidden=bar.hidden=look.hidden=adjust.hidden=help.hidden=true;fine.hidden=false;fine.open=true;}
 else for(const type of ["play","pause","seeking","seeked","loadedmetadata","ratechange","timeupdate"])player.addEventListener(type,()=>{
  if(!this.player)return;
  waveform();
  if(type==="loadedmetadata"){if(!tube)Record.measure(player);this.guessOffset();this.offerSpeeds();this.applySpeed();this.measureTimes();this.paint();}
  if(type==="play"){this.trouble="";this.brought=null;}
  if(type!=="timeupdate")this.silence();
  this.follow();if(type!=="timeupdate")this.show();if(!player.paused)this.run();
 });
 const waveform=()=>{const e=audio.editor;if(!e||e.forgeScore)return;e.forgeScore=true;const play=e._playRegion;e._playRegion=function(){const r=play.call(this);setTimeout(()=>self.run());return r;};};
 const self=this;this.waveform=waveform;
 this.drawScore=()=>this.draw(this.ABC);
 this.measureTimes();this.drawScore();
 this.observer=new ResizeObserver(()=>{
  const width=this.paper.clientWidth;
  if(width&&Math.abs(width-this.drawnWidth)>24){clearTimeout(this.resizing);this.resizing=setTimeout(()=>this.player!==undefined&&this.drawScore(),120);}
 });
 this.observer.observe(this.paper);
 this.adjustHome=doc.createComment("adjust");adjust.before(this.adjustHome);
 this.scrolled=()=>{this.handsOff=performance.now()+6000;};
 for(const type of ["wheel","touchmove"])box.addEventListener(type,this.scrolled,{passive:true});
 this.keys=event=>{if(event.key==="Escape"&&this.isLarge)this.large(false);};doc.addEventListener("keydown",this.keys);
 // While tapping, the keys work wherever the focus is, except in text fields.
 this.tapKeys=event=>{
  if(!this.tapping||!this.player||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.target.closest&&event.target.closest("input:not([type=checkbox]),textarea,[contenteditable=true]"))return;
  if(event.key==="Escape"){event.preventDefault();event.stopPropagation();this.stopTapping();return;}
  if(event.key!==" "&&!/^[mty]$/i.test(event.key))return;
  event.preventDefault();event.stopPropagation();if(!event.repeat)this.mark(/t/i.test(event.key)?"bar":/y/i.test(event.key)?"beat":"");
 };
 doc.addEventListener("keydown",this.tapKeys,true);
 // Clicking the video moves the keyboard into YouTube's frame. Take it back.
 this.blurred=()=>setTimeout(()=>{
  if(!this.tapping||!this.player||doc.hasFocus()&&doc.activeElement!==this.player.frame)return;
  let here=true;try{here=window.parent.document.hasFocus();}catch(e){} // another program is in use
  if(here){window.focus();this.markButton.focus({preventScroll:true});}
 },50);
 window.addEventListener("blur",this.blurred);
 this.box=box;
 if(tube&&!this.marks().length&&this.canPlace&&!this.editing)adjust.open=true;
 // The waveform editor decodes the recording. Share its result.
 if(!tube&&!silent)this.waiting=setInterval(()=>{
  if(audio.plain){
   // No waveform editor here. Take what was just heard, or read the sound.
   clearInterval(this.waiting);const heard=heardIn.get(this.noteTitle);
   if(heard&&heard.from===this.from&&heard.whole)take(heard.whole,heard.seconds);
   else this.decode(src,audio.chosen||picked).then(whole=>{if(this.player)use(whole);},()=>{});
   return;
  }
  const buffer=audio.editor&&audio.editor._audioBuffer;if(!buffer)return;
  clearInterval(this.waiting);waveform();
  // An older AudioSuite does not notice that the browser stopped halfway through a film.
  const length=this.player&&this.player.duration;
  if(length>buffer.duration*1.02+.5&&!this.again){this.again=true;audio.editor._audioBuffer=null;this.decode(src,picked).catch(()=>buffer).then(whole=>{if(this.player)use(whole.duration>buffer.duration?whole:buffer);});return;}
  use(buffer);
 },200);
 const use=buffer=>take(Listen.mono(buffer),buffer.duration);
 const take=(samples,seconds)=>{
  const length=this.player&&this.player.duration;this.samples=samples;this.peak=Listen.peak(this.samples);this.paint();this.hear();
  // A recording that was just joined to the tune: put the bars in their places.
  if(this.card&&!this.marks().length){this.finding=true;if(this.canEdit&&!this.draftMode)adjust.open=true;this.message.hidden=false;Promise.resolve(this.find()).finally(()=>{this.finding=false;});}
  if(length>seconds*1.02+.5){this.message.hidden=false;this.message.textContent=this.tooShort(seconds,length);}
 };
 this.show();
 if(this.player&&this.draftMode)this.edit(tool);
 else if(this.player&&this.editing)this.edit("abc");
 // The file has the video's own times, so its waveform can be shown beside it.
 const same=this.own&&heardIn.get(this.noteTitle);
 if(tube&&same&&same.from===this.from&&same.samples&&this.player){this.samples=same.samples;this.peak=Listen.peak(this.samples);this.offset=this.fileOffset();this.paint();this.hear();this.guessOffset();}
 // Just written: show what was heard and what can be changed.
 if(this.player&&this.own&&this.canEdit&&!this.draftMode&&heardIn.get(this.noteTitle)?.fresh){heardIn.get(this.noteTitle).fresh=false;this.edit("write");}
};

// ---- Write the notes from the recording --------------------------------
AudioScore.prototype.offerTranscription=function(box,{el,button,tube,src,picked}){
 const tr=this.tr,zone=el("div","forge-score-drop");box.appendChild(zone);
 // YouTube does not let a page read its sound. The same video as a file does.
 if(tube)zone.append(el("p","",tr("YouTube giver ikke wikien lov til at læse lyden. Vælg den samme video som fil, eller træk den hertil. Så skriver wikien noderne og viser dem sammen med videoen fra YouTube.","YouTube does not let the wiki read the sound. Choose the same video as a file, or drag it here. The wiki then writes the notes and shows them with the video from YouTube.")),
  el("p","forge-score-help",tr("Er videoen din egen, kan du hente den i YouTube Studio: Indhold → Menu → Download. Du behøver ikke trække lyden ud, og filen bliver ikke gemt i wikien.","If the video is your own, download it in YouTube Studio: Content → Menu → Download. You need not extract the sound, and the file is not stored in the wiki.")));
 const earlier=this.wiki.filterTiddlers("[all[tiddlers]has[transcribed-state]]").filter(t=>this.wiki.getTiddler(t).fields["transcribed-from"]===this.from).pop();
 const say=this.fileNote=el("p","");say.setAttribute("role","status");
 if(!tube)zone.append(el("p","","🎵 "+this.from));
 if(earlier)zone.appendChild(button(tr("Åbn noderne fra sidst","Open the notes from last time"),earlier,()=>this.openEarlier(earlier)));
 const place=el("div");
 if(tube){
  const file=this.filePicker(el,tr("📁 Vælg videofilen","📁 Choose the video file"));file.querySelector("input").onchange=event=>{const f=event.target.files[0];event.target.value="";if(f)open(f);};zone.appendChild(file);
  for(const type of ["dragenter","dragover","dragleave","drop"])zone.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();zone.classList.toggle("forge-score-over",type==="dragenter"||type==="dragover");if(type==="drop"&&event.dataTransfer.files[0])open(event.dataTransfer.files[0]);});
 }
 if(Ear){
  // What is to be written. A tiddler can ask for something else: write="voice".
  const own=this.getAttribute("write","");if(this.what===undefined)this.what=own?own==="voice"?"":own:view.what;
  const l=el("label","forge-score-press",tr("Skriv ","Write ")),pick=el("select","forge-score-what");for(const [v,t] of this.writings().filter(w=>w[0]!=="chords")){const o=el("option","",t);o.value=v;pick.appendChild(o);}
  pick.value=this.what;pick.onchange=()=>{this.what=view.what=pick.value;};l.appendChild(pick);const tools=el("div","forge-score-tools");tools.appendChild(l);
  // The two choices that help the most can be made before the notes are written.
  const self=tr("Find selv","Automatic");
  for(const [key,label,list] of [["form","Form ",[["",self],["blues",tr("12-takters blues","Twelve-bar blues")]]],["rhythm",tr("Rytme ","Rhythm "),[["",self],["straight",tr("Lige ottendedele","Straight quavers")],["swing","Swing"]]]]){
   const box=el("label","forge-score-press",label),choice=el("select","forge-score-"+key);for(const [v,t] of list){const o=el("option","",t);o.value=v;choice.appendChild(o);}
   choice.value=own?"":view[key];if(own)view[key]="";choice.onchange=()=>{view[key]=choice.value;};box.appendChild(choice);tools.appendChild(box);
  }
  zone.append(tools);
 }
 zone.append(place,say,el("p","forge-score-help",Ear?tr("Becifringen er et udkast. Vælg Kun én stemme til sang eller et enkelt instrument. Lyden bliver i din egen browser.","The chord symbols are a draft. Choose One voice only for singing or a single instrument. The sound stays in your own browser."):tr("Wikien skriver én melodistemme. Den passer bedst til sang eller et enkelt instrument. Er det et helt band, eller er optagelsen rodet, så vælg Skriv akkorder + bas. Lyden bliver i din egen browser.","The wiki writes one melody line. It works best with singing or a single instrument. For a whole band or a noisy recording, choose Write chords + bass. The sound stays in your own browser.")));
 if(!tube)zone.append(this.filePicker(el,picked?tr("Vælg en anden fil","Choose another file"):tr("📁 Vælg din egen fil","📁 Choose your own file")),...this.drivePicker(button),...this.insidePicker(el),button(tr("🎙 Optag her","🎙 Record here"),"",()=>this.openRecorder()));
 // First the whole recording, so that it can be cut. Then the notes.
 const open=async file=>{
  say.textContent=tr("Læser lyden …","Reading the sound …");
  try{
   const buffer=await this.decode(src,file||picked);if(!zone.isConnected)return;say.textContent=this.missing>1?this.tooShort(buffer.duration,buffer.duration+this.missing):"";
   const own=file||picked,video=tube||own&&kind(own).startsWith("video")||!own&&/^video\//.test(this.wiki.getTiddler(src)?.fields.type||"");
   if(this.cutter)this.cutter.close();place.textContent="";
   place.appendChild(this.cutter=Record.trimmer({el,button,tr,buffer,chart:true,done:async(from,to,what)=>{
    const whole=from<.02&&to>buffer.duration-.02;
    if(video||whole)return this.transcribe(zone,say,buffer,{range:whole?null:[from,to],file:tube?file:null,what});
    await this.useCut(buffer,from,to,this.from.replace(/\.[a-z0-9]{2,4}$/i,"")+tr(" (klip)"," (cut)")+".wav");
    return this.transcribe(zone,say,this.cutBuffer,{what});
   }}));
  }catch(e){
   say.textContent=e.message==="choose"?tr("Vælg filen, så wikien må læse den.","Choose the file, so that the wiki may read it."):tr("Filen kan ikke læses som lyd. Prøv fx en MP3.","The file cannot be read as audio. Try an MP3, for example.");
  }
 };
 if(!tube)open();
};
// What is listened for: a chord chart, a lead sheet or one voice.
const earFor=what=>what==="chords"?"band":what&&Ear?"sheet":"voice";
// Listens for what is to be written. All are kept,
// so that another choice is written at once. say shows how far it is.
AudioScore.prototype.hearFor=async function(store,what,samples,from,say,alive){
 const kind=earFor(what);
 if(!store[kind]){
  const work=kind==="band"?Chords.hear(samples,from):kind==="sheet"?Ear.listen(samples,from):Transcribe.notes(samples);let state,last=performance.now();
  while(!(state=work.next()).done){
   if(performance.now()-last<40)continue;
   say.textContent=(kind==="band"?this.tr("Lytter efter akkorder, bas og takt … ","Listening for chords, bass and beat … "):kind==="sheet"?this.tr("Lytter efter melodi, bas og akkorder … ","Listening for melody, bass and chords … "):this.tr("Lytter efter tonerne … ","Listening for the notes … "))+Math.round(state.value*100)+" %";
   await new Promise(done=>setTimeout(done));last=performance.now();if(!alive())return false;
  }
  if(kind==="voice"&&from)for(const n of state.value.notes){n.from+=from;n.to+=from;}
  store[kind]=state.value;
 }
 store.heard=kind==="sheet"?Ear.heard(store.sheet,what):store[kind];return true;
};
// lead: melody and chords. bass: bass and chords. both. chords: a rough chart.
// "": one voice.
AudioScore.prototype.writings=function(){const tr=this.tr;return [...(Ear?[["lead",tr("Melodi og becifring","Melody and chords")],["bass",tr("Bas og becifring","Bass and chords")],["both",tr("Melodi, bas og becifring","Melody, bass and chords")]]:[]),["chords",tr("Akkorder + bas (groft)","Chords + bass (rough)")],["",tr("Kun én stemme","One voice only")]];};
// Hear the notes and write them. range: only this part of a video. grid: the
// metronome that was used.
AudioScore.prototype.transcribe=async function(zone,say,buffer,{range,file,grid,what:asked}){
 const tr=this.tr;if(this.busy)return;this.busy=true;const writes=[...zone.querySelectorAll(".forge-score-write")];for(const w of writes)w.disabled=true;
 try{
  const samples=Listen.mono(buffer),from=range?range[0]:0,part=range?samples.slice(Math.round(range[0]*Align.RATE),Math.round(range[1]*Align.RATE)):samples;
  const what=asked||(Ear?this.what??view.what:""),store={from:this.from,fresh:true,name:file&&file.name,samples:file&&samples,whole:samples,seconds:buffer.duration};
  if(!await this.hearFor(store,what,part,from,say,()=>zone.isConnected))return;
  const heard=store.heard;if(!heard.notes.length)throw Error("no-notes");
  if(range)heard.seconds=samples.length/Align.RATE;
  const choices={changes:[]};if(what)choices.what=what;if(what&&what!=="chords"&&view.form)choices.form=view.form;if(what!=="chords"&&view.rhythm)choices.rhythm=view.rhythm;if(range){choices.from=range[0];choices.to=range[1];}
  if(grid){choices.meter=grid.meter;choices.bars=Record.bars(grid.start,Record.meter(grid.meter,grid.tempo),heard.notes,heard.notes[heard.notes.length-1].to).bars;}
  heardIn.set(this.noteTitle,store);
  recorderOpen.delete(this.noteTitle);this.writeNotes(choices,true);
 }catch(e){
  if(!e.message||!/^(silent|too-long|no-notes)$/.test(e.message))console.error("AudioSuite ABC:",e);
  for(const w of writes)w.disabled=false;say.textContent={"silent":tr("Der er ingen lyd i filen.","There is no sound in the file."),"too-long":asked==="chords"?tr("Stykket er over 20 minutter. Klip det kortere.","The passage is longer than 20 minutes. Cut it shorter."):tr("Stykket er over 10 minutter. Klip det kortere.","The passage is longer than 10 minutes. Cut it shorter."),
   "no-notes":tr("Der blev ikke hørt nogen tydelige toner.","No clear notes were heard.")}[e.message]||tr("Noderne kunne ikke skrives.","The notes could not be written.")+(e.message?" ("+e.message+")":"");
  if(asked!=="chords"&&e.message!=="silent")say.textContent+=tr(" Prøv Skriv akkorder + bas: Den klarer også rodede optagelser."," Try Write chords + bass: it also handles noisy recordings.");
 }finally{this.busy=false;}
};
// The part that was chosen becomes a file of its own.
AudioScore.prototype.useCut=async function(buffer,from,to,name){
 const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=32000,work=new Context(1,Math.max(1,Math.ceil((to-from)*rate)),rate),source=work.createBufferSource();
 source.buffer=buffer;source.connect(work.destination);source.start(0,from,to-from);const made=await work.startRendering(),cut=Record.cut([made.getChannelData(0)],rate,.0001,made.duration);
 this.cutBuffer=new Context(1,cut.length,rate).createBuffer(1,cut.length,rate);this.cutBuffer.copyToChannel(cut,0);
 const file=new File([Record.wav(cut,rate)],name,{type:"audio/wav"});file.recorded=true;files.set(this.noteTitle,{file,instead:this.getAttribute("src","").trim()});this.pickedFile=file;this.from=name;
 this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),{"audio-file":name,"audio-tiddler":undefined}));
};
// The same samples at the speed they were recorded at, as a file of its own.
AudioScore.prototype.rightSpeed=async function(speed){
 if(this.busy)return;const tr=this.tr;this.busy=true;
 try{
  this.writeNote.textContent=tr("Retter lyden …","Correcting the sound …");
  const picked=this.pickedFile,wrong=await this.decode(this.from,picked),rate=Math.round(wrong.sampleRate*speed),Context=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const right=new Context(1,1,rate).createBuffer(wrong.numberOfChannels,wrong.length,rate);for(let c=0;c<wrong.numberOfChannels;c++)right.copyToChannel(wrong.getChannelData(c),c);
  const choices=this.choices();for(const k of ["bars","beats","begins"])delete choices[k];for(const k of ["from","to"])if(choices[k]!==undefined)choices[k]/=speed;
  await this.useCut(right,0,right.duration,this.from.replace(/\.[a-z0-9]{2,4}$/i,"")+tr(" (rettet)"," (corrected)")+".wav");
  this.samples=Listen.mono(this.cutBuffer);const store={from:this.from,fresh:true,samples:this.samples};
  if(!await this.hearFor(store,choices.what,this.samples,0,this.writeNote,()=>!!this.player))return;
  heardIn.set(this.noteTitle,store);this.writeNotes(choices,true);
 }catch(e){this.writeNote.textContent=e.message==="choose"?tr("Vælg filen igen under Ny fil først.","Choose the file again under New file first."):tr("Lyden kunne ikke rettes.","The sound could not be corrected.");}
 finally{this.busy=false;}
};
AudioScore.prototype.useFile=function(file){
 file.recorded=true;files.set(this.noteTitle,{file,instead:this.getAttribute("src","").trim()});this.pickedFile=file;this.from=file.name;
 this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),{"audio-file":file.name,"audio-tiddler":undefined}));
};
AudioScore.prototype.openRecorder=function(){if(this.player)this.player.pause();recorderOpen.add(this.noteTitle);this.unchoose();this.refreshSelf();};
AudioScore.prototype.unchoose=function(){const t=this.wiki.getTiddler(this.syncTitle);if(t&&t.fields["audio-chosen"])this.wiki.addTiddler(new $tw.Tiddler(t,{"audio-chosen":undefined}));};
AudioScore.prototype.showRecorder=function(box,{el,button}){
 const tr=this.tr,zone=el("div","forge-score-drop forge-score-studio"),say=el("p","");say.setAttribute("role","status");box.appendChild(zone);
 const leave=()=>{recorderOpen.delete(this.noteTitle);this.refreshSelf();};
 const again=()=>{
  if(this.cutter){this.cutter.close();this.cutter=null;}zone.textContent="";say.textContent="";
  this.recorder=Record.recorder({el,button,tr,remember:metronome,meters:Object.keys(Transcribe.METERS).map(m=>[m,this.meterLabel(m)]),cancel:leave,done:take=>{
   this.recorder=null;zone.textContent="";
   this.cutter=Record.trimmer({el,button,tr,buffer:take.buffer,range:take.range,chart:true,done:async(from,to,what)=>{
    if(take.film&&!take.unread){// The film stays whole. Only the chosen part is written.
     this.useFile(take.film);const whole=from<.02&&to>take.buffer.duration-.02;
     return this.transcribe(zone,say,take.buffer,{what,range:whole?null:[from,to],grid:take.meter&&{start:take.start,meter:take.meter,tempo:take.tempo}});
    }
    await this.useCut(take.buffer,from,to,take.name);
    await this.transcribe(zone,say,this.cutBuffer,{what,grid:take.meter&&{start:take.start-from,meter:take.meter,tempo:take.tempo}});
   }});
   let saved=false;const sure=next=>()=>{if(saved||window.confirm(tr("Optagelsen er ikke gemt. Vil du kassere den?","The recording is not saved. Discard it?")))next();};
   const row=el("div","forge-score-tools");row.append(button(tr("🎙 Optag igen","🎙 Record again"),"",sure(again)),button(tr("⬇ Hent optagelsen","⬇ Download the recording"),tr("Gem den uklippede optagelse på din computer","Save the uncut recording on your computer"),()=>{saved=true;Record.download(take.film||new File([Record.wav(take.buffer.getChannelData(0),take.buffer.sampleRate)],take.name,{type:"audio/wav"}));}),button(tr("Annullér","Cancel"),"",sure(leave)));
   if(take.unread)say.textContent=tr("Browseren kan ikke læse lyden i sin egen film. Noderne bliver skrevet ud fra lydoptagelsen, og du kan hente filmen.","The browser cannot read the sound of its own film. The notes are written from the sound recording, and you can download the film.");
   zone.append(el("p","",tr("Klip i begyndelsen og slutningen, hvis der er noget, der ikke skal med.","Cut the beginning and the end if something should not be there.")),this.cutter,say,row);
  }});
  zone.append(this.recorder,el("p","forge-score-help",tr("Spiller du til metronomen, kender wikien taktslagene, også når melodien begynder med en pause eller en optakt. Lyden bliver i din egen browser.","When you play to the metronome, the wiki knows the beats, also when the tune begins with a rest or an upbeat. The sound stays in your own browser.")));
 };
 again();
};
// Bar times, choices and bends belong to one recording. They are put away with
// its notes when another recording is opened, and taken out again.
const STATE=["file-offset","repertoire-audio-sync","repertoire-audio-order","audio-order","audio-shift","score-key","transcribed-abc","transcribe"];
AudioScore.prototype.putAway=function(){
 const f=this.wiki.getTiddler(this.syncTitle)?.fields||{},tune=f["transcribed-tune"]&&this.wiki.getTiddler(f["transcribed-tune"]);if(!tune)return;
 const state={bends:this.wiki.getTiddlerText(this.bendTitle(),"")};for(const k of STATE)if(f[k]!==undefined)state[k]=f[k];
 this.wiki.addTiddler(new $tw.Tiddler(tune,{"transcribed-from":f["transcribed-from"],"transcribed-state":JSON.stringify(state)}));
};
AudioScore.prototype.takeOut=function(tune,state){
 const fields={"transcribed-tune":tune,"transcribed-from":this.from};for(const k of STATE)fields[k]=state[k];
 this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),fields));
 if(state.bends||this.wiki.tiddlerExists(this.bendTitle()))this.wiki.addTiddler(new $tw.Tiddler({title:this.bendTitle(),type:"text/plain",text:state.bends||""}));
 this.bendCache=null;this.setRegion(undefined,undefined);
};
AudioScore.prototype.openEarlier=function(title){
 let state;try{state=JSON.parse(this.wiki.getTiddler(title).fields["transcribed-state"]);}catch(e){return;}
 this.putAway();this.takeOut(title,state);this.refreshSelf();
};
// The sound of a YouTube video once more, for new choices or a fresh start.
AudioScore.prototype.fileAgain=async function(file){
 if(this.busy||!this.writeNote)return;this.busy=true;
 try{this.writeNote.textContent=this.tr("Læser lyden …","Reading the sound …");this.samples=Listen.mono(await this.decode("",file));this.peak=Listen.peak(this.samples);this.offset=0;heardIn.delete(this.noteTitle);
  // Another file may be cut differently.
  this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getTiddler(this.syncTitle),{"file-offset":undefined}));
  if(await this.listenAgain()){Object.assign(heardIn.get(this.noteTitle),{name:file.name,samples:this.samples});this.writeNotes(this.choices());this.guessOffset();}
 }catch(e){this.writeNote.textContent=this.tr("Filen kan ikke læses som lyd. Prøv fx en MP4 eller MP3.","The file cannot be read as audio. Try an MP4 or MP3, for example.");}
 finally{this.busy=false;}
};
AudioScore.prototype.tooShort=function(got,all){
 const s=v=>Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0");
 return this.tr("Browseren kunne kun læse lyden til ","The browser could only read the sound up to ")+s(got)+this.tr(" af "," of ")+s(all)+this.tr(". Der kommer derfor ikke noder til resten. Prøv med en lydfil, fx MP3.",". There will be no notes for the rest. Try an audio file, such as MP3.")+(this.told?" ("+this.told+")":"");
};
AudioScore.prototype.decode=async function(src,picked){
 let bytes;const track=!picked&&this.wiki.getTiddler(src);picked=picked||track&&track.fields._canonical_uri&&uploads()?.held(track.fields._canonical_uri);
 if(picked)bytes=await picked.arrayBuffer();
 else if(track&&track.fields.text){const data=atob(track.fields.text.replace(/\s+/g,""));bytes=Uint8Array.from(data,c=>c.charCodeAt(0)).buffer;}
 else{const url=new URL(track&&track.fields._canonical_uri||src,location.href);if(url.protocol==="file:"||url.origin!==location.origin)throw Error("choose");bytes=await(await fetch(url.href)).arrayBuffer();}
 const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 // Safari may stop halfway through the sound of a film: Film.read gets the rest.
 const buffer=await Film.read(bytes,data=>new Context(1,1,44100).decodeAudioData(data),(channels,length,rate)=>new Context(1,1,rate).createBuffer(channels,length,rate));this.missing=buffer.missing||0;this.told=buffer.told||"";return buffer;
};
AudioScore.prototype.choices=function(){return Transcribe.parse(this.wiki.getTiddler(this.syncTitle)?.fields.transcribe);};
// Write the tune again with these choices. Bars and recording match at once.
AudioScore.prototype.writeNotes=function(choices,first){
 const tr=this.tr,wiki=this.wiki,f=wiki.getTiddler(this.syncTitle)?.fields||{},store=heardIn.get(this.noteTitle);if(!store||store.from!==this.from)return false;
 let title=!first&&this.tuneTitle;
 if(!title){const base=(store.name||this.from).replace(/\.[a-z0-9]{2,4}$/i,"").replace(/ · (optagelse|recording)$/,"")+tr(" · transskription"," · transcription");title=base;for(let n=2;wiki.tiddlerExists(title)||wiki.isShadowTiddler(title);n++)title=base+" "+n;}
 else if(this.source!==f["transcribed-abc"]||wiki.getTiddlerText(this.bendTitle(),"")){
  if(!window.confirm(tr("Noderne skrives forfra. Dine egne rettelser i dem forsvinder. Vil du fortsætte?","The notes are written again. Your own corrections in them are lost. Continue?")))return false;
  if(wiki.getTiddlerText(this.bendTitle(),""))this.setBends({});
 }
 const chart=choices.what==="chords"&&store.band,sheet=!chart&&choices.what&&Ear&&store.sheet,options={...choices,title:this.card?(/^T:\s*(.*)$/m.exec(this.source||"")?.[1]||wiki.getTiddler(this.noteTitle)?.fields["draft.title"]||this.noteTitle):(store.name||this.from).replace(/\.[a-z0-9]{2,4}$/i,"")},result=chart?Chords.write(chart,options,Transcribe):sheet?Ear.write(sheet,options,Transcribe):Transcribe.write(store.heard,options);store.result=result;result.abc=Transcribe.bassSound(result.abc);if(choices.octave&&!chart)result.abc=Transcribe.lower(result.abc);
 if(first){this.putAway();this.takeOut(title,{});}
 if(!first){store.past=store.past||[];store.past.push(f.transcribe||"");}
 const old=wiki.getTiddler(title),offset=first?0:this.fileOffset();
 wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{type:"text/vnd.tiddlywiki",tags:"ABC",text:""},old,{title,"abc-source":result.abc,"abc-swing":result.swing?String(result.swing):undefined,"abc-accompaniment":Transcribe.backing(old?.fields["abc-accompaniment"],result.abc,result.chart),...(chart||old?.fields["transcribed-chart"]?{"abc-chords-overview":result.chart?"yes":undefined,"transcribed-chart":result.chart?"yes":undefined}:{})},wiki.getModificationFields()));
 wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},wiki.getTiddler(this.syncTitle),{"transcribed-tune":title,"transcribed-from":this.from,"transcribed-abc":result.abc,transcribe:Transcribe.format(choices)||undefined,
  "repertoire-audio-sync":JSON.stringify(result.marks.concat(result.inner||[]).sort((a,b)=>a.time-b.time).map(m=>({...m,time:Math.round((m.time+offset)*1000)/1000}))),"repertoire-audio-order":JSON.stringify(result.bars.map((b,i)=>i+1)),"audio-order":undefined,"audio-shift":undefined,"score-key":undefined}));
 this.history=[];if(first)this.refreshSelf();else{this.setRegion(undefined,undefined);setTimeout(()=>{if(this.editor==="write")this.showWriting();});}
 return true;
};
// ---- A tune with its recording -------------------------------------------
// The tune's own tiddler holds everything: abc-source, repertoire-audio (a
// tiddler, a file or an address) or repertoire-youtube, the bar times that the
// mini mixer reads, and in transcribed-state the choices and bends. While one
// works, the bar times lie beside the tune, as ABC Music does, so that a tap
// does not draw the tune again. pack and unpack keep the two alike.
AudioScore.prototype.silentLength=function(){const f=this.form[this.form.length-1];return Math.max(.5,(f.start+f.length)*this.secondsPerWhole);};
AudioScore.prototype.packed=function(corrected){
 const f=this.wiki.getTiddler(this.syncTitle)?.fields||{},state={},bends=this.wiki.getTiddlerText(this.bendTitle(),"");
 for(const k of STATE)if(f[k]!==undefined&&!/^repertoire-/.test(k))state[k]=f[k];
 // Only whether the notes were corrected by hand, not all of them once more.
 if(f["transcribed-tune"])state["transcribed-abc"]=corrected||(f["transcribed-abc"]===this.wiki.getTiddler(this.noteTitle)?.fields["abc-source"]?"same":"changed");
 if(bends)state.bends=bends;
 return {"repertoire-audio-sync":f["repertoire-audio-sync"]||undefined,"repertoire-audio-order":f["repertoire-audio-order"]||undefined,"transcribed-state":Object.keys(state).length?JSON.stringify(state):undefined};
};
const stamp=fields=>{let n=5381;const s=[fields["repertoire-audio-sync"],fields["repertoire-audio-order"],fields["transcribed-state"]].map(x=>x||"").join("\n");for(let i=0;i<s.length;i++)n=(n*33^s.charCodeAt(i))>>>0;return n.toString(36);};
AudioScore.prototype.pack=function(){
 const wiki=this.wiki,tune=wiki.getTiddler(this.noteTitle);if(!tune||!wiki.tiddlerExists(this.noteTitle))return;
 if(!wiki.tiddlerExists(this.syncTitle)){if(!wiki.tiddlerExists(this.bendTitle()))return;wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle}));}
 const now=this.packed(),mark=stamp(now),side=wiki.getTiddler(this.syncTitle);
 if(stamp(tune.fields)!==mark)wiki.addTiddler(new $tw.Tiddler(tune,now,wiki.getModificationFields()));
 if(side.fields["kept-in-tune"]!==mark)wiki.addTiddler(new $tw.Tiddler(side,{"kept-in-tune":mark}));
};
AudioScore.prototype.unpack=function(){
 const wiki=this.wiki,f=wiki.getTiddler(this.noteTitle).fields,side=wiki.getTiddler(this.syncTitle)?.fields,mark=stamp(f);
 // A draft is the truth about itself. What an earlier draft left behind is not.
 if(this.draftMode&&side&&side["kept-in-tune"]!==mark||this.draftMode&&!side&&wiki.tiddlerExists(this.bendTitle())){wiki.deleteTiddler(this.syncTitle);wiki.deleteTiddler(this.bendTitle());this.bendCache=null;return this.unpack();}
 if(!f["repertoire-audio-sync"]&&!f["transcribed-state"])return;
 // Beside the tune: nothing yet, or what this tune held before it was replaced.
 if(side&&(side["kept-in-tune"]===mark||!["same","changed"].some(x=>side["kept-in-tune"]===stamp(this.packed(x)))))return;
 let state={};try{state=JSON.parse(f["transcribed-state"]||"{}");}catch(e){}
 const fields={title:this.syncTitle,"kept-in-tune":mark,"repertoire-audio-sync":f["repertoire-audio-sync"],"repertoire-audio-order":f["repertoire-audio-order"]};
 for(const k of STATE)if(state[k]!==undefined&&!/^repertoire-/.test(k))fields[k]=state[k];
 if(state["transcribed-abc"]){fields["transcribed-abc"]=state["transcribed-abc"]==="same"?f["abc-source"]:state["transcribed-abc"];fields["transcribed-tune"]=this.noteTitle;
  const id=optional("$:/plugins/huwiki/abc/mini-youtube.js")?.video(wiki,this.noteTitle).id;fields["transcribed-from"]=f["repertoire-audio"]||(id?"YouTube "+id:"");}
 wiki.addTiddler(new $tw.Tiddler(fields));
 if(state.bends||wiki.tiddlerExists(this.bendTitle()))wiki.addTiddler(new $tw.Tiddler({title:this.bendTitle(),type:"text/plain",text:state.bends||""}));
 this.bendCache=null;
};
const adjusted=score=>{if(score.adjust)score.adjust.open=false;};
const free=(wiki,title)=>{let t=title;for(let n=2;wiki.tiddlerExists(t)||wiki.isShadowTiddler(t);n++)t=title+" "+n;return t;};
AudioScore.prototype.askSave=function(){
 const tr=this.tr,el=this.el,button=this.button,row=this.saveRow;if(row.children.length>1){row.lastChild.remove();return;}
 const form=el("div","forge-score-save-form"),name=el("input");name.type="text";name.value=/^T:\s*(.*)$/m.exec(this.source)?.[1]||this.from.replace(/\.[a-z0-9]{2,4}$/i,"");
 const label=el("label","",tr("Nummerets navn ","Name of the tune "));label.appendChild(name);form.appendChild(label);
 const file=this.pickedFile,tube=this.player && this.player?.tube?this.from.replace(/^YouTube /,""):"",places=[];
 if(file){
  places.push(["wiki",tr("Læg optagelsen i wikien","Keep the recording in the wiki")+" ("+megabytes(file.size,tr)+")"]);
  // A wiki on a server shows only the files in its folder "files".
  const direct=uploads()?.places()||[];for(const p of direct)if(!p.limit||file.size<=p.limit)places.push(["send:"+p.name,(p.dock?tr("Læg optagelsen på Google Drev med TiddlyDock","Put the recording on Google Drive with TiddlyDock"):p.name==="github"?tr("Læg optagelsen på GitHub ved siden af wikien","Put the recording on GitHub beside the wiki"):tr("Læg optagelsen i wikiens mappe","Put the recording in the wiki's folder"))+" ("+megabytes(file.size,tr)+")"]);
  if(!direct.some(p=>p.server))places.push(["beside",onServer()?tr("Læg optagelsen som fil i wikiens mappe files","Keep the recording as a file in the wiki's folder files"):tr("Læg optagelsen som fil i samme mappe som wikien","Keep the recording as a file in the same folder as the wiki")]);
  places.push(["youtube",tr("Brug den samme video på YouTube","Use the same video on YouTube")]);
 }
 const sending=places.find(p=>/^send:/.test(p[0]));let place=file&&sending&&file.size>1048576?sending[0]:file&&file.size>10*1048576?"beside":"wiki";const link=el("input");link.type="url";link.placeholder="youtu.be/…";link.setAttribute("aria-label",tr("Link til YouTube","YouTube link"));link.hidden=true;
 const note=el("p","forge-score-help"),explain=()=>{link.hidden=place!=="youtube";note.textContent=!file?"":{"send:google-drive":tr("Wikien forbliver let. Filen kommer i den mappe på Drev, som du har valgt i TiddlyDock, og følger mappens deling.","The wiki stays light. The file goes to the Drive folder you have chosen in TiddlyDock, and is shared as that folder is."),"send:wiki-folder":onServer()?tr("Wikien forbliver let. Serveren lægger selv filen i mappen files, og alle dine enheder kan afspille den.","The wiki stays light. The server puts the file in the folder files, and all your devices can play it."):tr("Wikien forbliver let. Første gang vælger du den mappe, wikien ligger i. Ligger wikien på nettet, skal filen også op dertil.","The wiki stays light. The first time, choose the folder the wiki is in. If the wiki is online, upload the file there too."),"send:github":tr("Wikien forbliver let. Filen bliver sendt med samme adgang, som wikien gemmes med. Alle, der kan se siden, kan se optagelsen. Husk også at gemme wikien.","The wiki stays light. The file is sent with the same access the wiki is saved with. Everyone who can see the page can see the recording. Remember to save the wiki too."),wiki:file.size>5*1048576?tr("Så virker nummeret overalt, men wikien bliver tungere at åbne og gemme.","The tune then works everywhere, but the wiki is slower to open and save."):tr("Så følger optagelsen altid med wikien.","The recording then always follows the wiki."),beside:onServer()?tr("Wikien forbliver let. Filen bliver hentet nu. Læg den i undermappen files i wikiens mappe, ved siden af mappen tiddlers. Findes files ikke, så opret den.","The wiki stays light. The file is downloaded now. Put it in the subfolder files in the wiki's folder, beside the folder tiddlers. If there is no files folder, create it."):tr("Wikien forbliver let. Filen bliver hentet nu. Læg den ved siden af wikien, og upload den samme sted, hvis wikien ligger på nettet.","The wiki stays light. The file is downloaded now. Put it beside the wiki, and upload it to the same place if the wiki is online."),youtube:tr("Fylder ikke noget i wikien. Begynder videoen på YouTube tidligere end din fil, retter du det bagefter under Transskribér.","Takes no room in the wiki. If the video on YouTube begins before your file, correct it afterwards under Transcribe.")}[place];};
 for(const [id,text] of places){const l=el("label","forge-score-place-choice"),r=el("input");r.type="radio";r.name="place-"+this.noteTitle;r.value=id;r.checked=id===place;r.onchange=()=>{place=id;explain();};l.append(r," "+text);form.appendChild(l);}
 const problem=el("p","forge-score-problem");problem.setAttribute("role","status");
 const send=button(tr("💾 Gem","💾 Save"),"",async()=>{
  problem.textContent="";const title=name.value.trim(),Tube=optional("$:/plugins/huwiki/abc/mini-youtube.js");
  if(!title){problem.textContent=tr("Skriv et navn.","Write a name.");return;}
  if(/[|\[\]{}]/.test(title)){problem.textContent=tr("Undgå tegnene | [ ] { } i navnet.","Avoid the characters | [ ] { } in the name.");return;}
  if(title!==this.tuneTitle&&(this.wiki.tiddlerExists(title)||this.wiki.isShadowTiddler(title))||title===this.noteTitle){problem.textContent=tr("Der er allerede en note med det navn.","There is already a note with that name.");return;}
  if(file&&place==="youtube"&&!Tube?.id(link.value)){problem.textContent=tr("Indsæt linket til videoen.","Insert the link to the video.");return;}
  if(this.sending)return;this.sending=true;send.disabled=true;
  const said=part=>{problem.textContent=part<1?tr("Sender optagelsen … ","Sending the recording … ")+(part>0?Math.floor(part*100)+" %. ":"")+tr("Lad siden være åben.","Keep the page open."):tr("Venter på, at optagelsen bliver gemt …","Waiting for the recording to be saved …");};
  try{await this.saveTune(title,place,place==="youtube"?Tube.id(link.value):tube,said);}catch(e){problem.textContent=tr("Nummeret kunne ikke gemmes. ","The tune could not be saved. ")+tr(e.da||"",e.da?e.en:"");}
  finally{this.sending=false;send.disabled=false;}
 },"forge-score-write");
 form.append(link,note,send,problem);
 row.appendChild(form);explain();name.focus({preventScroll:true});name.select();
};
AudioScore.prototype.saveTune=async function(title,place,video,said){
 const wiki=this.wiki,file=this.pickedFile,note=this.noteTitle,old=this.tuneTitle,side=wiki.getTiddler(this.syncTitle).fields,Recording=require("$:/plugins/huwiki/abc/mini-recording.js"),fields={};
 if(video)fields["repertoire-youtube"]=YouTube.address(video);
 else if(file){
  let name=file.name.replace(/[|\[\]{}]/g," ");const type=kind(file);
  if(/^send:/.test(place)){said(0);const sent=await uploads().send(place.slice(5),new File([file],name,{type}),{title:name,progress:said});if(sent.known)name=sent.known;else if(wiki.getTiddler(name)?.fields._canonical_uri!==sent.address)name=free(wiki,name);if(!sent.known)wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title:name,type},sent.fields,{text:"",_canonical_uri:sent.address},wiki.getModificationFields()));}
  else if(place==="beside"){name=free(wiki,name);wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title:name,type,text:"",_canonical_uri:(onServer()?"./files/":"./")+encodeURIComponent(file.name)},wiki.getModificationFields()));Record.download(file);}
  else{
   const text=await new Promise((done,fail)=>{const r=new FileReader();r.onload=()=>done(String(r.result).split(",")[1]);r.onerror=fail;r.readAsDataURL(file);});
   if(wiki.getTiddler(name)?.fields.text!==text){name=free(wiki,name);wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title:name,type,text},wiki.getModificationFields()));}
  }
  fields["repertoire-audio"]=name;
 }else fields["repertoire-audio"]=this.from;
 const abc=this.source.replace(/^T:.*$/m,()=>"T:"+title),bends=wiki.getTiddlerText(this.bendTitle(),"");
 const tags=["ABC"].concat(optional("$:/plugins/huwiki/repertoire/model.js")?["RepertoireMelodi"]:[]),before=wiki.getTiddler(old);
 wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),before,{title,tags:[...new Set([...(before?.fields.tags||[]),...tags])],"abc-source":abc,"transcribed-from":undefined,"audiosuite-view":"recording"},fields,wiki.getModificationFields()));
 const sync=Recording.syncTitle(title);
 wiki.addTiddler(new $tw.Tiddler(side,{title:sync,"transcribed-tune":title,"transcribed-from":video?"YouTube "+video:fields["repertoire-audio"],"transcribed-abc":side["transcribed-abc"]===this.source?abc:side["transcribed-abc"],"audio-tiddler":undefined,"audio-file":undefined,"audio-chosen":undefined}));
 if(bends)wiki.addTiddler(new $tw.Tiddler({title:"$:/huwiki/abc/bends/"+title,type:"text/plain",text:bends}));
 // What was heard goes along, so that more can be changed at once.
 const store=heardIn.get(note);if(store){heardIn.set(title,Object.assign({},store,{from:video?"YouTube "+video:fields["repertoire-audio"],fresh:false,samples:video?this.samples:store.samples,name:title}));heardIn.delete(note);}
 AudioScore.prototype.pack.call(Object.assign(Object.create(AudioScore.prototype),{wiki,noteTitle:title,syncTitle:sync}));
 // The workshop is ready for the next one.
 if(this.player)this.player.pause();files.delete(note);
 if(old!==title)wiki.deleteTiddler(old);wiki.deleteTiddler(this.bendTitle());wiki.deleteTiddler(this.syncTitle);
 this.dispatchEvent({type:"tm-navigate",navigateTo:title,navigateFromTitle:note});
 this.refreshSelf();
};
// Sound that was heard earlier, before the wiki was closed, is read again.
AudioScore.prototype.listenAgain=async function(choices){
 const o=choices||this.choices(),what=o.what==="chords"||o.what&&Ear?o.what:"";let store=heardIn.get(this.noteTitle);if(store&&store.from!==this.from)store=null;
 if(store&&store[earFor(what)])return this.hearFor(store,what);
 const samples=store?.samples||this.samples;
 if(!samples&&this.player?.tube){this.writeNote.textContent=this.tr("Wikien har ikke lyden mere. Vælg videofilen igen under Ny fil.","The wiki no longer has the sound. Choose the video file again under New file.");return false;}
 if(!samples){this.writeNote.textContent=this.tr("Optagelsen indlæses stadig. Prøv igen om lidt.","The recording is still loading. Try again shortly.");return false;}
 store=store||{from:this.from};if(!await this.hearFor(store,what,samples,0,this.writeNote,()=>!!this.player))return false;
 heardIn.set(this.noteTitle,store);return true;
};
AudioScore.prototype.change=async function(change){
 if(this.busy)return;this.busy=true;
 try{const o=this.choices();change(o);if(await this.listenAgain(o))this.writeNotes(o);}catch(e){this.writeNote.textContent=e.message==="no-notes"?this.tr("Der blev ikke hørt nogen tydelige toner til det valg.","No clear notes were heard for that choice."):this.tr("Noderne kunne ikke skrives.","The notes could not be written.");}
 finally{this.busy=false;if(this.editor==="write")this.showWriting();}
};
AudioScore.prototype.keyLabel=function(key){
 const da=this.tr(true,false),minor=key.endsWith("m"),root=minor?key.slice(0,-1):key;
 const names={B:"H",Bb:"B♭",Eb:"Es",Ab:"As",Db:"Des",Gb:"Ges","F#":"Fis","C#":"Cis","G#":"Gis"};
 return da?(names[root]||root)+(minor?"-mol":"-dur"):root.replace("b","♭").replace("#","♯")+(minor?" minor":" major");
};
AudioScore.prototype.meterLabel=function(m){const g=/^\(([\d+]+)\)\/8$/.exec(m);return g?g[1].split("+").reduce((a,b)=>a+Number(b),0)+"/8 ("+g[1]+")":m;};
AudioScore.prototype.editWriting=function(){
 const tr=this.tr,el=this.el,button=this.button,select=(text,options,change)=>{const l=el("label","",text+" "),x=el("select");for(const [v,t] of options){const o=el("option","",t);o.value=v;x.appendChild(o);}x.onchange=()=>change(x.value);l.appendChild(x);l.select=x;return l;};
 const meters=Object.keys(Transcribe.METERS).map(m=>[m,this.meterLabel(m)]),keys=Transcribe.KEYS.map(k=>[k,this.keyLabel(k)]),auto=tr("Find selv","Automatic");
 this.writeNote=el("p","forge-score-message");this.writeNote.setAttribute("role","status");
 const row=el("div","forge-score-tools");
 this.writeMeter=select(tr("Taktart","Meter"),[["",auto],...meters],v=>this.change(o=>{o.meter=v||undefined;}));
 this.writeKey=select(tr("Toneart","Key"),[["",auto],...keys],v=>this.change(o=>{o.key=v||undefined;}));
 this.writeSmallest=select(tr("Mindste node","Smallest note"),[["",auto],["8","1/8"],["16","1/16"]],v=>this.change(o=>{o.smallest=Number(v)||undefined;}));
 this.writeTempo=select(tr("Taktslag","Beat"),[["",auto],["2",tr("Halvt så hurtigt","Half as fast")],["0.5",tr("Dobbelt så hurtigt","Twice as fast")]],v=>this.change(o=>{o.slower=Number(v)||undefined;delete o.bars;delete o.beats;}));
 {this.writeWhat=select(tr("Skriv","Write"),this.writings(),v=>this.change(o=>{o.what=v||undefined;}));row.append(this.writeWhat);
  if(Ear)this.writeForm=select(tr("Form","Form"),[["",auto],["blues",tr("12-takters blues","Twelve-bar blues")]],v=>this.change(o=>{o.form=v||undefined;if(v){delete o.bars;delete o.beats;delete o.begins;delete o.meter;}}));if(this.writeForm)row.append(this.writeForm);}
 // A chord chart tells the bass in the chord names. Notes for bass or guitar are
 // read an octave above their sound.
 this.writeBass=select(tr("Bas","Bass"),[["",tr("I becifringen (C/E)","In the chord names (C/E)")],["notes",tr("Også som noder, 8va bassa","Also as notes, 8va bassa")]],v=>this.change(o=>{o.bass=v||undefined;}));
 this.writeOctave=select(tr("Oktav","Octave"),[["",tr("Som det lyder","As it sounds")],["8va",tr("8va bassa (bas, guitar)","8va bassa (bass, guitar)")]],v=>this.change(o=>{o.octave=v||undefined;}));
 row.append(this.writeBass,this.writeOctave);
 row.append(this.writeMeter,this.writeKey);
 // How a beat is divided. The swing is also heard when the notes are played.
 this.writeRhythm=select(tr("Rytme","Rhythm"),[["",auto],["straight",tr("Lige ottendedele","Straight quavers")],["swing","Swing"]],v=>this.change(o=>{o.rhythm=v||undefined;}));
 this.writeTriplets=select(tr("Trioler","Triplets"),[["",auto],["yes",tr("Ja","Yes")],["no",tr("Nej","No")]],v=>this.change(o=>{o.triplets=v?v==="yes":undefined;}));
 row.append(this.writeRhythm,this.writeTriplets,this.writeSmallest);const fine=el("div","forge-score-tools");fine.append(this.writeTempo);
 const second=el("div","forge-score-tools");
 this.freeButton=button(tr("⏺ Tryk første slag i hver takt","⏺ Tap the first beat of every bar"),tr("Optagelsen spilles fra begyndelsen. Tryk mellemrum på det første slag i hver takt.","The recording plays from the beginning. Press Space on the first beat of every bar."),()=>this.startFree());
 // The chosen note, its place in the bar, and what is before it.
 this.placeRow=el("div","forge-score-tools forge-score-strip");this.placeName=el("strong");this.placeAt=el("select");this.placeAt.setAttribute("aria-label",tr("Tonens plads i takten","The note's place in the bar"));
 this.placeButton=button(tr("⇤ Takten begynder her","⇤ The bar begins here"),"",()=>{const p=this.picked,at=Number(this.placeAt.value)||1;if(p)this.change(o=>{o.begins=(o.begins||[]).filter(b=>Math.abs(b.time-p.time)>this.nearby()).concat({time:p.time,at});delete o.bars;delete o.beats;});},"forge-score-place");
 this.fromButton=button(tr("✂ Skær det før væk","✂ Cut what is before"),tr("Noderne begynder med denne tone","The notes begin with this one"),()=>{const p=this.picked,at=Number(this.placeAt.value)||1;if(p)this.change(o=>{o.from=p.time;o.begins=(o.begins||[]).filter(b=>b.time>p.time+this.nearby()).concat({time:p.time,at});delete o.bars;delete o.beats;});});
 this.placeAt.onchange=()=>this.showPlace();
 this.placeRow.append(this.placeName,this.placeAt,this.placeButton,this.fromButton);
 this.forgetButton=button(tr("Fjern markeringer","Remove marks"),tr("Lad wikien finde taktslagene selv igen","Let the wiki find the beats itself again"),()=>this.change(o=>{delete o.bars;delete o.beats;delete o.begins;delete o.from;delete o.to;}));
 this.backButton=button(tr("Fortryd","Undo"),"",()=>{const past=heardIn.get(this.noteTitle)?.past;if(!past||!past.length)return;const last=past.pop(),n=past.length;this.change(o=>{for(const k of Object.keys(o))delete o[k];Object.assign(o,Transcribe.parse(last));}).then(()=>{past.length=n;this.showWriting();});});
 // The same choice as for a video: every bar, or every beat where the tempo moves.
 const press=el("label","forge-score-press",tr("Tryk på ","Press on ")),pressPick=this.freePick=el("select");
 for(const [id,text] of [["bar",tr("hver takt","every bar")],["beat",tr("hvert slag","every beat")]]){const o=el("option","",text);o.value=id;pressPick.appendChild(o);}
 pressPick.value=view.press==="bar"?"bar":"beat";pressPick.title=tr("Wikien følger selv et tempo, der falder eller stiger. Går det galt, så vis den hvert slag.","The wiki follows a tempo that falls or rises. If that goes wrong, show it every beat.");
 const freeText=()=>{this.freeButton.textContent=pressPick.value==="beat"?tr("⏺ Tryk alle slag","⏺ Tap every beat"):tr("⏺ Tryk første slag i hver takt","⏺ Tap the first beat of every bar");};pressPick.onchange=()=>{view.press=pressPick.value;freeText();};freeText();press.appendChild(pressPick);
 second.append(press,this.freeButton,this.forgetButton,this.backButton);
 const third=el("div","forge-score-tools"),bar=el("input");bar.type="number";bar.min=2;bar.className="forge-score-number";bar.setAttribute("aria-label",tr("Taktnummer","Bar number"));
 const same=tr("uændret","unchanged"),m=select(tr("taktart","meter"),[["",same],...meters],()=>{}),k=select(tr("toneart","key"),[["",same],...keys],()=>{});
 third.append(el("span","",tr("Skift fra takt","Change from bar")),bar,m,k,button(tr("Tilføj","Add"),"",()=>{
  const n=Math.round(Number(bar.value)),meter=m.select.value,key=k.select.value;if(!(n>1)||n+this.lead>this.writtenForm.length||!meter&&!key){this.writeNote.textContent=tr("Vælg et taktnummer fra 2 til "+(this.writtenForm.length-this.lead)+" og en ny taktart eller toneart.","Choose a bar from 2 to "+(this.writtenForm.length-this.lead)+" and a new meter or key.");return;}
  const at=n+this.lead;this.change(o=>{o.changes=o.changes.filter(c=>c.bar!==at).concat({bar:at,meter:meter||undefined,key:key||undefined});});
 }));this.changeBar=bar;
 this.changeList=el("span","forge-score-changes");third.appendChild(this.changeList);
 // Another recording, or the same one from the beginning.
 const more=el("details","forge-score-more");more.appendChild(el("summary","",tr("Flere valg: taktslag og skift undervejs","More choices: beat and changes along the way")));more.open=!!this.moreOpen;more.ontoggle=()=>{this.moreOpen=more.open;};
 const zero=el("div","forge-score-tools forge-score-new");zero.classList.toggle("forge-score-card",this.card);const pick=this.filePicker(el,tr("📁 Ny fil","📁 New file"));
 pick.title=tr("Vælg en anden fil. De noder, du har nu, bliver i wikien.","Choose another file. The notes you have now stay in the wiki.");
 zero.append(pick,button(tr("🎙 Optag","🎙 Record"),tr("Spil eller syng direkte ind i wikien","Play or sing directly into the wiki"),()=>this.openRecorder(),"forge-score-mic"),button(tr("🎼 Begynd forfra","🎼 Start again"),tr("Skriv noderne til denne optagelse igen uden dine valg","Write the notes for this recording again without your choices"),()=>this.change(o=>{for(const k of Object.keys(o))delete o[k];o.changes=[];})));
 this.offsetRow=el("div","forge-score-tools");this.offsetInput=el("input","forge-score-number");this.offsetInput.type="number";this.offsetInput.step="0.05";this.offsetInput.min="0";this.offsetInput.setAttribute("aria-label",tr("Sekunder inde i videoen, hvor filen begynder","Seconds into the video where the file begins"));
 this.offsetInput.onchange=()=>{const v=Number(this.offsetInput.value);if(v>=0)this.setFileOffset(v);};
 this.offsetNote=el("span","forge-score-note");
 this.offsetRow.append(el("span","",tr("Filen begynder","The file begins")),this.offsetInput,el("span","",tr("s inde i videoen","s into the video")),button(tr("Den første tone lyder nu","The first note sounds now"),"",()=>{const n=heardIn.get(this.noteTitle)?.heard?.notes.find(n=>n.from>=(this.choices().from||0)-.06);if(n)this.setFileOffset(Math.max(0,this.player.currentTime-n.from));},"forge-score-first"),this.offsetNote);
 more.append(fine,third);zero.append(...row.childNodes);
 this.speedRow=el("div","forge-score-tools");this.speedRow.hidden=true;
 this.editBar.append(zero,this.writeNote,this.speedRow,this.placeRow,second,this.offsetRow,more);this.showOffset();this.showWriting();
};
AudioScore.prototype.showWriting=function(){
 if(this.editor!=="write"||!this.writeNote)return;
 const tr=this.tr,o=this.choices(),store=heardIn.get(this.noteTitle),result=store&&store.from===this.from&&store.result;
 if(this.writeWhat){
  this.writeWhat.select.value=o.what||"";if(this.writeForm){this.writeForm.select.value=o.form||"";this.writeForm.hidden=!o.what||o.what==="chords";}
  for(const x of [this.writeRhythm,this.writeTriplets,this.writeSmallest,this.writeOctave])x.hidden=o.what==="chords";
  this.writeBass.hidden=o.what!=="chords";this.writeBass.select.value=o.bass||"";this.writeOctave.select.value=o.octave||"";
  // A recording at the wrong speed, or simply tuned lower or higher.
  const tuning=store&&store.sheet&&store.sheet.tuning,speed=tuning?Ear.speed(tuning):0,cents=tuning?Math.round(tuning.cents):0;this.speedRow.textContent="";this.speedRow.hidden=!speed||!(this.card||this.own);
  if(speed)this.speedRow.append(this.el("span","",speed>1?tr("Optagelsen ligger "+Math.abs(cents)+" cent fra kammertonen. Var instrumentet stemt? Så er filen nok 8 % for langsom: optaget i 48 kHz, men gemt som 44,1.","The recording is "+Math.abs(cents)+" cents off concert pitch. Was the instrument in tune? Then the file is probably 8 % too slow: recorded at 48 kHz but stored as 44.1."):tr("Optagelsen ligger "+Math.abs(cents)+" cent fra kammertonen. Var instrumentet stemt? Så er filen nok 8 % for hurtig: optaget i 44,1 kHz, men gemt som 48.","The recording is "+Math.abs(cents)+" cents off concert pitch. Was the instrument in tune? Then the file is probably 8 % too fast: recorded at 44.1 kHz but stored as 48.")),this.button(tr("Ret hastigheden","Correct the speed"),tr("Laver en rettet lydfil, og skriver noderne igen","Makes a corrected sound file and writes the notes again"),()=>this.rightSpeed(speed),"forge-score-right-speed"));
 }
 this.writeMeter.select.value=o.meter||"";this.writeKey.select.value=o.key||"";this.writeSmallest.select.value=o.smallest||"";this.writeRhythm.select.value=o.rhythm||"";this.writeTriplets.select.value=o.triplets===undefined?"":o.triplets?"yes":"no";this.writeTempo.select.value=o.slower||"";
 this.forgetButton.disabled=!o.bars&&!o.beats&&!o.begins&&o.from===undefined;this.showPlace();this.showOffset();this.backButton.disabled=!store?.past?.length;
 if(result){
  // What was found, also where it changes along the way.
  const parts=[],a=result.bars[0];parts.push(this.meterLabel(a.meter)+", "+this.keyLabel(a.key)+tr(", ca. ",", about ")+result.bpm+(result.unit==="1/8"?tr(" ottendedele i minuttet"," quavers a minute"):tr(" slag i minuttet"," beats a minute")));
  result.bars.forEach((b,i)=>{if(!i)return;const p=result.bars[i-1],c=[];if(b.meter!==p.meter)c.push(this.meterLabel(b.meter));if(b.key!==p.key)c.push(this.keyLabel(b.key));if(b.bpm)c.push(b.bpm+tr(" slag i minuttet"," beats a minute"));if(c.length&&parts.length<7)parts.push(tr("fra takt ","from bar ")+(i+1-(result.bars[0].pickup?1:0))+": "+c.join(", "));});
  this.writeNote.textContent=tr("Hørt: ","Heard: ")+(result.chart?result.chords.length+tr(" akkordskift, "," chord changes, "):result.count+tr(" toner, "," notes, "))+parts.join("; ")+(result.swing?", swing "+result.swing+" %":"")+(result.triplets?", "+result.triplets+tr(result.triplets===1?" triol":" trioler",result.triplets===1?" triplet":" triplets"):"")+"."+(result.rough?" "+tr("Akkorder, form og bas er et groft bud. Ret dem under Noder, og flyt taktstregerne, hvis de står forkert.","Chords, form and bass are a rough guess. Correct them under Notes, and move the bar lines if they are wrong."):"")+(result.alone?" "+tr("Der er næsten kun én stemme i optagelsen, så der er ingen becifring.","There is hardly more than one voice in the recording, so there are no chord symbols."):"")+(result.sure<.3?" "+tr("Jeg er i tvivl om, hvor takterne begynder. Lyt, og markér første slag, hvis stregerne står forkert.","I am in doubt about where the bars begin. Listen, and mark the first beat if the lines are wrong."):"");
 }else this.writeNote.textContent=tr("Vælg en ændring, så lytter wikien igen og skriver noderne om.","Choose a change, and the wiki listens again and rewrites the notes.");
 this.changeList.textContent="";for(const c of o.changes){const b=this.button(this.barText(c.bar)+": "+[c.meter&&this.meterLabel(c.meter),c.key&&this.keyLabel(c.key)].filter(Boolean).join(", ")+" ✕",tr("Fjern skiftet","Remove the change"),()=>this.change(x=>{x.changes=x.changes.filter(y=>y.bar!==c.bar);}));this.changeList.appendChild(b);}
};
AudioScore.prototype.showPlace=function(){
 if(!this.placeRow)return;const tr=this.tr;
 // A new writing moves the notes. Find the chosen one again by its time.
 const p=this.picked;let head=null;
 if(p){const time=p.time+this.fileOffset(),visit=Align.at(this.bars,time+.03),bar=this.form[visit];if(bar){const at=(time-this.bars[visit].start)/(this.bars[visit].end-this.bars[visit].start)*bar.length;head=(this.heads||[]).filter(h=>h.measure===bar.measure&&h.pitches).sort((a,b)=>Math.abs(a.from-at)-Math.abs(b.from-at))[0];}}
 for(const h of this.heads||[])h.node.classList.toggle("forge-score-picked",h===head);
 const n=head&&this.writtenNotes.find(n=>n.key===this.keyOf(head));
 for(const x of [this.placeAt,this.placeButton,this.fromButton])x.hidden=!n;
 this.placeName.textContent=n?this.nameOf(n.pitch+this.turn())+(this.barNo(head.measure)>0?tr(" i takt "," in bar ")+this.barNo(head.measure):tr(" i optakten"," in the pickup"))+tr(" er"," is"):tr("Står taktstregerne forkert? Klik på den tone, hvor en takt begynder.","Are the bar lines wrong? Click the note where a bar begins.");
 if(!n)return;
 const meter=(heardIn.get(this.noteTitle)?.result?.bars[head.measure-1]||{}).meter||"4/4",m=Transcribe.METERS[meter]||{cells:8},old=this.placeAt.value||"1",quavers=/\/8$/.test(meter);
 this.placeAt.textContent="";for(let i=1;i<=m.cells;i++){const o=this.el("option","",i===1?tr("1. slag i takten","the first beat"):quavers?i+tr(". ottendedel i takten"," – quaver "+i):i%2?(i+1)/2+tr(". slag i takten"," – beat "+(i+1)/2):tr("lige efter "+i/2+". slag","just after beat "+i/2));o.value=String(i);this.placeAt.appendChild(o);}
 this.placeAt.value=Number(old)<=m.cells?old:"1";
 this.placeButton.textContent=this.placeAt.value==="1"?tr("⇤ Takten begynder her","⇤ The bar begins here"):tr("⇤ Sæt tonen dér","⇤ Put the note there");
};
// Tap bars without knowing how many there are.
AudioScore.prototype.startFree=function(){
 if(!this.player)return;
 // How many beats there are in a bar: chosen, or heard. T begins a new bar anyway.
 const meter=this.choices().meter||(heardIn.get(this.noteTitle)?.result?.bars?.[0]||{}).meter||"4/4",m=Transcribe.METERS[meter]||{beats:4};
 this.free=[];this.freeBeats=view.press==="bar"?1:Math.max(1,m.odd?(m.groups||[]).length||1:m.beats);
 // No meter is chosen: then the pressed beats tell how many there are in a bar.
 this.freeCount=this.freeBeats>1&&!this.choices().meter&&!(this.choices().changes||[]).length&&!m.odd;
 this.tapping=true;this.placeTapButtons();this.stopAt=null;this.loop=false;this.loopButton.setAttribute("aria-pressed","false");this.setRegion(undefined,undefined);
 this.player.currentTime=0;this.writeNote.textContent=this.freeBeats>1?this.tr("Lyt, og tryk mellemrum eller M på hvert slag. Begynd på et første slag. Mister du tællingen, så tryk T på det næste første slag. Tryk Afslut eller Esc, når du er færdig.","Listen, and press Space or M on every beat. Begin on a first beat. If you lose count, press T on the next first beat. Press Finish or Esc when you are done."):
  this.tr("Lyt, og tryk mellemrum, M eller T på det første slag i hver takt. Tryk Afslut eller Esc, når du er færdig. Du behøver ikke tage alle takter.","Listen, and press Space, M or T on the first beat of every bar. Press Finish or Esc when you are done. You need not take every bar.");
 this.start();this.markButton.focus({preventScroll:true});this.show();
};
// free: one list of times for each bar.
AudioScore.prototype.freeTap=function(what){
 const time=Math.round(this.player.currentTime*1000)/1000,bar=this.free[this.free.length-1],last=bar&&bar[bar.length-1];
 if(last!==undefined&&time-last<(this.freeBeats>1?.15:.25))return;
 if(bar&&what==="bar")this.freeCount=false;
 if(!bar||what==="bar"||what!=="beat"&&bar.length>=this.freeBeats)this.free.push([time]);else bar.push(time);
 this.show();
};
AudioScore.prototype.stopFree=function(){
 const bars=this.free,beats=this.freeBeats>1;this.free=null;this.tapping=false;this.player.pause();this.placeTapButtons();this.pending=0;this.show();
 if(bars.length<2){this.writeNote.textContent=this.tr(beats?"Der skal mindst en hel takt og et tryk mere til.":"Der skal mindst to tryk til.",beats?"At least a whole bar and one more press are needed.":"At least two presses are needed.");return;}
 const off=this.fileOffset(),list=[];
 bars.forEach((bar,b)=>bar.forEach((time,i)=>list.push({bar:b,at:list.length,time})));
 if(beats){const times=Align.even(list);list.forEach((x,i)=>{x.time=times[i];});}
 let pressed=bars.map((bar,b)=>list.filter(x=>x.bar===b).map(x=>Math.round((x.time-off)*1000)/1000).filter(t=>t>=0)).filter(bar=>bar.length);
 const heard=heardIn.get(this.noteTitle)?.heard,counted=this.freeCount&&heard&&Transcribe.count(heard,pressed.flat());if(counted)pressed=counted.bars;
 this.change(o=>{delete o.beats;delete o.bars;if(counted&&counted.meter)o.meter=counted.meter;if(beats)o.beats=pressed;else o.bars=pressed.map(bar=>bar[0]);delete o.begins;delete o.from;delete o.slower;});
};
// ---- The recording is in another key ------------------------------------
// F sharp in G minor, although the key has flats.
AudioScore.prototype.nameOf=function(pitch){return Listen.name(pitch,this.flats&&((pitch%12)+12)%12!==this.leading);};
AudioScore.prototype.turn=function(){return this.wiki.getTiddler(this.syncTitle)?.fields["score-key"]==="recording"?this.shift():0;};
AudioScore.prototype.keyName=function(steps){
 let k;try{k=this.ABC.parseOnly(this.source,steps?{visualTranspose:steps}:{})[0].getKeySignature();}catch(e){return "";}
 if(!k||!/^[A-G]$/.test(k.root))return "";
 const da=this.tr(true,false),modes=da?{"":"dur",m:"mol",Dor:"dorisk",Mix:"mixolydisk",Phr:"frygisk",Lyd:"lydisk",Loc:"lokrisk"}:{"":"major",m:"minor",Dor:"Dorian",Mix:"Mixolydian",Phr:"Phrygian",Lyd:"Lydian",Loc:"Locrian"};
 if(!modes[k.mode||""])return "";
 const root=k.root+({b:"♭","#":"♯"}[k.acc]||k.acc||"");
 return da?({"B":"H","B♭":"B♭","E♭":"Es","A♭":"As","D♭":"Des","G♭":"Ges","C♭":"Ces","F♯":"Fis","C♯":"Cis","G♯":"Gis","D♯":"Dis","A♯":"Ais"}[root]||root)+"-"+modes[k.mode||""]:root+" "+modes[k.mode||""];
};
AudioScore.prototype.showKey=function(){
 if(!this.keyRow)return;const tr=this.tr,shift=this.shift(),turn=this.turn();this.keyRow.hidden=!shift;if(!shift)return;
 const now=shift+"/"+turn+"/"+this.source;if(this.keyShown===now)return;this.keyShown=now;
 const n=Math.abs(shift),written=this.keyName(0),heard=this.keyName(shift),steps=n+(n===1?tr(" halvtone "," semitone "):tr(" halvtoner "," semitones "))+(shift>0?tr("højere","higher"):tr("lavere","lower"));
 this.keyText.textContent=turn?tr("Noderne vises "+(heard?"i "+heard:steps)+", som optagelsen lyder.","The score is shown "+(heard?"in "+heard:steps)+", as the recording sounds.")+(written?tr(" De er skrevet i "," It is written in ")+written+".":""):
  tr("Optagelsen lyder "+steps+" end noderne"+(heard?" ("+heard+", ikke "+written+")":"")+". Tonenavnene følger noderne.","The recording sounds "+steps+" than written"+(heard?" ("+heard+", not "+written+")":"")+". The note names follow the score.");
 this.keyButton.textContent=turn?tr("Vis dem, som de er skrevet","Show it as written"):tr("Vis noderne ","Show the score ")+(heard?tr("i ","in ")+heard:tr("i optagelsens toneart","in the recording's key"));
};
// Read the notation. False leaves everything as it was, so that a half-typed
// line in the editor cannot empty the score.
// Musicians do not count a pickup. Bar 1 is the first whole bar. Only what is
// shown changes: marks and keys still use the bar's place in the notation.
AudioScore.prototype.barNo=function(measure){return Number(measure)-(this.lead||0);};
AudioScore.prototype.barText=function(measure){const n=this.barNo(measure);return n>0?this.tr("Takt ","Bar ")+n:this.tr("Optakten","The pickup");};
AudioScore.prototype.isPickup=function(visit){return !!this.lead&&!!this.form[visit]&&this.form[visit].measure===1;};
// The first bar to tap, and the next one after a visit.
AudioScore.prototype.fromBarOne=function(visit){while(visit+1<this.form.length&&this.isPickup(visit))visit++;return visit;};
AudioScore.prototype.setSource=function(source){
 let plan,tune,voices,notes;
 try{
  plan=this.Plan.build(this.ABC,source,null);tune=this.ABC.parseOnly(source)[0];
  if(!plan.order.length)return false;
  voices=this.Plan.collect(tune).voices;notes=Align.once(this.ABC.parseOnly(Align.steady(source))[0]);
 }catch(e){return false;}
 this.source=source;this.plan=plan;this.writtenForm=Align.form(plan);this.lead=Align.pickup(plan);this.sheet=Align.sheet(plan);
 this.places=Align.places(voices);this.writtenNotes=Bends.keys(notes,this.sheet).filter(n=>n.key);
 this.written=this.writtenNotes.length?null:Transcribe.readSymbols(tune,this.writtenForm,16);
 this.warnings=(tune.warnings||[]).map(x=>String(x).replace(/<[^>]*>/g,""));
 let bpm=0;try{bpm=tune.getBpm();}catch(e){}
 let beat=.25;try{beat=tune.getBeatLength()||.25;}catch(e){}
 this.secondsPerWhole=60/(bpm>0?bpm:120)/beat;this.beat=beat;this.flats=false;
 try{this.flats=(tune.getKeySignature().accidentals||[]).some(a=>a.acc==="flat");}catch(e){}
 this.readOrder();return true;
};
// ---- A file from the computer -------------------------------------------
AudioScore.prototype.filePicker=function(el,text){
 const label=el("label","forge-score-button forge-score-file forge-score-pick",text),input=el("input");
 input.type="file";input.accept="audio/*,video/*";input.onchange=()=>{const file=input.files[0];input.value="";if(file)this.pick(file);};label.appendChild(input);return label;
};
AudioScore.prototype.pick=function(file){
 if(this.own&&this.player&&this.player.tube&&kind(file)){this.fileAgain(file);return;}
 if(!kind(file)){if(this.fileNote)this.fileNote.textContent=this.tr("Vælg en lydfil eller videofil, fx MP3 eller MP4.","Choose an audio or video file, such as MP3 or MP4.");return;}
 // It takes the place of the recording named in the note, until that is changed.
 files.set(this.noteTitle,{file,instead:this.getAttribute("src","").trim()});
 // Remember the name, so that the right file can be asked for next time.
 this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),{"audio-file":file.name,"audio-tiddler":undefined,"audio-chosen":undefined}));
 this.refreshSelf();
};
// ---- A recording that lies in the wiki already ----------------------------
// Newest first. Empty when the note names its own recording, or there are none.
AudioScore.prototype.insidePicker=function(el){
 if(this.getAttribute("src","").trim())return [];
 const tr=this.tr,wiki=this.wiki,time=t=>Number(t.fields.modified||t.fields.created||0);
 const found=wiki.filterTiddlers("[all[tiddlers]!is[system]!has[draft.of]]").map(t=>wiki.getTiddler(t)).filter(t=>/^(audio|video)\//.test(t.fields.type||"")&&(t.fields.text||t.fields._canonical_uri)).sort((a,b)=>time(b)-time(a));
 if(!found.length)return [];
 const pick=el("select","forge-score-inside"),first=el("option","",tr("🗂 Vælg en optagelse i wikien …","🗂 Choose a recording in the wiki …"));first.value="";pick.setAttribute("aria-label",tr("Vælg en optagelse i wikien","Choose a recording in the wiki"));pick.appendChild(first);
 for(const t of found){
  // An iPad film from before File Uploads 0.3.3 was read as text, and is lost.
  const f=t.fields,broken=f.text&&!f._canonical_uri&&/[^A-Za-z0-9+/=\s]/.test(f.text.slice(0,400)),o=el("option","",(f.type.startsWith("video/")?"🎬 ":"🎵 ")+f.title+(broken?tr(" (læst forkert ind, hent filen igen)"," (imported wrongly, choose the file again)"):""));
  o.value=f.title;o.disabled=!!broken;pick.appendChild(o);
 }
 pick.onchange=()=>{if(pick.value)this.pickInside(pick.value);};return [pick];
};
// In TiddlyDock: a file that is on Drive already, chosen in Google's window. Not copied.
AudioScore.prototype.drivePicker=function(button){
 if(this.getAttribute("src","").trim())return [];
 const open=uploads()?.fromDrive?.(),tr=this.tr;
 if(!open){
  // TiddlyDock's part for files starts a little after the wiki.
  if(window.google?.script?.run&&!window.tiddlyDockMediaUpload)window.addEventListener("tiddlydock-media",()=>{if(this.box?.isConnected&&!this.player)this.refreshSelf();},{once:true});
  return [];
 }
 const b=button(tr("☁ Vælg fra Drev","☁ Choose from Drive"),tr("Filen bliver ikke kopieret","The file is not copied"),async()=>{
  b.disabled=true;
  try{
   const titles=await open(),title=titles.find(t=>/^(audio|video)\//.test(this.wiki.getTiddler(t)?.fields.type||""));
   if(title)this.pickInside(title);
   else if(titles.length&&this.fileNote)this.fileNote.textContent=tr("Vælg en lydfil eller videofil.","Choose an audio or video file.");
  }finally{b.disabled=false;}
 },"forge-score-drive");return [b];
};
AudioScore.prototype.pickInside=function(title){
 const wiki=this.wiki,sync=wiki.getTiddler(this.syncTitle);files.delete(this.noteTitle);
 if(this.card){
  // The tune itself remembers its recording.
  if(sync)wiki.addTiddler(new $tw.Tiddler(sync,{"audio-file":undefined,"audio-tiddler":undefined,"audio-chosen":undefined}));
  wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(this.noteTitle),{"repertoire-audio":title,"audiosuite-view":"recording"},wiki.getModificationFields()));
 }else wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},sync,{"audio-tiddler":title,"audio-file":undefined,"audio-chosen":"yes"}));
 this.refreshSelf();
};
AudioScore.prototype.keepFile=async function(){
 const tr=this.tr,file=this.pickedFile,wiki=this.wiki,sync=this.syncTitle,button=this.keepButton,note=this.fileNote;if(!file)return;
 if(file.size>40*1048576){note.textContent=tr("Filen er for stor til at ligge i wikien. Gem som nummer, og vælg at lægge optagelsen som fil.","The file is too large to keep in the wiki. Save as a tune, and choose to keep the recording as a file.");return;}
 button.disabled=true;note.textContent=tr("Gemmer …","Saving …");
 try{
  const text=await new Promise((done,fail)=>{const reader=new FileReader();reader.onload=()=>done(String(reader.result).split(",")[1]);reader.onerror=fail;reader.readAsDataURL(file);});
  let title=file.name;for(let n=2;wiki.tiddlerExists(title)&&wiki.getTiddler(title).fields.text!==text;n++)title=file.name.replace(/(\.[^.]*)?$/," "+n+"$1");
  wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title,type:kind(file),text},wiki.getModificationFields()));
  if(this.card){wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(this.noteTitle),{"repertoire-audio":title,"audiosuite-view":"recording"},wiki.getModificationFields()));wiki.addTiddler(new $tw.Tiddler({title:sync},wiki.getTiddler(sync),{"audio-tiddler":undefined,"audio-file":undefined}));}
  else wiki.addTiddler(new $tw.Tiddler({title:sync},wiki.getTiddler(sync),{"audio-tiddler":title,...(this.own?{"transcribed-from":title}:{})}));
  if(this.own){const store=heardIn.get(this.noteTitle);if(store)store.from=title;this.from=title;if(!this.getAttribute("src","").trim())files.delete(this.noteTitle);}
  button.hidden=true;note.textContent=tr("Filen ligger nu i wikien. Husk at gemme wikien.","The file is now in the wiki. Remember to save the wiki.")+(file.size>10*1048576?" "+tr("Den gør wikien tungere at åbne.","It makes the wiki slower to open."):"");
 }catch(e){button.disabled=false;note.textContent=tr("Filen kunne ikke gemmes.","The file could not be saved.");}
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
 const turn=this.drawnTurn=this.turn(),options=turn?{visualTranspose:turn}:{};
 const tune=ABC.renderAbc(page,this.source,{...options,add_classes:true,oneSvgPerLine:true,staffwidth:Math.max(220,units-24),
  paddingleft:12,paddingright:12,paddingtop:4,paddingbottom:4,wrap:{minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:preferred}})[0];
 this.flats=false;this.leading=-1;
 try{const k=tune.getKeySignature();this.flats=(k.accidentals||[]).some(a=>a.acc==="flat");if(k.mode==="m")this.leading=({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[k.root]+({"#":1,b:-1}[k.acc]||0)+23)%12;}catch(e){}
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
    if(event.pitches)this.heads.push({node,measure:place.measure,from:place.at,to:place.at+place.length,start:event.startChar,end:event.endChar,staff:si,voice:vi,x:x(head.left+head.width/2),y:box.top-frame.top,pitches:event.pitches.length,system});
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
  const open=system.open=this.button("✏️ "+this.tr("Tone","Pitch"),this.tr("Tegn bend og vibrato","Draw bends and vibrato"),()=>{const n=(system.notes||[])[0];this.chosen=n&&n.key;this.edit("pitch");},"forge-score-lane-edit");holder.appendChild(open);
  this.systems.push(system);
 }
 this.pens();if(this.editor==="roll")this.readRoll();this.rollLanes();
 this.visit=-2;this.paint();this.follow();this.show();
};
// Horizontal position (0 to 1) for a moment in a bar, and back again.
AudioScore.prototype.toX=function(bar,visit,time){
 const b=this.bars[visit],length=this.form[visit].length,at=Align.within(b,length,time),p=bar.points;
 for(let i=1;i<p.length;i++){const end=Math.min(p[i].at,length);if(at<=end||i===p.length-1)return p[i-1].x+(p[i].x-p[i-1].x)*Math.max(0,Math.min(1,(at-p[i-1].at)/(end-p[i-1].at||1)));}
 return bar.right;
};
AudioScore.prototype.toTime=function(bar,visit,x){
 const b=this.bars[visit],length=this.form[visit].length,p=bar.points;let at=length;
 for(let i=1;i<p.length;i++)if(x<=p[i].x||i===p.length-1){const end=Math.min(p[i].at,length);at=p[i-1].at+(end-p[i-1].at)*Math.max(0,Math.min(1,(x-p[i-1].x)/(p[i].x-p[i-1].x||1)));break;}
 return Align.moment(b,length,at);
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
 this.placePens();
 this.paintOverview();
};
AudioScore.prototype.paintSystem=function(system){
 const tr=this.tr,doc=this.document;
 system.labels.textContent="";
 for(const bar of system.bars){
  const visit=this.visitOf(bar.measure);if(visit<0)continue;
  const times=this.form.map((f,i)=>f.measure===bar.measure?i:-1).filter(i=>i>=0),label=doc.createElement("span"),number=doc.createElement("b");
  number.textContent=this.barNo(bar.measure)>0?this.barNo(bar.measure):tr("Optakt","Pickup");label.style.left=bar.left*100+"%";label.style.maxWidth=(bar.right-bar.left)*100+"%";
  label.append(number,this.barNo(bar.measure)<1?"":" "+(this.bars[visit].exact||this.player?.silent?"":"≈ ")+clock(this.bars[visit].start,tr)+(times.length>1?tr(" · "+(times.indexOf(visit)+1)+". gang"," · time "+(times.indexOf(visit)+1)):""));
  if(this.editor==="bars"&&this.bars[visit].exact&&this.bars[visit].end>this.bars[visit].start)label.append(" · ♩ "+Math.round(60*this.form[visit].length*4/(this.bars[visit].end-this.bars[visit].start))+(this.bars[visit].inside?" ·"+"•".repeat(this.bars[visit].inside.length):""));
  system.labels.appendChild(label);
 }
 const rows=[],heard=!this.player?.tube&&!this.player?.silent||this.samples; // A YouTube video's sound cannot be drawn.
 if(view.sound&&heard)rows.push(["sound",58]);if(view.pitch||this.editor==="pitch"||this.editor==="roll")rows.push(["pitch",this.editor==="roll"?this.rollScale(system)[2]:this.editor==="pitch"?230:112]);if(view.loud&&heard)rows.push(["loud",38]);
 system.lanes.hidden=!rows.length;if(!rows.length)return;
 const height=rows.reduce((h,r)=>h+r[1]+6,0),{c,width}=prepare(system.lanes,height);if(!width)return;
 c.font="11px system-ui,sans-serif";c.textBaseline="middle";
 let top=0;
 const placed=this.bars.some(b=>b.exact);
 for(const [kind,size] of rows){
  c.fillStyle="#f4f6fa";c.fillRect(0,top,width,size);
  if(kind==="sound")this.paintSound(c,width,top,size,system);
  else if(kind==="loud")this.paintLoud(c,width,top,size,system);
  else{system.lane={top,size,width};if(this.editor==="roll")this.paintRoll(c,width,top,size,system);else this.paintPitch(c,width,top,size,system,placed);}
  c.fillStyle="#445";c.textAlign="left";c.font="600 11px system-ui,sans-serif";
  if(kind!=="pitch"||this.editor!=="roll")c.fillText({sound:tr("Lyd","Sound"),pitch:tr("Tone","Pitch"),loud:tr("Styrke","Loud")}[kind],6,top+10);c.font="11px system-ui,sans-serif";
  top+=size+6;
 }
 c.strokeStyle="#9aa3b5";c.lineWidth=1;c.beginPath();
 for(const bar of system.bars){const x=Math.round(bar.right*width)-.5;c.moveTo(x,0);c.lineTo(x,height-6);}c.stroke();
};
// offset is the difference between a separate audio file and the video.
AudioScore.prototype.offset=0;
AudioScore.prototype.range=function(from,to){return Listen.range(this.samples,from-this.offset,to-this.offset);};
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
 this.columns(system,width,(x,a,b)=>{const [lo,hi]=this.range(a,b);c.fillRect(x,mid-hi*half,1,Math.max(1,(hi-lo)*half));});
};
AudioScore.prototype.paintLoud=function(c,width,top,size,system){
 if(!this.samples){this.note(c,width,top,size);return;}
 c.fillStyle="#c9d5ec";
 this.columns(system,width,(x,a,b)=>{const h=Listen.loudness(this.samples,(a+b)/2-this.offset,this.peak)*(size-4);c.fillRect(x,top+size-h,1,h);});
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
 const editing=this.editor==="pitch",bends=this.bends(),margin=editing?3:2,reach=n=>(bends[n.key]?bends[n.key].points:[]).map(p=>p[1]/100);
 let low=Math.min(...rows.map(r=>r.n.pitch+Math.min(0,...reach(r.n))))+shift-margin,high=Math.max(...rows.map(r=>r.n.pitch+Math.max(0,...reach(r.n))))+shift+margin;
 // The scale stands still while a curve is being drawn.
 if(system.drawing&&system.scale)[low,high]=system.scale;else system.scale=[low,high];
 const y=p=>top+size-6-(p-low)/(high-low)*(size-20);
 system.notes=[];system.toPitch=py=>low+(top+size-6-py)/(size-20)*(high-low);system.toY=y;
 if(editing){c.strokeStyle="#e3e7f0";for(let p=Math.ceil(low);p<=high;p++){c.beginPath();c.moveTo(0,y(p));c.lineTo(width,y(p));c.stroke();}}
 c.lineWidth=1;c.textAlign="left";
 // Names follow the notes on the page, so that score and curve always agree.
 const off=shift-this.turn();
 for(let p=Math.ceil((low-off)/12)*12+off;p<=high;p+=12){c.strokeStyle="#d3d9e6";c.beginPath();c.moveTo(0,y(p));c.lineTo(width,y(p));c.stroke();c.fillStyle="#778";if(y(p)>top+27)c.fillText(this.nameOf(p-off),6,y(p)-7);}
 const thick=Math.max(4,Math.min(9,(size-20)/(high-low)));
 let last={};
 for(const r of rows){
  const f=this.form[r.visit],from=Align.time(this.bars,this.form,r.n.start,r.visit),to=Align.time(this.bars,this.form,Math.min(r.n.start+r.n.duration,f.start+f.length),r.visit);
  const x0=this.toX(r.bar,r.visit,from)*width,x1=Math.max(x0+3,this.toX(r.bar,r.visit,to)*width-1.5),pitch=r.n.pitch+shift,colour=COLOURS[r.n.part%COLOURS.length];
  c.globalAlpha=.2;c.fillStyle=colour;c.fillRect(x0,y(pitch)-thick/2,x1-x0,thick);c.globalAlpha=1;
  const name=this.nameOf(pitch-off);
  if(last[r.n.part]!==name&&x1-x0>22){c.fillStyle=colour;c.fillText(name,x0,Math.max(top+6,y(pitch)-thick/2-7));}
  last[r.n.part]=name;
  const full=Align.time(this.bars,this.form,r.n.start+r.n.duration,r.visit),curve=bends[r.n.key],chosen=editing&&this.chosen===r.n.key;
  system.notes.push({key:r.n.key,note:r.n,index:r.i,bar:r.bar,visit:r.visit,from,to:full,x0,x1,pitch,y:y(pitch)});
  const heard=this.heard&&this.heard[r.i];if(heard&&placed){
  c.globalAlpha=curve||editing?.4:1;c.strokeStyle=colour;c.lineWidth=2;c.lineJoin="round";c.beginPath();let down=false;
  for(const [time,value] of heard){
   if(value===null||time>to){down=false;continue;}
   const px=this.toX(r.bar,r.visit,time)*width,py=Math.max(top+1,Math.min(top+size-1,y(value)));
   if(down)c.lineTo(px,py);else c.moveTo(px,py);down=true;
  }
  c.stroke();c.lineWidth=1;c.globalAlpha=1;
  }
  if(curve||chosen){
   // The edited curve, and in the editor its points.
   const drawn=curve||{points:[],vibrato:null},px=part=>this.toX(r.bar,r.visit,from+(full-from)*part)*width;
   c.strokeStyle="#b3156f";c.lineWidth=2.5;c.beginPath();
   for(let k=0,n=Math.max(8,Math.round((x1-x0)*1.5));k<=n;k++){const part=k/n,yy=y(pitch+Bends.value(drawn,part,full-from)/100);if(k)c.lineTo(px(part),yy);else c.moveTo(px(part),yy);}
   c.stroke();c.lineWidth=1;
   if(chosen){
    c.strokeStyle="#b3156f";c.strokeRect(x0-2,top+2,x1-x0+4,size-5);
    drawn.points.forEach((p,k)=>{c.beginPath();c.arc(px(p[0]),y(pitch+p[1]/100),5,0,7);c.fillStyle=k===this.point?"#b3156f":"#fff";c.fill();c.lineWidth=2;c.stroke();c.lineWidth=1;});
   }
  }
 }
 if(!placed&&this.samples){c.fillStyle="#667";c.textAlign="right";c.fillText(this.tr("Placér takterne for at se tonekurven","Place the bars to see the pitch curve"),width-6,top+10);}
 else if(this.samples&&!this.heard){c.fillStyle="#667";c.textAlign="right";c.fillText(this.tr("Lytter efter tonerne …","Listening for the pitches …"),width-6,top+10);}
};
AudioScore.prototype.paintOverview=function(){
 const duration=this.duration(),{c,width}=prepare(this.overview,46);if(!width||!duration)return;
 const r=this.region();
 if(r){c.fillStyle="rgba(120,170,255,.3)";c.fillRect(r.start/duration*width,0,(r.end-r.start)/duration*width,46);}
 if(this.samples){const mid=23,half=20/(this.peak||1);c.fillStyle="#aebbd8";for(let x=0;x<width;x+=3){const [lo,hi]=this.range(x/width*duration,(x+2)/width*duration);c.fillRect(x,mid-hi*half,2,Math.max(1,(hi-lo)*half));}}
 c.fillStyle="#fff";c.globalAlpha=.55;for(const b of this.bars)c.fillRect(Math.round(b.start/duration*width),40,1,6);c.globalAlpha=1;
 c.fillStyle="#ffb84d";c.fillRect(Math.min(width-2,this.time()/duration*width),0,2,46);
};
// Measure the sounding pitch of every written note, a little at a time.
AudioScore.prototype.hear=async function(){
 const job=this.job={};this.heard=null;
 if(!this.samples||!this.bars.some(b=>b.exact)){this.paint();return;}
 const notes=this.played.map(n=>({pitch:n.pitch,from:Align.time(this.bars,this.form,n.start)-this.offset,to:-this.offset+Align.time(this.bars,this.form,Math.min(n.start+n.duration,this.form[this.form.length-1].start+this.form[this.form.length-1].length-1e-6))}));
 const work=Listen.follow(this.samples,notes,this.shift());let state,last=performance.now();
 while(!(state=work.next()).done){
  if(performance.now()-last<14)continue;
  await new Promise(done=>setTimeout(done));last=performance.now();
  if(this.job!==job||!this.player)return;
 }
 this.heard=state.value.map(row=>row.map(([t,p])=>[t+this.offset,p]));this.paint();this.showPen();
};
AudioScore.prototype.addBar=function(bar){
 const {measure,system}=bar,tr=this.tr,rect=this.document.createElement("div");
 rect.className="forge-score-bar";rect.tabIndex=0;rect.style.left=bar.left*100+"%";rect.style.width=(bar.right-bar.left)*100+"%";
 for(const [k,v] of Object.entries({role:"button","aria-label":this.barText(measure),"data-measure":measure}))rect.setAttribute(k,String(v));
 rect.addEventListener("pointerdown",event=>{
  if(event.button)return;
  // Touch keeps the pointer on the first bar unless it is released.
  if(rect.hasPointerCapture&&rect.hasPointerCapture(event.pointerId))rect.releasePointerCapture(event.pointerId);
  this.dragging={from:measure,to:measure,extend:event.shiftKey,x:event.clientX};this.preview();
 });
 rect.addEventListener("pointerenter",()=>{if(this.dragging){this.dragging.to=measure;this.dragging.moved=true;this.preview();}});
 rect.addEventListener("pointerup",event=>{
  event.preventDefault();const drag=this.dragging,lanes=system.lanes.getBoundingClientRect();
  if(drag&&this.tapping){this.dragging=null;this.next(measure);return;}
  if(drag&&this.editor==="write"&&!drag.moved&&(system.lanes.hidden||event.clientY<lanes.top)){this.dragging=null;this.pickNote(system,event.clientX,event.clientY);this.show();return;}
  if(drag&&this.editor==="roll"&&!drag.moved&&(system.lanes.hidden||event.clientY<lanes.top)){this.dragging=null;const h=this.headAt(system,event.clientX,event.clientY),x=h&&this.roll&&this.roll.items.find(x=>x.event.start===h.start);if(x){this.rollChoose([x.id]);this.rollHear();}this.show();return;}
  if(drag&&this.editor==="abc"){this.dragging=null;this.findText(system,event.clientX,event.clientY);this.show();return;}
  if(drag&&!drag.moved&&!drag.extend&&!system.lanes.hidden&&event.clientY>=lanes.top&&this.player){
   this.dragging=null;const visit=this.visitOf(measure);this.stopAt=null;
   this.player.currentTime=this.toTime(bar,visit,(event.clientX-lanes.left)/lanes.width);this.start();this.follow();this.show();return;
  }
  this.finishDrag();
 });
 rect.addEventListener("keydown",event=>{
  if(event.key!=="Enter"&&event.key!==" ")return;
  event.preventDefault();event.stopPropagation();if(this.tapping){this.next(measure);return;}
  this.dragging={from:measure,to:measure,extend:event.shiftKey};this.finishDrag();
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
// The written order, unless another order was tapped for this recording.
AudioScore.prototype.readOrder=function(){
 let order=null;const f=this.wiki.getTiddler(this.syncTitle)?.fields;
 if(f&&f["audio-order"]==="played")try{order=JSON.parse(f["repertoire-audio-order"]);}catch(e){}
 this.custom=Align.validOrder(order,this.plan);
 this.form=this.custom?Align.played(this.plan,order):this.writtenForm;
 this.played=Align.perform(this.writtenNotes,this.sheet,this.form);
 // A chord chart has no notes. Then the chords themselves can be heard.
 this.chordNotes=[];if(!this.written)return;const list=this.writtenForm.map((bar,i)=>({bar,chords:this.written[i]||[]}));
 for(const bar of this.form){
  const own=list.find(x=>x.bar.measure===bar.measure);if(!own)continue;
  own.chords.forEach((c,i)=>{const at=c.at/16,end=own.chords[i+1]?own.chords[i+1].at/16:bar.length;for(const pitch of Transcribe.chordNotes(c.text))this.chordNotes.push({pitch,start:bar.start+at,duration:end-at,key:"",soft:pitch>=52});});
 }
};
AudioScore.prototype.measureTimes=function(){
 const duration=this.player&&Number.isFinite(this.player.duration)?this.player.duration:0;
 const swing=this.beat===.25&&Number(this.wiki.getTiddler(this.tuneTitle)?.fields["abc-swing"])||50;
 this.bars=Align.swing(Align.bars(this.marks(),this.form,this.secondsPerWhole,duration),this.form,swing,this.played||[]);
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
// As AudioSuite writes them: seconds to the millisecond, and 01:02:03.450.
const exact=value=>Math.round(Math.max(0,Number(value)||0)*1000)/1000;
const timecode=value=>{const ms=Math.round(value*1000),s=Math.floor(ms/1000),pad=n=>String(n).padStart(2,"0"),h=Math.floor(s/3600);return (h?pad(h)+":":"")+pad(Math.floor(s%3600/60))+":"+pad(s%60)+(ms%1000?"."+String(ms%1000).padStart(3,"0"):"");};
AudioScore.prototype.setRegion=function(start,end){
 const old=this.wiki.getTiddler(this.noteTitle);if(!old)return;
 const fields={};
 for(const [name,value] of [["start",start],["end",end]]){
  const s=value===undefined?undefined:exact(value);
  fields[name+"-seconds"]=s===undefined?undefined:String(s);fields[name+"-timecode"]=s===undefined?undefined:timecode(s);
 }
 if(Object.keys(fields).every(k=>old.fields[k]===fields[k]))return;
 this.wiki.addTiddler(new $tw.Tiddler(old,fields));
 // An open draft of the note must not bring the old values back.
 const draft=this.wiki.findDraft(this.noteTitle);if(draft)this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getTiddler(draft),fields));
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
 if(this.player&&!this.player?.silent)this.player.muted=what==="notes";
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
 for(const n of this.played.length?this.played:this.chordNotes||[]){
  const time=Align.time(this.bars,this.form,n.start);if(time<from||time>=until)continue;
  const seconds=Math.max(.08,(Align.time(this.bars,this.form,n.start+n.duration)-time)/rate),at=this.sound.currentTime+Math.max(0,(time-now)/rate);
  const tone=this.sound.createOscillator(),gain=this.sound.createGain();tone.type="triangle";tone.frequency.value=440*Math.pow(2,(n.pitch+this.shift()-69)/12);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(n.soft?.13:.3,at+.008);const curve=this.bends()[n.key];gain.gain.setTargetAtTime(curve?.2:n.soft?.05:.09,at+.01,curve?.6:.25);if(curve)this.bendTone(tone,curve,at,seconds);gain.gain.setTargetAtTime(0,at+seconds*.92,.03);
  // A bass string: rich when it is plucked and soon round. The overtones are what a tablet can play.
  if(n.pitch+this.shift()<52){const round=this.sound.createBiquadFilter();tone.type="sawtooth";round.type="lowpass";round.Q.value=1;round.frequency.setValueAtTime(1100,at);round.frequency.setTargetAtTime(280,at+.01,.12);tone.connect(round);round.connect(gain);}else tone.connect(gain);
  gain.connect(this.volume);tone.start(at);tone.stop(at+seconds+.2);this.voices.push(tone);tone.onended=()=>{this.voices=this.voices.filter(v=>v!==tone);};
 }
 this.sent=until;
};
// YouTube only offers certain speeds.
AudioScore.prototype.offerSpeeds=function(){
 if(!this.player?.tube||this.speeds)return;const rates=this.player.rates().filter(r=>r>=.5&&r<=1);if(!rates.length)return;
 this.speeds=true;const old=this.speed.value;this.speed.textContent="";
 for(const r of rates){const o=this.document.createElement("option");o.value=String(r);o.textContent=Math.round(r*100)+" %";this.speed.appendChild(o);}
 this.speed.value=rates.includes(Number(old))?old:"1";
};
AudioScore.prototype.bendTone=function(tone,curve,at,seconds){
 const steps=Math.max(2,Math.min(2000,Math.ceil(seconds*100))),values=new Float32Array(steps+1);
 for(let i=0;i<=steps;i++)values[i]=Bends.value(curve,i/steps,seconds);
 tone.detune.setValueAtTime(values[0],Math.max(0,at-.001));tone.detune.setValueCurveAtTime(values,at,seconds);
};
AudioScore.prototype.applySpeed=function(){if(!this.player)return;this.player.preservesPitch=true;this.player.defaultPlaybackRate=this.player.playbackRate=Number(this.speed.value)||1;};
AudioScore.prototype.start=function(){
 if(this.listenTo!=="recording"&&!this.sound)this.listen(this.listenTo);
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
 const place=bar?Align.within(bar,this.form[visit].length,time)+1e-4:-1;
 for(const h of this.heads||[])h.node.classList.toggle("forge-score-sounding",!!bar&&h.measure===bar.measure&&place>=h.from&&place<h.to);
 this.clock.textContent=clock(time,this.tr)+" / "+clock(this.duration(),this.tr);
 this.paintOverview();
 if(changed){
  for(const b of this.rects)b.rect.classList.toggle("forge-score-now",b===at);
  if(at&&view.follow&&!player.paused&&this.brought!==at.system)this.bring(at.system);
  this.showStatus();
 }
};

// ---- Placing the bars --------------------------------------------------
AudioScore.prototype.shift=function(){return Number(this.wiki.getTiddler(this.syncTitle)?.fields["audio-shift"])||0;};
AudioScore.prototype.order=function(){return this.form.map(b=>b.measure);};
// options.order: a new played order, or null for the written one.
AudioScore.prototype.store=function(marks,options={}){
 const shift=options.shift===undefined?this.shift():options.shift;
 if(!options.undo){this.history.push({marks:this.marks(),shift:this.shift(),order:this.custom?this.order():null,offset:this.offset,pending:this.pending,press:this.press||0});if(this.history.length>2000)this.history.shift();}
 const chosen=this.selection(),old=this.wiki.getTiddler(this.syncTitle);
 const order=options.order===undefined?(this.custom?this.order():null):options.order;
 this.wiki.addTiddler(new $tw.Tiddler(old||{title:this.syncTitle},{"repertoire-audio-sync":JSON.stringify(marks),"repertoire-audio-order":JSON.stringify(order||this.writtenForm.map(b=>b.measure)),"audio-order":order?"played":undefined,"audio-shift":shift&&marks.length?String(shift):undefined}));
 this.readOrder();this.shown={};this.measureTimes();
 if(chosen&&!this.tapping&&this.bars[chosen.to]&&this.bars[chosen.to].end>this.bars[chosen.from].start)this.setRegion(this.bars[chosen.from].start,this.bars[chosen.to].end);
 this.visit=-2;this.follow();this.show();
};
AudioScore.prototype.undo=function(){
 if(this.free){const bar=this.free[this.free.length-1];if(bar){bar.pop();if(!bar.length)this.free.pop();}this.show();return;}
 const last=this.history.pop();if(!last)return;
 this.offset=last.offset;this.pending=last.pending;this.press=last.press;this.beats=0;this.store(last.marks,{shift:last.shift,order:last.order,undo:true});
 this.message.textContent=this.tr("Fortrudt.","Undone.");
};
// Marks before a visit, in stored form.
AudioScore.prototype.kept=function(test){
 const all=this.marks(),inner=Align.inner(all,this.form).map(m=>({time:m.time,measure:m.measure,visit:m.visit,beat:m.beat,part:m.part}));
 return Align.downbeats(all,this.form).map(m=>({time:m.time,measure:this.form[m.visit].measure,visit:m.visit})).concat(inner).filter(test).sort((a,b)=>a.visit-b.visit||(a.part||0)-(b.part||0));
};
// The places that are pressed in the bar that comes, and the next of them.
AudioScore.prototype.presses=function(visit){const f=this.form[visit];return f?Align.presses(f.length,this.beat,this.tapping?view.press:"bar"):[0];};
AudioScore.prototype.whichTime=function(visit){
 const bar=this.form[visit],times=this.form.map((f,i)=>f.measure===bar.measure?i:-1).filter(i=>i>=0);
 return times.length>1?this.tr(" · "+(times.indexOf(visit)+1)+". gang"," · time "+(times.indexOf(visit)+1)):"";
};
// what: "bar" always begins the next bar, "beat" is the next beat in this one.
AudioScore.prototype.mark=function(what){
 if(this.free)return this.freeTap(what);
 let visit=Math.max(0,this.pending),index=this.press||0;
 if(what==="bar"&&index){visit++;index=0;}
 let places=this.presses(visit);
 if(what==="beat"&&this.tapping&&view.press==="bar"){
  // Single beats in between, while only the bars are pressed otherwise.
  if(!index&&!this.beats){visit--;if(visit<0||this.isPickup(visit))return;}
  places=Align.presses(this.form[visit].length,this.beat,"beat");this.beats=index=(this.beats||0)+1;if(index>=places.length){this.beats=places.length-1;return;}
 }else this.beats=0;
 const bar=this.form[visit];if(!bar||!this.player)return;
 const time=Math.round(this.player.currentTime*1000)/1000,place=places[index]||0,at=bar.start+place;
 if(this.tapping&&this.lastTap!==undefined&&Math.abs(time-this.lastTap)<.12)return;
 this.lastTap=time;
 // A new mark replaces marks that would now be out of order, and old beats in
 // the bar that is pressed again.
 const where=m=>this.form[m.visit].start+(m.part||0)*this.form[m.visit].length;
 const marks=this.kept(m=>{const w=where(m);if(Math.abs(w-at)<1e-6)return false;if(!place&&m.visit===visit)return false;return w<at?m.time<time:m.time>time;});
 marks.push(place?{time,measure:bar.measure,visit,beat:index+1,part:Math.round(place/bar.length*1e6)/1e6}:{time,measure:bar.measure,visit});marks.sort((a,b)=>where(a)-where(b));
 this.store(marks);if(this.tapping)(this.tapped=this.tapped||[]).push(at);
 if(!(what==="beat"&&view.press==="bar")){
  const next=this.tapping&&index+1<places.length;this.press=next?index+1:0;
  this.pending=next?visit:this.tapping?this.fromBarOne(visit+1):Math.min(this.form.length-1,this.fromBarOne(visit+1));
 }
 this.message.textContent=this.pending>=this.form.length?this.tr("Den sidste takt er placeret. Spiller de videre, så klik på den takt, der kommer nu.","The last bar is placed. If they play on, click the bar that comes now."):
  this.barText(bar.measure)+this.whichTime(visit)+(place?this.tr(", slag ",", beat ")+(index+1):"")+this.tr(" begynder ved "," begins at ")+time.toFixed(2).replace(".",this.tr(",","."))+" s. "+this.bars.filter(b=>b.exact).length+this.tr(" af "," of ")+this.form.filter((f,i)=>!this.isPickup(i)||this.bars[i].exact).length+this.tr(" takter er placeret."," bars are placed.");
 this.show();this.reveal();
};
// Beats pressed by hand are evened out a little when the tapping ends.
AudioScore.prototype.evenOut=function(){
 const at=new Set((this.tapped||[]).map(x=>Math.round(x*1e4)));this.tapped=[];
 const where=m=>this.form[m.visit].start+(m.part||0)*this.form[m.visit].length,marks=this.kept(()=>true),mine=marks.filter(m=>at.has(Math.round(where(m)*1e4)));
 if(!mine.some(m=>m.part)||mine.length<5)return;
 const times=Align.even(mine.map(m=>({at:where(m),time:m.time})));mine.forEach((m,i)=>{m.time=Math.round(times[i]*1000)/1000;});
 if(marks.every((m,i)=>!i||m.time>marks[i-1].time))this.store(marks);
};
// While tapping, the buttons stay beside the video, also on a phone.
AudioScore.prototype.placeTapButtons=function(){
 this.tapBar.hidden=!this.tapping;this.head.classList.toggle("forge-score-tapping",!!this.tapping);
 if(this.tapping)this.tapBar.append(this.markButton,this.undoButton,this.tapButton);
 else{this.actions.insertBefore(this.tapButton,this.actions.children[this.player?.tube?0:1]||null);this.actions.insertBefore(this.markButton,this.resetButton);this.actions.insertBefore(this.undoButton,this.resetButton);}
};
AudioScore.prototype.startTapping=function(){
 if(!this.player)return;
 this.tapping=true;this.press=0;this.beats=0;this.tapped=[];this.placeTapButtons();this.lastTap=undefined;this.stopAt=null;this.loop=false;this.loopButton.setAttribute("aria-pressed","false");this.setRegion(undefined,undefined);
 // Go on from the present place when some bars are placed already.
 const time=this.player.currentTime,placed=this.kept(()=>true),before=placed.filter(m=>m.time<=time+.05);
 this.pending=this.fromBarOne(before.length?before[before.length-1].visit+1:0);
 this.message.textContent=this.tr("Lyt, og tryk, når den stiplede takt begynder.","Listen, and press when the dashed bar begins.");
 this.start();this.markButton.focus({preventScroll:true});this.show();this.reveal();
};
AudioScore.prototype.stopTapping=function(){
 if(this.free)return this.stopFree();
 this.evenOut();this.press=0;this.beats=0;this.tapping=false;this.placeTapButtons();this.pending=Math.min(this.form.length-1,Math.max(0,this.pending));if(this.player)this.player.pause();
 this.message.textContent="";this.show();this.tapButton.focus({preventScroll:true});
};
// The bar that comes now, when the musicians leave the written order.
AudioScore.prototype.next=function(measure){
 if(this.free)return;
 const at=Math.min(this.form.length,Math.max(0,this.pending));
 this.press=0;this.beats=0;
 if(at<this.form.length&&this.form[at].measure===measure)return;
 const order=Align.jump(this.order(),this.writtenForm.map(b=>b.measure),at,measure),same=JSON.stringify(order)===JSON.stringify(this.writtenForm.map(b=>b.measure));
 this.store(this.kept(m=>m.visit<at),{order:same?null:order});this.pending=at;
 this.message.textContent=this.tr("Næste tryk: ","The next press: ")+this.barText(measure)+".";this.show();
};
// Keep the bar that comes next in sight.
AudioScore.prototype.reveal=function(){
 const bar=this.form[this.pending],at=bar&&this.rects.find(b=>b.measure===bar.measure);if(!at||!view.follow)return;
 this.bring(at.system);
};
// Show a line of music just below the controls. A person who scrolls, or works
// in the section below the score, is left alone.
AudioScore.prototype.bring=function(system,asked){
 if(!asked&&(performance.now()<(this.handsOff||0)||this.fine.matches(":hover")||this.fine.contains(this.document.activeElement)))return;
 this.brought=system;
 const box=system.holder.getBoundingClientRect(),head=this.head.getBoundingClientRect();
 if(box.bottom<=innerHeight&&box.top>=head.bottom)return;
 // The buttons for placing bars must not move under the pointer. At the top they
 // stay where they are when the page scrolls.
 if(!asked&&this.editor==="bars"&&!this.tapping&&head.top>1){this.brought=null;return;}
 system.holder.style.scrollMarginTop=head.height+8+"px";system.holder.scrollIntoView({block:"start",behavior:"smooth"});
};
AudioScore.prototype.move=function(by){
 const marks=this.marks();if(!marks.length)return;
 by=Math.max(by,-Math.min(...marks.map(m=>m.time)));
 if(this.own&&this.player?.tube){this.setFileOffset(this.fileOffset()+by);this.message.textContent=this.tr("Noderne er flyttet i forhold til videoen.","The notes are moved against the video.");return;}
 const moved=marks.map(m=>Object.assign({},m,{time:Math.round((m.time+by)*1000)/1000}));
 this.store(moved);if(this.player?.tube&&this.samples){this.offset+=by;this.paint();this.hear();}
 this.message.textContent=this.tr("Alle takter er flyttet ","Every bar is moved ")+by.toFixed(2).replace(".",this.tr(",","."))+" s.";this.show();
};
AudioScore.prototype.moveHere=function(){
 const bar=this.bars[Math.max(0,Math.min(this.bars.length-1,this.pending))];if(bar&&this.player)this.move(this.player.currentTime-bar.start);
};
// A separate file with the same performance as a YouTube video. It is only used
// here, in this browser, and is not stored in the wiki.
AudioScore.prototype.fromFile=async function(file){
 const tr=this.tr;this.message.textContent=tr("Læser lydfilen …","Reading the audio file …");
 try{
  const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext,buffer=await this.decode("",file);
  if(!this.player)return;
  this.samples=Listen.mono(buffer);this.peak=Listen.peak(this.samples);
 }catch(e){this.message.textContent=tr("Filen kan ikke læses som lyd. Prøv fx en MP3.","The file cannot be read as audio. Try an MP3, for example.");return;}
 this.findButton.hidden=false;await this.find();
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
  const result=state.value,like=result.quality<=.65||result.quality<=.85&&Align.regular(result.marks,this.form);this.offset=0;this.store(result.marks,{shift:like?result.shift:0});this.pending=this.fromBarOne(0);
  let text=tr("Alle "+result.marks.length+" takter er placeret. Lyt efter, og ret dem, der ikke passer.","All "+result.marks.length+" bars are placed. Listen, and correct any that do not fit.");
  if(!like)text=tr("Optagelsen ligner ikke noderne ret meget. Kontrollér takterne, eller tryk Fortryd.","The recording is not much like the notation. Check the bars, or press Undo.");
  else if(result.shift){const n=Math.abs(result.shift);text+=" "+tr("Optagelsen lyder "+n+(n===1?" halvtone ":" halvtoner ")+(result.shift>0?"højere":"lavere")+" end noderne.","The recording sounds "+n+(n===1?" semitone ":" semitones ")+(result.shift>0?"higher":"lower")+" than written.");}
  if(this.player?.tube&&like)text+=" "+tr("Nu skal de passe til videoen: Afspil den, og tryk på hertil (takt 1) ud for Flyt alle, når du hører første takt.","Now match them to the video: play it, and press to here (bar 1) beside Move all when you hear the first bar.");
  this.message.textContent=text;if(like&&this.finding){this.edit(null);adjusted(this);}
 }catch(e){
  this.message.textContent={
   "silent":tr("Der er ingen lyd at finde takter i.","There is no sound to find bars in."),
   "too-long":tr("Optagelsen er over 10 minutter. Placér takterne med knappen.","The recording is longer than 10 minutes. Place the bars with the button."),
   "no-notes":tr("Melodien har ingen toner.","The tune has no notes.")
  }[e.message]||tr("Takterne blev ikke fundet. Placér dem med knappen.","The bars were not found. Place them with the button.");
 }finally{this.findButton.disabled=false;this.show();}
};

// ---- One pencil for notes, pitch and bars ------------------------------
AudioScore.prototype.edit=function(what){
 const tr=this.tr,el=this.el,button=this.button;
 if(this.tapping)this.stopTapping();
 if(this.editor==="abc"&&what!=="abc"&&!this.closeText())return;
 this.editor=what;this.editBar.textContent="";this.editBar.hidden=!what;
 if(what!=="write"){this.picked=null;for(const h of this.heads||[])h.node.classList.remove("forge-score-picked");this.placeRow=null;}
 if(what!=="bars"&&this.adjust.parentNode!==this.adjustHome.parentNode){this.adjustHome.after(this.adjust);this.adjust.open=false;}
 this.pencil.setAttribute("aria-pressed",String(!!what));
 if(what){
  const tabs=el("div","forge-score-choice");tabs.setAttribute("role","group");
  for(const [id,text] of [...(this.own?[["write",tr("Transskribér","Transcribe")]]:[]),["abc",tr("Noder","Notes")],["roll",tr("Pianorulle","Piano roll")],["pitch",tr("Bend og vibrato","Bends and vibrato")],["bars",tr("Takter","Bars")]]){const b=button(text,"",()=>this.edit(id));b.dataset.edit=id;b.setAttribute("aria-pressed",String(id===what));if(this.canEdit)tabs.appendChild(b);}
  const top=el("div","forge-score-tools");top.append(tabs,button(tr("✓ Færdig","✓ Done"),"",()=>this.edit(null),"forge-score-done"));if(!this.draftMode)this.editBar.appendChild(top);
  if(what==="write")this.editWriting();
  else if(what==="abc")this.editText();
  else if(what==="roll")this.editRoll();
  else if(what==="pitch"){
   if(!this.writtenNotes.some(n=>n.key===this.chosen)){const s=this.selection(),bar=this.form[s?s.from:Math.max(0,this.visit)];this.chosen=(this.writtenNotes.find(n=>bar&&n.key.split(".")[0]===String(bar.measure))||this.writtenNotes[0]||{}).key;}
   this.editPitch();
  }
  else{this.adjust.open=true;this.editBar.appendChild(this.adjust);}
 }else{this.chosen=null;if(!this.pencil.hidden)this.pencil.focus({preventScroll:true});}
 this.box.classList.toggle("forge-score-editing",!!what);
 this.pens();this.rollLanes();this.paint();this.show();this.showRoll();
 if(what==="pitch"){const system=this.systems.find(s=>(s.notes||[]).some(n=>n.key===this.chosen));if(system)this.bring(system,true);}
};
// The key of a note head in the score, and the head's place among the parts.
AudioScore.prototype.keyOf=function(head){
 const bar=this.sheet.find(b=>b.measure===head.measure);if(!bar)return null;
 const part=this.heads.filter(h=>h.measure===head.measure&&Math.abs(h.from-head.from)<1e-4).indexOf(head);
 const notes=this.writtenNotes.filter(n=>Number(n.key.split(".")[0])===head.measure&&Math.abs(n.start-bar.start-head.from)<1e-4);
 return (notes.find(n=>(n.part||0)===part)||notes[0]||{}).key||null;
};
AudioScore.prototype.shapes=function(){
 const tr=this.tr,shape=this.el("select","forge-score-shape");shape.setAttribute("aria-label",tr("Færdigt bend","Ready-made bend"));
 for(const [id,text] of [["",tr("Vælg et bend …","Choose a bend …")],["up1",tr("Bøj en halv tone op","Bend a semitone up")],["up2",tr("Bøj en hel tone op","Bend a whole tone up")],["updown",tr("Bøj op og ned igen","Bend up and back")],["in",tr("Glid ind nedefra","Slide in from below")],["fall",tr("Fald af til sidst","Fall off at the end")]]){const o=this.el("option","",text);o.value=id;shape.appendChild(o);}
 shape.onchange=()=>{const s=Bends.shapes[shape.value];shape.value="";if(s&&this.chosen)this.setBend(this.chosen,{points:s,vibrato:this.bends()[this.chosen]?.vibrato});};
 return shape;
};
// Notes: the score follows while the ABC text is typed. It is saved on request.
AudioScore.prototype.editText=function(){
 const tr=this.tr,el=this.el,button=this.button,saved=this.source;this.draft=null;
 const area=this.area=el("textarea","forge-score-abc");area.value=saved;area.spellcheck=false;area.rows=5;area.setAttribute("aria-label",tr("Noder i ABC","Notes in ABC"));
 const info=el("span","forge-score-note"),save=button(tr("Gem noder","Save notes"),"",()=>this.saveText(),"forge-score-save"),undo=button(tr("Fortryd ændringer","Discard changes"),"",()=>{area.value=this.savedText;area.oninput();});
 this.savedText=saved;save.disabled=undo.disabled=true;let timer;
 area.oninput=()=>{
  clearTimeout(timer);this.draft=area.value===this.savedText?null:area.value;save.disabled=undo.disabled=this.draft===null;
  timer=setTimeout(()=>{
   if(this.editor!=="abc"||!this.player)return;
   if(area.value===this.source||this.setSource(area.value)){info.textContent=this.warnings.length&&this.draft!==null?tr("Kontrollér teksten: ","Check the text: ")+this.warnings[0].slice(0,120):"";this.measureTimes();this.drawScore();this.hear();this.markText();}
   else info.textContent=tr("Noderne kan ikke læses endnu. Den sidste gyldige udgave vises.","The notes cannot be read yet. The last valid version is shown.");
  },250);
 };
 for(const type of ["keyup","click","select"])area.addEventListener(type,()=>this.markText());
 const row=el("div","forge-score-tools");row.append(save,undo,button(tr("Åbn nodesiden","Open the score's page"),tr("Her er ABC Musiks fulde editor","ABC Music's full editor is here"),()=>this.dispatchEvent({type:"tm-navigate",navigateTo:this.tuneTitle})),info);
 // Bends and vibrato for the note that is chosen in the score or the text.
 const strip=el("div","forge-score-tools forge-score-strip"),name=this.stripName=el("strong");
 this.stripShape=this.shapes();
 this.stripVibrato=button("∿ Vibrato","",()=>{const c=this.bends()[this.chosen];this.setBend(this.chosen,{points:c?.points||[],vibrato:c?.vibrato?null:{depth:30,rate:5.5,from:.25}});});
 this.stripDraw=button(tr("✏️ Tegn selv","✏️ Draw"),tr("Tegn tonens forløb","Draw the note's course"),()=>this.edit("pitch"),"forge-score-draw");
 this.stripHear=button("🔊",tr("Hør tonen","Hear the note"),()=>this.audition());this.stripHear.setAttribute("aria-label",this.stripHear.title);
 this.stripClear=button(tr("Fjern","Remove"),tr("Fjern bend og vibrato fra tonen","Remove bend and vibrato from the note"),()=>this.setBend(this.chosen,null));
 strip.append(name,this.stripShape,this.stripVibrato,this.stripDraw,this.stripHear,this.stripClear);
 this.stripKey=el("p","forge-score-note");this.editBar.append(strip,area,row,this.stripKey);this.showStrip();
};
AudioScore.prototype.saveText=function(){
 if(this.draft===null)return;const old=this.wiki.getTiddler(this.tuneTitle);if(!old)return;
 const text=this.draft;this.savedText=text;this.draft=null;
 // Some tunes are kept in a field, others in the text of the note.
 this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getCreationFields(),old,old.fields["abc-source"]!==undefined?{"abc-source":text}:{text},this.wiki.getModificationFields()));
 this.area.oninput();
};
AudioScore.prototype.closeText=function(){
 if(this.draft!==null&&this.draft!==undefined&&this.area){
  if(!window.confirm(this.tr("Noderne er ændret. Vil du gemme dem?","The notes are changed. Do you want to save them?"))){this.draft=null;if(this.setSource(this.savedText)){this.measureTimes();this.drawScore();this.hear();}}
  else this.saveText();
 }
 this.draft=null;this.area=null;for(const h of this.heads||[])h.node.classList.remove("forge-score-picked");return true;
};
AudioScore.prototype.headAt=function(system,clientX,clientY){
 const box=system.holder.getBoundingClientRect(),x=(clientX-box.left)/box.width,y=clientY-box.top;
 const all=this.heads.filter(h=>h.system===system).sort((a,b)=>Math.abs(a.x-x)*box.width+Math.abs(a.y-y)*.3-Math.abs(b.x-x)*box.width-Math.abs(b.y-y)*.3);
 return all[0];
};
// A new mark replaces the marks within four bars. Two that disagree help nobody.
AudioScore.prototype.nearby=function(){const spans=this.bars.map(b=>b.end-b.start).sort((a,b)=>a-b);return 4*(spans[spans.length>>1]||2);};
// ---- A file that is shorter than its video -----------------------------
// Seconds into the video where the file begins.
AudioScore.prototype.fileOffset=function(){return this.own&&this.player&&this.player.tube?Number(this.wiki.getTiddler(this.syncTitle)?.fields["file-offset"])||0:0;};
AudioScore.prototype.setFileOffset=function(value,text){
 const by=Math.round((value-this.fileOffset())*1000)/1000,marks=this.marks().map(m=>Object.assign({},m,{time:Math.max(0,Math.round((m.time+by)*1000)/1000)}));
 this.wiki.addTiddler(new $tw.Tiddler({title:this.syncTitle},this.wiki.getTiddler(this.syncTitle),{"file-offset":String(Math.round(value*1000)/1000),"repertoire-audio-sync":JSON.stringify(marks)}));
 if(this.samples)this.offset=value;this.shown={};this.measureTimes();this.visit=-2;this.follow();this.paint();this.hear();this.show();
 if(text&&this.offsetNote)this.offsetNote.textContent=text;
};
// The first time, the difference in length tells how much was cut away.
AudioScore.prototype.guessOffset=function(){
 if(!this.own||!this.player||!this.player?.tube||!this.samples||this.wiki.getTiddler(this.syncTitle)?.fields["file-offset"]!==undefined)return;
 const video=this.duration(),file=this.samples.length/Align.RATE;if(!(video>0))return;
 const diff=video-file;this.setFileOffset(diff>.8?diff:0);this.showOffset();
};
AudioScore.prototype.showOffset=function(){
 if(!this.offsetRow)return;const tr=this.tr,tube=this.player&&this.player.tube;this.offsetRow.hidden=!tube;if(!tube)return;
 const file=this.samples?this.samples.length/Align.RATE:0,diff=this.duration()-file,at=this.fileOffset(),num=v=>v.toFixed(1).replace(".",tr(",","."));
 if(document.activeElement!==this.offsetInput)this.offsetInput.value=String(Math.round(at*100)/100);
 this.offsetNote.textContent=file&&diff>.8?tr("Filen er "+num(diff)+" s kortere end videoen. Passer noderne ikke til videoen, så afspil den, og tryk, når den første tone lyder.","The file is "+num(diff)+" s shorter than the video. If the notes do not match the video, play it and press when the first note sounds."):"";
};
// The note that is to begin a bar. The recording is put there as well.
AudioScore.prototype.pickNote=function(system,clientX,clientY){
 const head=this.headAt(system,clientX,clientY);if(!head)return;
 this.picked={start:head.start,key:this.keyOf(head),time:this.toTime(this.rects.find(b=>b.measure===head.measure),this.visitOf(head.measure),head.x)};
 const n=this.played.find(n=>n.key===this.picked.key),visit=this.visitOf(head.measure);
 if(n)this.picked.time=Align.time(this.bars,this.form,this.form[visit].start+head.from,visit);
 // The sound itself says exactly when the note begins.
 this.picked.time-=this.fileOffset();
 const heard=heardIn.get(this.noteTitle)?.heard?.notes,near=n&&heard&&heard.filter(x=>x.pitch===n.pitch&&Math.abs(x.from-this.picked.time)<.35).sort((a,b)=>Math.abs(a.from-this.picked.time)-Math.abs(b.from-this.picked.time))[0];
 if(near)this.picked.time=near.from;
 this.stopAt=null;this.player.pause();this.player.currentTime=Math.max(0,this.picked.time+this.fileOffset());this.showWriting();
};
AudioScore.prototype.findText=function(system,clientX,clientY){
 const all=[this.headAt(system,clientX,clientY)];
 if(!all[0]||!this.area)return;
 this.area.focus({preventScroll:true});const word=this.area.value.slice(all[0].start,all[0].end),lead=word.length-word.trimStart().length;this.area.setSelectionRange(all[0].start+lead,all[0].start+lead+word.trim().length);
 // Show the line in the small text field too.
 const lines=this.area.value.slice(0,all[0].start).split("\n").length,height=parseFloat(getComputedStyle(this.area).lineHeight)||20;this.area.scrollTop=Math.max(0,(lines-3)*height);
 this.markText();
};
AudioScore.prototype.markText=function(){
 if(!this.area)return;const a=this.area.selectionStart,b=this.area.selectionEnd;
 let first=null;
 for(const h of this.heads||[]){const on=a===b?a>=h.start&&a<h.end:h.start<b&&h.end>a;h.node.classList.toggle("forge-score-picked",on);if(on&&!first)first=h;}
 if(first&&this.editor==="abc"){this.chosen=this.keyOf(first);this.showStrip();}
};
AudioScore.prototype.showStrip=function(){
 if(this.editor!=="abc"||!this.stripName)return;
 const n=this.writtenNotes.find(n=>n.key===this.chosen),c=n&&this.bends()[n.key];
 this.stripName.textContent=n?this.barText(n.key.split(".")[0])+", "+this.nameOf(n.pitch+this.turn())+(c?" "+Bends.sign(c):"")+":":this.tr("Klik på en node for at give den bend eller vibrato.","Click a note to give it a bend or vibrato.");
 for(const x of [this.stripShape,this.stripVibrato,this.stripDraw,this.stripHear,this.stripClear])x.hidden=!n;
 this.stripVibrato.setAttribute("aria-pressed",String(!!(c&&c.vibrato)));this.stripClear.disabled=!c;
 this.stripKey.textContent=this.turn()?this.tr("ABC-teksten står stadig i ","The ABC text is still in ")+(this.keyName(0)||this.tr("den skrevne toneart","the written key"))+".":"";
};

// ---- Pitch: draw, move points, vibrato ---------------------------------
AudioScore.prototype.bendTitle=function(){return "$:/huwiki/abc/bends/"+this.noteTitle;};
AudioScore.prototype.bends=function(){return this.bendCache||(this.bendCache=Bends.parse(this.wiki.getTiddlerText(this.bendTitle(),"")));};
AudioScore.prototype.setBends=function(all,undo){
 const text=Bends.format(all),old=this.wiki.getTiddlerText(this.bendTitle(),"");if(text===old)return;
 if(!undo){this.bendHistory=this.bendHistory||[];this.bendHistory.push(old);if(this.bendHistory.length>200)this.bendHistory.shift();}
 this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getTiddler(this.bendTitle()),{title:this.bendTitle(),type:"text/plain",text}));
 this.bendCache=null;this.paint();this.signs();this.showPen();this.showStrip();
};
AudioScore.prototype.setBend=function(key,curve){const all=Object.assign({},this.bends());const clean=Bends.clean(curve);if(clean)all[key]=clean;else delete all[key];this.setBends(all);};
// Small signs above bent notes, so that they are seen in the score as well.
AudioScore.prototype.signs=function(){
 for(const s of this.systems||[])for(const n of s.holder.querySelectorAll(".forge-score-sign"))n.remove();
 const bends=this.bends(),parts={};
 const ordered=(this.heads||[]).slice().sort((a,b)=>a.measure-b.measure||a.from-b.from);
 // One written head per key. Tied continuations are not played again.
 for(const n of this.writtenNotes){
  const text=Bends.sign(bends[n.key]);if(!text||parts[n.key])continue;parts[n.key]=true;
  const measure=Number(n.key.split(".")[0]),bar=this.sheet.find(f=>f.measure===measure),at=n.start-bar.start;
  const same=ordered.filter(h=>h.measure===measure&&Math.abs(h.from-at)<1e-4),h=same[Math.min(same.length-1,n.part||0)];if(!h)continue;
  const s=this.el("span","forge-score-sign",text);s.style.left=h.x*100+"%";s.style.top=Math.max(18,h.y-17)+"px";h.system.holder.appendChild(s);
 }
};
AudioScore.prototype.editPitch=function(){
 const tr=this.tr,el=this.el,button=this.button;this.pen=this.pen||"draw";this.point=-1;
 const row=el("div","forge-score-tools"),tools=el("span","forge-score-choice");
 this.penButtons=[["draw",tr("✏️ Tegn","✏️ Draw"),tr("Træk hen over tonen, og tegn dens forløb","Drag across the note and draw its course")],["points",tr("● Punkter","● Points"),tr("Klik for et nyt punkt. Træk i et punkt for at flytte det. Dobbeltklik for at slette det.","Click for a new point. Drag a point to move it. Double-click to delete it.")]].map(([id,text,title])=>{const b=button(text,title,()=>{this.pen=id;this.showPen();});b.dataset.pen=id;tools.appendChild(b);return b;});
 const snap=el("label"),snapBox=el("input");snapBox.type="checkbox";snapBox.checked=view.snap!==false;snapBox.onchange=()=>{view.snap=snapBox.checked;};snap.append(snapBox," "+tr("Fang halvtoner","Snap to semitones"));
 const shape=this.shape=this.shapes();
 this.takeButton=button(tr("Hent fra optagelsen","Copy from recording"),tr("Gør den hørte kurve redigérbar","Makes the heard curve editable"),()=>this.take(false));
 this.takeAll=button(tr("Hent alle","Copy all"),tr("Hent alle toner, der glider eller svinger","Copy every note that slides or wavers"),()=>this.take(true));
 row.append(tools,snap,shape,this.takeButton,this.takeAll);
 const second=el("div","forge-score-tools"),slider=(text,min,max,step,change)=>{const l=el("label","forge-score-slider",text+" "),i=el("input");i.type="range";i.min=min;i.max=max;i.step=step;i.onchange=()=>change(Number(i.value));l.appendChild(i);second.appendChild(l);return i;};
 const vibrato=values=>{if(!this.chosen)return;const c=this.bends()[this.chosen];this.setBend(this.chosen,{points:c?.points||[],vibrato:Object.assign({depth:0,rate:5,from:.25},c?.vibrato,values)});};
 this.depth=slider(tr("Vibrato","Vibrato"),0,100,5,v=>vibrato({depth:v}));this.rate=slider(tr("Hastighed","Speed"),3,9,.5,v=>vibrato({rate:v}));this.begin=slider(tr("Fra","From"),0,.9,.05,v=>vibrato({from:v}));
 this.exact=el("input","forge-score-exact");this.exact.type="text";this.exact.setAttribute("aria-label",tr("Tonens forløb som tekst","The note's course as text"));
 this.exact.title=tr("Procent af tonen og cent, fx 0% 0, 40% 100. 100 cent er en halv tone.","Percent of the note and cents, e.g. 0% 0, 40% 100. 100 cents is a semitone.");
 this.exact.onchange=()=>{const c=Bends.read(this.exact.value);if(c&&this.chosen)this.setBend(this.chosen,c);else this.penNote.textContent=tr("Skriv fx 0% 0, 40% 100","Write e.g. 0% 0, 40% 100");};
 second.append(this.exact);
 const third=el("div","forge-score-tools");
 this.hearButton=button(tr("🔊 Hør tonen","🔊 Hear the note"),"",()=>this.audition());
 this.deletePoint=button(tr("Slet punkt","Delete point"),"",()=>this.removePoint());
 this.clearNote=button(tr("Nulstil tonen","Reset note"),tr("Fjern ændringerne i denne tone","Remove the changes in this note"),()=>{if(this.chosen)this.setBend(this.chosen,null);});
 this.undoBend=button(tr("Fortryd","Undo"),"",()=>{const last=(this.bendHistory||[]).pop();if(last!==undefined)this.setBends(Bends.parse(last),true);});
 this.penNote=el("span","forge-score-note");third.append(this.hearButton,this.deletePoint,this.clearNote,this.undoBend,this.penNote);
 this.editBar.append(row,second,third);this.showPen();
};
AudioScore.prototype.chosenNote=function(){for(const s of this.systems)for(const n of s.notes||[])if(n.key===this.chosen)return n;
 // The pitch lane may be turned off.
 const i=this.played.findIndex(n=>n.key===this.chosen);if(i<0)return null;const n=this.played[i],from=Align.time(this.bars,this.form,n.start);
 return {key:n.key,note:n,index:i,pitch:n.pitch,from,to:from+Math.max(.3,Align.time(this.bars,this.form,n.start+n.duration)-from)};
};
AudioScore.prototype.showPen=function(){
 if(this.editor!=="pitch"||!this.penButtons)return;
 const tr=this.tr,c=this.bends()[this.chosen],n=this.chosenNote(),v=c?.vibrato;
 for(const b of this.penButtons)b.setAttribute("aria-pressed",String(b.dataset.pen===this.pen));
 for(const x of [this.shape,this.depth,this.rate,this.begin,this.exact])x.disabled=!n;
 this.depth.value=v?v.depth:0;this.rate.value=v?v.rate:5;this.begin.value=v?v.from:.25;this.rate.disabled=this.begin.disabled=!v;
 this.exact.value=Bends.text(c)||(n?"0% 0":"");
 this.takeButton.disabled=!n||!this.heard;this.takeAll.disabled=!this.heard;this.hearButton.disabled=!n;this.clearNote.disabled=!c;
 this.undoBend.disabled=!(this.bendHistory||[]).length;this.deletePoint.disabled=!c||!c.points[this.point];
 this.penNote.textContent=n?this.barText(n.key.split(".")[0])+", "+this.nameOf((n.note?n.note.pitch:n.pitch)+this.turn())+(c?.points[this.point]?" · "+(c.points[this.point][1]>0?"+":"")+c.points[this.point][1]+" cent"+tr("","s"):""):tr("Klik på en tone herunder.","Click a note below.");
};
// The pitch lane becomes a drawing surface while pitch is edited.
AudioScore.prototype.pens=function(){
 for(const s of this.systems||[]){if(s.pen)s.pen.remove();s.pen=null;
  if(this.editor!=="pitch")continue;
  const pen=s.pen=this.el("div","forge-score-pen");s.holder.appendChild(pen);
  const where=event=>{const b=pen.getBoundingClientRect();return {x:event.clientX-b.left,y:event.clientY-b.top+(s.lane?s.lane.top:0)};};
  const part=(n,x)=>Math.max(0,Math.min(1,(this.toTime(n.bar,n.visit,Math.max(n.x0,Math.min(this.toX(n.bar,n.visit,n.to)*s.lane.width,x))/s.lane.width)-n.from)/(n.to-n.from)));
  const snap=v=>{const near=Math.round(v/100)*100;return view.snap!==false&&Math.abs(v-near)<22?near:v;};
  const cents=(n,y,free)=>{let v=(s.toPitch(y)-n.pitch)*100;if(!free)v=snap(v);return Math.max(-Bends.LIMIT,Math.min(Bends.LIMIT,v));};
  const pointAt=(n,p)=>{const c=this.bends()[n.key];return c?c.points.findIndex(q=>Math.hypot(this.toX(n.bar,n.visit,n.from+(n.to-n.from)*q[0])*s.lane.width-p.x,s.toY(n.pitch+q[1]/100)-p.y)<11):-1;};
  let job=null;
  pen.addEventListener("pointerdown",event=>{
   if(event.button||!s.lane)return;event.preventDefault();const p=where(event);
   const n=(s.notes||[]).filter(n=>p.x>=n.x0-5&&p.x<=n.x1+5).sort((a,b)=>Math.abs(a.y-p.y)-Math.abs(b.y-p.y))[0];
   if(!n){this.chosen=null;this.point=-1;this.paint();this.showPen();return;}
   const was=this.chosen===n.key;this.chosen=n.key;pen.setPointerCapture(event.pointerId);
   this.point=pointAt(n,p);s.drawing=true;job={n,was,start:p,moved:false,line:[],old:this.bends()[n.key]};
   if(this.pen==="points"&&this.point<0&&was){
    const c=job.old||{points:[],vibrato:null},points=(c.points.length?c.points.slice():[[0,0],[1,0]]),q=[part(n,p.x),cents(n,p.y)];points.push(q);points.sort((a,b)=>a[0]-b[0]);
    this.point=points.indexOf(q);job.added=true;job.points=points;job.moved=true;this.bendCache=Object.assign({},this.bends(),{[n.key]:{points,vibrato:c.vibrato}});
   }
   this.paint();this.showPen();
  });
  pen.addEventListener("pointermove",event=>{
   if(!job)return;const p=where(event),n=job.n;if(Math.hypot(p.x-job.start.x,p.y-job.start.y)>3)job.moved=true;if(!job.moved)return;
   if(this.pen==="points"){
    if(this.point<0)return;const points=(job.points||job.old.points).map(q=>q.slice()),lo=this.point?points[this.point-1][0]+.005:0,hi=this.point<points.length-1?points[this.point+1][0]-.005:1;
    const at=points[this.point][0]; // the ends stay at the ends
    points[this.point]=[at===0||at===1?at:Math.max(lo,Math.min(hi,part(n,p.x))),cents(n,p.y)];job.points=points;this.bendCache=Object.assign({},this.bends(),{[n.key]:{points,vibrato:job.old?.vibrato}});
   }else{
    if(!job.line.length)job.line.push([part(n,job.start.x),cents(n,job.start.y,true)]);
    const q=[part(n,p.x),cents(n,p.y,true)],prev=job.line[job.line.length-1];
    // Going back over the line replaces what was drawn there.
    job.line=job.line.filter(o=>q[0]>=prev[0]?o[0]<=prev[0]||o[0]>q[0]:o[0]>=prev[0]||o[0]<q[0]);job.line=job.line.filter(o=>o[0]!==q[0]);job.line.push(q);
    this.bendCache=Object.assign({},this.bends(),{[n.key]:Bends.draw(job.old,job.line,0)||{points:[],vibrato:null}});
   }
   this.paint();this.showPen();
  });
  const finish=event=>{
   if(!job)return;const {n,moved,line,points,old}=job;job=null;s.drawing=false;this.bendCache=null;
   if(event.type==="pointerup"&&moved){
    if(this.pen==="points"&&points)this.setBend(n.key,{points,vibrato:old?.vibrato});
    else if(this.pen==="draw"&&line.length>1){const corners=Bends.simplify(line.sort((a,b)=>a[0]-b[0]),8).map(q=>[q[0],snap(q[1])]);this.setBend(n.key,Bends.draw(old,corners,0));this.point=-1;}
   }
   this.paint();this.showPen();
  };
  pen.addEventListener("pointerup",finish);pen.addEventListener("pointercancel",finish);
  pen.addEventListener("dblclick",()=>this.removePoint());
 }
 this.placePens();this.signs();
};
AudioScore.prototype.placePens=function(){
 for(const s of this.systems||[])if(s.open){s.open.hidden=!this.canEdit||this.draftMode||!s.lane||!view.pitch||this.editor==="pitch"||!!this.tapping;if(s.lane)s.open.style.top=s.lanes.offsetTop+s.lane.top+1+"px";}
 for(const s of this.systems||[])if(s.pen&&s.lane){s.pen.style.top=s.lanes.offsetTop+s.lane.top+"px";s.pen.style.height=s.lane.size+"px";}};
AudioScore.prototype.removePoint=function(){
 const c=this.bends()[this.chosen];if(!c||!c.points[this.point])return;
 const points=c.points.filter((p,i)=>i!==this.point);this.point=-1;this.setBend(this.chosen,{points,vibrato:c.vibrato});
};
AudioScore.prototype.take=function(every){
 if(!this.heard)return;const all=Object.assign({},this.bends());let n=0;
 for(const s of this.systems)for(const x of s.notes||[]){
  if(!every&&x.key!==this.chosen||!this.heard[x.index])continue;
  const c=Bends.fromHeard(this.heard[x.index],x.pitch,x.from,x.to);if(!c)continue;
  const largest=Math.max(c.vibrato?c.vibrato.depth*2:0,...c.points.map(p=>Math.abs(p[1])));
  if(every&&largest<25)continue;
  all[x.key]=c;n++;
 }
 if(n)this.setBends(all);this.penNote.textContent=n?this.tr(n+(n===1?" tone er hentet.":" toner er hentet."),n+(n===1?" note copied.":" notes copied.")):this.tr("Der blev ikke hørt en ændring her.","No change was heard here.");
};
AudioScore.prototype.audition=function(){
 const n=this.chosenNote();if(!n||!this.player)return;this.player.pause();
 const old=this.listenTo;if(!this.sound)this.listen("notes"),this.listen(old);if(!this.sound)return;this.silence();this.sound.resume();this.volume.gain.value=.7;
 const seconds=Math.max(.3,n.to-n.from),at=this.sound.currentTime+.05,tone=this.sound.createOscillator(),gain=this.sound.createGain();
 tone.type="triangle";tone.frequency.value=440*Math.pow(2,(n.pitch-69)/12);const c=this.bends()[n.key];if(c)this.bendTone(tone,c,at,seconds);
 gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.3,at+.02);gain.gain.setValueAtTime(.3,at+seconds-.05);gain.gain.linearRampToValueAtTime(0,at+seconds);
 tone.connect(gain);gain.connect(this.volume);tone.start(at);tone.stop(at+seconds+.05);this.voices.push(tone);
};

// ---- Texts -------------------------------------------------------------
AudioScore.prototype.showStatus=function(){
 const tr=this.tr,bar=this.bars[this.visit],s=this.selection(),parts=[];
 if(bar){
  const times=this.bars.filter(b=>b.measure===bar.measure);
  const tempo=Math.round(60/((bar.end-bar.start)/this.form[this.visit].length*this.beat));
  parts.push(this.barText(bar.measure)+(times.length>1?tr(" ("+(times.indexOf(bar)+1)+". gang)"," (time "+(times.indexOf(bar)+1)+")"):"")+(bar.exact&&Number.isFinite(tempo)?tr(" · tempo ca. "," · tempo about ")+tempo:""));
 }
 if(s){const a=this.bars[s.from].measure,b=this.bars[s.to].measure;parts.push(tr("Valgt: ","Selected: ")+this.barText(a)+(s.to>s.from?"–"+this.barNo(b):""));}
 if(!this.player?.silent&&!this.bars.some(b=>b.exact))parts.push(this.canPlace&&!this.draftMode?tr("Takterne er kun anslået. Åbn feltet herunder for at få dem til at passe.","The bars are only estimated. Open the section below to match them."):this.draftMode?tr("Takterne er kun anslået. Vælg Takter i optagelsen for at få dem til at passe.","The bars are only estimated. Choose Bars in the recording to match them."):tr("Takterne er kun anslået. Klik på tiddlerens blyant for at få dem til at passe.","The bars are only estimated. Click the tiddler's pencil to match them."));
 if(this.custom)parts.push(tr("Rækkefølgen følger optagelsen","The order follows the recording"));
 this.status.textContent=this.trouble||parts.join(" · ");
};
AudioScore.prototype.show=function(){
 if(!this.playButton)return;
 const tr=this.tr,s=this.selection(),player=this.player;
 for(const b of this.rects)b.rect.classList.toggle("forge-score-chosen",!!s&&this.bars.slice(s.from,s.to+1).some(x=>x.measure===b.measure));
 const passage=s&&(this.loop||s.to>s.from);
 this.playButton.textContent=player&&!player.paused?"⏸\uFE0E Pause":passage?tr("▶ Afspil valgte takter","▶ Play selected bars"):tr("▶ Afspil","▶ Play");
 this.wholeButton.disabled=!this.region();
 for(const b of this.listenButtons)b.setAttribute("aria-pressed",String(b.dataset.listen===this.listenTo));
 this.paintOverview();this.showKey();
 const at=this.form[Math.max(0,this.pending)],next=this.tapping&&at,placed=this.bars.filter(b=>b.exact).length;
 const inBar=this.tapping&&this.press;
 this.markButton.textContent=at?this.barText(at.measure)+this.whichTime(Math.max(0,this.pending))+(inBar?tr(", slag ",", beat ")+(this.press+1)+tr(" nu"," now"):tr(" begynder nu"," begins now")):tr("Ingen flere takter","No more bars");
 this.markButton.disabled=!at;this.moveButtons[2].textContent=at?tr("hertil","to here")+" ("+this.barText(at.measure).toLowerCase()+")":"–";
 for(const b of this.moveButtons)b.disabled=!placed||!at||this.tapping;
 this.tapButton.textContent=this.tapping?tr("⏹ Afslut","⏹ Finish"):placed?tr("⏺ Tryk videre fra her","⏺ Tap on from here"):tr("⏺ Tryk takterne ind","⏺ Tap the bars");
 this.tapButton.setAttribute("aria-pressed",String(!!this.tapping));this.tapHelp.hidden=!this.tapping;this.markButton.classList.toggle("forge-score-big",!!this.tapping);
 for(const b of this.rects)b.rect.classList.toggle("forge-score-next",!!next&&b.measure===at.measure);
 if(this.pressPick)this.pressPick.disabled=!!this.tapping;
 if(this.free){const bar=this.free[this.free.length-1],inside=bar&&bar.length<this.freeBeats;this.markButton.textContent=this.freeCount?tr("Slag ","Beat ")+(this.free.flat().length+1)+tr(" nu"," now"):inside?tr("Takt ","Bar ")+this.free.length+tr(", slag ",", beat ")+(bar.length+1)+tr(" nu"," now"):tr("Takt ","Bar ")+(this.free.length+1)+tr(" begynder nu"," begins now");this.markButton.disabled=false;for(const b of this.rects)b.rect.classList.remove("forge-score-next");}
 this.undoButton.disabled=this.free?!this.free.length:!this.history.length;this.resetButton.disabled=!placed;
 if(!this.message.textContent&&this.canPlace)this.message.textContent=placed?tr(placed+" af "+(this.form.length-this.lead)+" takter er placeret.",placed+" of "+(this.form.length-this.lead)+" bars are placed."):tr("Ingen takter er placeret endnu.","No bars are placed yet.");
 this.showStatus();
};
AudioScore.prototype.refresh=function(changed){
 const attrs=this.computeAttributes(),tune=this.getAttribute("tune","")||this.tuneTitle||"";
 // Another recording is named in the note: a file chosen in its place gives way.
 if(attrs.src&&files.get(this.noteTitle)?.instead)files.delete(this.noteTitle);
 if(attrs.tune||attrs.src||attrs.note||attrs.speech||changed["$:/language"]||(!this.player&&!this.draftMode&&(changed[tune]||changed[this.noteTitle]))){this.refreshSelf();return true;}
 if(this.draftMode&&changed[this.noteTitle]){
  // Fields decide which tools there are. The notes are followed by the open one.
  const f=this.wiki.getTiddler(this.noteTitle)?.fields;if(!f)return false;const now=[f["repertoire-audio"],f["repertoire-youtube"]].join();
  if(this.fieldsSeen!==undefined&&this.fieldsSeen!==now){this.fieldsSeen=now;this.refreshSelf();return true;}this.fieldsSeen=now;
  if(!this.player)this.followDraft();
 }
 // Chosen on the recording's own card, while the workshop is open
 if(changed[this.syncTitle]&&!this.card){const f=this.wiki.getTiddler(this.syncTitle)?.fields;if(f&&f["audio-chosen"]==="yes"&&f["audio-tiddler"]!==this.from){this.refreshSelf();return true;}}
 const result=this.refreshChildren(changed);
 // New notation keeps the recording open.
 if(this.player&&changed[tune]&&!(this.editor==="abc"&&this.draft)){const next=this.tools.getSource(this.wiki,tune);if(next!==this.source){if(this.draftMode)this.newSource(next);else if(this.setSource(next)){this.measureTimes();this.drawScore();this.hear();}}if(this.draftMode)seenSource.set(this.noteTitle,this.source);this.showRoll();}
 if(this.player&&changed[this.bendTitle()]){this.bendCache=null;this.paint();this.signs();this.showPen();this.showStrip();}
 if(this.player&&changed[this.syncTitle]){this.readOrder();this.measureTimes();this.visit=-2;if(this.turn()!==this.drawnTurn){this.drawScore();this.showPen();this.showStrip();}this.paint();this.follow();this.hear();}
 if(this.draftMode&&(changed[this.syncTitle]||changed[this.bendTitle()]))this.pack();
 else if(this.card&&(changed[this.syncTitle]||changed[this.bendTitle()])){clearTimeout(this.packing);this.packing=setTimeout(()=>{this.packing=0;this.pack();},700);}
 if(this.player&&(changed[this.syncTitle]||changed[this.noteTitle])){
  const r=this.region();if(this.stopAt&&r)this.stopAt=r.end;
  this.show();if(this.audio.editor&&this.audio.editor._isPlayingRegion)this.run();
 }
 return result;
};
AudioScore.prototype.onDestroy=function(){
 if(this.recorder){this.recorder.close();this.recorder=null;}if(this.cutter){this.cutter.close();this.cutter=null;}
 // The note is closed while its score has unsaved changes. Do not lose them.
 if(this.draft&&this.area&&window.confirm(this.tr("Noderne er ændret. Vil du gemme dem?","The notes are changed. Do you want to save them?")))this.saveText();
 this.draft=null;if(this.packing){clearTimeout(this.packing);this.packing=0;this.pack();}
 this.silence();if(this.sound){this.sound.close();this.sound=null;}
 clearInterval(this.waiting);this.job=null;
 if(this.keys){this.document.removeEventListener("keydown",this.keys);this.document.removeEventListener("keydown",this.tapKeys,true);window.removeEventListener("blur",this.blurred);this.keys=null;}
 this.tapping=false;if(this.player&&(this.player?.tube||this.player?.silent))this.player.destroy();
 // A draft that was saved or cancelled leaves nothing behind.
 if(this.draftMode&&!this.wiki.tiddlerExists(this.noteTitle)){const wiki=this.wiki,gone=[this.syncTitle,this.bendTitle()];seenSource.delete(this.noteTitle);setTimeout(()=>{if(!wiki.tiddlerExists(this.noteTitle))for(const t of gone)if(wiki.tiddlerExists(t))wiki.deleteTiddler(t);});}
 this.player=undefined;this.dragging=null;
 this.observer?.disconnect();clearTimeout(this.resizing);
 if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;
 if(this.cancelDrag){this.document.removeEventListener("pointerup",this.cancelDrag);this.document.removeEventListener("pointercancel",this.cancelDrag);this.cancelDrag=null;}
};
exports["forge-audio-score"]=AudioScore;
})();
