use crate::types::Platform;

#[derive(Debug, thiserror::Error)]
pub enum RelayError {
    #[error("OAuth error: {0}")]
    OAuth(String),

    #[error("Network error: {0}")]
    Network(#[from] reqwest::Error),

    #[error("No available account for platform {0:?}")]
    NoAccount(Platform),

    #[error("Rate limited, retry after {0}s")]
    RateLimited(u64),

    #[error("Upstream API error: {status} - {message}")]
    Upstream { status: u16, message: String },

    #[error("Invalid request: {0}")]
    InvalidRequest(String),

    #[error("Unauthorized: {0}")]
    Unauthorized(String),

    #[error("Organization disabled: {0}")]
    OrganizationDisabled(String),

    #[error("Content filtered: {0}")]
    ContentFiltered(String),

    #[error("API overloaded, retry after {retry_after_minutes} minutes")]
    Overloaded { retry_after_minutes: u32 },

    #[error("Opus weekly limit reached")]
    OpusWeeklyLimit,

    #[error("Insufficient balance. Please check your daily limit and total quota.")]
    InsufficientQuota,

    #[error("Database error: {0}")]
    Database(String),

    #[error("Config error: {0}")]
    Config(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

pub fn sanitize_response_body(text: String) -> String {
    if text
        .chars()
        .take(100)
        .any(|c| c == '\u{FFFD}' || (c.is_control() && c != '\n' && c != '\r' && c != '\t'))
    {
        format!("[Binary response - {} bytes]", text.len())
    } else {
        text
    }
}

pub async fn read_error_response_body(response: reqwest::Response) -> (u16, String, Option<String>) {
    let status = response.status().as_u16();

    // Extract Retry-After header before consuming the response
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

impl RelayError {
    pub fn from_response_body(status: u16, body: &str, default_retry_after: Option<u64>) -> Self {
        Self::from_response_with_retry_after(status, body, None, default_retry_after.unwrap_or(60))
    }

    pub fn from_response_with_retry_after(
        status: u16,
        body: &str,
        retry_after_header: Option<&str>,
        default_retry_after: u64,
    ) -> Self {
        // Try to parse Retry-After header first
        let retry_after = if let Some(header_value) = retry_after_header {
            header_value.parse::<u64>().unwrap_or(default_retry_after)
        } else {
            default_retry_after
        };

        match status {
            401 => RelayError::Unauthorized(body.to_string()),
            402 => RelayError::InsufficientQuota,
            403 if body.contains("organization has been disabled") => {
                RelayError::OrganizationDisabled(body.to_string())
            }
            403 if body.contains("content filter") || body.contains("permission_error") => {
                RelayError::ContentFiltered(body.to_string())
            }
            403 => RelayError::Unauthorized(body.to_string()),
            429 if body.contains("weekly usage limit") && body.to_lowercase().contains("opus") => {
                RelayError::OpusWeeklyLimit
            }
            429 => RelayError::RateLimited(retry_after),
            529 => RelayError::Overloaded {
                retry_after_minutes: 5,
            },
            _ => RelayError::Upstream {
                status,
                message: body.to_string(),
            },
        }
    }

    pub fn to_json_error(&self) -> serde_json::Value {
        match self {
            RelayError::InsufficientQuota => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "402",
                    "type": "insufficient_quota",
                    "message": "Insufficient balance. Please check your daily limit and total quota."
                }
            }),
            RelayError::RateLimited(retry_after) => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "429",
                    "type": "rate_limited",
                    "message": format!("Rate limited. Retry after {} seconds.", retry_after)
                }
            }),
            RelayError::Unauthorized(msg) => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "401",
                    "type": "unauthorized",
                    "message": msg
                }
            }),
            RelayError::OrganizationDisabled(msg) => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "403",
                    "type": "organization_disabled",
                    "message": msg
                }
            }),
            RelayError::ContentFiltered(msg) => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "403",
                    "type": "content_filtered",
                    "message": msg
                }
            }),
            RelayError::OpusWeeklyLimit => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "429",
                    "type": "opus_weekly_limit",
                    "message": "Opus weekly usage limit reached."
                }
            }),
            RelayError::Overloaded { retry_after_minutes } => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "529",
                    "type": "overloaded",
                    "message": format!("API overloaded. Retry after {} minutes.", retry_after_minutes)
                }
            }),
            RelayError::NoAccount(platform) => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "503",
                    "type": "no_available_account",
                    "message": format!("No available account for platform {:?}", platform)
                }
            }),
            _ => serde_json::json!({
                "type": "error",
                "error": {
                    "code": "500",
                    "type": "internal_error",
                    "message": self.to_string()
                }
            }),
        }
    }
}

pub type Result<T> = std::result::Result<T, RelayError>;

impl From<serde_json::Error> for RelayError {
    fn from(e: serde_json::Error) -> Self {
        RelayError::Internal(e.to_string())
    }
}
