// OctoHeft Manifest V3 Background Service Worker — Download Companion & Direct HTTP Link Bridge

const NATIVE_HOST_NAME = "com.octoheft.downloader";
const STORAGE_EXTENSIONS_KEY = "octoheftInterceptExtensions";

// Domains strictly excluded for Chrome Web Store compliance
const RESTRICTED_DOMAINS = [
  "youtube.com",
  "youtu.be",
  "googlevideo.com",
  "youtube-nocookie.com"
];

// In-memory direct HTTP link store indexed by tabId
const linksByTab = new Map();
const restrictedTabIds = new Set();

// Direct downloadable media/file MIME patterns for non-restricted HTTP tabs
const DIRECT_LINK_MIMES = [
  "video/",
  "audio/",
  "application/vnd.apple.mpegurl",
  "application/x-mpegurl",
  "application/dash+xml",
  "video/mp2t",
  "application/octet-stream-m3u8"
];

// File extension regex for direct HTTP link detection
const DIRECT_LINK_EXT_REGEX = /\.(mp4|mkv|webm|m3u8|mpd|ts|flv|avi|mov|mp3|aac|flac|wav|m4a)(\?|$)/i;

// Default 53 download extensions (synchronized dynamically with OctoHeft Desktop via get_settings)
const DEFAULT_INTERCEPT_EXTENSIONS = [
  "3GP", "7Z", "AAC", "ACE", "AIF", "APK", "ARJ", "ASF", "AVI", "BIN", "BZ2",
  "EXE", "GZ", "GZIP", "IMG", "ISO", "LZH", "M4A", "M4V", "MKV", "MOV", "MP3",
  "MP4", "MPA", "MPE", "MPEG", "MPG", "MSI", "MSU", "OGG", "OGV", "PDF", "PLJ", "PPS",
  "PPT", "QT", "R0*", "R1*", "RA", "RAR", "RM", "RMVB", "SEA", "SIT", "SITX",
  "TAR", "TIF", "TIFF", "WAV", "WMA", "WMV", "Z", "ZIP", "PKG"
];

let activeExactExtensions = new Set();
let activeWildcardRegexes = [];
let lastSettingsSyncAt = 0;

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

function isRestrictedDomain(url) {
  if (!isHttpUrl(url)) return false;
  try {
    const hostname = new URL(url.trim()).hostname.toLowerCase();
    return RESTRICTED_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch (_) {
    return false;
  }
}

function applyInterceptExtensions(input) {
  const rawTokens = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/[\s,;]+/)
      : [];

  const nextExact = new Set();
  const nextWildcards = [];
  const seen = new Set();

  for (const raw of rawTokens) {
    let token = String(raw || "")
      .trim()
      .replace(/^\.+/, "")
      .toUpperCase();
    if (token.startsWith("*.")) {
      token = token.slice(2);
    }
    token = token.replace(/[^A-Z0-9*]/g, "");
    if (!token || seen.has(token)) continue;
    seen.add(token);

    if (token.includes("*")) {
      const escaped = token.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
      nextWildcards.push(new RegExp(`^${escaped}$`, "i"));
    } else {
      nextExact.add(token);
    }
  }

  activeExactExtensions = nextExact;
  activeWildcardRegexes = nextWildcards;
}

applyInterceptExtensions(DEFAULT_INTERCEPT_EXTENSIONS);

function loadCachedExtensionsFromStorage() {
  try {
    if (chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === "function") {
      chrome.storage.local.get(STORAGE_EXTENSIONS_KEY, (data) => {
        void chrome.runtime.lastError;
        if (data && data[STORAGE_EXTENSIONS_KEY]) {
          applyInterceptExtensions(data[STORAGE_EXTENSIONS_KEY]);
        }
      });
    }
  } catch (_) {}
}

function syncInterceptExtensionsFromHost(force = false) {
  const now = Date.now();
  if (!force && now - lastSettingsSyncAt < 1500) return Promise.resolve({ connected: true });
  lastSettingsSyncAt = now;

  return new Promise((resolve) => {
    try {
      if (!chrome.runtime || typeof chrome.runtime.sendNativeMessage !== "function") {
        resolve({ connected: false });
        return;
      }
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, { action: "get_settings" }, (resp) => {
        if (chrome.runtime.lastError || !resp || resp.status === "error") {
          resolve({
            connected: false,
            error:
              (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
              (resp && resp.error) ||
              "Native host unavailable"
          });
          return;
        }
        const list = resp.interceptExtensions ?? resp.intercept_extensions;
        const hasContent = Array.isArray(list)
          ? list.length > 0
          : typeof list === "string" && list.trim().length > 0;
        if (hasContent) {
          applyInterceptExtensions(list);
          try {
            if (chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === "function") {
              chrome.storage.local.set({ [STORAGE_EXTENSIONS_KEY]: list });
            }
          } catch (_) {}
        }
        resolve({ connected: true });
      });
    } catch (err) {
      resolve({ connected: false, error: err && err.message ? err.message : "Native host error" });
    }
  });
}

