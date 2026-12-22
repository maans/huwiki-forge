import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const source=readFileSync(new URL('../plugins/abc/src/keyboard-shortcuts.js',import.meta.url),'utf8');

test('Space leaves focused and retargeted text entry alone and still controls the score',()=>{
 const document=svgDocument(),exports={};
 const window={addEventListener(){},removeEventListener(){}};
 runInNewContext(source,{document,window,exports,innerWidth:1000,innerHeight:800});
 const score=document.body.appendChild(document.createElement('div'));
 const editor=score.appendChild(document.createElement('textarea'));
 const editableWrapper=score.appendChild(document.createElement('div'));
 editableWrapper.className='tc-tiddler-edit-frame';
 const space={code:'Space',key:' '};
 let starts=0;
 const dispose=exports.register(score,{Space:()=>{starts++;return true;}});
 editor.focus();
 assert.equal(editor.dispatch('keydown',space).defaultPrevented,false);
 assert.equal(document.body.dispatch('keydown',space).defaultPrevented,false);
 score.focus();
 assert.equal(score.dispatch('keydown',{...space,composedPath:()=>[editor,score]}).defaultPrevented,false);
 editableWrapper.focus();
 assert.equal(editableWrapper.dispatch('keydown',space).defaultPrevented,false);
 assert.equal(starts,0);
 score.focus();
 assert.equal(score.dispatch('keydown',space).defaultPrevented,true);
 assert.equal(starts,1);
 editor.focus();
 assert.equal(document.body.dispatch('keydown',{...space,repeat:true}).defaultPrevented,false);
 assert.equal(document.body.dispatch('keyup',space).defaultPrevented,false);
 assert.equal(starts,1);
 dispose();
});
