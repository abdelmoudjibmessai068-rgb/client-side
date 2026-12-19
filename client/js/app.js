import { fetchApodByDate, fetchApodRange, todayIso, validateDate } from "./api.js";
import {
  clearCompare,
  renderCompare,
  setCompareMode,
  setCompareSlot,
  setCompareSplit,
  swapCompareSlots,
  toggleCompare
} from "./compare.js";
import {
  renderDetailDialog,
  renderFeature,
  renderFilters,
  renderGallery,
  renderHeader,
  renderNotice
} from "./render.js";
import { SAMPLE_ENTRIES } from "./sample-data.js";
import {
  createInitialState,
  getFilteredEntries,
  mergeEntries,
  saveCompareState,
  saveTheme,
  syncUrl
} from "./state.js";

const state = createInitialState();
let activeDetailDate = null;

const el = {
  banner: document.getElementById("status-banner"),
  exploreView: document.getElementById("explore-view"),
  compareView: document.getElementById("compare-view"),
  compareRoot: document.getElementById("compare-root"),
  featureSlot: document.getElementById("feature-slot"),
  galleryGrid: document.getElementById("gallery-grid"),
  gallerySummary: document.getElementById("gallery-summary"),
  dateForm: document.getElementById("date-form"),
  dateInput: document.getElementById("date-input"),
  dateError: document.getElementById("date-error"),
  rangeSelect: document.getElementById("range-select"),
  searchInput: document.getElementById("search-input"),
  themeToggle: document.getElementById("theme-toggle"),
  detailDialog: document.getElementById("detail-dialog"),
  detailContent: document.getElementById("detail-content")
};

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
}

function getEntryByDate(date) {
  return state.entries.find((entry) => entry.date === date) || null;
}

function getFeatureEntry() {
  return getEntryByDate(state.selectedDate) || state.entries[0] || null;
}

function preserveFocus(fn) {
  const activeKey = document.activeElement?.dataset?.focusKey || null;
  fn();
  if (activeKey) {
    const next = document.querySelector(`[data-focus-key="${CSS.escape(activeKey)}"]`);
    if (next) next.focus();
  }
}

function updateCompare(nextCompare) {
  state.compare = nextCompare;
  saveCompareState(state.compare);
  syncUrl(state);
  preserveFocus(renderApp);
}

function openDetail(date) {
  if (!getEntryByDate(date)) return;
  activeDetailDate = date;
  renderDetail();
  if (!el.detailDialog.open) el.detailDialog.showModal();
}

function renderDetail() {
  const entry = getEntryByDate(activeDetailDate);
  if (!entry) return;
  const visible = getFilteredEntries(state);
  const idx = visible.findIndex((item) => item.date === entry.date);
  const nav = {
    prevDate: idx > 0 ? visible[idx - 1].date : null,
    nextDate: idx >= 0 && idx < visible.length - 1 ? visible[idx + 1].date : null
  };

  renderDetailDialog(el.detailContent, entry, state, nav, {
    onClose: () => el.detailDialog.close(),
    onToggleCompare: (date) => {
      const activeKey = document.activeElement?.dataset?.focusKey || null;
      updateCompare(toggleCompare(state.compare, date));
      renderDetail();
      if (activeKey) {
        const next = document.querySelector(`[data-focus-key="${CSS.escape(activeKey)}"]`);
        if (next) next.focus();
      }
    },
    onNavigate: (date) => {
      if (!date) return;
      activeDetailDate = date;
      renderDetail();
    },
    onCopyLink: async (date) => {
      const share = new URL(window.location.href);
      share.searchParams.delete("view");
      share.searchParams.delete("a");
      share.searchParams.delete("b");
      share.searchParams.set("date", date);
      try {
        await navigator.clipboard.writeText(share.toString());
        return true;
      } catch {
        return false;
      }
    }
  });
}