loadCachedExtensionsFromStorage();
syncInterceptExtensionsFromHost(true);

function sanitizeFileName(raw, fallback = "download") {
  const cleaned = String(raw || "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function extractExtensionFromNameOrUrl(input) {
  if (!input) return "";
  let candidate = String(input);
  try {
    if (isHttpUrl(candidate)) {
      candidate = new URL(candidate).pathname;
    }
  } catch (_) {}
  const base = (candidate.split(/[/\\]/).pop() || "").split("?")[0].split("#")[0];
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return "";
  return base.slice(dotIdx + 1).trim().toUpperCase();
}

function shouldInterceptExtension(ext) {
  if (!ext) return false;
  const normalized = String(ext).trim().replace(/^\.+/, "").toUpperCase();
  if (!normalized) return false;
  if (activeExactExtensions.has(normalized)) return true;
  return activeWildcardRegexes.some((rx) => rx.test(normalized));
}

function extractFileName(url, contentDisposition) {
  if (contentDisposition) {
    const fnMatch = contentDisposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
    if (fnMatch && fnMatch[1]) {
      try {
        return decodeURIComponent(fnMatch[1].trim());
      } catch (_) {
        return fnMatch[1].trim();
      }
    }
  }
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    const lastSeg = pathname.substring(pathname.lastIndexOf("/") + 1);
    if (lastSeg && lastSeg.includes(".")) {
      return decodeURIComponent(lastSeg);
    }
  } catch (_) {}
  return "download.bin";
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return "Direct HTTP";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getOriginFromUrl(rawUrl) {
  if (!isHttpUrl(rawUrl)) return "";
  try {
    return new URL(rawUrl).origin;
  } catch (_) {
    return "";
  }
}

function updateTabBadge(tabId) {
  if (restrictedTabIds.has(tabId)) {
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {});
    return;
  }
  const list = linksByTab.get(tabId) || [];
  const total = list.length;
  chrome.action.setBadgeText({ text: total > 0 ? String(total) : "", tabId }).catch(() => {});
  if (total > 0) {
    chrome.action.setBadgeBackgroundColor({ color: "#2563eb", tabId }).catch(() => {});
  }
}

function trackTabRestriction(tabId, url) {
  if (typeof tabId !== "number" || tabId <= 0) return;
  if (isRestrictedDomain(url)) {
    restrictedTabIds.add(tabId);
    linksByTab.delete(tabId);
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {});
  } else if (url) {
    restrictedTabIds.delete(tabId);
  }
}

