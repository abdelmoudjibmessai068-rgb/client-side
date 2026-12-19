import { isDirectVideoUrl, isSafeEmbedUrl, isSafeUrl } from "./api.js";
import { countCompare, isInCompare } from "./compare.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildImage(src, alt, className, lazy = true) {
  const img = el("img", className);
  img.src = src;
  img.alt = alt;
  if (lazy) img.loading = "lazy";
  img.addEventListener("error", () => {
    const msg = el("p", "media-error", "Image could not be loaded from NASA right now.");
    img.replaceWith(msg);
  });
  return img;
}

function buildVideo(entry, className) {
  if (isDirectVideoUrl(entry.url)) {
    const video = el("video", className);
    video.src = entry.url;
    video.controls = true;
    video.preload = "metadata";
    if (isSafeUrl(entry.thumbnail_url)) video.poster = entry.thumbnail_url;
    video.setAttribute("aria-label", entry.alt || entry.title);
    return video;
  }
  if (isSafeEmbedUrl(entry.url)) {
    const frame = el("iframe", className);
    frame.src = entry.url;
    frame.title = entry.title;
    frame.loading = "lazy";
    frame.setAttribute("allowfullscreen", "");
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    return frame;
  }
  const wrap = el("div", "media-error");
  wrap.append(document.createTextNode("This video cannot be played inline. "));
  const fallbackHref = isSafeUrl(entry.url) ? entry.url : entry.permalink;
  if (isSafeUrl(fallbackHref)) {
    const link = el("a", "", "Open on NASA Science");
    link.href = fallbackHref;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    wrap.appendChild(link);
  }
  return wrap;
}

export function renderNotice(banner, notice, onRetry) {
  if (!notice) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }
  banner.hidden = false;
  banner.className = notice.tone === "error" ? "notice notice--error" : "notice";
  const text = el("p", "notice__text", notice.message);
  banner.replaceChildren(text);
  if (notice.canRetry && onRetry) {
    const retry = el("button", "btn btn--secondary", "Retry NASA API");
    retry.type = "button";
    retry.addEventListener("click", onRetry);
    banner.appendChild(retry);
  }
}

export function renderHeader(state) {
  document.querySelectorAll("[data-view-target]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.viewTarget === state.view));
  });
  const count = document.getElementById("compare-count");
  if (count) count.textContent = String(countCompare(state.compare));

  const themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) {
    const next = state.theme === "dark" ? "light" : "dark";
    themeBtn.textContent = next === "light" ? "Light" : "Dark";
    themeBtn.setAttribute("aria-label", `Switch to ${next} theme`);
  }
}

export function renderFeature(container, entry, state, handlers) {
  container.replaceChildren();
  if (!entry) {
    container.appendChild(
      el("p", "empty-state", "No picture is loaded yet. Choose a date below or retry the NASA API.")
    );
    return;
  }

  const fig = el("figure", "feature__media");
  if (entry.media_type === "video") {
    fig.appendChild(buildVideo(entry, "feature__frame"));
  } else if (isSafeUrl(entry.url)) {
    fig.appendChild(buildImage(entry.url, entry.alt || entry.title, "feature__img", false));
  } else {
    fig.appendChild(el("p", "media-error", "No media URL was provided for this date."));
  }

  const body = el("div", "feature__body");
  const date = el("p", "feature__date", entry.date);
  const title = el("h1", "feature__title", entry.title);
  const text = el("p", "feature__text", entry.explanation);
  const credit = el("p", "feature__credit", `Credit: ${entry.copyright}`);

  const actions = el("div", "feature__actions");
  const detailBtn = el("button", "btn", "Open details");
  detailBtn.type = "button";
  detailBtn.addEventListener("click", () => handlers.onOpenDetail(entry.date));

  const inCompare = isInCompare(state.compare, entry.date);
  const compareBtn = el(
    "button",
    "btn btn--secondary",
    inCompare ? "Remove from compare" : "Compare"
  );
  compareBtn.type = "button";
  compareBtn.dataset.focusKey = `feature-compare:${entry.date}`;
  compareBtn.setAttribute("aria-pressed", String(inCompare));
  compareBtn.addEventListener("click", () => handlers.onToggleCompare(entry.date));

  actions.append(detailBtn, compareBtn);
  body.append(date, title, text, credit, actions);
  container.append(fig, body);
}

export function renderFilters(state) {
  document.querySelectorAll("[data-media-filter]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.mediaFilter === state.filters.media));
  });
}

