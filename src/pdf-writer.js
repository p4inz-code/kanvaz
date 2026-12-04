/* pdf-writer.js — wraps one JPEG picture in a one-page PDF. Used by "Export board as PDF".

   The board is already rendered to a picture by the export code, so the PDF is that picture
   on a page of the same size: no fonts, no libraries, nothing downloaded. The JPEG bytes go
   in unchanged (DCTDecode), so there is no second compression. Runs in the main process and
   in Node tests. Dual export at the bottom. */

var KanvazPdfWriter = (function() {

  /* The page is the picture's size in points (96 px per inch on screen, 72 points per inch in a
     PDF), and PDF viewers cap a page at 14400 points. */
  var PX_TO_PT = 0.75;
  var MAX_PT = 14400;

  /* Reads width, height and colour components from the JPEG's start-of-frame marker. */
  function jpegInfo(buf) {
    if (!buf || buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
    var i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xFF) { i++; continue; }
      var marker = buf[i + 1];
      if (marker === 0xFF) { i++; continue; }
      if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
      var len = (buf[i + 2] << 8) | buf[i + 3];
      var isSof = marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC;
      if (isSof) {
        var height = (buf[i + 5] << 8) | buf[i + 6];
        var width  = (buf[i + 7] << 8) | buf[i + 8];
        var comps  = buf[i + 9];
        if (!width || !height || (comps !== 1 && comps !== 3)) return null;
        return { width: width, height: height, components: comps };
      }
      i += 2 + len;
    }
    return null;
  }

  function num(n) { return String(Math.round(n * 100) / 100); }

  /* Returns a Buffer (or Uint8Array without Buffer) holding the PDF, or null if the input is not a
     usable baseline or progressive JPEG with one or three colour components. */
  function jpegToPdf(jpeg, title) {
    var info = jpegInfo(jpeg);
    if (!info) return null;
    var ptW = info.width * PX_TO_PT, ptH = info.height * PX_TO_PT;
    var shrink = Math.min(1, MAX_PT / Math.max(ptW, ptH));
    ptW *= shrink; ptH *= shrink;
    var cs = info.components === 1 ? '/DeviceGray' : '/DeviceRGB';
    var content = 'q ' + num(ptW) + ' 0 0 ' + num(ptH) + ' 0 0 cm /Im0 Do Q';

    var chunks = [];
    var offsets = [];
    var length = 0;
    function addText(s) { var b = Buffer.from(s, 'latin1'); chunks.push(b); length += b.length; }
    function addBuf(b) { chunks.push(b); length += b.length; }
    function startObj(n) { offsets[n] = length; addText(n + ' 0 obj\n'); }

    addText('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    startObj(1); addText('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj(2); addText('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    startObj(3);
    addText('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(ptW) + ' ' + num(ptH) + '] ' +
            '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    startObj(4);
    addText('<< /Type /XObject /Subtype /Image /Width ' + info.width + ' /Height ' + info.height +
            ' /ColorSpace ' + cs + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    addBuf(jpeg);
    addText('\nendstream\nendobj\n');
    startObj(5);
    addText('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
    var safeTitle = String(title || 'Kanvaz board').replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, 80) || 'Kanvaz board';
    startObj(6);
    addText('<< /Title (' + safeTitle + ') /Producer (Kanvaz) >>\nendobj\n');

    var xref = length;
    addText('xref\n0 7\n0000000000 65535 f \n');
    for (var n = 1; n <= 6; n++) addText(('0000000000' + offsets[n]).slice(-10) + ' 00000 n \n');
    addText('trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return Buffer.concat(chunks);
  }

  return { jpegToPdf: jpegToPdf, jpegInfo: jpegInfo };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazPdfWriter;
