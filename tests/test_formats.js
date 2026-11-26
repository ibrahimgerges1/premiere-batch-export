// Formats: list, filtering, capabilities and extensions against the real Premiere 2027 presets.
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

const F = P.formats(pproDir);
console.log('  formats (' + F.length + '): ' + F.map(f => f.name + ' .' + f.ext).join(' | '));
['h264', 'hevc', 'mp3', 'wav', 'aac', 'quicktime', 'png'].forEach(id => check('format available: ' + id, F.some(f => f.id === id)));

const summary = {};
F.forEach(f => { const L = P.list(pproDir, docs, importDir, f.id); summary[f.id] = L.groups.map(g => g.items.length).reduce((a, b) => a + b, 0); });
check('every format has presets', Object.values(summary).every(n => n > 0), JSON.stringify(summary));

const h = P.list(pproDir, docs, importDir, 'h264');
check('H.264: Adaptive High listed first', h.groups.find(g => /Match Source/.test(g.group)).items[0].name.includes('Adaptive High'));
const hev = P.list(pproDir, docs, importDir, 'hevc');
check('HEVC list contains only HEVC presets', hev.groups.every(g => g.items.every(i => i.format === 'hevc')), hev.groups.map(g => g.group + '(' + g.items.length + ')').join(', '));
check('HEVC items are .mp4', hev.groups.every(g => g.items.every(i => i.ext === 'mp4')));
const mp3 = P.list(pproDir, docs, importDir, 'mp3');
console.log('  MP3 presets: ' + mp3.groups.map(g => g.group + ': ' + g.items.map(i => i.name).join(', ')).join(' | '));
check('MP3 items are .mp3', mp3.groups.every(g => g.items.every(i => i.ext === 'mp3')));

const capMp3 = P.capabilities(mp3.groups[0].items[0].path);
check('MP3: no video quick settings', !capMp3.res && !capMp3.fps && !capMp3.bitrate && !capMp3.enc, JSON.stringify(capMp3));
const capHevc = P.capabilities(hev.groups[0].items[0].path);
check('HEVC: video quick settings available', capHevc.res && capHevc.bitrate, JSON.stringify(capHevc));
const adaptive = h.groups.find(g => /Match Source/.test(g.group)).items[0].path;
check('H.264 Adaptive: adaptive + enc + abr', (c => c.adaptive && c.enc && c.abr && c.res && c.fps)(P.capabilities(adaptive)));
const wav = P.list(pproDir, docs, importDir, 'wav').groups[0].items[0];
check('WAV ext', wav.ext === 'wav' && P.fileTypeExt(wav.path) === 'wav');
check('formatOf system MP3 preset', P.formatOf(mp3.groups[0].items[0].path) === 'mp3');

// importing an MP3 preset shows under Imported only for the MP3 format
nfs.rmSync(importDir, { recursive: true, force: true });
const imp = P.importFile(mp3.groups[0].items[0].path, importDir);
check('import MP3 preset', !imp.error);
check('imported MP3 preset listed under MP3', P.list(pproDir, docs, importDir, 'mp3').groups[0].group === 'Imported');
check('imported MP3 preset not listed under H.264', !P.list(pproDir, docs, importDir, 'h264').groups.some(g => g.group === 'Imported'));
nfs.rmSync(importDir, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exitCode = fails ? 1 : 0;
