// Test Presets.importFile / removeImported / list with real preset files (writes only into a scratch import folder).
const nfs = require('fs'), path = require('path');
const [extDir, pproDir, docs, importDir] = process.argv.slice(2);
global.window = { cep: { fs: {
  readFile: p => { try { return { err: 0, data: nfs.readFileSync(p, 'utf8') }; } catch (e) { return { err: 3 }; } },
  writeFile: (p, d) => { try { nfs.writeFileSync(p, d, 'utf8'); return { err: 0 }; } catch (e) { return { err: 3 }; } },
  readdir: p => { try { return { err: 0, data: nfs.readdirSync(p) }; } catch (e) { return { err: 3, data: [] }; } },
  stat: p => { try { const s = nfs.statSync(p); return { err: 0, data: { isDirectory: () => s.isDirectory(), isFile: () => s.isFile() } }; } catch (e) { return { err: 3 }; } },
  makedir: p => { try { nfs.mkdirSync(p, { recursive: true }); return { err: 0 }; } catch (e) { return { err: 3 }; } },
  deleteFile: p => { try { nfs.unlinkSync(p); return { err: 0 }; } catch (e) { return { err: 3 }; } },
} } };
eval(nfs.readFileSync(path.join(extDir, 'js/presets.js'), 'utf8'));
const P = window.Presets; let fails = 0;
const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); if (!c) fails++; };
nfs.rmSync(importDir, { recursive: true, force: true });

// Uses only Adobe's built-in presets, so it runs on any machine with Premiere installed.
const sys = path.join(pproDir, 'MediaIO/systempresets/4E49434B_48323634');
const q = path.join(sys, '01 - Match Source - High bitrate.epr');
const r1 = P.importFile(q, importDir);
check('import Adaptive High', !r1.error && nfs.existsSync(r1.path) && r1.name === 'Match Source - Adaptive High Bitrate', JSON.stringify(r1));
check('copied byte-identical', nfs.readFileSync(r1.path, 'utf8') === nfs.readFileSync(q, 'utf8'));
const r2 = P.importFile(q, importDir);
check('re-import same file reuses copy', r2.already && r2.path === r1.path);
const yt = path.join(sys, 'YouTube 1080p HD.epr');
const r3 = P.importFile(yt, importDir);
check('import system preset gets its display name', !r3.error && /^YouTube 1080p/.test(r3.name), r3.name);
const bad = path.join(importDir, '..', 'not_a_preset.txt'); nfs.writeFileSync(bad, 'hello');
check('reject non-preset', !!P.importFile(bad, importDir).error);
const L = P.list(pproDir, docs, importDir, 'h264');
const g = L.groups.find(x => x.group === 'Imported');
check('Imported group listed first', L.groups[0].group === 'Imported' && g.items.length === 2, L.groups.map(x => x.group + '(' + x.items.length + ')').join(', '));
check('remove outside import dir refused', !!P.removeImported(q, importDir).error && nfs.existsSync(q));
check('remove imported', P.removeImported(r3.path, importDir).ok && !nfs.existsSync(r3.path));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exitCode = fails ? 1 : 0;
