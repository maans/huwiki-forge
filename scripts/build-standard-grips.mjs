// Writes plugins/abc/src/standard-grips.js: the grips players normally use.
// node scripts/build-standard-grips.mjs /path/to/chords-db
//
// Guitar and ukulele come from chords-db by David Rubert (MIT), commit
// df06fa7b425cf5fd29485ff6591236b3557e3fac. Mandolin and 5-string banjo are the
// common first-position and movable shapes, listed below. A tenor banjo in CGDA
// uses the mandolin's shapes a fifth lower, and a charango the ukulele's with its
// fifth course fretted like the third. Every grip is checked note by note.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=new URL('../plugins/abc/',import.meta.url),db=process.argv[2];if(!db)throw Error('Give the folder of chords-db');
const module={};new Function('exports','require',await readFile(new URL('src/chord-grips.js',root),'utf8'))(module,name=>name.endsWith('standard-grips.js')?{find:()=>[]}:{});
const {parse,profiles}=module,NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'],pc=n=>(n%12+12)%12;
export const key=h=>h.root+':'+h.pcs.reduce((m,p)=>m|1<<pc(p-h.root),0).toString(36)+(h.slash&&h.bass!==h.root?':'+h.bass:'');
const code=f=>f.map(n=>n<0?'x':n.toString(36)).join('');
// A barre is one finger. Four fingers are all there are.
export function fingers(frets){const p=frets.filter(f=>f>0);if(!p.length)return 0;const lo=Math.min(...p),at=frets.map((f,i)=>f===lo?i:-1).filter(i=>i>=0);
 return p.length-(at.length>1&&frets.slice(at[0],at.at(-1)+1).every(f=>f>=lo)?at.length-1:0);}
const out={},left=[];
function add(id,name,frets,hand,most=4){
 const h=parse(name);if(!h)return false;const tune=profiles[id].tuning,notes=frets.map((f,i)=>f<0?null:tune[i]+f).filter(n=>n!==null),pos=frets.filter(f=>f>0);
 if(frets.length!==tune.length||pos.length&&Math.max(...pos)>4&&Math.max(...pos)-Math.min(...pos)>(id==='mandolin'?5:3)||Math.max(...frets)>14||fingers(frets)>4)return false;
 if(notes.some(n=>!h.pcs.includes(pc(n))&&pc(n)!==h.bass))return false;
 if(h.slash&&h.bass!==h.root&&pc(Math.min(...notes))!==h.bass)return false;
 // The third and the seventh make the chord. Only D7 on the banjo is so common
 // without its third that it is kept.
 const lost=h.essential.filter(p=>p!==h.root&&!notes.some(n=>pc(n)===p));if(lost.length&&!(id==='banjo'&&name==='D7'&&code(frets)==='x0210'))return false;
 const k=key(h),all=(out[id]??={})[k]??=[],text=code(frets)+(hand&&hand.some(Boolean)?'/'+hand.join(''):'');
 if(all.length<most&&!all.some(x=>x.split('/')[0]===code(frets)))all.push(text);return true;
}
// First what a player would say, where the database begins with something else.
const FIRST={guitar:{C:'x32010/032010',D:'xx0232/000132',E:'022100/023100',F:'133211/134211',G:'320003/210003',A:'x02220/001230',B:'x24442/012341',Bb:'x13331/012341',Eb:'x68886/012341','F#':'244322/134211',Ab:'466544/134211','C#':'x46664/012341',
 Cm:'x35543/013421','C#m':'x46654/013421',Dm:'xx0231/000231',Ebm:'x68876/013421',Em:'022000/023000',Fm:'133111/134111','F#m':'244222/134111',Gm:'355333/134111',Abm:'466444/134111',Am:'x02210/002310',Bbm:'x13321/013421',Bm:'x24432/013421',
 C7:'x32310/032410','C#7':'x4342x/032410',D7:'xx0212/000213',Eb7:'x6564x/032410',E7:'020100/020100',F7:'131211/131211','F#7':'242322/131211',G7:'320001/320001',Ab7:'464544/131211',A7:'x02020/002030',Bb7:'x13131/013141',B7:'x21202/021304',
 Cm7:'x35343/013121','C#m7':'x46454/013121',Dm7:'xx0211/000211',Ebm7:'x68676/013121',Em7:'022030/023040',Fm7:'131111/131111','F#m7':'242222/131111',Gm7:'353333/131111',Abm7:'464444/131111',Am7:'x02010/002010',Bbm7:'x13121/013121',Bm7:'x24232/013121',
 Cmaj7:'x32000/032000',Dmaj7:'xx0222/000111',Emaj7:'021100/031200',Fmaj7:'xx3210/003210',Gmaj7:'320002/210003',Amaj7:'x02120/002130'}};
