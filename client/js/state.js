const THEME_KEY = "apod-theme:v1";
const COMPARE_KEY = "apod-compare:v1";

export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadCompareState() {
  const defaults = { ids: [null, null], mode: "side", split: 50 };
  try {
    const raw = localStorage.getItem(COMPARE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ids: Array.isArray(parsed.ids) ? [parsed.ids[0] || null, parsed.ids[1] || null] : [null, null],
      mode: parsed.mode === "split" ? "split" : "side",
      split: typeof parsed.split === "number" ? Math.min(100, Math.max(0, parsed.split)) : 50
    };
  } catch {
    return defaults;
  }
}

export function saveCompareState(compare) {
  try {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(compare));
  } catch {
    // Ignore storage errors
  }
}

export function createInitialState() {
  const params = new URLSearchParams(window.location.search);
  const compare = loadCompareState();
  const a = params.get("a");
  const b = params.get("b");
  if (a) compare.ids[0] = a;
  if (b) compare.ids[1] = b;

  return {
    entries: [],
    selectedDate: params.get("date") || "",
    rangeDays: 7,
    filters: {
      media: "all",
      query: ""
    },
    view: params.get("view") === "compare" ? "compare" : "explore",
    compare,
    theme: loadTheme(),
    notice: null,
    usingSample: false
  };
}

export function mergeEntries(existing, incoming) {
  const map = new Map();
  existing.forEach((item) => map.set(item.date, item));
  incoming.forEach((item) => map.set(item.date, item));
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getFilteredEntries(state) {
  const q = state.filters.query.trim().toLowerCase();
  return state.entries.filter((entry) => {
    if (state.filters.media !== "all" && entry.media_type !== state.filters.media) {
      return false;
    }
    if (!q) return true;
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.explanation.toLowerCase().includes(q) ||
      entry.copyright.toLowerCase().includes(q) ||
      entry.date.includes(q)
    );
  });
}

export function syncUrl(state) {
  const url = new URL(window.location.href);
  if (state.view === "compare") {
    url.searchParams.set("view", "compare");
    if (state.compare.ids[0]) url.searchParams.set("a", state.compare.ids[0]);
    else url.searchParams.delete("a");
    if (state.compare.ids[1]) url.searchParams.set("b", state.compare.ids[1]);
    else url.searchParams.delete("b");
    url.searchParams.delete("date");
  } else {
    url.searchParams.delete("view");
    url.searchParams.delete("a");
    url.searchParams.delete("b");
    if (state.selectedDate) url.searchParams.set("date", state.selectedDate);
  }
  window.history.replaceState({}, "", url.toString());
}
