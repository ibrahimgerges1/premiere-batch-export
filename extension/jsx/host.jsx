// Batch Export Direct - Premiere side (ExtendScript, ES3).
// Renders sequences inside Premiere (no Media Encoder) or queues them in AME.
if (typeof $ === 'undefined') { $ = {}; }
$._bed = {};

var TICKS = 254016000000;

// ---------- helpers ----------
$._bed.json = function (v) {
    var t = typeof v, i, out;
    if (v === null || t === 'undefined') { return 'null'; }
    if (t === 'number') { return isFinite(v) ? String(v) : 'null'; }
    if (t === 'boolean') { return v ? 'true' : 'false'; }
    if (t === 'string') {
        return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
            .replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"';
    }
    if (v instanceof Array) {
        out = [];
        for (i = 0; i < v.length; i++) { out.push($._bed.json(v[i])); }
        return '[' + out.join(',') + ']';
    }
    out = [];
    for (i in v) { if (v.hasOwnProperty(i)) { out.push($._bed.json(String(i)) + ':' + $._bed.json(v[i])); } }
    return '{' + out.join(',') + '}';
};

$._bed.log = function (logPath, line) {
    if (!logPath) { return; }
    try {
        var f = new File(logPath);
        if (!f.parent.exists) { f.parent.create(); }
        f.encoding = 'UTF-8';
        f.open('a');
        f.writeln(new Date().toString() + ' | ' + line);
        f.close();
    } catch (e) {}
};

$._bed.findSeq = function (seqID) {
    var seqs = app.project.sequences;
    for (var i = 0; i < seqs.numSequences; i++) {
        if (seqs[i].sequenceID === seqID) { return seqs[i]; }
    }
    return null;
};

$._bed.seqInfo = function (s) {
    var o = { id: s.sequenceID, name: s.name, w: 0, h: 0, dur: 0, fps: 0, hasIO: false, inS: 0, outS: 0 };
    try { o.w = s.frameSizeHorizontal; o.h = s.frameSizeVertical; } catch (e1) {}
    try { o.dur = (parseFloat(s.end) - parseFloat(s.zeroPoint)) / TICKS; } catch (e2) {}
    try {
        var fr = s.getSettings().videoFrameRate.seconds;
        if (fr > 0) { o.fps = Math.round((1 / fr) * 1000) / 1000; }
    } catch (e3) {}
    try {
        o.inS = s.getInPointAsTime().seconds;
        o.outS = s.getOutPointAsTime().seconds;
        o.hasIO = (o.inS > 0.001) || (o.dur > 0 && o.outS < o.dur - 0.05);
    } catch (e4) {}
    return o;
};

// ---------- project ----------
$._bed.info = function () {
    var o = { projectPath: '', projectName: '', docs: '', version: '' };
    try { o.projectPath = app.project.path; o.projectName = app.project.name; } catch (e) {}
    try { o.docs = Folder.myDocuments.fsName; } catch (e2) {}
    try { o.version = app.version; } catch (e3) {}
    return $._bed.json(o);
};

// Bin tree containing only sequences. Bins without sequences are dropped.
$._bed.getTree = function () {
    try {
        var byNode = {};
        var seqs = app.project.sequences;
        for (var i = 0; i < seqs.numSequences; i++) {
            try { byNode[seqs[i].projectItem.nodeId] = seqs[i]; } catch (e) {}
        }
        var walk = function (item) {
            var node = { type: 'bin', name: item.name, children: [] };
            for (var c = 0; c < item.children.numItems; c++) {
                var ch = item.children[c];
                if (ch.type === 2) { // BIN
                    var sub = walk(ch);
                    if (sub.children.length) { node.children.push(sub); }
                } else {
                    var s = byNode[ch.nodeId];
                    if (s) {
                        var inf = $._bed.seqInfo(s);
                        inf.type = 'seq';
                        node.children.push(inf);
                    }
                }
            }
            return node;
        };
        return $._bed.json(walk(app.project.rootItem));
    } catch (err) { return 'ERROR: ' + err; }
};

// Files written after `since` whose name starts with the requested base name (any extension / frame number).
$._bed.findWritten = function (outFile, since) {
    var res = { count: 0, first: '' };
    try {
        var base = decodeURI(outFile.name).replace(/\.[^.]*$/, '').toLowerCase();
        var files = outFile.parent.getFiles();
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            if (!(f instanceof File)) { continue; }
            var n = decodeURI(f.name);
            if (n.toLowerCase().indexOf(base) !== 0) { continue; }
            if (f.modified && f.modified.getTime() < since) { continue; }
            res.count++;
            if (!res.first || n < res.first) { res.first = n; }
        }
    } catch (e) {}
    return res;
};

