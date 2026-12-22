use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tracing::{debug, error, info, warn};
use url::Url;

pub const GITHUB_RELEASES_LATEST_URL: &str =
    "https://api.github.com/repos/Th3Gold3nRainbow/OctoHeft/releases/latest";

const ALLOWED_RELEASE_DOWNLOAD_PREFIX: &str =
    "https://github.com/Th3Gold3nRainbow/OctoHeft/releases/download/";

const ALLOWED_REDIRECT_HOSTS: [&str; 3] = [
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub latest_version: String,
    pub release_notes: Option<String>,
    pub download_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProgressPayload {
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: f64,
    pub status: String, // "downloading" | "ready" | "error"
    pub error_message: Option<String>,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
struct GithubReleaseAsset {
    name: String,
    browser_download_url: String,
    size: Option<u64>,
    #[serde(default)]
    digest: Option<String>,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
struct GithubRelease {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    assets: Vec<GithubReleaseAsset>,
}

#[derive(Debug, Clone)]
struct VerifiedUpdateArtifact {
    asset_name: String,
    download_url: String,
    expected_sha256: Option<String>,
    sums_asset_url: Option<String>,
}

struct UpdateCache {
    last_checked: Instant,
    cached_info: UpdateInfo,
    verified_artifact: Option<VerifiedUpdateArtifact>,
}

static UPDATE_CACHE: parking_lot::Mutex<Option<UpdateCache>> = parking_lot::Mutex::new(None);
static LAST_VERIFIED_SHA256: parking_lot::Mutex<Option<String>> = parking_lot::Mutex::new(None);
const CACHE_TTL: Duration = Duration::from_secs(15 * 60); // 15 minutes cache

/// Validates that an update download URL strictly uses HTTPS and points to an
/// official OctoHeft GitHub Releases download asset.
pub fn validate_release_download_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    let parsed = Url::parse(trimmed).map_err(|e| format!("Invalid update URL: {}", e))?;
    if parsed.scheme() != "https" {
        return Err("Update URL must use HTTPS".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Update URL must not contain embedded credentials".to_string());
    }
    if parsed.host_str().map(|h| h.eq_ignore_ascii_case("github.com")) != Some(true) {
        return Err("Update URL host is not allowed".to_string());
    }
    if !parsed.as_str().starts_with(ALLOWED_RELEASE_DOWNLOAD_PREFIX) {
        return Err("Update URL is outside the official OctoHeft releases path".to_string());
    }
    if parsed.path().split('/').any(|seg| seg == "..") {
        return Err("Update URL contains invalid path traversal".to_string());
    }
    Ok(parsed)
}

/// Validates that any redirect hop or final download response stays on HTTPS
/// and an allowlisted GitHub asset host.
pub fn validate_redirect_url(target: &Url) -> Result<(), String> {
    if target.scheme() != "https" {
        return Err(format!(
            "Blocked non-HTTPS update redirect scheme '{}'",
            target.scheme()
        ));
    }
    if !target.username().is_empty() || target.password().is_some() {
        return Err("Blocked update redirect containing credentials".to_string());
    }
    let host = target
        .host_str()
        .ok_or_else(|| "Blocked update redirect with missing host".to_string())?;
    let allowed = ALLOWED_REDIRECT_HOSTS
        .iter()
        .any(|h| host.eq_ignore_ascii_case(h));
    if !allowed {
        return Err(format!("Blocked update redirect to untrusted host '{}'", host));
    }
    Ok(())
}

/// Parses a GitHub Releases API asset `digest` field (e.g. `"sha256:<64 hex>"`) or bare 64-hex hash.
pub fn parse_github_sha256_digest(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let hex_part = if let Some(rest) = trimmed
        .strip_prefix("sha256:")
        .or_else(|| trimmed.strip_prefix("SHA256:"))
    {
        rest.trim()
    } else {
        trimmed
    };
    if hex_part.len() == 64 && hex_part.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(hex_part.to_ascii_lowercase())
    } else {
        None
    }
}

/// Extracts the SHA-256 digest matching `asset_name` from a standard `SHA256SUMS` document.
pub fn parse_sha256sums_for_asset(contents: &str, asset_name: &str) -> Option<String> {
    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let Some(hash) = parts.next() else {
            continue;
        };
        let Some(name) = parts.next() else {
            continue;
        };
        let clean_name = name.trim_start_matches('*');
        if clean_name.eq_ignore_ascii_case(asset_name)
            && hash.len() == 64
            && hash.chars().all(|c| c.is_ascii_hexdigit())
        {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

fn build_restricted_update_client() -> Result<reqwest::Client, String> {
    let policy = reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() >= 5 {
            return attempt.error("Too many HTTP redirects while downloading update");
        }
        match validate_redirect_url(attempt.url()) {
            Ok(()) => attempt.follow(),
            Err(reason) => attempt.error(reason),
        }
    });

    reqwest::Client::builder()
        .user_agent(format!("OctoHeft-App/{}", env!("CARGO_PKG_VERSION")))
        .redirect(policy)
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))
}

