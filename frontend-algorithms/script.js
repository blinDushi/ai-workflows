const algorithms = {
  levenshtein: {
    number: "01",
    label: "Smart search",
    title: "Levenshtein distance",
    description:
      "Measure how many tiny edits separate two words, then turn typos into useful search results.",
  },
  flip: {
    number: "02",
    label: "Fluid motion",
    title: "FLIP animation",
    description:
      "Track where elements were, move the layout, and animate the visual difference away.",
  },
  spring: {
    number: "03",
    label: "Natural motion",
    title: "Spring physics",
    description:
      "Combine velocity, stiffness and damping to make motion that responds naturally and can be interrupted at any moment.",
  },
  virtual: {
    number: "04",
    label: "Fast lists",
    title: "Virtual scrolling",
    description:
      "Render only the rows near the viewport so very long lists stay responsive without creating thousands of DOM nodes.",
  },
  debounce: {
    number: "05",
    label: "Thoughtful input",
    title: "Debounced search",
    description:
      "Wait until typing pauses before filtering a large catalog, avoiding repeated work for every keystroke.",
  },
  contrast: {
    number: "06",
    label: "Accessible color",
    title: "Color contrast",
    description:
      "Compare relative luminance to check whether a foreground and background color pair meets common text contrast thresholds.",
  },
  "url-state": {
    number: "07",
    label: "Browser state",
    title: "URL state syncing",
    description:
      "Store filters in the address bar so views can be shared, bookmarked, and restored through browser history.",
  },
};

// Demos in demos/*.js add their own entry to `algorithms` and, if they need to
// measure or start something when shown, a function to `demoActivators`.
const demoActivators = {};

const panel = document.querySelector("#lab-panel");
const panelToggle = document.querySelector("#panel-toggle");
const tabs = [...document.querySelectorAll(".algorithm-tab")];
const demos = [...document.querySelectorAll(".demo")];

const summaryNumber = document.querySelector("#summary-number");
const summaryLabel = document.querySelector("#summary-label");
const summaryTitle = document.querySelector("#summary-title");
const summaryDescription = document.querySelector("#summary-description");

function setPanelCollapsed(collapsed) {
  panel.classList.toggle("is-collapsed", collapsed);
  panelToggle.setAttribute("aria-expanded", String(!collapsed));
  panelToggle.setAttribute(
    "aria-label",
    collapsed ? "Expand algorithm selector" : "Collapse algorithm selector",
  );
}

panelToggle.addEventListener("click", () => {
  setPanelCollapsed(!panel.classList.contains("is-collapsed"));
});

function isAlgorithmName(name) {
  return Object.hasOwn(algorithms, name);
}

function writeAlgorithmHash(name) {
  if (window.location.hash === `#${name}`) return;
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, "", `${pathname}${search}#${name}`);
}

function selectAlgorithm(name, { updateHash = true } = {}) {
  if (!isAlgorithmName(name)) return;
  const algorithm = algorithms[name];

  for (const tab of tabs) {
    const active = tab.dataset.algorithm === name;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  }

  for (const demo of demos) {
    const active = demo.dataset.demo === name;
    demo.hidden = !active;
    demo.classList.toggle("is-active", active);
  }

  summaryNumber.textContent = algorithm.number;
  summaryLabel.textContent = algorithm.label;
  summaryTitle.textContent = algorithm.title;
  summaryDescription.textContent = algorithm.description;

  if (name === "spring") requestAnimationFrame(resetSpring);
  if (name === "virtual") requestAnimationFrame(renderVirtualRows);
  if (name === "debounce") renderDebounceResults(debounceInput.value);
  if (name === "contrast") updateContrast();
  if (name === "url-state") restoreUrlState();
  demoActivators[name]?.();
  if (updateHash) writeAlgorithmHash(name);
}

for (const tab of tabs) {
  // .tab-copy is hidden when the panel collapses, so keep the name in the accessible label.
  tab.setAttribute("aria-label", tab.querySelector(".tab-name").textContent);
  tab.addEventListener("click", () => selectAlgorithm(tab.dataset.algorithm));
}

