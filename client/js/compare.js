import { isSafeUrl } from "./api.js";

export function isInCompare(compare, date) {
  return compare.ids.includes(date);
}

export function countCompare(compare) {
  return compare.ids.filter(Boolean).length;
}

export function toggleCompare(compare, date) {
  const [a, b] = compare.ids;
  if (a === date) return { ...compare, ids: [null, b] };
  if (b === date) return { ...compare, ids: [a, null] };
  if (!a) return { ...compare, ids: [date, b] };
  if (!b) return { ...compare, ids: [a, date] };
  return { ...compare, ids: [a, date] };
}

export function setCompareSlot(compare, slotIndex, date) {
  const ids = [...compare.ids];
  ids[slotIndex] = date || null;
  return { ...compare, ids };
}

export function swapCompareSlots(compare) {
  return { ...compare, ids: [compare.ids[1], compare.ids[0]] };
}

export function setCompareMode(compare, mode) {
  return { ...compare, mode: mode === "split" ? "split" : "side" };
}

export function setCompareSplit(compare, value) {
  const num = Number(value);
  return { ...compare, split: Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 50 };
}

export function clearCompare(compare) {
  return { ...compare, ids: [null, null], split: 50 };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildPlateImage(entry, className) {
  if (!entry || entry.media_type !== "image" || !isSafeUrl(entry.url)) {
    return el(
      "p",
      "media-error",
      entry && entry.media_type === "video"
        ? "Video entries cannot be placed in the image frame. Open details to watch it."
        : "Select an image to display it here."
    );
  }
  const img = el("img", className);
  img.src = entry.url;
  img.alt = entry.alt || entry.title;
  img.loading = "lazy";
  img.addEventListener("error", () => {
    const fallback = el("p", "media-error", "Image could not be loaded from NASA right now.");
    img.replaceWith(fallback);
  });
  return img;
}

function buildPicker(entries, slotIndex, selectedDate, onSelect) {
  const wrap = el("div", "field");
  const labelText = slotIndex === 0 ? "Left picture" : "Right picture";
  const id = `compare-picker-${slotIndex}`;
  const label = el("label", "field__label", labelText);
  label.setAttribute("for", id);

  const select = el("select", "field__input");
  select.id = id;

  const emptyOpt = el("option", "", "Choose a picture");
  emptyOpt.value = "";
  select.appendChild(emptyOpt);

  entries.forEach((entry) => {
    const opt = el("option", "", `${entry.date}: ${entry.title}`);
    opt.value = entry.date;
    if (entry.date === selectedDate) opt.selected = true;
    select.appendChild(opt);
  });

  select.addEventListener("change", () => onSelect(slotIndex, select.value));
  wrap.append(label, select);
  return wrap;
}

function buildSideBySide(left, right) {
  const grid = el("div", "compare__grid");
  [left, right].forEach((entry, idx) => {
    const fig = el("figure", "compare__plate");
    const frame = el("div", "compare__plate-frame");
    frame.appendChild(buildPlateImage(entry, "compare__plate-img"));
    const cap = el("figcaption", "compare__plate-caption");
    if (entry) {
      cap.append(
        el("h3", "compare__plate-title", entry.title),
        el("p", "compare__plate-meta", `${entry.date}, ${entry.copyright}`)
      );
    } else {
      cap.append(el("p", "compare__plate-meta", idx === 0 ? "No left picture selected." : "No right picture selected."));
    }
    fig.append(frame, cap);
    grid.appendChild(fig);
  });
  return grid;
}

function buildSplitOverlay(left, right, splitValue, onSplitChange) {
  const wrap = el("div", "split");
  if (!left || !right || left.media_type !== "image" || right.media_type !== "image") {
    wrap.appendChild(
      el("p", "empty-state", "Split overlay needs two still images. Choose an image for both slots or switch to side by side.")
    );
    return wrap;
  }

  const stage = el("div", "split__stage");
  stage.style.setProperty("--split", `${splitValue}%`);

  stage.appendChild(buildPlateImage(right, "split__img"));
  const overlay = el("div", "split__overlay");
  overlay.appendChild(buildPlateImage(left, "split__img"));
  const divider = el("div", "split__divider");
  divider.setAttribute("aria-hidden", "true");
  stage.append(overlay, divider);

  const control = el("div", "split__control");
  const label = el("label", "field__label", "Split position");
  label.setAttribute("for", "compare-split-range");
  const range = el("input");
  range.type = "range";
  range.id = "compare-split-range";
  range.min = "0";
  range.max = "100";
  range.value = String(splitValue);
  const readout = el("span", "field__label", `${splitValue}%`);

  range.addEventListener("input", () => {
    stage.style.setProperty("--split", `${range.value}%`);
    readout.textContent = `${range.value}%`;
    onSplitChange(range.value);
  });

  control.append(label, range, readout);
  wrap.append(stage, control);
  return wrap;
}

function buildMetadataTable(left, right) {
  const table = el("table", "compare-table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  headRow.append(
    el("th", "", "Field"),
    el("th", "", left ? left.title : "Left picture"),
    el("th", "", right ? right.title : "Right picture")
  );
  thead.appendChild(headRow);

  const tbody = document.createElement("tbody");
  const rows = [
    ["Date", left?.date || "None", right?.date || "None"],
    ["Media type", left?.media_type || "None", right?.media_type || "None"],
    ["Credit", left?.copyright || "None", right?.copyright || "None"],
    ["Explanation", left?.explanation || "None", right?.explanation || "None"]
  ];

  rows.forEach(([name, a, b]) => {
    const tr = document.createElement("tr");
    tr.append(el("th", "", name), el("td", "", a), el("td", "", b));
    tbody.appendChild(tr);
  });

  table.append(thead, tbody);
  return table;
}

export function renderCompare(container, state, handlers) {
  container.replaceChildren();
  const byDate = new Map(state.entries.map((entry) => [entry.date, entry]));
  const left = state.compare.ids[0] ? byDate.get(state.compare.ids[0]) || null : null;
  const right = state.compare.ids[1] ? byDate.get(state.compare.ids[1]) || null : null;

  const head = el("div", "compare__head");
  const titleWrap = document.createElement("div");
  const heading = el("h1", "compare__title", "Compare pictures");
  heading.id = "compare-heading";
  titleWrap.append(
    heading,
    el("p", "compare__subtitle", "Place two archive pictures next to each other or drag the divider to compare structure and detail.")
  );

  const toolbar = el("div", "compare__toolbar");
  const modeGroup = el("div", "segmented");
  modeGroup.setAttribute("role", "group");
  modeGroup.setAttribute("aria-label", "Compare layout");

  [
    ["side", "Side by side"],
    ["split", "Split overlay"]
  ].forEach(([mode, text]) => {
    const btn = el("button", "segmented__btn", text);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(state.compare.mode === mode));
    btn.addEventListener("click", () => handlers.onMode(mode));
    modeGroup.appendChild(btn);
  });

  const swapBtn = el("button", "btn btn--secondary", "Swap");
  swapBtn.type = "button";
  swapBtn.disabled = !left && !right;
  swapBtn.addEventListener("click", handlers.onSwap);

  const clearBtn = el("button", "btn-text", "Clear selection");
  clearBtn.type = "button";
  clearBtn.disabled = !left && !right;
  clearBtn.addEventListener("click", handlers.onClear);

  toolbar.append(modeGroup, swapBtn, clearBtn);
  head.append(titleWrap, toolbar);

  const pickers = el("div", "compare__pickers");
  pickers.append(
    buildPicker(state.entries, 0, left?.date || "", handlers.onSlot),
    buildPicker(state.entries, 1, right?.date || "", handlers.onSlot)
  );

  container.append(head, pickers);

  if (!left && !right) {
    const empty = el(
      "p",
      "empty-state",
      "No pictures selected yet. Pick two from the menus above or choose Compare on any picture in Explore."
    );
    container.appendChild(empty);
    return;
  }

  container.appendChild(
    state.compare.mode === "split"
      ? buildSplitOverlay(left, right, state.compare.split, handlers.onSplit)
      : buildSideBySide(left, right)
  );

  if (left || right) {
    container.appendChild(buildMetadataTable(left, right));
  }
}
