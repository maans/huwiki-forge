/*\
title: $:/plugins/huwiki/abc/groove-styles.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Pop, rock and acoustic grooves. Original patterns for this plugin, written on
// a grid of semiquavers. The bass locks with the kick drum, stays on the root,
// and leads into the next chord. The fifth is only a spice.
//
// Bass:   R root  O octave  T third  L fifth below  F fifth above  S sixth
//         B seventh (or sixth)  A leads into the next chord  W the step before A
//         g a dead note.  - held  . rest
// Chords: D all strings  d softer  U upper strings  u softer  x muted
//         1-5 one string at a time  - held  . rest
// Drums:  X accent  x normal  o soft  . nothing
var EPS=.00002;
var FOUR='x.x.x.x.x.x.x.x.',SIX='xoxoxoxoxoxoxoxo',BACK='....X.......X...';
var styles={
 'pop-8':{label:'Pop · lige ottendedele',meter:4,bass:33,chord:0,
  line:['R-R-R-R-R-R-R-R-','R-R-R-R-R-R-W-A-'],fill:'R-R-R-O-R-T-W-A-',
  comp:['D---d---D---d---','D---d---D---d-u-'],
  kick:['X.......X.......','X.......X.x.....'],snare:[BACK],hat:[FOUR],roll:'............x.xX'},
 'pop-sync':{label:'Pop · synkoperet',meter:4,bass:33,chord:4,
  line:['R-----R-..R-R-A-','R-----R-..R-O-A-'],fill:'R-----R-T---W-A-',
  comp:['D-----D-----D---','D-----D-----D-u-'],
  kick:['X.....x...x.....','X.....x...x...o.'],snare:[BACK],hat:[FOUR],roll:'............X.xX'},
 'pop-16':{label:'Pop · sekstendedele',meter:4,bass:33,chord:27,
  line:['R--RR---..RRO-A-','R--RR---..RRW-A-'],fill:'R--RR---R-T-W-A-',
  comp:['D-xuDxxu.xxuDxxu'],
  kick:['X..x....x.x.....','X..x....x.x....o'],snare:['....X..o.o..X...'],hat:[SIX],roll:'..........xxX.xX'},
 'pop-ballad':{label:'Popballade',meter:4,bass:33,chord:0,
  line:['R---------------','R-----------W-A-'],fill:'R-------T---W-A-',
  comp:['D---d---d---d---'],
  kick:['X.......x.......','X.......x.x.....'],snare:['....x.......x...'],rim:true,hat:['x.o.x.o.x.o.x.o.'],roll:'............x.xx'},
 'pop-disco':{label:'Pop · disco (oktavbas)',meter:4,bass:33,chord:27,
  line:['R.O.R.O.R.O.R.O.','R.O.R.O.R.O.W.A.'],fill:'R.O.R.O.T.S.W.A.',
  comp:['..xux.xu..xux.xu'],
  kick:['X...X...X...X...'],snare:[BACK],hat:['o.X.o.X.o.X.o.X.'],open:true,roll:'............XxxX'},
 'rock-8':{label:'Rock · drivende ottendedele',meter:4,bass:34,chord:29,power:true,
  line:['R.R.R.R.R.R.R.R.','R.R.R.R.R.R.R.A.'],fill:'R.R.R.R.R.R.W.A.',
  comp:['D-D-D-D-D-D-D-D-'],
  kick:['X.......X.x.....','X.....x.X.x.....'],snare:[BACK],hat:['X.x.X.x.X.x.X.x.'],roll:'........X.X.XXXX'},
 'rock-riff':{label:'Rock · klassisk riff',meter:4,bass:34,chord:29,power:true,blues:true,
  line:['R-..R-B-R-..T-R-','R-..R-B-R-..W-A-'],fill:'R-R-B-R-T-R-W-A-',
  comp:['D---..d-D---....','D---..d-D---d-d-'],
  kick:['X.....x.X.x.....'],snare:[BACK],hat:[FOUR],roll:'........X.x.X.XX'},
 'rock-half':{label:'Rock · half-time',meter:4,bass:34,chord:29,power:true,
  line:['R-----R-R-------','R-----R-R---W-A-'],fill:'R-----R-T---W-A-',
  comp:['D-------d-------','D-------d---d---'],
  kick:['X.....x...x.....'],snare:['........X.......'],hat:['x...x...x...x...'],roll:'........X..xX.XX'},
 'rock-roll':{label:'Rock’n’roll · boogiebas',meter:4,bass:32,chord:0,swing:.6,
  line:['R-R-T-T-F-F-S-S-','B-B-S-S-F-F-T-A-'],fill:'R-R-T-T-S-S-W-A-',
  comp:['..D-..D-..D-..D-'],
  kick:['X...x...X...x...'],snare:['....X.......X.x.'],hat:['X.x.X.x.X.x.X.x.'],ride:true,roll:'........X.X.X.XX'},
 'rock-shuffle':{label:'Rock/blues · shuffle',meter:4,bass:33,chord:27,swing:.667,blues:true,
  line:['R-..T-..F-..S-..','R-..R-T-F-..W-A-'],fill:'R-R-T-T-S-S-W-A-',
  comp:['D-d-D-d-D-d-D-d-'],
  kick:['X...x...X...x.x.'],snare:[BACK],hat:['X.x.X.x.X.x.X.x.'],roll:'........x.x.X.XX'},
 'country-train':{label:'Country/americana · train beat',meter:4,bass:32,chord:25,
  line:['R---L---R---R-A-','R---L---R---W-A-'],fill:'R---T---F---W-A-',
  comp:['..D-..Du..D-..Du'],
  kick:['X.......X.......'],snare:['ooXoooXoooXoooXo'],hat:['................'],roll:'oooXoooXooXoXXXX'},
 'soul':{label:'Soul · Motown',meter:4,bass:33,chord:27,
  line:['R---R-gRT-F-S-F-','R---R-gRO-S-F-A-'],fill:'R---T-F-S-F-W-A-',
  comp:['....D.......D...','....D.......D.u.'],
  kick:['X.....x.X.....x.'],snare:['X...X...X...X...'],hat:[FOUR],tambourine:'....x.......x...',roll:'........x.xxX.XX'},
 'funk':{label:'Funk',meter:4,bass:33,chord:27,blues:true,
  line:['R-.g..R.gO.gB-R.','R-.g..R.gB.g.OA.'],fill:'R-.gR.O.gB.gW-A-',
  comp:['xxDxxxuxxxDxxDxx'],
  kick:['X.....x...x..x..','X.....x...x.....'],snare:['....X..o.o..X..o'],hat:[SIX],roll:'....X..oX.xxX.XX'},
 // The first beat is left open, and everything falls on the third. A song that is
 // written at half that speed (up to 100) has the same bar in half the space.
 'reggae':{label:'Reggae · one drop',meter:4,bass:33,chord:27,stab:true,rim:true,
  line:['....R---R---T---','F---....R---R-A-'],fill:'....R---T---F-A-',
  comp:['....D.......D...'],
  kick:['........X.......'],snare:['........X.......'],hat:['X.x.X.x.X.x.X.x.'],roll:'........X...x.xX',
  slow:{line:['..R-R-T-..F-R-..','..R-R-T-F---R-A-'],fill:'..R-T-F-..R-W-A-',comp:['..D...D...D...D.'],kick:['....X.......X...'],snare:['....X.......X...'],hat:['x.X.x.X.x.X.x.Xo'],roll:'........x.xxX.xX'}},
 'reggae-steppers':{label:'Reggae · steppers (stortromme på alle slag)',meter:4,bass:33,chord:27,stab:true,rim:true,
  line:['R---R---T---F---','R---....R---T-A-'],fill:'R---T---F---W-A-',
  comp:['....D.......D...'],
  kick:['X...X...X...X...'],snare:['........X.......'],hat:['X.x.X.x.X.x.X.x.'],roll:'........X...x.xX',
  slow:{line:['R-R-..T-F-R-....','R-R-..T-R-..T-A-'],fill:'R-R-T-F-..R-W-A-',comp:['..D...D...D...D.'],kick:['X.X.X.X.X.X.X.X.'],snare:['....X.......X...'],hat:['x.X.x.X.x.X.x.Xo'],roll:'........x.xxX.xX'}},
 'latin-pop':{label:'Latin-pop',meter:4,bass:33,chord:24,
  line:['R-....F---R-O-..','R-....F---R-W-A-'],fill:'R-....T---F-W-A-',
  comp:['D--uD-uD-uD-D-u-'],
  kick:['X.....x.X.....x.'],snare:['...x..x....x..x.'],rim:true,hat:['xoxoxoxoxoxoxoxo'],shaker:true,roll:'........x..xx.xx'},
 'pop-waltz':{label:'Popvals 3/4',meter:3,bass:33,chord:0,
  line:['R-------....','R-------W-A-'],fill:'R---T---W-A-',
  comp:['D---d---d---','D---d---d-u-'],
  kick:['X...........','X.........x.'],snare:['........x...'],hat:['x.x.x.x.x.x.'],roll:'........x.xX'},
 'ballad-68':{label:'Ballade 6/8 og 12/8',meter:6,bass:33,chord:0,
  line:['R---------R-','R-----T-W-A-'],fill:'R-----F-W-A-',
  comp:['1-2-3-4-3-2-'],
  kick:['X...........','X.........x.'],snare:['......X.....'],hat:['x.x.x.x.x.x.'],roll:'......X.xxXX'}
};
// The same feel around a camp fire: cajon, egg shaker, steel-string guitar and
// double bass. What is not told is taken from the style it comes from.
function acoustic(from,label,more){return Object.assign({},styles[from],{label:label,kit:'cajon',bass:32,chord:25,power:false},more||{});}
Object.assign(styles,{
 'ak-pop':acoustic('pop-8','Akustisk pop · cajon og rytmeæg',{
  line:['R-----R-R-------','R-----R-R---W-A-'],fill:'R-----R-T---W-A-',
  comp:['D---D-u-.uD-D-u-'],kick:['X.....x.X.......','X.....x.X.x.....'],snare:['....X..o....X.o.'],hat:['x.X.x.X.x.X.x.X.']}),
 'ak-16':acoustic('pop-16','Akustisk pop · sekstendedele',{
  line:['R-----R-..R-R-..','R-----R-..R-W-A-'],fill:'R-----R-T---W-A-',
  comp:['D-duD-dud-duD-du'],kick:['X..x....x.x.....'],snare:['....X..o.o..X..o'],hat:['xoXoxoXoxoXoxoXo']}),
 'ak-ballad':acoustic('pop-ballad','Akustisk ballade · cajon og rytmeæg',{
  comp:['1-3-4-3-5-3-4-3-'],rim:false,kick:['X.......x.......','X.....o.x.......'],snare:['....x.......x..o'],hat:['o.x.o.x.o.x.o.x.']}),
 'ak-rock':acoustic('rock-8','Akustisk rock · cajon og rytmeæg',{
  line:['R-R-R-R-R-R-R-R-','R-R-R-R-R-R-W-A-'],comp:['D-D-DuD-D-D-DuDu'],kick:['X.....x.X.x.....'],snare:['....X..o.o..X.o.'],hat:['X.x.X.x.X.x.X.x.']}),
 'ak-half':acoustic('rock-half','Akustisk half-time · cajon og rytmeæg',{comp:['D---..duD---..du'],kick:['X.....x...x.....'],snare:['....o..oX....o..'],hat:['x.o.x.o.x.o.x.o.']}),
 'ak-shuffle':acoustic('rock-shuffle','Akustisk shuffle · cajon og rytmeæg',{comp:['D---D-u-D---D-u-'],snare:['....X.o.....X.o.'],hat:['x.o.x.o.x.o.x.o.']}),
 'ak-folk':acoustic('country-train','Akustisk folk · tamburin og rytmeæg',{
  line:['R-------T---R-..','R-------F---W-A-'],fill:'R---T---F---W-A-',
  comp:['D---D-u-..u-D-u-'],kick:['X.......X.......'],snare:['....o.......o...'],hat:['x.o.x.o.x.o.x.o.'],tambourine:'....X.......X...',roll:'............x.x.'}),
 'ak-soul':acoustic('soul','Akustisk soul · cajon og rytmeæg',{snare:['....X..o....X..o'],comp:['..d-D-xu..d-D-xu'],hat:['x.x.x.x.x.x.x.x.']}),
 'ak-reggae':acoustic('reggae','Akustisk reggae · cajon og rytmeæg',{rim:false,comp:['....D-..x...D-..'],snare:['....o...X...o...'],hat:['X.x.X.x.X.x.X.x.'],
  slow:Object.assign({},styles.reggae.slow,{comp:['x.D.x.D.x.D.x.D.','x.D.x.D.x.D.x.Du'],snare:['..o.X.o...o.X.oo'],hat:['x.X.x.X.x.X.x.X.']})}),
 'ak-latin':acoustic('latin-pop','Akustisk latin · cajon og rytmeæg',{rim:false,snare:['...o..X....o..Xo']}),
 'ak-waltz':acoustic('pop-waltz','Akustisk vals 3/4 · cajon og rytmeæg',{comp:['D---D-u-D-u-'],kick:['X...........'],snare:['....x...x.o.'],hat:['x.o.x.o.x.o.']}),
 'ak-68':acoustic('ballad-68','Akustisk 6/8 og 12/8 · cajon og rytmeæg',{comp:['D---d-D---du','D---d-D-d-du'],snare:['......X...o.'],hat:['x.o.o.x.o.o.']})
});
// Small slips in the notation above are easier to find here than by ear.
Object.keys(styles).forEach(function(key){
 var s=styles[key],size=s.meter===4?16:12;
 ['line','comp','kick','snare','hat'].forEach(function(k){s[k]=s[k].map(function(row){if(row.length!==size)throw Error(key+' '+k+': '+row.length);return row;});});
 ['fill','roll','tambourine'].forEach(function(k){if(s[k]&&s[k].length!==size)throw Error(key+' '+k+': '+s[k].length);});
 if(s.slow)Object.keys(s.slow).forEach(function(k){[].concat(s.slow[k]).forEach(function(row){if(row.length!==size)throw Error(key+' slow '+k+': '+row.length);});});
});
// Crotchets a minute, as Q: tells.
function tempo(source){var m=/^Q:\s*(?:"[^"]*"\s*)?(?:(\d+)\/(\d+)\s*=\s*)?(\d+)/m.exec(String(source||''));return m?Number(m[3])*(m[1]?Number(m[1])/Number(m[2])*4:1):120;}
exports.styles=styles;
exports.is=function(name){return Object.prototype.hasOwnProperty.call(styles,name);};
// What the mixer keeps for a style.
exports.presets=function(){var out={};Object.keys(styles).forEach(function(k){var s=styles[k];out[k]={label:s.label,bass:'groove',chords:'groove',drums:'groove',bassInstrument:s.bass,chordInstrument:s.chord};});return out;};
// Bars of four may be mixed with a shorter bar: a song often has half a bar more.
function fits(style,meters){
 if(style.meter===4)return meters.every(function(m){return m.den===4&&m.num>=2&&m.num<=6||m.den===2&&m.num===2;})&&meters.some(function(m){return m.num===4||m.num===2;});
 if(style.meter===3)return meters.every(function(m){return m.den===4&&m.num===3;});
 return meters.every(function(m){return m.den===8&&(m.num===6||m.num===12);});
}
exports.compatible=function(profile){return profile&&profile.parsed.length&&profile.parsed.every(Boolean)?Object.keys(styles).filter(function(k){return fits(styles[k],profile.parsed);}):[];};
// The style that the words of the tune ask for, or null.
exports.infer=function(words,profile){
 words=String(words||'').toLowerCase();var soft=/akust|acoustic|unplugged|cajon|cajón|singer/.test(words),name=null,allowed=exports.compatible(profile);
 [[/stepper/,'reggae-steppers'],[/reggae|one.?drop|rocksteady/,'reggae'],[/shuffle/,'rock-shuffle'],[/half[ -]?time/,'rock-half'],[/rock.?n.?.?roll|boogie/,'rock-roll'],[/funk/,'funk'],[/motown|soul/,'soul'],[/disco/,'pop-disco'],[/country|americana|bluegrass/,'country-train'],[/latin/,'latin-pop'],[/pop.?ballad/,'pop-ballad'],[/\brock/,'rock-8'],[/folk.?(?:rock|pop)|singer/,'ak-folk'],[/\bpop\b/,'pop-8']].some(function(x){if(x[0].test(words)){name=x[1];return true;}return false;});
 if(soft)name={reggae:'ak-reggae','reggae-steppers':'ak-reggae','rock-shuffle':'ak-shuffle','rock-half':'ak-half',soul:'ak-soul','latin-pop':'ak-latin','pop-ballad':'ak-ballad','rock-8':'ak-rock','country-train':'ak-folk','ak-folk':'ak-folk'}[name]||'ak-pop';
 if(name&&allowed.indexOf(name)<0){name=soft?'ak-':'';name=allowed.indexOf(name+(soft?'waltz':'pop-waltz'))>=0?name+(soft?'waltz':'pop-waltz'):allowed.indexOf(soft?'ak-68':'ballad-68')>=0?soft?'ak-68':'ballad-68':null;}
 return name;
};

// ---- Harmony ----
var PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
function pc(letter,acc){return (PC[letter.toUpperCase()]+(acc==='#'||acc==='♯'?1:acc==='b'||acc==='♭'?-1:0)+12)%12;}
var chord=exports.chord=function(name){
 name=String(name||'').trim();if(/^(?:N\.?\s*C\.?|no\s*chord|tacet|break)$/i.test(name))return {silent:true};
 var m=/^\(?([A-Ha-h])([#b♯♭]?)([^\/]*)(?:\/([A-Ha-h])([#b♯♭]?))?/.exec(name);if(!m)return null;
 var root=pc(m[1],m[2]),t=m[3].replace(/\)$/,''),minor=/^(?:m(?!aj)|min|-)/.test(t),dim=/dim|°|ø|m7b5/.test(t),aug=/aug|^\+/.test(t),sus4=/sus(?!2)/.test(t),sus2=/sus2/.test(t);
 var third=sus4?5:sus2?2:minor||dim?3:4,fifth=dim?6:aug?8:7,seventh=/maj7|maj9|ma7|M7|Δ|△/.test(t)?11:/dim7|°7/.test(t)?9:/7|9|11|13/.test(t)&&!/add/.test(t)?10:null;
 return {root:root,bass:m[4]?pc(m[4],m[5]):root,minor:minor||dim,sus:sus4||sus2,third:third,fifth:fifth,seventh:seventh,sixth:/6/.test(t)?9:null,pcs:[0,third,fifth].concat(seventh===null?/6/.test(t)?[9]:[]:[seventh]).map(function(x){return (root+x)%12;})};
};
var MAJOR=[0,2,4,5,7,9,11],SHARPS={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7},MODES={m:-3,min:-3,aeo:-3,dor:-2,mix:-1,phr:-4,lyd:1,loc:-5,maj:0,ion:0};
// The seven notes of the key.
var scale=exports.scale=function(source){
 var m=/^K:\s*([A-G])([#b]?)\s*([A-Za-z]*)/m.exec(String(source||''));if(!m)return MAJOR.slice();
 var mode=m[3].toLowerCase(),shift=mode==='m'?-3:MODES[mode.slice(0,3)]||0,sharps=(SHARPS[m[1]+m[2]]||0)+shift,tonic=((sharps*7)%12+12)%12;
 return MAJOR.map(function(x){return (x+tonic)%12;});
};
function near(p,target,low,high){var best=null;for(var n=low;n<=high;n++)if(n%12===p){var cost=Math.abs(n-target);if(best===null||cost<best.cost)best={n:n,cost:cost};}return best?best.n:low+(p-low%12+12)%12;}
// A step towards the next root, from the side the bass comes from. Within the
// key when there is a note for it, otherwise by a semitone.
var approach=exports.approach=function(from,to,keyNotes,far){
 var side=from===to?-1:from<to?-1:1,near1=to+side,near2=to+2*side,inKey=function(n){return keyNotes.indexOf((n%12+12)%12)>=0;};
 var one=inKey(near1)?near1:inKey(near2)?near2:near1;if(!far)return one;
 var next=one+side;if(!inKey(next))next+=side;if(!inKey(next))next-=side;return next;
};
function randomFor(text){var h=2166136261;for(var i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return function(){h+=0x6D2B79F5;var n=Math.imul(h^(h>>>15),1|h);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};}
// The columns of a pattern that a bar uses: 2/4 takes the first and last beat,
// so that the backbeat and the lead into the next bar are still there.
exports.columns=columns;
function columns(style,meter){
 var out=[],b,q;
 if(style.meter===6){for(b=0;b<meter.num*2;b++)out.push(b%12);return out;}
 var beats=meter.den===2?4:meter.num,all=style.meter;
 for(b=0;b<beats;b++){var from=b===beats-1?all-1:Math.min(b,all-1)%(all===4&&b>2?2:all);if(beats>all&&b>=all-1&&b<beats-1)from=b%2?1:2;for(q=0;q<4;q++)out.push(from*4+q);}
 return out;
}

// ---- The band ----
// timeline: {bars:[{index,start,end,duration,meter}],chords:[{name,start}]} in
// whole notes, repeats unfolded. form: {sections:[{start,end,id}]}.
exports.generate=function(name,timeline,form,c,source){
 var s=styles[name],out={bass:[],chords:[],drums:[]};if(!s||!c.enabled)return out;
 if(s.slow&&tempo(source)<=100)s=Object.assign({},s,s.slow);
 var harmony=timeline.chords||[],bars=timeline.bars||[],keyNotes=scale(source),random=randomFor(String(source)+'|'+name+'|'+(c.seed||1)),variation=Math.max(0,Math.min(100,c.variation===undefined?35:Number(c.variation)||0));
 var cajon=c.drums==='groove-cajon'||c.drums!=='groove-kit'&&s.kit==='cajon',spot=0;
 function symbolAt(when){while(spot+1<harmony.length&&harmony[spot+1].start<=when+EPS)spot++;while(spot>0&&harmony[spot].start>when+EPS)spot--;return harmony[spot]&&harmony[spot].start<=when+EPS?harmony[spot]:null;}
 function chordAt(when){var h=symbolAt(when);return h?chord(h.name):null;}
 var last=38,voicing=null;
 bars.forEach(function(bar,index){
  var m=bar.meter,unit=1/16,cols=columns(s,m),nominal=m.num/m.den,pickup=index===0&&bar.duration<nominal-EPS?nominal-bar.duration:0;
  var section=form&&form.sections&&form.sections.find(function(x){return bar.index>=x.start&&bar.index<x.end;}),place=bar.index-(section?section.start:0),left=(section?section.end:bars.length)-bar.index;
  var close=!pickup&&index<bars.length-1&&(left===1||place%8===7),phrase=!pickup&&index<bars.length-1&&(close||place%4===3),turn=place%2;
  function swing(t){if(!s.swing)return t;var beat=Math.floor(t/4)*4,p=(t-beat)/4;return beat+4*(p<.5?p*2*s.swing:s.swing+(p-.5)*2*(1-s.swing));}
  function time(t){var x=swing(t)*unit-pickup;return x<-EPS||x>=bar.duration-EPS?null:bar.start+Math.max(0,x);}
  function row(list){return list[turn%list.length];}
  function put(target,t,pitch,volume,ticks,more){
   var start=time(t);if(start===null||!Number.isFinite(pitch))return;var end=Math.min(bar.end,time(t+ticks)===null?bar.end:time(t+ticks));
   var note=Object.assign({cmd:'note',start:start,pitch:Math.round(pitch),duration:Math.max(.012,end-start),gap:0,volume:Math.max(1,Math.min(127,Math.round(volume)))},more||{});
   if(note.shift){note.start=Math.min(end-.01,note.start+note.shift);note.duration=Math.max(.01,end-note.start);}delete note.shift;target.push(note);return note;
  }
  // A new chord inside the bar is played, also where the pattern rests.
  var news={};harmony.forEach(function(h){if(h.start>bar.start+EPS&&h.start<bar.end-EPS)news[Math.round((h.start-bar.start+pickup)/unit)]=true;});

  // ---- bass
  if(c.bass==='groove'&&c.bassVolume>0){
   var pattern=(phrase&&variation>0&&s.fill?s.fill:row(s.line)),line=cols.map(function(x){return pattern[x];}),fresh=true,now=null,t,held;
   var following=chordAt(bar.end+EPS*4)||null;
   for(t=0;t<line.length;t++){
    var when=time(t);if(when===null)continue;var h=chordAt(when),mark=line[t];
    if(!h||h.silent){now=null;fresh=true;continue;}
    var changed=!now||now.root!==h.root||now.bass!==h.bass;if(changed){now=h;fresh=true;}
    if(news[t]&&!/[A-Za-z]/.test(mark))mark='R';
    if(!/[A-Za-z]/.test(mark))continue;
    for(held=1;t+held<line.length&&line[t+held]==='-'&&!news[t+held];)held++;
    var root=near(h.bass,last*.6+36*.4,28,43),pitch=root,soft=.9,slash=h.bass!==h.root;
    if(mark==='g'){put(out.bass,t,last,c.bassVolume*.34,.6);continue;}
    if(fresh||mark==='R'){soft=fresh||t%8===0?1:.88;}
    else if(mark==='A'||mark==='W'){
     // Where does the bass go? To the next chord, wherever that comes.
     var goal=following;for(var z=t+1;z<=t+4&&z<line.length;z++)if(news[z]){var x=chordAt(time(z)+EPS);if(x&&!x.silent)goal=x;break;}
     if(goal&&!goal.silent&&(goal.bass!==h.bass)){pitch=approach(last,near(goal.bass,last*.6+36*.4,28,43),keyNotes,mark==='W');soft=.84;}
     // The same chord goes on: stay, and let the octave answer now and then.
     else pitch=mark==='A'&&phrase?root+12:root;
    }else if(slash)pitch=mark==='O'?root+12:root;
    else pitch=root+({O:12,T:h.third,F:h.fifth,L:root+h.fifth-12>=28?h.fifth-12:h.fifth,S:h.minor?10:9,B:h.seventh!==null?h.seventh:s.blues||h.minor?10:9}[mark]||0);
    while(pitch>52)pitch-=12;while(pitch<28)pitch+=12;
    put(out.bass,t,pitch,c.bassVolume*soft*(.97+random()*.05),held*(line[t+1]==='.'?.8:.96));last=pitch;fresh=false;
   }
  }
  // ---- chords
  if(c.chords==='groove'&&c.chordVolume>0){
   var comp=cols.map(function(x){return row(s.comp)[x];}),rung=null,q,hold;
   for(q=0;q<comp.length;q++){
    var moment=time(q);if(moment===null)continue;var ch=chordAt(moment),stroke=comp[q];if(!ch||ch.silent){rung=null;continue;}
    var fresh2=!rung||rung.pcs.join()!==ch.pcs.join();
    if((news[q]||q===0)&&fresh2&&!/[A-Za-z1-9]/.test(stroke)&&!s.stab)stroke='d';
    if(!/[A-Za-z1-9]/.test(stroke))continue;rung=ch;
    for(hold=1;q+hold<comp.length&&comp[q+hold]==='-'&&!news[q+hold];)hold++;
    var voices=s.power?power(ch):voicing=voice(ch,voicing,guitar(c.chordInstrument));
    if(/[1-9]/.test(stroke)){var one=voices[(Number(stroke)-1)%voices.length];put(out.chords,q,one,c.chordVolume*(stroke==='1'?.92:.72),Math.min(8,hold+4));continue;}
    var level={D:.86,d:.62,U:.74,u:.5,x:.24}[stroke],up=/[Uu]/.test(stroke),list=up||stroke==='x'?voices.slice(-3):voices,length=stroke==='x'?.5:s.stab?1.4:hold*.97,spread=guitar(c.chordInstrument)?.0022:0;
    (up?list.slice().reverse():list).forEach(function(p,i){put(out.chords,q,p,c.chordVolume*level*(.95+random()*.08),length,{shift:i*spread});});
   }
  }
  // ---- drums
  if(/^groove/.test(c.drums)&&c.drumVolume>0){
   var roll=close&&variation>0&&s.roll,from=roll?roll.search(/[^.]/):99;
   var hit=function(col,t,pitch,strength,sound,ticks){var note=put(out.drums,t,pitch,c.drumVolume*strength*(.94+random()*.1),ticks||1,{instrument:128});if(note&&sound)note.huwabcSound=sound;};
   var force={X:1,x:.78,o:.4};
   cols.forEach(function(col,t){
    // The fill stands on the last beats, whatever the length of the bar.
    var filling=col>=from,k=filling?0:force[row(s.kick)[col]],n=filling?force[roll[col]]:force[row(s.snare)[col]],h=force[row(s.hat)[col]],tb=s.tambourine&&force[s.tambourine[col]];
    if(cajon){
     if(k)hit(col,t,35,k*.98,'cajon-bass',2);
     if(n)hit(col,t,n<.5?62:filling&&col%4===0&&n>.9?35:37,n*(n<.5?.8:.92),n<.5?'cajon-tap':filling&&col%4===0&&n>.9?'cajon-bass':'cajon-slap',1);
     else if(!k&&variation>45&&col%4===3&&random()*100<variation*.4)hit(col,t,62,.2,'cajon-tap',1);
     if(h)hit(col,t,70,h*.5,h>.7?'egg-long':'egg',1);
     if(tb)hit(col,t,54,tb*.42,null,1);
     return;
    }
    if(k)hit(col,t,36,k*.95,null,1);
    if(n)hit(col,t,filling?[47,45,43,38][Math.min(3,Math.max(0,Math.floor((col-from)/2)))]:s.rim?37:38,n*(s.rim?.62:.88),null,1);
    if(h&&!filling)hit(col,t,s.shaker?70:s.ride?51:s.open&&h>.9?46:42,h*(s.shaker?.42:s.open&&h>.9?.42:.5),null,1);
    if(tb)hit(col,t,54,tb*.42,null,1);
   });
   if(!cajon&&place===0&&index>0&&section&&form.sections.length>1&&!s.rim)hit(0,0,49,.55,null,4);
  }
 });
 return out;
};
function guitar(program){return program>=24&&program<=31||program===105;}
// Root and fifth and octave, low on the neck: distortion turns thirds to mud.
function power(ch){var root=near(ch.root,45,40,51);return [root,root+(ch.fifth||7),root+12];}
// Close to the chord before, so that the inner voices move as little as they can.
function voice(ch,before,strum){
 var want=ch.pcs.slice(),best=null,center=strum?60:62;
 for(var low=52;low<=66;low++){
  if(want.indexOf(low%12)<0)continue;var notes=[low],n=low+1;while(notes.length<Math.max(3,want.length)&&n<low+13){if(want.indexOf(n%12)>=0)notes.push(n);n++;}
  if(strum)while(notes.length<5&&n<76){if(want.indexOf(n%12)>=0)notes.push(n);n++;}
  var cost=Math.abs(notes[0]+notes[notes.length-1]-2*center)*.35;if(before)notes.forEach(function(x){cost+=Math.min.apply(null,before.map(function(y){return Math.abs(x-y);}));});
  if(!best||cost<best.cost)best={notes:notes,cost:cost};
 }
 return best.notes;
}
})();