const tabKeyOffsets = { ArrowUp: -1, ArrowDown: 1 };

tabs[0].parentElement.addEventListener("keydown", (event) => {
  const currentIndex = tabs.indexOf(event.target);
  if (currentIndex === -1) return;

  let nextIndex;
  if (event.key in tabKeyOffsets) {
    nextIndex = (currentIndex + tabKeyOffsets[event.key] + tabs.length) % tabs.length;
  } else if (event.key === "Home") {
    nextIndex = 0;
  } else if (event.key === "End") {
    nextIndex = tabs.length - 1;
  } else {
    return;
  }

  event.preventDefault();
  const nextTab = tabs[nextIndex];
  selectAlgorithm(nextTab.dataset.algorithm);
  nextTab.focus();
});

// Algorithm 01: Levenshtein distance
function levenshtein(a, b) {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;

    for (let j = 1; j <= right.length; j += 1) {
      const previous = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      diagonal = previous;
    }
  }

  return row[right.length];
}

const searchablePages = [
  { name: "Settings", icon: "⚙" },
  { name: "Dashboard", icon: "⌂" },
  { name: "Patients", icon: "+" },
  { name: "Calendar", icon: "□" },
  { name: "Reports", icon: "↗" },
];

const searchInput = document.querySelector("#search-input");
const searchResults = document.querySelector("#search-results");

function renderSearchResults() {
  const query = searchInput.value.trim();
  const rankedPages = searchablePages
    .map((page) => ({
      ...page,
      distance: levenshtein(query, page.name),
    }))
    .sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name));

  searchResults.replaceChildren(
    ...rankedPages.slice(0, 4).map((page) => {
      const result = document.createElement("div");
      result.className = "search-result";

      const name = document.createElement("span");
      name.className = "result-name";
      const icon = document.createElement("span");
      icon.className = "result-icon";
      icon.textContent = page.icon;
      name.append(icon, page.name);

      const score = document.createElement("span");
      score.className = "distance";
      score.textContent = `distance ${page.distance}`;

      result.append(name, score);
      return result;
    }),
  );
}

searchInput.addEventListener("input", renderSearchResults);
renderSearchResults();

const isMacPlatform = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
document.querySelector("#search-shortcut").textContent = isMacPlatform ? "⌘ K" : "Ctrl K";
searchInput.setAttribute("aria-keyshortcuts", isMacPlatform ? "Meta+K" : "Control+K");

document.addEventListener("keydown", (event) => {
  const modifierPressed = isMacPlatform ? event.metaKey : event.ctrlKey;
  if (!modifierPressed || event.altKey || event.shiftKey || event.key?.toLowerCase() !== "k") return;

  event.preventDefault();
  if (document.querySelector('[data-demo="levenshtein"]').hidden) selectAlgorithm("levenshtein");
  searchInput.focus();
  searchInput.select();
});

// Algorithm 02: FLIP animation
const productGrid = document.querySelector("#product-grid");
const sortSelect = document.querySelector("#sort-select");
const taskList = document.querySelector("#task-list");
const taskSortSelect = document.querySelector("#task-sort-select");
const runningAnimations = new WeakMap();

function animateReorder(container, reorder) {
  const elements = [...container.children];
  // Measure first while any running animation is still applied, so an
  // interrupted sort starts from where the element visually is right now.
  const firstPositions = new Map(
    elements.map((element) => [element, element.getBoundingClientRect()]),
  );

  // Cancel before measuring last positions, otherwise "last" includes the old
  // animation's transform and the new animation starts from the wrong place.
  for (const element of elements) {
    runningAnimations.get(element)?.cancel();
    runningAnimations.delete(element);
  }

  const orderedElements = reorder(elements);
  orderedElements.forEach((element) => container.append(element));

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  for (const element of elements) {
    const first = firstPositions.get(element);
    const last = element.getBoundingClientRect();
    const deltaX = first.left - last.left;
    const deltaY = first.top - last.top;

    if (deltaX === 0 && deltaY === 0) continue;

    const animation = element.animate(
      [
        { transform: `translate(${deltaX}px, ${deltaY}px)` },
        { transform: "translate(0, 0)" },
      ],
      {
        duration: 520,
        easing: "cubic-bezier(.2, .8, .2, 1)",
      },
    );
    runningAnimations.set(element, animation);
  }
}

