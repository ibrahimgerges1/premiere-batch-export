// Offline test of presets.js (checksum, overrides, listing, Save as preset) with a fake CEP fs.
// Usage: node test_presets.js <extensionDir> <premiereDir> <copyOfDocumentsFolder>
// Writes only into <copyOfDocumentsFolder> - use run-tests.ps1, which makes a temporary copy.
const nfs = require('fs');
const path = require('path');
const [extDir, pproDir, docsCopy] = process.argv.slice(2);

global.window = {
  cep: {
    fs: {
      readFile: p => { try { return { err: 0, data: nfs.readFileSync(p, 'utf8') }; } catch (e) { return { err: 3 }; } },
      writeFile: (p, d) => { try { nfs.writeFileSync(p, d, 'utf8'); return { err: 0 }; } catch (e) { return { err: 3 }; } },
      readdir: p => { try { return { err: 0, data: nfs.readdirSync(p) }; } catch (e) { return { err: 3, data: [] }; } },
      stat: p => { try { const s = nfs.statSync(p); return { err: 0, data: { isDirectory: () => s.isDirectory(), isFile: () => s.isFile() } }; } catch (e) { return { err: 3 }; } },
    }
  }
};
eval(nfs.readFileSync(path.join(extDir, 'js/presets.js'), 'utf8'));
const P = window.Presets;
let fails = 0;
const check = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

// 1. checksum against samples collected from Adobe presets
const samples = { '/2AAAA==': 13995405, '/wAAAA==': 9276813, 'AAAAAA==': 2374864269, 'BAAAAA==': 2492304781, 'DAAAAA==': 2794294669,
  'f2AAAA==': 550866317, 'f3AAAA==': 548507021, 'fwAAAA==': 546147725, 'fxAAAA==': 552177037, 'HQAAAA==': 1418562957,
  'X3AAAA==': 3903950221, 'XXAAAA==': 3299970445, 'f2EAAA==': 541298061 };
let ckOk = true;
for (const [b64, ck] of Object.entries(samples)) { const b = [...Buffer.from(b64, 'base64')]; if (P._checksum(b) !== ck) { ckOk = false; console.log('  mismatch', b64, P._checksum(b), ck); } }
check('checksum matches all Adobe samples', ckOk);

// 2. Adaptive High -> Medium must reproduce Adobe's own Medium arbdata/checksum
const sys = path.join(pproDir, 'MediaIO/systempresets/4E49434B_48323634');
const high = nfs.readFileSync(path.join(sys, '01 - Match Source - High bitrate.epr'), 'utf8');
const medium = nfs.readFileSync(path.join(sys, '01 - Match Source - Medium bitrate.epr'), 'utf8');
const arb = x => (/<ParamIdentifier>ADBEVideoMatchSource<\/ParamIdentifier>\s*<ParamArbData[^>]*>[^<]*</.exec(x) || /<ParamArbData[^>]*>[^<]*<\/ParamArbData>\s*<\/ExporterParam>/.exec(x) || [''])[0];
const msBlock = x => { const m = x.match(/<ExporterParam [^>]*>(?:(?!<\/ExporterParam>)[\s\S])*ADBEVideoMatchSource[\s\S]*?<\/ExporterParam>/); return m ? m[0].match(/<ParamArbData[^>]*>[^<]*<\/ParamArbData>/)[0] : ''; };
const toMed = P._applyOverrides(high, { bitrate: 'medium' }).xml;
check('Adaptive High -> Medium equals Adobe Medium preset', msBlock(toMed) === msBlock(medium), msBlock(toMed) + ' vs ' + msBlock(medium));

// 3. No-op overrides leave file byte-identical
check('no overrides = identical file', P._applyOverrides(high, {}).xml === high);

// 4. Custom overrides change the right values
const ov = { res: 'custom', w: 720, h: 1280, fps: '30', bitrate: 'custom', mbps: 10, enc: 'sw', abr: '192' };
const c = P._applyOverrides(high, ov).xml;
const val = (x, id) => { const m = x.match(new RegExp('<ExporterParam [^>]*>(?:(?!</ExporterParam>)[\\s\\S])*<ParamIdentifier>' + id + '</ParamIdentifier>[\\s\\S]*?</ExporterParam>')); const v = m && /<ParamValue>([^<]*)</.exec(m[0]); return v ? v[1] : null; };
check('width', val(c, 'ADBEVideoWidth') === '720', val(c, 'ADBEVideoWidth'));
check('height', val(c, 'ADBEVideoHeight') === '1280');
check('fps ticks', val(c, 'ADBEVideoFPS') === String(Math.round(254016000000 / 30)), val(c, 'ADBEVideoFPS'));
check('target bitrate', val(c, 'ADBEVideoTargetBitrate') === '10.', val(c, 'ADBEVideoTargetBitrate'));
check('max bitrate', val(c, 'ADBEVideoMaxBitrate') === '12.5', val(c, 'ADBEVideoMaxBitrate'));
check('software encoding', val(c, 'ADBEMPEGVideoEncodingPerformanceParam') === '0');
check('audio bitrate', val(c, 'ADBEAudioBitrate') === '192');
const ms = [...Buffer.from(/>([^<]*)</.exec(msBlock(c))[1], 'base64')];
check('match-source bits: size+fps+adaptive cleared', ms[0] === (0x7f & ~0x15) && (ms[1] & 7) === 0, ms.map(b => b.toString(16)).join(' '));
check('edited xml well-formed (same tag count)', (c.match(/<ExporterParam /g) || []).length === (high.match(/<ExporterParam /g) || []).length);

// 5. list()
const L = P.list(pproDir.replace(/\\/g, '/'), docsCopy, '', 'h264');
console.log('  groups:', L.groups.map(g => g.group + '(' + g.items.length + ')').join(', '), '| userDir:', L.userDir);
check('list has Match Source', L.groups.some(g => /Match Source/.test(g.group)));
const ms0 = L.groups.find(g => /Match Source/.test(g.group)).items[0];
check('first Match Source item is Adaptive High', /Adaptive High/.test(ms0.name), ms0.name);

// 6. saveAs into the COPY of the presets folder
if (!L.userDir) { console.log('SKIP Save-as tests (no Media Encoder presets folder found)'); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0); }
const r = P.saveAs(path.join(sys, '01 - Match Source - High bitrate.epr'), { bitrate: 'medium', abr: '256' }, 'Test Adaptive Medium 256', L.userDir);
check('saveAs wrote preset', !r.error && nfs.existsSync(r.path), JSON.stringify(r));
const tree = nfs.readFileSync(path.join(L.userDir, 'PresetTree.xml'), 'utf8');
check('registered in PresetTree copy', r.registered && tree.includes('<PresetName>Test Adaptive Medium 256</PresetName>'));
const openC = (tree.match(/<PresetsUIItem /g) || []).length, closeC = (tree.match(/<\/PresetsUIItem>/g) || []).length;
check('PresetTree balanced', openC === closeC, openC + '/' + closeC);
const saved = nfs.readFileSync(r.path, 'utf8');
check('saved preset name', /<PresetName>Test Adaptive Medium 256<\/PresetName>/.test(saved));
check('saved preset id changed', !saved.includes('9bb57b43-b3d1-448f-bdb0-4c5e3dcf9749'));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exitCode = fails ? 1 : 0;
