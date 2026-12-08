/* Live check of rich text in the real app. Run: CDP_PORT=9334 node run.js rich-text-live-test.js
   Attacks the sanitizer with hostile input, then checks a card keeps its formatting through save and load, that the
   plain words stay in sync for search, and that switching back to plain keeps the words. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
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
  /* notes are rich from the start: no toggle, no Markdown button */
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y }, o || {})); }
  async function typeKeys(txt) { for (var i = 0; i < txt.length; i++) { var ch = txt[i]; if (ch === ' ') await cdp.key(' ', 'Space', 32); else await cdp.key(ch, 'Key' + ch.toUpperCase(), ch.toUpperCase().charCodeAt(0)); } }
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  var nid = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  var shape = JSON.parse(await ev("(function(){var el=document.getElementById('" + nid + "');var rb=el.querySelector('.rich-body');return JSON.stringify({rich:!!rb,edit:rb&&rb.isContentEditable,toggle:!!el.querySelector('.rich-toggle')&&getComputedStyle(el.querySelector('.rich-toggle')).display!=='none',md:!!el.querySelector('.note-preview-toggle')&&getComputedStyle(el.querySelector('.note-preview-toggle')).display!=='none',ph:rb&&getComputedStyle(rb,'::before').content})})()"));
  check('a new note is a rich editor straight away', shape.rich && shape.edit, JSON.stringify(shape));
  check('there is no Aa toggle and no Markdown button', !shape.toggle && !shape.md, JSON.stringify(shape));
  check('an empty note shows its placeholder', /Note/.test(shape.ph), shape.ph);
  var box = await ev("(function(){var r=document.querySelector('#" + nid + " .rich-body').getBoundingClientRect();return [r.left+30,r.top+20]})()");
  await m('mouseMoved', box[0], box[1]); await m('mousePressed', box[0], box[1], { button: 'left', clickCount: 1, buttons: 1 }); await m('mouseReleased', box[0], box[1], { button: 'left', clickCount: 1 });
  await typeKeys('hello brave world'); await cdp.sleep(300);
  check('typing works and the bar stays hidden without a selection', (await ev("document.querySelector('#" + nid + " .rich-body').textContent")) === 'hello brave world' && !(await ev("!!document.querySelector('.rt-bar.on')")));
  check('typing s inside the note never opens Settings', !(await ev("KanvazSettingsWindow.isOpen()")));
  /* double-click a word: the bar appears over it */
  var wp = await ev("(function(){var rb=document.querySelector('#" + nid + " .rich-body');var t=rb.firstChild;while(t&&t.nodeType!==3)t=t.firstChild;var r=document.createRange();r.setStart(t,6);r.setEnd(t,11);var q=r.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2]})()");
  await m('mouseMoved', wp[0], wp[1]);
  await m('mousePressed', wp[0], wp[1], { button: 'left', clickCount: 1, buttons: 1 }); await m('mouseReleased', wp[0], wp[1], { button: 'left', clickCount: 1 });
  await m('mousePressed', wp[0], wp[1], { button: 'left', clickCount: 2, buttons: 1 }); await m('mouseReleased', wp[0], wp[1], { button: 'left', clickCount: 2 }); await cdp.sleep(350);
  check('double-click selects the word', (await ev("window.getSelection().toString()")).trim() === 'brave', await ev("window.getSelection().toString()"));
  check('and the formatting bar appears', await ev("!!document.querySelector('.rt-bar.on')"));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/s-rich-bar.png');
  /* tools on the selected word */
  async function tool(key) { await ev("document.querySelector('.rt-bar [data-c=\"" + key + "\"]').click()"); await cdp.sleep(150); }
  await tool('bold'); await tool('italic'); await tool('underline');
  var html = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('Bold, Italic and Underline apply to the word', /<b>|font-weight|<strong>/.test(html) && /<i>|<em>|italic/.test(html) && /<u>|underline/.test(html), html);
  await ev("document.querySelector('.rt-sw-wrap .rt-ib[data-c=\"color\"]').click()"); await cdp.sleep(100);
  check('the colour button opens our own swatch grid', await ev("getComputedStyle(document.querySelector('.rt-sw-wrap .rt-pop')).display!=='none' && document.querySelectorAll('.rt-sw-wrap .rt-pop .rt-swatch').length>=9"));
  await ev("document.querySelectorAll('.rt-sw-wrap .rt-pop')[0].querySelectorAll('.rt-swatch')[6].click()"); await cdp.sleep(200);
  html = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('picking a swatch colours the word', /color/.test(html), html);
  await ev("document.querySelectorAll('.rt-sw-wrap .rt-ib')[1].click()"); await cdp.sleep(100);
  await ev("document.querySelectorAll('.rt-sw-wrap .rt-pop')[1].querySelectorAll('.rt-swatch')[0].click()"); await cdp.sleep(200);
  check('the highlight swatch marks the word', /background/.test(await ev("document.querySelector('#" + nid + " .rich-body').innerHTML")));
  await tool('insertUnorderedList');
  check('Bullets make a list', /<ul|<li/.test(await ev("document.querySelector('#" + nid + " .rich-body').innerHTML")));
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(500);
  var st = JSON.parse(await ev("(function(){var c=KanvazCards.getAll()['" + nid + "'];return JSON.stringify({rich:c.rich,text:c.text})})()"));
  check('the formatting is saved on the card', /color|<b>|<strong>/.test(st.rich), st.rich);
  check('the plain words stay in sync for search and export', /hello brave world/.test(st.text.replace(/^- /,'')), JSON.stringify(st.text));
  /* an older plain note still shows its words */
  var old = await ev("(function(){var s=KanvazCards.serialise();var c=JSON.parse(JSON.stringify(s[0]));c.id='old-plain-1';c.rich=null;c.text='Written in an older Kanvaz';c.x=900;c.y=200;s.push(c);KanvazCards.deserialise(s);var rb=document.querySelector('#old-plain-1 .rich-body');return rb?rb.textContent:null})()");
  check('a note saved by an older Kanvaz opens with its words', old === 'Written in an older Kanvaz', old);
  /* text card: double-click edits and shows the bar */
  var tid = await ev("KanvazCards.createTextCard(300,420).id"); await cdp.sleep(300);
  await ev("KanvazCards.updateCardData('" + tid + "',{text:'Sketch the key frame'}); var rb=document.querySelector('#" + tid + " .rich-body'); if(rb){rb.innerHTML='<div>Sketch the key frame</div>';} 1");
  var tp = await ev("(function(){var rb=document.querySelector('#" + tid + " .rich-body');var t=rb.firstChild;while(t&&t.nodeType!==3)t=t.firstChild;var r=document.createRange();r.setStart(t,7);r.setEnd(t,10);var q=r.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2]})()");
  await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); window.getSelection().removeAllRanges(); 1");
  await m('mouseMoved', tp[0], tp[1]); await m('mousePressed', tp[0], tp[1], { button: 'left', clickCount: 1, buttons: 1 }); await m('mouseReleased', tp[0], tp[1], { button: 'left', clickCount: 1 }); await cdp.sleep(200);
  check('one click on a text card selects it and does not edit it', !(await ev("document.querySelector('#" + tid + " .rich-body').isContentEditable")));
  await m('mousePressed', tp[0], tp[1], { button: 'left', clickCount: 2, buttons: 1 }); await m('mouseReleased', tp[0], tp[1], { button: 'left', clickCount: 2 }); await cdp.sleep(400);
  check('double-click on a text card edits it and selects the word', (await ev("document.querySelector('#" + tid + " .rich-body').isContentEditable")) && /^the/.test(await ev("window.getSelection().toString()")), await ev("window.getSelection().toString()"));
  check('and the formatting bar appears', await ev("!!document.querySelector('.rt-bar.on')"));
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(300);
  var tampered = await ev("(function(){var s=KanvazCards.serialise();var c=s[0];c.rich='<script>alert(1)</script><b>ok</b>';KanvazCards.deserialise(s);return KanvazCards.getAll()[c.id].rich})()");
  check('a hand-edited board cannot bring in a script', tampered === '<b>ok</b>', tampered);
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