fn compute_file_sha256(path: &Path) -> Result<String, String> {
    use std::io::Read;
    let mut file = std::fs::File::open(path)
        .map_err(|e| format!("Failed opening update binary for hashing: {}", e))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("Failed reading update binary for hashing: {}", e))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

/// Verifies the Windows Authenticode signature of an update installer binary
/// directly via Win32 `WinVerifyTrust` (`WINTRUST_ACTION_GENERIC_VERIFY_V2`).
/// Fails closed if the binary is unsigned, tampered with, or untrusted.
pub fn verify_authenticode_signature(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
        use windows_sys::Win32::Security::WinTrust::{
            WinVerifyTrust, WINTRUST_ACTION_GENERIC_VERIFY_V2, WINTRUST_DATA, WINTRUST_DATA_0,
            WINTRUST_FILE_INFO, WTD_CHOICE_FILE, WTD_REVOKE_WHOLECHAIN, WTD_STATEACTION_CLOSE,
            WTD_STATEACTION_VERIFY, WTD_UI_NONE,
        };

        if !path.is_file() {
            return Err("Update binary does not exist for Authenticode verification".to_string());
        }

        let wide_path: Vec<u16> = path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        let mut file_info = WINTRUST_FILE_INFO {
            cbStruct: std::mem::size_of::<WINTRUST_FILE_INFO>() as u32,
            pcwszFilePath: wide_path.as_ptr(),
            hFile: std::ptr::null_mut(),
            pgKnownSubject: std::ptr::null_mut(),
        };

        let mut wintrust_data = WINTRUST_DATA {
            cbStruct: std::mem::size_of::<WINTRUST_DATA>() as u32,
            pPolicyCallbackData: std::ptr::null_mut(),
            pSIPClientData: std::ptr::null_mut(),
            dwUIChoice: WTD_UI_NONE,
            fdwRevocationChecks: WTD_REVOKE_WHOLECHAIN,
            dwUnionChoice: WTD_CHOICE_FILE,
            Anonymous: WINTRUST_DATA_0 {
                pFile: &mut file_info,
            },
            dwStateAction: WTD_STATEACTION_VERIFY,
            hWVTStateData: std::ptr::null_mut(),
            pwszURLReference: std::ptr::null_mut(),
            dwProvFlags: 0,
            dwUIContext: 0,
            pSignatureSettings: std::ptr::null_mut(),
        };

        let mut action_guid = WINTRUST_ACTION_GENERIC_VERIFY_V2;
        let status = unsafe {
            WinVerifyTrust(
                INVALID_HANDLE_VALUE,
                &mut action_guid,
                (&mut wintrust_data as *mut WINTRUST_DATA).cast(),
            )
        };

        // Always close WVT state data to prevent WinTrust handle leaks
        wintrust_data.dwStateAction = WTD_STATEACTION_CLOSE;
        unsafe {
            WinVerifyTrust(
                INVALID_HANDLE_VALUE,
                &mut action_guid,
                (&mut wintrust_data as *mut WINTRUST_DATA).cast(),
            );
        }

        if status == 0 {
            return Ok(());
        }

        let code_u32 = status as u32;
        let detail = match code_u32 {
            0x800B_0100 => "binary is not Authenticode-signed (TRUST_E_NOSIGNATURE)",
            0x800B_0111 => "signature explicitly distrusted (TRUST_E_EXPLICIT_DISTRUST)",
            0x800B_0004 => "subject is not trusted (TRUST_E_SUBJECT_NOT_TRUSTED)",
            0x8009_6010 => "binary content was modified after signing (TRUST_E_BAD_DIGEST)",
            0x800B_0109 => "certificate chain terminates in an untrusted root (CERT_E_UNTRUSTEDROOT)",
            0x800B_0101 => "signing certificate expired (CERT_E_EXPIRED)",
            _ => "Authenticode trust verification failed",
        };
        Err(format!(
            "Update rejected by Windows Authenticode verification: {} (0x{:08X})",
            detail, code_u32
        ))
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Authenticode verification is only supported on Windows".to_string())
    }
}

