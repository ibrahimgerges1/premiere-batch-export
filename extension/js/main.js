/* Batch Export Direct - panel UI. */
(function () {
  'use strict';
  var fs = window.cep.fs;
  var cep = window.__adobe_cep__;

  // ---------- paths ----------
  function sysPath(t) {
    var raw = String(cep.getSystemPath(t) || '');
    var p = raw;
    try { p = decodeURIComponent(raw); } catch (e) {}
    return p.replace(/^file:\/*/i, '');
  }
  function dirname(p) { return p.replace(/[\\\/][^\\\/]*$/, ''); }
  function join(a, b) { return String(a).replace(/[\\\/]+$/, '') + '/' + b; }
  function norm(p) { return String(p || '').replace(/\\/g, '/'); }
  var EXT = norm(sysPath('extension'));
  if (!/^[A-Za-z]:\//.test(EXT)) {
    // Fallback: the user's own CEP extensions folder (no machine-specific paths).
    EXT = norm(sysPath('userData')) + '/Adobe/CEP/extensions/batch-export-direct';
  }

  // ---------- startup diagnostics ----------
  var DIAG = [];
  function diag(msg) {
    DIAG.push(new Date().toLocaleTimeString() + '  ' + msg);
    try { window.cep.fs.writeFile(join(EXT, 'logs/diag.txt'), DIAG.join('\n')); } catch (e) {}
  }
  function showError(msg) {
    diag('ERROR: ' + msg);
    var t = document.getElementById('tree');
    if (t) { t.innerHTML = ''; var d = document.createElement('div'); d.className = 'empty'; d.style.color = '#ef6b6b'; d.style.whiteSpace = 'pre-wrap'; d.textContent = msg; t.appendChild(d); }
  }
  function showStep(msg) {
    diag(msg);
    var t = document.getElementById('tree');
    if (t && !t.querySelector('.node')) { t.innerHTML = ''; var d = document.createElement('div'); d.className = 'empty'; d.textContent = msg; t.appendChild(d); }
  }
  window.onerror = function (m, src, line) { showError('Script error: ' + m + ' (' + String(src).split('/').pop() + ':' + line + ')'); };
  window.addEventListener('unhandledrejection', function (e) { showError('Error: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)); });
  diag('Panel start. extension=' + EXT + ' | raw=' + cep.getSystemPath('extension') + ' | host=' + cep.getSystemPath('hostApplication'));
  var PPRO_DIR = dirname(sysPath('hostApplication'));
  var SETTINGS_DIR = join(EXT, 'settings');
  var TMP_DIR = join(EXT, 'tmp');
  var LOG_DIR = join(EXT, 'logs');
  var IMPORT_DIR = join(EXT, 'presets');   // presets imported into the panel (shared by all projects)
  [SETTINGS_DIR, TMP_DIR, LOG_DIR, IMPORT_DIR].forEach(function (d) { fs.makedir(d); });
  function isImported(p) { return norm(p).toLowerCase().indexOf(norm(IMPORT_DIR).toLowerCase() + '/') === 0; }

  // ---------- host bridge ----------
  function es(code) { return new Promise(function (res) { cep.evalScript(code, function (r) { res(r); }); }); }
  function q(s) { return JSON.stringify(String(s)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function $(id) { return document.getElementById(id); }

  // ---------- state ----------
  var project = { projectPath: '', projectName: '', docs: '' };
  var presetInfo = { groups: [], userDir: '' };
  var tree = null;            // root bin node
  var seqById = {};           // id -> seq node
  var seqOrder = [];          // ids in display order
  var statusById = {};        // id -> waiting|running|done|failed|skipped|queued
  var failedIds = [];
  var running = false, stopRequested = false;
  var settings = null;

  var DEFAULT_QUICK = { res: 'preset', w: '', h: '', fps: 'preset', bitrate: 'preset', mbps: '', enc: 'preset', abr: 'preset' };

  function defaults() {
    return {
      outDir: defaultOutDir(), preset: '', customPresets: [], samePreset: true, perSeq: {},
      quick: JSON.parse(JSON.stringify(DEFAULT_QUICK)), prefix: '', suffix: '', existing: 'replace',
      useIO: false, checked: [], collapsed: [], format: 'h264'
    };
  }

  function defaultOutDir() {
    var p = norm(project.projectPath);
    if (!p) { return ''; }
    var dir = dirname(p);
    var root = /\/01_Project$/i.test(dir) ? dirname(dir) : dir;
    var exp = join(root, '06_Exports/Final');
    return fs.stat(exp).err === 0 ? exp : dir;
  }

  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; } return h.toString(16); }
  function settingsFile() { return join(SETTINGS_DIR, hash(norm(project.projectPath).toLowerCase() || 'none') + '.json'); }

  function loadSettings() {
    var s = defaults();
    var r = fs.readFile(settingsFile());
    if (r.err === 0) {
      try {
        var saved = JSON.parse(r.data);
        for (var k in saved) { if (saved.hasOwnProperty(k)) { s[k] = saved[k]; } }
        for (var qk in DEFAULT_QUICK) { if (!(qk in s.quick)) { s.quick[qk] = DEFAULT_QUICK[qk]; } }
      } catch (e) {}
    }
    settings = s;
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!settings || !project.projectPath) { return; }
      var data = JSON.parse(JSON.stringify(settings));
      data.projectPath = project.projectPath;
      fs.writeFile(settingsFile(), JSON.stringify(data, null, 1));
    }, 300);
  }

  // ---------- log ----------
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function logPath() { return join(LOG_DIR, today() + '.log'); }
  function log(msg, cls) {
    var el = $('log'), line = document.createElement('div');
    if (cls) { line.className = cls; }
    line.textContent = msg;
    el.appendChild(line); el.scrollTop = el.scrollHeight;
  }

  // ---------- helpers ----------
  function safe(n) { return String(n).replace(/[\\\/:*?"<>|]/g, '_').trim(); }
  function fmtDur(sec) {
    sec = Math.round(sec || 0);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (h ? ('0' + m).slice(-2) : m), ss = ('0' + s).slice(-2);
    return (h ? h + ':' : '') + mm + ':' + ss;
  }
  var extCache = {};
  function presetExt(path) {
    if (!path) { return 'mp4'; }
    if (!extCache[path]) { extCache[path] = Presets.fileTypeExt(path); }
    return extCache[path];
  }
  function presetFor(id) {
    if (settings.samePreset) { return settings.preset; }
    var p = settings.perSeq[id];
    return (p && findPreset(p)) ? p : settings.preset;   // per-sequence choice only counts if it belongs to the current format
  }
  function baseName(seq) { return safe(settings.prefix + seq.name + settings.suffix); }
  function targetPath(seq) { return join(settings.outDir, baseName(seq) + '.' + presetExt(presetFor(seq.id))); }
  function exists(p) { return fs.stat(p).err === 0; }
  function isChecked(id) { return settings.checked.indexOf(id) >= 0; }
  function setChecked(id, on) {
    var i = settings.checked.indexOf(id);
    if (on && i < 0) { settings.checked.push(id); }
    if (!on && i >= 0) { settings.checked.splice(i, 1); }
  }

  // ---------- icons ----------
  var SEQ_ICON = '<svg class="ico" viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="#3fb27f"/><rect x="3.5" y="5" width="6" height="2" rx=".5" fill="#3fb27f"/><rect x="6" y="9" width="6.5" height="2" rx=".5" fill="#8fdcb8"/></svg>';
  var BIN_ICON = '<svg class="ico" viewBox="0 0 16 16"><path d="M1.5 4.5a1 1 0 0 1 1-1h3.6l1.4 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" fill="#d8b15b"/></svg>';

  // ---------- presets UI ----------
  function allPresetItems() {
    var items = [];
    presetInfo.groups.forEach(function (g) { items = items.concat(g.items); });
    return items;
  }
  function findPreset(path) {
    var n = norm(path).toLowerCase(), found = null;
    allPresetItems().concat(settings.customPresets || []).forEach(function (it) { if (norm(it.path).toLowerCase() === n) { found = it; } });
    return found;
  }
  function fillPresetSelect(sel, withBrowse) {
    sel.innerHTML = '';
    presetInfo.groups.forEach(function (g) {
      var og = document.createElement('optgroup'); og.label = g.group;
      g.items.forEach(function (it) { var o = document.createElement('option'); o.value = it.path; o.textContent = it.name; og.appendChild(o); });
      sel.appendChild(og);
    });
    if (settings.customPresets && settings.customPresets.length) {
      var og2 = document.createElement('optgroup'); og2.label = 'Other';
      settings.customPresets.forEach(function (it) { var o = document.createElement('option'); o.value = it.path; o.textContent = it.name; og2.appendChild(o); });
      sel.appendChild(og2);
    }
    if (withBrowse) { var b = document.createElement('option'); b.value = '__import__'; b.textContent = 'Import preset (.epr)…'; sel.appendChild(b); }
  }
  var formatList = [];
  function reloadPresets() {
    if (!formatList.length) { formatList = Presets.formats(PPRO_DIR); }
    if (!formatList.some(function (f) { return f.id === settings.format; })) { settings.format = 'h264'; }
    presetInfo = Presets.list(PPRO_DIR, project.docs || '', IMPORT_DIR, settings.format);
    extCache = {}; capsCache = {};
  }
  function renderFormats() {
    var sel = $('format'), kinds = [['video', 'Video'], ['audio', 'Audio only'], ['image', 'Image sequence']];
    sel.innerHTML = '';
    kinds.forEach(function (k) {
      var og = document.createElement('optgroup'); og.label = k[1];
      formatList.filter(function (f) { return f.kind === k[0]; }).forEach(function (f) {
        var o = document.createElement('option'); o.value = f.id;
        o.textContent = '■  ' + f.name + '   .' + f.ext;   // colored square + name + extension
        o.style.color = f.color; o.style.backgroundColor = '#1b1b1b';
        og.appendChild(o);
      });
      if (og.children.length) { sel.appendChild(og); }
    });
    sel.value = settings.format;
    applyFormatColor();
  }
  function currentFormat() { return formatList.filter(function (f) { return f.id === settings.format; })[0] || { name: '', ext: '', color: '#c8c8c8' }; }
  // The selected format's color tints the Format/Preset controls, the tag and the file name preview.
  function applyFormatColor() {
    var f = currentFormat();
    document.documentElement.style.setProperty('--fmt', f.color);
    var h = f.color.replace('#', ''), rgb = [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); });
    document.documentElement.style.setProperty('--fmt-bg', 'rgba(' + rgb.join(',') + ',0.14)');
    var chip = $('fmtChip');
    chip.textContent = f.name ? f.name + ' · .' + f.ext : '';
    chip.classList.toggle('hidden', !f.name);
  }
  function renderPresets() {
    if (!settings.preset || !findPreset(settings.preset)) {
      var items = allPresetItems();
      var def = items.filter(function (it) { return /Adaptive High/.test(it.name); })[0] ||
        items.filter(function (it) { return /Match Source/i.test(it.name) && !it.imported; })[0] ||
        items.filter(function (it) { return !it.imported; })[0] || items[0];
      settings.preset = def ? def.path : '';
    }
    fillPresetSelect($('preset'), true);
    $('preset').value = settings.preset;
    $('btnRemovePreset').classList.toggle('hidden', !isImported(settings.preset));
    // per-sequence dropdowns must pick up added/removed presets
    Array.prototype.forEach.call(document.querySelectorAll('select.seqPreset'), function (s) { s.innerHTML = ''; });
  }

  // ---------- quick settings UI ----------
  var capsCache = {};
  function caps() {
    var p = settings.preset;
    if (!p) { return {}; }
    if (!capsCache[p]) { capsCache[p] = Presets.capabilities(p); }
    return capsCache[p];
  }
  // Quick settings limited to what the selected preset/format supports.
  function effectiveQuick() {
    var qs = settings.quick, c = caps(), e = JSON.parse(JSON.stringify(qs));
    if (!c.res) { e.res = 'preset'; }
    if (!c.fps) { e.fps = 'preset'; }
    if (!c.bitrate) { e.bitrate = 'preset'; }
    if (!c.adaptive && /^(high|medium|low)$/.test(e.bitrate)) { e.bitrate = 'preset'; }
    if (!c.enc) { e.enc = 'preset'; }
    if (!c.abr) { e.abr = 'preset'; }
    return e;
  }
  function renderQuick() {
    var qs = settings.quick, c = caps();
    $('qRes').value = qs.res; $('qW').value = qs.w; $('qH').value = qs.h;
    $('qFps').value = qs.fps; $('qBitrate').value = qs.bitrate; $('qMbps').value = qs.mbps;
    $('qEnc').value = qs.enc; $('qAbr').value = qs.abr;
    $('qResWrap').classList.toggle('hidden', !c.res);
    $('qWH').classList.toggle('hidden', !c.res || qs.res !== 'custom');
    $('qFpsWrap').classList.toggle('hidden', !c.fps);
    $('qBitrateWrap').classList.toggle('hidden', !c.bitrate);
    $('qMbpsWrap').classList.toggle('hidden', !c.bitrate || qs.bitrate !== 'custom');
    Array.prototype.forEach.call(document.querySelectorAll('#qBitrate .adaptiveOpt'), function (o) { o.hidden = !c.adaptive; o.disabled = !c.adaptive; });
    $('qEncWrap').classList.toggle('hidden', !c.enc);
    $('qAbrWrap').classList.toggle('hidden', !c.abr);
    var any = c.res || c.fps || c.bitrate || c.enc || c.abr;
    var on = Presets.hasOverrides(effectiveQuick());
    $('quickBadge').textContent = on ? '(modified)' : '';
    var disabled = !settings.samePreset || !any;
    Array.prototype.forEach.call($('quick').querySelectorAll('select,input,button'), function (el) { el.disabled = disabled; });
    $('quickNote').textContent = !any
      ? 'This preset has no quick settings. It is exported exactly as saved.'
      : (!settings.samePreset
        ? 'Quick settings apply when "Use same preset for all" is on. For per-sequence settings, save a preset first.'
        : (on ? 'A modified copy of the preset is used for this export. The original preset is not changed.' : ''));
  }
  function readQuick() {
    var qs = settings.quick;
    qs.res = $('qRes').value; qs.w = $('qW').value; qs.h = $('qH').value;
    qs.fps = $('qFps').value; qs.bitrate = $('qBitrate').value; qs.mbps = $('qMbps').value;
    qs.enc = $('qEnc').value; qs.abr = $('qAbr').value;
    renderQuick(); save();
  }

  // ---------- tree ----------
  function sortNodes(list) {
    return list.slice().sort(function (a, b) {
      if (a.type !== b.type) { return a.type === 'bin' ? -1 : 1; }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
  }
  function binKey(path) { return path.join('/'); }

  function collectSeqIds(node, out) {
    out = out || [];
    (node.children || []).forEach(function (c) { if (c.type === 'seq') { out.push(c.id); } else { collectSeqIds(c, out); } });
    return out;
  }

  function renderTree() {
    var host = $('tree');
    host.innerHTML = '';
    seqById = {}; seqOrder = [];
    if (!tree || !tree.children || !tree.children.length) {
      host.innerHTML = '<div class="empty">No sequences in this project.</div>';
      updateCounts(); return;
    }
    var frag = document.createDocumentFragment();
    renderChildren(tree, frag, 0, []);
    host.appendChild(frag);
    // drop checked ids that no longer exist
    settings.checked = settings.checked.filter(function (id) { return !!seqById[id]; });
    updateBinStates(); updateCounts(); updatePreview();
  }

  function renderChildren(node, parentEl, depth, path) {
    sortNodes(node.children).forEach(function (c) {
      if (c.type === 'bin') { renderBin(c, parentEl, depth, path.concat(c.name)); }
      else { renderSeq(c, parentEl, depth); }
    });
  }

  function renderBin(bin, parentEl, depth, path) {
    var key = binKey(path);
    var collapsed = settings.collapsed.indexOf(key) >= 0;
    var row = document.createElement('div');
    row.className = 'node bin';
    row.style.paddingLeft = (6 + depth * 16) + 'px';
    var tw = document.createElement('span'); tw.className = 'twisty'; tw.textContent = collapsed ? '▸' : '▾';
    var cb = document.createElement('input'); cb.type = 'checkbox';
    var ids = collectSeqIds(bin);
    cb.dataset.ids = ids.join('|');
    cb.className = 'binCheck';
    var ico = document.createElement('span'); ico.innerHTML = BIN_ICON;
    var nm = document.createElement('span'); nm.className = 'name'; nm.textContent = bin.name;
    var meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = ids.length + ' seq';
    row.appendChild(tw); row.appendChild(cb); row.appendChild(ico.firstChild); row.appendChild(nm); row.appendChild(meta);
    var kids = document.createElement('div'); kids.className = 'children' + (collapsed ? ' collapsed' : '');
    tw.onclick = function () {
      var c = kids.classList.toggle('collapsed');
      tw.textContent = c ? '▸' : '▾';
      var i = settings.collapsed.indexOf(key);
      if (c && i < 0) { settings.collapsed.push(key); }
      if (!c && i >= 0) { settings.collapsed.splice(i, 1); }
      save();
    };
    cb.onchange = function () {
      ids.forEach(function (id) { setChecked(id, cb.checked); });
      refreshSeqRows(); save();
    };
    parentEl.appendChild(row);
    renderChildren(bin, kids, depth + 1, path);
    parentEl.appendChild(kids);
  }

  function renderSeq(seq, parentEl, depth) {
    seqById[seq.id] = seq; seqOrder.push(seq.id);
    var row = document.createElement('div');
    row.className = 'node seqRow';
    row.dataset.id = seq.id;
    row.style.paddingLeft = (6 + depth * 16 + 18) + 'px';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'seqCheck';
    var ico = document.createElement('span'); ico.innerHTML = SEQ_ICON;
    var badge = document.createElement('span'); badge.className = 'badge seq'; badge.textContent = 'SEQ';
    var nm = document.createElement('span'); nm.className = 'name'; nm.textContent = seq.name; nm.title = seq.name;
    var meta = document.createElement('span'); meta.className = 'meta';
    meta.textContent = (seq.w && seq.h ? seq.w + 'x' + seq.h + ' · ' : '') + fmtDur(seq.dur);
    var io = document.createElement('span'); io.className = 'badge io'; io.textContent = 'IN/OUT';
    io.title = 'In ' + fmtDur(seq.inS) + ' → Out ' + fmtDur(seq.outS);
    var done = document.createElement('span'); done.className = 'badge done'; done.textContent = 'EXPORTED';
    var sel = document.createElement('select'); sel.className = 'seqPreset';
    var st = document.createElement('span'); st.className = 'status';
    [cb, ico.firstChild, badge, nm, meta, io, done, sel, st].forEach(function (el) { row.appendChild(el); });
    cb.onchange = function () { setChecked(seq.id, cb.checked); refreshSeqRow(row); updateBinStates(); updateCounts(); updatePreview(); save(); };
    nm.onclick = function () { cb.checked = !cb.checked; cb.onchange(); };
    nm.title = seq.name + '\nDouble-click to open in the Timeline';
    // Double-click opens the sequence in the Timeline. The two single clicks toggle the checkbox twice, so selection is unchanged.
    row.ondblclick = async function (e) {
      if (e.target === sel || running) { return; }
      var r = await es('$._bed.openSeq(' + q(seq.id) + ')');
      if (r && r.indexOf('OK') === 0) { log('Opened in Timeline: ' + seq.name); }
      else { log('Could not open ' + seq.name + ': ' + r, 'err'); }
    };
    sel.onchange = function () { settings.perSeq[seq.id] = sel.value; refreshSeqRow(row); save(); };
    parentEl.appendChild(row);
    refreshSeqRow(row);
  }

  function refreshSeqRow(row) {
    var id = row.dataset.id, seq = seqById[id];
    var on = isChecked(id);
    var cb = row.querySelector('.seqCheck'); cb.checked = on;
    row.classList.toggle('sel', on);
    row.querySelector('.badge.io').classList.toggle('hidden', !seq.hasIO);
    var done = row.querySelector('.badge.done');
    var p = settings.outDir ? targetPath(seq) : '';
    done.classList.toggle('hidden', !(p && exists(p)));
    done.title = p;
    var sel = row.querySelector('.seqPreset');
    var showSel = !settings.samePreset && on;
    sel.classList.toggle('hidden', !showSel);
    if (showSel) {
      if (!sel.options.length) { fillPresetSelect(sel, false); }
      sel.value = settings.perSeq[id] || settings.preset;
    }
    var st = row.querySelector('.status');
    var s = statusById[id] || '';
    st.className = 'status ' + s;
    st.textContent = { waiting: '•', running: '⟳', done: '✓', failed: '✕', skipped: '–', queued: '→' }[s] || '';
    st.title = s;
  }
  function refreshSeqRows() {
    Array.prototype.forEach.call(document.querySelectorAll('.seqRow'), refreshSeqRow);
    updateBinStates(); updateCounts(); updatePreview();
  }
  function updateBinStates() {
    Array.prototype.forEach.call(document.querySelectorAll('.binCheck'), function (cb) {
      var ids = cb.dataset.ids ? cb.dataset.ids.split('|') : [];
      var n = ids.filter(isChecked).length;
      cb.checked = n > 0 && n === ids.length;
      cb.indeterminate = n > 0 && n < ids.length;
    });
  }
  function updateCounts() {
    $('selCount').textContent = settings.checked.length + ' of ' + seqOrder.length + ' selected';
  }
  function updatePreview() {
    var id = seqOrder.filter(isChecked)[0] || seqOrder[0];
    var seq = seqById[id];
    var el = $('namePreview');
    el.textContent = '';
    if (!seq) { return; }
    el.appendChild(document.createTextNode('File name: ' + baseName(seq)));
    var ext = document.createElement('span'); ext.className = 'fmtExt'; ext.textContent = '.' + presetExt(presetFor(seq.id));
    el.appendChild(ext);
  }

  // ---------- refresh ----------
  async function refresh() {
    if (running) { return; }
    try { await refreshInner(); }
    catch (e) { showError('Startup failed: ' + (e && (e.stack || e.message) || e)); }
  }

  async function refreshInner() {
    showStep('Loading the Premiere script…');
    var hostFile = join(EXT, 'jsx/host.jsx');
    var ev = await es('(function(){try{$.evalFile(' + q(hostFile) + ');return (typeof $._bed==="object"&&$._bed.getTree)?"loaded":"not loaded";}catch(e){return "ERR "+e+" (line "+e.line+")";}})()');
    diag('host.jsx: ' + ev + ' | ' + hostFile);
    if (ev !== 'loaded') { showError('Could not load the Premiere script.\n' + ev + '\n' + hostFile); return; }
    showStep('Reading project info…');
    var infoRaw = await es('$._bed.info()');
    diag('info: ' + infoRaw);
    try { project = JSON.parse(infoRaw); } catch (e) { showError('Cannot read project info:\n' + infoRaw); return; }
    $('projectName').textContent = project.projectName || '(no project)';
    loadSettings();
    showStep('Reading presets…');
    reloadPresets();
    renderFormats();
    diag('presets: ' + presetInfo.groups.map(function (g) { return g.group + '=' + g.items.length; }).join(', ') + ' | userDir=' + presetInfo.userDir + ' | pproDir=' + PPRO_DIR);
    renderPresets();
    $('outDir').value = settings.outDir;
    $('prefix').value = settings.prefix; $('suffix').value = settings.suffix;
    $('existing').value = settings.existing; $('useIO').checked = settings.useIO;
    $('samePreset').checked = settings.samePreset;
    renderQuick();
    showStep('Reading sequences…');
    var raw = await es('$._bed.getTree()');
    diag('tree: ' + String(raw).slice(0, 300));
    if (!raw || raw.indexOf('ERROR') === 0 || raw === 'EvalScript error.') { showError('Could not read sequences:\n' + (raw || 'No response from Premiere.')); return; }
    try { tree = JSON.parse(raw); } catch (e2) { showError('Cannot parse sequence list: ' + e2.message + '\n' + String(raw).slice(0, 200)); return; }
    statusById = {};
    renderTree();
    diag('rendered ' + seqOrder.length + ' sequences');
    save();
  }

  // ---------- jobs ----------
  function buildJobs(onlyIds) {
    var ids = (onlyIds || seqOrder.filter(isChecked));
    var jobs = [], used = {};
    var quickPath = null;
    var eq = effectiveQuick();
    if (settings.samePreset && Presets.hasOverrides(eq)) {
      var tmp = join(TMP_DIR, 'quick_' + Date.now() + '.epr');
      var r = Presets.buildTemp(settings.preset, eq, tmp);
      if (r.error) { log(r.error, 'err'); return null; }
      (r.notes || []).forEach(function (n) { log(n, 'warn'); });
      quickPath = r.path;
    }
    for (var i = 0; i < ids.length; i++) {
      var seq = seqById[ids[i]]; if (!seq) { continue; }
      var preset = quickPath || presetFor(seq.id);
      var ext = presetExt(presetFor(seq.id));
      var base = baseName(seq), name = base, n = 2;
      var path = join(settings.outDir, name + '.' + ext);
      var action = 'export';
      if (used[path.toLowerCase()] || exists(path)) {
        if (used[path.toLowerCase()] || settings.existing === 'number') {
          while (used[path.toLowerCase()] || exists(path)) { name = base + '_' + (n++); path = join(settings.outDir, name + '.' + ext); }
        } else if (settings.existing === 'skip') { action = 'skip'; }
        else { action = 'replace'; }
      }
      used[path.toLowerCase()] = 1;
      jobs.push({ seq: seq, preset: preset, path: path, action: action });
    }
    return jobs;
  }

  function setRunning(on) {
    running = on;
    ['btnExport', 'btnQueue', 'btnRefresh', 'btnBrowse', 'btnNewFolder'].forEach(function (id) { $(id).disabled = on; });
    $('btnStop').disabled = !on;
    $('btnStop').textContent = 'Stop';
  }
  function progress(done, total, text) {
    $('bar').style.width = total ? Math.round(done / total * 100) + '%' : '0';
    $('progressText').textContent = text;
  }
  function setStatus(id, s) {
    statusById[id] = s;
    var row = document.querySelector('.seqRow[data-id="' + id + '"]');
    if (row) { refreshSeqRow(row); }
  }

  function preflight() {
    if (!settings.outDir) { log('Choose an output folder first.', 'err'); return false; }
    if (!settings.preset) { log('Choose a preset first.', 'err'); return false; }
    var r = fs.makedir(settings.outDir);
    if (!exists(settings.outDir)) { log('Cannot create output folder (' + r.err + ').', 'err'); return false; }
    return true;
  }

  async function runDirect(onlyIds) {
    if (running || !preflight()) { return; }
    var jobs = buildJobs(onlyIds);
    if (!jobs) { return; }
    if (!jobs.length) { log('Nothing selected.', 'warn'); return; }
    setRunning(true); stopRequested = false; failedIds = [];
    $('btnRetry').classList.add('hidden'); $('btnOpen').classList.add('hidden');
    jobs.forEach(function (j) { setStatus(j.seq.id, 'waiting'); });
    log('Exporting ' + jobs.length + ' sequence(s) to ' + settings.outDir);
    var ok = 0, fail = 0, skip = 0, done = 0;
    for (var i = 0; i < jobs.length; i++) {
      var j = jobs[i];
      if (stopRequested) { setStatus(j.seq.id, ''); continue; }
      progress(done, jobs.length, (i + 1) + '/' + jobs.length + '  ' + j.seq.name);
      if (j.action === 'skip') { setStatus(j.seq.id, 'skipped'); skip++; done++; log('Skipped (exists): ' + j.seq.name, 'warn'); continue; }
      if (j.action === 'replace') { fs.deleteFile(j.path); }
      setStatus(j.seq.id, 'running');
      await sleep(80);
      var t0 = Date.now();
      var r = await es('$._bed.exportOne(' + q(j.seq.id) + ',' + q(j.path) + ',' + q(j.preset) + ',' + (settings.useIO ? 'true' : 'false') + ',' + q(logPath()) + ')');
      done++;
      var secs = Math.round((Date.now() - t0) / 1000);
      if (r && r.indexOf('OK') === 0) { ok++; setStatus(j.seq.id, 'done'); log('✓ ' + j.seq.name + '  (' + secs + 's)', 'ok'); }
      else { fail++; failedIds.push(j.seq.id); setStatus(j.seq.id, 'failed'); log('✕ ' + j.seq.name + ': ' + (r || 'no response'), 'err'); }
      progress(done, jobs.length, done + '/' + jobs.length);
    }
    var summary = (stopRequested ? 'Stopped. ' : 'Finished. ') + ok + ' exported' + (skip ? ', ' + skip + ' skipped' : '') + (fail ? ', ' + fail + ' failed' : '') + '.';
    progress(done, jobs.length, summary);
    log(summary, fail ? 'err' : 'ok');
    setRunning(false);
    if (failedIds.length) { $('btnRetry').classList.remove('hidden'); }
    $('btnOpen').classList.remove('hidden');
    refreshSeqRows();
  }

  async function runQueue() {
    if (running || !preflight()) { return; }
    var jobs = buildJobs();
    if (!jobs) { return; }
    if (!jobs.length) { log('Nothing selected.', 'warn'); return; }
    setRunning(true); $('btnStop').disabled = true;
    log('Sending ' + jobs.length + ' sequence(s) to Media Encoder…');
    var l = await es('$._bed.ameLaunch()');
    if (l.indexOf('OK') !== 0) { log('Could not launch Media Encoder: ' + l, 'err'); setRunning(false); return; }
    var ok = 0;
    for (var i = 0; i < jobs.length; i++) {
      var j = jobs[i];
      progress(i, jobs.length, 'Queueing ' + (i + 1) + '/' + jobs.length);
      if (j.action === 'skip') { setStatus(j.seq.id, 'skipped'); continue; }
      if (j.action === 'replace') { fs.deleteFile(j.path); }
      var r = await es('$._bed.ameQueue(' + q(j.seq.id) + ',' + q(j.path) + ',' + q(j.preset) + ',' + (settings.useIO ? 'true' : 'false') + ',' + q(logPath()) + ')');
      if (r && r.indexOf('OK') === 0) { ok++; setStatus(j.seq.id, 'queued'); }
      else { setStatus(j.seq.id, 'failed'); log('✕ ' + j.seq.name + ': ' + r, 'err'); }
    }
    var s = await es('$._bed.ameStart()');
    var msg = ok + ' queued in Media Encoder' + (s.indexOf('OK') === 0 ? ' and the queue was started.' : '. Start the queue in Media Encoder (' + s + ').');
    progress(jobs.length, jobs.length, msg);
    log(msg, ok ? 'ok' : 'err');
    setRunning(false);
    $('btnOpen').classList.remove('hidden');
  }

  // ---------- native pickers ----------
  // Primary: CEP's own Windows dialog. Fallback: ExtendScript dialog inside Premiere.
  function winPath(p) { return String(p || '').replace(/\//g, '\\'); }
  async function pickPath(kind, start) {
    var folder = kind === 'folder';
    var title = folder ? 'Choose output folder' : 'Choose an export preset (.epr)';
    try {
      if (fs.showOpenDialogEx) {
        var r = fs.showOpenDialogEx(false, folder, title, winPath(start), folder ? [] : ['epr'], 'Export presets', '');
        diag('picker(' + kind + ') native: err=' + r.err + ' data=' + JSON.stringify(r.data));
        if (r.err === 0) { return r.data && r.data.length ? norm(r.data[0]) : ''; }
      } else if (fs.showOpenDialog) {
        var r2 = fs.showOpenDialog(false, folder, title, winPath(start), folder ? [] : ['epr']);
        diag('picker(' + kind + ') native-old: err=' + r2.err + ' data=' + JSON.stringify(r2.data));
        if (r2.err === 0) { return r2.data && r2.data.length ? norm(r2.data[0]) : ''; }
      }
    } catch (e) { diag('picker(' + kind + ') native threw: ' + e); }
    var fn = folder ? '$._bed.selectFolder' : '$._bed.selectPreset';
    var p = await es(fn + '(' + q(start || '') + ')');
    diag('picker(' + kind + ') extendscript: ' + p);
    return (p && p !== 'EvalScript error.') ? norm(p) : '';
  }

  // ---------- resizable sequence list ----------
  var LIST_H_KEY = 'bed.listHeight';
  function listCard() { return $('tree').parentNode; }
  function setListHeight(h) {
    var card = listCard();
    if (!h) { card.classList.remove('sized'); card.style.height = ''; }
    else { card.classList.add('sized'); card.style.height = Math.max(140, Math.round(h)) + 'px'; }
    try { if (h) { localStorage.setItem(LIST_H_KEY, String(Math.round(h))); } else { localStorage.removeItem(LIST_H_KEY); } } catch (e) {}
  }
  function fitListHeight() {
    var card = listCard(), t = $('tree'), cs = getComputedStyle(card);
    var overhead = card.querySelector('.card-head').offsetHeight +
      parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) +
      (parseFloat(cs.rowGap) || 0);
    return Math.ceil(overhead + (t.offsetHeight - t.clientHeight) + t.scrollHeight) + 1;
  }
  function bindSplitter() {
    var sp = $('treeSplitter'), startY = 0, startH = 0;
    try { var saved = parseInt(localStorage.getItem(LIST_H_KEY), 10); if (saved > 0) { setListHeight(saved); } } catch (e) {}
    function move(e) { setListHeight(startH + (e.clientY - startY)); }
    function up() {
      document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      sp.classList.remove('dragging'); document.body.classList.remove('resizing');
    }
    sp.addEventListener('mousedown', function (e) {
      e.preventDefault();
      startY = e.clientY; startH = listCard().offsetHeight;
      sp.classList.add('dragging'); document.body.classList.add('resizing');
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
    // Double-click: fit every row; double-click again: back to automatic size.
    var fitted = false;
    sp.addEventListener('mousedown', function () { fitted = false; });
    sp.addEventListener('dblclick', function () {
      if (fitted) { setListHeight(0); fitted = false; }
      else { setListHeight(fitListHeight()); fitted = true; }
    });
  }

  // ---------- events ----------
  function bind() {
    bindSplitter();
    $('btnRefresh').onclick = refresh;
    $('btnAll').onclick = function () { seqOrder.forEach(function (id) { setChecked(id, true); }); refreshSeqRows(); save(); };
    $('btnNone').onclick = function () { settings.checked = []; refreshSeqRows(); save(); };

    $('outDir').onchange = function () { settings.outDir = norm($('outDir').value.trim()); refreshSeqRows(); save(); };
    $('btnBrowse').onclick = async function () {
      var p = await pickPath('folder', settings.outDir);
      if (p) { settings.outDir = norm(p); $('outDir').value = settings.outDir; refreshSeqRows(); save(); }
    };
    $('btnNewFolder').onclick = function () { $('newFolderRow').classList.remove('hidden'); $('newFolderName').focus(); };
    $('btnNewFolderCancel').onclick = function () { $('newFolderRow').classList.add('hidden'); };
    $('btnNewFolderOk').onclick = async function () {
      var name = safe($('newFolderName').value);
      if (!name) { return; }
      if (!settings.outDir) { log('Choose a parent folder first.', 'err'); return; }
      var r = await es('$._bed.createFolder(' + q(join(settings.outDir, name)) + ')');
      if (r.indexOf('OK') === 0) {
        settings.outDir = norm(r.replace(/^OK: /, ''));
        $('outDir').value = settings.outDir; $('newFolderRow').classList.add('hidden'); $('newFolderName').value = '';
        log('Created folder ' + settings.outDir, 'ok'); refreshSeqRows(); save();
      } else { log(r, 'err'); }
    };
    $('newFolderName').onkeydown = function (e) { if (e.key === 'Enter') { $('btnNewFolderOk').onclick(); } };

    $('prefix').oninput = function () { settings.prefix = $('prefix').value; updatePreview(); save(); };
    $('suffix').oninput = function () { settings.suffix = $('suffix').value; updatePreview(); save(); };
    $('prefix').onchange = $('suffix').onchange = refreshSeqRows;
    $('existing').onchange = function () { settings.existing = $('existing').value; save(); };
    $('useIO').onchange = function () { settings.useIO = $('useIO').checked; save(); };

    $('preset').onchange = async function () {
      var v = $('preset').value;
      if (v === '__import__') {
        $('preset').value = settings.preset;   // keep the old choice visible while the dialog is open
        var p = await pickPath('preset', presetInfo.userDir || '');
        if (p) {
          p = norm(p);
          // a preset of another format (e.g. an MP3 preset while H.264 is selected): switch format first
          var pf = Presets.formatOf(p);
          if (pf && pf !== settings.format) { settings.format = pf; reloadPresets(); renderFormats(); log('Format switched to match the preset.', 'warn'); }
          var known = allPresetItems().filter(function (it) { return norm(it.path).toLowerCase() === p.toLowerCase(); })[0];
          if (known) {
            settings.preset = known.path;
            log('This preset is already in the list: ' + known.name, 'warn');
          } else {
            var r = Presets.importFile(p, IMPORT_DIR);
            if (r.error) { log(r.error, 'err'); }
            else {
              // switch to the imported preset's format so it shows up in the list
              reloadPresets();
              settings.preset = norm(r.path);
              log((r.already ? 'Already imported: ' : 'Imported preset: ') + r.name, 'ok');
            }
          }
        }
      } else { settings.preset = v; }
      capsCache = {};
      renderPresets(); renderQuick(); refreshSeqRows(); save();
    };
    $('format').onchange = function () {
      settings.format = $('format').value;
      settings.preset = '';            // pick the default preset of the new format
      reloadPresets(); renderPresets(); renderQuick(); applyFormatColor(); refreshSeqRows(); save();
      var f = formatList.filter(function (x) { return x.id === settings.format; })[0];
      if (f) { log('Format: ' + f.name + ' (.' + f.ext + ')'); }
    };
    $('btnRemovePreset').onclick = function () {
      var it = findPreset(settings.preset);
      var r = Presets.removeImported(settings.preset, IMPORT_DIR);
      if (r.error) { log(r.error, 'err'); return; }
      log('Removed imported preset: ' + (it ? it.name : settings.preset), 'ok');
      Object.keys(settings.perSeq).forEach(function (id) { if (settings.perSeq[id] === settings.preset) { delete settings.perSeq[id]; } });
      settings.preset = '';
      reloadPresets(); renderPresets(); renderQuick(); refreshSeqRows(); save();
    };
    $('samePreset').onchange = function () { settings.samePreset = $('samePreset').checked; renderQuick(); refreshSeqRows(); save(); };

    ['qRes', 'qFps', 'qBitrate', 'qEnc', 'qAbr'].forEach(function (id) { $(id).onchange = readQuick; });
    ['qW', 'qH', 'qMbps'].forEach(function (id) { $(id).oninput = readQuick; });
    $('btnResetQuick').onclick = function () { settings.quick = JSON.parse(JSON.stringify(DEFAULT_QUICK)); renderQuick(); save(); };
    $('btnSaveAs').onclick = function () { $('saveAsRow').classList.remove('hidden'); $('saveAsName').focus(); };
    $('btnSaveAsCancel').onclick = function () { $('saveAsRow').classList.add('hidden'); };
    $('btnSaveAsOk').onclick = function () {
      var r = Presets.saveAs(settings.preset, effectiveQuick(), $('saveAsName').value, presetInfo.userDir);
      if (r.error) { log(r.error, 'err'); return; }
      log('Saved preset ' + r.path + (r.registered ? ' (added to Media Encoder)' : ' (restart Media Encoder to see it)'), 'ok');
      reloadPresets();
      settings.preset = norm(r.path);
      settings.quick = JSON.parse(JSON.stringify(DEFAULT_QUICK));
      renderPresets(); renderQuick();
      $('saveAsRow').classList.add('hidden'); $('saveAsName').value = '';
      refreshSeqRows(); save();
    };

    $('btnExport').onclick = function () { runDirect(); };
    $('btnQueue').onclick = runQueue;
    $('btnStop').onclick = function () { stopRequested = true; $('btnStop').disabled = true; $('btnStop').textContent = 'Stopping after current…'; };
    $('btnRetry').onclick = function () { runDirect(failedIds.slice()); };
    $('btnOpen').onclick = function () { es('$._bed.openFolder(' + q(settings.outDir) + ')'); };
  }

  bind();
  refresh();
})();
