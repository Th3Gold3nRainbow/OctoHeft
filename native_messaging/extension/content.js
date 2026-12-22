// OctoHeft Direct HTTP Link Helper Content Script (Strictly excludes restricted domains)

(function () {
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

  // Strictly do nothing on restricted domains
  if (isRestrictedDomain(window.location.href)) {
    return;
  }

  const OVERLAY_CLASS = "octoheft-direct-overlay-btn";
  const VISIBLE_CLASS = "octoheft-visible";
  const HOVER_LOCK_CLASS = "octoheft-hover-lock";
  const SENDING_CLASS = "octoheft-sending";
  const SUCCESS_CLASS = "octoheft-success";
  const ERROR_CLASS = "octoheft-error";
  const PROCESSED_ATTR = "data-octoheft-attached";
  const HIDE_GRACE_MS = 800;

  const attachedState = new WeakMap();

  function cleanPageTitle() {
    return (
      String(document.title || "")
        .replace(/[\\/:*?"<>|]/g, "_")
        .replace(/\s+/g, " ")
        .trim() || "download"
    );
  }

  function resolveDirectHttpSource(mediaElement) {
    const candidate =
      mediaElement.currentSrc ||
      mediaElement.src ||
      (mediaElement.querySelector("source") && mediaElement.querySelector("source").src) ||
      "";
    if (!isHttpUrl(candidate) || isRestrictedDomain(candidate)) {
      return "";
    }
    return candidate.trim();
  }

  function defaultButtonContent() {
    return `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>Download with OctoHeft</span>
    `;
  }

  function detachExistingState(state) {
    if (!state) return;
    if (state.hideTimer !== null) {
      clearTimeout(state.hideTimer);
      state.hideTimer = null;
    }
    if (state.cleanupListeners) {
      state.cleanupListeners();
    }
    if (state.btn && state.btn.parentElement) {
      state.btn.remove();
    }
  }

  function createOverlayButton(mediaElement) {
    const directUrl = resolveDirectHttpSource(mediaElement);
    if (!directUrl) return;

    const targetContainer = mediaElement.parentElement;
    if (!targetContainer) return;

    const existing = attachedState.get(mediaElement);
    if (existing) {
      if (
        existing.container === targetContainer &&
        existing.btn.isConnected &&
        existing.btn.parentElement === targetContainer
      ) {
        return;
      }
      detachExistingState(existing);
    }

    const staleBtn = targetContainer.querySelector(`:scope > .${OVERLAY_CLASS}`);
    if (staleBtn && (!existing || existing.btn !== staleBtn)) {
      staleBtn.remove();
    }

    mediaElement.setAttribute(PROCESSED_ATTR, "true");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = OVERLAY_CLASS;
    btn.innerHTML = defaultButtonContent();
    btn.title = "Send direct HTTP link to OctoHeft";

    let hideTimer = null;
    let buttonHovered = false;

    const enforceVisible = () => {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      btn.classList.add(VISIBLE_CLASS);
      btn.style.opacity = "1";
      btn.style.pointerEvents = "auto";
    };

    const scheduleHide = () => {
      if (buttonHovered) return;
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
      }
      hideTimer = setTimeout(() => {
        hideTimer = null;
        if (buttonHovered) return;
        btn.classList.remove(VISIBLE_CLASS);
        btn.style.opacity = "";
        btn.style.pointerEvents = "";
      }, HIDE_GRACE_MS);
    };

    const onContainerEnter = () => enforceVisible();
    const onContainerMove = () => enforceVisible();
    const onContainerLeave = () => scheduleHide();

    const onBtnMouseEnter = (e) => {
      e.stopPropagation();
      buttonHovered = true;
      btn.classList.add(HOVER_LOCK_CLASS);
      enforceVisible();
    };

    const onBtnMouseLeave = (e) => {
      e.stopPropagation();
      buttonHovered = false;
      btn.classList.remove(HOVER_LOCK_CLASS);
      scheduleHide();
    };

    const stopBubble = (e) => {
      e.stopPropagation();
    };

    const showFeedback = (isError, label) => {
      btn.classList.remove(SENDING_CLASS);
      btn.classList.add(isError ? ERROR_CLASS : SUCCESS_CLASS);
      btn.textContent = label;
      setTimeout(() => {
        btn.classList.remove(ERROR_CLASS, SUCCESS_CLASS);
        btn.innerHTML = defaultButtonContent();
      }, 2800);
    };

    const onBtnClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      enforceVisible();

      const freshUrl = resolveDirectHttpSource(mediaElement);
      if (!freshUrl) {
        showFeedback(true, "Direct HTTP link unavailable");
        return;
      }

      btn.classList.add(SENDING_CLASS);
      btn.textContent = "Sending to OctoHeft...";

      chrome.runtime.sendMessage(
        {
          type: "SEND_DIRECT_URL",
          url: freshUrl,
          referrer: window.location.href,
          title: cleanPageTitle()
        },
        (res) => {
          setTimeout(() => {
            if (chrome.runtime.lastError || !res || res.success === false) {
              btn.title =
                (res && res.error) ||
                (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
                "OctoHeft desktop host unavailable";
              showFeedback(true, "OctoHeft Unavailable");
              return;
            }
            showFeedback(false, "Sent to OctoHeft");
          }, 120);
        }
      );
    };

    const computedPos = window.getComputedStyle(targetContainer).position;
    if (computedPos === "static") {
      targetContainer.style.position = "relative";
    }
    targetContainer.appendChild(btn);

    targetContainer.addEventListener("mouseenter", onContainerEnter, { passive: true });
    targetContainer.addEventListener("mousemove", onContainerMove, { passive: true });
    targetContainer.addEventListener("mouseleave", onContainerLeave, { passive: true });
    btn.addEventListener("mouseenter", onBtnMouseEnter);
    btn.addEventListener("mouseleave", onBtnMouseLeave);
    btn.addEventListener("mouseover", stopBubble);
    btn.addEventListener("mousedown", stopBubble);
    btn.addEventListener("pointerdown", stopBubble);
    btn.addEventListener("click", onBtnClick);

    const cleanupListeners = () => {
      targetContainer.removeEventListener("mouseenter", onContainerEnter);
      targetContainer.removeEventListener("mousemove", onContainerMove);
      targetContainer.removeEventListener("mouseleave", onContainerLeave);
      btn.removeEventListener("mouseenter", onBtnMouseEnter);
      btn.removeEventListener("mouseleave", onBtnMouseLeave);
      btn.removeEventListener("mouseover", stopBubble);
      btn.removeEventListener("mousedown", stopBubble);
      btn.removeEventListener("pointerdown", stopBubble);
      btn.removeEventListener("click", onBtnClick);
    };

    attachedState.set(mediaElement, {
      btn,
      container: targetContainer,
      get hideTimer() {
        return hideTimer;
      },
      set hideTimer(val) {
        hideTimer = val;
      },
      cleanupListeners
    });
  }

  function scanDirectElements() {
    if (isRestrictedDomain(window.location.href)) return;
    const elements = document.querySelectorAll("video[src], video source[src]");
    elements.forEach((node) => {
      const videoEl = node.tagName === "VIDEO" ? node : node.closest("video");
      if (!videoEl) return;
      const rect = videoEl.getBoundingClientRect();
      if (rect.width > 150 && rect.height > 100) {
        createOverlayButton(videoEl);
      }
    });
  }

  scanDirectElements();

  const observer = new MutationObserver(() => {
    scanDirectElements();
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
        scanDirectElements();
      }
    });
  }
})();
