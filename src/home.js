/* home.js: the Home window. A small island in the middle of the board (locked design, demo/home-splash):
   a slideshow of the app, New board and Recent boards side by side, the usual actions underneath, and three small
   islands for support, a tip and the "don't show on start" choice. boards.js gathers the data and the actions and
   hands them to build(). Nothing here is made up: recent boards, templates and the version are the real ones. ES5. */

var KanvazHome = (function() {

  var SLIDES = [
    { src: '../assets/home/s1.jpg', alt: 'A Kanvaz board with pictures, a note and colour cards', cap: 'One board for all your references' },
    { src: '../assets/home/s2.jpg', alt: 'The right-click wheel open on a picture', cap: 'The right-click wheel, made yours' },
    { src: '../assets/home/s3.jpg', alt: 'The Settings window on Appearance', cap: 'Settings that change the board as you move them' },
    { src: '../assets/home/s4.jpg', alt: 'The same board in the light theme', cap: 'Dark, light and high contrast' }
  ];
  var FEATURED = ['mood-board', 'filmmaking', 'game-art', 'ui-ux-design', '3d-asset', 'storyboard'];
  var SLIDE_MS = 4200;

  var ICONS = {
    file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
    blank: '<path d="M14 3H6v18h12V7z"/><path d="M12 11v6M9 14h6"/>',
    grid: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
    all: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
    open: '<path d="M3 6h7l2 2h9v11H3z"/>',
    recover: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/><path d="M12 8v4l3 2"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    heart: '<path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>'
  };

  function svg(name, fill) {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="' + (fill ? 'none' : 'currentColor') + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function each(a, fn) { for (var i = 0; i < a.length; i++) fn(a[i], i); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

  function row(opts) {
    var r = el('div', 'hm-it' + (opts.disabled ? ' off' : ''));
    r.setAttribute('role', 'button'); r.setAttribute('tabindex', opts.disabled ? '-1' : '0');
    if (opts.disabled) r.setAttribute('aria-disabled', 'true');
    var ic = el('span', 'hm-ic'); ic.innerHTML = svg(opts.icon); r.appendChild(ic);
    if (opts.thumb) {
      var th = el('span', 'hm-th'); th.style.backgroundImage = 'url(' + opts.thumb + ')'; r.insertBefore(th, ic); ic.style.display = 'none';
    }
    r.appendChild(el('span', 'hm-nm', opts.label));
    if (opts.meta) r.appendChild(el('span', 'hm-meta', opts.meta));
    if (opts.kbd) r.appendChild(el('kbd', '', opts.kbd));
    if (!opts.disabled) {
      r.addEventListener('click', opts.onClick);
      r.addEventListener('keydown', function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); opts.onClick(); } });
    }
    return r;
  }

  function nameOf(p) { var parts = String(p).split(/[\\/]/); return parts[parts.length - 1].replace(/\.kanvaz$/i, ''); }

  /* opts: recent, templates, version, closeStartup, relTime(ms), actions{...}, skipOnStart (bool), setSkip(bool) */
  function build(o) {
    var A = o.actions, overlay = el('div', 'hm-overlay'); overlay.id = 'startup-screen';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-label', 'Home');
    overlay.addEventListener('mousedown', function(e) { if (e.target === overlay) o.closeStartup(); });

    var wrap = el('div', 'hm-splash'), card = el('div', 'hm-card');

    /* Slideshow */
    var show = el('div', 'hm-show'), imgs = [], ticks = el('div', 'hm-ticks'), tickEls = [], cap = el('div', 'hm-cap'), n = 0, timer = null;
    each(SLIDES, function(s) {
      var im = document.createElement('img'); im.className = 'hm-slide'; im.src = s.src; im.alt = s.alt; im.draggable = false; show.appendChild(im); imgs.push(im);
      var t = el('button', 'hm-tick'); t.type = 'button'; t.setAttribute('aria-label', s.cap); t.appendChild(document.createElement('i')); ticks.appendChild(t); tickEls.push(t);
    });
    var brand = el('div', 'hm-brand'); var logo = document.createElement('img'); logo.src = '../assets/icons/icon-128.png'; logo.width = 26; logo.height = 26; logo.alt = '';
    brand.appendChild(logo); brand.appendChild(el('span', '', 'Kanvaz'));
    show.appendChild(el('div', 'hm-shade')); show.appendChild(brand); show.appendChild(el('div', 'hm-ver', o.version)); show.appendChild(cap); show.appendChild(ticks);
    function reduced() { return typeof KanvazAppearance !== 'undefined' && KanvazAppearance.reducedMotion && KanvazAppearance.reducedMotion(); }
    function go(i) {
      n = (i + SLIDES.length) % SLIDES.length;
      each(imgs, function(im, k) { im.classList.toggle('on', k === n); });
      each(tickEls, function(t, k) { t.classList.remove('on', 'done'); if (k < n) t.classList.add('done'); if (k === n) { void t.offsetWidth; t.classList.add('on'); } });
      cap.textContent = SLIDES[n].cap;
    }
    function stop() { if (timer) { clearTimeout(timer); timer = null; } }
    function start() { stop(); if (reduced()) return; timer = setTimeout(function() { go(n + 1); start(); }, SLIDE_MS); }
    each(tickEls, function(t, k) { t.addEventListener('click', function() { go(k); start(); }); });
    show.addEventListener('mouseenter', stop); show.addEventListener('mouseleave', function() { go(n); start(); });
    overlay._stop = stop;
    card.appendChild(show);

    /* Columns */
    var cols = el('div', 'hm-cols'), left = el('div', 'hm-col'), right = el('div', 'hm-col');
    left.appendChild(el('h4', '', 'New board'));
    left.appendChild(row({ icon: 'blank', label: 'Blank board', kbd: 'Ctrl N', onClick: A.newBoard }));
    var byId = {}; each(o.templates || [], function(t) { byId[t.id] = t; });
    var feat = FEATURED.filter(function(id) { return byId[id]; }).map(function(id) { return byId[id]; });
    each(o.templates || [], function(t) { if (feat.length < 5 && feat.indexOf(t) === -1) feat.push(t); });
    each(feat.slice(0, 5), function(t) { left.appendChild(row({ icon: 'grid', label: t.name, onClick: function() { A.useTemplate(t); } })); });
    if ((o.templates || []).length) left.appendChild(row({ icon: 'all', label: 'All templates (' + o.templates.length + ')', onClick: A.browseTemplates }));

    right.appendChild(el('h4', '', 'Recent boards'));
    var recent = o.recent || [];
    if (!recent.length) right.appendChild(el('div', 'hm-empty', 'No boards yet. Your boards will show up here.'));
    each(recent.slice(0, 6), function(entry) {
      var p = typeof entry === 'string' ? entry : entry.path;
      right.appendChild(row({ icon: 'file', label: nameOf(p), meta: entry && entry.mtimeMs ? o.relTime(entry.mtimeMs) : '', thumb: entry && entry.thumbnailDataUrl, onClick: function() { A.openRecent(p); } }));
    });
    cols.appendChild(left); cols.appendChild(right); card.appendChild(cols);

    /* Foot */
    card.appendChild(el('div', 'hm-sep'));
    var foot = el('div', 'hm-cols hm-foot'), fl = el('div', 'hm-col'), fr = el('div', 'hm-col');
    fl.appendChild(row({ icon: 'open', label: 'Open a board', kbd: 'Ctrl O', onClick: A.openBoard }));
    var rec = row({ icon: 'recover', label: 'Recover last session', onClick: A.recover });
    fl.appendChild(rec);
    fr.appendChild(row({ icon: 'web', label: "What's new in " + o.version, onClick: A.whatsNew }));
    fr.appendChild(row({ icon: 'gear', label: 'Settings', kbd: 'S', onClick: A.settings }));
    foot.appendChild(fl); foot.appendChild(fr); card.appendChild(foot);
    if (A.canRecover) {
      A.canRecover().then(function(yes) {
        if (yes) return;
        rec.classList.add('off'); rec.setAttribute('aria-disabled', 'true'); rec.setAttribute('tabindex', '-1');
        var label = rec.querySelector('.hm-nm'); if (label) label.textContent = 'Nothing to recover';
        rec.removeEventListener('click', A.recover);
        rec.replaceWith(rec.cloneNode(true));
      }).catch(function() {});
    }
    wrap.appendChild(card);

    /* Small islands */
    var chips = el('div', 'hm-chips');
    var sup = el('button', 'hm-chip sup'); sup.type = 'button'; sup.innerHTML = svg('heart', true);
    var st = el('span'); st.innerHTML = '<b>Support P4inz</b> and keep Kanvaz free'; sup.appendChild(st); sup.addEventListener('click', A.support);
    var tip = el('div', 'hm-chip tip'); tip.appendChild(el('span', '', 'Tip: press ')); tip.appendChild(el('b', '', 'Tab')); tip.appendChild(el('span', '', ' to hide every panel'));
    var skip = el('button', 'hm-chip'); skip.type = 'button'; skip.setAttribute('role', 'checkbox'); skip.setAttribute('aria-checked', o.skipOnStart ? 'true' : 'false');
    var mark = el('span', 'kz-check' + (o.skipOnStart ? ' on' : '')); skip.appendChild(mark); skip.appendChild(el('span', '', "Don't show on start"));
    skip.addEventListener('click', function() { var on = !mark.classList.contains('on'); mark.classList.toggle('on', on); skip.setAttribute('aria-checked', on ? 'true' : 'false'); o.setSkip(on); });
    chips.appendChild(sup); chips.appendChild(tip); chips.appendChild(skip); wrap.appendChild(chips);
    overlay.appendChild(wrap);

    /* Keyboard: arrows walk the rows, Escape is handled by boards.js */
    overlay.addEventListener('keydown', function(e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var items = [].slice.call(overlay.querySelectorAll('.hm-it:not(.off), .hm-chip')), i = items.indexOf(document.activeElement);
      if (i === -1) return;
      e.preventDefault(); var j = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[j].focus();
    });

    go(0); start();
    return { overlay: overlay, focusFirst: function() { var f = overlay.querySelector('.hm-it'); if (f) f.focus(); } };
  }

  var api = { build: build, SLIDES: SLIDES, FEATURED: FEATURED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
