import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const root = new URL('../', import.meta.url), modules = {};
const plain = value => JSON.parse(JSON.stringify(value));
for (const name of ['model', 'interop', 'reader', 'publisher']) {
  const exports = {};
  vm.runInNewContext(await readFile(new URL(`plugins/story-studio/src/${name}.js`, root), 'utf8'), {
    exports,
    require: title => {
      const key = title.split('/').at(-1).replace(/\.js$/, '');
      assert.ok(modules[key], title);
      return modules[key];
    },
    console
  }, {filename: name + '.js'});
  modules[name] = exports;
}
const {model, publisher} = modules;
const artwork = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const readerStyles = await readFile(new URL('plugins/story-studio/src/reader.css', root), 'utf8');

function wiki() {
  const rows = new Map([
    ['$:/plugins/huwiki/story-studio/reader.css', readerStyles],
    ['$:/plugins/huwiki/story-studio/LICENSE', 'MIT test license']
  ]);
  return {
    getTiddler: title => rows.has(title) ? {fields: {title, text: rows.get(title)}} : undefined,
    getTiddlerText: (title, fallback = '') => rows.get(title) ?? fallback,
    each: callback => rows.forEach((text, title) => callback({fields: {title, text}}, title))
  };
}

function story(classroom = true) {
  const p = model.newProject('Fire veje gennem et dilemma', 'da');
  p.id = 'classroom-reader-test';
  p.metadata = {ifid: 'CLASSROOM-READER-TEST', classroom, theme: 'teal'};
  p.variables = {key: false, points: 0};
  const start = p.passages[0], gate = model.newPassage('Ved døren'), end = model.newPassage('Efterspillet');
  start.name = 'Første valg';
  start.text = 'En kort indledning.\n\n**Tal sammen:** Hvilke hensyn tager I?';
  start.image = artwork;
  gate.text = 'Det næste valg afhænger af jeres tidligere beslutning.';
  end.text = 'Historien slutter med et spørgsmål.\n\n**Eftertanke:** Hvad ville I ændre?';
  end.ending = true;
  const choice = (id, label, target, condition = null, effects = []) => ({id, label, target, condition, effects});
  start.choices = [
    choice('take', 'Vi tager nøglen med.', gate.id, null, [
      {variable: 'key', operator: 'set', value: true},
      {variable: 'points', operator: 'add', value: 1}
    ]),
    choice('leave', 'Vi lader nøglen ligge.', gate.id),
    choice('wait', 'Vi venter et øjeblik.', gate.id),
    choice('ask', 'Vi spørger en anden.', gate.id)
  ];
  const addPoints = [{variable: 'points', operator: 'add', value: 10}];
  gate.choices = [
    choice('one-point', 'Vi fortsætter fra ét point.', end.id, {variable: 'points', operator: 'eq', value: 1}, addPoints),
    choice('zero-points', 'Vi fortsætter fra nul point.', end.id, {variable: 'points', operator: 'eq', value: 0}, addPoints),
    choice('has-key', 'Vi bruger nøglen.', end.id, {variable: 'key', operator: 'eq', value: true}, addPoints),
    choice('no-key', 'Vi vælger uden nøgle.', end.id, {variable: 'key', operator: 'eq', value: false}, addPoints)
  ];
  p.passages.push(gate, end);
  return p;
}

function payload(output) {
  const match = /<script type="application\/json" id="forge-story-data">([\s\S]*?)<\/script>/.exec(output);
  assert.ok(match, 'published native HTML contains its reader data');
  return JSON.parse(match[1]);
}

