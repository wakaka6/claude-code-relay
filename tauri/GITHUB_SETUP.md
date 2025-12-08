# GitHub CI/CD 配置指南

本文档说明如何配置 GitHub Actions 以自动构建和发布 Claude Code Relay。

## 🎯 快速开始（最小配置）

**好消息：Tauri 构建无需任何配置！**

只需推送代码和 tag，GitHub Actions 会自动构建所有平台的 Tauri 应用。

### 步骤

1. **推送代码到 GitHub**
   ```bash
   git push origin add-tauri
   ```

2. **创建并推送测试 tag**
   ```bash
   git tag v0.1.0-test
   git push origin v0.1.0-test
   ```

3. **查看构建进度**
   - 访问：`https://github.com/GWnbsp/claude-code-relay/actions`
   - 等待所有 jobs 完成（约 15-30 分钟）

4. **下载产物**
   - 构建完成后访问：`https://github.com/GWnbsp/claude-code-relay/releases`
   - 查看 `v0.1.0-test` release
   - 下载并测试 Tauri 安装包

---

## 📦 构建产物说明

每次发布会生成：

### ✅ 自动构建（无需配置）
- **CLI 二进制**：Linux/macOS/Windows 多平台
- **Tauri 桌面应用**：
  - macOS: `.dmg` (Intel + Apple Silicon)
  - Windows: `.msi`
  - Linux: `.AppImage` + `.deb`

### ⚠️ 需要配置 secrets（可选）
- **Docker 镜像**：需要 `DOCKERHUB_USERNAME` 和 `DOCKERHUB_TOKEN`
- **AUR 包更新**：需要 `AUR_SSH_PRIVATE_KEY`
- **Homebrew 更新**：需要 `HOMEBREW_TAP_TOKEN`

---

## 🔧 可选：配置额外功能

如果您想启用 Docker/AUR/Homebrew 功能，请按以下步骤配置：

### 1. Docker Hub 发布

**前置条件：**
- Docker Hub 账户
- 创建 Access Token（推荐只读写权限）

**配置步骤：**
1. 访问：`https://github.com/GWnbsp/claude-code-relay/settings/secrets/actions`
2. 点击 "New repository secret"
3. 添加以下 secrets：

```
名称：DOCKERHUB_USERNAME
值：your-dockerhub-username

名称：DOCKERHUB_TOKEN
值：dckr_pat_xxxxxxxxxxxxxxxxxxxx
```

**获取 Docker Hub Token：**
1. 登录 Docker Hub
2. Account Settings → Security → New Access Token
3. 权限选择：Read, Write, Delete
4. 复制生成的 token

---

### 2. AUR 包自动更新

**前置条件：**
- AUR 账户（https://aur.archlinux.org）
- 已在 AUR 创建 `claude-code-relay` 包

**配置步骤：**
1. 生成 SSH 密钥对：
   ```bash
   ssh-keygen -t ed25519 -C "aur@archlinux.org" -f ~/.ssh/aur
   ```

2. 添加公钥到 AUR：
   - 登录 AUR → My Account → SSH Public Keys
   - 粘贴 `~/.ssh/aur.pub` 内容

3. 添加私钥到 GitHub Secrets：
   ```
   名称：AUR_SSH_PRIVATE_KEY
   值：（完整复制 ~/.ssh/aur 文件内容，包括 BEGIN/END 行）
   ```

---

### 3. Homebrew Formula 更新

**前置条件：**
- 创建 `homebrew-tap` 仓库（如 `GWnbsp/homebrew-tap`）
- 在该仓库创建 Formula 文件

**配置步骤：**
1. 创建 GitHub Personal Access Token：
   - Settings → Developer settings → Personal access tokens → Tokens (classic)
   - 生成新 token，勾选 `repo` 权限
   - 复制生成的 token

2. 添加到 GitHub Secrets：
   ```
   名称：HOMEBREW_TAP_TOKEN
   值：ghp_xxxxxxxxxxxxxxxxxxxx
   ```

