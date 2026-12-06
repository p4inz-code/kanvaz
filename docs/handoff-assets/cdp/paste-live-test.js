/* Pasting a picture, text and a URL makes the right cards. Run: CDP_PORT=9334 node run.js paste-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  async function paste(kind) {
    await ev("KanvazCards.clearAll(); document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); 1"); await cdp.sleep(150);
    await ev("(async function(){var dt=new DataTransfer();" + kind + ";var e=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.dispatchEvent(e);return 1})()");
    await cdp.sleep(1200);
    return JSON.parse(await ev("JSON.stringify(Object.keys(KanvazCards.getAll()).map(function(k){var c=KanvazCards.getAll()[k];return c.type+(c.url?':url':'')}))"));
  }
  var img = await paste("var c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);var b=await new Promise(function(r){c.toBlob(r,'image/png')});dt.items.add(new File([b],'clip.png',{type:'image/png'}))");
  check('pasting a picture makes an image card', img.length === 1 && img[0] === 'image', JSON.stringify(img));
  var txt = await paste("dt.setData('text/plain','Some words from another app')");
  check('pasting text makes a note or text card', txt.length === 1 && /note|text/.test(txt[0]), JSON.stringify(txt));
  var url = await paste("dt.setData('text/plain','https://example.com/page')");
  check('pasting a link makes a link card', url.length === 1 && /url/.test(url[0]), JSON.stringify(url));
  var jpg = await paste("var c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);var b=await new Promise(function(r){c.toBlob(r,'image/jpeg')});dt.items.add(new File([b],'clip.jpg',{type:'image/jpeg'}))");
  check('pasting a JPEG works too', jpg.length === 1 && jpg[0] === 'image', JSON.stringify(jpg));
  var gif = await paste("var b=new Blob([Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),function(c){return c.charCodeAt(0)})],{type:'image/gif'});dt.items.add(new File([b],'clip.gif',{type:'image/gif'}))");
  check('pasting a GIF works too', gif.length === 1 && /gif|image/.test(gif[0]), JSON.stringify(gif));
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