/// Normalizes tags like "v3", "v3.0", "v3.0.0", "3.0.0+build", "v3.0-rc.1"
/// into a canonical SemVer `Version` so numeric precedence works consistently.
pub fn parse_normalized_semver(v: &str) -> Option<semver::Version> {
    let trimmed = v.trim().trim_start_matches(|c| c == 'v' || c == 'V').trim();
    if trimmed.is_empty() {
        return None;
    }

    // SemVer 2.0.0: build metadata (+...) does not affect version precedence
    let without_build = trimmed.split('+').next()?.trim();
    if without_build.is_empty() {
        return None;
    }

    let (core_part, pre_part) = match without_build.split_once('-') {
        Some((core, pre)) => (core.trim(), Some(pre.trim()).filter(|s| !s.is_empty())),
        None => (without_build, None),
    };

    let segs: Vec<&str> = core_part.split('.').collect();
    if segs.is_empty() || segs.len() > 3 {
        return None;
    }

    let major = segs[0].parse::<u64>().ok()?;
    let minor = if segs.len() >= 2 {
        segs[1].parse::<u64>().ok()?
    } else {
        0
    };
    let patch = if segs.len() >= 3 {
        segs[2].parse::<u64>().ok()?
    } else {
        0
    };

    let canonical = match pre_part {
        Some(pre) => format!("{}.{}.{}-{}", major, minor, patch, pre),
        None => format!("{}.{}.{}", major, minor, patch),
    };

    semver::Version::parse(&canonical).ok().or_else(|| {
        // Fallback if prerelease has non-standard characters: compare numeric core only
        semver::Version::parse(&format!("{}.{}.{}", major, minor, patch)).ok()
    })
}

/// Parses a version string like "v3", "v3.0", "v0.1.2", "0.1.2-alpha" into (major, minor, patch)
pub fn parse_version_tuple(v: &str) -> Option<(u64, u64, u64)> {
    let ver = parse_normalized_semver(v)?;
    Some((ver.major, ver.minor, ver.patch))
}

/// Strict SemVer comparison between `remote` and `current`.
pub fn compare_semver(remote: &str, current: &str) -> Option<std::cmp::Ordering> {
    let r = parse_normalized_semver(remote)?;
    let c = parse_normalized_semver(current)?;
    Some(r.cmp(&c))
}

/// Returns true ONLY if `latest` is strictly greater than `current` (remote > current).
/// Equal versions (e.g. "v3", "v3.0", "v3.0.0" vs "3.0.0") and older versions always return false.
pub fn is_version_newer(latest: &str, current: &str) -> bool {
    matches!(compare_semver(latest, current), Some(std::cmp::Ordering::Greater))
}

