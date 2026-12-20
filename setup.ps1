$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=== SpeakUp Interview Academy - Windows Setup ===" -ForegroundColor Cyan
Write-Host ""

function Get-NodeOk {
  try {
    $ver = (& node -v 2>$null).Trim()
    if (-not $ver) { return $false }
    $clean = $ver.TrimStart('v')
    $parts = $clean.Split('.')
    $major = [int]$parts[0]
    $minor = [int]$parts[1]
    if ($major -gt 20) { return $true }
    if ($major -eq 20 -and $minor -ge 19) { return $true }
    Write-Host "Found Node $ver, but Node 20.19.0 or newer is required." -ForegroundColor Yellow
    return $false
  } catch {
    return $false
  }
}

function Refresh-Path {
  $machine = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
  $user = [System.Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$machine;$user"
}

$hasNode = Get-NodeOk
$hasNpm = $false
try { $null = & npm -v 2>$null; if ($LASTEXITCODE -eq 0) { $hasNpm = $true } } catch {}

if (-not $hasNode -or -not $hasNpm) {
  Write-Host "Node.js 20.19+ / npm not found. Attempting automatic install via winget..." -ForegroundColor Yellow
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if (-not $winget) {
    Write-Host ""
    Write-Host "winget is not available on this computer." -ForegroundColor Red
    Write-Host "Please download and install Node.js LTS from: https://nodejs.org/en/download" -ForegroundColor White
    Write-Host "Then reopen PowerShell and run: .\setup.ps1" -ForegroundColor White
    exit 1
  }

  winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Automatic install failed. Please install Node.js LTS from https://nodejs.org/en/download and rerun .\setup.ps1" -ForegroundColor Red
    exit 1
  }

  Refresh-Path
  if (-not (Get-NodeOk)) {
    Write-Host "Node.js installed! Please close and reopen PowerShell, then run: .\setup.ps1" -ForegroundColor Yellow
    exit 0
  }
}

Write-Host "Node version: $(node -v)" -ForegroundColor Green
Write-Host "npm version:  $(npm -v)" -ForegroundColor Green
Write-Host ""

Write-Host "Installing dependencies with npm install..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) {
  Write-Host "npm install failed. Check your internet connection and try again." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "Starting interactive Cloudflare Pages setup..." -ForegroundColor Cyan
node scripts/setup.mjs
