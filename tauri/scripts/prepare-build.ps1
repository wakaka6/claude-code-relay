# 准备 Tauri 打包：构建 cc-relay-server 并复制到 binaries 目录

Write-Host "🔨 Preparing Tauri build..." -ForegroundColor Cyan

# 进入项目根目录
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location (Join-Path $scriptDir "../..")

# 1. 构建 cc-relay-server (release 模式)
Write-Host "📦 Building cc-relay-server in release mode..." -ForegroundColor Yellow
cargo build --release --bin cc-relay-server
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to build cc-relay-server" -ForegroundColor Red
    exit 1
}

# 2. 创建 binaries 目录
$binariesDir = "tauri\src-tauri\binaries"
Write-Host "📁 Creating binaries directory at $binariesDir..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path $binariesDir | Out-Null

# 3. 复制二进制文件到 binaries 目录
Write-Host "📋 Copying cc-relay-server to binaries directory..." -ForegroundColor Yellow

$sourceFile = "target\release\cc-relay-server.exe"
$targetFile = "$binariesDir\cc-relay-server-x86_64-pc-windows-msvc.exe"

if (Test-Path $sourceFile) {
    Copy-Item $sourceFile $targetFile -Force
    Write-Host "✅ Copied Windows binary" -ForegroundColor Green
} else {
    Write-Host "❌ Binary file not found: $sourceFile" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✨ Build preparation complete!" -ForegroundColor Green
Write-Host "📦 Binary files ready in: $binariesDir" -ForegroundColor Cyan
Write-Host ""
