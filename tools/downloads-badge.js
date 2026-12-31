/* Writes assets/readme/downloads.svg from the real GitHub download counts. .github/workflows/badge.yml runs it daily. By hand:
     node tools/downloads-badge.js
   It counts installers and archives only (not update files, block maps or checksums), over every published release.
   README images cannot run code, so the number is baked into the picture and refreshed here. Needs the gh CLI. */
var cp = require('child_process'), fs = require('fs'), path = require('path');
var out = cp.execFileSync('gh', ['api', 'repos/p4inz-code/kanvaz/releases', '--paginate'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
/* --paginate prints one JSON array per page, back to back */
var pages = out.replace(/\]\s*\[/g, ',').trim(), rel = JSON.parse(pages), total = 0, latest = '';
var SKIP = /\.(yml|yaml|blockmap|txt|sha256|sha512|json|sig)$/i;
for (var i = 0; i < rel.length; i++) {
  if (rel[i].draft) continue;
  if (!latest && !rel[i].prerelease) latest = rel[i].tag_name;
  for (var j = 0; j < rel[i].assets.length; j++) if (!SKIP.test(rel[i].assets[j].name)) total += rel[i].assets[j].download_count;
}
/* short form, always rounded down, so the badge never claims more than the real count */
var num = total < 1000 ? String(total) : Math.floor(total / 1000) + 'k';
var w = 286, fontUi = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", mono = "Consolas,'SF Mono',Menlo,monospace";
var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' 66" width="' + w + '" height="66" role="img" aria-label="' + num + ' downloads of Kanvaz across all releases">\n' +
'<polygon points="0,0 262,0 280,18 280,60 0,60" transform="translate(6 6)" fill="#3fc5b8"/>\n' +
'<polygon points="0,0 262,0 280,18 280,60 0,60" fill="#1b1930"/>\n' +
'<rect width="60" height="60" fill="#f0b45e"/>\n' +
'<g transform="translate(17 17)" fill="none" stroke="#0b0b10" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter"><path d="M13 2v13M7 10l6 6 6-6M3 22h20"/></g>\n' +
'<text x="76" y="31" font-family="' + fontUi + '" font-size="22" font-weight="700" fill="#f2f0ff">' + num + '</text>\n' +
'<text x="76" y="48" font-family="' + fontUi + '" font-size="12" fill="#b5b3cc">downloads, all releases</text>\n' +
'<text x="272" y="55" text-anchor="end" font-family="' + mono + '" font-size="10" letter-spacing="1" fill="#b5b3cc" fill-opacity=".7">' + (latest || 'RELEASES').toUpperCase().replace('V', 'v') + '</text>\n' +
'</svg>\n';
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'readme', 'downloads.svg'), svg);
console.log('downloads.svg written: ' + num + ' from ' + total + ' (latest ' + latest + ')');
