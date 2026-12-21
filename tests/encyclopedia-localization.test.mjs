import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TiddlyWiki } = require('tiddlywiki');
const prefix = '$:/themes/theophile.dev/encyclopedia/';
const load = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

test('Encyclopedia renders Danish and English menus from the wiki language', async () => {
  const tw = TiddlyWiki();
  tw.boot.argv = ['--version'];
  await new Promise(resolve => tw.boot.boot(resolve));
  const wiki = tw.wiki;
  for (const fields of [
    ...load('editions/encyclopedia/tiddlers/demo.json'),
    ...load('editions/shared/libraries.json'),
    load('themes/encyclopedia/dist/theme.json')
  ]) wiki.addTiddler(fields);
  wiki.registerPluginTiddlers('theme');
  wiki.readPluginInfo();
  wiki.unpackPluginTiddlers();

  const language = code => wiki.addTiddler({ title: '$:/language', text: '$:/languages/' + code });
  const render = (name = 'Menu') => wiki.renderText('text/html', 'text/vnd.tiddlywiki',
    '\\import [all[shadows+tiddlers]tag[$:/tags/Global]]\n{{' + prefix + 'ui/' + name + '}}');
  const query = text => wiki.addTiddler({ title: '$:/temp/encyclopedia/search', text });
  const assertLabels = (html, labels) => labels.forEach(label => assert.ok(html.includes(label), label));

  language('da-DK');
  let html = render();
  assertLabels(html, ['placeholder="Søg"', '>Forside<', '>Emner<', '>Senest ændret<',
    '>Udseende<', '>Lys<', '>Mørk<', '>Terminal<', '>TiddlyWiki-fællesskabet<',
    'href="#HUWiki%20Community"']);
  assert.doesNotMatch(html, />Home<|>Topics<|>Recently changed<|>Appearance<|placeholder="Search"/);
  query('stjerner');
  assert.match(render(), /2 resultater for »stjerner«/);
  query('qzxqzxqzx');
  assert.match(render(), /Ingen resultater/);
  assert.match(render(), /Prøv et andet ord/);
  assert.match(render('TopBar'), /Gå til forsiden/);
  query('');
  wiki.addTiddler({ title: '$:/state/encyclopedia/menu-fold/' + prefix + 'menu/topics', text: 'open' });
  assert.match(render(), /Stjernehimlen/);

  language('en-GB');
  html = render();
  assertLabels(html, ['placeholder="Search"', '>Home<', '>Topics<', '>Recently changed<',
    '>Appearance<', '>Light<', '>Dark<', '>Terminal<', '>TiddlyWiki Community<']);
  language('da-DK');
  assert.match(render(), />Forside</);
  wiki.addTiddler({ title: prefix + 'config/search-placeholder', text: 'Find en artikel' });
  assert.match(render(), /placeholder="Find en artikel"/);
});