function sortProducts(sortBy) {
  animateReorder(productGrid, (cards) => cards.sort((a, b) => {
    const priceA = Number(a.dataset.price);
    const priceB = Number(b.dataset.price);
    const ratingA = Number(a.dataset.rating);
    const ratingB = Number(b.dataset.rating);

    if (sortBy === "price-low") return priceA - priceB;
    if (sortBy === "price-high") return priceB - priceA;
    if (sortBy === "rating") return ratingB - ratingA;
    return Number(a.dataset.order) - Number(b.dataset.order);
  }));
}

sortSelect.addEventListener("change", (event) => {
  sortProducts(event.target.value);
});

function sortTasks(sortBy) {
  animateReorder(taskList, (tasks) => tasks.sort((a, b) => {
    if (sortBy === "priority") {
      return Number(a.dataset.priority) - Number(b.dataset.priority)
        || Number(a.dataset.order) - Number(b.dataset.order);
    }
    if (sortBy === "progress") {
      return Number(b.dataset.progress) - Number(a.dataset.progress);
    }
    if (sortBy === "alphabetical") {
      return a.dataset.name.localeCompare(b.dataset.name);
    }
    return Number(a.dataset.order) - Number(b.dataset.order);
  }));
}

taskSortSelect.addEventListener("change", (event) => {
  sortTasks(event.target.value);
});

// Algorithm 03: damped spring physics
const springStage = document.querySelector("#spring-stage");
const springOrb = document.querySelector("#spring-orb");
const springTarget = document.querySelector("#spring-target");
const stiffnessInput = document.querySelector("#stiffness-input");
const dampingInput = document.querySelector("#damping-input");
const stiffnessOutput = document.querySelector("#stiffness-output");
const dampingOutput = document.querySelector("#damping-output");

const ORB_SIZE = 86;
const TARGET_SIZE = 30;
const springState = {
  x: 0,
  y: 0,
  targetX: 0,
  targetY: 0,
  velocityX: 0,
  velocityY: 0,
  running: false,
  lastTime: 0,
};

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function paintSpring() {
  springOrb.style.transform = `translate3d(${springState.x}px, ${springState.y}px, 0)`;
  const targetOffset = (ORB_SIZE - TARGET_SIZE) / 2;
  springTarget.style.transform = `translate3d(${springState.targetX + targetOffset}px, ${springState.targetY + targetOffset}px, 0)`;
}

function resetSpring() {
  const bounds = springStage.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;

  const centerX = (bounds.width - ORB_SIZE) / 2;
  const centerY = (bounds.height - ORB_SIZE) / 2;
  springState.x = centerX;
  springState.y = centerY;
  springState.targetX = centerX;
  springState.targetY = centerY;
  springState.velocityX = 0;
  springState.velocityY = 0;
  springState.running = false;
  paintSpring();
}

function animateSpring(time) {
  if (!springState.running) return;

  const elapsed = springState.lastTime
    ? Math.min((time - springState.lastTime) / 1000, 0.032)
    : 1 / 60;
  springState.lastTime = time;

  const stiffness = Number(stiffnessInput.value);
  const damping = Number(dampingInput.value);
  const accelerationX = (springState.targetX - springState.x) * stiffness
    - springState.velocityX * damping;
  const accelerationY = (springState.targetY - springState.y) * stiffness
    - springState.velocityY * damping;

  springState.velocityX += accelerationX * elapsed;
  springState.velocityY += accelerationY * elapsed;
  springState.x += springState.velocityX * elapsed;
  springState.y += springState.velocityY * elapsed;
  paintSpring();

  const positionError = Math.hypot(
    springState.targetX - springState.x,
    springState.targetY - springState.y,
  );
  const speed = Math.hypot(springState.velocityX, springState.velocityY);

  if (positionError < 0.1 && speed < 0.1) {
    springState.x = springState.targetX;
    springState.y = springState.targetY;
    springState.running = false;
    paintSpring();
    return;
  }

  requestAnimationFrame(animateSpring);
}

