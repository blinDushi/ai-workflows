// Algorithm 16: masonry layout — each card goes into the currently shortest column,
// as in Pinterest Gestalt's Masonry defaultLayout (`const col = mindex(heights)`).
{
  algorithms.masonry = {
    number: "16",
    label: "Feed layout",
    title: "Masonry layout",
    description:
      "Place each card in whichever column is currently shortest, so a feed of mixed-height cards stays even at the bottom.",
  };

  const section = document.querySelector("#demo-masonry");
  const board = document.querySelector("#masonry-board");
  const columnsBox = document.querySelector("#masonry-columns");
  const statsLine = document.querySelector("#masonry-stats");
  const strategyButtons = [...document.querySelectorAll(".masonry-strategy-button")];
  const GUTTER = 12;
  const MIN_COLUMN = 140;

  const products = [
    "Linen shirt", "Canvas tote", "Ceramic mug", "Wool scarf", "Desk lamp", "Rain jacket",
    "Leather wallet", "Plant pot", "Running shoes", "Silk tie", "Water bottle", "Notebook set",
    "Sunglasses", "Beanie", "Throw pillow", "Headphones", "Travel kit", "Candle",
  ];
  const tints = ["#ffe0d5", "#e5f4db", "#dfe8ff", "#f1e3ff", "#fff1c7", "#d9f3ef"];

  let strategy = "shortest";
  let items = [];
  let seed = 7;

  // Small seeded PRNG so "Shuffle" is varied but every run is reproducible.
  function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function makeItems(count) {
    return Array.from({ length: count }, (_, index) => ({
      name: products[index % products.length],
      price: 12 + Math.round(random() * 88),
      imageRatio: 0.7 + random() * 0.9, // image height / width, like real product photos
      tint: tints[index % tints.length],
    }));
  }

  // The two placement rules. Both return the column index for the next card.
  function shortestColumn(heights) {
    let best = 0;
    for (let index = 1; index < heights.length; index += 1) {
      if (heights[index] < heights[best]) best = index;
    }
    return best;
  }
  const placeColumn = {
    shortest: (heights) => shortestColumn(heights),
    "round-robin": (heights, index) => index % heights.length,
  };

  function buildCards() {
    board.replaceChildren(...items.map((item, index) => {
      const card = document.createElement("article");
      card.className = "masonry-card";
      const image = document.createElement("div");
      image.className = "masonry-image";
      image.style.background = item.tint;
      image.textContent = String(index + 1);
      const name = document.createElement("strong");
      name.textContent = item.name;
      const price = document.createElement("small");
      price.textContent = `€${item.price}`;
      card.append(image, name, price);
      return card;
    }));
  }

  function layout() {
    if (section.hidden) return;
    const width = board.clientWidth;
    if (!width) return;
    const columnCount = Math.max(2, Math.floor((width + GUTTER) / (MIN_COLUMN + GUTTER)));
    const columnWidth = (width - GUTTER * (columnCount - 1)) / columnCount;
    const heights = new Array(columnCount).fill(0);
    const cards = [...board.children];

    cards.forEach((card, index) => {
      card.style.width = `${columnWidth}px`;
      card.querySelector(".masonry-image").style.height = `${Math.round(columnWidth * items[index].imageRatio)}px`;
    });
    // Measure every card once, after sizing, before placing any of them.
    const cardHeights = cards.map((card) => card.offsetHeight);

    cards.forEach((card, index) => {
      const column = placeColumn[strategy](heights, index);
      const x = column * (columnWidth + GUTTER);
      card.style.transform = `translate(${x}px, ${heights[column]}px)`;
      heights[column] += cardHeights[index] + GUTTER;
    });

    const tallest = Math.max(...heights);
    const shortest = Math.min(...heights);
    board.style.height = `${Math.max(0, tallest - GUTTER)}px`;

    columnsBox.replaceChildren(...heights.map((height, index) => {
      const bar = document.createElement("span");
      bar.className = "masonry-column-bar";
      bar.style.height = `${tallest ? (height / tallest) * 100 : 0}%`;
      bar.title = `Column ${index + 1}: ${Math.round(height)} px`;
      return bar;
    }));
    statsLine.textContent =
      `${columnCount} columns · ${items.length} cards · gap between tallest and shortest column: ${Math.round(tallest - shortest)} px`;
  }

  for (const button of strategyButtons) {
    button.addEventListener("click", () => {
      strategy = button.dataset.strategy;
      for (const other of strategyButtons) other.setAttribute("aria-pressed", String(other === button));
      layout();
    });
  }

  document.querySelector("#masonry-shuffle").addEventListener("click", () => {
    items = makeItems(items.length);
    buildCards();
    layout();
  });

  document.querySelector("#masonry-add").addEventListener("click", () => {
    items = items.concat(makeItems(6).map((item, offset) => ({
      ...item,
      name: products[(items.length + offset) % products.length],
      tint: tints[(items.length + offset) % tints.length],
    })));
    buildCards();
    layout();
  });

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    if (section.hidden || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      layout();
    });
  });

  demoActivators.masonry = () => {
    if (items.length === 0) {
      items = makeItems(18);
      buildCards();
    }
    layout();
  };
}
