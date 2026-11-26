# Batch Export Direct for Premiere Pro

**Export many sequences at once, directly from Premiere Pro, without Adobe Media Encoder.**

[![20-second explainer: tick your sequences, pick a format, press Export](docs/media/explainer.gif)](docs/media/explainer.mp4)

<sub>▶ 20-second explainer. Click it for the MP4 with sound.</sub>

Batch Export Direct is a free, open-source panel for Adobe Premiere Pro. Tick the sequences you want, pick a format and preset, choose a folder, and press **Export**. Every sequence is rendered by Premiere itself, one after another, straight into your folder.

## Download

<p>
  <a href="https://github.com/ibrahimgerges1/premiere-batch-export/releases/latest/download/premiere-batch-export.zip"><img alt="Download installer (.zip)" src="docs/media/download-zip.svg" width="300"></a>
  &nbsp;
  <a href="https://github.com/ibrahimgerges1/premiere-batch-export/releases/latest/download/premiere-batch-export.zxp"><img alt="Download ZXP package" src="docs/media/download-zxp.svg" width="300"></a>
</p>

Click a button and the file downloads straight away. It's always the latest version.
**Installer (.zip):** unzip it, double-click `Install.bat`, and restart Premiere. **ZXP:** for ZXP Installer users. [Install details ↓](#install)

## Screenshots

| Exporting | Finished |
|---|---|
| ![Panel exporting a batch: done, running and waiting sequences](docs/media/exporting.png) | ![Batch finished: every sequence exported](docs/media/finished.png) |

**Every format has its own color**, so you recognise it at a glance:

![Format colors: H.264 blue, HEVC purple, MP3 orange, PNG green](docs/media/formats.png)

| Quick settings | A different preset per sequence |
|---|---|
| ![Quick settings: frame rate, bitrate, encoding](docs/media/quick-settings.png) | ![Per-sequence presets](docs/media/per-sequence-presets.png) |

<sub>Screenshots show the panel's real code with demo sequence names.</sub>

---

## The problem it solves

![Batch Export Direct: export every sequence, skip Media Encoder](docs/media/explainer.png)

If you cut a lot of short videos (reels, hooks, ads, B-roll versions), exporting is often the slowest and most frustrating part of the job:

- **Media Encoder fails or won't start.** Jobs sent to Adobe Media Encoder stall, error out, or never begin rendering, and you lose time restarting it.
- **Media Encoder is very slow.** Rendering a Premiere sequence through Media Encoder (Dynamic Link) is much slower than exporting from Premiere itself.
- **Exporting one by one is tiring.** With 10, 20, or 40 sequences, opening the Export window for each one, setting the name, format, and folder is repetitive and easy to get wrong.
- **Formats and presets get mixed up.** Choosing the format and preset again every time leads to wrong files (wrong codec, wrong bitrate, wrong folder).

## How it solves it

- **Renders inside Premiere, not in Media Encoder.** The panel uses Premiere's own direct-export engine (`exportAsMediaDirect`), so Media Encoder isn't involved at all. In practice it is **much faster than Media Encoder** and keeps working when Media Encoder doesn't.
- **One click for the whole batch.** Select sequences (or whole bins) and export them all in one run, with progress, a status for each sequence, and **Retry failed**.
- **Remembers everything per project.** Format, preset, folder, file naming, and selection are saved for each project, and each format has its own color so you recognise it at a glance.
- **Media Encoder is still an option.** If you'd rather keep editing while it renders, **Queue in Media Encoder** sends the same jobs to AME and starts the queue.

## Features

**Sequences**
- Bin tree that looks like Premiere's Project panel. Only sequences are shown, never clips or media.
- Each row shows a sequence icon, a `SEQ` badge, the frame size and duration, an `IN/OUT` badge when In/Out points are set, and `EXPORTED` when the file already exists in the output folder.
- Tick a bin to select everything inside it, or use All / None.
- Double-click a sequence to open it in the Timeline.
- Drag the bar under the list to resize it. Double-click the bar to fit every row.

**Format & Preset**
- Every export format in Premiere's Format menu (30 on Premiere 2027), grouped into **Video**, **Audio only**, and **Image sequence**. Each format has its own color, for example H.264 blue, HEVC purple, and MP3 orange.
- The preset list follows the selected format: Premiere's built-in presets, your Media Encoder presets, and presets you import.
- **Import preset (.epr)…** adds any preset file to the panel for every project, and **Remove** takes it out again.
- Use the same preset for every sequence, or a different preset per sequence.
- **Quick settings** on top of a preset: resolution, frame rate, video bitrate (Adaptive High/Medium/Low or a fixed Mbps), hardware/software encoding, and audio bitrate. Only the settings the chosen format supports are shown. They are applied to a temporary copy, so your preset files are never modified.
- **Save as preset…** saves those settings as a new preset, which also appears in Media Encoder.

**Output**
- Browse, or create a new folder in place.
- Optional prefix and suffix, with a live preview of the file name.
- When a file already exists: Replace, Skip, or Add number (`_2`).
- **Use In/Out when set**: export only the In-to-Out range of sequences that have one.

**Running**
- **Export** renders directly in Premiere. **Queue in Media Encoder** sends the jobs to AME and starts the queue.
- Progress bar, a status for each sequence, **Stop** (after the current sequence), **Retry failed**, and **Open folder**.
- A log of every export, with the reason when one fails.

## Compatibility

| | |
|---|---|
| **Premiere Pro** | 2022 (v22) or newer. Developed and tested on **Premiere Pro 2027 (v27.0)**. |
| **Operating system** | **Windows 10/11.** macOS is not supported yet (see [docs/STATUS.md](docs/STATUS.md)). |
| **Media Encoder** | Not required. Only needed for the optional **Queue in Media Encoder** button. |

## Install

One-click downloads (always the latest version): **[Installer (.zip)](https://github.com/ibrahimgerges1/premiere-batch-export/releases/latest/download/premiere-batch-export.zip)** · **[ZXP package](https://github.com/ibrahimgerges1/premiere-batch-export/releases/latest/download/premiere-batch-export.zxp)** · [all releases](../../releases)

### Option A: ZXP package
Install `premiere-batch-export.zxp` with a ZXP installer such as [ZXP Installer (aescripts)](https://aescripts.com/learn/zxp-installer/) or [Anastasiy's Extension Manager](https://install.anastasiy.com/). Then restart Premiere Pro.

> If the panel opens blank after a ZXP install (a [known Adobe issue](https://github.com/Adobe-CEP/CEP-Resources/blob/master/ZXPSignCMD/KnownIssue2024.md)), use Option B, which also fixes it.

### Option B: zip with installer (recommended)
1. Download [`premiere-batch-export.zip`](https://github.com/ibrahimgerges1/premiere-batch-export/releases/latest/download/premiere-batch-export.zip) and unzip it.
2. Double-click **`Install.bat`**. If Windows shows *"Windows protected your PC"*, click *More info*, then *Run anyway*.
3. Restart Premiere Pro.

The installer copies the panel to `%APPDATA%\Adobe\CEP\extensions\batch-export-direct` (no admin rights needed) and turns on `PlayerDebugMode`, so Premiere loads panels that aren't from the Adobe store. To remove the panel, run **`Uninstall.bat`**.

### Open the panel
**Window → Extensions → Batch Export Direct**

## How to use

1. **Sequences:** tick the sequences or bins you want to export.
2. **Format & Preset:** choose a format, then a preset. Optionally adjust the Quick settings.
3. **Output folder:** choose the folder and file naming.
4. Press **Export**. Premiere renders each sequence in turn, and you can follow the status of each one in the list.

## Good to know

- **Premiere is busy while it exports.** Direct export uses Premiere itself, so you can't edit while it runs. **Stop** takes effect after the current sequence. If you need to keep editing, use **Queue in Media Encoder**.
- Image-sequence formats (PNG, JPEG, TIFF…) write numbered frames, such as `name0000.png`. The panel recognises them and reports the number of files.
- Settings are stored per project in the panel's own folder, never inside your project file.

## Build from source

Requirements: Windows PowerShell 5.1 and [Node.js](https://nodejs.org) (for tests only).

```powershell
# run the offline tests against your local Premiere presets
.\tests\run-tests.ps1

# build the installer zip into dist/
.\scripts\build.ps1

# build the signed ZXP as well (see the comments in build.ps1)
.\scripts\build.ps1 -SignTool C:\tools\ZXPSignCmd.exe -Cert C:\keys\cert.p12 -Password <password>
```

To work on the panel live, copy (or link) the `extension` folder to `%APPDATA%\Adobe\CEP\extensions\batch-export-direct`. After a change, close and reopen the panel; the script reloads on every open.

## Project structure

```
extension/            the CEP panel (this is what gets installed)
  CSXS/manifest.xml   panel definition, supported Premiere versions
  index.html          layout
  css/style.css       dark theme, format colors
  js/main.js          UI, export queue, per-project settings
  js/presets.js       formats, preset listing, quick settings, import, save-as
  jsx/host.jsx        code that runs inside Premiere (ExtendScript)
installer/            Install.bat / Uninstall.bat and README for the zip
scripts/build.ps1     builds the zip and the signed ZXP
tests/                offline tests (Node.js)
docs/STATUS.md        what's done, what's verified, and where to contribute
```

## Contributing

Issues and pull requests are welcome. See [docs/STATUS.md](docs/STATUS.md) for the current state, what has and hasn't been verified yet, and recommended next steps, with pointers to the exact files and functions to change.

## License

[MIT](LICENSE) © [ibrahimgerges1](https://github.com/ibrahimgerges1). Free to use, modify, and share.