/// Checks the GitHub Releases API for new releases.
/// Handles network and parsing errors silently without throwing intrusive errors.
pub async fn check_update(force: bool) -> Result<UpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();

    if !force {
        let lock = UPDATE_CACHE.lock();
        if let Some(ref cache) = *lock {
            if cache.last_checked.elapsed() < CACHE_TTL {
                return Ok(cache.cached_info.clone());
            }
        }
    }

    // Optional environment simulation for testing/QA
    if let Ok(sim_tag) = std::env::var("OCTOHEFT_SIMULATE_UPDATE") {
        let trimmed = sim_tag.trim();
        if !trimmed.is_empty() {
            let newer = is_version_newer(trimmed, &current_version);
            let sim_info = UpdateInfo {
                available: newer,
                current_version: current_version.clone(),
                latest_version: trimmed.trim_start_matches(|c| c == 'v' || c == 'V').to_string(),
                release_notes: Some("Simulated release notes for in-app updater testing.".to_string()),
                download_url: Some("https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest".to_string()),
            };
            return Ok(sim_info);
        }
    }

    let client = match reqwest::Client::builder()
        .user_agent(format!("OctoHeft-App/{}", current_version))
        .timeout(Duration::from_secs(10))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            warn!("Failed to build reqwest client for update check: {}", e);
            return Ok(UpdateInfo {
                available: false,
                current_version: current_version.clone(),
                latest_version: current_version,
                release_notes: None,
                download_url: None,
            });
        }
    };

    let resp = match client.get(GITHUB_RELEASES_LATEST_URL).send().await {
        Ok(r) => r,
        Err(e) => {
            debug!("Update check network unreachable: {}", e);
            return Ok(UpdateInfo {
                available: false,
                current_version: current_version.clone(),
                latest_version: current_version,
                release_notes: None,
                download_url: None,
            });
        }
    };

    if !resp.status().is_success() {
        debug!("Update check returned HTTP status: {}", resp.status());
        return Ok(UpdateInfo {
            available: false,
            current_version: current_version.clone(),
            latest_version: current_version,
            release_notes: None,
            download_url: None,
        });
    }

    let release = match resp.json::<GithubRelease>().await {
        Ok(rel) => rel,
        Err(e) => {
            debug!("Failed to deserialize GitHub release JSON: {}", e);
            return Ok(UpdateInfo {
                available: false,
                current_version: current_version.clone(),
                latest_version: current_version,
                release_notes: None,
                download_url: None,
            });
        }
    };

    let available = if release.draft || release.prerelease {
        false
    } else {
        is_version_newer(&release.tag_name, &current_version)
    };
    let latest_clean = release
        .tag_name
        .trim()
        .trim_start_matches(|c| c == 'v' || c == 'V')
        .to_string();

    let selected_asset = release
        .assets
        .iter()
        .find(|a| {
            let lower = a.name.to_ascii_lowercase();
            lower.ends_with(".exe")
                && (lower.contains("setup") || lower.contains("installer") || lower.contains("x64"))
        })
        .or_else(|| {
            release
                .assets
                .iter()
                .find(|a| a.name.to_ascii_lowercase().ends_with(".exe"))
        });

    let verified_artifact = selected_asset.and_then(|asset| {
        if validate_release_download_url(&asset.browser_download_url).is_err() {
            warn!(
                url = %asset.browser_download_url,
                "Ignoring GitHub release asset outside allowed download prefix"
            );
            return None;
        }
        let expected_sha256 = asset
            .digest
            .as_deref()
            .and_then(parse_github_sha256_digest);
        let sums_asset_url = release
            .assets
            .iter()
            .find(|a| {
                let lower = a.name.to_ascii_lowercase();
                lower == "sha256sums"
                    || lower == "sha256sums.txt"
                    || lower == "sha2-256sums"
                    || lower == format!("{}.sha256", asset.name.to_ascii_lowercase())
            })
            .filter(|a| validate_release_download_url(&a.browser_download_url).is_ok())
            .map(|a| a.browser_download_url.clone());

        Some(VerifiedUpdateArtifact {
            asset_name: asset.name.clone(),
            download_url: asset.browser_download_url.clone(),
            expected_sha256,
            sums_asset_url,
        })
    });

    let download_url = verified_artifact.as_ref().map(|a| a.download_url.clone());

    let info = UpdateInfo {
        available,
        current_version,
        latest_version: latest_clean,
        release_notes: release.body,
        download_url,
    };

    let mut lock = UPDATE_CACHE.lock();
    *lock = Some(UpdateCache {
        last_checked: Instant::now(),
        cached_info: info.clone(),
        verified_artifact,
    });

    Ok(info)
}

async fn resolve_expected_sha256(
    client: &reqwest::Client,
    artifact: &VerifiedUpdateArtifact,
) -> Result<String, String> {
    if let Some(ref digest) = artifact.expected_sha256 {
        return Ok(digest.clone());
    }

    if let Some(ref sums_url) = artifact.sums_asset_url {
        validate_release_download_url(sums_url)?;
        let resp = client
            .get(sums_url)
            .send()
            .await
            .map_err(|e| format!("Failed fetching release SHA256SUMS: {}", e))?;
        validate_redirect_url(resp.url())?;
        if !resp.status().is_success() {
            return Err(format!(
                "Failed fetching release SHA256SUMS (HTTP {})",
                resp.status()
            ));
        }
        let body = resp
            .text()
            .await
            .map_err(|e| format!("Failed reading release SHA256SUMS: {}", e))?;
        if let Some(found) = parse_sha256sums_for_asset(&body, &artifact.asset_name) {
            return Ok(found);
        }
    }

    Err(
        "Update aborted: no valid SHA-256 checksum (GitHub asset digest or SHA256SUMS) is available for this release."
            .to_string(),
    )
}

