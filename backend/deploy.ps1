<#
.SYNOPSIS
  Deploys the one Aivorah backend server (all 24 services) to Google Cloud Run.

.DESCRIPTION
  Uploads this backend/ folder as it is on this PC, builds it with the Dockerfile
  and checks every service's /health. Settings come from
  %USERPROFILE%\aivorah-cloud-run-env\aivorah-backend.env (never in git).

.EXAMPLE
  .\deploy.ps1 -ProjectId my-project
.EXAMPLE
  .\deploy.ps1 -ProjectId my-project -CheckOnly
#>
param(
  [Parameter(Mandatory = $true)][string]$ProjectId,
  [string]$Region = 'asia-south1',
  [string]$EnvFile = (Join-Path $HOME 'aivorah-cloud-run-env\aivorah-backend.env'),
  [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$Name = 'aivorah-backend'

$number = "$(& gcloud projects describe $ProjectId --format 'value(projectNumber)')".Trim()
if ($LASTEXITCODE -ne 0 -or -not $number) { throw "Could not read project '$ProjectId'. Run 'gcloud auth login' and try again." }
$url = "https://$Name-$number.$Region.run.app"

if (-not $CheckOnly) {
  if (-not (Test-Path -LiteralPath $EnvFile)) { throw "No settings file at $EnvFile." }
  # Set here or by the server itself, so never taken from the settings file.
  $skip = 'PORT', 'PUBLIC_URL', 'PUPPETEER_CACHE_DIR', 'PUPPETEER_EXECUTABLE_PATH'
  $vars = [ordered]@{}
  foreach ($line in Get-Content -LiteralPath $EnvFile -Encoding UTF8) {
    if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { continue }
    $key = $Matches[1]; $value = $Matches[2].Trim()
    if ($value -match '^"(.*)"$') { $value = $Matches[1] -replace '\\n', "`n" }
    elseif ($value -match "^'(.*)'$") { $value = $Matches[1] }
    if ($value -ne '' -and $key -notin $skip) { $vars[$key] = $value }
  }
  $vars['PUBLIC_URL'] = "$url/assignments" # assignments puts its own address in quiz pages

  $yaml = Join-Path ([IO.Path]::GetTempPath()) "$Name.env.yaml"
  try {
    $lines = foreach ($k in $vars.Keys) { "${k}: $(ConvertTo-Json ([string]$vars[$k]) -Compress)" }
    [IO.File]::WriteAllLines($yaml, [string[]]$lines, (New-Object Text.UTF8Encoding $false))
    # Concurrency 1000 (Cloud Run's most): every open Messages page holds one connection,
    # and with one instance anything above the limit is refused.
    # One instance always on, so the first person of the day does not wait. One at most: live chat connections are kept in memory (messages-service/services/realtime.js).
    # CPU stays on between requests so queued uploads keep processing.
    & gcloud run deploy $Name --source $PSScriptRoot --project $ProjectId --region $Region `
      --allow-unauthenticated --env-vars-file $yaml --memory 4Gi --cpu 2 --no-cpu-throttling `
      --concurrency 1000 --timeout 3600 --min-instances 1 --max-instances 1 --labels app=aivorah --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Deploy failed. See the message above.' }
  } finally {
    if (Test-Path -LiteralPath $yaml) { Remove-Item -LiteralPath $yaml -Force } # it holds secrets
  }
}

$services = (Invoke-RestMethod -Uri "$url/health" -TimeoutSec 120).services
$results = foreach ($s in $services) {
  $status = try { (Invoke-WebRequest -Uri "$url/$s/health" -UseBasicParsing -TimeoutSec 60).StatusCode } catch { $_.Exception.Message }
  [pscustomobject]@{ Service = $s; Health = $status; Url = "$url/$s" }
}
$results | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$bad = @($results | Where-Object { $_.Health -ne 200 })
if ($bad.Count) { Write-Warning "Not healthy: $($bad.Service -join ', ')"; exit 1 }
Write-Host "All $(@($results).Count) services are healthy on $url"
Write-Host "Frontend: set EXPO_PUBLIC_GCP_PROJECT_NUMBER=$number in Vercel, then redeploy."
