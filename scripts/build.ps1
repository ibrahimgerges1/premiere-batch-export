# Builds the release files into dist/:
#   premiere-batch-export-v<version>.zip   (panel + Install.bat, no signing needed)
#   premiere-batch-export-v<version>.zxp   (signed package for ZXP installers; needs -SignTool and a certificate)
#
# Example:
#   .\scripts\build.ps1
#   .\scripts\build.ps1 -SignTool C:\tools\ZXPSignCmd.exe -Cert C:\keys\cert.p12 -Password (Get-Content C:\keys\pass.txt)
# ZXPSignCmd: https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD
# Create a certificate once:  ZXPSignCmd -selfSignedCert US NA "Your Org" "Your Name" <password> cert.p12 -validityDays 3650
# Never commit the certificate or its password.
param(
    [string]$SignTool,
    [string]$Cert,
    [string]$Password = $env:BED_CERT_PASSWORD,
    [string]$Tsa = 'http://timestamp.digicert.com'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$repo = Split-Path $PSScriptRoot -Parent
$ext = Join-Path $repo 'extension'
$manifest = [xml](Get-Content (Join-Path $ext 'CSXS\manifest.xml') -Raw)
$version = $manifest.ExtensionManifest.ExtensionBundleVersion
$dist = Join-Path $repo 'dist'
$name = "premiere-batch-export-v$version"
New-Item -ItemType Directory -Force $dist | Out-Null

# Zip with forward-slash entry names (portable across unzip tools).
function New-Zip($root, $zipPath) {
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    $fs = [IO.File]::Open($zipPath, 'Create')
    $za = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Create)
    try {
        Get-ChildItem $root -Recurse -File | ForEach-Object {
            $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($za, $_.FullName, $rel) | Out-Null
        }
    } finally { $za.Dispose(); $fs.Dispose() }
}

# 1. Installer zip:  "<name>/batch-export-direct/..." + Install.bat etc.
$stage = Join-Path ([IO.Path]::GetTempPath()) ("bed-build-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$pkg = Join-Path $stage "Batch Export Direct v$version"
New-Item -ItemType Directory -Force (Join-Path $pkg 'batch-export-direct') | Out-Null
Copy-Item (Join-Path $ext '*') (Join-Path $pkg 'batch-export-direct') -Recurse
Copy-Item (Join-Path $repo 'installer\*') $pkg
$zip = Join-Path $dist "$name.zip"
New-Zip $stage $zip
Write-Host "Built $zip"

# 2. Signed ZXP (optional)
if ($SignTool -and $Cert -and $Password) {
    $zxp = Join-Path $dist "$name.zxp"
    if (Test-Path $zxp) { Remove-Item $zxp -Force }
    $clean = Join-Path $stage 'zxp-src'
    Copy-Item $ext $clean -Recurse
    & $SignTool -sign $clean $zxp $Cert $Password -tsa $Tsa
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Timestamp server failed, signing without timestamp' -ForegroundColor Yellow
        & $SignTool -sign $clean $zxp $Cert $Password
        if ($LASTEXITCODE -ne 0) { throw 'ZXP signing failed' }
    }
    & $SignTool -verify $zxp
    Write-Host "Built $zxp"
} else {
    Write-Host 'ZXP skipped (pass -SignTool, -Cert and -Password to build it).' -ForegroundColor Yellow
}
Remove-Item $stage -Recurse -Force

# Fixed-name copies: upload these to every release so the README's one-click links
# (.../releases/latest/download/premiere-batch-export.zip|.zxp) always point at the newest version.
Copy-Item (Join-Path $dist "$name.zip") (Join-Path $dist 'premiere-batch-export.zip') -Force
if (Test-Path (Join-Path $dist "$name.zxp")) { Copy-Item (Join-Path $dist "$name.zxp") (Join-Path $dist 'premiere-batch-export.zxp') -Force }
Write-Host 'Also wrote premiere-batch-export.zip/.zxp (fixed names for the README download links).'
