import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const {TiddlyWiki}=createRequire(import.meta.url)('tiddlywiki/boot/boot.js');
const source=await readFile(new URL('../plugins/packages/src/packages.js',import.meta.url),'utf8');
const p='$:/plugins/huwiki/',site='https://forge.xn--mns-ula.dk/';
const plugin=(name,dependents='',extra={})=>({title:p+name,version:'1.0.0','plugin-type':'plugin',type:'application/json',dependents,text:JSON.stringify({tiddlers:{[p+name+'/x']:{text:name,...extra}}})});

async function fixture(plugins,changes={}){
 const tw=TiddlyWiki();tw.boot.argv=['--output','.'];await new Promise(resolve=>tw.boot.boot(resolve));
 const files={[site+'library/plugins/registry.json']:{items:plugins.map(row=>({path:'../../plugins/'+row.title.split('/').at(-1)+'/dist/plugin.json',fields:{title:row.title,version:row.version,dependents:row.dependents}}))}};
 for(const row of plugins)files[site+'plugins/'+row.title.split('/').at(-1)+'/dist/plugin.json']=row;
 Object.assign(files,changes.files);if(changes.registry)changes.registry(files[site+'library/plugins/registry.json']);
 const module={};
 vm.runInNewContext(source,{exports:module,$tw:tw,URL,Promise,fetch:async url=>files[url]?{ok:true,json:async()=>files[url]}:{ok:false,status:404}});
 const status=name=>tw.wiki.getTiddler('$:/temp/forge/packages/status/'+p+name)?.fields;
 return {wiki:tw.wiki,module,status};
}
const trial='$:/temp/forge/packages/trial/';

test('trying a content package never stores it, and keeping it installs it with what it needs',async()=>{
 const f=await fixture([plugin('stories',p+'base'),plugin('base')]);
 await f.module.tryPackage({param:p+'stories'});
 assert.ok(f.wiki.getTiddler(trial+p+'stories'));assert.equal(f.wiki.getTiddler(p+'stories'),undefined);
 for(const step of ['readPluginInfo','registerPluginTiddlers','unpackPluginTiddlers'])f.wiki[step]();
 assert.equal(f.wiki.getTiddlerText(p+'stories/x'),'stories');
 await f.module.stopTrial({param:p+'stories'});assert.equal(f.wiki.getTiddlerText(p+'stories/x'),undefined,'stopping removes the contents at once');
 await f.module.tryPackage({param:p+'stories'});
 const saved=f.wiki.filterTiddlers('[is[tiddler]] -[prefix[$:/temp/]]').filter(title=>title.startsWith(p));
 assert.deepEqual(saved,[],'nothing from a trial is part of the saved wiki');
 await f.module.installPackage({param:p+'stories'});
 assert.equal(f.wiki.getTiddler(trial+p+'stories'),undefined);assert.equal(f.wiki.getTiddler(trial+p+'base'),undefined);
 assert.ok(f.wiki.getTiddler(p+'stories'));assert.ok(f.wiki.getTiddler(p+'base'));assert.equal(f.status('stories'),undefined);
 await f.module.removePackage({param:p+'base'});
 assert.ok(f.wiki.getTiddler(p+'base'),'a package in use stays');assert.equal(f.status('base').text,'error');
 await f.module.removePackage({param:p+'stories'});assert.equal(f.wiki.getTiddler(p+'stories'),undefined);
});
test('program packages, failed downloads and unexpected packages leave the wiki unchanged',async()=>{
 const module={type:'application/javascript','module-type':'startup'};
 let f=await fixture([plugin('tool','',module)]);
 await f.module.tryPackage({param:p+'tool'});assert.equal(f.status('tool').text,'error');assert.equal(f.wiki.getTiddler(trial+p+'tool'),undefined);
 await f.module.installPackage({param:p+'tool'});assert.ok(f.wiki.getTiddler(p+'tool'));
 f=await fixture([plugin('stories',p+'base'),plugin('base')],{files:{[site+'plugins/base/dist/plugin.json']:undefined}});
 await f.module.installPackage({param:p+'stories'});assert.equal(f.wiki.getTiddler(p+'stories'),undefined);assert.match(f.status('stories').detail,/404/);
 f=await fixture([plugin('stories')],{files:{[site+'plugins/stories/dist/plugin.json']:{...plugin('stories'),title:p+'other'}}});
 await f.module.installPackage({param:p+'stories'});assert.equal(f.wiki.getTiddler(p+'other'),undefined);
 f=await fixture([plugin('stories')],{registry:r=>{r.items[0].path='https://example.com/plugins/stories/dist/plugin.json';}});
 await f.module.installPackage({param:p+'stories'});assert.match(f.status('stories').detail,/address/);
});
