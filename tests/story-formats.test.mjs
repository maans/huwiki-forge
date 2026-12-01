import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {build,parseTrustedFormat} from "../scripts/build-story-formats.mjs";

const base="$:/plugins/huwiki/story-formats";
const read=path=>readFile(new URL("../plugins/story-formats/"+path,import.meta.url));
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
const pins=JSON.parse(await read("sources.json"));

test("the distributable contains three exact, inert format templates with original sources and license notices",async()=>{
 const plugin=JSON.parse(await read("dist/plugin.json"));
 const tiddlers=JSON.parse(plugin.text).tiddlers;
 assert.equal(plugin.title,base);
 assert.equal(plugin.version,"0.1.0");
 for(const tiddler of Object.values(tiddlers)){
  assert.notEqual(tiddler.type,"application/javascript");
  assert.equal(tiddler["module-type"],undefined);
  assert.ok(["application/json","text/plain"].includes(tiddler.type));
 }
 const index=JSON.parse(tiddlers[base+"/index"].text);
 assert.deepEqual(index.formats.map(row=>[row.name,row.version]),[["Harlowe","3.3.9"],["SugarCube","2.37.3"],["Chapbook","2.3.1"]]);
 for(const pin of pins.formats){
  const original=await read(pin.file),license=await read(pin.licenseSource.file);
  assert.equal(sha256(original),pin.sha256);
  assert.equal(sha256(license),pin.licenseSource.sha256);
  const expected=parseTrustedFormat(original,pin);
  const format=JSON.parse(tiddlers[base+"/"+pin.name+"/"+pin.version].text);
  assert.equal(format.source,expected.source,"The player must remain the genuine upstream template");
  assert.equal(format.provenance.sourceSha256,sha256(format.source));
  assert.equal(format.license,pin.license);
  assert.equal(format.licenseText,license.toString("utf8"));
  assert.equal(tiddlers[base+"/licenses/"+pin.name+"/"+pin.version].text,format.licenseText);
  assert.equal(format.setup,undefined);
  assert.equal(format.hydrate,undefined);
 }
});

test("an altered or imported format cannot reach evaluation under a trusted runtime pin",()=>{
 const pin=pins.formats[0];
 const altered=Buffer.from('throw new Error("Untrusted code was evaluated");');
 assert.throws(()=>parseTrustedFormat(altered,pin),/SHA-256 mismatch/);
});

test("the checked-in format plugin rebuilds reproducibly without network access",async()=>{
 const result=await build({check:true});
 assert.equal(result.formats.length,3);
 assert.equal(result.tiddlers,10);
});