// Collect HTTP Cookie header for authenticated direct file downloads on non-restricted domains
async function gatherCookieContext(urls, storeId = undefined) {
  const targets = new Set();
  for (const rawUrl of urls) {
    if (!isHttpUrl(rawUrl) || isRestrictedDomain(rawUrl)) continue;
    targets.add(rawUrl);
  }

  const headerPairs = new Map();

  for (const target of targets) {
    try {
      const query = storeId ? { url: target, storeId } : { url: target };
      const list = await chrome.cookies.getAll(query);
      for (const c of list || []) {
        if (!c || !c.name) continue;
        headerPairs.set(c.name, c.value || "");
      }
    } catch (_) {}
  }

  const cookieHeader = Array.from(headerPairs.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

  return { cookieHeader };
}

// 1. Direct HTTP Link Detection (strictly excludes restricted domains & tabs)
chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (!details.responseHeaders || details.tabId <= 0) return;

    if (
      restrictedTabIds.has(details.tabId) ||
      isRestrictedDomain(details.url) ||
      isRestrictedDomain(details.initiator || "") ||
      isRestrictedDomain(details.documentUrl || "")
    ) {
      return;
    }

    let contentType = "";
    let contentLength = 0;
    let contentDisposition = "";

    for (const h of details.responseHeaders) {
      const name = h.name.toLowerCase();
      if (name === "content-type" && h.value) {
        contentType = h.value.toLowerCase().split(";")[0].trim();
      } else if (name === "content-length" && h.value) {
        contentLength = parseInt(h.value, 10) || 0;
      } else if (name === "content-disposition" && h.value) {
        contentDisposition = h.value;
      }
    }

    const isDirectMime = DIRECT_LINK_MIMES.some((m) => contentType.startsWith(m));
    const isDirectExt = DIRECT_LINK_EXT_REGEX.test(details.url);

    if (
      (isDirectMime || isDirectExt) &&
      (contentLength > 512 * 1024 ||
        isDirectMime ||
        details.url.includes(".m3u8") ||
        details.url.includes(".mpd"))
    ) {
      const fileName = extractFileName(details.url, contentDisposition);
      const tabId = details.tabId;

      if (!linksByTab.has(tabId)) {
        linksByTab.set(tabId, []);
      }

      const list = linksByTab.get(tabId);
      if (!list.some((item) => item.url === details.url)) {
        const item = {
          id: `${tabId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          url: details.url,
          file_name: fileName,
          mime: contentType || "application/octet-stream",
          total_bytes: contentLength,
          formatted_size: formatBytes(contentLength),
          initiator: details.initiator || "",
          timestamp: Date.now()
        };

        list.unshift(item);
        if (list.length > 50) list.pop();

        updateTabBadge(tabId);
      }
    }
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const effectiveUrl = changeInfo.url || (tab && tab.url) || "";
  if (effectiveUrl) {
    trackTabRestriction(tabId, effectiveUrl);
  }
  if (changeInfo.status === "loading") {
    linksByTab.delete(tabId);
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  linksByTab.delete(tabId);
  restrictedTabIds.delete(tabId);
});

if (chrome.tabs.onActivated && typeof chrome.tabs.onActivated.addListener === "function") {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    chrome.tabs.get(activeInfo.tabId, (tab) => {
      void chrome.runtime.lastError;
      if (tab && tab.url) {
        trackTabRestriction(activeInfo.tabId, tab.url);
      }
    });
    syncInterceptExtensionsFromHost(false);
  });
}
if (chrome.runtime.onStartup && typeof chrome.runtime.onStartup.addListener === "function") {
  chrome.runtime.onStartup.addListener(() => {
    loadCachedExtensionsFromStorage();
    syncInterceptExtensionsFromHost(true);
  });
}
if (chrome.runtime.onInstalled && typeof chrome.runtime.onInstalled.addListener === "function") {
  chrome.runtime.onInstalled.addListener(() => {
    syncInterceptExtensionsFromHost(true);
  });
}
if (chrome.downloads.onCreated && typeof chrome.downloads.onCreated.addListener === "function") {
  chrome.downloads.onCreated.addListener(() => {
    syncInterceptExtensionsFromHost(false);
  });
}

// 2. Canonical Snake-Case Native Messaging Payload Builder
function buildDirectDownloadPayload(payload, cookieHeader) {
  const primaryUrl = String(payload.url || "").trim();
  const referrerUrl = String(payload.referrer || "").trim();
  const resolvedFileName = sanitizeFileName(payload.file_name || "", "");
  const resolvedTitle = sanitizeFileName(
    payload.title ||
      (resolvedFileName ? resolvedFileName.replace(/\.[a-z0-9]{2,5}$/i, "") : ""),
    ""
  );

  const ua = (navigator && navigator.userAgent) || "";
  const headers = {};
  if (ua) headers["User-Agent"] = ua;
  if (referrerUrl) {
    headers.Referer = referrerUrl;
    const origin = getOriginFromUrl(referrerUrl);
    if (origin) headers.Origin = origin;
  }
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const nativeMessage = {
    action: payload.action || "download",
    url: primaryUrl
  };

  if (resolvedFileName) nativeMessage.file_name = resolvedFileName;
  if (resolvedTitle) nativeMessage.title = resolvedTitle;
  if (cookieHeader) nativeMessage.cookies = cookieHeader;
  if (referrerUrl) nativeMessage.referrer = referrerUrl;
  if (ua) nativeMessage.user_agent = ua;
  if (Object.keys(headers).length > 0) nativeMessage.headers = headers;
  if (payload.mime) nativeMessage.mime = payload.mime;
  if (typeof payload.total_bytes === "number" && payload.total_bytes > 0) {
    nativeMessage.total_bytes = payload.total_bytes;
  }

  return nativeMessage;
}

function sendToNativeHost(nativeMessage) {
  return new Promise((resolve) => {
    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, nativeMessage, (resp) => {
      if (chrome.runtime.lastError) {
        console.warn("[OctoHeft Native Host]", chrome.runtime.lastError.message);
        resolve({ success: false, error: chrome.runtime.lastError.message });
      } else if (!resp || resp.status === "error") {
        const errText = (resp && resp.error) || "Native host returned an error.";
        console.warn("[OctoHeft Native Host Rejected]", errText);
        resolve({ success: false, code: "NATIVE_ERROR", error: errText, response: resp });
      } else {
        resolve({ success: true, response: resp });
      }
    });
  });
}

async function dispatchDirectDownloadToNativeHost(payload, storeId = undefined) {
  try {
    const primaryUrl = String(payload.url || "").trim();
    const referrerUrl = String(payload.referrer || "").trim();

    if (isRestrictedDomain(primaryUrl) || isRestrictedDomain(referrerUrl)) {
      return {
        success: false,
        code: "RESTRICTED_DOMAIN",
        error: "This site is not supported by the Chrome Web Store extension."
      };
    }

    if (!isHttpUrl(primaryUrl)) {
      return {
        success: false,
        code: "INVALID_URL",
        error: "Direct HTTP/HTTPS URL required."
      };
    }

    const { cookieHeader } = await gatherCookieContext([primaryUrl, referrerUrl], storeId);
    const nativeMessage = buildDirectDownloadPayload(payload, cookieHeader);
    return await sendToNativeHost(nativeMessage);
  } catch (err) {
    console.error("[OctoHeft Extension Error]", err);
    return { success: false, error: err.message };
  }
}

// 3. Global Browser Download Interception (onDeterminingFilename Hook)
chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
  const targetUrl = downloadItem.finalUrl || downloadItem.url || "";

  // Never intercept non-HTTP transfers, extension-initiated downloads, or restricted domains
  if (
    !isHttpUrl(targetUrl) ||
    downloadItem.byExtensionId === chrome.runtime.id ||
    isRestrictedDomain(targetUrl) ||
    isRestrictedDomain(downloadItem.url || "") ||
    isRestrictedDomain(downloadItem.referrer || "")
  ) {
    suggest();
    return;
  }

  const rawFilename = (downloadItem.filename || "").split(/[/\\]/).pop() || "";
  const extFromName = extractExtensionFromNameOrUrl(rawFilename);
  const extFromUrl = extractExtensionFromNameOrUrl(targetUrl);
  const effectiveExt = extFromName || extFromUrl;

  if (!shouldInterceptExtension(effectiveExt)) {
    suggest();
    return;
  }

  const resolvedFilename = rawFilename || extractFileName(targetUrl, "");

  chrome.downloads.cancel(downloadItem.id, () => {
    void chrome.runtime.lastError;
    chrome.downloads.erase({ id: downloadItem.id }, () => {
      void chrome.runtime.lastError;
    });
  });

  (async () => {
    const { cookieHeader } = await gatherCookieContext([downloadItem.url, targetUrl]);
    const referrer =
      downloadItem.referrer ||
      (downloadItem.url && downloadItem.url !== targetUrl ? downloadItem.url : undefined);

    const payload = buildDirectDownloadPayload(
      {
        action: "download",
        url: targetUrl,
        file_name: resolvedFilename,
        referrer,
        mime: downloadItem.mime || undefined,
        total_bytes: downloadItem.totalBytes > 0 ? downloadItem.totalBytes : undefined
      },
      cookieHeader
    );

    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload, () => {
      void chrome.runtime.lastError;
    });
  })();
});

// 4. Message Listener for Popup & Content Scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "SYNC_SETTINGS" || request.type === "CHECK_HOST_STATUS") {
    syncInterceptExtensionsFromHost(true).then((status) => {
      sendResponse({ ok: true, connected: Boolean(status.connected), error: status.error || null });
    });
    return true;
  }

  if (request.type === "GET_TAB_LINKS" || request.type === "GET_TAB_MEDIA") {
    const tabId = request.tabId || (sender.tab && sender.tab.id);
    const pageUrl = request.pageUrl || (sender.tab && sender.tab.url) || "";
    if (isRestrictedDomain(pageUrl) || (typeof tabId === "number" && restrictedTabIds.has(tabId))) {
      sendResponse({ links: [], media: [], restricted: true });
      return false;
    }
    const items = [...(linksByTab.get(tabId) || [])].filter(
      (item) => !isRestrictedDomain(item.url)
    );
    sendResponse({ links: items, media: items, restricted: false });
    return false;
  }

  if (request.type === "SEND_DIRECT_URL" || request.type === "DOWNLOAD_MEDIA") {
    const storeId = request.cookieStoreId || (sender.tab ? sender.tab.cookieStoreId : undefined);
    const payload = {
      action: request.type === "SEND_DIRECT_URL" ? "download" : "download_media",
      title: request.title,
      url: request.url,
      file_name: request.file_name,
      mime: request.mime,
      total_bytes: request.total_bytes,
      referrer: request.referrer || (sender.tab ? sender.tab.url : undefined)
    };
    dispatchDirectDownloadToNativeHost(payload, storeId).then(sendResponse);
    return true;
  }
});
