# Adds the weekly job to Windows Task Scheduler: every Monday at 10:00, or as soon as
# the PC is on after that. It runs tools/weekly-claude-usage.ps1 from this clone.
# Run it from the clone that stays on main. Remove the job with:
#   Unregister-ScheduledTask -TaskName 'SleepyMie Claude usage page' -Confirm:$false
param([string]$Day = 'Monday', [string]$At = '10:00')
$job = Join-Path $PSScriptRoot 'weekly-claude-usage.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$job`""
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName 'SleepyMie Claude usage page' -Action $action -Trigger $trigger -Settings $settings `
    -Description 'Recounts Claude Code usage for claude-code.html and pushes data/claude-usage.json to main.' -Force
