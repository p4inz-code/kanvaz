/* plugin-search.js (9.9.2) — the Plugins screen's search, filters and sort. Pure: no DOM, tested in Node.
   Smart means: it matches what a plugin does (its description, keywords and permissions), not only its name; it
   knows a few everyday synonyms (frosted finds blur, glass and translucent); it forgives one typo in a word of
   four letters or more; and a word that starts the same way still matches (palet finds palette). It runs on this
   computer and uses no model. Dual export at the bottom. */

var KanvazPluginSearch = (function() {

  var SYNONYMS = {
    frosted: ['blur', 'glass', 'translucent', 'acrylic', 'vibrancy', 'transparent'], glass: ['frosted', 'blur', 'translucent'], blur: ['frosted', 'glass', 'soften'],
    wallpaper: ['background', 'image', 'picture', 'backdrop'], background: ['wallpaper', 'image', 'backdrop'],
    palette: ['colour', 'color', 'swatch', 'swatches', 'theme'], colour: ['color', 'palette', 'swatch'], color: ['colour', 'palette', 'swatch'],
    theme: ['colours', 'colors', 'skin', 'look', 'appearance'], skin: ['theme', 'look'], dark: ['theme', 'night'], light: ['theme', 'day'],
    export: ['save', 'output', 'download', 'convert'], import: ['load', 'open', 'add'], ai: ['assistant', 'llm', 'claude', 'agent', 'mcp'],
    template: ['preset', 'starter', 'layout'], bridge: ['connect', 'connector', 'link', 'api', 'mcp'], connect: ['bridge', 'link', 'connector'],
    claude: ['ai', 'assistant', 'mcp', 'agent'], assistant: ['ai', 'claude', 'mcp'], agent: ['ai', 'mcp'], llm: ['ai', 'mcp'],
    tool: ['utility', 'helper'], font: ['typeface', 'text', 'type'], note: ['text', 'writing'], shortcut: ['key', 'keys', 'hotkey', 'keyboard']
  };

  function words(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w) { return w; }); }

  function lev1(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }

  /* The text a plugin is searched by, in three weights. */
  function fields(p) {
    var m = (p && p.manifest) || {};
    return {
      name: words(m.name + ' ' + (p.folder || '')),
      what: words((m.description || '') + ' ' + (Array.isArray(m.keywords) ? m.keywords.join(' ') : '') + ' ' + (m.type || '') + ' ' + (m.kind || '')),
      meta: words((Array.isArray(m.permissions) ? m.permissions.join(' ') : '') + ' ' + (m.id || '') + ' ' + (m.author || ''))
    };
  }

  function hit(word, list) {
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (w === word) return 3;
      if (word.length >= 3 && (w.indexOf(word) === 0 || word.indexOf(w) === 0 && w.length >= 4)) return 2;
      if (word.length >= 4 && w.length >= 4 && lev1(word, w)) return 1.5;
    }
    return 0;
  }

  /* Score of one plugin for a query, 0 when it does not match. Every typed word must match (itself or a synonym). */
  function score(p, query) {
    var qw = words(query);
    if (!qw.length) return 1;
    var f = fields(p), total = 0;
    for (var i = 0; i < qw.length; i++) {
      var best = 0, tries = [qw[i]].concat(SYNONYMS[qw[i]] || []);
      for (var t = 0; t < tries.length; t++) {
        var syn = t > 0 ? 0.6 : 1;
        best = Math.max(best, hit(tries[t], f.name) * 3 * syn, hit(tries[t], f.what) * 2 * syn, hit(tries[t], f.meta) * 1 * syn);
      }
      if (!best) return 0;
      total += best;
    }
    return total;
  }

  /* Filters. state: enabled, needs review, invalid. */
  function stateOf(p) {
    if (!p.valid) return 'invalid';
    if (p.needsConsent) return 'review';
    return p.enabled ? 'enabled' : 'disabled';
  }
  function matchFilter(p, filter) {
    if (!filter || filter === 'all') return true;
    var s = stateOf(p);
    if (filter === 'enabled') return s === 'enabled';
    if (filter === 'disabled') return s === 'disabled';
    if (filter === 'review') return s === 'review';
    if (filter === 'problems') return s === 'invalid';
    var m = (p.manifest || {});
    if (filter === 'official') return /^studio\.p4inz\./.test(m.id || '');
    if (filter === 'yours') return !/^studio\.p4inz\./.test(m.id || '') && p.valid;
    return true;
  }

  var SORTS = {
    name: function(a, b) { return String((a.manifest && a.manifest.name) || a.folder).toLowerCase() < String((b.manifest && b.manifest.name) || b.folder).toLowerCase() ? -1 : 1; },
    state: function(a, b) { var o = { review: 0, enabled: 1, disabled: 2, invalid: 3 }; var d = o[stateOf(a)] - o[stateOf(b)]; return d || SORTS.name(a, b); },
    version: function(a, b) { return String((b.manifest && b.manifest.version) || '').localeCompare(String((a.manifest && a.manifest.version) || ''), undefined, { numeric: true }) || SORTS.name(a, b); }
  };

  /* The whole pipeline: filter, search, then sort (best match first when searching). */
  function run(plugins, opts) {
    opts = opts || {};
    var out = [];
    for (var i = 0; i < plugins.length; i++) {
      if (!matchFilter(plugins[i], opts.filter)) continue;
      var s = score(plugins[i], opts.query);
      if (s > 0) out.push({ p: plugins[i], s: s });
    }
    var sorter = SORTS[opts.sort] || SORTS.name;
    out.sort(function(a, b) { if (opts.query && b.s !== a.s) return b.s - a.s; return sorter(a.p, b.p); });
    return out.map(function(x) { return x.p; });
  }

  function counts(plugins) {
    var c = { all: plugins.length, enabled: 0, disabled: 0, review: 0, problems: 0, official: 0, yours: 0 };
    for (var i = 0; i < plugins.length; i++) {
      var s = stateOf(plugins[i]);
      if (s === 'enabled') c.enabled++; else if (s === 'disabled') c.disabled++; else if (s === 'review') c.review++; else c.problems++;
      if (matchFilter(plugins[i], 'official')) c.official++;
      if (matchFilter(plugins[i], 'yours')) c.yours++;
    }
    return c;
  }

  var api = { run: run, score: score, counts: counts, stateOf: stateOf, matchFilter: matchFilter, words: words, lev1: lev1, SORTS: SORTS, SYNONYMS: SYNONYMS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
