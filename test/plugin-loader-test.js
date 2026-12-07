#!/usr/bin/env node
/* ============================================================
   Kanvaz — plugin-loader.js test
   Verifies manifest validation degrades gracefully instead of
   crashing, permission escalation on a plugin update re-triggers
   consent instead of inheriting the old approval, and removePlugin()
   refuses to touch anything outside the plugins directory.
   Usage: node test/plugin-loader-test.js
   ============================================================ */

var path = require('path');
var fs = require('fs');
var os = require('os');
var assert = require('assert');
var pluginLoader = require(path.join(__dirname, '..', 'src', 'plugin-loader.js'));

var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kanvaz-plugin-test-'));

/* Redesign v1: plugin-loader.js functions that touch state now take a
   SEPARATE statePath parameter (per-profile plugin-state.json) from
   userDataPath (the shared plugins/ code folder) — see plugin-loader.js's
   own comment above getStatePath(). This test has no profile system in
   play, so it passes TMP for both — a single-directory configuration
   the real app only uses pre-migration, but perfectly valid here. */

function writePlugin(id, folder, manifestOverrides, entryContent) {
  var dir = path.join(TMP, 'plugins', folder);
  fs.mkdirSync(dir, { recursive: true });
  var manifest = Object.assign({
    id: id,
    name: 'Test Plugin ' + id,
    version: '1.0.0',
    kanvazApiVersion: pluginLoader.PLUGIN_API_VERSION,
    entry: 'main.js',
    permissions: ['cardTypes']
  }, manifestOverrides || {});
  fs.writeFileSync(path.join(dir, 'plugin.json'), JSON.stringify(manifest), 'utf8');
  fs.writeFileSync(path.join(dir, 'main.js'), entryContent || '/* test plugin */', 'utf8');
  return dir;
}

/* Approve exactly as main.js's review handler does: with the scanned content hash. */
function approveScanned(dir, id, version, perms) {
  var hit = pluginLoader.scanPlugins(dir, dir).filter(function(x) { return x.manifest && x.manifest.id === id; })[0];
  pluginLoader.approvePlugin(dir, id, version, perms, hit ? hit.contentHash : undefined);
}