function setSpringTarget(x, y) {
  const bounds = springStage.getBoundingClientRect();
  springState.targetX = clamp(x, 0, bounds.width - ORB_SIZE);
  springState.targetY = clamp(y, 0, bounds.height - ORB_SIZE);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    springState.x = springState.targetX;
    springState.y = springState.targetY;
    paintSpring();
    return;
  }

  paintSpring();
  if (!springState.running) {
    springState.running = true;
    springState.lastTime = 0;
    requestAnimationFrame(animateSpring);
  }
}

springStage.addEventListener("pointerdown", (event) => {
  const bounds = springStage.getBoundingClientRect();
  setSpringTarget(
    event.clientX - bounds.left - ORB_SIZE / 2,
    event.clientY - bounds.top - ORB_SIZE / 2,
  );
});

const SPRING_KEY_STEP = 24;
const SPRING_KEY_STEP_LARGE = 96;
const springKeyDirections = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

springStage.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const bounds = springStage.getBoundingClientRect();
    setSpringTarget((bounds.width - ORB_SIZE) / 2, (bounds.height - ORB_SIZE) / 2);
    return;
  }

  const direction = springKeyDirections[event.key];
  if (!direction) return;

  event.preventDefault();
  const step = event.shiftKey ? SPRING_KEY_STEP_LARGE : SPRING_KEY_STEP;
  setSpringTarget(
    springState.targetX + direction[0] * step,
    springState.targetY + direction[1] * step,
  );
});

for (const [input, output] of [
  [stiffnessInput, stiffnessOutput],
  [dampingInput, dampingOutput],
]) {
  input.addEventListener("input", () => {
    output.value = input.value;
  });
}

window.addEventListener("resize", () => {
  const springIsVisible = !document.querySelector('[data-demo="spring"]').hidden;
  if (springIsVisible) resetSpring();
});

// Algorithm 04: fixed-height windowed list
const virtualList = document.querySelector("#virtual-list");
const virtualSpacer = document.querySelector("#virtual-spacer");
const virtualWindow = document.querySelector("#virtual-window");
const virtualRendered = document.querySelector("#virtual-rendered");
const VIRTUAL_COUNT = 10000;
const VIRTUAL_ROW_HEIGHT = 58;
const VIRTUAL_OVERSCAN = 5;

virtualSpacer.style.height = `${VIRTUAL_COUNT * VIRTUAL_ROW_HEIGHT}px`;

function renderVirtualRows() {
  const visibleStart = Math.floor(virtualList.scrollTop / VIRTUAL_ROW_HEIGHT);
  const visibleCount = Math.ceil(virtualList.clientHeight / VIRTUAL_ROW_HEIGHT);
  const start = Math.max(0, visibleStart - VIRTUAL_OVERSCAN);
  const end = Math.min(VIRTUAL_COUNT, visibleStart + visibleCount + VIRTUAL_OVERSCAN);
  const rows = document.createDocumentFragment();

  for (let index = start; index < end; index += 1) {
    const row = document.createElement("div");
    row.className = "virtual-row";
    row.style.transform = `translateY(${index * VIRTUAL_ROW_HEIGHT}px)`;

    const avatar = document.createElement("span");
    avatar.className = "virtual-avatar";
    avatar.textContent = String(index + 1).padStart(2, "0");

    const copy = document.createElement("span");
    copy.className = "virtual-copy";
    const name = document.createElement("strong");
    name.textContent = `Patient ${String(index + 1).padStart(5, "0")}`;
    const detail = document.createElement("small");
    detail.textContent = `Record ID · ${String(780000 + index)}`;
    copy.append(name, detail);

    const status = document.createElement("span");
    status.className = `virtual-status ${index % 4 === 0 ? "status-review" : "status-ready"}`;
    status.textContent = index % 4 === 0 ? "Review" : "Up to date";

    row.append(avatar, copy, status);
    rows.append(row);
  }

  virtualWindow.replaceChildren(rows);
  virtualRendered.textContent = String(end - start);
}