3. 更新 workflow 中的仓库地址：
   - 编辑 `.github/workflows/release.yml`
   - 搜索 `wakaka6/homebrew-tap`
   - 替换为 `GWnbsp/homebrew-tap`

---

## 🧹 可选：简化 Workflow（推荐）

如果您不需要 Docker/AUR/Homebrew，可以简化 workflow：

### 方案 1：禁用不需要的 jobs

编辑 `.github/workflows/release.yml`，在不需要的 job 前添加条件：

```yaml
docker:
  if: false  # 禁用 Docker 构建
  runs-on: ubuntu-latest
  ...

update-aur:
  if: false  # 禁用 AUR 更新
  needs: release
  ...

update-homebrew:
  if: false  # 禁用 Homebrew 更新
  needs: release
  ...
```

### 方案 2：删除不需要的 jobs

直接删除 `docker`、`update-aur`、`update-homebrew` 整个 job 定义。

---

## 📊 验证配置

### 检查 Secrets 是否配置正确

1. 访问：`https://github.com/GWnbsp/claude-code-relay/settings/secrets/actions`
2. 应该看到配置的 secrets（值不可见，只显示名称）

### 测试构建

1. 推送测试 tag：
   ```bash
   git tag v0.1.0-test
   git push origin v0.1.0-test
   ```

2. 观察 Actions 运行：
   - 访问 Actions 页面
   - 点击 "Release" workflow
   - 查看每个 job 的状态

3. 预期结果：
   - ✅ `build` - 成功（CLI 构建）
   - ✅ `build-tauri` - 成功（Tauri 构建）
   - ✅ `release` - 成功（创建 Release）
   - ✅ `release-tauri` - 成功（上传 Tauri 产物）
   - ⚠️ `docker` - 可能失败（如果未配置 secrets）
   - ⚠️ `update-aur` - 可能失败（如果未配置 secrets）
   - ⚠️ `update-homebrew` - 可能失败（如果未配置 secrets）

**重要**：Docker/AUR/Homebrew jobs 失败**不影响** Tauri 产物的生成和上传。

---

## 🚀 首次发布检查清单

在创建正式版本前，请确认：

- [ ] 所有版本号已更新（见下方）
- [ ] 测试 tag 构建成功
- [ ] 下载并测试了所有平台的 Tauri 安装包
- [ ] 确认 Release 页面产物完整

### 需要更新的版本号

正式发布前，更新以下文件中的版本号：

```
Cargo.toml                          → version = "0.2.0"
tauri/package.json                  → "version": "0.2.0"
tauri/src-tauri/Cargo.toml          → version = "0.2.0"
tauri/src-tauri/tauri.conf.json     → "version": "0.2.0"
```

---

## ❓ 常见问题

### Q1: Actions 提示权限错误？
**A:** 检查仓库 Settings → Actions → General → Workflow permissions：
- 选择 "Read and write permissions"
- 勾选 "Allow GitHub Actions to create and approve pull requests"

### Q2: Release 创建失败？
**A:** 确保 tag 格式正确：
- ✅ `v0.1.0`, `v1.2.3`, `v0.1.0-beta`
- ❌ `0.1.0`, `v1.2`, `release-1.0`

### Q3: macOS 构建时间很长？
**A:** 正常现象，macOS 需要构建两个架构（x86_64 + aarch64），可能需要 20-30 分钟。

### Q4: 能否只构建某个平台？
**A:** 可以，但需要修改 workflow 的 matrix 配置，或者手动触发特定平台的构建。

---

## 📚 相关文档

- [Tauri 构建文档](https://tauri.app/v1/guides/building/)
- [GitHub Actions 文档](https://docs.github.com/en/actions)
- [本项目开发指南](./tauri/DEVELOPMENT.md)

---

## 🆘 获取帮助

遇到问题？
1. 查看 GitHub Actions 日志中的详细错误
2. 参考 [tauri/DEVELOPMENT.md](./tauri/DEVELOPMENT.md) 故障排除章节
3. 创建 GitHub Issue 描述问题
