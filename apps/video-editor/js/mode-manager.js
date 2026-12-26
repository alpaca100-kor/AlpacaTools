const modes = new Map();
let initialized = false;
let activeMode = "videos";
let transitioning = false;

function updateNavigation(mode) {
  document.querySelectorAll(".ve-mode-button").forEach(button => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const mobileMode = document.getElementById("mobileSourceMode");
  if (mobileMode) mobileMode.value = mode;
}

function restoreNavigation() {
  updateNavigation(activeMode);
}

export function registerEditorMode(mode, handlers = {}) {
  if (typeof mode !== "string" || !mode.trim()) {
    throw new Error("편집 모드 식별자가 올바르지 않습니다.");
  }
  modes.set(mode, handlers);
}

export function initializeEditorModeManager(initialMode = "videos") {
  if (initialized) return;
  const modeList = document.querySelector(".ve-mode-list");
  const mobileMode = document.getElementById("mobileSourceMode");
  if (!modeList || !mobileMode) {
    console.error("편집 모드 관리자를 초기화할 수 없습니다.");
    return;
  }

  activeMode = modes.has(initialMode) ? initialMode : "videos";
  initialized = true;

  function requestMode(nextMode) {
    if (!modes.has(nextMode)) {
      restoreNavigation();
      return false;
    }
    if (transitioning || nextMode === activeMode) {
      restoreNavigation();
      return nextMode === activeMode;
    }

    const currentHandlers = modes.get(activeMode) || {};
    const nextHandlers = modes.get(nextMode) || {};
    if ((typeof currentHandlers.isBusy === "function" && currentHandlers.isBusy()) ||
        (typeof nextHandlers.isBusy === "function" && nextHandlers.isBusy())) {
      restoreNavigation();
      return false;
    }

    const previousMode = activeMode;
    transitioning = true;
    try {
      if (typeof currentHandlers.deactivate === "function") {
        currentHandlers.deactivate(nextMode, previousMode);
      }
      activeMode = nextMode;
      if (typeof nextHandlers.activate === "function") {
        nextHandlers.activate(previousMode, nextMode);
      }
      updateNavigation(activeMode);
      return true;
    } catch (error) {
      activeMode = previousMode;
      console.error("편집 모드 전환 실패:", error);
      const status = document.getElementById("status");
      if (status) {
        status.textContent = "편집 모드를 전환하지 못했습니다. 현재 작업 상태를 확인해주세요.";
        status.className = "ve-status error";
      }
      restoreNavigation();
      return false;
    } finally {
      transitioning = false;
    }
  }

  modeList.addEventListener("click", event => {
    const button = event.target.closest(".ve-mode-button");
    if (!button || !modeList.contains(button) || button.disabled) return;
    requestMode(button.dataset.mode);
  });

  mobileMode.addEventListener("change", event => {
    requestMode(event.target.value);
  });

  updateNavigation(activeMode);
}
