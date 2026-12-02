import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const slugs = ['returneringen', 'vennen', 'ulykken', 'robin-hood', 'pillen', 'redningsbaaden', 'laegen', 'dommeren', 'vagten', 'doedshjaelp'];
const read = path => readFile(new URL(path, root), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const modules = {};
for (const name of ['model', 'interop', 'reader', 'publisher']) {
  const exports = {};
  vm.runInNewContext(await read(`plugins/story-studio/src/${name}.js`), {
    exports,
    require(title) {
      const key = title.split('/').at(-1).replace(/\.js$/, '');
      assert.ok(modules[key], `Missing module: ${title}`);
      return modules[key];
    },
    console
  }, {filename: name + '.js'});
  modules[name] = exports;
}
const {model, interop, reader, publisher} = modules;
const source = async slug => model.normalize(JSON.parse(await read(`stories/dilemmas/source/${slug}.json`)));
const stylesheet = await read('plugins/story-studio/src/reader.css');
const publishingWiki = {
  getTiddlerText(title, fallback = '') {
    if (title.endsWith('/reader.css')) return stylesheet;
    return fallback;
  }
};

function storyStore(rows) {
  const values = new Map(rows.map(fields => [fields.title, {fields}]));
  return {
    getTiddler: title => values.get(title),
    each: callback => values.forEach((value, title) => callback(value, title))
  };
}

function publicPayload(html) {
  const match = /<script\b(?=[^>]*\bid="forge-story-data")[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'The public reader must carry its importable native project');
  return JSON.parse(match[1]);
}

// Cover art, reader theme and publication credits may change without rewriting
// the authored situation, choices, state or consequences.
function narrative(project) {
  return plain({
    id: project.id,
    title: project.title,
    author: project.author,
    language: project.language,
    mode: project.mode,
    start: project.start,
    variables: project.variables,
    passages: project.passages.map(({id, name, text, ending, choices}) => ({id, name, text, ending, choices}))
  });
}

function explore(project) {
  const session = reader.createSession(project);
  const initial = plain(session.snapshot());
  const original = JSON.stringify(project);
  const endings = new Set(), reached = new Set(), paths = [], firstOutcomes = [];

  function walk(depth, route) {
    const scene = session.scene();
    assert.ok(!route.includes(scene.id), `A classroom route loops at ${scene.name}`);
    assert.ok(depth <= 4, `A route exceeds four decisions at ${scene.name}`);
    reached.add(scene.id);
    const currentRoute = [...route, scene.id];
    const choices = session.choices();
    if (scene.ending) {
      assert.equal(choices.length, 0, `An ending still has active choices: ${scene.name}`);
      assert.ok(depth >= 3, `A route ends before three decisions: ${currentRoute.join(' -> ')}`);
      endings.add(scene.id);
      paths.push(currentRoute);
      return new Set([scene.id]);
    }

    assert.ok(choices.length >= 2 && choices.length <= 4, `No meaningful decision is available at ${scene.name}`);
    if (depth === 0) assert.equal(choices.length, 4, 'The first dilemma offers four actions');
    const actions = choices.map(choice => JSON.stringify([choice.target, choice.effects]));
    assert.equal(new Set(actions).size, actions.length, `Two buttons perform the same action at ${scene.name}`);
    assert.equal(new Set(choices.map(choice => choice.label.trim())).size, choices.length, `Ambiguous duplicate labels at ${scene.name}`);

    const outcomes = new Set();
    for (const choice of choices) {
      const before = plain(session.snapshot());
      session.choose(choice.id);
      assert.equal(session.scene().id, choice.target, `The choice has a dead or wrong destination: ${choice.label}`);
      const branchEndings = walk(depth + 1, currentRoute);
      for (const ending of branchEndings) outcomes.add(ending);
      if (depth === 0) firstOutcomes.push([...branchEndings].sort().join('|'));
      assert.equal(session.canBack(), true);
      session.back();
      assert.deepEqual(plain(session.snapshot()), before, `Back must restore variables and the complete route before trying another choice at ${scene.name}`);
    }
    return outcomes;
  }

  walk(0, []);
  assert.deepEqual(plain(session.snapshot()), initial, 'Exploring alternatives must leave no stale history or state');
  assert.equal(session.canBack(), false);
  assert.equal(JSON.stringify(project), original, 'Playing cannot modify the editable story');
  assert.equal(reached.size, project.passages.length, 'Every authored scene must be playable');
  assert.ok(endings.size >= 6, 'The dilemma must have several genuinely different outcomes');
  assert.ok(new Set(firstOutcomes).size > 1, 'The first actions must not all lead to an identical set of outcomes');

  // Compare the actual after-effects, excluding the discussion prompt, so a
  // renamed ending or a different question alone cannot count as a new outcome.
  const consequences = project.passages.filter(scene => scene.ending).map(scene =>
    scene.text.split(/\n\s*\n\s*\*\*(?:Tal sammen|Sammenlign|Drøft|Eftertanke):/u)[0].replace(/\s+/g, ' ').trim()
  );
  assert.ok(new Set(consequences).size >= 6, 'At least six endings must describe different consequences');
  return {paths, endings};
}

test('the classroom sources have independent identities and readable editable content', async () => {
  const projects = await Promise.all(slugs.map(source));
  assert.equal(new Set(projects.map(project => project.id)).size, slugs.length);
  assert.equal(new Set(projects.map(project => project.title)).size, slugs.length);
  for (const project of projects) {
    assert.deepEqual(plain(model.validate(project)), [], project.title);
    assert.equal(project.mode, 'forge');
    assert.equal(project.language, 'da');
    assert.equal(project.metadata.classroom, true);
    assert.equal(project.metadata.collection, 'moralske-dilemmaer');
    for (const scene of project.passages) {
      assert.equal(scene.image, '', 'Artwork belongs to the build, leaving the author source readable');
      assert.ok(scene.text.trim(), `Missing prose at ${scene.name}`);
      for (const choice of scene.choices) assert.match(choice.label, /^Vi\s+\S/u, 'A choice is a group action; the reader supplies its letter badge');
    }
  }
});

for (const slug of slugs) {
  test(`${slug}: every real player route reaches an ending and Back permits independent alternatives`, async () => {
    explore(await source(slug));
  });

  test(`${slug}: source, illustrated project, tiddler import and public reader preserve the same story`, async () => {
    const original = await source(slug);
    const [projectText, rowText, html] = await Promise.all([
      read(`stories/dilemmas/${slug}/project.json`),
      read(`stories/dilemmas/${slug}/story.json`),
      read(`stories/dilemmas/${slug}/index.html`)
    ]);
    const project = model.normalize(JSON.parse(projectText));
    assert.deepEqual(plain(model.validate(project)), []);
    assert.deepEqual(narrative(project), narrative(original), 'Building cannot change the choices or their consequences');
    assert.match(project.passages.find(scene => scene.id === project.start).image, /^data:image\/(?:png|jpeg|webp|avif);base64,/u, 'The opening artwork is embedded for offline reading');

    const rows = JSON.parse(rowText);
    assert.ok(Array.isArray(rows) && rows.length > 1, 'The editable download must contain separate scene tiddlers');
    const restored = model.fromWiki(storyStore(rows), model.storyTitle(project.id));
    assert.deepEqual(plain(model.validate(restored)), []);
    assert.deepEqual(narrative(restored), narrative(project));
    assert.equal(restored.metadata.classroom, true);

    const payload = model.normalize(publicPayload(html));
    assert.deepEqual(plain(model.validate(payload)), []);
    assert.deepEqual(narrative(payload), narrative(project));
    assert.equal(payload.metadata.classroom, true, 'Publishing preserves the classroom experience');
    assert.equal(payload.notes, '', 'Teacher notes are not reader content');
    assert.equal(payload.metadata.teaching, undefined, 'Teaching guidance stays outside the reader payload');
    if (original.notes) assert.equal(html.includes(original.notes), false, 'The authored notes must not leak into standalone HTML');
    assert.equal(payload.passages.find(scene => scene.id === payload.start).image, project.passages.find(scene => scene.id === project.start).image);
    explore(payload);
  });

  test(`${slug}: classroom styling does not expose added teacher notes when republished`, async () => {
    const project = await source(slug);
    const marker = `TEACHER_NOTES_PRIVATE_${slug}`;
    project.notes = marker;
    project.metadata.teacherGuide = {text: marker};
    project.passages[0].teacherNotes = marker;
    const output = publisher.publish(project, publishingWiki);
    assert.equal(output.includes(marker), false);
    assert.equal(publicPayload(output).metadata.classroom, true);
    assert.equal(project.notes, marker, 'Publication must retain the teacher notes in the author project');
  });
}

let JSDOM, VirtualConsole;
if (process.env.FORGE_STORY_DOM_MODULE) {
  ({JSDOM, VirtualConsole} = createRequire(import.meta.url)(process.env.FORGE_STORY_DOM_MODULE));
}
const domOptions = JSDOM ? {} : {skip: 'Set FORGE_STORY_DOM_MODULE to verify real HTML rendering and browser HTML reimport'};

for (const slug of slugs) {
  test(`${slug}: the actual published page renders choices, goes back, and reimports as an editable story`, domOptions, async () => {
    const html = await read(`stories/dilemmas/${slug}/index.html`);
    const payload = publicPayload(html), errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', error => errors.push(error.message));
    const dom = new JSDOM(html, {
      url: `https://dilemmas.test/${slug}/`,
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(window) {
        window.scrollTo = () => {};
        window.matchMedia = () => ({matches: false, addEventListener() {}, removeEventListener() {}});
      }
    });
    try {
      const document = dom.window.document;
      const buttons = () => [...document.querySelectorAll('#story .choices .choice')];
      const heading = () => document.querySelector('#story h1')?.textContent;
      const session = reader.createSession(payload);
      assert.equal(document.body.classList.contains('classroom-reader'), true);
      assert.equal(heading(), session.scene().name);
      assert.equal(buttons().length, 4);
      assert.ok(document.querySelector('#story .discussion'), 'The class can see the pause for discussion before clicking');
      assert.match(document.querySelector('#story .scene-artwork')?.getAttribute('src') || '', /^data:image\//u);

      while (!session.scene().ending) {
        const choice = session.choices()[0];
        session.choose(choice.id);
        buttons()[0].click();
        assert.equal(heading(), session.scene().name);
      }
      assert.equal(buttons().length, 0);
      assert.ok(document.querySelector('#story .try-another'), 'An ending invites exploring another choice');

      session.back();
      document.getElementById('back').click();
      assert.equal(heading(), session.scene().name);
      assert.ok(buttons().length >= 2);
      const alternative = session.choices()[1];
      session.choose(alternative.id);
      buttons()[1].click();
      assert.equal(heading(), session.scene().name, 'A different choice works after returning from an ending');

      const imported = interop.parseTwineHtml(html, dom.window.DOMParser);
      assert.deepEqual(plain(imported.warnings), []);
      assert.deepEqual(plain(model.validate(imported.project)), []);
      assert.deepEqual(narrative(imported.project), narrative(payload));
      assert.equal(imported.project.metadata.classroom, true);
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(errors, [], 'The exported reader must run without script or rendering errors');
    } finally {
      dom.window.close();
    }
  });
}