test('classroom public export keeps the opt-in and allowed theme without leaking private author data', () => {
  for (const theme of ['amber', 'teal', 'blue']) {
    const p = story();
    p.metadata.theme = theme;
    p.notes = 'PRIVATE_NOTES';
    p.privateProperty = 'PRIVATE_PROJECT';
    p.stylesheet = 'PRIVATE_STYLES';
    p.script = 'PRIVATE_SCRIPT';
    p.metadata.hidden = {text: 'PRIVATE_METADATA'};
    p.metadata.teacherGuide = 'PRIVATE_TEACHER_GUIDE';
    const scene = p.passages[1], choice = scene.choices[0];
    scene.privateProperty = 'PRIVATE_SCENE';
    scene.source = {type: 'tiddler', title: 'PRIVATE_SOURCE'};
    scene.mediaHtml = '<html><body>Published classroom media</body></html>';
    choice.metadata = {notes: 'PRIVATE_CHOICE'};
    choice.condition.metadata = {notes: 'PRIVATE_CONDITION'};
    choice.effects[0].metadata = {notes: 'PRIVATE_EFFECT'};
    const before = plain(p), output = publisher.publish(p, wiki()), clean = payload(output);
    assert.deepEqual(clean.metadata, {ifid: 'CLASSROOM-READER-TEST', classroom: true, theme});
    assert.doesNotMatch(output, /PRIVATE_/);
    assert.equal(clean.notes, '');
    assert.equal(clean.stylesheet, '');
    assert.equal(clean.script, '');
    assert.equal(clean.passages[1].source, undefined);
    assert.equal(clean.passages[1].mediaHtml, scene.mediaHtml);
    assert.deepEqual(plain(p), before, 'publication leaves author data intact');
  }
});

test('classroom themes are whitelisted and a truthy non-boolean flag does not enable the classroom', () => {
  for (const theme of [undefined, null, '', 'TEAL', 'purple', 'url(https://example.test/PRIVATE_THEME)', {private: 'PRIVATE_THEME'}]) {
    const p = story();
    p.metadata.theme = theme;
    // Missing theme is represented by absence rather than an invalid JSON value.
    if (theme === undefined) delete p.metadata.theme;
    const clean = payload(publisher.publish(p, wiki()));
    assert.equal(clean.metadata.theme, 'amber');
    assert.doesNotMatch(JSON.stringify(clean), /PRIVATE_THEME/);
  }
  for (const flag of [false, 'true', 1, null]) {
    const p = story();
    p.metadata.classroom = flag;
    assert.deepEqual(payload(publisher.publish(p, wiki())).metadata, {ifid: 'CLASSROOM-READER-TEST'});
  }
});

// Match the existing reader integration tests: no production DOM dependency.
// Supplying an unavailable module is an error, never a silently skipped test.
let JSDOM, VirtualConsole;
if (process.env.FORGE_STORY_DOM_MODULE) {
  ({JSDOM, VirtualConsole} = createRequire(import.meta.url)(process.env.FORGE_STORY_DOM_MODULE));
}
const domOptions = JSDOM ? {} : {skip: 'Set FORGE_STORY_DOM_MODULE to run the real DOM integration checks'};

function setupWindow(window, options, probe) {
  window.scrollTo = () => {};
  window.matchMedia = query => {
    probe.mediaQueries.push(query);
    return {matches: !!options.reducedMotion && query === '(prefers-reduced-motion: reduce)', addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}};
  };
  if (options.fullscreen) {
    let active = null;
    Object.defineProperty(window.document, 'fullscreenElement', {configurable: true, get: () => active});
    window.HTMLElement.prototype.requestFullscreen = function () {
      probe.fullscreenCalls.push('enter');
      active = this;
      window.document.dispatchEvent(new window.Event('fullscreenchange'));
      return Promise.resolve();
    };
    window.document.exitFullscreen = function () {
      probe.fullscreenCalls.push('exit');
      active = null;
      window.document.dispatchEvent(new window.Event('fullscreenchange'));
      return Promise.resolve();
    };
  }
}

function makeDom(output, options = {}) {
  const errors = [], probe = {mediaQueries: [], fullscreenCalls: []};
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(output, {
    url: 'https://forge-story.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) { setupWindow(window, options, probe); }
  });
  return {dom, window: dom.window, document: dom.window.document, errors, probe};
}

async function assertNoScriptErrors(page) {
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.deepEqual(page.errors.map(error => error.message), [], 'reader has no uncaught DOM or script errors');
}

function choose(document, label) {
  const button = Array.from(document.querySelectorAll('.choices .choice')).find(node => node.textContent.endsWith(label));
  assert.ok(button, 'available choice: ' + label);
  button.click();
}

function available(document, label) {
  return Array.from(document.querySelectorAll('.choices .choice')).some(node => node.textContent.endsWith(label));
}

