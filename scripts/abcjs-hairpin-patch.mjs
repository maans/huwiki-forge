// ABCJS 6.7.2 clears hairpins at the end of each line and guesses a new
// anchor at the closing decoration. A first-beat close then draws from x=0.
// Install per-voice engraving state. The parsed events also drive playback
// and must retain their original decorations, times and ordering.
function installHairpins(Decoration,Hairpin,Glissando){
 function addSegment(voice,span,end,firstChild){
  const segment=new Hairpin(span.start,end,span.direction,span.placement);
  Object.defineProperties(segment,{huwVoice:{value:voice},huwSpan:{value:span},huwFirstChild:{value:firstChild||0}});
  span.segments.push(segment);
  voice.addOther(segment);
 }
 Decoration.prototype.endLine=function(voice){
  const last=voice.children[voice.children.length-1];
  for(const span of Object.values(this.huwHairpins)){
   addSegment(voice,span,last&&last.type==='bar'?last:null,this.huwFirstChild);
   span.start=null;
  }
 };
 // ABCJS optionally appends a courtesy copy of the next measure. Engrave it
 // locally so the duplicate marks cannot open/close spans in the real voice.
 Decoration.prototype.huwBeginHint=function(voice){
  this.endLine(voice);
  const previews={};
  for(const span of Object.values(this.huwHairpins)){
   previews[span.direction]={direction:span.direction,placement:span.placement,start:null,segments:[]};
  }
  this.huwHairpins=previews;
  this.huwFirstChild=voice.children.length;
 };
 Decoration.prototype.dynamicDecoration=function(voice,marks,anchor,placement){
  const active=this.huwHairpins;
  let glissando;
  for(const mark of marks){
   if(mark==='glissando('||mark==='~('){this.startGlissandoX=anchor;glissando=undefined;continue;}
   if(mark==='glissando)'||mark==='~)'){
    glissando={start:this.startGlissandoX,stop:anchor};
    this.startGlissandoX=undefined;
    continue;
   }
   if(mark!=='crescendo('&&mark!=='crescendo)'&&mark!=='diminuendo('&&mark!=='diminuendo)')continue;
   const direction=mark.startsWith('crescendo')?'<':'>';
   if(mark.endsWith('(')){
    active[direction]={direction,placement,start:anchor,segments:[]};
   }else{
    // An excerpt can begin within a hairpin that started before the excerpt.
    const span=active[direction]||{direction,placement,start:null,segments:[]};
    addSegment(voice,span,anchor,this.huwFirstChild);
    delete active[direction];
   }
  }
  if(glissando)voice.addOther(new Glissando(glissando.start,glissando.stop));
 };
}
function hairpinDrawer(drawLines){
 function extent(segment){
  const children=segment.huwVoice.children;
  const first=children.find((child,i)=>i>=segment.huwFirstChild&&child.abcelem&&child.abcelem.el_type==='note');
  if(!first)return {left:0,right:0,width:0};
  const last=children[children.length-1];
  const left=segment.anchor1?segment.anchor1.x:first.x;
  const right=segment.anchor2?segment.anchor2.x:last.type==='bar'?last.x:segment.huwVoice.w-1;
  return {left,right,width:Math.max(0,right-left)};
 }
 return function drawHairpin(renderer,segment,selectables){
  const segments=segment.huwSpan.segments;
  const {left,right,width}=extent(segment);
  // A crescendo to ff on beat one already ends at the previous system's bar.
  // Do not create an empty SVG path or backtrack into clefs/part labels.
  if(!width)return [];
  let total=0,offset=0;
  for(const sibling of segments){
   if(sibling===segment)offset=total;
   total+=extent(sibling).width;
  }
  const opens=segment.dir==='<';
  const opening=position=>4*(opens?position/total:1-position/total);
  const start=opening(offset),end=opening(offset+width),center=renderer.calcY(segment.pitch)+8;
  const path=drawLines(renderer,center-start,center-end,center+start,center+end,left,right);
  selectables.wrapSvgEl({el_type:'dynamicDecoration',startChar:-1,endChar:-1},path);
  return [path];
 };
}
export function patchHairpins(source){
 if(source.includes('function installHairpins('))return source;
 function replace(from,to){
  if(source.split(from).length!==2)throw Error('Unrecognized ABCJS hairpin engraving code');
  source=source.replace(from,()=>to);
 }
 function replaceBetween(from,to,replacement){
  const start=source.indexOf(from),end=source.indexOf(to,start);
  if(start<0||end<0)throw Error('Unrecognized ABCJS hairpin module');
  replace(source.slice(start,end),replacement);
 }
 replace('this.slursbyvoice={},this.tiesbyvoice={}','this.huwHairpinsByVoice={},this.slursbyvoice={},this.tiesbyvoice={}');
 replace('this.popCrossLineElems(r,a),this.stemdir=','var voiceId=this.getCurrentVoiceId(r,a);this.decoration.huwFirstChild=0;this.decoration.huwHairpins=this.huwHairpinsByVoice[voiceId]||(this.huwHairpinsByVoice[voiceId]={});this.popCrossLineElems(r,a),this.stemdir=');
 replace('case"hint":T=!0,this.saveState();break;', 'case"hint":this.decoration.huwBeginHint(r);T=!0,this.saveState();break;');
 replaceBetween('l.prototype.endLine=function(e){this.startDiminuendoX','l.prototype.createDecoration=', '('+installHairpins.toString()+')(l,a,i);');
 replaceBetween('e.exports=function(e,t,r){void 0===t.pitch&&window.console.error("Crescendo Element y-coordinate not set.")','},1547:function', 'e.exports=('+hairpinDrawer.toString()+')(s)');
 return source;
}
