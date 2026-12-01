/** Package pinned, trusted Twine format distributions as inert JSON tiddlers. */
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {Script,createContext} from "node:vm";
import {fileURLToPath} from "node:url";
import path from "node:path";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const directory=path.join(root,"plugins/story-formats");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const prefix="$:/plugins/huwiki/story-formats";

export function parseTrustedFormat(bytes,pin){
 if(!/^[a-f0-9]{64}$/.test(pin.sha256)||hash(bytes)!==pin.sha256)
  throw Error("Story format SHA-256 mismatch: "+pin.file);
 let captured=null,count=0;
 const window=Object.freeze({storyFormat(format){captured=format;count++;}});
 const context=createContext(Object.assign(Object.create(null),{window}),{
  name:"Pinned Twine format registration",
  codeGeneration:{strings:false,wasm:false}
 });
 new Script(bytes.toString("utf8"),{filename:pin.file}).runInContext(context,{timeout:1000});
 if(count!==1||!captured||captured.name!==pin.name||captured.version!==pin.version)
  throw Error("Story format registration differs from the pin: "+pin.file);
 if(captured.proofing===true||typeof captured.source!=="string"||
    !/^<!doctype html>/i.test(captured.source)||
    !captured.source.includes("{{STORY_NAME}}")||!captured.source.includes("{{STORY_DATA}}"))
  throw Error("Story format has no complete playable HTML template: "+pin.file);
 if(captured.license&&captured.license!==pin.license)
  throw Error("Story format license differs from the verified notice: "+pin.file);
 const record={name:captured.name,version:captured.version,source:captured.source};
 for(const field of ["author","description","url"])
  if(typeof captured[field]==="string")record[field]=captured[field];
 record.proofing=false;
 record.license=pin.license;
 return record;
}

async function verifiedFile(file,fetchSources){
 if(!/^[a-f0-9]{64}$/.test(file.sha256))throw Error("Missing SHA-256 pin: "+file.file);
 const location=path.resolve(directory,file.file);
 if(!location.startsWith(directory+path.sep))throw Error("Source path escapes the plugin directory");
 let bytes;
 if(fetchSources){
  const response=await fetch(file.url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error("Source download failed ("+response.status+"): "+file.url);
  bytes=Buffer.from(await response.arrayBuffer());
  if(hash(bytes)!==file.sha256)throw Error("Downloaded source SHA-256 mismatch: "+file.file);
  await mkdir(path.dirname(location),{recursive:true});
  await writeFile(location,bytes);
 }else bytes=await readFile(location);
 if(hash(bytes)!==file.sha256)throw Error("Vendored source SHA-256 mismatch: "+file.file);
 return bytes;
}

export async function build({check=false,fetchSources=false}={}){
 const info=JSON.parse(await readFile(path.join(directory,"plugin-info.json"),"utf8"));
 const sources=JSON.parse(await readFile(path.join(directory,"sources.json"),"utf8"));
 if(info.title!==prefix||sources.schemaVersion!==1)throw Error("Unexpected story format package metadata");
 const tiddlers={},formats=[];
 for(const pin of sources.formats){
  const bytes=await verifiedFile(pin,fetchSources);
  const licenseBytes=await verifiedFile(pin.licenseSource,fetchSources);
  const format=parseTrustedFormat(bytes,pin);
  format.licenseText=licenseBytes.toString("utf8");
  format.provenance={
   url:pin.url,sha256:pin.sha256,repository:sources.repository,commit:sources.commit,
   upstream:pin.upstream,sourceSha256:hash(format.source),
   licenseUrl:pin.licenseSource.url,licenseSha256:pin.licenseSource.sha256
  };
  const title=prefix+"/"+format.name+"/"+format.version;
  if(tiddlers[title])throw Error("Duplicate story format: "+title);
  tiddlers[title]={title,type:"application/json",text:JSON.stringify(format)};
  const licenseTitle=prefix+"/licenses/"+format.name+"/"+format.version;
  tiddlers[licenseTitle]={title:licenseTitle,type:"text/plain",text:format.licenseText};
  formats.push({name:format.name,version:format.version,title,license:format.license,sha256:pin.sha256});
 }
 tiddlers[prefix+"/index"]={title:prefix+"/index",type:"application/json",text:JSON.stringify({schemaVersion:1,formats})};
 for(const [suffix,filename] of [["readme","README.md"],["license","LICENSE"],["sources","sources.json"]]){
  const title=prefix+"/"+suffix;
  tiddlers[title]={title,type:filename.endsWith(".json")?"application/json":"text/plain",text:await readFile(path.join(directory,filename),"utf8")};
 }
 const output=JSON.stringify({...info,text:JSON.stringify({tiddlers})},null,2)+"\n";
 const target=path.join(directory,"dist/plugin.json");
 if(check){
  if(await readFile(target,"utf8")!==output)throw Error("Story Formats dist is stale. Run node scripts/build-story-formats.mjs");
 }else{
  await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,output);
 }
 return {version:info.version,formats:formats.map(item=>item.name+" "+item.version),tiddlers:Object.keys(tiddlers).length};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=new Set(process.argv.slice(2));
 for(const argument of args)if(!["--check","--fetch"].includes(argument))throw Error("Unknown option: "+argument);
 if(args.has("--check")&&args.has("--fetch"))throw Error("Use --fetch to retrieve sources or --check for a read-only check, not both");
 const result=await build({check:args.has("--check"),fetchSources:args.has("--fetch")});
 console.log("Story Formats "+result.version+": "+result.formats.join(", ")+"; "+result.tiddlers+" inert tiddlers");
}