test('classroom reader renders its cover and content layout on every scene and labels four choices A–D', domOptions, async t => {
  const p = story(), page = makeDom(publisher.publish(p, wiki()));
  t.after(() => page.dom.window.close());
  const {document} = page;
  assert.ok(document.body.classList.contains('classroom-reader'));
  assert.equal(document.body.dataset.theme, 'teal');
  assert.equal(document.getElementById('bookmark').hidden, true);
  assert.equal(document.getElementById('resume').hidden, true);
  assert.deepEqual(Array.from(document.querySelectorAll('.choice-letter'), node => node.textContent), ['A', 'B', 'C', 'D']);
  assert.ok(document.querySelector('.prose .discussion strong').textContent.startsWith('Tal sammen:'));
  const checkScene = (name, step) => {
    assert.equal(document.querySelector('.classroom-scene .scene-content h1').textContent, name);
    assert.equal(document.querySelector('.scene-visual .scene-artwork').getAttribute('src'), artwork);
    assert.equal(document.querySelectorAll('.scene-visual').length, 1);
    assert.equal(document.querySelectorAll('.scene-image').length, 0, 'classroom does not duplicate its artwork inline');
    assert.equal(document.querySelector('.decision-step').textContent, step);
  };
  checkScene('Første valg', 'Valg 1');
  choose(document, 'Vi tager nøglen med.');
  checkScene('Ved døren', 'Valg 2');
  choose(document, 'Vi bruger nøglen.');
  checkScene('Efterspillet', 'Efterspil');
  assert.equal(document.querySelector('.try-another').textContent, 'Prøv et andet valg');
  await assertNoScriptErrors(page);
});

test('classroom Back and Try a different choice restore both numeric and boolean state', domOptions, async t => {
  const p = story(), page = makeDom(publisher.publish(p, wiki()));
  t.after(() => page.dom.window.close());
  const {document} = page;
  assert.equal(document.getElementById('back').disabled, true);
  choose(document, 'Vi tager nøglen med.');
  assert.ok(available(document, 'Vi fortsætter fra ét point.'));
  assert.ok(available(document, 'Vi bruger nøglen.'));
  choose(document, 'Vi fortsætter fra ét point.');
  assert.equal(document.querySelector('#story h1').textContent, 'Efterspillet');
  document.querySelector('.try-another').click();
  assert.equal(document.querySelector('#story h1').textContent, 'Ved døren');
  assert.ok(available(document, 'Vi fortsætter fra ét point.'), 'ending effect was rolled back from 11 to 1');
  assert.ok(available(document, 'Vi bruger nøglen.'), 'previous boolean state is retained');
  document.getElementById('back').click();
  assert.equal(document.querySelector('#story h1').textContent, 'Første valg');
  assert.equal(document.getElementById('back').disabled, true);
  choose(document, 'Vi lader nøglen ligge.');
  assert.ok(available(document, 'Vi fortsætter fra nul point.'), 'original numeric value was restored');
  assert.ok(available(document, 'Vi vælger uden nøgle.'), 'original boolean value was restored');
  assert.equal(available(document, 'Vi bruger nøglen.'), false);
  assert.equal(available(document, 'Vi fortsætter fra ét point.'), false);
  await assertNoScriptErrors(page);
});

test('classroom toolbar stays free of a motion control through choices, Back and Restart', domOptions, async t => {
  const page = makeDom(publisher.publish(story(), wiki()));
  t.after(() => page.dom.window.close());
  const {document} = page;
  const checkToolbar = () => {
    assert.equal(document.querySelector('.reader-motion'), null);
    assert.deepEqual([...document.querySelectorAll('.reader-toolbar button')].filter(button => !button.hidden).map(button => button.id), ['back', 'restart']);
  };
  checkToolbar();
  choose(document, 'Vi tager nøglen med.');
  checkToolbar();
  document.getElementById('back').click();
  checkToolbar();
  document.getElementById('restart').click();
  checkToolbar();
  await assertNoScriptErrors(page);
});

test('classroom stylesheet respects reduced motion automatically without a manual override', domOptions, async t => {
  const page = makeDom(publisher.publish(story(), wiki()), {reducedMotion: true});
  t.after(() => page.dom.window.close());
  const {document} = page;
  const mediaRules = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules]).filter(rule => rule.media && /^\(prefers-reduced-motion:\s*reduce\)$/.test(rule.media.mediaText));
  const classroomRule = mediaRules.flatMap(rule => [...rule.cssRules]).find(rule => rule.selectorText === '.classroom-reader *');
  assert.ok(classroomRule, 'the published CSS applies the browser preference to the whole classroom reader');
  assert.equal(classroomRule.style.getPropertyValue('animation'), 'none');
  assert.equal(classroomRule.style.getPropertyPriority('animation'), 'important');
  assert.equal(classroomRule.style.getPropertyValue('transition'), 'none');
  assert.equal(classroomRule.style.getPropertyPriority('transition'), 'important');
  assert.doesNotMatch(readerStyles, /\.motion-(?:on|off)/, 'there is no manual override of the browser preference');
  assert.equal(document.querySelector('.reader-motion'), null);
  choose(document, 'Vi lader nøglen ligge.');
  assert.equal(document.querySelector('.reader-motion'), null);
  await assertNoScriptErrors(page);
});

