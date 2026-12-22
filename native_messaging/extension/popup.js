const RESTRICTED_DOMAINS = [
  "youtube.com",
  "youtu.be",
  "googlevideo.com",
  "youtube-nocookie.com"
];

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

function extractHostLabel(url) {
  if (!isHttpUrl(url)) return "Browser page";
  try {
    return new URL(url).hostname;
  } catch (_) {
    return "Browser page";
  }
}

function escapeHtml(text) {
  if (!text) return "";
  return String(text).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[m]);
}

document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("links-container");
  const countEl = document.getElementById("link-count");
  const hostStatusEl = document.getElementById("host-status");
  const tabTitleEl = document.getElementById("tab-title");
  const tabHostEl = document.getElementById("tab-host");
  const restrictedBannerEl = document.getElementById("restricted-banner");
  const companionNoteEl = document.getElementById("companion-note");
  const sendUrlBtn = document.getElementById("btn-send-url");

  // 1. Check OctoHeft Desktop Native Host connection
  chrome.runtime.sendMessage({ type: "CHECK_HOST_STATUS" }, (res) => {
    const connected = !chrome.runtime.lastError && res && res.connected === true;
    hostStatusEl.classList.remove("connected", "disconnected");
    if (connected) {
      hostStatusEl.classList.add("connected");
      hostStatusEl.innerHTML = `<span class="status-dot" aria-hidden="true"></span><span>Connected</span>`;
      hostStatusEl.title = "OctoHeft Desktop native messaging host is active";
    } else {
      hostStatusEl.classList.add("disconnected");
      hostStatusEl.innerHTML = `<span class="status-dot" aria-hidden="true"></span><span>Desktop Offline</span>`;
      hostStatusEl.title =
        (res && res.error) ||
        "Launch OctoHeft Desktop or repair browser integration in Settings";
    }
  });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  const pageUrl = tab.url || "";
  const pageTitle = tab.title || pageUrl || "Current Tab";
  const isHttpPage = isHttpUrl(pageUrl);
  const restricted = isRestrictedDomain(pageUrl);

  tabTitleEl.textContent = pageTitle;
  tabTitleEl.title = pageUrl;
  tabHostEl.textContent = extractHostLabel(pageUrl);
  tabHostEl.title = pageUrl;

  if (restricted) {
    restrictedBannerEl.classList.add("visible");
    companionNoteEl.style.display = "none";
    sendUrlBtn.disabled = true;
    sendUrlBtn.textContent = "Unsupported Site";
    countEl.textContent = "0 links";
    container.innerHTML = `<div class="empty-state">Direct link detection is disabled on unsupported sites.</div>`;
    return;
  }

  if (!isHttpPage) {
    sendUrlBtn.disabled = true;
    sendUrlBtn.textContent = "Open an HTTP/HTTPS page";
  } else {
    sendUrlBtn.addEventListener("click", () => {
      sendUrlBtn.disabled = true;
      sendUrlBtn.classList.remove("state-success", "state-error");
      sendUrlBtn.textContent = "Sending to OctoHeft...";

      chrome.runtime.sendMessage(
        {
          type: "SEND_DIRECT_URL",
          cookieStoreId: tab.cookieStoreId,
          url: pageUrl,
          referrer: pageUrl,
          title: pageTitle
        },
        (res) => {
          if (chrome.runtime.lastError || !res || res.success === false) {
            sendUrlBtn.classList.add("state-error");
            sendUrlBtn.textContent = "OctoHeft Host Unavailable";
            sendUrlBtn.title =
              (res && res.error) ||
              (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
              "Repair browser integration in OctoHeft Settings";
          } else {
            sendUrlBtn.classList.add("state-success");
            sendUrlBtn.textContent = "Sent to OctoHeft";
          }
          setTimeout(() => {
            sendUrlBtn.disabled = false;
            sendUrlBtn.classList.remove("state-success", "state-error");
            sendUrlBtn.textContent = "Send Current URL to OctoHeft";
          }, 2200);
        }
      );
    });
  }

  // 2. Fetch detected direct HTTP links for this non-restricted tab
  chrome.runtime.sendMessage(
    {
      type: "GET_TAB_LINKS",
      tabId: tab.id,
      pageUrl,
      pageTitle
    },
    (response) => {
      if (response && response.restricted) {
        countEl.textContent = "0 links";
        return;
      }

      const list = ((response && (response.links || response.media)) || []).filter(
        (item) => item && !isRestrictedDomain(item.url)
      );
      countEl.textContent = `${list.length} link${list.length !== 1 ? "s" : ""}`;

      if (list.length === 0) return;

      container.innerHTML = "";

      list.forEach((item) => {
        const fileName = item.file_name || "download.bin";
        const formattedSize = item.formatted_size || "Direct HTTP";
        const totalBytes = item.total_bytes || 0;

        const card = document.createElement("div");
        card.className = "link-card";

        card.innerHTML = `
          <div class="link-name">${escapeHtml(fileName)}</div>
          <div class="link-meta">
            <span class="mime-badge">${escapeHtml(item.mime || "application/octet-stream")}</span>
            <span>${escapeHtml(formattedSize)}</span>
          </div>
          <button type="button" class="btn-primary" data-name="${escapeHtml(fileName)}">
            Download with OctoHeft
          </button>
        `;

        card.querySelector(".btn-primary").addEventListener("click", (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.classList.remove("state-success", "state-error");
          btn.textContent = "Sending to OctoHeft...";

          const downloadMessage = {
            type: "DOWNLOAD_MEDIA",
            cookieStoreId: tab.cookieStoreId,
            url: item.url,
            file_name: fileName,
            mime: item.mime || "application/octet-stream",
            referrer: pageUrl
          };
          if (item.title) downloadMessage.title = item.title;
          if (totalBytes > 0) downloadMessage.total_bytes = totalBytes;

          chrome.runtime.sendMessage(downloadMessage, (res) => {
            if (chrome.runtime.lastError || !res || res.success === false) {
              btn.classList.add("state-error");
              btn.textContent = "OctoHeft Host Unavailable";
              btn.title =
                (res && res.error) ||
                (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
                "Repair browser integration in OctoHeft Settings";
            } else {
              btn.classList.add("state-success");
              btn.textContent = "Queued in OctoHeft";
            }
            setTimeout(() => {
              btn.disabled = false;
              btn.classList.remove("state-success", "state-error");
              btn.textContent = "Download with OctoHeft";
            }, 2200);
          });
        });

        container.appendChild(card);
      });
    }
  );
});
