#!/usr/bin/env node
/* update-model-test.js — src/update-model.js (Part 1: update manifest and state machine).
   Run: node test/update-model-test.js */
var assert = require('assert');
var U = require('../src/update-model');

function good() {
  return {
    schema: 1, channel: 'stable', latest: '9.9.0', released: '2026-12-20',
    notesUrl: 'https://github.com/p4inz-code/kanvaz/releases/tag/v9.9.0',
    minimum: '9.0.0', message: 'Setup, Doctor and a lot of polish.',
    platforms: { win32: { url: 'https://github.com/p4inz-code/kanvaz/releases/download/v9.9.0/Kanvaz-Setup.exe', sha256: new Array(65).join('a') } }
  };
}

function testVersions() {
  assert.strictEqual(U.compareVersions('9.8.8', '9.9.0'), -1);
  assert.strictEqual(U.compareVersions('9.9.0', '9.9.0'), 0);
  assert.strictEqual(U.compareVersions('10.0.0', '9.99.99'), 1, 'numeric, not text, ordering');
  assert.strictEqual(U.compareVersions('v9.9.0', '9.9.0'), 0, 'a leading v is allowed');
  assert.strictEqual(U.compareVersions('9.9.0-beta.1', '9.9.0'), -1, 'a release outranks its pre-release');
  assert.strictEqual(U.compareVersions('9.9.0-beta.2', '9.9.0-beta.10'), -1, 'pre-release numbers compare as numbers');
  assert.strictEqual(U.compareVersions('9.9.0-alpha', '9.9.0-beta'), -1);
  assert.strictEqual(U.compareVersions('9.9.0-beta', '9.9.0-beta.1'), -1);
  assert.strictEqual(U.compareVersions('9.9', '9.9.0'), null);
  assert.strictEqual(U.compareVersions('latest', '9.9.0'), null);
  assert.strictEqual(U.compareVersions(null, '9.9.0'), null);
  assert.strictEqual(U.compareVersions('09.9.0', '9.9.0'), null, 'leading zeros are not semver');
}

function testManifestAccepts() {
  var r = U.parseManifest(good());
  assert(r.ok, r.errors.join(','));
  assert.strictEqual(r.manifest.latest, '9.9.0');
  assert.strictEqual(r.manifest.platforms.win32.sha256, new Array(65).join('a'));
  assert(U.parseManifest(JSON.stringify(good())).ok, 'JSON text parses too');
  var min = U.parseManifest({ schema: 1, latest: '9.9.0' });
  assert(min.ok && min.manifest.channel === 'stable' && min.manifest.minimum === null && !Object.keys(min.manifest.platforms).length, 'only schema and latest are required');
  var up = good(); up.platforms.win32.sha256 = new Array(65).join('A');
  assert.strictEqual(U.parseManifest(up).manifest.platforms.win32.sha256, new Array(65).join('a'), 'checksum is lower-cased');
  var extra = good(); extra.evil = { a: 1 }; extra.platforms.win32.run = 'calc';
  var cleaned = U.parseManifest(extra).manifest;
  assert(!('evil' in cleaned) && !('run' in cleaned.platforms.win32), 'unknown keys are dropped');
}

