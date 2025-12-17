# 异常转移机制详解

本文档详细说明 Claude Relay Service 中上游 API 错误到下游客户端的异常转移流程。

## 目录

- [概述](#概述)
- [异常转移流程](#异常转移流程)
- [核心组件](#核心组件)
- [错误类型处理](#错误类型处理)
- [重试与账户切换机制](#重试与账户切换机制)
- [速率限制智能处理](#速率限制智能处理)
- [代码示例](#代码示例)
- [最佳实践](#最佳实践)

## 概述

异常转移是指将上游 API（Claude、Gemini、OpenAI 等）返回的错误信息转换、处理并传递给下游客户端的过程。该系统设计了智能的错误处理机制，包括：

- **错误解析与标准化**：将各平台的错误统一为内部 `RelayError` 类型
- **智能重试**：根据错误类型决定是否重试以及如何重试
- **账户切换**：自动切换到其他可用账户以提高成功率
- **冷却管理**：对失败的账户实施冷却期，避免反复失败
- **Retry-After 支持**：优先使用上游 API 指定的重试时间

## 异常转移流程

```
┌─────────────────┐
│   客户端请求     │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────┐
│  路由层 (routes/claude.rs)   │
│  - 选择账户                  │
│  - 提取客户端头信息          │
└────────┬───────────────────┘
         │
         ▼
┌─────────────────────────────┐
│  Relay 层 (relay-claude)     │
│  - 构建上游请求              │
│  - 发送到上游 API            │
└────────┬───────────────────┘
         │
         ▼
┌─────────────────────────────┐
│      上游 API 响应           │
│  - HTTP 状态码               │
│  - 响应 Body                 │
│  - Retry-After 头（可选）    │
└────────┬───────────────────┘
         │
         ▼
    ┌────┴────┐
    │ 成功？   │
    └────┬────┘
         │
    ┌────┴────────────┐
    │                 │
   YES               NO
    │                 │
    │                 ▼
    │    ┌──────────────────────────┐
    │    │ 错误解析                  │
    │    │ (read_error_response_body)│
    │    │ - 提取状态码              │
    │    │ - 读取响应 Body           │
    │    │ - 提取 Retry-After 头     │
    │    └──────────┬───────────────┘
    │               │
    │               ▼
    │    ┌──────────────────────────┐
    │    │ 转换为 RelayError         │
    │    │ (from_response_with_      │
    │    │  retry_after)             │
    │    │ - 解析 Retry-After        │
    │    │ - 识别错误类型            │
    │    └──────────┬───────────────┘
    │               │
    │               ▼
    │    ┌──────────────────────────┐
    │    │ 错误处理决策              │
    │    │ (handle_relay_error)      │
    │    └──────────┬───────────────┘
    │               │
    │          ┌────┴────┐
    │          │ 可重试？ │
    │          └────┬────┘
    │               │
    │          ┌────┴────────────┐
    │          │                 │
    │         YES               NO
    │          │                 │
    │          ▼                 │
    │    ┌──────────────┐       │
    │    │ 标记账户状态  │       │
    │    │ - 速率限制    │       │
    │    │ - 过载        │       │
    │    │ - 不可用      │       │
    │    └──────┬───────┘       │
    │           │                │
    │           ▼                │
    │    ┌──────────────┐       │
    │    │ 切换账户重试  │       │
    │    │ (最多3次)     │       │
    │    └──────┬───────┘       │
    │           │                │
    │           └────────────────┤
    │                            │
    ▼                            ▼
┌──────────────────────────────────┐
│   转换为 HTTP 响应               │
│   (AppError::into_response)       │
│   - 设置状态码                    │
│   - 格式化错误消息                │
└────────┬─────────────────────────┘
         │
         ▼
┌─────────────────┐
│  返回客户端      │
└─────────────────┘
```

## 核心组件

### 1. 错误解析层 (`relay-core/src/error.rs`)

**职责**：将 HTTP 响应转换为统一的内部错误类型

**关键函数**：

```rust
// 读取错误响应并提取 Retry-After 头
pub async fn read_error_response_body(
    response: reqwest::Response
) -> (u16, String, Option<String>)

// 根据状态码和响应内容创建 RelayError
pub fn from_response_with_retry_after(
    status: u16,
    body: &str,
    retry_after_header: Option<&str>,
    default_retry_after: u64,
) -> Self
```

**处理逻辑**：

1. 从响应中提取 `Retry-After` 头（在读取 body 之前）
2. 读取响应 body 并清理（处理二进制内容）
3. 根据状态码和 body 内容识别错误类型
4. 优先使用 `Retry-After` 头的值，否则使用配置的默认值

### 2. Relay 层 (`relay-claude/src/relay.rs`)

**职责**：与上游 API 交互，处理请求和响应

**关键函数**：

```rust
async fn handle_error_response(&self, response: reqwest::Response) -> RelayError {
    let (status, body, retry_after) = read_error_response_body(response).await;
    RelayError::from_response_with_retry_after(
        status,
        &body,
        retry_after.as_deref(),
        self.default_rate_limit_cooldown,
    )
}
```

**处理流程**：

1. 发送请求到上游 API
2. 检查响应状态码
3. 如果失败，调用 `handle_error_response` 解析错误
4. 将错误传播到路由层

### 3. 路由层 (`relay-server/src/routes/claude.rs`)

**职责**：协调请求处理、账户选择和重试逻辑

**关键函数**：

```rust
// 判断错误是否应该重试，并标记账户状态
fn handle_relay_error(
    error: &RelayError,
    account_id: &str,
    scheduler: &UnifiedScheduler,
) -> bool

// 处理消息请求（包含重试逻辑）
pub async fn messages(
    State(state): State<Arc<ClaudeRouteState>>,
    Extension(api_key_hash): Extension<ClientApiKeyHash>,
    headers: HeaderMap,
    Json(request): Json<MessagesRequest>,
) -> Result<Response, AppError>
```

**处理流程**：

1. 选择可用账户（排除已失败的账户）
2. 调用 Relay 层发送请求
3. 如果失败，调用 `handle_relay_error` 判断是否重试
4. 如果可重试，标记账户状态并切换到其他账户
5. 最多重试 3 次
6. 最终转换为 HTTP 响应

### 4. 调度器层 (`relay-server/src/scheduler.rs`)

**职责**：管理账户状态和冷却期

**关键函数**：

```rust
// 标记账户速率限制
pub fn mark_account_rate_limited(&self, account_id: &str, retry_after_secs: u64)

// 标记账户过载
pub fn mark_account_overloaded(&self, account_id: &str, minutes: u64)

// 标记账户不可用
pub fn mark_account_unavailable(&self, account_id: &str, reason: &str)

// 选择可用账户（排除指定账户和冷却中的账户）
pub async fn select_account_excluding(
    &self,
    platform: Platform,
    request_body: &serde_json::Value,
    excluded: &HashSet<String>,
) -> Result<Arc<dyn AccountProvider>>
```

## 错误类型处理

### RelayError 枚举定义

```rust
pub enum RelayError {
    // 速率限制（包含重试时间）
    RateLimited(u64),

    // API 过载（包含重试时间，单位：分钟）
    Overloaded { retry_after_minutes: u32 },

    // Opus 模型每周限制
    OpusWeeklyLimit,

    // 认证失败
    Unauthorized(String),

    // 组织被禁用
    OrganizationDisabled(String),

    // 余额不足
    InsufficientQuota,

    // 内容被过滤
    ContentFiltered(String),

    // 上游 API 错误
    Upstream { status: u16, message: String },

    // 网络错误
    Network(reqwest::Error),

    // 其他...
}
```

### 错误识别规则

| HTTP 状态码 | 响应 Body 特征 | RelayError 类型 | 是否重试 |
|------------|---------------|----------------|---------|
| 401 | - | `Unauthorized` | ✅ (切换账户) |
| 402 | - | `InsufficientQuota` | ✅ (切换账户) |
| 403 | "organization has been disabled" | `OrganizationDisabled` | ✅ (切换账户) |
| 403 | "content filter" / "permission_error" | `ContentFiltered` | ❌ (直接返回) |
| 429 | "weekly usage limit" + "opus" | `OpusWeeklyLimit` | ✅ (切换账户) |
| 429 | 其他 | `RateLimited` | ✅ (切换账户) |
| 529 | - | `Overloaded` | ✅ (切换账户) |
| 其他 | - | `Upstream` | ❌ (直接返回) |

### 错误处理策略

#### 可重试错误（切换账户）

这些错误表示当前账户暂时不可用，但其他账户可能可用：

```rust
match error {
    RelayError::RateLimited(retry_after) => {
        // 标记账户速率限制，设置冷却期
        scheduler.mark_account_rate_limited(account_id, *retry_after);
        true  // 返回 true 表示应该重试
    }
    RelayError::Overloaded { retry_after_minutes } => {
        // 标记账户过载
        scheduler.mark_account_overloaded(account_id, *retry_after_minutes as u64);
        true
    }
    RelayError::OpusWeeklyLimit => {
        // 标记账户不可用（Opus 每周限制）
        scheduler.mark_account_unavailable(account_id, "opus_weekly_limit");
        true
    }
    RelayError::Unauthorized(_) => {
        // 标记账户认证失败
        scheduler.mark_account_unavailable(account_id, "unauthorized");
        true
    }
    RelayError::OrganizationDisabled(_) => {
        // 标记账户组织被禁用
        scheduler.mark_account_unavailable(account_id, "organization_disabled");
        true
    }
    RelayError::InsufficientQuota => {
        // 标记账户余额不足
        scheduler.mark_account_unavailable(account_id, "insufficient_quota");
        true
    }
}
```

#### 不可重试错误（直接返回）

这些错误与账户无关，重试也不会成功：

```rust
match error {
    RelayError::ContentFiltered(_) => {
        // 内容被过滤，不应重试
        false
    }
    _ => {
        // 其他未知错误，不重试
        false
    }
}
```

## 重试与账户切换机制

### 重试流程

```rust
const MAX_RETRIES: usize = 3;

let mut excluded_accounts: HashSet<String> = HashSet::new();
let mut last_error: Option<RelayError> = None;

for attempt in 0..MAX_RETRIES {
    // 1. 选择账户（排除已失败的账户）
    let account = scheduler
        .select_account_excluding(Platform::Claude, &body_value, &excluded_accounts)
        .await?;

    // 2. 发送请求
    let result = relay.relay_with_headers(account.as_ref(), request.clone(), &client_headers).await;

    // 3. 处理结果
    match result {
        Ok(response) => {
            // 成功，返回响应
            return Ok(response);
        }
        Err(e) => {
            // 失败，判断是否应该重试
            let should_retry = handle_relay_error(&e, account.id(), &scheduler);

            if should_retry {
                // 将当前账户加入排除列表
                excluded_accounts.insert(account.id().to_string());
                last_error = Some(e);
                continue;  // 重试下一个账户
            } else {
                // 不应重试，直接返回错误
                return Err(AppError(e));
            }
        }
    }
}

// 所有重试都失败了
Err(AppError(last_error.unwrap_or(RelayError::NoAccount(Platform::Claude))))
```

### 账户选择策略

调度器在选择账户时会：

1. **过滤不可用账户**：
   - 在 `excluded` 集合中的账户（本次请求已失败）
   - 处于冷却期的账户
   - 标记为 `is_available() == false` 的账户

2. **排序策略**：
   - 优先级高的账户优先（`priority` 字段）
   - 相同优先级下，最近最少使用的账户优先（LRU）

3. **Sticky Session**：
   - 如果请求包含会话信息（如 `system` 字段），尝试使用上次使用的账户
   - 如果该账户不可用，则选择新账户

### 冷却期管理

不同错误类型有不同的冷却期：

| 错误类型 | 冷却期 | 说明 |
|---------|-------|------|
| `RateLimited` | Retry-After 头或配置值 | 速率限制冷却 |
| `Overloaded` | 5 分钟（固定） | API 过载冷却 |
| `OpusWeeklyLimit` | `unavailable_cooldown_seconds` | 默认 1 小时 |
| `Unauthorized` | `unavailable_cooldown_seconds` | 默认 1 小时 |
| `OrganizationDisabled` | `unavailable_cooldown_seconds` | 默认 1 小时 |
| `InsufficientQuota` | `unavailable_cooldown_seconds` | 默认 1 小时 |

冷却期到期后，账户会自动恢复可用状态。

## 速率限制智能处理

### Retry-After 头支持

系统优先使用上游 API 返回的 `Retry-After` 头指定的重试时间：

```rust
pub async fn read_error_response_body(response: reqwest::Response) -> (u16, String, Option<String>) {
    let status = response.status().as_u16();

    // 在消费响应之前提取 Retry-After 头
    let retry_after = response
        .headers()
        .get("retry-after")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    let body = match response.text().await {
        Ok(text) => sanitize_response_body(text),
        Err(e) => format!("[Failed to read response body: {}]", e),
    };

    (status, body, retry_after)
}
```

### 冷却时间解析

```rust
pub fn from_response_with_retry_after(
    status: u16,
    body: &str,
    retry_after_header: Option<&str>,
    default_retry_after: u64,
) -> Self {
    // 优先解析 Retry-After 头
    let retry_after = if let Some(header_value) = retry_after_header {
        // 尝试解析为整数（秒数）
        header_value.parse::<u64>().unwrap_or(default_retry_after)
    } else {
        // 使用配置的默认值
        default_retry_after
    };

    // 429 错误使用解析后的 retry_after
    match status {
        429 => RelayError::RateLimited(retry_after),
        // ...
    }
}
```

### 配置项

在 `config.toml` 中配置默认冷却时间：

```toml
[session]
rate_limit_cooldown_seconds = 60  # 默认 60 秒
```

**优先级**：`Retry-After` 头 > `rate_limit_cooldown_seconds` 配置

### 实际场景示例

**场景 1：API 返回 Retry-After 头**

```
上游响应：
  HTTP/1.1 429 Too Many Requests
  Retry-After: 120
  Content-Type: application/json

  {"error": {"message": "Rate limit exceeded"}}

处理：
  1. 提取 Retry-After: 120
  2. 创建 RelayError::RateLimited(120)
  3. 标记账户冷却 120 秒
  4. 切换到其他账户重试
```

**场景 2：API 未返回 Retry-After 头**

```
上游响应：
  HTTP/1.1 429 Too Many Requests
  Content-Type: application/json

  {"error": {"message": "Rate limit exceeded"}}

处理：
  1. Retry-After 头不存在
  2. 使用配置的 rate_limit_cooldown_seconds (60)
  3. 创建 RelayError::RateLimited(60)
  4. 标记账户冷却 60 秒
  5. 切换到其他账户重试
```

**场景 3：Retry-After 头无效**

```
上游响应：
  HTTP/1.1 429 Too Many Requests
  Retry-After: invalid-value
  Content-Type: application/json

  {"error": {"message": "Rate limit exceeded"}}

处理：
  1. 尝试解析 "invalid-value" 失败
  2. 回退到配置的 rate_limit_cooldown_seconds (60)
  3. 创建 RelayError::RateLimited(60)
  4. 标记账户冷却 60 秒
  5. 切换到其他账户重试
```

## 代码示例

### 完整的错误处理流程

```rust
// 1. 路由层接收请求
pub async fn messages(
    State(state): State<Arc<ClaudeRouteState>>,
    Extension(api_key_hash): Extension<ClientApiKeyHash>,
    headers: HeaderMap,
    Json(request): Json<MessagesRequest>,
) -> Result<Response, AppError> {
    let mut excluded_accounts = HashSet::new();
    let mut last_error = None;

    // 最多重试 3 次
    for attempt in 0..MAX_RETRIES {
        // 选择账户（排除已失败的）
        let account = state.scheduler
            .select_account_excluding(Platform::Claude, &body_value, &excluded_accounts)
            .await?;

        // 调用 Relay 层
        let result = state.relay
            .relay_with_headers(account.as_ref(), request.clone(), &client_headers)
            .await;

        match result {
            Ok(response) => return Ok(Json(response).into_response()),
            Err(e) => {
                // 判断是否应该重试
                if handle_relay_error(&e, account.id(), &state.scheduler) {
                    excluded_accounts.insert(account.id().to_string());
                    last_error = Some(e);
                    continue;
                }
                return Err(AppError(e));
            }
        }
    }

    Err(AppError(last_error.unwrap()))
}

// 2. Relay 层发送请求
async fn relay_with_headers(
    &self,
    account: &dyn AccountProvider,
    request: MessagesRequest,
    client_headers: &ClientHeaders,
) -> Result<MessagesResponse> {
    // 构建并发送请求
    let response = client.post(&api_url)
        .header("x-api-key", api_key)
        .json(&request)
        .send()
        .await?;

    // 检查响应
    if !response.status().is_success() {
        return Err(self.handle_error_response(response).await);
    }

    Ok(response.json().await?)
}

// 3. 错误解析
async fn handle_error_response(&self, response: reqwest::Response) -> RelayError {
    // 提取状态码、body 和 Retry-After 头
    let (status, body, retry_after) = read_error_response_body(response).await;

    // 转换为 RelayError
    RelayError::from_response_with_retry_after(
        status,
        &body,
        retry_after.as_deref(),
        self.default_rate_limit_cooldown,
    )
}

// 4. 错误处理决策
fn handle_relay_error(
    error: &RelayError,
    account_id: &str,
    scheduler: &UnifiedScheduler,
) -> bool {
    match error {
        RelayError::RateLimited(retry_after) => {
            scheduler.mark_account_rate_limited(account_id, *retry_after);
            true  // 应该重试
        }
        RelayError::ContentFiltered(_) => {
            false  // 不应重试
        }
        // ... 其他错误类型
    }
}

// 5. 转换为 HTTP 响应
impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match &self.0 {
            RelayError::RateLimited(retry_after) => (
                StatusCode::TOO_MANY_REQUESTS,
                format!("Rate limited, retry after {} seconds", retry_after),
            ),
            RelayError::Unauthorized(msg) => (StatusCode::UNAUTHORIZED, msg.clone()),
            // ... 其他错误类型
        };

        (status, Json(serde_json::json!({
            "error": {
                "type": "api_error",
                "message": message
            }
        }))).into_response()
    }
}
```

## 最佳实践

### 1. 配置建议

**速率限制冷却时间**：
- 开发/测试环境：可以设置较短时间（如 10 秒）快速恢复
- 生产环境：建议使用默认值 60 秒或更长
- 高并发场景：可以适当延长冷却时间，避免频繁触发限制

```toml
[session]
# 开发环境
rate_limit_cooldown_seconds = 10

# 生产环境
rate_limit_cooldown_seconds = 60

# 高并发环境
rate_limit_cooldown_seconds = 120
```

**账户不可用冷却时间**：
- 认证错误、余额不足等长期问题：建议设置较长时间（如 1 小时）
- 避免频繁重试已知失败的账户

```toml
[session]
unavailable_cooldown_seconds = 3600  # 1 小时
```

### 2. 账户配置建议

**多账户部署**：
- 至少配置 3 个以上账户，确保有足够的冗余
- 不同账户使用不同的优先级，实现主备切换

```toml
[[accounts]]
type = "claude-api"
id = "claude-primary"
priority = 100
api_key = "sk-ant-xxx"

[[accounts]]
type = "claude-api"
id = "claude-backup-1"
priority = 90
api_key = "sk-ant-yyy"

[[accounts]]
type = "claude-api"
id = "claude-backup-2"
priority = 80
api_key = "sk-ant-zzz"
```

### 3. 监控建议

**关键指标**：
- 账户切换次数：过高表示单个账户负载过大
- 重试成功率：衡量自动恢复能力
- 冷却中的账户数量：过多表示整体容量不足
- 不同错误类型的分布：识别主要问题

**日志分析**：
```bash
# 查看速率限制日志
grep "Rate limited" logs/relay.log

# 查看账户切换日志
grep "Retrying with different account" logs/relay.log

# 查看账户标记日志
grep "Account marked as" logs/relay.log
```

### 4. 故障处理

**所有账户都被限速**：
- 检查请求频率是否过高
- 考虑增加账户数量
- 调整 `rate_limit_cooldown_seconds` 为更短时间（临时措施）

**频繁认证失败**：
- 检查 API Key 是否有效
- 检查账户余额是否充足
- 检查上游 API 服务状态

**内容被过滤**：
- 这是不可重试的错误，需要修改请求内容
- 客户端应该处理 403 Forbidden 响应

## 总结

Claude Relay Service 的异常转移机制提供了：

1. **智能错误识别**：根据状态码和响应内容精确识别错误类型
2. **灵活的重试策略**：自动切换账户，提高请求成功率
3. **Retry-After 支持**：遵循上游 API 的速率限制要求
4. **可配置的冷却时间**：根据实际场景调整冷却策略
5. **完善的日志记录**：便于问题排查和性能优化

通过合理配置账户数量、冷却时间和监控告警，可以构建高可用的 AI API 中继服务。
