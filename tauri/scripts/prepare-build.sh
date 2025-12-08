#!/bin/bash
# 准备 Tauri 打包：构建 cc-relay-server 并复制到 binaries 目录

set -e

echo "🔨 Preparing Tauri build..."

# 进入项目根目录
cd "$(dirname "$0")/../.."

# 1. 构建 cc-relay-server (release 模式)
echo "📦 Building cc-relay-server in release mode..."
cargo build --release --bin cc-relay-server

# 2. 创建 binaries 目录
BINARIES_DIR="tauri/src-tauri/binaries"
echo "📁 Creating binaries directory at $BINARIES_DIR..."
mkdir -p "$BINARIES_DIR"

# 3. 复制二进制文件到 binaries 目录
echo "📋 Copying cc-relay-server to binaries directory..."

# Windows
if [[ -f "target/release/cc-relay-server.exe" ]]; then
    cp "target/release/cc-relay-server.exe" "$BINARIES_DIR/cc-relay-server-x86_64-pc-windows-msvc.exe"
    echo "✅ Copied Windows binary"
fi

# Linux
if [[ -f "target/release/cc-relay-server" ]] && [[ "$OSTYPE" == "linux-gnu"* ]]; then
    cp "target/release/cc-relay-server" "$BINARIES_DIR/cc-relay-server-x86_64-unknown-linux-gnu"
    echo "✅ Copied Linux binary"
fi

# macOS
if [[ -f "target/release/cc-relay-server" ]] && [[ "$OSTYPE" == "darwin"* ]]; then
    cp "target/release/cc-relay-server" "$BINARIES_DIR/cc-relay-server-x86_64-apple-darwin"
    echo "✅ Copied macOS binary"
fi

echo ""
echo "✨ Build preparation complete!"
echo "📦 Binary files ready in: $BINARIES_DIR"
echo ""
