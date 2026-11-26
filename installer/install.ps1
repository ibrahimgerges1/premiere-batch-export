# Batch Export Direct - installer for Adobe Premiere Pro (Windows)
# Copies the panel into your CEP extensions folder and allows unsigned panels to load.
param(
    [string]$Target = (Join-Path $env:APPDATA 'Adobe\CEP\extensions\batch-export-direct'),
    [switch]$SkipRegistry,
    [switch]$NoPause
)
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'batch-export-direct'

function Write-Step($msg) { Write-Host "  - $msg" }

try {
    Write-Host ''
    Write-Host 'Batch Export Direct - Installer' -ForegroundColor Cyan
    Write-Host '--------------------------------'
    if (-not (Test-Path (Join-Path $src 'CSXS\manifest.xml'))) { throw "Plugin files not found next to this installer: $src" }

    if (Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) {
        Write-Host '  Premiere Pro is open. Installation will continue; restart Premiere afterwards.' -ForegroundColor Yellow
    }

    # Keep the user's own data (settings, imported presets, logs) when updating.
    $keep = @('settings', 'presets', 'logs')
    if (Test-Path $Target) {
        Write-Step 'Updating existing installation (your settings and imported presets are kept)'
        Get-ChildItem $Target -Force | Where-Object { $keep -notcontains $_.Name } | Remove-Item -Recurse -Force
    } else {
        New-Item -ItemType Directory -Force -Path $Target | Out-Null
    }
    Copy-Item -Path (Join-Path $src '*') -Destination $Target -Recurse -Force
    Write-Step "Copied panel to $Target"

    if (-not $SkipRegistry) {
        # Unsigned panels load only when PlayerDebugMode = 1 (CSXS 9-16 cover Premiere 2019-2027+).
        foreach ($v in 9..16) {
            $key = "HKCU:\Software\Adobe\CSXS.$v"
            if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
            New-ItemProperty -Path $key -Name 'PlayerDebugMode' -Value '1' -PropertyType String -Force | Out-Null
        }
        Write-Step 'Enabled loading of unsigned panels (PlayerDebugMode)'
    }

    Write-Host ''
    Write-Host 'Done!' -ForegroundColor Green
    Write-Host '  1. Restart Premiere Pro.'
    Write-Host '  2. Open: Window > Extensions > Batch Export Direct'
    Write-Host ''
} catch {
    Write-Host ''
    Write-Host "Installation failed: $($_.Exception.Message)" -ForegroundColor Red
    if (-not $NoPause) { Read-Host 'Press Enter to close' | Out-Null }
    exit 1
}
if (-not $NoPause) { Read-Host 'Press Enter to close' | Out-Null }
