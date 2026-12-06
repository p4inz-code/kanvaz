/* Live check of rich text in the real app. Run: CDP_PORT=9334 node run.js rich-text-live-test.js
   Attacks the sanitizer with hostile input, then checks a card keeps its formatting through save and load, that the
   plain words stay in sync for search, and that switching back to plain keeps the words. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var attacks = [
    ['<script>alert(1)</script>ok', function(o) { return o === 'ok'; }],
    ['<img src=x onerror=alert(1)>hi', function(o) { return o === 'hi'; }],
    ['<a href="javascript:alert(1)">x</a>', function(o) { return o === 'x'; }],
    ['<a href="https://example.com/a?b=1" onclick="x()">l</a>', function(o) { return o === '<a href="https://example.com/a?b=1">l</a>'; }],
    ['<span style="background:url(http://evil/x.png);color:red">t</span>', function(o) { return o.indexOf('url') === -1 && o.indexOf('evil') === -1; }],
    ['<iframe src="http://evil"></iframe>safe', function(o) { return o === 'safe'; }],
    ['<svg onload=alert(1)><circle/></svg>z', function(o) { return o.indexOf('svg') === -1 && o.indexOf('onload') === -1; }],
    ['<b onmouseover="a()">b</b>', function(o) { return o === '<b>b</b>'; }],
    ['<style>*{display:none}</style>v', function(o) { return o === 'v'; }],
    ['<div style="position:fixed;top:0;left:0;width:100%;height:100%">cover</div>', function(o) { return o.indexOf('position') === -1; }],
    ['<span style="font-size:9999px">big</span>', function(o) { return o.indexOf('9999') === -1; }],
    ['<a href=" mailto:me@x.com">m</a>', function(o) { return o.indexOf('mailto:me@x.com') !== -1; }],
    ['<a href="file:///C:/Windows/system32">f</a>', function(o) { return o === 'f'; }],
    ['<a href="data:text/html,<script>x</script>">d</a>', function(o) { return o === 'd'; }],
    ['<li data-check="1">c</li>', function(o) { return o.indexOf('data-check="1"') !== -1; }],
    ['<p>a</p><p>b</p>', function(o) { return o === '<p>a</p><p>b</p>'; }]
  ];
  for (var i = 0; i < attacks.length; i++) {
    var out = await ev('KanvazRichText.sanitize(' + JSON.stringify(attacks[i][0]) + ')');
    check('sanitize ' + attacks[i][0].slice(0, 40), attacks[i][1](out), out);
  }
  var big = await ev("KanvazRichText.sanitize('<b>x</b>'.repeat(60000)).length");
  check('huge input is capped', big < 200000, String(big));
  check('plain text from rich keeps lists', (await ev("KanvazRichText.toPlain('<p>Hi</p><ul class=\"check\"><li data-check=\"1\">a</li><li data-check=\"0\">b</li></ul><ol><li>x</li><li>y</li></ol>')")) === 'Hi\n[x] a\n[ ] b\n1. x\n2. y');
  check('fromPlain makes paragraphs and escapes', (await ev("KanvazRichText.fromPlain('a<b\\n\\nc')")) === '<div>a&lt;b</div><div><br></div><div>c</div>');
  /* a card: switch to rich, type, save, reload */
  var r = JSON.parse(await ev("(function(){var c=KanvazCards.createNote(300,200);var el=document.getElementById(c.id);var ta=el.querySelector('textarea.note-body');ta.value='first line\\nsecond line';ta.dispatchEvent(new Event('input'));el.querySelector('.rich-toggle').click();var rb=el.querySelector('.rich-body');rb.focus();rb.innerHTML='<p><b>Bold</b> and <i>italic</i></p><ul class=\"check\"><li data-check=\"1\">done</li></ul>';rb.dispatchEvent(new Event('input'));window.__n=c.id;return JSON.stringify({id:c.id})})()"));
  await cdp.sleep(500);
  var st = JSON.parse(await ev("(function(){var c=KanvazCards.getAll()[window.__n];return JSON.stringify({rich:c.rich,text:c.text})})()"));
  check('rich html is saved on the card', /<b>Bold<\/b>/.test(st.rich) && /data-check="1"/.test(st.rich), st.rich);
  check('plain words stay in sync for search', st.text === 'Bold and italic\n[x] done', JSON.stringify(st.text));
  var found = await ev("KanvazCards.search('italic').length||JSON.stringify(KanvazCards.search('italic'))");
  check('search finds words inside rich text', !!found && found !== 0, String(found));
  var back = JSON.parse(await ev("(function(){var s=JSON.parse(JSON.stringify(KanvazCards.serialise()));var c=s.filter(function(x){return x.id===window.__n})[0];KanvazCards.deserialise(s);var el=document.getElementById(window.__n);return JSON.stringify({saved:!!c.rich,rendered:!!el.querySelector('.rich-body')&&el.querySelector('.rich-body').innerHTML.indexOf('<b>Bold</b>')!==-1,isRich:el.classList.contains('is-rich'),old:(function(){var o=JSON.parse(JSON.stringify(c));delete o.rich;return o.text})()})})()"));
  check('rich survives save and load', back.saved && back.rendered && back.isRich, JSON.stringify(back));
  check('an older Kanvaz still reads the plain words', back.old === 'Bold and italic\n[x] done', back.old);
  await ev("document.getElementById(window.__n).querySelector('.rich-toggle').click()");await cdp.sleep(200);
  var plain = JSON.parse(await ev("(function(){var c=KanvazCards.getAll()[window.__n];var el=document.getElementById(c.id);return JSON.stringify({rich:c.rich,text:c.text,ta:el.querySelector('textarea.note-body').value,shown:getComputedStyle(el.querySelector('textarea.note-body')).display})})()"));
  check('switching back to plain keeps the words', plain.rich === null && plain.ta === 'Bold and italic\n[x] done' && plain.shown !== 'none', JSON.stringify(plain));
  var tampered = await ev("(function(){var s=KanvazCards.serialise();var c=s[0];c.rich='<script>alert(1)</script><b>ok</b>';KanvazCards.deserialise(s);return KanvazCards.getAll()[c.id].rich})()");
  check('a hand-edited board cannot bring in a script', tampered === '<b>ok</b>', tampered);
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
