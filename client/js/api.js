export const APOD_ENDPOINT = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";
export const MIN_APOD_DATE = "1995-06-16";
const CACHE_PREFIX = "apod-cache:v2:";
const REQUEST_TIMEOUT_MS = 12000;

export function todayIso() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function toApodSlug(isoDate) {
  return isoDate.slice(2, 4) + isoDate.slice(5, 7) + isoDate.slice(8, 10);
}

export function validateDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
    return "Enter a date in YYYY-MM-DD format.";
  }
  const [y, m, d] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (parsed.toISOString().slice(0, 10) !== value) {
    return "Enter a real calendar date.";
  }
  if (value < MIN_APOD_DATE) {
    return `APOD begins on ${MIN_APOD_DATE}. Choose that date or later.`;
  }
  const max = todayIso();
  if (value > max) {
    return `Choose ${max} or an earlier date.`;
  }
  return "";
}

export function isSafeUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeEmbedUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.replace(/^www\./, "");
    return host === "youtube.com" || host === "youtube-nocookie.com" || host === "player.vimeo.com";
  } catch {
    return false;
  }
}

export function isDirectVideoUrl(raw) {
  if (!isSafeUrl(raw)) return false;
  try {
    return /\.(mp4|webm|ogg)(\?.*)?$/i.test(new URL(raw).pathname);
  } catch {
    return false;
  }
}

function stripHtml(raw) {
  if (!raw) return "";
  const doc = new DOMParser().parseFromString(String(raw), "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function extractVideoFromHtml(basicHtml) {
  if (!basicHtml || typeof basicHtml !== "string") return "";
  const doc = new DOMParser().parseFromString(basicHtml, "text/html");
  const source = doc.querySelector("video source[src], video[src]");
  if (source) {
    const src = source.getAttribute("src");
    if (isSafeUrl(src)) return src;
  }
  const iframe = doc.querySelector("iframe[src]");
  if (iframe) {
    const src = iframe.getAttribute("src");
    if (isSafeEmbedUrl(src) || isSafeUrl(src)) return src;
  }
  return "";
}

function readCache(key) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

async function requestJson(url) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      if (response.status === 404) {
        const err = new Error("No APOD entry was published for that date.");
        err.kind = "not_found";
        throw err;
      }
      if (response.status === 429) {
        const err = new Error("NASA rate limit reached. Wait a moment and retry.");
        err.kind = "rate_limit";
        throw err;
      }
      const err = new Error(`NASA APOD returned status ${response.status}.`);
      err.kind = "http";
      throw err;
    }
    return await response.json();
  } catch (err) {
    if (err.kind) throw err;
    const wrapped = new Error(
      err.name === "AbortError"
        ? "Request timed out. Check your connection and try again."
        : "Could not reach NASA APOD. Check your internet connection or serve this folder over HTTP."
    );
    wrapped.kind = "network";
    throw wrapped;
  } finally {
    window.clearTimeout(timer);
  }
}

function normalizeEntry(item) {
  const mediaType = item.media_type === "video" || item.media_type === "iframe" ? "video" : "image";
  const hdurl = isSafeUrl(item.hdurl) ? item.hdurl : "";
  const pageUrl = isSafeUrl(item.permalink) ? item.permalink : isSafeUrl(item.url) ? item.url : "";
  const extractedVideo = mediaType === "video" ? extractVideoFromHtml(item.basic_html) : "";
  const mediaUrl =
    mediaType === "video"
      ? extractedVideo || (isSafeUrl(item.url) && item.url !== pageUrl ? item.url : "")
      : hdurl || (isSafeUrl(item.url) && item.url !== pageUrl ? item.url : "");

  const explanation = stripHtml(item.explanation).replace(/^Explanation:\s*/i, "");
  const credit = stripHtml(item.copyright || item.credit) || "Public domain / NASA";
  const title = stripHtml(item.title) || "Untitled picture";

  return {
    date: String(item.date || ""),
    title,
    explanation,
    media_type: mediaType,
    url: mediaUrl,
    hdurl: mediaType === "image" ? hdurl || mediaUrl : "",
    thumbnail_url: mediaType === "video" ? hdurl : "",
    permalink: pageUrl,
    alt: stripHtml(item.alt) || title,
    copyright: credit
  };
}

export async function fetchApodByDate(date) {
  const validationError = validateDate(date);
  if (validationError) {
    const err = new Error(validationError);
    err.kind = "validation";
    throw err;
  }
  const cacheKey = `date:${date}`;
  const cached = readCache(cacheKey);
  if (cached) return normalizeEntry(cached);

  const data = await requestJson(`${APOD_ENDPOINT}/${toApodSlug(date)}`);
  writeCache(cacheKey, data);
  return normalizeEntry(data);
}

export async function fetchApodRange(days) {
  const count = Math.min(25, Math.max(1, Number(days) || 7));
  const cacheKey = `latest:${count}`;
  const cached = readCache(cacheKey);
  if (cached) return cached.map(normalizeEntry);

  const url = `${APOD_ENDPOINT}?per_page=${count}`;
  const data = await requestJson(url);
  const list = Array.isArray(data) ? data : [data];
  const sorted = list.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  writeCache(cacheKey, sorted);
  return sorted.map(normalizeEntry);
}
