// Makes the synthetic practice recordings and their exact bar times.
// node scripts/make-audiosuite-examples.mjs [transcribeabc-examples|transcribeabc-ai]   (needs ffmpeg)
// The tunes are a traditional round and two exercises written for Forge. No
// recordings, samples or voices of real people are used.
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {abcModules} from './lib/abc-modules.mjs';
const root=new URL('../plugins/'+(['transcribeabc-examples','transcribeabc-ai'].includes(process.argv[2])?process.argv[2]:'audiosuite-examples')+'/src/',import.meta.url),RATE=44100;
const load=await abcModules(),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const Align=load('$:/plugins/huwiki/audiosuite-abc/align.js');
let seed=1;const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647*2-1;};
// Plucked string (Karplus-Strong) with a softened attack.
function pluck(out,at,seconds,pitch,level){
 const hz=440*2**((pitch-69)/12),period=RATE/hz,size=Math.floor(period-.5),fraction=1-(period-.5-size),ring=new Float32Array(size+1);
 let low=0;for(let i=0;i<=size;i++){low+=.55*(random()-low);ring[i]=low;}
 const length=Math.round(Math.min(seconds+.35,4)*RATE),hold=seconds*RATE;let p=0,old=0;
 for(let i=0;i<length;i++){
  const a=ring[p],b=ring[(p+1)%(size+1)],value=a+(b-a)*fraction,filtered=(value+old)*.5*.9975;old=value;
  ring[p]=filtered;p=(p+1)%(size+1);
  const n=Math.round(at*RATE)+i;if(n<out.length)out[n]+=value*level*(i>hold?Math.exp(-(i-hold)/2500):1);
 }
}
// A sustained reed-like tone. bend is a list of [part of the note, semitones].
function reed(out,at,seconds,pitch,level,bend=[[0,0]],vibrato=0){
 let phase=0;const n0=Math.round(at*RATE),length=Math.round(seconds*RATE);
 for(let i=0;i<length&&n0+i<out.length;i++){
  const t=i/RATE,part=t/seconds,k=bend.findIndex(p=>p[0]>part),a=bend[k<0?bend.length-1:Math.max(0,k-1)],b=bend[k<0?bend.length-1:k];
  const offset=(a===b?a[1]:a[1]+(b[1]-a[1])*(part-a[0])/(b[0]-a[0]))+vibrato*Math.min(1,t/.4)*Math.sin(2*Math.PI*5.2*t);
  phase+=2*Math.PI*440*2**((pitch+offset-69)/12)/RATE;
  let v=0;for(const [h,w] of [[1,1],[2,.55],[3,.42],[4,.2],[5,.14],[6,.07]])v+=w*Math.sin(h*phase);
  out[n0+i]+=v*level*Math.min(1,t/.03)*Math.min(1,(seconds-t)/.05)*(.75+.25*Math.sin(Math.PI*Math.min(1,part)));
 }
}
const list=JSON.parse(await readFile(new URL('tunes.json',root),'utf8')),truth={};
for(const tune of list){
 seed=tune.seed;
 const parsed=ABC.parseOnly(tune.abc)[0],plan=Plan.build(ABC,tune.abc,null),written=Align.form(plan),form=tune.order?Align.played(plan,tune.order):written,notes=tune.order?Align.perform(Align.notes(parsed),written,form):Align.notes(parsed);
 // Tempo is uneven on purpose: [whole-note position, quarter notes a minute].
 const tempo=at=>{const t=tune.tempo;let i=t.findIndex(p=>p[0]>at);if(i<0)return t.at(-1)[1];if(!i)return t[0][1];
  const [a,b]=[t[i-1],t[i]];return a[1]+(b[1]-a[1])*(at-a[0])/(b[0]-a[0]);};
 const total=form.at(-1).start+form.at(-1).length,grid=[tune.lead],step=1/256;
 for(let at=0;at<total+1;at+=step)grid.push(grid.at(-1)+step*4*60/tempo(at));
 const time=at=>{const x=at/step,i=Math.floor(x);return grid[i]+(grid[i+1]-grid[i])*(x-i);};
 const out=new Float32Array(Math.ceil((time(total)+1.2)*RATE));
 if(tune.reed)notes.forEach((n,i)=>reed(out,time(n.start)+.004,(time(n.start+n.duration)-time(n.start))*.94,n.pitch,.3,tune.reed[i]?.bend,tune.reed[i]?.vibrato));
 // The first voice can be sustained above plucked ones: a melody with accompaniment.
 else for(const n of notes)if(tune.lead_reed&&!n.part&&!n.voice)reed(out,time(n.start)+.004,(time(n.start+n.duration)-time(n.start))*.94,n.pitch,tune.lead_reed);
 else pluck(out,time(n.start)+random()*.006,time(n.start+n.duration)-time(n.start),n.pitch,n.pitch<55?.5:.42);
 for(let i=0;i<out.length;i++)out[i]+=random()*.0012;
 const peak=out.reduce((a,b)=>Math.max(a,Math.abs(b)),0),pcm=Buffer.alloc(out.length*2);
 out.forEach((v,i)=>pcm.writeInt16LE(Math.round(v/peak*.8*32767),i*2));
 const dir=await mkdtemp(join(tmpdir(),'forge-examples-'));
 await writeFile(join(dir,'a.raw'),pcm);
 execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-f','s16le','-ar',String(RATE),'-ac','1','-i',join(dir,'a.raw'),'-codec:a','libmp3lame','-b:a','48k','-map_metadata','-1',join(dir,'a.mp3')]);
 if(tune.video){
  // A tiny video that shows the number of the bar being played.
  const texts=form.map((b,i)=>`drawtext=font=DejaVu Sans:text='${b.measure}':fontsize=96:fontcolor=white:x=(w-tw)/2:y=(h-th)/2:enable='between(t,${time(b.start).toFixed(3)},${((i+1<form.length?time(form[i+1].start):out.length/RATE)-.001).toFixed(3)})'`);
  execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=0x1d2f5f:s=320x180:r=25','-f','s16le','-ar',String(RATE),'-ac','1','-i',join(dir,'a.raw'),'-vf',texts.join(','),'-shortest','-c:v','libx264','-crf','34','-preset','veryslow','-g','250','-pix_fmt','yuv420p','-c:a','aac','-b:a','40k','-map_metadata','-1','-movflags','+faststart',join(dir,'a.mp4')]);
  await writeFile(new URL(tune.id+'.mp4',root),await readFile(join(dir,'a.mp4')));
 }else await writeFile(new URL(tune.id+'.mp3',root),await readFile(join(dir,'a.mp3')));
 await rm(dir,{recursive:true});
 truth[tune.id]=form.map((bar,visit)=>({time:Math.round(time(bar.start)*1000)/1000,measure:bar.measure,visit}));
 console.log(tune.id,(out.length/RATE).toFixed(1)+' s',form.length+' bars');
}
await writeFile(new URL('truth.json',root),JSON.stringify(truth,null,1)+'\n');
