import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {FixtureDOMParser} from './helpers/xml-fixture-dom.mjs';

const converter={};
runInNewContext(readFileSync(new URL('../plugins/musescore-import/src/converter.js',import.meta.url),'utf8'),{exports:converter,DOMParser:FixtureDOMParser});

test('MusicXML import keeps dynamics and numbered wedges at their offset and combines chord articulations',()=>{
 const dir=type=>'<direction><direction-type>'+type+'</direction-type><voice>1</voice></direction>';
 const note=(step,extra='',mark='')=>'<note>'+extra+'<pitch><step>'+step+'</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><notations><articulations>'+mark+'</articulations></notations></note>';
 const source='<score-partwise><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>'+
   dir('<dynamics><p/></dynamics>')+dir('<wedge type="crescendo" number="2"/>')+note('C','','<accent/>')+note('E','<chord/>','<tenuto/>')+note('D')+dir('<wedge type="stop" number="2"/>')+'</measure><measure number="2">'+dir('<dynamics><fp/></dynamics>')+'<direction><direction-type><dynamics><ff/></dynamics></direction-type><offset>1</offset></direction>'+note('F','','<strong-accent/>')+note('G','','<staccato/>')+'</measure></part></score-partwise>';
 const model=converter.parseMusicXML(source,'score.musicxml');
 const chart=converter.renderABC(model,['P1:0'],1,2,{}).abc;
 assert.match(chart,/% MuseScore expression/);
 for(const mark of ['!p!','!crescendo(!','!crescendo)!','"_fp"','!accent!','!tenuto!','!marcato!','!ff!.G'])assert.ok(chart.includes(mark),mark+' in '+chart);
});