virtualList.addEventListener("scroll", renderVirtualRows, { passive: true });
window.addEventListener("resize", () => {
  if (!document.querySelector('[data-demo="virtual"]').hidden) renderVirtualRows();
});
renderVirtualRows();

// Algorithm 05: debounce search until the user pauses typing.
const debounceInput = document.querySelector("#debounce-input");
const debounceDelay = document.querySelector("#debounce-delay");
const debounceStatus = document.querySelector("#debounce-status");
const debounceResults = document.querySelector("#debounce-results");
const catalog = Array.from({ length: 2000 }, (_, index) => {
  const products = ["Wireless headphones", "Desk lamp", "Mechanical keyboard", "Travel mug", "Canvas backpack", "Reading light", "Bluetooth speaker", "Notebook set"];
  const name = products[index % products.length];
  return { name, sku: `BL-${String(24000 + index)}`, category: ["Audio", "Workspace", "Everyday"][index % 3] };
});
let debounceTimer;

function renderDebounceResults(query) {
  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery
    ? catalog.filter((product) => `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(normalizedQuery)).slice(0, 6)
    : catalog.slice(0, 6);

  debounceResults.replaceChildren(...matches.map((product) => {
    const row = document.createElement("div");
    row.className = "debounce-result";
    const name = document.createElement("strong");
    name.textContent = product.name;
    const detail = document.createElement("small");
    detail.textContent = `${product.category} · ${product.sku}`;
    row.append(name, detail);
    return row;
  }));

  if (normalizedQuery && matches.length === 0) {
    const empty = document.createElement("p");
    empty.className = "debounce-empty";
    empty.textContent = "No matches. Try another search.";
    debounceResults.append(empty);
  }
  debounceStatus.textContent = `${matches.length} ${matches.length === 1 ? "match" : "matches"}`;
}

debounceInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceStatus.textContent = "Waiting for pause…";
  debounceTimer = setTimeout(() => renderDebounceResults(debounceInput.value), Number(debounceDelay.value));
});
debounceDelay.addEventListener("change", () => {
  if (debounceInput.value.trim()) {
    clearTimeout(debounceTimer);
    debounceStatus.textContent = "Waiting for pause…";
    debounceTimer = setTimeout(() => renderDebounceResults(debounceInput.value), Number(debounceDelay.value));
  }
});
renderDebounceResults("");

// Algorithm 06: WCAG relative luminance and contrast ratio.
const foregroundPicker = document.querySelector("#contrast-foreground");
const backgroundPicker = document.querySelector("#contrast-background");
const contrastPreview = document.querySelector("#contrast-preview");

function relativeLuminance(hex) {
  const channels = hex.match(/[a-f\d]{2}/gi).map((pair) => parseInt(pair, 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function updateContrast() {
  const foreground = foregroundPicker.value.toUpperCase();
  const background = backgroundPicker.value.toUpperCase();
  const lumA = relativeLuminance(foregroundPicker.value);
  const lumB = relativeLuminance(backgroundPicker.value);
  const ratio = (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
  const normalPass = ratio >= 4.5;
  const largePass = ratio >= 3;

  document.querySelector("#foreground-hex").value = foreground;
  document.querySelector("#background-hex").value = background;
  document.querySelector("#contrast-ratio").textContent = `${ratio.toFixed(2)}:1`;
  contrastPreview.style.color = foreground;
  contrastPreview.style.backgroundColor = background;

  for (const [id, pass] of [["contrast-normal", normalPass], ["contrast-large", largePass]]) {
    const badge = document.querySelector(`#${id}`);
    badge.classList.toggle("pass", pass);
    badge.classList.toggle("fail", !pass);
    badge.querySelector("strong").textContent = pass ? "Pass" : "Fails";
  }
}

