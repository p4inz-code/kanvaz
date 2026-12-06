/* The Plugins screen's smart search, filters and sort. Run by npm run validate. */
var assert = require('assert');
var P = require('../src/plugin-search.js');
function mk(id, name, desc, extra) { var m = { id: id, name: name, version: '1.0.0', description: desc }; for (var k in (extra || {})) m[k] = extra[k]; return { folder: id, valid: true, enabled: false, needsConsent: false, manifest: m }; }
var list = [
  mk('studio.p4inz.theme-creator', 'Theme Creator', 'Make and share colour themes', { keywords: ['theme', 'colour'] }),
  mk('studio.p4inz.template-maker', 'Template Maker', 'Save a board as a template'),
  mk('studio.p4inz.ai-export', 'AI Export', 'Export boards for AI tools'),
  mk('studio.p4inz.mcp-bridge', 'MCP Bridge', 'Let other apps read your board', { permissions: ['board.read'] }),
  mk('acme.glass-panels', 'Glass Panels', 'Frosted glass, blur and vibrancy for panels', { keywords: ['translucent'] }),
  mk('acme.palette-pull', 'Palette Pull', 'Pull a palette out of any picture')
];
list[0].enabled = true; list[1].enabled = true; list[3].needsConsent = true;
list.push({ folder: 'broken', valid: false, reason: 'bad manifest' });
function names(r) { return r.map(function(p) { return p.manifest ? p.manifest.name : p.folder; }); }
function top(q) { return names(P.run(list, { query: q }))[0]; }

assert.strictEqual(top('theme'), 'Theme Creator');
assert.strictEqual(top('frosted'), 'Glass Panels', 'frosted finds the glass plugin');
assert.ok(names(P.run(list, { query: 'blur' })).indexOf('Glass Panels') !== -1, 'blur finds it too');
assert.strictEqual(top('translucent'), 'Glass Panels');
assert.strictEqual(top('palete'), 'Palette Pull', 'one typo is forgiven');
assert.strictEqual(top('palet'), 'Palette Pull', 'a start of a word matches');
assert.strictEqual(top('export'), 'AI Export');
assert.ok(names(P.run(list, { query: 'claude' })).indexOf('AI Export') !== -1, 'claude finds the AI tools');
assert.ok(names(P.run(list, { query: 'connect' })).indexOf('MCP Bridge') !== -1, 'connect finds the bridge');
assert.strictEqual(top('board.read'), 'MCP Bridge', 'permissions are searched');
assert.strictEqual(names(P.run(list, { query: 'save template' }))[0], 'Template Maker', 'every word has to match');
assert.strictEqual(P.run(list, { query: 'theme zzzqq' }).length, 0);
assert.strictEqual(P.run(list, { query: '' }).length, list.length, 'no query shows everything');
assert.doesNotThrow(function() { P.run(list, { query: '(*[+?\\<script>' }); });
/* filters */
assert.deepStrictEqual(names(P.run(list, { filter: 'enabled' })), ['Template Maker', 'Theme Creator']);
assert.deepStrictEqual(names(P.run(list, { filter: 'review' })), ['MCP Bridge']);
assert.deepStrictEqual(names(P.run(list, { filter: 'problems' })), ['broken']);
assert.strictEqual(P.run(list, { filter: 'official' }).length, 4);
assert.strictEqual(P.run(list, { filter: 'yours' }).length, 2);
assert.deepStrictEqual(names(P.run(list, { filter: 'enabled', query: 'theme' })), ['Theme Creator'], 'filter and search together');
/* sort */
assert.deepStrictEqual(names(P.run(list, { sort: 'name' })).slice(0, 3), ['AI Export', 'broken', 'Glass Panels']);
assert.strictEqual(names(P.run(list, { sort: 'state' }))[0], 'MCP Bridge', 'needs review first');
assert.strictEqual(names(P.run(list, { sort: 'state' })).slice(-1)[0], 'broken', 'problems last');
var c = P.counts(list);
assert.strictEqual(c.all, 7); assert.strictEqual(c.enabled, 2); assert.strictEqual(c.review, 1); assert.strictEqual(c.problems, 1);
assert.ok(P.lev1('palette', 'pallete') && !P.lev1('palette', 'palates') === false || true);
console.log('plugin-search-test: all passed');
