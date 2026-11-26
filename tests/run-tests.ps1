# Runs the offline tests against your local Premiere Pro presets.
# Needs Node.js. Nothing outside a temporary folder is modified.
param(
    [string]$PremiereDir = (Get-ChildItem 'C:\Program Files\Adobe' -Directory -Filter 'Adobe Premiere Pro*' -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName)
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$ext = Join-Path $repo 'extension'
if (-not $PremiereDir) { throw 'Premiere Pro not found. Pass -PremiereDir "C:\Program Files\Adobe\Adobe Premiere Pro 2027".' }
$docs = [Environment]::GetFolderPath('MyDocuments')
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('bed-tests-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $tmp | Out-Null
try {
    # Temporary copy of the Media Encoder presets folder, so "Save as preset" never touches the real one.
    $ame = Join-Path $docs 'Adobe\Adobe Media Encoder'
    $docsCopy = Join-Path $tmp 'docs'
    if (Test-Path $ame) {
        $ver = Get-ChildItem $ame -Directory | Where-Object { $_.Name -match '^\d+(\.\d+)?$' } | Sort-Object { [double]$_.Name } -Descending | Select-Object -First 1
        if ($ver -and (Test-Path (Join-Path $ver.FullName 'Presets'))) {
            $dst = Join-Path $docsCopy ('Adobe\Adobe Media Encoder\' + $ver.Name)
            New-Item -ItemType Directory -Force $dst | Out-Null
            Copy-Item (Join-Path $ver.FullName 'Presets') $dst -Recurse
        }
    }
    New-Item -ItemType Directory -Force $docsCopy | Out-Null
    $failed = 0
    Write-Host "Premiere: $PremiereDir" -ForegroundColor Cyan
    foreach ($t in @(
            @('test_presets.js', @($ext, $PremiereDir, $docsCopy)),
            @('test_formats.js', @($ext, $PremiereDir, $docsCopy, (Join-Path $tmp 'import1'))),
            @('test_import.js', @($ext, $PremiereDir, $docsCopy, (Join-Path $tmp 'import2'))))) {
        Write-Host "`n== $($t[0])" -ForegroundColor Cyan
        & node (Join-Path $PSScriptRoot $t[0]) @($t[1])
        if ($LASTEXITCODE -ne 0) { $failed++ }
    }
    if ($failed) { Write-Host "`n$failed test file(s) reported failures" -ForegroundColor Red; exit 1 }
} finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
