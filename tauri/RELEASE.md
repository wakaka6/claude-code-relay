# Tauri 应用发布指南

本文档说明如何发布 Claude Code Relay 桌面应用。

## 版本策略

桌面应用使用独立的版本标签系统，与服务器版本分开：

- **服务器版本标签**: `v1.0.0`, `v1.1.0` 等
- **Tauri 应用标签**: `tauri-v0.1.0`, `tauri-v0.2.0` 等

这样可以让桌面应用和服务器独立演进，互不影响。

## 发布流程

### 1. 更新版本号

在发布前需要更新以下文件中的版本号：

#### `tauri/package.json`
```json
{
  "version": "0.2.0"
}
```

#### `tauri/src-tauri/Cargo.toml`
```toml
[package]
version = "0.2.0"
```

#### `tauri/src-tauri/tauri.conf.json`
```json
{
  "package": {
    "version": "0.2.0"
  }
}
```

### 2. 更新 CHANGELOG

在 `tauri/CHANGELOG.md` 中将 `[Unreleased]` 部分移动到新版本下：

```markdown
## [0.2.0] - 2025-12-07

### Added
- 新功能...

### Changed
- 变更...

### Fixed
- 修复...
```

### 3. 提交更改

```bash
cd tauri
git add package.json src-tauri/Cargo.toml src-tauri/tauri.conf.json CHANGELOG.md
git commit -m "chore(tauri): bump version to 0.2.0"
git push origin add-tauri  # 或你的分支名
```

### 4. 创建并推送标签

```bash
# 创建标签（注意前缀是 tauri-v）
git tag tauri-v0.2.0 -m "Tauri App v0.2.0"

# 推送标签到远程仓库
git push origin tauri-v0.2.0
```

### 5. 自动构建

推送标签后，GitHub Actions 会自动触发构建流程（`.github/workflows/release-tauri.yml`）：

1. **多平台构建** (并行执行)
   - Windows x64 (.msi, .exe)
   - macOS Intel x64 (.dmg)
   - macOS Apple Silicon arm64 (.dmg)
   - Linux x64 (.deb, .AppImage)
   - Linux arm64 (.deb, .AppImage)

2. **构建步骤**
   - 构建 `cc-relay-server` 后端服务
   - 复制二进制文件到 Tauri binaries 目录
   - 安装前端依赖
   - 构建 Tauri 应用
   - 打包安装程序

3. **创建 GitHub Release**
   - 自动上传所有平台的安装包
   - 生成 SHA256 校验和文件
   - 附带版本说明和下载链接

### 6. 验证发布

访问 GitHub Release 页面验证：
- https://github.com/wakaka6/claude-code-relay/releases

检查项：
- [ ] 所有平台的安装包都已上传
- [ ] 校验和文件 `checksums-sha256.txt` 存在
- [ ] Release 说明完整清晰
- [ ] 下载链接可用

## 构建目标说明

### Windows

| 文件格式 | 说明 | 推荐 |
|---------|------|------|
| `.msi` | Windows Installer 包，支持静默安装 | ✅ 推荐 |
| `.exe` | NSIS 安装程序，体积较小 | 可选 |

### macOS

| 文件格式 | 架构 | 说明 |
|---------|------|------|
| `.dmg` | x64 | Intel 芯片 Mac |
| `.dmg` | arm64 | Apple Silicon (M1/M2/M3) Mac |

> 注意：macOS 安装包需要签名才能避免 Gatekeeper 警告。需要配置以下 Secrets：
> - `APPLE_CERTIFICATE` (可选)
> - `APPLE_CERTIFICATE_PASSWORD` (可选)
> - `APPLE_ID` (可选)
> - `APPLE_PASSWORD` (可选)

### Linux

| 文件格式 | 说明 | 推荐 |
|---------|------|------|
| `.deb` | Debian/Ubuntu 包，可用 apt 安装 | ✅ 推荐 |
| `.AppImage` | 通用格式，无需安装直接运行 | ✅ 推荐 |

支持架构：
- `x86_64` (amd64)
- `aarch64` (arm64)

