// Builds the AudioSuite packages from their sources: node scripts/build-audiosuite.mjs [--check]
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const root=new URL('../plugins/',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const original=await read('audiosuite/src/upstream-plugin.json');
assert.equal(createHash('sha256').update(original).digest('hex'),'6009bd1061a12ddd4d61681213603645519ab7f1fdb77531a16955eef104dc2c','Review upstream before rebuilding');
const base=JSON.parse(original),id=base.title,addon='$:/plugins/huwiki/audiosuite-forge';
assert.equal(id,'$:/plugins/NoteStreams/AudioSuite');
const items=JSON.parse(base.text).tiddlers;
const wave=id+'/js/waveform-editor/';
for(const key of Object.keys(items))if(key.startsWith(id+'/configuration/transcriptions/'))delete items[key];
delete items[wave+'transcription-service.js'];
items[wave+'index.js'].text=items[wave+'index.js'].text.replace(/^exports.TranscriptionService.*$/m,'');
const css=items[id+'/css/waveform-editor.css'];
css.text=css.text.replace(/\.AudioSuite-waveform-editor__transcribe[^{]*\{[^}]*\}/g,'');
const editor=items[wave+'waveform-editor-widget.js'];
editor.text=editor.text
 .replace(/    \/\/ Transcribe[\s\S]*?(?=    var readout)/,'')
 .replace(/.*this\._transcribeBtn\.addEventListener.*$/m,'')
 .replace(/    \/\/ T = transcribe[\s\S]*?(?=    \/\/ Arrow nudge)/,'')
 .replace(' · T transcribe','')
 .replace(/WaveformEditor\.prototype\._getTranscriptionConfig[\s\S]*?(?=WaveformEditor\.prototype\._persistTimes)/,'')
 .replace('   TRANSCRIPTION','   PERSISTENCE')
 .replace(' this._transcribeBtn = null; this._transcribeStatus = null;','')
 .replaceAll(/Math\.round\(Number\(this\.(attr(?:Start|End)Time)\) \|\| 0\)/g,'utils.toMillisPrecision(this.$1)')
 .replaceAll(/utils\.formatTime\(Math\.round\(([^()]+)\)\)/g,'utils.formatTime($1)');
// Safari may give only half of the sound of a film. The same reader as in AudioSuite ABC.
const reader=wave+'film-sound.js',loader=items[wave+'audio-loader.js'];
items[reader]={title:reader,type:'application/javascript','module-type':'library',text:(await read('audiosuite-abc/src/mp4-sound.js')).replace('$:/plugins/huwiki/audiosuite-abc/mp4-sound.js',reader)};
loader.text=loader.text.replace(/            var decodePromise;[\s\S]*?(?=            decodePromise\.then\(function\(decoded\))/,`            var decodePromise = require("${reader}").read(arrayBuffer,function(data) {
                return new Promise(function(res, rej) {
                    var task = audioCtx.decodeAudioData(data, res, rej);
                    if(task && task.catch) task.catch(rej);
                });
            },function(channels,length,rate) { return audioCtx.createBuffer(channels,length,rate); });

`);
assert(loader.text.includes('film-sound.js'),'the whole sound of a film');
const utils=items[id+'/js/audio-utils.js'];
utils.text=utils.text
 .replace('exports.formatTime = function(totalSeconds) {',`exports.toMillisPrecision = function(value) {
    var seconds = Number(value);
    return isFinite(seconds) ? Math.round(Math.max(0, seconds) * 1000) / 1000 : 0;
};
exports.formatTime = function(totalSeconds) {
    var ms = Math.round(exports.toMillisPrecision(totalSeconds) * 1000);
    var fraction = ms % 1000 ? "." + String(ms % 1000).padStart(3, "0") : "";
    totalSeconds = ms / 1000;`)
 .replaceAll('+ pad(seconds);','+ pad(seconds) + fraction;')
 .replace("pointer.charAt(0) === '/'","pointer.charAt(0) === '/' || pointer.indexOf('./') === 0")
 // The field may also name a recording that is kept inside the wiki.
 .replace("if(pf.url) return pf.url;","if(pf.url) return pf.url;\n                if(String(pf.type || '').indexOf('audio/') === 0 && pf.text) return 'data:' + pf.type + ';base64,' + pf.text;");
assert(utils.text.includes("pf.type + ';base64,'"),'the recording inside the wiki is found');
// Avoid logging track addresses, entire tiddlers or capture payloads.
const service=items[id+'/js/audio-service.js'];
service.text=service.text
 .replace("console.log('AudioService: loadTrack', title, src);",'')
 .replace("console.warn('AudioService: no src resolved for', title, 'tiddler fields:', t.fields);","console.warn('AudioService: no source');")
 .replace("audio.crossOrigin = 'anonymous';","if(location.protocol !== 'file:') audio.crossOrigin = 'anonymous';");
const notes=items[id+'/js/audio-notation-widget.js'];
notes.text=notes.text.replace(/console\.(?:log|warn)\('\[AudioSuite\] [^']+', \{ .*? \}\);/g,'');
const player=items[id+'/js/podcast-player-widget.js'];
player.text=player.text.replaceAll('Math.floor(service.getCurrentTime())','utils.toMillisPrecision(service.getCurrentTime())');
items[id+'/readme'].text=items[id+'/readme'].text
 .replace(/!!! Transcription Configuration[\s\S]*?(?=!! Event Bus)/,'')
 .replace('Playback & Transcription','Playback & Notes')
 .replace(/, and transcribe selections.*$/m,'.')
 .replace(/^.*(?:Whisper|Transcribe selected region).*$/gm,'')
 .replace(' and transcription API calls','').replace(' with transcription','');
// Say plainly that this is a changed copy, and whose work it is.
items[id+'/readme'].text="//AudioSuite is made by Thomas E. Tuoti (well-noted). This copy is changed by ~TiddlyWiki Forge: the parts that send sound to an AI service are removed, and times are kept in milliseconds. Please get the original from// [[his own page|https://well-noted.github.io/AudioSuite/]] //and read about it in// [[the forum thread|https://talk.tiddlywiki.org/t/audiosuite-podcast-player-audiobook-mode-waveform-editor-timestamped-note-capture-for-tiddlywiki/15248]]//. Questions about this copy go to Forge.//\n\n"+items[id+'/readme'].text.trimStart();
assert.match(editor.text,/var readout/);
assert.match(editor.text,/utils.toMillisPrecision\(this.attrStartTime\)/);
assert.match(editor.text,/utils.toMillisPrecision\(this.attrEndTime\)/);
assert.doesNotMatch(JSON.stringify(items),/api\.openai|api-key|Bearer |TranscriptionService|_transcribeRegion|_editTranscription|_transcribeBtn/i);
const common={type:'application/json','plugin-type':'plugin','core-version':'>=5.4.0','requires-reload':'yes',stability:'experimental'};
async function pack(dir,fields,tiddlers){
 for(const t of Object.values(tiddlers)){
  assert(['audiosuite-examples','transcribeabc-examples'].includes(dir)||!/^(audio|video)\//.test(t.type||''));
  if(t['module-type'])new Script(t.text,{filename:t.title});
 }
 const out=new URL(dir+'/dist/',root);
 const target=new URL('plugin.json',out),next=JSON.stringify({...fields,...common,text:JSON.stringify({tiddlers})})+'\n';
 if(process.argv.includes('--check')){assert.equal(await readFile(target,'utf8'),next,dir+' is stale');return;}
 await mkdir(out,{recursive:true});await writeFile(target,next);
}
await pack('audiosuite',{...base,name:'AudioSuite',version:'0.0.3-forge.4',author:'Thomas E. Tuoti (~well-noted)',license:'MIT',description:'Playback, waveform editing and timed notes. Local build without AI.'},items);
const extras={};
function add(name,text,fields={}){const title=addon+'/'+name;extras[title]={title,text,...fields};}
add('widget.js',await read('audiosuite-forge/src/widget.js'),{type:'application/javascript','module-type':'widget'});
add('readme',await read('audiosuite-forge/src/readme.tid'));
await pack('audiosuite-forge',{title:addon,name:'AudioSuite Forge',version:'0.3.6',author:'TiddlyWiki Forge',list:'readme',description:'Local audio passages · Lokale lydpassager',dependents:id},extras);
// Bars and recording. Uses ABC Musik's notation library and its timing format.
const bridge='$:/plugins/huwiki/audiosuite-abc',parts={};
const part=(name,text,fields={})=>{const title=bridge+'/'+name;parts[title]={title,text,...fields};};
part('align.js',await read('audiosuite-abc/src/align.js'),{type:'application/javascript','module-type':'library'});
part('listen.js',await read('audiosuite-abc/src/listen.js'),{type:'application/javascript','module-type':'library'});
part('transcribe.js',await read('audiosuite-abc/src/transcribe.js'),{type:'application/javascript','module-type':'library'});
part('chords.js',await read('audiosuite-abc/src/chords.js'),{type:'application/javascript','module-type':'library'});
part('mp4-sound.js',await read('audiosuite-abc/src/mp4-sound.js'),{type:'application/javascript','module-type':'library'});
part('record.js',await read('audiosuite-abc/src/record.js'),{type:'application/javascript','module-type':'library'});
part('bends.js',await read('audiosuite-abc/src/bends.js'),{type:'application/javascript','module-type':'library'});
part('silent.js',await read('audiosuite-abc/src/silent.js'),{type:'application/javascript','module-type':'library'});
part('roll-view.js',await read('audiosuite-abc/src/roll-view.js'),{type:'application/javascript','module-type':'library'});
part('EditTools',await read('audiosuite-abc/src/edit-tools.tid'),{tags:'$:/tags/huwiki/abc/EditTools'});
part('roll.js',await read('audiosuite-abc/src/roll.js'),{type:'application/javascript','module-type':'library'});
part('edit-template',await read('audiosuite-abc/src/edit-template.tid'),{tags:'$:/tags/EditTemplate','list-before':'$:/core/ui/EditTemplate/body'});
part('youtube.js',await read('audiosuite-abc/src/youtube.js'),{type:'application/javascript','module-type':'library'});
// The player for wikis without AudioSuite itself: the same code, no waveform editor.
part('player.js',(await read('audiosuite-forge/src/widget.js')).replace('exports["forge-audio"]=LocalAudio;','LocalAudio.prototype.alone=true;exports["forge-score-audio"]=LocalAudio;'),{type:'application/javascript','module-type':'widget'});
part('widget.js',await read('audiosuite-abc/src/widget.js'),{type:'application/javascript','module-type':'widget'});
part('style',await read('audiosuite-abc/src/style.css'),{tags:'$:/tags/Stylesheet'});
part('TuneView',await read('audiosuite-abc/src/tune-view.tid'));
part('TuneTabs',await read('audiosuite-abc/src/tune-tabs.tid'),{tags:'$:/tags/ViewTemplate','list-after':'$:/core/ui/ViewTemplate/tags'});
part('BodyFilter',await read('audiosuite-abc/src/body-filter.tid'),{tags:'$:/tags/ViewTemplateBodyFilter','list-before':''});
part('TuneButton',await read('audiosuite-abc/src/tune-button.tid'),{tags:'$:/tags/ViewToolbar',caption:'🎧 Noder og optagelse · Score and recording',description:'Se noderne sammen med en optagelse · See the score with a recording'});
part('MediaButton',await read('audiosuite-abc/src/media-button.tid'),{tags:'$:/tags/ViewToolbar',caption:'🎼 Lav noder af optagelsen · Write notes from the recording',description:'Åbn lyd eller video i værkstedet · Open sound or film in the workshop'});
part('Sidebar',await read('audiosuite-abc/src/sidebar.tid'),{tags:'$:/tags/SideBar',caption:'AudioSuite','list-after':'$:/plugins/huwiki/abc/Sidebar'});
parts['AudioSuite · Værksted']={title:'AudioSuite · Værksted','forge-display-name':'AudioSuite · Værksted','huwiki-title-da':'AudioSuite · Værksted','huwiki-title-en':'AudioSuite · Workshop',text:await read('audiosuite-abc/src/workshop.tid')};
part('readme',await read('audiosuite-abc/src/readme.tid'));
await pack('audiosuite-abc',{title:bridge,name:'AudioSuite ABC',version:'0.18.2',author:'TiddlyWiki Forge',license:'MIT',list:'readme',description:'Follow sheet music in a recording · Følg noderne i en optagelse',dependents:id+' '+addon+' $:/plugins/huwiki/abc'},parts);
// Four short synthetic recordings. No people, samples or existing recordings.
const examples='$:/plugins/huwiki/audiosuite-examples',demo={};
const tunes=JSON.parse(await read('audiosuite-examples/src/tunes.json')),titles=JSON.parse(await read('audiosuite-examples/src/notes.json'));
for(const tune of tunes){
 const n=titles[tune.id];
 demo[n.score]={title:n.score,text:'',type:'text/vnd.tiddlywiki','abc-source':tune.abc,tags:'ABC'};
 demo[n.audio]={title:n.audio,type:tune.video?'video/mp4':'audio/mpeg',text:(await readFile(new URL('audiosuite-examples/src/'+tune.id+(tune.video?'.mp4':'.mp3'),root))).toString('base64')};
}
demo[examples+'/readme']={title:examples+'/readme',text:await read('audiosuite-examples/src/readme.tid')};
await pack('audiosuite-examples',{title:examples,name:'AudioSuite: Eksempler',version:'0.3.0',author:'TiddlyWiki Forge',license:'MIT',list:'readme',description:'Four synthetic recordings and a video with scores · Fire syntetiske optagelser og en video med noder',dependents:bridge},demo);
// Four recordings made for the TranscribeABC Edition. The score of each is
// kept in src, so that a test can compare it with what the wiki writes.
{
 const own='$:/plugins/huwiki/transcribeabc-examples',sounds={};
 for(const tune of JSON.parse(await read('transcribeabc-examples/src/tunes.json'))){
  const title=/^T:(.*)$/m.exec(tune.abc)[1]+' · recording';
  sounds[title]={title,type:'audio/mpeg',text:(await readFile(new URL('transcribeabc-examples/src/'+tune.id+'.mp3',root))).toString('base64')};
 }
 sounds[own+'/readme']={title:own+'/readme',text:await read('transcribeabc-examples/src/readme.tid')};
 await pack('transcribeabc-examples',{title:own,name:'TranscribeABC: Examples',version:'0.2.0',author:'TiddlyWiki Forge',license:'MIT',list:'readme',description:'Four short recordings to write notes from · Fire korte optagelser at skrive noder ud fra',dependents:bridge},sounds);
}
