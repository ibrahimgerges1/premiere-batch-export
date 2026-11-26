# Project status — v1.2.0

This page records where the project stands, what has been checked and how, and where to start if you want to change or extend it.

---

## 1. What we've built so far

| # | Milestone | Notes |
|---|---|---|
| 1 | **Direct export without Media Encoder** | Uses Premiere's `Sequence.exportAsMediaDirect`. The key fix: the sequence must be **opened and made active** first, and paths must be **native Windows paths** (`File.fsName`). Without both, Premiere returns `Unknown Error`. |
| 2 | **Real interface** instead of a hard-coded script | Bin tree of sequences only, with icons, `SEQ` / `IN/OUT` / `EXPORTED` badges, and bin check-boxes. |
| 3 | **Output folder** | Browse (native CEP dialog, with an ExtendScript dialog as fallback), New folder, prefix/suffix, existing-file handling (Replace / Skip / `_2`), Use In/Out. |
| 4 | **Presets** | Premiere's built-in presets, the user's Media Encoder presets, Import / Remove, and a different preset per sequence. |
| 5 | **Quick settings and Save as preset** | Edits a temporary copy of the `.epr` file: resolution, fps, bitrate (Adaptive / Mbps), HW/SW encoding, and audio bitrate. *Save as* also registers the new preset in Media Encoder's `PresetTree.xml`, after making a backup. |
| 6 | **Running and feedback** | Progress bar, a status for each sequence, Stop (after the current sequence), Retry failed, Open folder, and a log file per day. |
| 7 | **Queue in Media Encoder** | Optional `app.encoder.encodeSequence` + `startBatch`. |
| 8 | **Per-project memory** | One JSON file per project (a hash of the project path) in `extension/settings/`. |
| 9 | **Resizable list, double-click to open** | Drag handle under the tree. Double-clicking a row opens the sequence in the Timeline. |
| 10 | **All Premiere formats** | 30 formats in Video / Audio only / Image sequence groups. The presets, file extension, and Quick settings all follow the selected format. |
| 11 | **Format colors** | A fixed color for each format, shown in the menu, as a stripe on the selected controls, as a tag, and on the file extension. |
| 12 | **Distribution** | Portable code with no machine-specific paths, an installer zip (`Install.bat`), and a signed ZXP. |

## 2. What has been verified, and how

**Verified in real use** (Premiere Pro 2027 v27.0, Windows 11)
- Direct export of 12 vertical H.264 sequences (Match Source – Adaptive High) to a folder: all files were produced at 56–103 MB each.
- The panel loads a real project: 42 sequences across nested bins, 41 presets, project info, and per-project settings.

