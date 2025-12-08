#!/bin/bash
# 准备 cc-relay-server sidecar 二进制文件用于 Tauri 打包
# Tauri 要求 externalBin 必须有 -$TARGET_TRIPLE 后缀

set -e

# 获取当前的 target triple
TARGET_TRIPLE=$(rustc -vV | grep host | cut -d' ' -f2)

echo "Preparing sidecar for target: $TARGET_TRIPLE"

# 源文件和目标文件路径
SOURCE_BIN="target/release/cc-relay-server"
TARGET_BIN="target/release/cc-relay-server-$TARGET_TRIPLE"

# 检查源文件是否存在
if [ ! -f "$SOURCE_BIN" ]; then
    echo "Error: $SOURCE_BIN not found!"
    echo "Please run 'cargo build --release --bin cc-relay-server' first."
    exit 1
fi

# 复制并重命名二进制文件
echo "Copying $SOURCE_BIN to $TARGET_BIN"
cp "$SOURCE_BIN" "$TARGET_BIN"

# 设置可执行权限
chmod +x "$TARGET_BIN"

echo "✓ Sidecar prepared successfully: $TARGET_BIN"
