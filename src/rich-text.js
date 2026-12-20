/* rich-text.js (9.9.2, issue 41) — rich text for note cards.
   A note can be switched to Rich: bold, italic, underline, strike, colour, highlight, size, font, styles (heading,
   quote, code), alignment, bullets, numbers, a checklist, links and Clear. The text is saved as a small, cleaned set
   of HTML tags in card.rich, and the plain words are kept in card.text so search, the AI export and an older Kanvaz
   still read the note. Everything that goes in or out is passed through sanitize(), a whitelist, so pasted or
   hand-edited HTML can never bring in a script, an image, a style sheet or a link that is not http, https or mailto.

   The pure parts (sanitize, toPlain, fromPlain) have no DOM dependency beyond DOMParser, and are tested in
   test/rich-text-test.js with a small stand-in. */

var KanvazRichText = (function() {

  var MAX_HTML = 120000;
  var ALLOWED = { P: 1, DIV: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, SPAN: 1, UL: 1, OL: 1, LI: 1, A: 1, H1: 1, H2: 1, H3: 1, BLOCKQUOTE: 1, PRE: 1, CODE: 1 };
  var FONT_WHITELIST_RE = /^[A-Za-z0-9 ._-]{1,48}$/;

  function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* Which CSS a span or block may keep. Anything else is dropped. */
  function cleanStyle(style) {
    var out = [], parts = String(style || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split(':');
      if (kv.length < 2) continue;
      var k = kv[0].trim().toLowerCase(), v = kv.slice(1).join(':').trim();
      if ((k === 'color' || k === 'background-color') && /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*[0-9.]+\s*\))$/i.test(v)) out.push(k + ':' + v);
      else if (k === 'font-size' && /^\d{1,3}(\.\d)?px$/.test(v) && parseFloat(v) >= 8 && parseFloat(v) <= 400) out.push(k + ':' + v);
      else if (k === '-webkit-text-stroke' && /^\d{1,2}(\.\d)?px (#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i.test(v)) out.push(k + ':' + v);
      else if (k === 'paint-order' && /^(stroke fill|normal)$/.test(v)) out.push(k + ':' + v);
      else if (k === 'font-family') { var f = v.replace(/["']/g, '').split(',')[0].trim(); if (FONT_WHITELIST_RE.test(f)) out.push('font-family:"' + f + '"'); }
      else if (k === 'text-align' && /^(left|center|right)$/.test(v)) out.push(k + ':' + v);
      else if (k === 'font-weight' && /^(bold|700|normal|400)$/.test(v)) out.push(k + ':' + v);
      else if (k === 'font-style' && /^(italic|normal)$/.test(v)) out.push(k + ':' + v);
      else if (k === 'text-decoration' && /^(underline|line-through|underline line-through|line-through underline|none)$/.test(v)) out.push(k + ':' + v);
    }
    return out.join(';');
  }

  function safeHref(h) {
    h = String(h || '').trim();
    return /^(https?:\/\/|mailto:)[^\s<>"']+$/i.test(h) ? h : '';
  }

  function walk(node, doc) {
    var out = '', child, i, tag, inner, style, attr;
    for (i = 0; i < node.childNodes.length; i++) {
      child = node.childNodes[i];
      if (child.nodeType === 3) { out += escapeHtml(child.nodeValue); continue; }
      if (child.nodeType !== 1) continue;
      tag = child.nodeName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED' || tag === 'TEMPLATE') continue;
      inner = walk(child, doc);
      if (!ALLOWED[tag]) { out += inner; continue; }          /* unknown tag: keep its words, drop the tag */
      if (tag === 'BR') { out += '<br>'; continue; }
      if (tag === 'STRIKE') tag = 'S';
      if (tag === 'A') {
        var href = safeHref(child.getAttribute && child.getAttribute('href'));
        out += href ? '<a href="' + escapeHtml(href) + '">' + inner + '</a>' : inner;
        continue;
      }
      attr = '';
      style = cleanStyle(child.getAttribute && child.getAttribute('style'));
      if (style) attr += ' style="' + escapeHtml(style) + '"';
      if (tag === 'UL' && child.getAttribute && child.getAttribute('class') === 'check') attr += ' class="check"';
      if (tag === 'LI' && child.getAttribute && child.getAttribute('data-check') !== null && child.getAttribute('data-check') !== undefined) attr += ' data-check="' + (child.getAttribute('data-check') === '1' ? '1' : '0') + '"';
      out += '<' + tag.toLowerCase() + attr + '>' + inner + '</' + tag.toLowerCase() + '>';
    }
    return out;
  }

  /* Cleans any HTML string down to the allowed tags and styles. Never throws. */
  function sanitize(html, parser) {
    html = String(html == null ? '' : html);
    if (html.length > MAX_HTML) html = html.slice(0, MAX_HTML);
    try {
      var P = parser || (typeof DOMParser !== 'undefined' ? new DOMParser() : null);
      if (!P) return escapeHtml(html);
      var doc = P.parseFromString('<body>' + html + '</body>', 'text/html');
      return walk(doc.body, doc);
    } catch (e) { return escapeHtml(html); }
  }

  /* The plain words of a rich note: block ends become line breaks, lists get their marks. */
  function toPlain(html, parser) {
    var P = parser || (typeof DOMParser !== 'undefined' ? new DOMParser() : null);
    if (!P) return String(html || '').replace(/<[^>]*>/g, '');
    var doc = P.parseFromString('<body>' + sanitize(html, P) + '</body>', 'text/html'), out = [];
    function block(n, prefix) {
      var i, c, line = '';
      for (i = 0; i < n.childNodes.length; i++) {
        c = n.childNodes[i];
        if (c.nodeType === 3) { line += c.nodeValue; continue; }
        if (c.nodeType !== 1) continue;
        var t = c.nodeName.toUpperCase();
        if (t === 'BR') { out.push(prefix + line); line = ''; prefix = ''; continue; }
        if (t === 'UL' || t === 'OL') {
          if (line) { out.push(prefix + line); line = ''; prefix = ''; }
          var items = c.childNodes, k = 0, j;
          for (j = 0; j < items.length; j++) {
            if (items[j].nodeName.toUpperCase() !== 'LI') continue;
            k++;
            var mark = t === 'OL' ? k + '. ' : (c.getAttribute('class') === 'check' ? (items[j].getAttribute('data-check') === '1' ? '[x] ' : '[ ] ') : '- ');
            block(items[j], mark);
          }
          continue;
        }
        if (/^(P|DIV|H1|H2|H3|BLOCKQUOTE|PRE)$/.test(t)) {
          if (line) { out.push(prefix + line); line = ''; prefix = ''; }
          block(c, '');
          continue;
        }
        line += textOf(c);
      }
      if (line || prefix) out.push(prefix + line);
    }
    function textOf(n) { return n.textContent || ''; }
    block(doc.body, '');
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
  }

  /* Plain text into the rich form: each line is a paragraph. */
  function fromPlain(text) {
    var lines = String(text == null ? '' : text).split(/\r?\n/), out = '';
    for (var i = 0; i < lines.length; i++) out += '<div>' + (lines[i] ? escapeHtml(lines[i]) : '<br>') + '</div>';
    return out;
  }

  /* ------------------------------------------------------------------ the editor (needs a browser) ------------ */

  /* The format bar, drawn exactly as on the approved lock board: a floating bar over the words you select, with a
     style list, a font list, a size box (drag its name), B I U S, text colour, highlight, alignment, bullets, numbers,
     a checklist, a link and Clear. Buttons are 28 px, the lists 90 and 100 px, the size box 58 px. */
  var bar = null, current = null, linkRow = null, savedRange = null, colourIdx = 0, hiliteOn = false;
  var COLOURS = ['#e8e8f0', '#9d7fff', '#4a9eff', '#5ed3a0', '#e0a82e', '#ff8a4c', '#f0505a', '#ff7ac6'];
  var HILITES = ['rgba(224,168,46,.45)', 'rgba(94,211,160,.40)', 'rgba(74,158,255,.40)', 'rgba(240,80,90,.40)', 'rgba(157,127,255,.45)'];
  var HILITE = 'rgba(224,168,46,.45)';
  var STYLE_LIST = [['p', 'Body'], ['h1', 'Heading'], ['small', 'Small'], ['note', 'Note']];
  var FONT_LIST = [['Segoe UI', 'Segoe UI'], ['Georgia', 'Georgia'], ['Cascadia Mono', 'Mono']];
  var ICON = {
    'bold': '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />',
    'italic': '<line x1="19" x2="10" y1="4" y2="4" /> <line x1="14" x2="5" y1="20" y2="20" /> <line x1="15" x2="9" y1="4" y2="20" />',
    'underline': '<path d="M6 4v6a6 6 0 0 0 12 0V4" /> <line x1="4" x2="20" y1="20" y2="20" />',
    'strikethrough': '<path d="M16 4H9a3 3 0 0 0-2.83 4" /> <path d="M14 12a4 4 0 0 1 0 8H6" /> <line x1="4" x2="20" y1="12" y2="12" />',
    'baseline': '<path d="M4 20h16" /> <path d="m6 16 6-12 6 12" /> <path d="M8 12h8" />',
    'highlighter': '<path d="m9 11-6 6v3h9l3-3" /> <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />',
    'align-left': '<path d="M21 5H3" /> <path d="M15 12H3" /> <path d="M17 19H3" />',
    'align-center': '<path d="M21 5H3" /> <path d="M17 12H7" /> <path d="M19 19H5" />',
    'align-right': '<path d="M21 5H3" /> <path d="M21 12H9" /> <path d="M21 19H7" />',
    'list': '<path d="M3 5h.01" /> <path d="M3 12h.01" /> <path d="M3 19h.01" /> <path d="M8 5h13" /> <path d="M8 12h13" /> <path d="M8 19h13" />',
    'list-ordered': '<path d="M11 5h10" /> <path d="M11 12h10" /> <path d="M11 19h10" /> <path d="M4 4h1v5" /> <path d="M4 9h2" /> <path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02" />',
    'list-checks': '<path d="M13 5h8" /> <path d="M13 12h8" /> <path d="M13 19h8" /> <path d="m3 17 2 2 4-4" /> <path d="m3 7 2 2 4-4" />',
    'link': '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13" /> <path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11" /> <path d="m9 15 6-6" />',
    'x': '<path d="M18 6 6 18" /> <path d="m6 6 12 12" />',
    'chevron-down': '<path d="m6 9 6 6 6-6" />'
  };

  function cmd(name, val) { try { document.execCommand(name, false, val); } catch (e) {} }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function ico(name) { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>'; }

  function ib(key, icon, title, kbd, fn) {
    var b = el('button', 'rt-ib'); b.type = 'button'; b.setAttribute('data-c', key); b.title = title + (kbd ? ' (' + kbd + ')' : ''); b.setAttribute('aria-label', title);
    b.innerHTML = ico(icon);
    b.addEventListener('mousedown', function(e) { e.preventDefault(); });
    b.addEventListener('click', function(e) { e.preventDefault(); restoreRange(); fn(b); if (current) current.changed(); place(); });
    return b;
  }

  function applyStyle(v) {
    cmd('formatBlock', v === 'h1' ? 'h1' : 'p');
    var s = window.getSelection(), n = s.anchorNode;
    while (n && n.nodeName !== 'P' && n.nodeName !== 'H1' && n !== (current && current.body)) n = n.parentNode;
    if (n && n.style) n.style.fontSize = v === 'small' ? '12px' : v === 'note' ? '15px' : '';
  }
  function applySize(px) {
    px = Math.max(9, Math.min(400, Math.round(px)));
    cmd('fontSize', '7');
    if (!current) return;
    var fonts = current.body.querySelectorAll('font[size="7"]'), made = [];
    for (var i = 0; i < fonts.length; i++) {
      var f = fonts[i], s = document.createElement('span');
      s.style.fontSize = px + 'px';
      while (f.firstChild) s.appendChild(f.firstChild);
      f.parentNode.replaceChild(s, f);
      made.push(s);
    }
    /* The old selection pointed into the font tags that were just replaced. Select the new spans again, so a drag on the
       size number (which applies a size on every step) keeps its words and the bar stays open (issue 51). */
    if (made.length) {
      var r = document.createRange();
      r.setStart(made[0], 0); r.setEnd(made[made.length - 1], made[made.length - 1].childNodes.length);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      savedRange = r.cloneRange();
    }
  }
  /* Text outline (issue 75): a stroke around each letter, painted under the fill so it grows outward and thin text stays readable. */
  var outlineColour = '#000000', outlineWidth = 2;
  function applyOutline(colour, width) {
    if (colour && colour !== 'none') outlineColour = colour;
    if (width) outlineWidth = Math.max(0.5, Math.min(12, width));
    var css = colour === 'none' ? '-webkit-text-stroke:0px #000000;paint-order:normal'
      : '-webkit-text-stroke:' + outlineWidth + 'px ' + outlineColour + ';paint-order:stroke fill';
    cmd('fontSize', '7');
    if (!current) return;
    var fonts = current.body.querySelectorAll('font[size="7"]'), made = [];
    for (var i = 0; i < fonts.length; i++) {
      var f = fonts[i], sp = document.createElement('span');
      sp.setAttribute('style', css);
      while (f.firstChild) sp.appendChild(f.firstChild);
      f.parentNode.replaceChild(sp, f);
      made.push(sp);
    }
    if (made.length) {
      var r = document.createRange();
      r.setStart(made[0], 0); r.setEnd(made[made.length - 1], made[made.length - 1].childNodes.length);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      savedRange = r.cloneRange();
    }
  }
  function applyFont(family) {
    cmd('fontName', family);
    if (!current) return;
    var fonts = current.body.querySelectorAll('font[face]');
    for (var i = 0; i < fonts.length; i++) {
      var f = fonts[i], s = document.createElement('span');
      s.style.fontFamily = '"' + f.getAttribute('face').replace(/["']/g, '') + '"';
      while (f.firstChild) s.appendChild(f.firstChild);
      f.parentNode.replaceChild(s, f);
    }
  }
  function makeChecklist() {
    cmd('insertUnorderedList');
    var sel = window.getSelection();
    if (!sel.rangeCount || !current) return;
    var n = sel.anchorNode;
    while (n && n !== current.body) {
      if (n.nodeName === 'UL') { n.className = 'check'; var li = n.children; for (var i = 0; i < li.length; i++) if (!li[i].hasAttribute('data-check')) li[i].setAttribute('data-check', '0'); break; }
      n = n.parentNode;
    }
  }
  function makeSelect(label, items, width) {
    var s = document.createElement('select'); s.setAttribute('aria-label', label); s.className = 'rt-dd'; s.style.width = width + 'px';
    for (var i = 0; i < items.length; i++) { var o = document.createElement('option'); o.value = items[i][0]; o.textContent = items[i][1]; s.appendChild(o); }
    return s;
  }

  /* A button that opens a small grid of colours (ours, not the system picker). The last cell clears the colour. */
  function swatchButton(key, icon, title, list, apply, clearLabel) {
    var wrap = el('span', 'rt-sw-wrap'), btn = ib(key, icon, title, '', function() { pop.classList.toggle('on'); });
    var pop = el('div', 'rt-pop'); pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', title);
    function done() { pop.classList.remove('on'); if (current) { current.body.focus(); current.changed(); } }
    for (var i = 0; i < list.length; i++) (function(c) {
      var sw = el('button', 'rt-swatch'); sw.type = 'button'; sw.style.background = c; sw.setAttribute('aria-label', title + ' ' + c);
      sw.addEventListener('mousedown', function(e) { e.preventDefault(); });
      sw.addEventListener('click', function() { restoreRange(); apply(c); done(); });
      pop.appendChild(sw);
    })(list[i]);
    if (typeof KanvazColorPicker !== 'undefined' && KanvazColorPicker.open) {
      var cus = el('button', 'rt-swatch rt-clear', 'Custom'); cus.type = 'button';
      cus.addEventListener('mousedown', function(e) { e.preventDefault(); });
      cus.addEventListener('click', function() {
        var r = cus.getBoundingClientRect();
        var keep = savedRange;
        KanvazColorPicker.open(r.right + 8, r.top, key === 'color' ? '#e8e8f0' : (key === 'outline' ? '#000000' : '#e0a82e'), {
          onCommit: function(hex) { savedRange = keep; restoreRange(); apply(key === 'hilite' ? hex + '99' : hex); done(); }
        });
      });
      pop.appendChild(cus);
    }
    var clr = el('button', 'rt-swatch rt-clear', clearLabel); clr.type = 'button';
    clr.addEventListener('mousedown', function(e) { e.preventDefault(); });
    clr.addEventListener('click', function() { restoreRange(); apply(key === 'color' ? '#e8e8f0' : (key === 'outline' ? 'none' : 'transparent')); done(); });
    pop.appendChild(clr);
    wrap.appendChild(btn); wrap.appendChild(pop);
    return wrap;
  }

  function buildBar() {
    var b = el('div', 'rt-bar'); b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Text formatting');
    b.addEventListener('mousedown', function(e) { if (!e.target.closest('input, select, .kz-dd, .kz-list')) e.preventDefault(); });
    var st = makeSelect('Text style', STYLE_LIST, 90), fn = makeSelect('Font', FONT_LIST, 100);
    st.addEventListener('change', function() { restoreRange(); applyStyle(st.value); if (current) { current.body.focus(); current.changed(); } });
    fn.addEventListener('change', function() { restoreRange(); applyFont(fn.value); if (current) { current.body.focus(); current.changed(); } });
    b.appendChild(st); b.appendChild(fn);
    var nf = el('div', 'rt-nf'), lab = el('label', '', 'Size'), nb = el('div', 'rt-nb');
    var sz = document.createElement('input'); sz.type = 'number'; sz.min = 9; sz.max = 400; sz.step = 1; sz.value = 15; sz.setAttribute('aria-label', 'Size'); sz.id = 'rt-size-' + Math.random().toString(36).slice(2, 7); lab.setAttribute('for', sz.id);
    sz.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    sz.addEventListener('change', function() { restoreRange(); applySize(parseFloat(sz.value) || 15); if (current) { current.body.focus(); current.changed(); } });
    sz.addEventListener('input', function() { restoreRange(); applySize(parseFloat(sz.value) || 15); if (current) current.changed(); });
    nb.appendChild(sz); nf.appendChild(lab); nf.appendChild(nb); b.appendChild(nf);
    b.appendChild(el('span', 'rt-sep'));
    b.appendChild(ib('bold', 'bold', 'Bold', 'Ctrl+B', function() { cmd('bold'); }));
    b.appendChild(ib('italic', 'italic', 'Italic', 'Ctrl+I', function() { cmd('italic'); }));
    b.appendChild(ib('underline', 'underline', 'Underline', 'Ctrl+U', function() { cmd('underline'); }));
    b.appendChild(ib('strikeThrough', 'strikethrough', 'Strike', '', function() { cmd('strikeThrough'); }));
    b.appendChild(el('span', 'rt-sep'));
    b.appendChild(swatchButton('color', 'baseline', 'Text colour', COLOURS, function(c) { cmd('foreColor', c); }, 'Default'));
    b.appendChild(swatchButton('hilite', 'highlighter', 'Highlight', HILITES, function(c) { cmd('hiliteColor', c); }, 'None'));
    var olWrap = swatchButton('outline', 'baseline', 'Text outline', COLOURS.concat(['#000000']), function(c) { applyOutline(c, 0); }, 'None');
    var olBtn = olWrap.querySelector('button');
    if (olBtn) olBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 12 4l7 15M8.5 13h7"/></svg>';
    b.appendChild(olWrap);
    var ow = document.createElement('input'); ow.type = 'number'; ow.min = 0.5; ow.max = 12; ow.step = 0.5; ow.value = 2; ow.setAttribute('aria-label', 'Outline width'); ow.title = 'Outline width';
    ow.style.width = '44px';
    ow.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    ow.addEventListener('change', function() { restoreRange(); applyOutline(null, parseFloat(ow.value) || 2); if (current) { current.body.focus(); current.changed(); } });
    b.appendChild(ow);
    b.appendChild(el('span', 'rt-sep'));
    b.appendChild(ib('justifyLeft', 'align-left', 'Align left', '', function() { cmd('justifyLeft'); }));
    b.appendChild(ib('justifyCenter', 'align-center', 'Centre', '', function() { cmd('justifyCenter'); }));
    b.appendChild(ib('justifyRight', 'align-right', 'Align right', '', function() { cmd('justifyRight'); }));
    b.appendChild(el('span', 'rt-sep'));
    b.appendChild(ib('insertUnorderedList', 'list', 'Bullets', '', function() { cmd('insertUnorderedList'); }));
    b.appendChild(ib('insertOrderedList', 'list-ordered', 'Numbers', '', function() { cmd('insertOrderedList'); }));
    b.appendChild(ib('check', 'list-checks', 'Checklist', '', makeChecklist));
    b.appendChild(ib('outdent', 'align-left', 'Outdent', '', function() { cmd('outdent'); }));
    b.appendChild(ib('indent', 'list', 'Indent', '', function() { cmd('indent'); }));
    b.appendChild(ib('link', 'link', 'Link', 'Ctrl+K', function() { saveRange(); linkRow.hidden = !linkRow.hidden; if (!linkRow.hidden) linkRow.querySelector('input').focus(); }));
    b.appendChild(ib('removeFormat', 'x', 'Clear style', '', function() { cmd('removeFormat'); cmd('formatBlock', 'p'); }));
    linkRow = el('div', 'rt-link'); linkRow.hidden = true;
    var li = document.createElement('input'); li.type = 'text'; li.placeholder = 'https://'; li.setAttribute('aria-label', 'Link address');
    li.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    var ok = el('button', 'rt-ok', 'Add'); ok.type = 'button';
    function commit() {
      var v = li.value.trim(), h = safeHref(v && !/^[a-z]+:/i.test(v) ? 'https://' + v : v);
      if (h && savedRange) { restoreRange(); cmd('createLink', h); if (current) { current.body.focus(); current.changed(); } }
      linkRow.hidden = true; li.value = ''; place();
    }
    ok.addEventListener('mousedown', function(e) { e.preventDefault(); });
    ok.addEventListener('click', commit);
    li.addEventListener('keydown', function(e) { if (e.key === 'Enter') { e.preventDefault(); commit(); } else if (e.key === 'Escape') { e.stopPropagation(); linkRow.hidden = true; if (current) current.body.focus(); } });
    linkRow.appendChild(li); linkRow.appendChild(ok);
    b.appendChild(linkRow);
    b._state = { st: st, fn: fn, sz: sz };
    return b;
  }

  function saveRange() { var s = window.getSelection(); if (s.rangeCount && current && current.body.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); }
  function restoreRange() { if (!savedRange) return; var s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); }

  /* Shows the bar above the selected words and hides it when nothing is selected. */
  function place() {
    if (!bar || !current) return;
    var s = window.getSelection(), inside = s.rangeCount && !s.isCollapsed && current.body.contains(s.anchorNode);
    var busy = bar.contains(document.activeElement) || !linkRow.hidden || bar.querySelector('.kz-dd.open') || bar.matches(':hover');
    if (!inside && !busy) { bar.classList.remove('on'); return; }
    if (inside) saveRange();
    if (!savedRange) return;
    var q = savedRange.getBoundingClientRect();
    bar.classList.add('on');
    var bw = bar.offsetWidth, bh = bar.offsetHeight;
    var left = Math.max(8, Math.min(window.innerWidth - bw - 8, q.left + q.width / 2 - bw / 2));
    var top = q.top - bh - 8; if (top < 8) top = Math.min(window.innerHeight - bh - 8, q.bottom + 8);
    bar.style.left = left + 'px'; bar.style.top = top + 'px';
    syncState();
  }

  function syncState() {
    if (!bar || !current) return;
    var st = bar._state, s = window.getSelection();
    if (!s.rangeCount || !current.body.contains(s.anchorNode)) return;
    var n = s.anchorNode.nodeType === 3 ? s.anchorNode.parentNode : s.anchorNode, size = 15, block = 'p';
    size = Math.round(parseFloat(window.getComputedStyle(n).fontSize) || 15);
    while (n && n !== current.body) { var t = n.nodeName; if (t === 'H1') { block = 'h1'; break; } if (t === 'P' && n.style && n.style.fontSize) { block = n.style.fontSize === '12px' ? 'small' : n.style.fontSize === '15px' ? 'note' : 'p'; break; } n = n.parentNode; }
    if (st.st.value !== block) st.st.value = block;
    if (document.activeElement !== st.sz) st.sz.value = size;
    var btns = bar.querySelectorAll('.rt-ib'), map = { bold: 1, italic: 1, underline: 1, strikeThrough: 1, insertUnorderedList: 1, insertOrderedList: 1, justifyLeft: 1, justifyCenter: 1, justifyRight: 1 };
    /* The text colour and highlight buttons show the colour of the selected words as a bar under the icon (issue 55). */
    var cur = window.getComputedStyle(s.anchorNode.nodeType === 3 ? s.anchorNode.parentNode : s.anchorNode), hl = 'transparent', hn = s.anchorNode.nodeType === 3 ? s.anchorNode.parentNode : s.anchorNode;
    while (hn && hn !== current.body.parentNode) { var bgc = window.getComputedStyle(hn).backgroundColor; if (bgc && bgc !== 'transparent' && !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(bgc)) { hl = bgc; break; } if (hn === current.body) break; hn = hn.parentNode; }
    for (var j = 0; j < btns.length; j++) {
      var kk = btns[j].getAttribute('data-c');
      if (kk === 'color') { btns[j].style.setProperty('--rt-cur', cur.color); btns[j].setAttribute('aria-label', 'Text colour, now ' + cur.color); }
      if (kk === 'hilite') { btns[j].style.setProperty('--rt-cur', hl); btns[j].setAttribute('aria-label', 'Highlight, now ' + (hl === 'transparent' ? 'none' : hl)); }
    }
    for (var i = 0; i < btns.length; i++) { var k = btns[i].getAttribute('data-c'); if (map[k]) { var on = false; try { on = document.queryCommandState(k); } catch (e) {} btns[i].classList.toggle('on', on); } }
  }

  function openFor(ctx) {
    if (!bar) {
      bar = buildBar(); document.body.appendChild(bar);
      document.addEventListener('selectionchange', function() { if (current) place(); });
      window.addEventListener('resize', place);
    }
    current = ctx;
  }
  function closeBar(ctx) { if (current === ctx) { current = null; if (bar) bar.classList.remove('on'); } }

  /* Turns a note's body element into a rich editor. Returns { destroy }. The card element is used to place the bar. */
  function attach(cardEl, body, card, hooks) {
    var timer = null, ctx = { card: cardEl, body: body, changed: null };
    function commit() {
      card.rich = sanitize(body.innerHTML);
      card.text = toPlain(card.rich);
      if (hooks && hooks.onChange) hooks.onChange(card);
    }
    ctx.changed = function() { clearTimeout(timer); timer = setTimeout(commit, 120); place(); };
    body.addEventListener('focus', function() { openFor(ctx); });
    body.addEventListener('keydown', function(e) { if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); saveRange(); if (bar) { linkRow.hidden = false; place(); linkRow.querySelector('input').focus(); } } });
    body.addEventListener('blur', function(e) {
      setTimeout(function() { if (bar && bar.contains(document.activeElement)) return; commit(); closeBar(ctx); if (hooks && hooks.onBlur) hooks.onBlur(card); }, 0);
    });
    body.addEventListener('input', function() { ctx.changed(); });
    body.addEventListener('keyup', function() { place(); });
    body.addEventListener('mouseup', function() { place(); });
    body.addEventListener('dblclick', function() { setTimeout(place, 0); });
    body.addEventListener('keydown', function(e) { if (e.key === 'Escape') { e.stopPropagation(); body.blur(); } });
    /* Paste keeps the words and the allowed formatting, nothing else. */
    body.addEventListener('paste', function(e) {
      var cd = e.clipboardData; if (!cd) return;
      e.preventDefault();
      var html = cd.getData('text/html'), text = cd.getData('text/plain');
      var clean = html ? sanitize(html) : fromPlain(text).replace(/^<div>|<\/div>$/g, '').replace(/<\/div><div>/g, '<br>');
      cmd('insertHTML', clean);
      ctx.changed();
    });
    /* A checklist box is the left edge of its row: a click there ticks it. */
    body.addEventListener('mousedown', function(e) {
      var li = e.target && e.target.closest ? e.target.closest('ul.check > li') : null;
      if (!li) return;
      var r = li.getBoundingClientRect();
      if (e.clientX - r.left < 26) { e.preventDefault(); li.setAttribute('data-check', li.getAttribute('data-check') === '1' ? '0' : '1'); ctx.changed(); }
    });
    /* Links open through the same confirmed flow as everywhere else. */
    body.addEventListener('click', function(e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      e.preventDefault();
      if ((e.ctrlKey || e.metaKey || body.getAttribute('contenteditable') !== 'true') && a.href && typeof KanvazUI !== 'undefined' && KanvazUI.confirmExternalLink) KanvazUI.confirmExternalLink(a.href);
    });
    return { commit: commit, place: function() { openFor(ctx); place(); }, destroy: function() { closeBar(ctx); } };
  }

  /* Select the word under the pointer (used after a double-click on a text card, where the browser's own word selection is lost
     when the box turns editable). */
  function selectWordAt(body, x, y) {
    try {
      var r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
      if (!r || !body.contains(r.startContainer) || r.startContainer.nodeType !== 3) return;
      var node = r.startContainer, txt = node.nodeValue, i = r.startOffset, isW = function(c) { return /[A-Za-z0-9_À-￿'-]/.test(c || ''); };
      if (!isW(txt.charAt(i)) && isW(txt.charAt(i - 1))) i -= 1;      /* caret just after a word: take that word */
      if (!isW(txt.charAt(i))) return;
      var a = i, z = i;
      while (a > 0 && isW(txt.charAt(a - 1))) a--;
      while (z < txt.length && isW(txt.charAt(z))) z++;
      var range = document.createRange(); range.setStart(node, a); range.setEnd(node, z);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(range);
    } catch (e) { /* ignore */ }
  }

  var api = { selectWordAt: selectWordAt, sanitize: sanitize, toPlain: toPlain, fromPlain: fromPlain, attach: attach, safeHref: safeHref, cleanStyle: cleanStyle, MAX_HTML: MAX_HTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
