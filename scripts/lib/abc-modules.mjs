// Loads ABC Musik's library modules, and the AudioSuite bridge, in Node.
import {readFile} from 'node:fs/promises';
export async function abcModules(){
 const root=new URL('../../plugins/',import.meta.url),cache={};
 const sources=JSON.parse(JSON.parse(await readFile(new URL('abc/dist/plugin.json',root),'utf8')).text).tiddlers;
 for(const own of ['align.js','listen.js','bends.js','transcribe.js','record.js','roll.js'])sources['$:/plugins/huwiki/audiosuite-abc/'+own]={text:await readFile(new URL('audiosuite-abc/src/'+own,root),'utf8')};
 return function load(name){
  if(cache[name])return cache[name].exports;
  if(!sources[name])throw Error('Unknown module '+name);
  const module=cache[name]={exports:{}};
  new Function('module','exports','require','window','self',sources[name].text)(module,module.exports,load,globalThis,globalThis);
  return module.exports;
 };
}
