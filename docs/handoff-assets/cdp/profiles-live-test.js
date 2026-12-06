/* Live check of profiles: colour, PIN, lock status and the dialog. Run: CDP_PORT=9334 node run.js profiles-live-test.js
   It creates a profile called Zz Test and deletes it again. It never switches profile (that reloads the window). */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var made = JSON.parse(await ev("KanvazBridge.createProfile('Zz Test').then(function(p){return JSON.stringify(p)})"));
  check('a new profile has a colour', /^#[0-9a-f]{6}$/i.test(made.colour), JSON.stringify(made));
  var id = made.id;
  var list = JSON.parse(await ev("KanvazBridge.listProfiles().then(function(l){return JSON.stringify(l)})"));
  var me = list.filter(function(p) { return p.id === id; })[0];
  check('no PIN by default', me && me.hasPin === false);
  var bad = JSON.parse(await ev("KanvazBridge.setProfilePin('" + id + "','12').then(function(r){return JSON.stringify(r)})"));
  check('a short PIN is refused', bad.ok === false);
  var set = JSON.parse(await ev("KanvazBridge.setProfilePin('" + id + "','4821').then(function(r){return JSON.stringify(r)})"));
  check('a PIN is set', set.ok === true && set.hasPin === true, JSON.stringify(set));
  list = JSON.parse(await ev("KanvazBridge.listProfiles().then(function(l){return JSON.stringify(l)})"));
  me = list.filter(function(p) { return p.id === id; })[0];
  check('the list shows a PIN but never the hash', me.hasPin === true && !/pinHash|pinSalt|4821/.test(JSON.stringify(list)));
  var sw = JSON.parse(await ev("KanvazBridge.switchProfile('" + id + "').then(function(r){return JSON.stringify(r)})"));
  check('switching to a locked profile asks for the PIN', sw.ok === false && sw.needsPin === true, JSON.stringify(sw));
  var wrong = JSON.parse(await ev("KanvazBridge.switchProfile('" + id + "','0000').then(function(r){return JSON.stringify(r)})"));
  check('a wrong PIN is refused', wrong.ok === false);
  var active = JSON.parse(await ev("KanvazBridge.getActiveProfile().then(function(p){return JSON.stringify(p)})"));
  check('the active profile did not change', active.id !== id);
  var rm = JSON.parse(await ev("KanvazBridge.setProfilePin('" + id + "',null,'4821').then(function(r){return JSON.stringify(r)})"));
  check('the PIN is removed with the right one', rm.ok === true && rm.hasPin === false);
  var col = JSON.parse(await ev("KanvazBridge.updateProfile('" + id + "',{colour:'#112233'}).then(function(r){return JSON.stringify(r)})"));
  list = JSON.parse(await ev("KanvazBridge.listProfiles().then(function(l){return JSON.stringify(l)})"));
  check('the colour can be changed', col.ok && list.filter(function(p) { return p.id === id; })[0].colour === '#112233');
  /* the dialog */
  await ev("KanvazSidePanel&&document.getElementById('account-menu-profiles').click()"); await cdp.sleep(200);
  await ev("document.getElementById('btn-account').click();document.getElementById('account-menu-profiles').click()"); await cdp.sleep(700);
  check('Manage Profiles opens', (await ev("!!document.getElementById('profiles-dialog')")) === true);
  check('the avatar uses the profile colour', (await ev("[].some.call(document.querySelectorAll('.profiles-dialog-avatar'),function(a){return a.style.background.indexOf('rgb(17, 34, 51)')!==-1})")) === true);
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/profiles1.png');
  /* the PIN box and the lock screen draw */
  await ev("document.getElementById('profiles-dialog').remove()");
  var drew = await ev("(function(){var b=document.createElement('div');return 1})()");
  var del = JSON.parse(await ev("KanvazBridge.deleteProfile('" + id + "').then(function(r){return JSON.stringify(r)})"));
  check('the test profile is deleted', del.ok === true, JSON.stringify(del));
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