// ---------- export ----------
// workArea: 0 = entire sequence, 1 = in to out
$._bed.exportOne = function (seqID, outPath, presetPath, useIO, logPath) {
    try {
        var s = $._bed.findSeq(seqID);
        if (!s) { $._bed.log(logPath, 'NOT FOUND ' + seqID); return 'ERROR: sequence not found'; }
        if (!new File(presetPath).exists) { $._bed.log(logPath, 'PRESET MISSING ' + presetPath); return 'ERROR: preset missing'; }
        var outFile = new File(outPath);
        if (!outFile.parent.exists) { outFile.parent.create(); }
        var outNative = outFile.fsName;
        var presetNative = new File(presetPath).fsName;

        // Open the sequence and make it active: exportAsMediaDirect fails otherwise.
        try { app.project.openSequence(s.sequenceID); } catch (eo) { $._bed.log(logPath, 'openSequence failed: ' + eo); }
        try { app.project.activeSequence = s; } catch (ea) {}
        $.sleep(500);
        var active = app.project.activeSequence;
        var target = (active && active.sequenceID === s.sequenceID) ? active : s;

        var inf = $._bed.seqInfo(target);
        var workArea = (useIO && inf.hasIO) ? 1 : 0;
        $._bed.log(logPath, 'START ' + s.name + ' -> ' + outNative + ' | preset ' + presetNative + ' | range ' + (workArea ? 'in/out' : 'entire'));

        var attempts = [[outNative, presetNative], [outPath, presetPath]];
        var r = '';
        var started = new Date().getTime() - 2000;
        for (var a = 0; a < attempts.length; a++) {
            try { r = target.exportAsMediaDirect(attempts[a][0], attempts[a][1], workArea); }
            catch (ex) { r = 'EXCEPTION ' + ex; }
            if (new File(outPath).exists) {
                $._bed.log(logPath, 'DONE ' + s.name + ' | ' + r);
                return 'OK: ' + r;
            }
            // Image sequences (name0001.png…) and some audio formats are saved under a different name.
            var other = $._bed.findWritten(outFile, started);
            if (other.count) {
                $._bed.log(logPath, 'DONE ' + s.name + ' | saved as ' + other.first + (other.count > 1 ? ' (+' + (other.count - 1) + ' files)' : '') + ' | ' + r);
                return 'OK: saved as ' + other.first + (other.count > 1 ? ' (' + other.count + ' files)' : '');
            }
        }
        $._bed.log(logPath, 'FAILED ' + s.name + ' | ' + r);
        return 'ERROR: ' + r;
    } catch (e) {
        $._bed.log(logPath, 'EXCEPTION ' + seqID + ' | ' + e);
        return 'ERROR: ' + e;
    }
};

// Open a sequence in the Timeline panel and make it active.
$._bed.openSeq = function (seqID) {
    try {
        var s = $._bed.findSeq(seqID);
        if (!s) { return 'ERROR: sequence not found'; }
        var ok = app.project.openSequence(s.sequenceID);
        try { app.project.activeSequence = s; } catch (ea) {}
        return ok === false ? 'ERROR: Premiere could not open it' : 'OK';
    } catch (e) { return 'ERROR: ' + e; }
};

// ---------- Media Encoder ----------
$._bed.ameLaunch = function () {
    try { app.encoder.launchEncoder(); return 'OK'; } catch (e) { return 'ERROR: ' + e; }
};

$._bed.ameQueue = function (seqID, outPath, presetPath, useIO, logPath) {
    try {
        var s = $._bed.findSeq(seqID);
        if (!s) { return 'ERROR: sequence not found'; }
        var inf = $._bed.seqInfo(s);
        var workArea = (useIO && inf.hasIO) ? 1 : 0;
        var outNative = new File(outPath).fsName;
        var jobID = app.encoder.encodeSequence(s, outNative, new File(presetPath).fsName, workArea, 1);
        $._bed.log(logPath, 'QUEUED ' + s.name + ' -> ' + outNative + ' | job ' + jobID);
        return 'OK: ' + jobID;
    } catch (e) {
        $._bed.log(logPath, 'QUEUE FAILED ' + seqID + ' | ' + e);
        return 'ERROR: ' + e;
    }
};

$._bed.ameStart = function () {
    try { app.encoder.startBatch(); return 'OK'; } catch (e) { return 'ERROR: ' + e; }
};

// ---------- files & folders ----------
$._bed.selectFolder = function (start) {
    try {
        if (start && new Folder(start).exists) { Folder.current = new Folder(start); }
        var r = Folder.selectDialog('Choose output folder');
        return r ? r.fsName : '';
    } catch (e) { return ''; }
};

$._bed.selectPreset = function (start) {
    try {
        if (start && new Folder(start).exists) { Folder.current = new Folder(start); }
        var r = File.openDialog('Choose an export preset (.epr)', 'Export presets:*.epr', false);
        return r ? r.fsName : '';
    } catch (e) { return ''; }
};

$._bed.createFolder = function (path) {
    try {
        var f = new Folder(path);
        if (f.exists) { return 'OK: ' + f.fsName; }
        return f.create() ? 'OK: ' + f.fsName : 'ERROR: could not create folder';
    } catch (e) { return 'ERROR: ' + e; }
};

$._bed.openFolder = function (path) {
    try { new Folder(path).execute(); return 'OK'; } catch (e) { return 'ERROR: ' + e; }
};