export function renderGallery(container, summaryEl, entries, state, handlers) {
  container.replaceChildren();
  summaryEl.textContent =
    entries.length === 1 ? "1 picture shown" : `${entries.length} pictures shown`;

  if (entries.length === 0) {
    container.appendChild(
      el(
        "p",
        "empty-state",
        "No loaded pictures match the current filter or search. Clear your search text or switch Media back to All."
      )
    );
    return;
  }

  entries.forEach((entry) => {
    const card = el("article", "entry");
    const inner = el("div", "entry__inner");

    const mediaBtn = el("button", "entry__media-btn");
    mediaBtn.type = "button";
    mediaBtn.setAttribute("aria-label", `Open details for ${entry.title}`);
    mediaBtn.addEventListener("click", () => handlers.onOpenDetail(entry.date));

    if (entry.media_type === "image" && isSafeUrl(entry.url)) {
      mediaBtn.appendChild(buildImage(entry.url, entry.alt || entry.title, "entry__img", true));
    } else if (entry.media_type === "video" && isSafeUrl(entry.thumbnail_url)) {
      mediaBtn.appendChild(buildImage(entry.thumbnail_url, `${entry.alt || entry.title} (video)`, "entry__img", true));
    } else {
      mediaBtn.appendChild(el("span", "entry__video-placeholder", "Video entry"));
    }

    const meta = document.createElement("div");
    const dateLine = entry.media_type === "video" ? `${entry.date} (video)` : entry.date;
    const heading = el("h3", "entry__title");
    const titleBtn = el("button", "entry__title-btn", entry.title);
    titleBtn.type = "button";
    titleBtn.addEventListener("click", () => handlers.onOpenDetail(entry.date));
    heading.appendChild(titleBtn);

    const actions = el("div", "entry__actions");
    const selectBtn = el("button", "btn-text", "Feature");
    selectBtn.type = "button";
    selectBtn.addEventListener("click", () => handlers.onSelectFeature(entry.date));

    const inCompare = isInCompare(state.compare, entry.date);
    const compareBtn = el(
      "button",
      "btn-text",
      inCompare ? "Remove from compare" : "Compare"
    );
    compareBtn.type = "button";
    compareBtn.dataset.focusKey = `gallery-compare:${entry.date}`;
    compareBtn.setAttribute("aria-pressed", String(inCompare));
    compareBtn.addEventListener("click", () => handlers.onToggleCompare(entry.date));

    actions.append(selectBtn, compareBtn);
    meta.append(
      el("p", "entry__date", dateLine),
      heading,
      el("p", "entry__excerpt", entry.explanation),
      actions
    );

    inner.append(mediaBtn, meta);
    card.appendChild(inner);
    container.appendChild(card);
  });
}

export function renderDetailDialog(container, entry, state, nav, handlers) {
  container.replaceChildren();
  if (!entry) return;

  const head = el("div", "dialog__head");
  const title = el("h2", "dialog__title", entry.title);
  title.id = "detail-title";
  const closeBtn = el("button", "btn-text", "Close");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", handlers.onClose);
  head.append(title, closeBtn);

  const media = el("div", "dialog__media");
  if (entry.media_type === "video") {
    media.appendChild(buildVideo(entry, "dialog__frame"));
  } else {
    const src = isSafeUrl(entry.hdurl) ? entry.hdurl : entry.url;
    if (isSafeUrl(src)) {
      media.appendChild(buildImage(src, entry.alt || entry.title, "dialog__img", false));
    } else {
      media.appendChild(el("p", "media-error", "No media URL available."));
    }
  }

  const meta = el("p", "dialog__meta", `${entry.date}, ${entry.copyright}`);
  const text = el("p", "dialog__text", entry.explanation);

  const actions = el("div", "dialog__actions");
  const leftGroup = el("div", "dialog__group");
  const rightGroup = el("div", "dialog__group");

  const inCompare = isInCompare(state.compare, entry.date);
  const compareBtn = el(
    "button",
    "btn",
    inCompare ? "Remove from compare" : "Compare"
  );
  compareBtn.type = "button";
  compareBtn.dataset.focusKey = `detail-compare:${entry.date}`;
  compareBtn.setAttribute("aria-pressed", String(inCompare));
  compareBtn.addEventListener("click", () => handlers.onToggleCompare(entry.date));

  const shareBtn = el("button", "btn btn--secondary", "Copy link");
  shareBtn.type = "button";
  shareBtn.addEventListener("click", async () => {
    const ok = await handlers.onCopyLink(entry.date);
    shareBtn.textContent = ok ? "Copied link" : "Copy failed";
    window.setTimeout(() => {
      shareBtn.textContent = "Copy link";
    }, 1800);
  });

  leftGroup.append(compareBtn, shareBtn);

  const prevBtn = el("button", "btn btn--secondary", "Previous");
  prevBtn.type = "button";
  prevBtn.disabled = !nav.prevDate;
  prevBtn.addEventListener("click", () => handlers.onNavigate(nav.prevDate));

  const nextBtn = el("button", "btn btn--secondary", "Next");
  nextBtn.type = "button";
  nextBtn.disabled = !nav.nextDate;
  nextBtn.addEventListener("click", () => handlers.onNavigate(nav.nextDate));

  rightGroup.append(prevBtn, nextBtn);
  actions.append(leftGroup, rightGroup);

  container.append(head, media, meta, text, actions);
}