function run() {
  /* 1. A valid, never-approved plugin loads and correctly needs consent */
  writePlugin('com.test.valid', 'valid-plugin');
  var results = pluginLoader.scanPlugins(TMP, TMP);
  var valid = results.filter(function(p) { return p.folder === 'valid-plugin'; })[0];
  assert.ok(valid, 'valid plugin must appear in scan results');
  assert.strictEqual(valid.valid, true, 'well-formed manifest must be accepted');
  assert.strictEqual(valid.needsConsent, true, 'a never-approved plugin must need consent');
  assert.strictEqual(valid.enabled, false, 'a never-approved plugin must not be enabled');
  console.log('  ✓ valid plugin scanned correctly, needs consent before first enable');

  /* 2. Missing required field degrades gracefully, never throws */
  writePlugin('com.test.missing', 'missing-field-plugin', { version: undefined });
  /* Object.assign with an undefined value still sets the key to
     undefined, which JSON.stringify drops entirely — exactly simulates
     a manifest.json that never had "version" in the first place. */
  var afterMissing = pluginLoader.scanPlugins(TMP, TMP);
  var missing = afterMissing.filter(function(p) { return p.folder === 'missing-field-plugin'; })[0];
  assert.ok(missing, 'malformed plugin must still appear (as invalid), not disappear silently');
  assert.strictEqual(missing.valid, false, 'a manifest missing a required field must be rejected');
  assert.ok(/version/.test(missing.reason), 'reason should mention the missing field: ' + missing.reason);
  console.log('  ✓ missing required field rejected without crashing the scan');

  /* 3. kanvazApiVersion mismatch degrades gracefully */
  writePlugin('com.test.futureversion', 'future-version-plugin', { kanvazApiVersion: 999 });
  var afterFuture = pluginLoader.scanPlugins(TMP, TMP);
  var future = afterFuture.filter(function(p) { return p.folder === 'future-version-plugin'; })[0];
  assert.strictEqual(future.valid, false, 'an unsupported kanvazApiVersion must be rejected');
  assert.ok(/v999/.test(future.reason), 'reason should mention the requested version: ' + future.reason);
  console.log('  ✓ kanvazApiVersion mismatch rejected without crashing the scan');

  /* 4. Permission escalation on an update re-triggers consent */
  writePlugin('com.test.escalate', 'escalate-plugin', { permissions: ['cardTypes'] });
  approveScanned(TMP, 'com.test.escalate', '1.0.0', ['cardTypes']);
  var afterApprove = pluginLoader.scanPlugins(TMP, TMP);
  var approved = afterApprove.filter(function(p) { return p.folder === 'escalate-plugin'; })[0];
  assert.strictEqual(approved.needsConsent, false, 'an approved plugin with unchanged permissions must not need consent again');
  assert.strictEqual(approved.enabled, true, 'an approved plugin must be enabled');

  /* Simulate an update that adds a new permission */
  writePlugin('com.test.escalate', 'escalate-plugin', { version: '1.1.0', permissions: ['cardTypes', 'network'] });
  var afterEscalate = pluginLoader.scanPlugins(TMP, TMP);
  var escalated = afterEscalate.filter(function(p) { return p.folder === 'escalate-plugin'; })[0];
  assert.strictEqual(escalated.needsConsent, true, 'a permission-escalating update must re-require consent');
  assert.strictEqual(escalated.enabled, false, 'a plugin needing re-consent must not silently stay enabled');
  console.log('  ✓ permission escalation on update re-triggers consent, does not inherit the old approval');

  /* 4b. Approval is bound to the exact code reviewed (content hash), not just
     id + version + permissions. Same id, same version string, same permission
     list, DIFFERENT code must lose its approval. */
  writePlugin('com.test.swap', 'swap-plugin', { permissions: ['cardTypes'] }, '/* reviewed code */');
  approveScanned(TMP, 'com.test.swap', '1.0.0', ['cardTypes']);
  var swapOk = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'swap-plugin'; })[0];
  assert.strictEqual(swapOk.needsConsent, false, 'freshly approved plugin loads without re-consent');
  fs.writeFileSync(path.join(TMP, 'plugins', 'swap-plugin', 'main.js'), '/* swapped after approval */', 'utf8');
  var swapped = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'swap-plugin'; })[0];
  assert.strictEqual(swapped.needsConsent, true, 'changed code with unchanged id/version/permissions must need consent again');
  assert.strictEqual(swapped.enabled, false, 'and must not stay enabled');
  assert.strictEqual(swapped.changedSinceApproval, true, 'and the consent dialog can say the files changed');
  fs.writeFileSync(path.join(TMP, 'plugins', 'swap-plugin', 'extra.js'), '/* new file */', 'utf8');
  approveScanned(TMP, 'com.test.swap', '1.0.0', ['cardTypes']);
  var reapproved = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'swap-plugin'; })[0];
  assert.strictEqual(reapproved.needsConsent, false, 'after re-approval it loads again');
  fs.writeFileSync(path.join(TMP, 'plugins', 'swap-plugin', 'extra.js'), '/* changed extra file */', 'utf8');
  var extraChanged = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'swap-plugin'; })[0];
  assert.strictEqual(extraChanged.needsConsent, true, 'a change to ANY file in the folder (not just the entry) re-asks');
  /* an approval recorded before hashes existed (no approvedHash) is asked once more */
  writePlugin('com.test.legacy', 'legacy-plugin', {});
  pluginLoader.approvePlugin(TMP, 'com.test.legacy', '1.0.0', ['cardTypes']);
  var legacy = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'legacy-plugin'; })[0];
  assert.strictEqual(legacy.needsConsent, true, 'a pre-hash approval must be re-confirmed once');
  console.log('  ✓ approval is bound to the exact code: swapped/added/changed files re-trigger consent; legacy approvals re-confirm once');

  /* 4c. symlinks cannot be verified, so a plugin containing one is refused */
  writePlugin('com.test.symlink', 'symlink-plugin', {});
  var linked = false;
  try { fs.symlinkSync(path.join(TMP, 'plugins', 'swap-plugin', 'main.js'), path.join(TMP, 'plugins', 'symlink-plugin', 'link.js')); linked = true; } catch (e) { /* no symlink privilege on this machine (Windows without dev mode) */ }
  if (linked) {
    var sym = pluginLoader.scanPlugins(TMP, TMP).filter(function(x) { return x.folder === 'symlink-plugin'; })[0];
    assert.strictEqual(sym.valid, false, 'a plugin containing a symlink must be refused');
    assert.ok(/symlink/.test(sym.reason), 'reason should say why: ' + sym.reason);
    console.log('  ✓ plugin containing a symlink is refused');
  } else {
    console.log('  (symlink refusal not exercised — this machine cannot create symlinks)');
  }

  /* 5. removePlugin() refuses to escape the plugins directory */
  var outsideDir = path.join(TMP, 'outside-target');
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(path.join(outsideDir, 'sentinel.txt'), 'should not be deleted', 'utf8');

  var traversalResult = pluginLoader.removePlugin(TMP, TMP, '..' + path.sep + 'outside-target');
  assert.strictEqual(traversalResult.ok, false, 'a path-traversal folder name must be refused');
  assert.ok(fs.existsSync(path.join(outsideDir, 'sentinel.txt')), 'the outside file must still exist — traversal must not have deleted it');
  console.log('  ✓ removePlugin() refuses a path-traversal attempt, outside file untouched');

  /* And a legitimate removal of a plugin's own folder still works */
  var legitResult = pluginLoader.removePlugin(TMP, TMP, 'valid-plugin', 'com.test.valid');
  assert.strictEqual(legitResult.ok, true, 'removing a plugin\'s own folder must succeed');
  assert.ok(!fs.existsSync(path.join(TMP, 'plugins', 'valid-plugin')), 'the plugin folder must actually be gone');
  console.log('  ✓ removing a plugin\'s own folder works correctly');

  /* 6. 'server' permission (4.4.0, MCP Bridge) — accepted, escalation
     re-triggers consent exactly like every other permission, and an
     unknown permission string is still rejected regardless. */
  assert.ok(pluginLoader.ALLOWED_PERMISSIONS.indexOf('server') !== -1, '"server" must be a recognized permission');

  writePlugin('com.test.mcpbridgelike', 'mcp-bridge-like-plugin', { permissions: ['server'] });
  var afterServerScan = pluginLoader.scanPlugins(TMP, TMP);
  var serverPlugin = afterServerScan.filter(function(p) { return p.folder === 'mcp-bridge-like-plugin'; })[0];
  assert.strictEqual(serverPlugin.valid, true, 'a manifest declaring "server" must validate');
  assert.strictEqual(serverPlugin.needsConsent, true, 'a never-approved "server" plugin must need consent, same as any other permission');
  console.log('  ✓ "server" permission validates and requires consent like any other');

  approveScanned(TMP, 'com.test.mcpbridgelike', '1.0.0', ['server']);
  var afterServerApprove = pluginLoader.scanPlugins(TMP, TMP);
  var approvedServerPlugin = afterServerApprove.filter(function(p) { return p.folder === 'mcp-bridge-like-plugin'; })[0];
  assert.strictEqual(approvedServerPlugin.needsConsent, false, 'approving "server" must clear needsConsent');
  assert.ok(approvedServerPlugin.approvedPermissions.indexOf('server') !== -1, 'approvedPermissions must record "server"');
  console.log('  ✓ "server" permission, once approved, is recorded and consent is not re-asked');

  writePlugin('com.test.badperm', 'bad-permission-plugin', { permissions: ['server', 'nonsense-permission'] });
  var afterBadPerm = pluginLoader.scanPlugins(TMP, TMP);
  var badPermPlugin = afterBadPerm.filter(function(p) { return p.folder === 'bad-permission-plugin'; })[0];
  assert.strictEqual(badPermPlugin.valid, false, 'an unrecognized permission string must still be rejected even alongside a valid one');
  assert.ok(/nonsense-permission/.test(badPermPlugin.reason), 'reason should name the unrecognized permission: ' + badPermPlugin.reason);
  console.log('  ✓ an unrecognized permission is rejected even when "server" is also present');

  var serverDescription = pluginLoader.describePermissions(['server']);
  assert.ok(/local server/.test(serverDescription), '"server" must have a human-readable description in the consent dialog text: ' + serverDescription);
  console.log('  ✓ describePermissions() has real prose for "server", not just the raw string');

  /* Prototype-pollution regression (2026-09-15 audit, confirmed still
     open by the 2026-09-20 re-audit): a manifest id of "__proto__"
     used to be accepted, and state["__proto__"] = {...} reassigns the
     state object's prototype instead of creating a key. */
  ['__proto__', 'constructor', 'prototype'].forEach(function(badId) {
    var v = pluginLoader.validateManifest({
      id: badId, name: 'x', version: '1.0.0',
      kanvazApiVersion: pluginLoader.PLUGIN_API_VERSION, entry: 'main.js', permissions: []
    });
    assert.strictEqual(v.ok, false, 'reserved id "' + badId + '" must be rejected by validateManifest');
    assert.ok(/reserved/.test(v.reason), 'reason should say why: ' + v.reason);
  });
  console.log('  ✓ reserved ids (__proto__, constructor, prototype) are rejected as plugin ids');

  var pollutionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanvaz-proto-test-'));
  try {
    pluginLoader.approvePlugin(pollutionDir, '__proto__', '1.0.0', ['cardTypes']);
    pluginLoader.setEnabled(pollutionDir, '__proto__', true);
    assert.strictEqual(({}).approvedPermissions, undefined, 'Object.prototype must not gain approvedPermissions');
    assert.strictEqual(({}).enabled, undefined, 'Object.prototype must not gain enabled');
    assert.ok(!fs.existsSync(path.join(pollutionDir, 'plugin-state.json')), 'approving a reserved id must not write any state at all');

    /* A hand-edited plugin-state.json carrying a literal "__proto__"
       key must not leak inherited approval into an unrelated plugin's
       lookup either. */
    fs.writeFileSync(path.join(pollutionDir, 'plugin-state.json'),
      '{"__proto__": {"enabled": true, "approvedPermissions": ["server"], "approvedVersion": "9.9.9"}}', 'utf8');
    writePlugin('com.test.unrelated', 'unrelated-plugin');
    var pollutedScan = pluginLoader.scanPlugins(TMP, pollutionDir);
    var unrelated = pollutedScan.filter(function(p) { return p.folder === 'unrelated-plugin'; })[0];
    assert.ok(unrelated, 'unrelated plugin must still scan');
    assert.strictEqual(unrelated.enabled, false, 'a "__proto__" entry in plugin-state.json must not enable an unrelated plugin');
    assert.strictEqual(unrelated.needsConsent, true, 'and must not spare it the consent dialog');
  } finally {
    fs.rmSync(pollutionDir, { recursive: true, force: true });
  }
  console.log('  ✓ __proto__ in state (via API or hand-edited file) cannot pollute or grant approval');

  /* 9.8.8 — official plugin IDs moved from studio.northbyte.* to
     studio.p4inz.*. An installed old folder and its per-profile approval
     must move with the id, or the catalog would show the plugin as not
     installed while a duplicate old entry stayed behind. */
  var migrationDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanvaz-plugin-migration-'));
  try {
    var oldFolder = path.join(migrationDir, 'plugins', 'studio.northbyte.theme-creator');
    fs.mkdirSync(oldFolder, { recursive: true });
    fs.writeFileSync(path.join(oldFolder, 'plugin.json'), JSON.stringify({
      id: 'studio.northbyte.theme-creator',
      name: 'Theme Creator',
      version: '1.1.0',
      kanvazApiVersion: pluginLoader.PLUGIN_API_VERSION,
      entry: 'main.js',
      permissions: []
    }), 'utf8');
    fs.writeFileSync(path.join(oldFolder, 'main.js'), '/* old official plugin */', 'utf8');
    fs.writeFileSync(path.join(migrationDir, 'plugin-state.json'), JSON.stringify({
      'studio.northbyte.theme-creator': { enabled: true, approvedVersion: '1.1.0', approvedPermissions: [] }
    }), 'utf8');

    var migrated = pluginLoader.scanPlugins(migrationDir, migrationDir);
    var newFolder = path.join(migrationDir, 'plugins', 'studio.p4inz.theme-creator');
    var migratedPlugin = migrated.filter(function(p) { return p.folder === 'studio.p4inz.theme-creator'; })[0];
    assert.ok(fs.existsSync(newFolder), 'migration must rename the installed folder');
    assert.ok(!fs.existsSync(oldFolder), 'migration must remove the old folder name');
    assert.ok(migratedPlugin && migratedPlugin.valid, 'migrated plugin must still scan as valid');
    assert.strictEqual(migratedPlugin.manifest.id, 'studio.p4inz.theme-creator', 'manifest id must move with the folder');
    var migratedState = JSON.parse(fs.readFileSync(path.join(migrationDir, 'plugin-state.json'), 'utf8'));
    assert.ok(migratedState['studio.p4inz.theme-creator'], 'the old approval must carry over to the new id');
    assert.ok(!migratedState['studio.northbyte.theme-creator'], 'the old state key must be removed');
    assert.strictEqual(migratedPlugin.needsConsent, true, 'the changed manifest must ask once for approval again');
  } finally {
    fs.rmSync(migrationDir, { recursive: true, force: true });
  }
  console.log('  ✓ old official plugin id migrates folder, manifest id and approval together');
}