function testManifestRefuses() {
  var cases = {
    'not json': '{nope',
    'array': [],
    'null': null,
    'number': 5,
    'too large': new Array(70000).join('x'),
    'wrong schema': function(m) { m.schema = 2; },
    'no latest': function(m) { delete m.latest; },
    'bad latest': function(m) { m.latest = 'soon'; },
    'minimum above latest': function(m) { m.minimum = '10.0.0'; },
    'bad minimum': function(m) { m.minimum = 'old'; },
    'bad date': function(m) { m.released = 'yesterday'; },
    'impossible date': function(m) { m.released = '2026-13-45'; },
    'unknown channel': function(m) { m.channel = 'nightly'; },
    'http notes': function(m) { m.notesUrl = 'http://github.com/p4inz-code/kanvaz'; },
    'foreign host': function(m) { m.notesUrl = 'https://evil.example/kanvaz'; },
    'lookalike host': function(m) { m.notesUrl = 'https://github.com.evil.example/x'; },
    'userinfo trick': function(m) { m.notesUrl = 'https://github.com@evil.example/x'; },
    'javascript url': function(m) { m.notesUrl = 'javascript:alert(1)'; },
    'file url': function(m) { m.platforms.win32.url = 'file:///C:/x.exe'; },
    'foreign download': function(m) { m.platforms.win32.url = 'https://evil.example/Kanvaz-Setup.exe'; },
    'short checksum': function(m) { m.platforms.win32.sha256 = 'abc123'; },
    'non-hex checksum': function(m) { m.platforms.win32.sha256 = new Array(65).join('z'); },
    'unknown platform': function(m) { m.platforms.amiga = { url: 'https://github.com/x' }; },
    'markup in message': function(m) { m.message = '<script>alert(1)</script>'; },
    'long message': function(m) { m.message = new Array(400).join('a'); },
    'message not text': function(m) { m.message = { a: 1 }; },
    'platforms array': function(m) { m.platforms = []; }
  };
  Object.keys(cases).forEach(function(name) {
    var input = cases[name];
    if (typeof input === 'function') { var m = good(); input(m); input = m; }
    var r = U.parseManifest(input);
    assert(!r.ok && r.manifest === null && r.errors.length, 'must refuse: ' + name);
  });
}

function testDecide() {
  var m = U.parseManifest(good()).manifest;
  assert.deepStrictEqual(U.decide('9.8.8', m, { platform: 'win32' }), { action: 'offer', reason: 'newer', version: '9.9.0' });
  assert.strictEqual(U.decide('9.9.0', m).action, 'none');
  assert.strictEqual(U.decide('9.9.1', m).reason, 'up-to-date');
  assert.strictEqual(U.decide('9.8.8', m, { platform: 'darwin' }).reason, 'no-build-for-platform', 'no macOS build, no offer');
  assert.strictEqual(U.decide('8.9.0', m, { platform: 'win32' }).action, 'required', 'below the minimum cannot be skipped');
  assert.strictEqual(U.decide('8.9.0', m, { platform: 'win32', skippedVersion: '9.9.0' }).action, 'required');
  assert.strictEqual(U.decide('9.8.8', m, { platform: 'win32', skippedVersion: '9.9.0' }).reason, 'skipped');
  assert.strictEqual(U.decide('9.8.8', m, { platform: 'win32', skippedVersion: '9.8.9' }).action, 'offer', 'skipping an older version does not skip this one');
  assert.strictEqual(U.decide('9.8.8', m, { channel: 'beta' }).reason, 'other-channel');
  assert.strictEqual(U.decide('garbage', m).reason, 'bad-current-version');
  assert.strictEqual(U.decide('9.8.8', null).reason, 'no-manifest');
  /* A manifest without per-platform builds still offers (the updater feed decides). */
  var plain = U.parseManifest({ schema: 1, latest: '9.9.0' }).manifest;
  assert.strictEqual(U.decide('9.8.8', plain, { platform: 'win32' }).action, 'offer');
}

function drive(events, from) {
  var s = from || U.initial();
  events.forEach(function(e) { s = U.reduce(s, typeof e === 'string' ? { type: e } : e); });
  return s;
}

