#!/bin/bash
# 准备 cc-relay-server sidecar 二进制文件用于 Tauri 打包
# Tauri 要求 externalBin 必须有 -$TARGET_TRIPLE 后缀

set -e

# 获取 target triple（优先使用环境变量，否则从 rustc 检测）
if [ -n "$TAURI_TARGET" ]; then
    TARGET_TRIPLE="$TAURI_TARGET"
else
    TARGET_TRIPLE=$(rustc -vV | grep host | cut -d' ' -f2)
fi

echo "Preparing sidecar for target: $TARGET_TRIPLE"

# 确定源文件路径（优先检查 target/$TARGET_TRIPLE/release，回退到 target/release）
if [ -f "../target/$TARGET_TRIPLE/release/cc-relay-server" ]; then
    SOURCE_BIN="../target/$TARGET_TRIPLE/release/cc-relay-server"
elif [ -f "../target/release/cc-relay-server" ]; then
    SOURCE_BIN="../target/release/cc-relay-server"
else
    echo "Error: cc-relay-server binary not found!"
    echo "Searched locations:"
    echo "  - ../target/$TARGET_TRIPLE/release/cc-relay-server"
    echo "  - ../target/release/cc-relay-server"
    echo "Please run 'cargo build --release --bin cc-relay-server' first."
    exit 1
fi

# 目标文件路径
TARGET_BIN="../target/release/cc-relay-server-$TARGET_TRIPLE"

# 复制并重命名二进制文件
echo "Copying $SOURCE_BIN to $TARGET_BIN"
cp "$SOURCE_BIN" "$TARGET_BIN"

# 设置可执行权限
chmod +x "$TARGET_BIN"

echo "✓ Sidecar prepared successfully: $TARGET_BIN"
