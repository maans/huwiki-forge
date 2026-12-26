// Width belongs to successive chord symbols, independently of note spacing.
// Preserve ABCJS lyric, accidental, TAB and annotation layout.
const edits = [
  ["u.addCentered(new n(k,m/2,T", `u.addFixedX(new n(k,m/2,T`],
  ["s.startx=u;var d,f,p=0;", `s.startx=u;
/* HUWiki: measure chord symbols independently of rhythmic columns.
   Keep the horizontal limits local to this system and layout pass. */
var huEdges=new Map(),huRight=u;
function huChords(column,commit){
 var left=0;
 column.forEach(function(voice){
  var item=voice.children[voice.i];
  if(!item)return;
  var staff=voice.staff||voice;
  item.children.forEach(function(symbol){
   if(symbol.type!=="chord")return;
   var lane=symbol.position==="below"?"below":"above";
   var edge=huEdges.get(staff),half=symbol.realWidth/2;
   if(!commit){
    var prev=edge&&edge[lane];
    left=Math.max(left,(prev==null?s.startx:prev+5)+half-symbol.dx);
   }else{
    if(!edge){edge={};huEdges.set(staff,edge)}
    var right=item.x+symbol.dx+half;
    edge[lane]=Math.max(edge[lane]||0,right);
    huRight=Math.max(huRight,right);
   }
  });
 });
 return left;
}
var d,f,p=0;`],
  ["l+=m,h=Math.min(h,m),r&&console.log(\"currentduration:", `u=Math.max(u,huChords(g,false));l+=m,h=Math.min(h,m),r&&console.log("currentduration:`],
  ["for(c=0;c<v.length;c++)v[c].spacingduration-=b", `huChords(g,true);for(c=0;c<v.length;c++)v[c].spacingduration-=b`],
  ["return function(e){var bars=[]", `u=Math.max(u,huRight);return function(e){var bars=[]`]
];

export function patchChordSpacing(source) {
  for (const [before, after] of edits) {
    if (source.includes(after)) continue;
    if (source.split(before).length !== 2)
      throw new Error('Unrecognized ABCJS chord spacing hook: ' + before);
    source = source.replace(before, () => after);
  }
  return source;
}