foregroundPicker.addEventListener("input", updateContrast);
backgroundPicker.addEventListener("input", updateContrast);
updateContrast();

// Algorithm 07: keep filter state in query parameters and browser history.
const urlCategory = document.querySelector("#url-category");
const urlSort = document.querySelector("#url-sort");
const urlPreview = document.querySelector("#url-preview");
const urlProducts = document.querySelector("#url-products");
const urlCatalog = [
  { name: "Studio headphones", category: "audio", price: 89 },
  { name: "Compact desk lamp", category: "desk", price: 42 },
  { name: "Travel speaker", category: "audio", price: 64 },
  { name: "Canvas weekender", category: "travel", price: 118 },
  { name: "Keyboard stand", category: "desk", price: 35 },
  { name: "Pocket charger", category: "travel", price: 28 },
];

function renderUrlProducts() {
  let products = urlCatalog.filter((product) => urlCategory.value === "all" || product.category === urlCategory.value);
  if (urlSort.value === "price-asc") products = [...products].sort((a, b) => a.price - b.price);
  if (urlSort.value === "price-desc") products = [...products].sort((a, b) => b.price - a.price);

  urlProducts.replaceChildren(...products.map((product) => {
    const item = document.createElement("article");
    item.className = "url-product";
    const name = document.createElement("strong");
    name.textContent = product.name;
    const meta = document.createElement("small");
    meta.textContent = `${product.category} · $${product.price}`;
    item.append(name, meta);
    return item;
  }));
}

function syncUrlState(pushHistory = true) {
  const params = new URLSearchParams();
  if (urlCategory.value !== "all") params.set("category", urlCategory.value);
  if (urlSort.value !== "featured") params.set("sort", urlSort.value);
  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}#url-state`;
  if (pushHistory) window.history.pushState({}, "", nextUrl);
  else window.history.replaceState({}, "", nextUrl);
  urlPreview.textContent = window.location.href;
  renderUrlProducts();
}

function restoreUrlState() {
  const params = new URLSearchParams(window.location.search);
  const category = params.get("category");
  const sort = params.get("sort");
  urlCategory.value = ["all", "audio", "desk", "travel"].includes(category) ? category : "all";
  urlSort.value = ["featured", "price-asc", "price-desc"].includes(sort) ? sort : "featured";
  urlPreview.textContent = window.location.href;
  renderUrlProducts();
}

function algorithmFromHash() {
  const name = window.location.hash.slice(1);
  return isAlgorithmName(name) ? name : null;
}

for (const control of [urlCategory, urlSort]) {
  control.addEventListener("change", () => syncUrlState());
}
window.addEventListener("popstate", () => {
  restoreUrlState();
  const name = algorithmFromHash();
  if (name) selectAlgorithm(name, { updateHash: false });
});
document.querySelector("#url-reset").addEventListener("click", () => {
  urlCategory.value = "all";
  urlSort.value = "featured";
  syncUrlState();
});
document.querySelector("#url-copy").addEventListener("click", async (event) => {
  // currentTarget is reset to null once dispatch ends, so capture it before awaiting.
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(window.location.href);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Select URL";
  }
  setTimeout(() => { button.textContent = "Copy"; }, 1200);
});
restoreUrlState();

// Waits for DOMContentLoaded so every const here and every demos/*.js
// registration exists before the hash picks a demo.
document.addEventListener("DOMContentLoaded", () => {
  const initialAlgorithm = algorithmFromHash();
  if (initialAlgorithm) selectAlgorithm(initialAlgorithm, { updateHash: false });
});