**Verified offline** (`tests/`, with Node.js and Premiere's real preset files)
- The preset checksum algorithm matches all 13 samples from Adobe's own presets.
- *Adaptive High → Medium* produces exactly Adobe's own Medium preset data.
- Quick settings change only the intended values, and a preset with no changes stays byte-identical.
- 30 formats are detected, each with presets. Filtering, extensions, and capabilities (MP3 has no video settings; HEVC has all of them) are correct.
- Import, re-import, removal, and Save as (into a *copy* of the Media Encoder folder) all work.
- The interface was checked in a browser with a simulated Premiere: tree, badges, per-sequence presets, export flow, Retry, resizing, format switching, and colors.

**Not verified yet in Premiere.** This is a good first place to help.
- [ ] **Browse** with the new native dialog (the first version did not open).
- [ ] Double-click a sequence to open it in the Timeline.
- [ ] **Quick settings on real exports**, especially *Resolution* and *Frame rate*. The Match Source bits (`MS_SIZE`, `MS_FPS` in `presets.js`) were inferred from Adobe's presets and need checking on real output.
- [ ] **Queue in Media Encoder**, and whether *Save as preset* shows up in Media Encoder.
- [ ] Real exports in non-H.264 formats: HEVC, QuickTime, MP3, WAV, AAC (the extension may be `.aac` or `.m4a`), image sequences, MXF, MPEG2-DVD.
- [ ] Use In/Out, Stop, and Retry failed in a real run.
- [ ] Installing the ZXP with ZXP Installer or Anastasiy's Extension Manager on a clean machine.
- [ ] Premiere versions other than 2027 (the manifest allows 2022 and later).

## 3. Known limitations

- **Windows only.** The installer, the paths, and the preset folder layout are Windows-specific.
- **Premiere is blocked while exporting directly.** That's how `exportAsMediaDirect` works; *Queue in Media Encoder* is the non-blocking alternative.
- **Stop** waits for the current sequence to finish, because a running render can't be interrupted.
- **CEP/ExtendScript is Adobe's older extension system.** Adobe is moving Premiere to **UXP**; see recommendation 1.
- The panel is signed with a **self-signed** certificate, not one Adobe trusts. This is fine for ZXP installers and `Install.bat`, but not enough for Adobe Exchange.

## 4. Where to change things (code map)

| I want to… | Go to |
|---|---|
| Change how a sequence is exported (work area, retries, how output files are detected) | `extension/jsx/host.jsx` → `exportOne`, `findWritten` |
| Change what the sequence tree shows, or how the per-sequence info is read | `host.jsx` → `getTree`, `seqInfo`; `extension/js/main.js` → `renderTree`, `renderBin`, `renderSeq`, `refreshSeqRow` |
| Add, rename, or recolor a format, or fix an extension | `extension/js/presets.js` → `FORMATS`, `FORMAT_COLORS` |
| Add a new Quick setting | `presets.js` → `capabilities`, `applyOverrides`; `main.js` → `renderQuick`, `readQuick`, `effectiveQuick`; `index.html` → the `#quick` block |
| Change the export queue, naming, or existing-file rules | `main.js` → `buildJobs`, `runDirect`, `runQueue`, `baseName`, `targetPath` |
| Change what is remembered per project | `main.js` → `defaults`, `loadSettings`, `save` |
| Change the look | `extension/css/style.css` (colors are CSS variables at the top) |
| Change the installer | `installer/install.ps1`, `installer/uninstall.ps1` |
| Change the build or signing | `scripts/build.ps1` |

How the pieces talk to each other: `main.js` (the panel UI, in Chromium) calls functions on `$._bed` in `host.jsx` through `evalScript`. Results come back as strings; lists come back as JSON. Files (presets, settings) are read and written from the panel with `window.cep.fs`.

## 5. Recommendations and next steps

Roughly in order of value:

1. **Port to UXP.** Premiere's UXP API (`EncoderManager.exportSequence` with `ExportType.IMMEDIATELY`) is the long-term replacement for `exportAsMediaDirect`. Most of `main.js` and `presets.js` can be reused; `host.jsx` would be replaced.
2. **macOS support.** Read presets from `Adobe Premiere Pro 20xx.app/Contents/MediaIO/systempresets`, use `/` paths throughout, and write a `.command` installer that runs `defaults write com.adobe.CSXS.<n> PlayerDebugMode 1`.
3. **Fall back to Media Encoder automatically** when a direct export fails, as an option.
4. **Naming tokens:** `{sequence}`, `{bin}`, `{preset}`, `{date}`, `{width}x{height}`, plus optional **subfolders per bin**.
5. **Search / filter** box above the tree, and **Select only not-exported**.
6. **Confirm the Quick-setting bits** on real exports (resolution, fps), and add format-specific settings such as the MP3 bitrate.
7. **Export summary:** total time, the time for each sequence, and file sizes. Optionally a sound or notification when done.
8. **Custom format colors** chosen by the user (they are currently fixed in `FORMAT_COLORS`).
9. **Arabic interface** (the labels are currently in English).
10. **Recent output folders** dropdown.
11. **Adobe Exchange release** with an Adobe-trusted certificate.

If you pick one of these, please open an issue first so work isn't duplicated.