for(const [id,list] of Object.entries(FIRST))for(const [name,shape] of Object.entries(list)){const [f,h]=shape.split('/');assert.ok(add(id,name,[...f].map(c=>c==='x'?-1:parseInt(c,36)),[...h].map(Number)),id+' '+name);}
for(const id of ['guitar','ukulele']){
 const data=JSON.parse(await readFile(join(db,'lib',id+'.json'),'utf8'));
 for(const group of Object.values(data.chords))for(const chord of group){
  const suffix={major:'',minor:'m',69:'6add9',sus:'sus4'}[chord.suffix]??chord.suffix,name=chord.key+suffix;if(!parse(name))continue;
  for(const p of chord.positions)add(id,name,p.frets.map(f=>f>0?f+p.baseFret-1:f),p.fingers);
 }
}
out.ukuleleLow=out.ukulele;
const MANDOLIN={
 '':'0230 1341 2002 0113 1220 2331,5301 3442,6412 0023,7523 1134 2245,2240,9745 3011 4122',
 m:'0133 1244 2001 3112 0220 1331 2442 0013 1124 2230,2235 3341 4022',
 7:'3230 4341 2032 3143 1020 2101 3212 0021 1132 2243 1011 2122',
 m7:'3133 4244 2031 3142 0020 1131 2242 0011 1122 2233 3344 2022',
 maj7:'4233 5344 2042 - 1120 5300 3342 0022 1133 2244 2011 3122',
 6:'2233 3344 2022 3133 4244 2031 3142 0020 1131 2242 0011 1122',
 dim7:'2132 3243 1021 2132 3243 1021 2132 3243 1021 2132 3243 1021',
 dim:'x132 x243 x354 x465 0210 1321 2432 3543 4654 213x 324x 4021',
 aug:'1230 2341 3012 0123 1230 2341 3012 0123 1230 2341 3012 0123'};
// The short fifth string rings open, and is left out when its G does not belong.
const BANJO={
 '':'2012 3123 0234 5345 2102 3213 4324 0000 1111 2222 3333 4444',
 m:'1011 2122 0233 1344 2002 3113 4224 0330 1101 2212 3323 4434',
 7:'2312 3423 0210,0214 5645 0102 3211 4322 0003 1114 2022,2225 3336 1201',
 m7:'1311 2422 0213 1324 2000 3111 4222 3335 4446 5557 6668 4200',
 maj7:'2412 3523 0224 5745 2142 3212 4323 0004 6545 7656 8767 9878',
 dim7:'1214 2325 0103 1214 2325 0103 1214 2325 0103 1214 2325 0103'};
const table=(rows,use)=>{for(const [q,row] of Object.entries(rows))row.split(' ').forEach((cell,r)=>cell.split(',').forEach(f=>{if(f!=='-')use(r,q,[...f].map(c=>c==='x'?-1:parseInt(c,36)));}));};
const name=(r,q)=>NAMES[pc(r)]+q;
table(MANDOLIN,(r,q,f)=>{if(!add('mandolin',name(r,q),f))left.push('mandolin '+name(r,q)+' '+code(f));if(!add('tenorCGDA',name(r+5,q),f)&&!/7523|5301|6412|9745/.test(code(f)))left.push('tenor '+name(r+5,q)+' '+code(f));});
table(BANJO,(r,q,f)=>{if(!add('banjo',name(r,q),[parse(name(r,q)).pcs.includes(7)?0:-1,...f]))left.push('banjo '+name(r,q)+' '+code(f));});
for(const [k,shapes] of Object.entries(out.ukulele)){
 const [r,mask]=k.split(':'),all=[];for(const s of shapes){const f=[...s.split('/')[0]].map(c=>c==='x'?-1:parseInt(c,36)),g=[...f,f[2]];if(fingers(g)<=4&&f.every(n=>n>=0))all.push(code(g));}
 if(all.length)(out.charango??={})[k]=all.slice(0,3);
}
if(left.length)throw Error('Not real grips:\n'+left.join('\n'));
const text=`/*\\
title: $:/plugins/huwiki/abc/standard-grips.js
type: application/javascript
module-type: library
\\*/
(function(){
'use strict';
// Made by scripts/build-standard-grips.mjs. Do not edit by hand.
// Guitar and ukulele: chords-db, https://github.com/tombatossals/chords-db
// The MIT License (MIT). Copyright (c) 2016 David Rubert. Permission is hereby
// granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files, to deal in the Software without restriction,
// subject to including this notice. The software is provided "as is", without
// warranty of any kind.
// root:notes(:bass) -> frets/fingers. x is a string that is not played.
var DATA=${JSON.stringify(out,(k,v)=>k==='ukuleleLow'?undefined:v)};
function key(h){return h.root+':'+h.pcs.reduce(function(m,p){return m|1<<((p-h.root+12)%12);},0).toString(36)+(h.slash&&h.bass!==h.root?':'+h.bass:'');}
// The usual grips for a chord, the most common first.
exports.find=function(instrument,h,tuning){
 var list=h&&(DATA[instrument==='ukuleleLow'?'ukulele':instrument]||{})[key(h)]||[];
 return list.map(function(text){
  var part=text.split('/'),frets=part[0].split('').map(function(c){return c==='x'?-1:parseInt(c,36);}),hi=Math.max.apply(null,frets);
  var pitches=frets.map(function(f,i){return f<0?null:tuning[i]+f;}).filter(function(n){return n!==null;});
  if(h.slash&&Math.min.apply(null,pitches)%12!==h.bass)return null;
  return {frets:frets,fingers:part[1]?part[1].split(''):[],pitches:pitches,base:hi>4?Math.min(hi-3,Math.min.apply(null,frets.filter(function(f){return f>0;}))):1,standard:true,missing:h.pcs.filter(function(p){return !pitches.some(function(n){return n%12===p;});})};
 }).filter(Boolean);
};
})();
`;
await writeFile(new URL('src/standard-grips.js',root),text);
console.log(Object.entries(out).map(([id,l])=>id+' '+Object.keys(l).length+' chords, '+Object.values(l).flat().length+' grips').join('; '),text.length+' bytes');
