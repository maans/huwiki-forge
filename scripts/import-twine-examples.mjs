/** Rebuild example tiddlers from pinned, inertly parsed original Twine HTML. */
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fixtureRoot=path.join(root,'fixtures/twine-examples');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const clone=value=>JSON.parse(JSON.stringify(value));
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
let modulesPromise;

/** Load the real Story Studio parser, without booting a wiki or a story engine. */
export function loadModules(){
 if(!modulesPromise)modulesPromise=(async()=>{
  const modules={};
  for(const name of ['model','interop','reader','publisher']){
   const exports={};
   const requireModule=title=>{
    const match=/^\$:\/plugins\/huwiki\/story-studio\/(model|interop|reader|publisher)\.js$/.exec(title);
    if(!match||!modules[match[1]])throw Error('Unexpected import while loading example tools: '+title);
    return modules[match[1]];
   };
   vm.runInNewContext(await readFile(path.join(root,'plugins/story-studio/src',name+'.js'),'utf8'),
    {exports,require:requireModule,console},{filename:name+'.js'});
   modules[name]=exports;
  }
  return modules;
 })();
 return modulesPromise;
}

/** A build-only DOM dependency; story scripts and network resources stay disabled. */
export function createParser(){
 const require=createRequire(import.meta.url);
 let JSDOM;
 try{({JSDOM}=require(process.env.FORGE_STORY_DOM_MODULE||'jsdom'));}
 catch(error){throw new Error('Example import requires jsdom. Set FORGE_STORY_DOM_MODULE to the absolute path of jsdom/lib/api.js.',{cause:error});}
 const dom=new JSDOM('<!doctype html><html></html>');
 return {DOMParserClass:dom.window.DOMParser,close:()=>dom.window.close()};
}

function verified(bytes,expected,label){
 if(!/^[a-f0-9]{64}$/.test(expected||'')||digest(bytes)!==expected)
  throw Error('SHA-256 mismatch for '+label+'. Review source changes before updating the pin.');
}