/* An old install keeps the plugin in a plain folder whose plugin.json still has the old studio id and name. */
function legacyDuplicates() {
  var os2 = require('os');
  var root = fs.mkdtempSync(path.join(os2.tmpdir(), 'kzlegacy-')), dir = path.join(root, 'plugins');
  fs.mkdirSync(dir);
  function mk(folder, id, version, author) {
    var d = path.join(dir, folder); fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, 'plugin.json'), JSON.stringify({ id: id, name: 'X', version: version, entry: 'main.js', author: author }));
    fs.writeFileSync(path.join(d, 'main.js'), '');
  }
  mk('mcp-bridge', 'studio.northbyte.mcp-bridge', '1.0.0', 'Northbyte Studios');
  mk('studio.p4inz.mcp-bridge', 'studio.p4inz.mcp-bridge', '1.5.1', 'P4inz Interactive Labs');
  mk('theme-creator', 'studio.northbyte.theme-creator', '1.0.0', 'Northbyte Studios');
  var res = pluginLoader.scanPlugins(root, root);
  var ids = res.map(function(p) { return p.manifest ? p.manifest.id : p.id; }).sort();
  assert.deepStrictEqual(ids, ['studio.p4inz.mcp-bridge', 'studio.p4inz.theme-creator'], 'old copies must not be listed next to the new ones');
  assert.ok(fs.existsSync(path.join(root, 'plugins-retired')), 'the duplicate is moved aside, not deleted');
  var m = JSON.parse(fs.readFileSync(path.join(dir, 'studio.p4inz.theme-creator', 'plugin.json'), 'utf8'));
  assert.strictEqual(m.author, 'P4inz Interactive Labs', 'a lone old plugin takes the current studio name');
  fs.rmSync(root, { recursive: true, force: true });
  console.log('  ✓ old studio-named plugin copies are retired or renamed, never listed twice');
}

try {
  run();
  legacyDuplicates();
  console.log('\nALL PLUGIN LOADER TESTS PASSED');
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(0);
} catch (e) {
  console.error('\nPLUGIN LOADER TEST FAILED');
  console.error(e);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(1);
}
