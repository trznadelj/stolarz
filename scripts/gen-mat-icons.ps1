Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$map = [ordered]@{
  'm-sonoma18'='3025'; 'm-oak-natural18'='8431'; 'm-oak-rustic18'='5194'; 'm-oak-sherwood18'='8921';
  'm-buk18'='0381'; 'm-ash18'='1715'; 'm-walnut18'='0729'; 'm-wenge18'='0854'
}
$outDir = Join-Path $PSScriptRoot '..\public\icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$size = 128
foreach($id in $map.Keys){
  $code = $map[$id]
  $folder = $code.Substring(0,1).ToUpper()
  $url = "https://kronospan.com/public/files/decors/kronodesign/$folder/$code.jpg"
  try {
    $wc = New-Object System.Net.WebClient
    $bytes = $wc.DownloadData($url)
    $wc.Dispose()
    $ms = New-Object System.IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($ms)
    $minDim = [Math]::Min($img.Width, $img.Height)
    $x = [int](($img.Width - $minDim)/2); $y = [int](($img.Height - $minDim)/2)
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $srcRect = New-Object System.Drawing.Rectangle($x,$y,$minDim,$minDim)
    $dstRect = New-Object System.Drawing.Rectangle(0,0,$size,$size)
    $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $bmp.Save((Join-Path $outDir ("mat-" + $id + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose(); $img.Dispose(); $ms.Dispose()
    Write-Output ("ok mat-" + $id + " (" + $code + ")")
  } catch { Write-Output ("ERR mat-" + $id + " :: " + $_.Exception.Message) }
}