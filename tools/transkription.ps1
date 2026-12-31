# ASÜ-Trainer mit Mitschrift. Aufruf über start-mit-transkription.bat.
# Lädt beim ersten Mal die Spracherkennung, liefert den Trainer nur auf diesem PC unter localhost aus
# und schreibt mit, was ins Mikrofon gesprochen wurde. Nichts davon verlässt den PC.
param([switch]$OhneBrowser)
$ErrorActionPreference = 'Stop'
$wurzel = $PSScriptRoot
Set-Location -LiteralPath $wurzel
[Environment]::CurrentDirectory = $wurzel
$Host.UI.RawUI.WindowTitle = 'ASÜ-Trainer mit Mitschrift'
$ordner = 'transkription'
$adresse = 'http://localhost:8178/'

function Beende([string]$text) {
  Write-Host ''; Write-Host " $text" -ForegroundColor Yellow
  Write-Host ' Ohne Mitschrift kannst du jederzeit mit start.bat üben.'; Write-Host ''
  if (-not $OhneBrowser) { Read-Host ' Eingabetaste zum Schließen' | Out-Null }
  exit 3
}
function Oeffne {
  if ($OhneBrowser) { return $null }
  $seite = $adresse + 'index.html?transkription=1'
  $browser = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LocalAppData\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if (-not $browser) { Start-Process $seite; Write-Host ' Schließe dieses Fenster, wenn du fertig bist.'; return $null }
  # Eigenes Profil: Nur so endet der Browserprozess mit dem Trainerfenster, und die Erlaubnis fürs Mikrofon bleibt gespeichert.
  Write-Host ' Lass dieses Fenster offen, solange du übst. Es schließt sich mit dem Trainer.'
  Start-Process -FilePath $browser -PassThru -ArgumentList "--app=$seite", '--start-maximized', '--no-first-run', '--no-default-browser-check', "--user-data-dir=`"$wurzel\$ordner\browser`""
}

if (-not (Test-Path 'index.html')) { Beende 'Entpacke zuerst das ganze ZIP und starte dann aus dem entpackten Ordner.' }
if (-not [Environment]::Is64BitProcess) { Beende 'Die Spracherkennung braucht ein 64-Bit-Windows.' }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($adresse)
try { $listener.Start() } catch {
  $laeuft = try { (Invoke-RestMethod ($adresse + 'bereit') -TimeoutSec 5).bereit } catch { $false }
  if (-not $laeuft) { Beende 'Ein anderes Programm benutzt den Anschluss 8178 schon. Starte den PC neu und versuch es noch einmal.' }
  Oeffne | Out-Null; exit 0
}

# ---- Einmalig laden. Feste Fassungen, jede Datei wird geprüft.
$nuget = 'https://api.nuget.org/v3-flatcontainer'
$modell = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8/resolve/4b0343cafa24552cee726dedd0c36d7aaf97d87d'
$dateien = @(
  @('programm.zip', "$nuget/org.k2fsa.sherpa.onnx/2.0.4/org.k2fsa.sherpa.onnx.2.0.4.nupkg", '899d99b2d6dac47490771872c9317238077fd2a931b2df705d82620ee820687d'),
  @('laufzeit.zip', "$nuget/org.k2fsa.sherpa.onnx.runtime.win-x64/2.0.4/org.k2fsa.sherpa.onnx.runtime.win-x64.2.0.4.nupkg", '0be6ec94ff038281433a58a7f88d28f44efd33f6b2e7d72d2200e02df3f7d40d'),
  @('tokens.txt', "$modell/tokens.txt", 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d'),
  @('bpe.vocab', "$modell/bpe.vocab", '41d5e71b3591642eff088151efd7acd4e750124cc0054c8ba9fa3245187a4804'),
  @('decoder.int8.onnx', "$modell/decoder.int8.onnx", '1fab98fe6c12aded87d2da66272cc9e148d0a0044ce3850a12fe56302ec4a922'),
  @('joiner.int8.onnx', "$modell/joiner.int8.onnx", '8a71aaccfdba3d451775507a889afd2257d2e754463fd81095a8c8f290f924c2'),
  @('encoder.int8.onnx', "$modell/encoder.int8.onnx", '11c856ea0e80397aeff33bdb14ff80e7adf67d331da1797626a9c57b16aa1250')
)
try { New-Item -ItemType Directory -Force $ordner | Out-Null } catch { Beende 'In diesen Ordner kann nichts gespeichert werden. Verschiebe ihn zum Beispiel nach Dokumente.' }
$fehlt = @($dateien | Where-Object { -not (Test-Path "$ordner\$($_[0])") })
if ($fehlt.Count) {
  Write-Host ''; Write-Host ' Einmalige Einrichtung: Die Spracherkennung wird geladen, zusammen rund 680 MB.'
  Write-Host ' Du kannst abbrechen und später weiterladen. Danach läuft alles ohne Internet.'; Write-Host ''
}
$nr = 0
foreach ($d in $fehlt) {
  $nr++; $ziel = "$ordner\$($d[0])"; $teil = "$ziel.teil"
  Write-Host " Datei $nr von $($fehlt.Count): $($d[0])"
  & curl.exe -L --fail --retry 3 -C - '-#' -o $teil $d[1]
  $ladefehler = $LASTEXITCODE
  $gut = (Test-Path $teil) -and (Get-FileHash $teil -Algorithm SHA256).Hash -eq $d[2]
  if ($gut) { Move-Item -Force $teil $ziel }
  elseif ($ladefehler) { Beende 'Das Laden wurde unterbrochen. Prüfe das Internet und starte noch einmal, es geht dann dort weiter.' }
  else { Remove-Item -Force $teil; Beende 'Eine geladene Datei ist beschädigt und wurde gelöscht. Starte noch einmal.' }
}

# ---- Spracherkennung starten
Write-Host ''; Write-Host ' Die Spracherkennung startet ...'
try {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $dll = "$wurzel\$ordner\programm"
  if (-not (Test-Path "$dll\onnxruntime.dll")) {
    New-Item -ItemType Directory -Force $dll | Out-Null
    foreach ($q in @(@('programm.zip', 'lib/net45/sherpa-onnx.dll'), @('laufzeit.zip', 'runtimes/win-x64/native/sherpa-onnx-c-api.dll'), @('laufzeit.zip', 'runtimes/win-x64/native/onnxruntime.dll'))) {
      $zip = [IO.Compression.ZipFile]::OpenRead("$wurzel\$ordner\$($q[0])")
      try { [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($q[1]), "$dll\$(Split-Path $q[1] -Leaf)", $true) } finally { $zip.Dispose() }
    }
  }
  $env:PATH = "$dll;$env:PATH"
  Add-Type -Path "$dll\sherpa-onnx.dll"
  # Verschachtelte Strukturen: erst füllen, dann als Ganzes zuweisen
  $t = New-Object SherpaOnnx.OfflineTransducerModelConfig
  $t.Encoder = "$ordner/encoder.int8.onnx"; $t.Decoder = "$ordner/decoder.int8.onnx"; $t.Joiner = "$ordner/joiner.int8.onnx"
  $m = New-Object SherpaOnnx.OfflineModelConfig
  $m.Transducer = $t; $m.Tokens = "$ordner/tokens.txt"; $m.ModelType = 'nemo_transducer'; $m.NumThreads = [Math]::Min(4, [Environment]::ProcessorCount); $m.Provider = 'cpu'; $m.Debug = 0
  $m.ModelingUnit = 'bpe'; $m.BpeVocab = "$ordner/bpe.vocab"
  $k = New-Object SherpaOnnx.OfflineRecognizerConfig
  $k.ModelConfig = $m; $k.DecodingMethod = 'modified_beam_search'; $k.MaxActivePaths = 8; $k.HotwordsFile = 'woerter.txt'; $k.HotwordsScore = 1.5
  $erkenner = New-Object SherpaOnnx.OfflineRecognizer($k)
} catch { Beende "Die Spracherkennung startet auf diesem PC nicht. ($($_.Exception.Message))" }

$typen = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.svg' = 'image/svg+xml'; '.woff2' = 'font/woff2' }
function Antworte($a, [int]$status, [string]$typ, [byte[]]$inhalt) {
  $a.StatusCode = $status; $a.ContentType = $typ; $a.ContentLength64 = $inhalt.Length
  $a.Headers['Cache-Control'] = 'no-cache'
  $a.OutputStream.Write($inhalt, 0, $inhalt.Length); $a.Close()
}
function Json($o) { , [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $o -Compress)) }

$fenster = Oeffne
Write-Host ' Bereit.' -ForegroundColor Green
$warte = $listener.GetContextAsync()
while ($true) {
  if (-not $warte.Wait(500)) { if ($fenster -and $fenster.HasExited) { break } else { continue } }
  $c = $warte.Result; $warte = $listener.GetContextAsync()
  try {
    $f = $c.Request; $pfad = [Uri]::UnescapeDataString($f.Url.AbsolutePath)
    # Windows nimmt Verbindungen auch aus dem Netz an. Beantwortet werden nur die von diesem PC.
    if (-not [Net.IPAddress]::IsLoopback($f.RemoteEndPoint.Address)) { Antworte $c.Response 403 'text/plain' @(); continue }
    if ($pfad -eq '/bereit') { Antworte $c.Response 200 'application/json' (Json @{ bereit = $true }); continue }
    if ($pfad -eq '/erkennen') {
      # Nur der Trainer selbst darf fragen, keine andere Webseite. Höchstens 2 Minuten Ton.
      if ($f.HttpMethod -ne 'POST' -or $f.Headers['Origin'] -ne $adresse.TrimEnd('/')) { Antworte $c.Response 403 'text/plain' @(); continue }
      if ($f.ContentLength64 -le 0 -or $f.ContentLength64 -gt 7680000 -or $f.ContentLength64 % 4) { Antworte $c.Response 400 'text/plain' @(); continue }
      $speicher = New-Object IO.MemoryStream; $f.InputStream.CopyTo($speicher); $roh = $speicher.ToArray()
      $ton = New-Object 'float[]' ([int][Math]::Floor($roh.Length / 4)); [Buffer]::BlockCopy($roh, 0, $ton, 0, $ton.Length * 4)
      $s = $erkenner.CreateStream()
      try { $s.AcceptWaveform(16000, $ton); $erkenner.Decode($s); $text = $s.Result.Text } finally { $s.Dispose() }
      Antworte $c.Response 200 'application/json; charset=utf-8' (Json @{ text = "$text" }); continue
    }
    if ($pfad.EndsWith('/')) { $pfad += 'index.html' }
    $datei = [IO.Path]::GetFullPath("$wurzel$($pfad.Replace('/', '\'))"); $art = $typen[[IO.Path]::GetExtension($datei)]
    if ($art -and $datei.StartsWith("$wurzel\") -and -not $datei.StartsWith("$wurzel\$ordner\") -and [IO.File]::Exists($datei)) { Antworte $c.Response 200 $art ([IO.File]::ReadAllBytes($datei)) }
    else { Antworte $c.Response 404 'text/plain' @() }
  } catch { try { $c.Response.Abort() } catch { } }
}
$listener.Stop()
