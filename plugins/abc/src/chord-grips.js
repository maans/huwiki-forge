/*\
title: $:/plugins/huwiki/abc/chord-grips.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var Chart=require('$:/plugins/huwiki/abc/chord-chart.js'),Standard=require('$:/plugins/huwiki/abc/standard-grips.js');
var N=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'],R={C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
function pc(n){return (n%12+12)%12;}
function uniq(a){return Array.from(new Set(a));}
function note(s){var m=/^([A-H])([#b]?)$/i.exec(s);return m?pc(R[m[1].toUpperCase()]+(m[2]==='#'?1:m[2]==='b'?-1:0)):null;}
function parse(name){
 var s=String(name||'').trim().replace(/♯/g,'#').replace(/♭/g,'b').replace(/Δ|△/g,'maj').replace(/ø/g,'m7b5').replace(/°/g,'dim').replace(/−/g,'-').replace(/6\/9/g,'6add9');
 var m=/^([A-H][#b]?)([^/]*)(?:\/([A-H][#b]?))?$/i.exec(s);if(!m)return null;
 var root=note(m[1]),bass=m[3]?note(m[3]):root,q=m[2].replace(/[(),\s]/g,'').replace(/^min/i,'m').replace(/^-/,'m').replace(/^M(?=\d)/,'maj').replace(/^o(?=\d|$)/,'dim').replace(/^\+/,'aug');
 // Do not turn unfamiliar text directions or chord qualities into major chords.
 if(!/^(?:maj|min|m|dim|aug|sus[24]?|5)?(?:6|7|9|11|13)?(?:sus[24]?|add(?:2|4|6|9|11|13)|(?:b|#)(?:5|9|11|13)|omit[35]|no[35]|maj7)*$/i.test(q))return null;
 var third=/sus2/i.test(q)?2:/sus/i.test(q)?5:/^(m(?!aj)|dim)/i.test(q)?3:4;
 var fifth=/dim|b5/i.test(q)?6:/aug|#5/i.test(q)?8:7;
 var intervals=q==='5'?[0,7]:[0,third,fifth],extras=[];
 var basic=q.replace(/add(?:2|4|6|9|11|13)|[b#](?:5|9|11|13)|(?:omit|no)[35]/gi,'');
 if(/7|9|11|13/.test(basic))extras.push(/dim7/i.test(basic)?9:/maj/i.test(basic)?11:10);
 else if(/6/.test(basic))extras.push(9);
 if(/9|11|13/.test(basic))extras.push(2);
 if(/11|13/.test(basic))extras.push(5);
 if(/13/.test(basic))extras.push(9);
 var adds={2:2,4:5,6:9,9:2,11:5,13:9};
 for(var a of q.matchAll(/add(2|4|6|9|11|13)/gi))extras.push(adds[a[1]]);
 for(var b of q.matchAll(/([#b])(9|11|13)/g)){var v=adds[b[2]];extras=extras.filter(function(x){return x!==v;});extras.push(pc(v+(b[1]==='#'?1:-1)));}
 intervals=uniq(intervals.concat(extras));
 if(/(?:omit|no)3/.test(q))intervals=intervals.filter(function(n){return n!==third;});
 if(/(?:omit|no)5/.test(q))intervals=intervals.filter(function(n){return n!==fifth;});
 var pcs=intervals.map(function(n){return pc(root+n);}),essential=intervals.filter(function(n){return n!==7||q==='5';}).map(function(n){return pc(root+n);});
 return {name:String(name),root:root,bass:bass,slash:!!m[3],quality:q,pcs:pcs,essential:essential};
}
function shift(h,n){if(!pc(n))return h;return Object.assign({},h,{root:pc(h.root+n),bass:pc(h.bass+n),pcs:h.pcs.map(function(x){return pc(x+n);}),essential:h.essential.map(function(x){return pc(x+n);}),name:N[pc(h.root+n)]+h.quality+(h.slash?'/'+N[pc(h.bass+n)]:'')});}
var profiles={
 guitar:{capo:true,da:'Guitar',en:'Guitar',tuning:[40,45,50,55,59,64],labels:['E','A','D','G','B','E']},
 guitareb:{capo:true,da:'Guitar · E♭ (½ tone ned)',en:'Guitar · E♭ (half step down)',tuning:[39,44,49,54,58,63],labels:['E♭','A♭','D♭','G♭','B♭','E♭']},
 ukulele:{da:'Ukulele · High G',en:'Ukulele · high G',tuning:[67,60,64,69],labels:['G','C','E','A']},
 ukuleleLow:{da:'Ukulele · Low G',en:'Ukulele · low G',tuning:[55,60,64,69],labels:['G','C','E','A']},
 banjo:{da:'5-strenget banjo · gDGBD',en:'5-string banjo · gDGBD',tuning:[67,50,55,59,62],labels:['g','D','G','B','D'],short:true},
 charango:{da:'Charango · GCEAE',en:'Charango · GCEAE',tuning:[67,72,64,69,76],labels:['G','C','E','A','E']},
 mandolin:{da:'Tenorbanjo / mandolin · GDAE',en:'Tenor banjo / mandolin · GDAE',tuning:[55,62,69,76],labels:['G','D','A','E']},
 tenorCGDA:{da:'Tenorbanjo · CGDA',en:'Tenor banjo · CGDA',tuning:[48,55,62,69],labels:['C','G','D','A']},
 piano:{da:'Klaver',en:'Piano'}
};
function stringGrips(h,profile,limit){
 if(!h||!profile||!profile.tuning)return [];
 var tune=profile.tuning,allowed=uniq(h.pcs.concat(h.bass)),best=new Map();
 // Search four-fret windows. Open strings and the short fifth-string drone
 // can ring outside the window. An unplayable slash bass is never silently relabelled.
 for(var start=1;start<=12;start++){
  var choices=tune.map(function(p,i){var out=[-1];if(allowed.includes(pc(p)))out.push(0);if(!(profile.short&&i===0))for(var f=start;f<=Math.min(15,start+3);f++)if(allowed.includes(pc(p+f)))out.push(f);return out;});
  function walk(i,frets){
   if(i<tune.length){choices[i].forEach(function(f){walk(i+1,frets.concat(f));});return;}
   var pitches=frets.map(function(f,j){return f<0?null:tune[j]+f;}).filter(function(p){return p!==null;});
   if(pitches.length<Math.min(3,h.pcs.length))return;
   var present=uniq(pitches.map(pc)),missing=h.pcs.filter(function(p){return !present.includes(p);});
   if(h.slash&&pc(Math.min.apply(null,pitches))!==h.bass)return;
   if(h.essential.some(function(p){return !present.includes(p);}))return;
   var pos=frets.filter(function(f){return f>0;}),lo=pos.length?Math.min.apply(null,pos):0,hi=pos.length?Math.max.apply(null,pos):0;
   // At most four fingers. A contiguous barre may cover several same-fret strings.
   var fingers=pos.length;
   if(lo){var ix=frets.map(function(f,j){return f===lo?j:-1;}).filter(function(j){return j>=0;});
    if(ix.length>1&&frets.slice(ix[0],ix[ix.length-1]+1).every(function(f){return f>=lo;}))fingers-=ix.length-1;}
   if(fingers>4)return;
   var inner=0,first=frets.findIndex(function(f){return f>=0;}),last=frets.length-1;while(last>=0&&frets[last]<0)last--;
   for(var k=first;k<=last;k++)if(frets[k]<0)inner++;
   var cost=missing.length*26+(tune.length-pitches.length)*1.5+inner*3+lo*.65+(hi-lo)*.75+fingers*.3+pos.reduce(function(a,b){return a+b;},0)*.06+(!h.slash&&pc(Math.min.apply(null,pitches))!==h.root?2:0);
   var key=frets.join(",");if(!best.has(key)||cost<best.get(key).cost)best.set(key,{frets:frets,pitches:pitches,missing:missing,base:hi>4?Math.max(1,hi-3):1,cost:cost});
  }
  walk(0,[]);
 }
 return Array.from(best.values()).sort(function(a,b){return a.cost-b.cost;}).slice(0,limit||8);
}
function idOf(profile){return Object.keys(profiles).find(function(id){return profiles[id]===profile;});}
// What players normally use. A chord that is in no library is worked out.
function standardGrips(h,profile){
 // A guitar half a tone down has the same shapes for the chord a half tone up.
 if(h&&profile===profiles.guitareb)return Standard.find('guitar',shift(h,1),profiles.guitar.tuning).map(function(g){return Object.assign({},g,{pitches:g.pitches.map(function(n){return n-1;}),missing:g.missing.map(function(n){return pc(n-1);})});});
 return h&&profile&&profile.tuning?Standard.find(idOf(profile),h,profile.tuning):[];}
function stringGrip(h,profile){return standardGrips(h,profile)[0]||stringGrips(h,profile,1)[0]||null;}
// The chord in root position, as it is first learnt on the piano.
function pianoRoot(h){
 var c=pianoCandidates(h).filter(function(c){return pc(c.right[0])===h.root;}).sort(function(a,b){return Math.abs(a.right[0]-60)-Math.abs(b.right[0]-60)||Math.abs(a.bass-43)-Math.abs(b.bass-43);});
 return c[0]||null;
}
function pianoCandidates(h){
 if(!h)return [];
 // Right-hand triads and extended inversions within a comfortable range.
 // The left hand holds the explicit bass; never discard a named extension.
 var tones=h.pcs,omit=tones.length>4&&tones.includes(pc(h.root+7))&&!h.essential.includes(pc(h.root+7));
 if(omit)tones=tones.filter(function(x){return x!==pc(h.root+7);});
 if(tones.length>5)return [];
 var result=[];
 for(var lo=53;lo<=72;lo++){
  if(!tones.includes(pc(lo)))continue;
  var right=[lo];for(var n=lo+1;n<lo+12;n++)if(tones.includes(pc(n)))right.push(n);
  if(right.length!==tones.length||right[right.length-1]-lo>12||right[right.length-1]>82)continue;
  for(var bass=36;bass<=52;bass++)if(pc(bass)===h.bass&&bass<lo)
   result.push({right:right,bass:bass,missing:h.pcs.filter(function(x){return !tones.includes(x);}),local:Math.abs(lo-62)*.12+Math.abs(bass-43)*.07});
 }
 return result;
}
function distance(a,b){
 // Match adjacent voices in order; births/deaths cost 3 semitones.
 var x=a.right,y=b.right,d=Array.from({length:x.length+1},function(){return Array(y.length+1).fill(Infinity);});d[0][0]=0;
 for(var i=0;i<=x.length;i++)for(var j=0;j<=y.length;j++){
  if(i<x.length)d[i+1][j]=Math.min(d[i+1][j],d[i][j]+3);
  if(j<y.length)d[i][j+1]=Math.min(d[i][j+1],d[i][j]+3);
  if(i<x.length&&j<y.length)d[i+1][j+1]=Math.min(d[i+1][j+1],d[i][j]+Math.abs(x[i]-y[j]));
 }
 return d[x.length][y.length]+Math.abs(a.bass-b.bass)*.3;
}
function pianoPlan(harmonies,preferred){
 var output=[],group=[];
 function solve(){
  if(!group.length)return;
  var rows=group.map(function(g){return g.c;});var costs=rows[0].map(function(c){return c.local;}),links=[];
  for(var k=1;k<rows.length;k++){
   var prev=rows[k-1],next=rows[k],back=[],newCosts=next.map(function(c,j){var best=Infinity,at=0;prev.forEach(function(p,i){var v=costs[i]+distance(p,c)+c.local*.25;if(v<best){best=v;at=i;}});back[j]=at;return best;});links.push(back);costs=newCosts;
  }
  var at=costs.indexOf(Math.min.apply(null,costs));
  for(var j=rows.length-1;j>=0;j--){output[group[j].i]=rows[j][at];if(j)at=links[j-1][at];}group=[];
 }
 harmonies.forEach(function(h,i){var locked=preferred&&preferred[i],c=locked?[Object.assign({local:0},locked)]:pianoCandidates(h);if(!c.length){solve();output[i]=null;}else group.push({i:i,c:c});});solve();return output;
}
// A note is written as in its chord: E7 has a G#, not an Ab.
function spell(h,p){
 var m=/^([A-G])([#b♯♭]?)/.exec(h&&h.name||'');if(!m)return N[p];
 var i=pc(p-h.root),aug=h.pcs.includes(pc(h.root+4))&&!h.pcs.includes(pc(h.root+7)),step=[0,1,1,2,2,3,4,4,aug?4:5,5,6,6][i],letter='CDEFGAB'[('CDEFGAB'.indexOf(m[1])+step)%7];
 var off=(p-[0,2,4,5,7,9,11]['CDEFGAB'.indexOf(letter)]+18)%12-6;return Math.abs(off)>1?N[p]:letter+(off===1?'#':off===-1?'b':'');
}
function drawGrip(d,g,p,english,h){
 var label=function(n){return spell(h,n);};
 var tr=function(a,b){return english?b:a;};
 function svg(tag,attrs){var n=d.createElementNS('http://www.w3.org/2000/svg',tag);Object.keys(attrs||{}).forEach(function(k){n.setAttribute(k,attrs[k]);});return n;}
 function svgText(s,x,y,t,fs){var n=svg('text',{x:x,y:y,'font-size':fs||11,'text-anchor':'middle',fill:'currentColor'});n.textContent=t;s.appendChild(n);}
 function strings(g,p){var hi=Math.max.apply(null,g.frets),rows=Math.max(4,hi-g.base+1),step=96/rows,s=svg('svg',{viewBox:'0 0 160 152',width:'100%',role:'img','aria-label':g.frets.map(function(x){return x<0?'x':x;}).join(' ')}),x=function(i){return 27+i*(110/(p.tuning.length-1));},bars=[];
  // One finger across several strings is drawn as a bar.
  ['1','2','3','4'].forEach(function(n){var at=(g.fingers||[]).map(function(v,i){return v===n?i:-1;}).filter(function(i){return i>=0;});if(at.length<2||at.some(function(i){return g.frets[i]!==g.frets[at[0]];}))return;
   bars.push(svg('line',{x1:x(at[0]),x2:x(at[at.length-1]),y1:25+(g.frets[at[0]]-g.base+.5)*step,y2:25+(g.frets[at[0]]-g.base+.5)*step,stroke:'#23746a','stroke-width':9,'stroke-linecap':'round'}));});
  for(var i=0;i<p.tuning.length;i++){s.appendChild(svg('line',{x1:x(i),x2:x(i),y1:25,y2:121,stroke:'currentColor','stroke-width':1}));svgText(s,x(i),143,p.labels[i],10);if(g.frets[i]<=0)svgText(s,x(i),17,g.frets[i]<0?'×':'○',17);else {var y=25+(g.frets[i]-g.base+.5)*step;s.appendChild(svg('circle',{cx:x(i),cy:y,r:6.5,fill:'#23746a'}));if(g.fingers&&g.fingers[i]&&g.fingers[i]!=='0'){var n=svg('text',{x:x(i),y:y+3,'font-size':9,'text-anchor':'middle',fill:'white'});n.textContent=g.fingers[i];s.appendChild(n);}}}
  for(var f=0;f<=rows;f++)s.appendChild(svg('line',{x1:27,x2:137,y1:25+step*f,y2:25+step*f,stroke:'currentColor','stroke-width':f===0&&g.base===1?4:1}));
  var dot=s.querySelector('circle');bars.forEach(function(b){s.insertBefore(b,dot);});
  if(g.base>1)svgText(s,13,39,g.base,11);return s;
 }
 function piano(g){var start=36,end=84,white=[0,2,4,5,7,9,11],s=svg('svg',{viewBox:'0 0 319 100',width:'100%',role:'img','aria-label':tr('Klaver: ','Piano: ')+g.right.map(function(n){return label(pc(n))+(Math.floor(n/12)-1);}).join(' ')}),pos=0,blacks=[];
  for(var n=start;n<=end;n++){if(white.includes(pc(n))){s.appendChild(svg('rect',{x:pos*11,y:7,width:11,height:70,rx:1,stroke:'#777',fill:g.right.includes(n)?'#55a994':g.bass===n?'#dca650':'white'}));if(g.right.includes(n)||g.bass===n)svgText(s,pos*11+5.5,72,label(pc(n)),8);pos++;}else blacks.push({n:n,x:pos*11-3.5});}
  blacks.forEach(function(b){s.appendChild(svg('rect',{x:b.x,y:7,width:7,height:42,rx:1,fill:g.right.includes(b.n)?'#55a994':g.bass===b.n?'#dca650':'#282828'}));});svgText(s,159,93,tr('Bas: ','Bass: ')+label(pc(g.bass))+(Math.floor(g.bass/12)-1),12);return s;
 }
 return p.tuning?strings(g,p):piano(g);
}
function mount(host,options){
 var d=host.ownerDocument,english=options.language==='en',tr=function(a,b){return english?b:a;};
 function el(tag,cls,label){var n=d.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;}
 var root=el('section','huwabc-grips'),style=el('style');style.textContent='.huwabc-grips{padding:10px;display:grid;gap:12px}.huwabc-grips-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.huwabc-grips-tools select{font:inherit;max-width:100%;padding:6px;border:1px solid #999;border-radius:5px;background:var(--background-color,#fff);color:inherit}.huwabc-grips-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.huwabc-grip{border:1px solid #9998;border-radius:7px;padding:8px;text-align:center;min-width:0;break-inside:avoid}.huwabc-grip strong{display:block;font-size:1.15em}.huwabc-grip small{display:block}.huwabc-grip.is-active{outline:3px solid #23746a;background:#23746a1a}.huwabc-grip svg{display:block;max-height:160px;margin:auto}.huwabc-grip-more{font:inherit;font-size:.78em;margin-top:4px;padding:4px 8px;border:1px solid #9998;border-radius:6px;background:transparent;color:inherit;cursor:pointer}@media print{.huwabc-grip-more{display:none}}.huwabc-grips-current{font-size:1.1em;font-weight:600}.huwabc-grips-print{font:inherit;padding:5px 9px}';
 root.appendChild(style);var toolbar=el('div','huwabc-grips-tools'),select=el('select'),capo=el('select'),label=el('label','',tr('Instrument','Instrument'));
 select.setAttribute('aria-label',label.textContent);label.appendChild(select);toolbar.appendChild(label);
 Object.keys(profiles).forEach(function(id){var opt=el('option','',profiles[id][english?'en':'da']);opt.value=id;select.appendChild(opt);});
 var capoLabel=el('label','','Capo');capo.setAttribute('aria-label','Capo');capoLabel.appendChild(capo);toolbar.appendChild(capoLabel);
 for(var c=0;c<=8;c++){var op=el('option','',c?'Capo '+c:tr('Uden capo','No capo'));op.value=c;capo.appendChild(op);}
 // Root position is what one learns first. The other follows the nearest notes.
 var pianoLabel=el('label','',tr('Leje','Position')),pianoStyle=el('select');pianoStyle.setAttribute('aria-label',pianoLabel.textContent);pianoLabel.appendChild(pianoStyle);toolbar.appendChild(pianoLabel);
 [['root',tr('Grundstilling','Root position')],['near',tr('Korteste vej mellem akkorderne','Shortest way between chords')]].forEach(function(x){var o=el('option','',x[1]);o.value=x[0];pianoStyle.appendChild(o);});
 var print=el('button','huwabc-grips-print',tr('Udskriv greb','Print grips'));print.type='button';toolbar.appendChild(print);root.appendChild(toolbar);
 var current=el('div','huwabc-grips-current'),grid=el('div','huwabc-grips-grid');current.setAttribute('aria-live','polite');root.appendChild(current);root.appendChild(grid);host.appendChild(root);
 var chart=Chart.extract(options.ABC,options.source,0),shiftSound=Number(options.soundingShift)||0,buttons=[],eventNames=[],active=null,lastEvent=null,state=options.state||{};state.grips=state.grips||{};pianoStyle.value=state.piano==='near'?'near':'root';
 select.value=profiles[state.instrument]?state.instrument:'guitar';capo.value=String(Number.isInteger(state.capo)?state.capo:Math.max(0,Math.min(8,Number(options.capo)||0)));
 function clear(){if(active)active.classList.remove('is-active');active=null;current.textContent='';}
 function follow(event){lastEvent=event;var i=Chart.atEvent(chart,event),target=buttons[i];clear();if(target){active=target;target.classList.add('is-active');current.textContent=tr('Aktuel akkord: ','Current chord: ')+eventNames[i];}else current.textContent='';return target||null;}
 // Another way to play the same chord.
 function more(node,id,count,shape){
  var at=(state.grips[id]||0)%count,b=el('button','huwabc-grip-more',tr('Andet greb ','Another grip ')+(at+1)+'/'+count);b.type='button';b.setAttribute('aria-label',tr('Vis et andet greb til ','Show another grip for ')+shape);
  b.addEventListener('click',function(){state.grips[id]=(at+1)%count;render();var again=Array.from(grid.querySelectorAll('.huwabc-grip-more')).find(function(x){return x.getAttribute('aria-label')===b.getAttribute('aria-label');});if(again)again.focus();});
  node.appendChild(b);
 }
 function render(){
  state.piano=pianoStyle.value;pianoLabel.hidden=select.value!=='piano';state.instrument=select.value;state.capo=Number(capo.value);var profile=profiles[select.value],isPiano=select.value==='piano',capoShift=profile.capo?state.capo:0;capoLabel.hidden=!profile.capo;
  var harmonies=chart.chords.map(function(c){var h=parse(c.name);return h?shift(h,shiftSound-capoShift):null;}),sounds=chart.chords.map(function(c){var h=parse(c.name);return h?shift(h,shiftSound).name:c.name;});
  var library=options.library,preferred=harmonies.map(function(h){return library&&library.preferred(select.value,h);}),plan=isPiano?pianoStyle.value==='root'?harmonies.map(function(h,i){return preferred[i]||h&&(pianoRoot(h)||pianoPlan([h])[0]);}):pianoPlan(harmonies,preferred):null,choices=new Map(),cache=new Map(),cards=new Map();grid.textContent='';buttons=[];eventNames=[];clear();
  harmonies.forEach(function(h,i){
   var original=chart.chords[i].name,shape=h?h.name:original,key=h?JSON.stringify([h.root,h.bass,h.slash,h.pcs]):'unknown:'+original,g;
   if(isPiano)g=plan[i];else if(cache.has(key))g=cache.get(key);else{var list=standardGrips(h,profile),mine=preferred[i];if(mine)list=[mine].concat(list.filter(function(x){return x.frets.join()!==mine.frets.join();}));g=list.length?list[(state.grips[select.value+key]||0)%list.length]:stringGrip(h,profile);cache.set(key,g);choices.set(key,list.length);}
   var cardKey=shape+'|'+JSON.stringify(g),node=cards.get(cardKey);eventNames[i]=shape+(capoShift?' ('+tr('klinger ','sounds ')+sounds[i]+')':'');
   if(!node){node=el('article','huwabc-grip');node.appendChild(el('strong','',shape));if(capoShift)node.appendChild(el('small','',tr('Klinger ','Sounds ')+sounds[i]));
    if(g){node.appendChild(drawGrip(d,g,profile,english,h));if(g.label)node.appendChild(el('small','',g.label));var out=g.missing.filter(function(p){return !g.standard||h.essential.includes(p)&&p!==h.root;});if(out.length)node.appendChild(el('small','',tr('Udeladt: ','Omitted: ')+out.map(function(p){return spell(h,p);}).join(', ')));
     if(choices.get(key)>1)more(node,select.value+key,choices.get(key),shape);}
    else node.appendChild(el('small','',h?tr('Intet sikkert greb fundet','No reliable grip found'):(/^N\.?C\.?$/i.test(original)?tr('Ingen akkord','No chord'):tr('Ikke understøttet akkord','Unsupported chord'))));
    grid.appendChild(node);cards.set(cardKey,node);}
   buttons.push(node);
  });
  if(!chart.chords.length)grid.appendChild(el('p','',tr('Ingen becifringer i ABC-kilden.','No chord symbols in the ABC source.')));
  if(lastEvent)follow(lastEvent);
 }
 function openPrint(){var w=d.defaultView.open('','_blank');if(!w)return false;w.document.title=options.title||tr('Akkordgreb','Chord grips');var css=w.document.createElement('style');css.textContent=style.textContent+' .huwabc-grips-grid{grid-template-columns:repeat(4,1fr)} .huwabc-grip.is-active{outline:none;background:none}';w.document.head.appendChild(css);var h=w.document.createElement('h1');h.textContent=w.document.title;w.document.body.appendChild(h);var sub=w.document.createElement('p');sub.textContent=profiles[select.value][english?'en':'da']+(profiles[select.value].capo&&Number(capo.value)?' · Capo '+capo.value:'');w.document.body.appendChild(sub);w.document.body.appendChild(w.document.importNode(grid,true));w.print();return true;}
 select.addEventListener('change',render);capo.addEventListener('change',render);pianoStyle.addEventListener('change',render);print.addEventListener('click',openPrint);render();
 return {root:root,model:{chart:chart,annotationMode:true},follow:follow,clear:clear,refreshLibrary:render,openPrint:openPrint,destroy:function(){root.remove();}};
}
exports.drawGrip=drawGrip;exports.standardGrips=standardGrips;exports.pianoRoot=pianoRoot;exports.spell=spell;exports.stringGrips=stringGrips;exports.pianoCandidates=pianoCandidates;exports.parse=parse;exports.shift=shift;exports.profiles=profiles;exports.stringGrip=stringGrip;exports.pianoPlan=pianoPlan;exports.distance=distance;exports.mount=mount;
})();