fn emit_update_error(app: &AppHandle, downloaded_bytes: u64, total_bytes: Option<u64>, err_msg: &str) {
    let _ = app.emit(
        "update://progress",
        &UpdateProgressPayload {
            downloaded_bytes,
            total_bytes,
            percent: 0.0,
            status: "error".to_string(),
            error_message: Some(err_msg.to_string()),
        },
    );
}

/// Streams the verified GitHub Releases installer binary to `%TEMP%\OctoHeft_Update.exe`,
/// verifies its SHA-256 digest and Windows Authenticode signature (fail-closed),
/// emits progress events (`update://progress`), launches the installer,
/// and terminates the application cleanly.
/// Never accepts an arbitrary URL from the frontend IPC surface.
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    use futures_util::StreamExt;
    use tokio::io::AsyncWriteExt;

    let cached_artifact = {
        let lock = UPDATE_CACHE.lock();
        lock.as_ref().and_then(|c| c.verified_artifact.clone())
    };

    let artifact = match cached_artifact {
        Some(a) => a,
        None => {
            check_update(true).await?;
            let lock = UPDATE_CACHE.lock();
            lock.as_ref()
                .and_then(|c| c.verified_artifact.clone())
                .ok_or_else(|| {
                    let msg = "No verified OctoHeft GitHub Release installer is available.".to_string();
                    emit_update_error(&app, 0, None, &msg);
                    msg
                })?
        }
    };

    if let Err(err_msg) = validate_release_download_url(&artifact.download_url) {
        emit_update_error(&app, 0, None, &err_msg);
        return Err(err_msg);
    }

    let client = build_restricted_update_client().map_err(|err_msg| {
        emit_update_error(&app, 0, None, &err_msg);
        err_msg
    })?;

    // Fail-closed: require a valid 64-hex SHA-256 digest BEFORE downloading the installer binary
    let expected_sha256 = resolve_expected_sha256(&client, &artifact)
        .await
        .map_err(|err_msg| {
            error!("{}", err_msg);
            emit_update_error(&app, 0, None, &err_msg);
            err_msg
        })?;

    info!(
        url = %artifact.download_url,
        asset = %artifact.asset_name,
        "Starting verified in-app update download"
    );

    let response = client
        .get(&artifact.download_url)
        .send()
        .await
        .map_err(|e| {
            let err_msg = format!("Network request failed: {}", e);
            emit_update_error(&app, 0, None, &err_msg);
            err_msg
        })?;

    if let Err(err_msg) = validate_redirect_url(response.url()) {
        emit_update_error(&app, 0, None, &err_msg);
        return Err(err_msg);
    }

    if !response.status().is_success() {
        let err_msg = format!("Download failed with HTTP status: {}", response.status());
        emit_update_error(&app, 0, None, &err_msg);
        return Err(err_msg);
    }

    let total_bytes = response.content_length();
    let temp_file_path = std::env::temp_dir().join("OctoHeft_Update.exe");

    let mut file = tokio::fs::File::create(&temp_file_path)
        .await
        .map_err(|e| {
            let err_msg = format!("Failed to create temporary update installer: {}", e);
            emit_update_error(&app, 0, total_bytes, &err_msg);
            err_msg
        })?;

    let mut stream = response.bytes_stream();
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut last_emit = Instant::now();

    while let Some(chunk_res) = stream.next().await {
        let chunk = match chunk_res {
            Ok(c) => c,
            Err(e) => {
                drop(file);
                let _ = std::fs::remove_file(&temp_file_path);
                let err_msg = format!("Streaming error: {}", e);
                emit_update_error(&app, downloaded, total_bytes, &err_msg);
                return Err(err_msg);
            }
        };

        if let Err(e) = file.write_all(&chunk).await {
            drop(file);
            let _ = std::fs::remove_file(&temp_file_path);
            let err_msg = format!("Disk write error: {}", e);
            emit_update_error(&app, downloaded, total_bytes, &err_msg);
            return Err(err_msg);
        }

        hasher.update(&chunk);
        downloaded += chunk.len() as u64;

        if last_emit.elapsed() >= Duration::from_millis(100) {
            let percent = total_bytes
                .map(|tot| if tot > 0 { (downloaded as f64 / tot as f64) * 100.0 } else { 0.0 })
                .unwrap_or(0.0);

            let _ = app.emit(
                "update://progress",
                &UpdateProgressPayload {
                    downloaded_bytes: downloaded,
                    total_bytes,
                    percent,
                    status: "downloading".to_string(),
                    error_message: None,
                },
            );
            last_emit = Instant::now();
        }
    }

    file.flush()
        .await
        .map_err(|e| format!("Failed to flush installer: {}", e))?;
    drop(file);

    // 1. Mandatory SHA-256 verification (fail-closed)
    let actual_sha256 = hex::encode(hasher.finalize());
    if !actual_sha256.eq_ignore_ascii_case(&expected_sha256) {
        let _ = std::fs::remove_file(&temp_file_path);
        let err_msg = format!(
            "Update integrity check failed (SHA-256 mismatch: expected {}, got {}). Temporary file deleted.",
            expected_sha256, actual_sha256
        );
        error!("{}", err_msg);
        emit_update_error(&app, downloaded, total_bytes, &err_msg);
        return Err(err_msg);
    }

    // 2. Mandatory Windows Authenticode signature verification (WinVerifyTrust, fail-closed)
    let verify_path = temp_file_path.clone();
    let auth_res = tokio::task::spawn_blocking(move || verify_authenticode_signature(&verify_path))
        .await
        .map_err(|e| format!("Authenticode verification task failed: {}", e))?;
    if let Err(err_msg) = auth_res {
        let _ = std::fs::remove_file(&temp_file_path);
        error!("{}", err_msg);
        emit_update_error(&app, downloaded, total_bytes, &err_msg);
        return Err(err_msg);
    }

    *LAST_VERIFIED_SHA256.lock() = Some(expected_sha256);

    info!(
        bytes = downloaded,
        sha256 = %actual_sha256,
        "Update download passed SHA-256 and Authenticode verification"
    );

    // Emit ready status
    let _ = app.emit(
        "update://progress",
        &UpdateProgressPayload {
            downloaded_bytes: downloaded,
            total_bytes,
            percent: 100.0,
            status: "ready".to_string(),
            error_message: None,
        },
    );

    // Allow frontend to render ready confirmation
    tokio::time::sleep(Duration::from_millis(1500)).await;

    #[cfg(target_os = "windows")]
    {
        match std::process::Command::new(&temp_file_path).spawn() {
            Ok(_) => {
                info!("Verified installer spawned successfully, terminating application for clean update");
                tokio::time::sleep(Duration::from_millis(400)).await;
                app.exit(0);
                Ok(())
            }
            Err(e) => {
                let err_msg = format!("Failed to launch update installer: {}", e);
                error!("{}", err_msg);
                emit_update_error(&app, downloaded, total_bytes, &err_msg);
                Err(err_msg)
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(())
    }
}

/// Spawns the downloaded installer manually if needed, strictly re-verifying
/// both SHA-256 digest and Windows Authenticode signature before execution.
pub fn launch_update(app: AppHandle) -> Result<(), String> {
    let temp_file_path = std::env::temp_dir().join("OctoHeft_Update.exe");
    if !temp_file_path.exists() {
        return Err("Update installer binary not found".to_string());
    }

    let expected_sha256 = LAST_VERIFIED_SHA256.lock().clone().ok_or_else(|| {
        let _ = std::fs::remove_file(&temp_file_path);
        "Update binary has not been verified in this session; please re-download the update."
            .to_string()
    })?;

    let actual_sha256 = compute_file_sha256(&temp_file_path)?;
    if !actual_sha256.eq_ignore_ascii_case(&expected_sha256) {
        let _ = std::fs::remove_file(&temp_file_path);
        return Err(format!(
            "Update binary SHA-256 mismatch before launch (expected {}, got {}). Temporary file deleted.",
            expected_sha256, actual_sha256
        ));
    }

    if let Err(err_msg) = verify_authenticode_signature(&temp_file_path) {
        let _ = std::fs::remove_file(&temp_file_path);
        return Err(err_msg);
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new(&temp_file_path)
            .spawn()
            .map_err(|e| format!("Failed to launch installer: {}", e))?;
        app.exit(0);
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_version_comparisons() {
        assert!(is_version_newer("v0.1.2", "0.1.1"));
        assert!(is_version_newer("0.1.2", "0.1.1"));
        assert!(is_version_newer("v0.2.0", "0.1.1"));
        assert!(is_version_newer("v1.0.0", "0.1.1"));
        assert!(!is_version_newer("v0.1.1", "0.1.1"));
        assert!(!is_version_newer("v0.1.0", "0.1.1"));
        assert!(!is_version_newer("0.1.0", "0.1.1"));
        assert!(is_version_newer("v0.1.2-alpha", "0.1.1"));

        // Anti-loop guarantees for v3 / v3.0 / v3.0.0
        assert!(!is_version_newer("v3", "3.0.0"));
        assert!(!is_version_newer("V3", "3.0.0"));
        assert!(!is_version_newer("3", "3.0.0"));
        assert!(!is_version_newer("v3.0", "3.0.0"));
        assert!(!is_version_newer("v3.0.0", "3.0.0"));
        assert!(!is_version_newer("3.0.0", "3.0.0"));
        assert!(!is_version_newer("v3.0.0+build.42", "3.0.0"));
        assert!(!is_version_newer("v3.0.0-rc.1", "3.0.0"));
        assert!(!is_version_newer("v2.0.5", "3.0.0"));

        // Strictly newer future releases
        assert!(is_version_newer("v3.0.1", "3.0.0"));
        assert!(is_version_newer("v3.1", "3.0.0"));
        assert!(is_version_newer("v3.1.0", "3.0.0"));
        assert!(is_version_newer("v4", "3.0.0"));
    }

    #[test]
    fn test_parse_version_tuple() {
        assert_eq!(parse_version_tuple("v0.1.2"), Some((0, 1, 2)));
        assert_eq!(parse_version_tuple("1.2.3"), Some((1, 2, 3)));
        assert_eq!(parse_version_tuple("v2.0.0-beta"), Some((2, 0, 0)));
        assert_eq!(parse_version_tuple("v3"), Some((3, 0, 0)));
        assert_eq!(parse_version_tuple("v3.0"), Some((3, 0, 0)));
        assert_eq!(parse_version_tuple("v3.0.0+2026"), Some((3, 0, 0)));
    }

    #[test]
    fn test_update_url_and_digest_validation() {
        assert!(validate_release_download_url(
            "https://github.com/Th3Gold3nRainbow/OctoHeft/releases/download/v3.0.1/OctoHeft_3.0.1_x64-setup.exe"
        )
        .is_ok());
        assert!(validate_release_download_url(
            "http://github.com/Th3Gold3nRainbow/OctoHeft/releases/download/v3.0.1/OctoHeft_3.0.1_x64-setup.exe"
        )
        .is_err());
        assert!(validate_release_download_url("https://evil.example/setup.exe").is_err());
        assert!(validate_release_download_url(
            "https://github.com/OtherUser/Repo/releases/download/v1.0.0/setup.exe"
        )
        .is_err());

        assert!(validate_redirect_url(
            &Url::parse("https://objects.githubusercontent.com/github-production-release-asset/foo").unwrap()
        )
        .is_ok());
        assert!(validate_redirect_url(
            &Url::parse("https://release-assets.githubusercontent.com/foo").unwrap()
        )
        .is_ok());
        assert!(validate_redirect_url(&Url::parse("https://attacker.tld/evil.exe").unwrap()).is_err());

        let valid_hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
        assert_eq!(
            parse_github_sha256_digest(&format!("sha256:{}", valid_hash.to_ascii_uppercase())),
            Some(valid_hash.to_string())
        );
        assert_eq!(parse_github_sha256_digest("sha256:short"), None);

        let sums = format!("{}  *OctoHeft_3.0.1_x64-setup.exe\n", valid_hash);
        assert_eq!(
            parse_sha256sums_for_asset(&sums, "OctoHeft_3.0.1_x64-setup.exe"),
            Some(valid_hash.to_string())
        );
    }
}
