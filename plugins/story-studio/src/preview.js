/* Preview-only support for opaque-origin iframes. Published HTML stays intact. */
'use strict';

function installMemoryStorageWhenUnavailable() {
  'use strict';
  function memoryStorage() {
    // Older SugarCube runtimes call storage.hasOwnProperty(key) directly.
    var values=new Map(),prototype=Object.create(Object.prototype);
    Object.defineProperties(prototype,{
      getItem:{value:function(key){key=String(key);return values.has(key)?values.get(key):null;}},
      setItem:{value:function(key,value){values.set(String(key),String(value));}},
      removeItem:{value:function(key){values.delete(String(key));}},
      clear:{value:function(){values.clear();}},
      key:{value:function(index){return Array.from(values.keys())[Number(index)>>>0]??null;}},
      length:{get:function(){return values.size;}}
    });
    Object.defineProperty(prototype,Symbol.toStringTag,{value:'Storage'});
    return new Proxy(Object.create(prototype),{
      get:function(target,key,receiver){
        return Reflect.has(target,key)?Reflect.get(target,key,receiver):typeof key==='string'?values.get(key):undefined;
      },
      set:function(target,key,value){
        if(typeof key!=='string')return Reflect.set(target,key,value);
        values.set(key,String(value));return true;
      },
      deleteProperty:function(target,key){return typeof key==='string'?(values.delete(key),true):Reflect.deleteProperty(target,key);},
      has:function(target,key){return values.has(key)||Reflect.has(target,key);},
      ownKeys:function(){return Array.from(values.keys());},
      getOwnPropertyDescriptor:function(target,key){
        return values.has(key)?{value:values.get(key),writable:true,enumerable:true,configurable:true}:undefined;
      }
    });
  }
  ['localStorage','sessionStorage'].forEach(function(name){
    try{
      var storage=window[name],probe='__forge_preview_probe__'+Math.random().toString(36).slice(2);
      storage.setItem(probe,probe);
      var available=storage.getItem(probe)===probe;storage.removeItem(probe);
      if(available)return;
    }catch(_){}
    // This executes only in the preview document. Keeping an opaque origin is
    // essential: imported story code must never gain access to the editor.
    Object.defineProperty(window,name,{value:memoryStorage(),configurable:true});
  });
}

exports.prepare=function(html){
  if(typeof html!=='string')throw new Error('Expected preview HTML.');
  var script='<script data-forge-preview-storage="1">('+installMemoryStorageWhenUnavailable.toString()+')();</script>';
  var doctype=/^\uFEFF?\s*<!doctype\b[^>]*>/i.exec(html);
  var position=doctype?doctype[0].length:0;
  return html.slice(0,position)+script+html.slice(position);
};
