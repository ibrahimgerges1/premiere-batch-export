/* Batch Export Direct - presets: listing, quick-setting overrides, Save as preset.
   .epr files are XML. Values are edited as text so the rest of the file stays byte-identical. */
(function (global) {
  'use strict';
  var fs = window.cep.fs;

  var SYS_DIR = 'MediaIO/systempresets';

  // Premiere export formats. Each folder name is <ExporterClassID hex>_<ExporterFileType hex>.
  // Names follow Premiere's Format menu (read from Media Encoder's PresetTree.xml).
  var FORMATS = [
    { id: 'h264', name: 'H.264', kind: 'video', ext: 'mp4', folders: ['4E49434B_48323634'] },
    { id: 'hevc', name: 'HEVC (H.265)', kind: 'video', ext: 'mp4', folders: ['4A454646_48455643'] },
    { id: 'quicktime', name: 'QuickTime', kind: 'video', ext: 'mov', folders: ['3F3F3F3F_4D6F6F56'] },
    { id: 'h264bd', name: 'H.264 Blu-ray', kind: 'video', ext: 'm4v', folders: ['4E49434B_48323642'] },
    { id: 'mpeg4', name: 'MPEG4', kind: 'video', ext: '3gp', folders: ['4E49434B_4D503420'] },
    { id: 'mpeg2', name: 'MPEG2', kind: 'video', ext: 'mpg', folders: ['4C4F5249_6D706732'] },
    { id: 'mpeg2dvd', name: 'MPEG2-DVD', kind: 'video', ext: 'm2v', folders: ['4C4F5249_64766420'] },
    { id: 'mpeg2bd', name: 'MPEG2 Blu-ray', kind: 'video', ext: 'm2v', folders: ['4C4F5249_6D626420'] },
    { id: 'mxf', name: 'MXF OP1a', kind: 'video', ext: 'mxf', folders: ['4d584620_444d5846', '58444341_4d584658'] },
    { id: 'proresmxf', name: 'Apple ProRes MXF OP1a', kind: 'video', ext: 'mxf', folders: ['4D584620_504D5846'] },
    { id: 'j2kmxf', name: 'JPEG 2000 MXF OP1a', kind: 'video', ext: 'mxf', folders: ['4D584620_4A4D5846'] },
    { id: 'as10', name: 'AS-10', kind: 'video', ext: 'mxf', folders: ['41533130_4D583130'] },
    { id: 'as11', name: 'AS-11', kind: 'video', ext: 'mxf', folders: ['41533131_4d583131'] },
    { id: 'p2', name: 'P2 Movie', kind: 'video', ext: 'mxf', folders: ['50324D58_4D584620'] },
    { id: 'avi', name: 'AVI', kind: 'video', ext: 'avi', folders: ['3F3F3F3F_41564956'] },
    { id: 'aviu', name: 'AVI (Uncompressed)', kind: 'video', ext: 'avi', folders: ['55636D70_41564956'] },
    { id: 'wmv', name: 'Windows Media', kind: 'video', ext: 'wmv', folders: ['3F3F3F3F_574D5620'] },
    { id: 'agif', name: 'Animated GIF', kind: 'video', ext: 'gif', folders: ['47494666_47494666'] },
    { id: 'mp3', name: 'MP3', kind: 'audio', ext: 'mp3', folders: ['3F3F3F3F_4D503320'] },
    { id: 'aac', name: 'AAC Audio', kind: 'audio', ext: 'aac', folders: ['4E49434B_41414320'] },
    { id: 'wav', name: 'Waveform Audio', kind: 'audio', ext: 'wav', folders: ['3F3F3F3F_57415645'] },
    { id: 'aiff', name: 'AIFF', kind: 'audio', ext: 'aif', folders: ['3F3F3F3F_41494646'] },
    { id: 'png', name: 'PNG', kind: 'image', ext: 'png', folders: ['3F3F3F3F_504E4720'] },
    { id: 'jpeg', name: 'JPEG', kind: 'image', ext: 'jpg', folders: ['3F3F3F3F_4A504547'] },
    { id: 'tiff', name: 'TIFF', kind: 'image', ext: 'tif', folders: ['3F3F3F3F_54494646'] },
    { id: 'targa', name: 'Targa', kind: 'image', ext: 'tga', folders: ['3F3F3F3F_54504943'] },
    { id: 'bmp', name: 'BMP', kind: 'image', ext: 'bmp', folders: ['3F3F3F3F_44494242'] },
    { id: 'dpx', name: 'DPX', kind: 'image', ext: 'dpx', folders: ['3F3F3F3F_44505820'] },
    { id: 'exr', name: 'OpenEXR', kind: 'image', ext: 'exr', folders: ['65455852_6F455852'] },
    { id: 'gif', name: 'GIF', kind: 'image', ext: 'gif', folders: ['47494653_47494666'] }
  ];
  // Fixed color per format, so each one is recognised at a glance (readable on the dark panel).
  // Main formats get clearly different hues; video = blues/purples/teals, audio = oranges/yellows, image = greens/pinks/reds.
  var FORMAT_COLORS = {
    h264: '#4da3ff', hevc: '#b388ff', quicktime: '#2ec4b6', h264bd: '#8ec5ff', mpeg4: '#94a3b8',
    mpeg2: '#7c8cff', mpeg2dvd: '#9fa8ff', mpeg2bd: '#b8bfff', mxf: '#4dd0e1', proresmxf: '#26a69a',
    j2kmxf: '#80cbc4', as10: '#90a4ae', as11: '#b0bec5', p2: '#78909c', avi: '#9ccc65', aviu: '#c5e1a5',
    wmv: '#64b5f6', agif: '#f06292',
    mp3: '#ff9800', aac: '#ffc107', wav: '#ffe066', aiff: '#ffb74d',
    png: '#5fd068', jpeg: '#ef5350', tiff: '#ce93d8', targa: '#bcaaa4', bmp: '#d4e157', dpx: '#ff8a65',
    exr: '#f8a5c2', gif: '#ec407a'
  };
  var FORMAT_BY_ID = {}, FORMAT_BY_KEY = {};
  FORMATS.forEach(function (f) {
    f.color = FORMAT_COLORS[f.id] || '#c8c8c8';
    FORMAT_BY_ID[f.id] = f;
    f.folders.forEach(function (d) {
      var p = d.split('_');
      FORMAT_BY_KEY[parseInt(p[0], 16) + '_' + parseInt(p[1], 16)] = f;
    });
  });

  function formatOfXml(xml) {
    var c = /<ExporterClassID>(\d+)</.exec(xml || ''), t = /<ExporterFileType>(\d+)</.exec(xml || '');
    return (c && t && FORMAT_BY_KEY[c[1] + '_' + t[1]]) || null;
  }

  // ADBEVideoMatchSource is a 4-byte bitmask (little endian).
  // byte0: 0x04 = frame rate, 0x01|0x10 = frame size / pixel aspect (cleared together for a custom size)
  // byte1: low bits 0x01/0x02/0x04 = Adaptive High/Medium/Low bitrate
  var MS_FPS = 0x04, MS_SIZE = 0x01 | 0x10;
  var ADAPTIVE = { high: 1, medium: 2, low: 4 };

  // Per-byte checksum Adobe stores next to ParamArbData (linear per byte, xor 0x8d), verified on 12 samples.
  var CK_BASIS = [0x96, 0x2c, 0x19, 0x32, 0x64, 0xc8, 0x90, 0x20];
  function ckByte(b) { var r = 0; for (var i = 0; i < 8; i++) { if (b & (1 << i)) { r ^= CK_BASIS[i]; } } return r ^ 0x8d; }
  function checksum(bytes) {
    var v = 0;
    for (var i = 0; i < bytes.length && i < 4; i++) { v = v * 256 + ckByte(bytes[i]); }
    return v >>> 0;
  }

  function read(path) { var r = fs.readFile(path); return r.err === 0 ? r.data : null; }
  function join(a, b) { return a.replace(/[\\\/]+$/, '') + '/' + b; }
  function readdir(path) { var r = fs.readdir(path); return r.err === 0 ? r.data : []; }
  function isDir(path) { var r = fs.stat(path); return r.err === 0 && r.data.isDirectory(); }

  function displayName(xml, fallback) {
    var m = /<PresetName>([\s\S]*?)<\/PresetName>/.exec(xml || '');
    if (!m) { return fallback; }
    var n = m[1];
    var loc = /PresetName=([^)]*)\)/.exec(n);   // ($$$/AME/.../PresetName=Name)
    return (loc ? loc[1] : n).trim() || fallback;
  }

  function fileTypeExt(xml) {
    var f = formatOfXml(xml);
    return f ? f.ext : 'mp4';
  }

  /* Formats that have presets in this Premiere install, in menu order: [{id,name,kind,ext}] */
  function formats(pproDir) {
    var sys = join(pproDir, SYS_DIR);
    return FORMATS.filter(function (f) {
      return f.folders.some(function (d) { return readdir(join(sys, d)).some(function (n) { return /\.epr$/i.test(n); }); });
    }).map(function (f) { return { id: f.id, name: f.name, kind: f.kind, ext: f.ext, color: f.color }; });
  }

  /* Which quick settings a preset supports. */
  function capabilities(path) {
    var x = read(path) || '';
    var has = function (id) { return x.indexOf('<ParamIdentifier>' + id + '</ParamIdentifier>') >= 0; };
    var f = formatOfXml(x);
    return {
      format: f ? f.id : '',
      res: has('ADBEVideoWidth') && has('ADBEVideoHeight'),
      fps: has('ADBEVideoFPS'),
      bitrate: has('ADBEVideoTargetBitrate'),
      adaptive: has('ADBEVideoMatchSource') && /<ParamIdentifier>ADBEVideoMatchSource<\/ParamIdentifier>\s*<ParamArbData/.test(x),
      enc: has('ADBEMPEGVideoEncodingPerformanceParam'),
      abr: has('ADBEAudioBitrate')
    };
  }

  // Newest "Adobe Media Encoder/<ver>/Presets" folder under Documents.
  function userPresetDir(docs) {
    var base = join(docs, 'Adobe/Adobe Media Encoder');
    var vers = readdir(base).filter(function (n) { return /^\d+(\.\d+)?$/.test(n) && isDir(join(base, n)); });
    vers.sort(function (a, b) { return parseFloat(b) - parseFloat(a); });
    return vers.length ? join(join(base, vers[0]), 'Presets') : '';
  }

  function presetSortKey(name) {
    var order = ['Adaptive High', 'Adaptive Medium', 'Adaptive Low'];
    for (var i = 0; i < order.length; i++) { if (name.indexOf(order[i]) >= 0) { return '0' + i + name; } }
    return '1' + name;
  }

  function readPresetDir(dir) {
    var items = [];
    if (!dir) { return items; }
    readdir(dir).forEach(function (n) {
      if (!/\.epr$/i.test(n)) { return; }
      var p = join(dir, n), x = read(p), f = formatOfXml(x);
      items.push({ name: displayName(x, n.replace(/\.epr$/i, '')), path: p, ext: f ? f.ext : 'mp4', format: f ? f.id : '' });
    });
    items.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    return items;
  }

  /* Presets for one format: {groups:[{group, items:[{name, path, ext, format}]}], userDir} */
  function list(pproDir, docs, importDir, formatId) {
    var fmt = FORMAT_BY_ID[formatId] || FORMAT_BY_ID.h264;
    var only = function (items) { return items.filter(function (it) { return it.format === fmt.id; }); };
    var groups = [];
    var imported = only(readPresetDir(importDir));
    imported.forEach(function (it) { it.imported = true; });
    if (imported.length) { groups.push({ group: 'Imported', items: imported }); }
    var udir = userPresetDir(docs);
    var mine = only(readPresetDir(udir));
    if (mine.length) { groups.push({ group: 'My presets (Media Encoder)', items: mine }); }

    var match = [], rest = [];
    fmt.folders.forEach(function (d) {
      readPresetDir(join(join(pproDir, SYS_DIR), d)).forEach(function (it) {
        if (/^VR /.test(it.name)) { return; }
        it.format = fmt.id; it.ext = fmt.ext;
        (/Match Source/i.test(it.name) ? match : rest).push(it);
      });
    });
    match.sort(function (a, b) { return presetSortKey(a.name).localeCompare(presetSortKey(b.name)); });
    if (match.length) { groups.push({ group: 'Match Source (' + fmt.name + ')', items: match }); }
    if (rest.length) { groups.push({ group: fmt.name, items: rest }); }
    return { groups: groups, userDir: udir, format: fmt.id };
  }

  // ---------- editing ----------
  function eachParam(xml, id, fn) {
    var re = /<ExporterParam [^>]*>[\s\S]*?<\/ExporterParam>/g;
    var tag = '<ParamIdentifier>' + id + '</ParamIdentifier>';
    var found = false;
    var out = xml.replace(re, function (block) {
      if (block.indexOf(tag) < 0) { return block; }
      found = true;
      return fn(block);
    });
    return { xml: out, found: found };
  }

  function setValue(xml, id, value) {
    return eachParam(xml, id, function (b) {
      return /<ParamValue>[\s\S]*?<\/ParamValue>/.test(b)
        ? b.replace(/<ParamValue>[\s\S]*?<\/ParamValue>/, '<ParamValue>' + value + '</ParamValue>')
        : b;
    });
  }

  function getMatchSource(xml) {
    var bytes = null;
    eachParam(xml, 'ADBEVideoMatchSource', function (b) {
      var m = /<ParamArbData[^>]*>([^<]*)<\/ParamArbData>/.exec(b);
      if (m && !bytes) {
        var s = atob(m[1]); bytes = [];
        for (var i = 0; i < s.length; i++) { bytes.push(s.charCodeAt(i)); }
      }
      return b;
    });
    return bytes;
  }

  function setMatchSource(xml, bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) { s += String.fromCharCode(bytes[i]); }
    var b64 = btoa(s), ck = checksum(bytes);
    return eachParam(xml, 'ADBEVideoMatchSource', function (b) {
      return b.replace(/<ParamArbData[^>]*>[^<]*<\/ParamArbData>/,
        '<ParamArbData Encoding="base64" Checksum="' + ck + '">' + b64 + '</ParamArbData>');
    }).xml;
  }

  function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
  // Adobe writes floats like "10." or "15.2".
  function fixed(n) { var v = Math.round(n * 1000) / 1000; return v % 1 === 0 ? v + '.' : String(v); }

  /* ov: {res:'preset'|'custom', w, h, fps:'preset'|value, bitrate:'preset'|'high'|'medium'|'low'|'custom', mbps,
          enc:'preset'|'hw'|'sw', abr:'preset'|kbps}
     Returns {xml, notes:[...] } */
  function applyOverrides(xml, ov) {
    var notes = [];
    var ms = getMatchSource(xml);
    var r;

    if (ov.res === 'custom' && num(ov.w) && num(ov.h)) {
      if (ms) { ms[0] &= ~MS_SIZE; }
      xml = setValue(xml, 'ADBEVideoWidth', Math.round(num(ov.w))).xml;
      xml = setValue(xml, 'ADBEVideoHeight', Math.round(num(ov.h))).xml;
      xml = setValue(xml, 'ADBEVideoAspect', '1,1').xml;
    }
    if (ov.fps && ov.fps !== 'preset' && num(ov.fps)) {
      if (ms) { ms[0] &= ~MS_FPS; }
      r = setValue(xml, 'ADBEVideoFPS', Math.round(254016000000 / num(ov.fps)));
      xml = r.xml; if (!r.found) { notes.push('Frame rate is not adjustable in this preset.'); }
    }
    if (ov.bitrate && ov.bitrate !== 'preset') {
      if (ADAPTIVE[ov.bitrate]) {
        if (ms && ms.length > 1) { ms[1] = (ms[1] & ~0x07) | ADAPTIVE[ov.bitrate]; }
        else { notes.push('Adaptive bitrate needs a Match Source preset; bitrate left as is.'); }
      } else if (ov.bitrate === 'custom' && num(ov.mbps)) {
        if (ms && ms.length > 1) { ms[1] &= ~0x07; }
        xml = setValue(xml, 'ADBEVideoTargetBitrate', fixed(num(ov.mbps))).xml;
        xml = setValue(xml, 'ADBEVideoMaxBitrate', fixed(num(ov.mbps) * 1.25)).xml;
        xml = setValue(xml, 'ADBEVideoMinBitrate', fixed(Math.max(1, num(ov.mbps) * 0.5))).xml;
      }
    }
    if (ov.enc === 'hw' || ov.enc === 'sw') {
      r = setValue(xml, 'ADBEMPEGVideoEncodingPerformanceParam', ov.enc === 'hw' ? 1 : 0);
      xml = r.xml; if (!r.found) { notes.push('Encoding mode is not adjustable in this preset.'); }
    }
    if (ov.abr && ov.abr !== 'preset' && num(ov.abr)) {
      xml = setValue(xml, 'ADBEAudioBitrate', Math.round(num(ov.abr))).xml;
    }
    if (ms) { xml = setMatchSource(xml, ms); }
    return { xml: xml, notes: notes };
  }

  function hasOverrides(ov) {
    if (!ov) { return false; }
    return (ov.res === 'custom' && num(ov.w) && num(ov.h)) ||
      (ov.fps && ov.fps !== 'preset') ||
      (ov.bitrate && ov.bitrate !== 'preset') ||
      (ov.enc === 'hw' || ov.enc === 'sw') ||
      (ov.abr && ov.abr !== 'preset');
  }

  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }
  function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* Writes an overridden copy to tmpPath. Returns {path, notes}. */
  function buildTemp(srcPath, ov, tmpPath) {
    var xml = read(srcPath);
    if (xml === null) { return { error: 'Cannot read preset: ' + srcPath }; }
    var r = applyOverrides(xml, ov);
    var w = fs.writeFile(tmpPath, r.xml);
    if (w.err !== 0) { return { error: 'Cannot write temp preset (' + w.err + ')' }; }
    return { path: tmpPath, notes: r.notes };
  }

  /* Save the (overridden) preset as a user preset and register it in Media Encoder's PresetTree.xml. */
  function saveAs(srcPath, ov, name, userDir) {
    if (!userDir) { return { error: 'Media Encoder presets folder not found.' }; }
    var clean = String(name).replace(/[\\\/:*?"<>|]/g, '_').trim();
    if (!clean) { return { error: 'Enter a preset name.' }; }
    var xml = read(srcPath);
    if (xml === null) { return { error: 'Cannot read preset.' }; }
    xml = applyOverrides(xml, ov).xml;
    var id = uuid();
    xml = xml.replace(/<PresetName>[\s\S]*?<\/PresetName>/, '<PresetName>' + xmlEsc(clean) + '</PresetName>')
      .replace(/<PresetComments>[\s\S]*?<\/PresetComments>/, '<PresetComments></PresetComments>')
      .replace(/<PresetID>[^<]*<\/PresetID>/, '<PresetID>' + id + '</PresetID>')
      .replace(/<PresetCreatorApp>[^<]*<\/PresetCreatorApp>/, '<PresetCreatorApp>Adobe Media Encoder</PresetCreatorApp>')
      .replace(/<FolderDisplayPath>[^<]*<\/FolderDisplayPath>/, '<FolderDisplayPath></FolderDisplayPath>');
    var outPath = join(userDir, clean + '.epr');
    if (fs.stat(outPath).err === 0) { return { error: 'A preset named "' + clean + '" already exists.' }; }
    var w = fs.writeFile(outPath, xml);
    if (w.err !== 0) { return { error: 'Cannot write preset (' + w.err + ')' }; }
    var reg = registerInTree(userDir, outPath, clean, id, xml);
    return { path: outPath, registered: reg };
  }

  function registerInTree(userDir, presetPath, name, id, presetXml) {
    var treePath = join(userDir, 'PresetTree.xml');
    var t = read(treePath);
    if (t === null) { return false; }
    var start = t.indexOf('<UserPresets');
    var end = t.indexOf('</UserPresets>', start);
    if (start < 0 || end < 0) { return false; }
    var close = t.lastIndexOf('</SubList>', end);
    if (close < start) { return false; }
    fs.writeFile(treePath + '.bak-batchexport', t);
    var block = t.substring(start, close);
    var count = (block.match(/<PresetsUIItem /g) || []).length - 1;
    var ft = (/<ExporterFileType>(\d+)</.exec(presetXml) || [])[1] || '';
    var cls = (/<ExporterClassID>(\d+)</.exec(presetXml) || [])[1] || '';
    var winPath = presetPath.replace(/\//g, '\\');
    var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + 'T' + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds()) + '.000000';
    var item =
      '\t\t\t\t<PresetsUIItem Version="4" Index="' + Math.max(0, count) + '">\n' +
      '\t\t\t\t\t<Name>' + xmlEsc(name) + '</Name>\n' +
      '\t\t\t\t\t<Comment></Comment>\n' +
      '\t\t\t\t\t<ProxyPreset Version="3">\n' +
      '\t\t\t\t\t\t<PresetModifiedTime>' + stamp + '</PresetModifiedTime>\n' +
      '\t\t\t\t\t\t<FolderDisplayPath></FolderDisplayPath>\n' +
      '\t\t\t\t\t\t<IngestPreset>false</IngestPreset>\n' +
      '\t\t\t\t\t\t<PresetFileType>' + ft + '</PresetFileType>\n' +
      '\t\t\t\t\t\t<PresetClassID>' + cls + '</PresetClassID>\n' +
      '\t\t\t\t\t\t<PresetID>' + id + '</PresetID>\n' +
      '\t\t\t\t\t\t<PresetName>' + xmlEsc(name) + '</PresetName>\n' +
      '\t\t\t\t\t\t<PresetPath>' + xmlEsc(winPath) + '</PresetPath>\n' +
      '\t\t\t\t\t</ProxyPreset>\n' +
      '\t\t\t\t\t<FormatName>' + xmlEsc((formatOfXml(presetXml) || { name: '' }).name) + '</FormatName>\n' +
      '\t\t\t\t\t<PresetType>1</PresetType>\n' +
      '\t\t\t\t\t<ItemType>0</ItemType>\n' +
      '\t\t\t\t</PresetsUIItem>\n\t\t\t';
    var out = t.substring(0, close) + item + t.substring(close);
    return fs.writeFile(treePath, out).err === 0;
  }

  /* Copy an .epr into the panel's own presets folder so it is available in every project. */
  function importFile(srcPath, importDir) {
    var xml = read(srcPath);
    if (xml === null) { return { error: 'Cannot read ' + srcPath }; }
    if (xml.indexOf('<PremiereData') < 0 || xml.indexOf('<ExporterFileType>') < 0) {
      return { error: 'This file is not an Adobe export preset (.epr).' };
    }
    fs.makedir(importDir);
    var name = displayName(xml, srcPath.split(/[\\\/]/).pop().replace(/\.epr$/i, ''));
    var base = String(name).replace(/[\\\/:*?"<>|]/g, '_').trim() || 'Preset';
    // Same content already imported? Reuse it.
    var existing = readdir(importDir).filter(function (n) { return /\.epr$/i.test(n) && read(join(importDir, n)) === xml; })[0];
    if (existing) { return { path: join(importDir, existing), name: name, already: true }; }
    var file = base + '.epr', k = 2;
    while (fs.stat(join(importDir, file)).err === 0) { file = base + '_' + (k++) + '.epr'; }
    var out = join(importDir, file);
    var w = fs.writeFile(out, xml);
    if (w.err !== 0) { return { error: 'Cannot copy preset (' + w.err + ')' }; }
    return { path: out, name: name };
  }

  function removeImported(path, importDir) {
    var n = function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); };
    if (n(path).indexOf(n(importDir) + '/') !== 0) { return { error: 'Only imported presets can be removed here.' }; }
    var r = fs.deleteFile(path);
    return r.err === 0 ? { ok: true } : { error: 'Cannot remove preset (' + r.err + ')' };
  }

  global.Presets = {
    list: list, buildTemp: buildTemp, saveAs: saveAs, hasOverrides: hasOverrides,
    importFile: importFile, removeImported: removeImported,
    formats: formats, capabilities: capabilities,
    formatOf: function (path) { var f = formatOfXml(read(path)); return f ? f.id : ''; },
    fileTypeExt: function (path) { return fileTypeExt(read(path)); },
    _checksum: checksum, _applyOverrides: applyOverrides
  };
})(window);