function renderApp() {
  applyTheme();
  renderHeader(state);
  renderNotice(el.banner, state.notice, () => loadInitialRange());

  const showCompare = state.view === "compare";
  el.exploreView.hidden = showCompare;
  el.compareView.hidden = !showCompare;

  if (showCompare) {
    renderCompare(el.compareRoot, state, {
      onMode: (mode) => updateCompare(setCompareMode(state.compare, mode)),
      onSlot: (slot, date) => updateCompare(setCompareSlot(state.compare, slot, date)),
      onSwap: () => updateCompare(swapCompareSlots(state.compare)),
      onClear: () => updateCompare(clearCompare(state.compare)),
      onSplit: (value) => {
        state.compare = setCompareSplit(state.compare, value);
        saveCompareState(state.compare);
      }
    });
    return;
  }

  renderFilters(state);
  const featured = getFeatureEntry();
  renderFeature(el.featureSlot, featured, state, {
    onOpenDetail: openDetail,
    onToggleCompare: (date) => updateCompare(toggleCompare(state.compare, date))
  });

  const filtered = getFilteredEntries(state);
  renderGallery(el.galleryGrid, el.gallerySummary, filtered, state, {
    onOpenDetail: openDetail,
    onSelectFeature: (date) => {
      state.selectedDate = date;
      el.dateInput.value = date;
      syncUrl(state);
      renderApp();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onToggleCompare: (date) => updateCompare(toggleCompare(state.compare, date))
  });
}

function applyFallback(reason) {
  state.entries = mergeEntries(state.entries, SAMPLE_ENTRIES);
  state.usingSample = true;
  if (!state.selectedDate || !getEntryByDate(state.selectedDate)) {
    state.selectedDate = state.entries[0].date;
  }
  if (!state.compare.ids[0] && !state.compare.ids[1]) {
    state.compare.ids = [SAMPLE_ENTRIES[0].date, SAMPLE_ENTRIES[1].date];
  }
  state.notice = {
    tone: "error",
    message: `${reason} Showing curated sample archive pictures instead.`,
    canRetry: true
  };
  renderApp();
}

async function loadInitialRange() {
  state.notice = null;
  renderApp();
  try {
    const entries = await fetchApodRange(state.rangeDays);
    state.entries = mergeEntries([], entries);
    state.usingSample = false;

    if (state.selectedDate && !getEntryByDate(state.selectedDate)) {
      const single = await fetchApodByDate(state.selectedDate);
      state.entries = mergeEntries(state.entries, [single]);
    } else if (!state.selectedDate && state.entries[0]) {
      state.selectedDate = state.entries[0].date;
    }

    el.dateInput.value = state.selectedDate;
    syncUrl(state);
    renderApp();
  } catch (err) {
    applyFallback(err.message);
  }
}

async function handleDateSubmit(event) {
  event.preventDefault();
  const value = el.dateInput.value;
  const error = validateDate(value);
  el.dateError.textContent = error;
  el.dateInput.setAttribute("aria-invalid", String(Boolean(error)));
  if (error) {
    el.dateInput.focus();
    return;
  }

  const existing = getEntryByDate(value);
  if (existing) {
    state.selectedDate = existing.date;
    syncUrl(state);
    renderApp();
    return;
  }

  try {
    const entry = await fetchApodByDate(value);
    state.entries = mergeEntries(state.entries, [entry]);
    state.selectedDate = entry.date;
    state.notice = null;
    syncUrl(state);
    renderApp();
  } catch (err) {
    state.notice = {
      tone: "error",
      message: err.message,
      canRetry: true
    };
    renderApp();
  }
}

function bindEvents() {
  el.dateInput.max = todayIso();

  document.querySelectorAll("[data-view-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.viewTarget;
      syncUrl(state);
      renderApp();
    });
  });

  el.themeToggle.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveTheme(state.theme);
    renderApp();
  });

  el.dateForm.addEventListener("submit", handleDateSubmit);
  el.dateInput.addEventListener("input", () => {
    el.dateError.textContent = "";
    el.dateInput.removeAttribute("aria-invalid");
  });

  el.rangeSelect.addEventListener("change", () => {
    state.rangeDays = Number(el.rangeSelect.value) || 7;
    loadInitialRange();
  });

  document.querySelectorAll("[data-media-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.media = btn.dataset.mediaFilter;
      renderApp();
    });
  });

  el.searchInput.addEventListener("input", () => {
    state.filters.query = el.searchInput.value;
    renderApp();
  });

  el.detailDialog.addEventListener("keydown", (event) => {
    if (!activeDetailDate) return;
    const visible = getFilteredEntries(state);
    const idx = visible.findIndex((item) => item.date === activeDetailDate);
    if (event.key === "ArrowLeft" && idx > 0) {
      activeDetailDate = visible[idx - 1].date;
      renderDetail();
    } else if (event.key === "ArrowRight" && idx >= 0 && idx < visible.length - 1) {
      activeDetailDate = visible[idx + 1].date;
      renderDetail();
    }
  });

  el.detailDialog.addEventListener("close", () => {
    activeDetailDate = null;
  });
}

bindEvents();
applyTheme();
loadInitialRange();
