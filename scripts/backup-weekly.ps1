# Windows Task Scheduler runs this every Sunday at 12:00 (task "Incense Backup").
# Writes a log next to the backups and shows a message if the backup fails.
$project = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $env:USERPROFILE 'Documents\incense-backup'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$log = Join-Path $folder 'log.txt'
Set-Location -LiteralPath $project

# After a late start the network may need a moment, so try three times.
$code = 1
for ($try = 1; $try -le 3 -and $code -ne 0; $try++) {
    if ($try -gt 1) { Start-Sleep -Seconds 60 }
    cmd /c "echo ==== %DATE% %TIME% >> ""$log"" & node scripts\backup-cloudflare.mjs >> ""$log"" 2>&1"
    $code = $LASTEXITCODE
}
if ($code -ne 0) {
    $text = "Incense Perfume: ehtiyat nusxe alinmadi. Sebeb bu fayldadir: $log"
    (New-Object -ComObject WScript.Shell).Popup($text, 0, 'Incense Backup', 48) | Out-Null
}
exit $code