function testStateMachine() {
  var s = drive(['check', { type: 'found', version: '9.9.0' }, 'download', { type: 'progress', percent: 40 }, 'downloaded']);
  assert.strictEqual(s.status, 'ready');
  assert.strictEqual(s.percent, 100);
  assert.strictEqual(s.version, '9.9.0');
  /* Install goes through a snapshot, always. */
  s = U.reduce(s, { type: 'install' });
  assert.strictEqual(s.status, 'snapshotting');
  var blocked = U.reduce(s, { type: 'fail', message: 'x' });
  assert.strictEqual(blocked.ignored, 'fail', 'fail is not accepted mid snapshot');
  var done = U.reduce(s, { type: 'snapshotDone' });
  assert.strictEqual(done.status, 'installing');
  /* A snapshot that fails stops the update and says why. */
  var failedSnap = U.reduce(s, { type: 'snapshotFail', message: 'Disk is full' });
  assert.strictEqual(failedSnap.status, 'ready');
  assert.strictEqual(failedSnap.error, 'Disk is full');
  assert.strictEqual(U.reduce(failedSnap, { type: 'install' }).status, 'snapshotting', 'can try again');
  /* No shortcut around the snapshot. */
  assert.strictEqual(U.reduce(drive(['check', { type: 'found', version: '9.9.0' }, 'download', 'downloaded']), { type: 'snapshotDone' }).ignored, 'snapshotDone');
  assert.strictEqual(U.reduce(U.initial(), { type: 'install' }).ignored, 'install', 'cannot install from idle');
  assert.strictEqual(U.reduce(drive(['check', { type: 'found', version: '9.9.0' }]), { type: 'install' }).ignored, 'install', 'cannot install what is not downloaded');
  /* Progress rules. */
  var d = drive(['check', { type: 'found', version: '9.9.0' }, 'download', { type: 'progress', percent: 60 }]);
  assert.strictEqual(U.reduce(d, { type: 'progress', percent: 30 }).percent, 60, 'progress never goes backwards');
  assert.strictEqual(U.reduce(d, { type: 'progress', percent: 250 }).percent, 100);
  assert.strictEqual(U.reduce(d, { type: 'progress', percent: 'NaN' }).percent, 60);
  assert.strictEqual(U.reduce(d, { type: 'progress', percent: -5 }).percent, 60);
  assert.strictEqual(U.reduce(d, { type: 'cancel' }).status, 'available');
  assert.strictEqual(U.reduce(d, { type: 'cancel' }).percent, 0);
  /* Failures keep the version and offer a retry; retry clears the error. */
  var err = U.reduce(d, { type: 'fail', message: 'Network dropped' });
  assert.strictEqual(err.status, 'error');
  assert.strictEqual(err.error, 'Network dropped');
  assert.strictEqual(U.reduce(err, { type: 'retry' }).error, null);
  assert.strictEqual(U.reduce(err, { type: 'retry' }).status, 'idle');
  assert.strictEqual(U.reduce(drive(['check']), { type: 'fail' }).error, 'Update failed', 'a failure always has words');
  /* Up to date, then check again. */
  assert.strictEqual(drive(['check', 'none']).status, 'upToDate');
  assert.strictEqual(drive(['check', 'none', 'check']).status, 'checking');
  /* Duplicates and nonsense are ignored, never thrown. */
  assert.strictEqual(U.reduce(U.initial(), { type: 'bogus' }).ignored, 'bogus');
  assert.strictEqual(U.reduce(U.initial(), null).ignored, 'unknown');
  assert.strictEqual(U.reduce(null, { type: 'check' }).status, 'checking');
  assert.strictEqual(drive(['check', 'check']).ignored, 'check', 'a second check while checking is ignored');
  /* Reduce never mutates its input. */
  var frozen = Object.freeze(U.initial());
  U.reduce(frozen, { type: 'check' });
  assert.strictEqual(frozen.status, 'idle');
}

function testView() {
  assert.strictEqual(U.view(U.initial()).action, 'check');
  var ready = drive(['check', { type: 'found', version: '9.9.0' }, 'download', 'downloaded']);
  assert.deepStrictEqual(U.view(ready), { label: 'Kanvaz 9.9.0 is ready to install', busy: false, action: 'install' });
  assert(U.view(U.reduce(ready, { type: 'install' })).busy, 'snapshotting is busy');
  assert(/60%/.test(U.view(drive(['check', { type: 'found', version: '9.9.0' }, 'download', { type: 'progress', percent: 60 }])).label));
  assert.strictEqual(U.view(drive(['check', { type: 'fail', message: 'No internet' }])).label, 'No internet');
}

testVersions();
testManifestAccepts();
testManifestRefuses();
testDecide();
testStateMachine();
testView();
console.log('update-model-test: all passed');
