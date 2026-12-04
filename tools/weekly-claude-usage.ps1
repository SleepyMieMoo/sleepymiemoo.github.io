# Weekly job for claude-code.html: recount this PC's Claude Code transcripts and push
# only data/claude-usage.json to main. Light (about 10 seconds, little memory).
# Installed by tools/install-weekly-job.ps1; see tools/claude-usage-howto.md.
$ErrorActionPreference = 'Continue'
$script = Join-Path $PSScriptRoot 'claude_usage.py'
$logDir = Join-Path $env:LOCALAPPDATA 'sleepymie-claude-usage'
$log = Join-Path $logDir 'weekly.log'
New-Item -ItemType Directory -Force $logDir | Out-Null
Add-Content -Encoding utf8 $log ("=== " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))

$python = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $python) { $python = (Get-Command py -ErrorAction SilentlyContinue).Source }
if (-not $python -or -not (Test-Path $script)) {
    Add-Content -Encoding utf8 $log "FAILED: python or $script not found"
    exit 1
}
# cmd keeps Python's error output as plain text in the log (PowerShell 5.1 would wrap it).
cmd /c "`"$python`" -I -X utf8 `"$script`" --publish >> `"$log`" 2>&1"
$code = $LASTEXITCODE
Add-Content -Encoding utf8 $log ("exit " + $code)
exit $code
