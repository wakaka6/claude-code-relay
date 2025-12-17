use relay_core::RelayError;

#[test]
fn test_organization_disabled_error() {
    let body = r#"{"error": {"message": "Your organization has been disabled"}}"#;
    let error = RelayError::from_response_body(403, body, None);

    match error {
        RelayError::OrganizationDisabled(_) => {}
        _ => panic!("Expected OrganizationDisabled error, got: {:?}", error),
    }
}

#[test]
fn test_overloaded_error_with_retry_duration() {
    let error = RelayError::from_response_body(529, "API overloaded", None);

    match error {
        RelayError::Overloaded { retry_after_minutes } => {
            assert_eq!(retry_after_minutes, 5);
        }
        _ => panic!("Expected Overloaded error, got: {:?}", error),
    }
}

#[test]
fn test_opus_weekly_limit_detection() {
    let body = r#"{"error": {"message": "You have exceeded your weekly usage limit for claude-3-opus"}}"#;
    let error = RelayError::from_response_body(429, body, None);

    match error {
        RelayError::OpusWeeklyLimit => {}
        _ => panic!("Expected OpusWeeklyLimit error, got: {:?}", error),
    }
}

#[test]
fn test_normal_rate_limit_with_default_cooldown() {
    let body = r#"{"error": {"message": "Rate limit exceeded"}}"#;
    let error = RelayError::from_response_body(429, body, Some(60));

    match error {
        RelayError::RateLimited(retry_after) => {
            assert_eq!(retry_after, 60);
        }
        _ => panic!("Expected RateLimited error, got: {:?}", error),
    }
}

#[test]
fn test_rate_limit_with_retry_after_header() {
    let body = r#"{"error": {"message": "Rate limit exceeded"}}"#;
    // Simulate response with Retry-After: 120 header
    let error = RelayError::from_response_with_retry_after(429, body, Some("120"), 60);

    match error {
        RelayError::RateLimited(retry_after) => {
            assert_eq!(retry_after, 120, "Should use Retry-After header value");
        }
        _ => panic!("Expected RateLimited error, got: {:?}", error),
    }
}

#[test]
fn test_rate_limit_with_invalid_retry_after_header() {
    let body = r#"{"error": {"message": "Rate limit exceeded"}}"#;
    // Invalid Retry-After header should fall back to default
    let error = RelayError::from_response_with_retry_after(429, body, Some("invalid"), 60);

    match error {
        RelayError::RateLimited(retry_after) => {
            assert_eq!(retry_after, 60, "Should fall back to default on invalid header");
        }
        _ => panic!("Expected RateLimited error, got: {:?}", error),
    }
}

#[test]
fn test_rate_limit_without_retry_after_header() {
    let body = r#"{"error": {"message": "Rate limit exceeded"}}"#;
    // No Retry-After header should use default
    let error = RelayError::from_response_with_retry_after(429, body, None, 30);

    match error {
        RelayError::RateLimited(retry_after) => {
            assert_eq!(retry_after, 30, "Should use default cooldown");
        }
        _ => panic!("Expected RateLimited error, got: {:?}", error),
    }
}

#[test]
fn test_unauthorized_error() {
    let body = r#"{"error": {"message": "Invalid API key"}}"#;
    let error = RelayError::from_response_body(401, body, None);

    match error {
        RelayError::Unauthorized(_) => {}
        _ => panic!("Expected Unauthorized error, got: {:?}", error),
    }
}

#[test]
fn test_insufficient_quota_error() {
    let error = RelayError::from_response_body(402, "Payment required", None);

    match error {
        RelayError::InsufficientQuota => {}
        _ => panic!("Expected InsufficientQuota error, got: {:?}", error),
    }
}

#[test]
fn test_insufficient_quota_json_response() {
    let error = RelayError::InsufficientQuota;
    let json = error.to_json_error();

    assert_eq!(json["type"], "error");
    assert_eq!(json["error"]["code"], "402");
    assert_eq!(json["error"]["type"], "insufficient_quota");
    assert!(json["error"]["message"]
        .as_str()
        .unwrap()
        .contains("Insufficient balance"));
}