/** Read one fixture and return a reproducible native storage representation. */
export async function readExample(slug,{DOMParserClass}={}){
 if(!slugPattern.test(slug))throw Error('Invalid example directory name: '+slug);
 if(!DOMParserClass)throw Error('Pass an inert DOMParserClass to readExample');
 const directory=path.join(fixtureRoot,slug);
 const provenance=JSON.parse(await readFile(path.join(directory,'provenance.json'),'utf8'));
 if(provenance.schemaVersion!==1||!slugPattern.test(provenance.editionId||''))throw Error('Invalid example provenance: '+slug);
 for(const field of ['id','title','author','language','format','formatVersion'])
  if(typeof provenance[field]!=='string'||!provenance[field])throw Error('Missing example '+field+': '+slug);
 if(!provenance.source||!provenance.license||typeof provenance.license.url!=='string')throw Error('Missing example source or rights evidence: '+slug);
 const inputFile=provenance.inputFile||'original.html';
 if(!/^[a-z0-9][a-z0-9._-]*\.html$/i.test(inputFile))throw Error('Example input must be an HTML file inside its fixture directory');
 const originalBytes=await readFile(path.join(directory,'original.html'));
 verified(originalBytes,provenance.source.sha256,slug+'/original.html');
 const inputBytes=inputFile==='original.html'?originalBytes:await readFile(path.join(directory,inputFile));
 verified(inputBytes,inputFile==='original.html'?provenance.source.sha256:provenance.inputSha256,slug+'/'+inputFile);
 const originalHtml=originalBytes.toString('utf8'),inputHtml=inputBytes.toString('utf8');
 const {model,interop}=await loadModules();
 const imported=interop.parseTwineHtml(inputHtml,DOMParserClass),project=imported.project;
 if(project.mode!=='twine')throw Error('An imported example must remain in its original Twine source mode');
 for(const field of ['title','format','formatVersion'])
  if(project[field]!==provenance[field])throw Error('Imported '+field+' does not match the reviewed provenance: '+slug);
 if(project.metadata.ifid!==provenance.id)throw Error('The original IFID does not match the deterministic example ID');

 // Importers generate IDs for arbitrary new documents. Rebuilds of a pinned
 // example instead need the same scene tiddler titles on every invocation.
 const ids=new Map(project.passages.map(scene=>[scene.id,'twine-'+digest(scene.name).slice(0,20)]));
 if(new Set(ids.values()).size!==ids.size)throw Error('Deterministic example passage ID collision');
 project.start=ids.get(project.start);
 for(const scene of project.passages){
  scene.id=ids.get(scene.id);
  for(const choice of scene.choices)choice.target=ids.get(choice.target)||choice.target;
 }
 project.id=provenance.id;
 project.author=provenance.author;
 project.language=provenance.language;
 if(typeof provenance.description==='string')project.description=provenance.description;
 project.metadata.originalLanguage=provenance.language;
 project.metadata.example=clone(provenance);
 // Keep redistribution notices with later standalone HTML and Twee exports,
 // including engines whose original demo HTML omitted the full license text.
 // The existing runtime template and authored passages remain untouched.
 const runtime=provenance.runtimeLicense||{
  file:provenance.runtime?.licenseFile,sha256:provenance.runtime?.licenseSha256,
  identifier:provenance.runtime?.license,url:provenance.runtime?.licenseUrl
 };
 if(!runtime.file||typeof runtime.file!=='string')throw Error('Missing original runtime license file: '+slug);
 const runtimeFile=path.resolve(directory,runtime.file);
 if(!runtimeFile.startsWith(directory+path.sep))throw Error('Runtime license path escapes the example directory');
 const notice=await readFile(runtimeFile);
 verified(notice,runtime.sha256,slug+'/'+runtime.file);
 project.metadata.storyData['forge-example-notices']={
  title:provenance.title,author:provenance.author,source:provenance.source.url,sourceSha256:provenance.source.sha256,
  storyLicense:{identifier:provenance.license.identifier,name:provenance.license.name,url:provenance.license.url},
  changes:(provenance.adaptations||[]).map(adaptation=>typeof adaptation==='string'?adaptation:adaptation.reason||adaptation.type),
  runtime:{name:provenance.format,version:provenance.formatVersion,license:runtime.identifier,url:runtime.url,notice:notice.toString('utf8')}
 };
 const normalized=model.normalize(project);
 const errors=model.validate(normalized).filter(issue=>issue.level==='error');
 if(errors.length)throw Error('Invalid imported example: '+errors.map(issue=>issue.message).join(' '));
 const tiddlers=clone(model.toTiddlers(normalized));
 for(const tiddler of tiddlers)for(const value of Object.values(tiddler))
  if(typeof value!=='string')throw Error('Generated wiki fields must all be strings');
 const outputPath=path.join(root,'editions',provenance.editionId,'tiddlers/story.json');
 const serialized=JSON.stringify(tiddlers,null,2)+'\n';
 return {project:normalized,tiddlers,provenance,originalHtml,inputHtml,outputPath,serialized,warnings:imported.warnings};
}

export async function build({slugs,check=false,DOMParserClass}={}){
 const parser=DOMParserClass?null:createParser();
 try{
  const selected=slugs?.length?slugs:(await readdir(fixtureRoot,{withFileTypes:true})).filter(entry=>entry.isDirectory()).map(entry=>entry.name).sort();
  const results=[];
  for(const slug of selected){
   const result=await readExample(slug,{DOMParserClass:DOMParserClass||parser.DOMParserClass});
   if(check){
    if(await readFile(result.outputPath,'utf8')!==result.serialized)throw Error('Imported example is stale: '+result.provenance.editionId+'. Run node scripts/import-twine-examples.mjs '+slug);
   }else{
    await mkdir(path.dirname(result.outputPath),{recursive:true});
    await writeFile(result.outputPath,result.serialized);
   }
   results.push({slug,editionId:result.provenance.editionId,format:result.project.format,version:result.project.formatVersion,passages:result.project.passages.length});
  }
  return results;
 }finally{parser?.close();}
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const arguments_=process.argv.slice(2),check=arguments_.includes('--check');
 const slugs=arguments_.filter(argument=>argument!=='--check');
 for(const slug of slugs)if(!slugPattern.test(slug))throw Error('Unknown option or example: '+slug);
 for(const result of await build({slugs,check}))
  console.log(result.editionId+': '+result.passages+' passages, original '+result.format+' '+result.version+(check?' (verified)':' (imported)'));
}