## Tauri Updater（自动更新）

如果需要启用应用内自动更新功能，需要配置：

### 1. 生成密钥对

```bash
# 安装 Tauri CLI
npm install -g @tauri-apps/cli

# 生成密钥对
tauri signer generate -w ~/.tauri/myapp.key
```

这会生成：
- 私钥：用于签名更新包（保密！）
- 公钥：嵌入应用中用于验证签名

### 2. 配置 GitHub Secrets

在仓库设置中添加：
- `TAURI_PRIVATE_KEY`: 私钥内容
- `TAURI_KEY_PASSWORD`: 密钥密码（如果设置了）

### 3. 更新 tauri.conf.json

```json
{
  "tauri": {
    "updater": {
      "active": true,
      "endpoints": [
        "https://github.com/wakaka6/claude-code-relay/releases/latest/download/latest.json"
      ],
      "dialog": true,
      "pubkey": "你的公钥内容"
    }
  }
}
```

## 本地测试构建

在推送标签前，建议先本地测试构建：

```bash
# 进入 tauri 目录
cd tauri

# 安装依赖
npm install

# 准备构建（自动构建 cc-relay-server）
npm run tauri:build

# 或手动准备
bash scripts/prepare-build.sh  # macOS/Linux
# 或
powershell scripts/prepare-build.ps1  # Windows

# 构建 Tauri 应用
npm run tauri build
```

构建产物位置：
- Windows: `tauri/src-tauri/target/release/bundle/msi/` 和 `nsis/`
- macOS: `tauri/src-tauri/target/release/bundle/dmg/` 和 `macos/`
- Linux: `tauri/src-tauri/target/release/bundle/deb/` 和 `appimage/`

## 故障排查

### 构建失败

1. **cc-relay-server 构建失败**
   - 检查 Cargo.toml 依赖是否正确
   - 查看构建日志中的错误信息

2. **前端构建失败**
   - 确保 `package.json` 依赖完整
   - 运行 `npm install` 更新依赖

3. **Tauri 打包失败**
   - 检查 `tauri.conf.json` 配置
   - 确保外部二进制文件路径正确

### ARM64 Linux 构建问题

ARM64 Linux 使用 `cross` 交叉编译，可能遇到：

- 依赖缺失：确保 Docker 已安装
- 编译超时：增加 GitHub Actions 超时时间

### macOS 签名问题

未签名的 macOS 应用会被 Gatekeeper 阻止，用户需要：

1. 右键点击应用 → 选择"打开"
2. 在弹出对话框中点击"打开"

要避免此问题，需要申请 Apple Developer 账户并配置代码签名。

## 版本号规范

遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)：

```
主版本号.次版本号.修订号

例如：0.2.1
- 0: 主版本号（重大架构变更）
- 2: 次版本号（新增功能）
- 1: 修订号（bug 修复）
```

**预发布版本**（可选）：
```bash
git tag tauri-v0.2.0-beta.1
git tag tauri-v0.2.0-rc.1
```

## 发布清单

在发布新版本前，请确认：

- [ ] 版本号已更新（package.json, Cargo.toml, tauri.conf.json）
- [ ] CHANGELOG.md 已更新
- [ ] 本地测试构建成功
- [ ] 所有测试通过
- [ ] 代码已合并到主分支（如果需要）
- [ ] 已创建并推送版本标签
- [ ] GitHub Actions 构建成功
- [ ] Release 页面检查完毕
- [ ] 下载并测试至少一个平台的安装包

## 回滚发布

如果发现严重问题需要回滚：

1. 在 GitHub Release 页面标记为 "Draft" 或删除
2. 删除远程标签：
   ```bash
   git push origin :refs/tags/tauri-v0.2.0
   ```
3. 删除本地标签：
   ```bash
   git tag -d tauri-v0.2.0
   ```
4. 修复问题后重新发布

## 参考资源

- [Tauri 官方文档](https://tauri.app/v1/guides/)
- [Tauri GitHub Actions](https://github.com/tauri-apps/tauri-action)
- [语义化版本规范](https://semver.org/lang/zh-CN/)
- [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)
