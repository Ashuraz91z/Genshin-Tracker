# Runs the debug build on a small made-up report: every capture must be read and listed, from a folder and from a ZIP.
# It checks the replay itself, not the OCR: the drawn cards are not real game captures.
param([Parameter(Mandatory)][string]$Exe)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Join-Path ([IO.Path]::GetTempPath()) "relecture-$([guid]::NewGuid())"
$report = Join-Path $root 'rapport'
function Draw([string]$path, [int]$width, [int]$height, [string]$text, [Drawing.Color]$back) {
    New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
    $image = [Drawing.Bitmap]::new($width, $height, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $graphics = [Drawing.Graphics]::FromImage($image)
    $graphics.Clear($back)
    $graphics.DrawString($text, [Drawing.Font]::new('Arial', 16), [Drawing.Brushes]::Black, 5, 5)
    $image.Save($path, [Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose(); $image.Dispose()
}
$orange = [Drawing.Color]::FromArgb(188, 105, 50)
Draw "$report/artifacts/artifact3/card.png" 494 840 'Artefact' $orange
Draw "$report/weapons/weapon0/card.png" 494 963 'Arme' $orange
Draw "$report/materials/Cecilia_Quantity.png" 126 38 '123' ([Drawing.Color]::White)
# Two narrow bars: a quantity made only of 1s is recognised by its shape, without OCR.
$tile = [Drawing.Bitmap]::new(128, 39, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
$graphics = [Drawing.Graphics]::FromImage($tile)
$graphics.Clear([Drawing.Color]::White)
$graphics.FillRectangle([Drawing.Brushes]::Black, 56, 15, 5, 14)
$graphics.FillRectangle([Drawing.Brushes]::Black, 65, 15, 5, 14)
$tile.Save("$report/materials/Padisarah_Quantity.png", [Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose(); $tile.Dispose()
Draw "$report/characters/123.png" 330 67 'Cryo / Skirk' ([Drawing.Color]::White)
Set-Content "$report/artifacts/artifact3/artifact.json" '{"level":20}'
Set-Content "$report/infos.txt" "Kamera FR 1.0.8`nLangue du jeu : FR`nTravelerName = ***`nManekinName = <b>Elo</b>"
Compress-Archive "$report/*" (Join-Path $root 'archive.zip')

foreach ($source in $report, (Join-Path $root 'archive.zip')) {
    $process = Start-Process $Exe -ArgumentList '--relire', "`"$source`"" -PassThru
    $null = $process.Handle # without it, ExitCode can stay empty
    if (-not $process.WaitForExit(180000)) { $process.Kill(); throw "La relecture de $source ne se termine pas." }
    if ($process.ExitCode -ne 0) { Get-Content (Join-Path (Split-Path $Exe) 'logging/InventoryKamera.log') -Tail 40; throw "La relecture de $source a échoué." }
    $name = [IO.Path]::GetFileNameWithoutExtension($source)
    $page = Get-Content (Get-ChildItem "$root/$name-relecture-*/rapport.html").FullName -Raw -Encoding utf8
    if (-not $page.Contains('&lt;b&gt;Elo')) { throw "Un texte du rapport $source n'est pas échappé." }
    $text = [Net.WebUtility]::HtmlDecode($page) # accents are written as entities
    foreach ($expected in 'Artéfact n° 3', 'Arme n° 0', 'Cecilia', 'nom123.png') {
        if (-not $text.Contains($expected)) { throw "« $expected » manque dans la relecture de $source." }
    }
    Get-Content (Get-ChildItem "$root/$name-relecture-*/relecture-GOOD.json").FullName -Raw | ConvertFrom-Json | ForEach-Object {
        if ($_.materials.Padisarah -ne 11) { throw "Quantité « 11 » lue $($_.materials.Padisarah) dans $source." }
    }
}
Remove-Item $root -Recurse -Force
Write-Host 'Relecture : dossier et ZIP relus, chaque capture listée, textes du rapport échappés.'