test('standalone classroom fullscreen control uses the native enter and exit APIs', domOptions, async t => {
  const page = makeDom(publisher.publish(story(), wiki()), {fullscreen: true});
  t.after(() => page.dom.window.close());
  const {document} = page, full = document.querySelector('.reader-fullscreen');
  assert.ok(full);
  assert.equal(full.textContent, 'Fuld skærm');
  full.click();
  assert.equal(document.fullscreenElement, document.documentElement);
  assert.equal(full.textContent, 'Afslut fuld skærm');
  full.click();
  assert.equal(document.fullscreenElement, null);
  assert.equal(full.textContent, 'Fuld skærm');
  assert.deepEqual(page.probe.fullscreenCalls, ['enter', 'exit']);
  await assertNoScriptErrors(page);
});

test('classroom reader omits a fullscreen control when native fullscreen is unavailable', domOptions, async t => {
  const page = makeDom(publisher.publish(story(), wiki()));
  t.after(() => page.dom.window.close());
  assert.equal(page.document.querySelector('.reader-fullscreen'), null);
  await assertNoScriptErrors(page);
});

test('embedded classroom reader omits fullscreen even when the frame has a native API', domOptions, async t => {
  const page = makeDom('<!doctype html><html><body><iframe title="Reader preview"></iframe></body></html>');
  t.after(() => page.dom.window.close());
  const frame = page.document.querySelector('iframe').contentWindow;
  const probe = {mediaQueries: [], fullscreenCalls: []};
  setupWindow(frame, {fullscreen: true}, probe);
  assert.notEqual(frame.top, frame, 'this is an actual embedded browsing context');
  frame.document.open();
  frame.document.write(publisher.publish(story(), wiki()));
  frame.document.close();
  assert.ok(frame.document.body.classList.contains('classroom-reader'), 'embedded reader actually executed');
  assert.equal(typeof frame.document.documentElement.requestFullscreen, 'function');
  assert.equal(frame.document.querySelector('.reader-fullscreen'), null);
  assert.deepEqual(probe.fullscreenCalls, []);
  await assertNoScriptErrors(page);
});

test('ordinary native stories retain inline images, unlettered choices and bookmark/resume controls', domOptions, async t => {
  const p = story(false), page = makeDom(publisher.publish(p, wiki()), {fullscreen: true, reducedMotion: true});
  t.after(() => page.dom.window.close());
  const {document, window} = page;
  assert.equal(document.body.classList.contains('classroom-reader'), false);
  assert.equal(document.body.hasAttribute('data-theme'), false);
  assert.equal(document.querySelector('.scene-visual'), null);
  assert.equal(document.querySelector('.scene-image').getAttribute('src'), artwork);
  assert.equal(document.querySelector('.choice-letter'), null);
  assert.equal(document.querySelector('.reader-motion'), null);
  assert.equal(document.querySelector('.reader-fullscreen'), null);
  assert.equal(document.getElementById('bookmark').hidden, false);
  assert.equal(document.getElementById('resume').hidden, false);
  choose(document, 'Vi tager nøglen med.');
  assert.equal(document.querySelector('.scene-image'), null, 'ordinary scenes do not inherit a cover image');
  document.getElementById('bookmark').click();
  const saved = JSON.parse(window.localStorage.getItem('forge-story-position:' + p.id));
  assert.deepEqual(saved.states.at(-1).variables, {key: true, points: 1});
  document.getElementById('restart').click();
  assert.equal(document.querySelector('#story h1').textContent, 'Første valg');
  document.getElementById('resume').click();
  assert.equal(document.querySelector('#story h1').textContent, 'Ved døren');
  assert.ok(available(document, 'Vi bruger nøglen.'));
  choose(document, 'Vi bruger nøglen.');
  assert.equal(document.querySelector('.ending').textContent, 'Slut');
  assert.equal(document.querySelector('.try-another'), null);
  await assertNoScriptErrors(page);
});
