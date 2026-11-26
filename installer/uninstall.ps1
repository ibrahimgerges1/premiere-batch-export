# Batch Export Direct - uninstaller (removes the panel and its saved settings)
param(
    [string]$Target = (Join-Path $env:APPDATA 'Adobe\CEP\extensions\batch-export-direct'),
    [switch]$NoPause
)
Write-Host ''
Write-Host 'Batch Export Direct - Uninstall' -ForegroundColor Cyan
if (Test-Path $Target) {
    Remove-Item $Target -Recurse -Force
    Write-Host "  Removed $Target" -ForegroundColor Green
    Write-Host '  Restart Premiere Pro to finish.'
} else {
    Write-Host '  Batch Export Direct is not installed.'
}
Write-Host ''
if (-not $NoPause) { Read-Host 'Press Enter to close' | Out-Null }
