param(
    [string]$BuildTools,
    [string]$AndroidJar
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not $BuildTools) {
    $BuildTools = (Get-ChildItem .build/build-tools -Filter aapt2.exe -Recurse | Select-Object -First 1).DirectoryName
}
if (-not $AndroidJar) {
    $AndroidJar = (Get-ChildItem .build/platform -Filter android.jar -Recurse | Select-Object -First 1).FullName
}
if (-not $BuildTools -or -not $AndroidJar) {
    throw 'Provide Android SDK Build-Tools 35 and the Android API 35 android.jar.'
}

function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

New-Item -ItemType Directory -Force .build/classes,.build/dex,dist | Out-Null
$aapt2 = Join-Path $BuildTools aapt2.exe
$sources = @(Get-ChildItem android/src -Filter *.java -Recurse | ForEach-Object FullName)
Invoke-Checked $aapt2 @('compile', '--dir', 'android/res', '-o', '.build/resources.zip')
Invoke-Checked $aapt2 @('link', '-I', $AndroidJar, '--manifest', 'android/AndroidManifest.xml',
    '-A', 'app', '-o', '.build/base.apk', '.build/resources.zip')
Invoke-Checked javac (@('--release', '8', '-encoding', 'UTF-8', '-cp', $AndroidJar, '-d', '.build/classes') + $sources)
$classes = @(Get-ChildItem .build/classes -Filter *.class -Recurse | ForEach-Object FullName)
Invoke-Checked (Join-Path $BuildTools d8.bat) (@('--lib', $AndroidJar, '--min-api', '29', '--output', '.build/dex') + $classes)
Copy-Item .build/base.apk .build/unsigned.apk -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open((Resolve-Path .build/unsigned.apk).Path, 'Update')
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Resolve-Path .build/dex/classes.dex).Path, 'classes.dex') | Out-Null
} finally {
    $zip.Dispose()
}
Invoke-Checked (Join-Path $BuildTools zipalign.exe) @('-f', '4', '.build/unsigned.apk', '.build/aligned.apk')

$keyStore = '.build/ownbusiness-signing.p12'
$passwordFile = '.build/ownbusiness-signing.password'
if ((Test-Path $keyStore) -and -not (Test-Path $passwordFile)) {
    throw 'Restore the signing password before building an update.'
}
if (-not (Test-Path $keyStore) -and (Test-Path $passwordFile)) {
    throw 'Restore the original signing key before building an update.'
}
if (-not (Test-Path $keyStore)) {
    [Guid]::NewGuid().ToString('N') | Set-Content $passwordFile -NoNewline
    $createKey = $true
}
$env:OB_SIGNING_PASSWORD = Get-Content $passwordFile -Raw
try {
    if ($createKey) {
        Invoke-Checked keytool @('-genkeypair', '-alias', 'ownbusiness', '-keyalg', 'RSA', '-keysize', '3072',
            '-validity', '10000', '-dname', 'CN=OwnBusiness', '-keystore', $keyStore, '-storetype', 'PKCS12',
            '-storepass:env', 'OB_SIGNING_PASSWORD')
    }
    $signer = Join-Path $BuildTools apksigner.bat
    $installer = 'dist/SVS-KK-Catering.apk'
    Invoke-Checked $signer @('sign', '--ks', $keyStore, '--ks-key-alias', 'ownbusiness', '--ks-pass',
        'env:OB_SIGNING_PASSWORD', '--v4-signing-enabled', 'false', '--out', $installer, '.build/aligned.apk')
    Invoke-Checked $signer @('verify', '--verbose', $installer)
} finally {
    Remove-Item Env:OB_SIGNING_PASSWORD
}
