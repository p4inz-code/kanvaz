/* Profiles: colour, optional PIN, and that the PIN hash never leaves the main process. Run by npm run validate. */
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var P = require('../src/profiles.js');
var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kz-prof-'));
try {
  var list = P.listProfiles(dir);
  assert.strictEqual(list.length, 1, 'a first profile is made');
  assert.ok(/^#[0-9a-f]{6}$/i.test(list[0].colour), 'it has a colour');
  assert.strictEqual(list[0].hasPin, false, 'no PIN by default');
  var a = list[0].id, b = P.createProfile(dir, 'Studio').id;
  assert.notStrictEqual(P.listProfiles(dir)[1].colour, P.listProfiles(dir)[0].colour, 'each new profile gets its own colour');
  assert.ok(P.updateProfileMeta(dir, b, { colour: '#112233' }).ok && P.listProfiles(dir)[1].colour === '#112233', 'colour can be changed');
  assert.ok(!P.updateProfileMeta(dir, b, { colour: 'javascript:1' }).ok || P.listProfiles(dir)[1].colour === '#112233', 'a bad colour is ignored');
  /* PIN */
  assert.strictEqual(P.setPin(dir, b, 'abc').ok, false, 'letters are not a PIN');
  assert.strictEqual(P.setPin(dir, b, '123').ok, false, 'too short');
  assert.strictEqual(P.setPin(dir, b, '123456789').ok, false, 'too long');
  assert.ok(P.setPin(dir, b, '4821').ok, 'a 4 digit PIN is set');
  assert.strictEqual(P.listProfiles(dir)[1].hasPin, true);
  var raw = fs.readFileSync(path.join(dir, 'profiles', 'manifest.json'), 'utf8');
  assert.ok(raw.indexOf('4821') === -1, 'the PIN is not stored in the clear');
  assert.ok(/pinHash/.test(raw) && /pinSalt/.test(raw), 'a salted hash is stored');
  assert.ok(!/pinHash|pinSalt/.test(JSON.stringify(P.listProfiles(dir))), 'the renderer never sees the hash');
  assert.ok(!/pinHash|pinSalt/.test(JSON.stringify(P.getActiveProfile(dir))), 'nor in the active profile');
  assert.strictEqual(P.switchProfile(dir, b).ok, false, 'switching to a locked profile needs the PIN');
  assert.strictEqual(P.switchProfile(dir, b).needsPin, true);
  assert.strictEqual(P.switchProfile(dir, b, '0000').ok, false, 'a wrong PIN is refused');
  assert.ok(P.switchProfile(dir, b, '4821').ok, 'the right PIN switches');
  assert.strictEqual(P.getActiveProfile(dir).id, b);
  assert.strictEqual(P.setPin(dir, b, null, 'wrong').ok, false, 'removing a PIN needs the current one');
  assert.ok(P.setPin(dir, b, null, '4821').ok && P.listProfiles(dir)[1].hasPin === false, 'the PIN can be removed');
  assert.ok(P.switchProfile(dir, a).ok, 'an unlocked profile switches freely');
  assert.strictEqual(P.verifyPin(dir, a, 'x').ok, true, 'no PIN means verified');
  console.log('profiles-test: all passed');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
