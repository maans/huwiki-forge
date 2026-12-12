/** Keep editable, offline philosophy readers in sync with their shared artwork. */
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const check=process.argv.includes('--check'),modules={};
for(const name of ['model','interop','reader','publisher']){
  const exports={};
  vm.runInNewContext(await readFile(path.join(root,'plugins/story-studio/src',name+'.js'),'utf8'),{exports,console,require:title=>modules[title.split('/').at(-1).replace(/\.js$/,'')]},{filename:name+'.js'});
  modules[name]=exports;
}
const css=await readFile(path.join(root,'plugins/story-studio/src/reader.css'),'utf8');
const artwork={hulen:{start:'hulen-start','0':'hulen-hesten'},ringen:{start:'ringen'},skibet:{start:'skibet'},kaploebet:{start:'kaploebet'}};
let count=0;
for(const folder of ['', 'en/'])for(const [slug,scenes] of Object.entries(artwork)){
  const file=path.join(root,'stories/filosofi',folder,slug,'index.html');
  const source=await readFile(file,'utf8');
  const block=/(<script type="application\/json" id="forge-story-data">)([^<]+)(<\/script>)/;
  const match=source.match(block);
  if(!match)throw Error('Missing native story in '+file);
  const project=JSON.parse(match[2]);
  for(const [id,asset] of Object.entries(scenes)){
    const scene=project.passages.find(p=>p.id===id);
    if(!scene)throw Error('Missing illustration scene '+slug+'/'+id);
    scene.image='data:image/webp;base64,'+(await readFile(path.join(root,'stories/filosofi/assets',asset+'.webp'))).toString('base64');
  }
  project.revision=modules.publisher.publicProject(project).revision;
  const data=JSON.stringify(project).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  if(!/<style(?:\s[^>]*)?>/.test(source))throw Error('Missing reader styles in '+file);
  const output=source.replace(block,(_,open,_data,close)=>open+data+close)
    .replace(/(<style(?:\s[^>]*)?>)[\s\S]*?(<\/style>)/i,(_,open,close)=>open+css+close);
  if(check){if(output!==source)throw Error('Stale philosophy illustration or styles: '+file);}
  else if(output!==source)await writeFile(file,output);
  count++;
}
console.log((check?'Verified':'Synchronized')+' illustrations in '+count+' philosophy readers.');
