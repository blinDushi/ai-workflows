// Algorithm 09: Myers diff
{
  algorithms.myers = {
    number: "09",
    label: "Text diffing",
    title: "Myers diff",
    description:
      "Find the shortest set of insertions and deletions that turns one text into another, the core of most diff tools.",
  };

  const EQUAL = "equal";
  const DELETE = "delete";
  const INSERT = "insert";

  // Greedy O(ND) search (Myers, 1986). v[k] holds the furthest x reached on
  // diagonal k = x - y; a snapshot of v is kept per d so the path can be rebuilt.
  function myersDiff(a, b) {
    const n = a.length;
    const m = b.length;
    const max = n + m;
    const offset = max;
    const v = new Int32Array(2 * max + 2);
    const trace = [];

    for (let d = 0; d <= max; d += 1) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        const goDown = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]);
        let x = goDown ? v[offset + k + 1] : v[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[x] === b[y]) {
          x += 1;
          y += 1;
        }
        v[offset + k] = x;
        if (x >= n && y >= m) return backtrack(trace, a, b, offset);
      }
    }
    return [];
  }

  // Walk back from (n, m) through the snapshots. Each step records the move as
  // a segment of the edit graph: right = delete a[x], down = insert b[y], diagonal = equal.
  function backtrack(trace, a, b, offset) {
    const steps = [];
    let x = a.length;
    let y = b.length;

    for (let d = trace.length - 1; d >= 0; d -= 1) {
      const v = trace[d];
      const k = x - y;
      const goDown = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]);
      const previousK = goDown ? k + 1 : k - 1;
      const previousX = v[offset + previousK];
      const previousY = previousX - previousK;

      while (x > previousX && y > previousY) {
        steps.push({ type: EQUAL, token: a[x - 1], x0: x - 1, y0: y - 1, x1: x, y1: y });
        x -= 1;
        y -= 1;
      }
      if (d > 0) {
        if (x === previousX) {
          steps.push({ type: INSERT, token: b[y - 1], x0: x, y0: y - 1, x1: x, y1: y });
        } else {
          steps.push({ type: DELETE, token: a[x - 1], x0: x - 1, y0: y, x1: x, y1: y });
        }
      }
      x = previousX;
      y = previousY;
    }
    return steps.reverse();
  }

  function tokenize(text, mode) {
    // Lines drop their "\n" so a trailing newline doesn't make the last line look edited.
    if (mode === "lines") return text.length ? text.split("\n") : [];
    if (mode === "words") return text.split(/(\s+)/).filter((token) => token.length > 0);
    return Array.from(text);
  }

  const SCENARIOS = {
    "purchase-order": {
      mode: "lines",
      before: [
        "PO-4821 · Supplier: Nordic Textiles",
        "TS-100 Cotton tee, white, M × 120 @ €6.40",
        "TS-101 Cotton tee, white, L × 80 @ €6.40",
        "HD-220 Zip hoodie, grey, M × 40 @ €18.90",
        "Delivery: 14 Dec · Central warehouse",
      ].join("\n"),
      after: [
        "PO-4821 · Supplier: Nordic Textiles",
        "TS-100 Cotton tee, white, M × 150 @ €6.40",
        "TS-101 Cotton tee, white, L × 80 @ €6.40",
        "HD-220 Zip hoodie, grey, M × 40 @ €17.50",
        "HD-221 Zip hoodie, grey, L × 30 @ €17.50",
        "Delivery: 10 Dec · Central warehouse",
      ].join("\n"),
    },
    "product-listing": {
      mode: "words",
      before: "Organic cotton tee in white. Sizes S–XL. €24.99. Ships in 3–5 days. Machine wash cold.",
      after: "Organic cotton tee in white and navy. Sizes XS–XL. €19.99, was €24.99. Ships next day. Machine wash cold.",
    },
    sentence: {
      mode: "chars",
      before: "The quick brown fox jumps",
      after: "The quick red fox jumped",
    },
  };

  const GRID_LIMIT = 40;
  const colors = {
    ink: "#111a18",
    muted: "#69736f",
    dot: "rgba(17, 26, 24, 0.22)",
    match: "rgba(17, 26, 24, 0.16)",
    delete: "#ff8057",
    insert: "#5e9205",
  };

  const section = document.querySelector("#demo-myers");
  const beforeInput = document.querySelector("#myers-before");
  const afterInput = document.querySelector("#myers-after");
  const output = document.querySelector("#myers-output");
  const stats = document.querySelector("#myers-stats");
  const canvasWrap = document.querySelector("#myers-canvas-wrap");
  const canvas = document.querySelector("#myers-canvas");
  const graphNote = document.querySelector("#myers-graph-note");
  const modeButtons = [...document.querySelectorAll(".myers-mode-button")];
  const scenarioSelect = document.querySelector("#myers-scenario");
  let mode = "lines";
  let current = null;

  function plural(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
  }

  function renderLines(steps) {
    // Unified-diff style: one row per line, "−" removed, "+" added.
    const prefixes = { [EQUAL]: "  ", [DELETE]: "− ", [INSERT]: "+ " };
    const tags = { [EQUAL]: "span", [DELETE]: "del", [INSERT]: "ins" };
    const nodes = steps.map((step) => {
      const node = document.createElement(tags[step.type]);
      node.className = `myers-${step.type} myers-line`;
      node.textContent = `${prefixes[step.type]}${step.token}`;
      return node;
    });
    if (nodes.length === 0) {
      const empty = document.createElement("span");
      empty.className = "myers-empty";
      empty.textContent = "Both texts are empty.";
      nodes.push(empty);
    }
    output.replaceChildren(...nodes);
  }

  function renderInline(steps) {
    if (mode === "lines") {
      renderLines(steps);
      return;
    }
    const groups = [];
    for (const step of steps) {
      const last = groups[groups.length - 1];
      if (last && last.type === step.type) last.text += step.token;
      else groups.push({ type: step.type, text: step.token });
    }

    const tags = { [EQUAL]: "span", [DELETE]: "del", [INSERT]: "ins" };
    const nodes = groups.map((group) => {
      const node = document.createElement(tags[group.type]);
      node.className = `myers-${group.type}`;
      node.textContent = group.text;
      return node;
    });
    if (nodes.length === 0) {
      const empty = document.createElement("span");
      empty.className = "myers-empty";
      empty.textContent = "Both texts are empty.";
      nodes.push(empty);
    }
    output.replaceChildren(...nodes);
  }

  function visibleToken(token) {
    return token.replace(/\s/g, "·");
  }

  function drawGraph() {
    if (!current) return;
    const { a, b, steps } = current;
    const n = a.length;
    const m = b.length;

    if (n > GRID_LIMIT || m > GRID_LIMIT) {
      canvasWrap.hidden = true;
      graphNote.hidden = false;
      graphNote.textContent =
        `The graph is drawn for up to ${GRID_LIMIT} × ${GRID_LIMIT} tokens; this pair is ${n} × ${m}. ` +
        "The diff above still covers the whole text.";
      return;
    }
    canvasWrap.hidden = false;
    graphNote.hidden = true;

    const width = canvasWrap.clientWidth;
    if (width === 0) return;

    const roughCell = Math.floor((width - 24) / Math.max(n, 1));
    const cell = Math.max(4, Math.min(26, roughCell, Math.floor(360 / Math.max(m, 1))));
    const showLabels = mode === "chars" && cell >= 12;
    const pad = showLabels ? 18 : 6;
    const cssWidth = pad + n * cell + 6;
    const cssHeight = pad + m * cell + 6;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    canvas.setAttribute(
      "aria-label",
      `Edit graph, ${n} columns by ${m} rows, path with ${current.deletions} deletions and ${current.insertions} insertions`,
    );

    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    const px = (x) => pad + x * cell;
    const py = (y) => pad + y * cell;

    if (showLabels) {
      context.fillStyle = colors.muted;
      context.font = `${Math.min(12, cell - 2)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      a.forEach((token, x) => context.fillText(visibleToken(token), px(x) + cell / 2, pad / 2));
      b.forEach((token, y) => context.fillText(visibleToken(token), pad / 2, py(y) + cell / 2));
    }

    context.lineCap = "round";
    context.strokeStyle = colors.match;
    context.lineWidth = 1;
    context.beginPath();
    for (let y = 0; y < m; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if (a[x] !== b[y]) continue;
        context.moveTo(px(x), py(y));
        context.lineTo(px(x + 1), py(y + 1));
      }
    }
    context.stroke();

    context.fillStyle = colors.dot;
    const dotRadius = cell >= 10 ? 1.4 : 0.9;
    for (let y = 0; y <= m; y += 1) {
      for (let x = 0; x <= n; x += 1) {
        context.beginPath();
        context.arc(px(x), py(y), dotRadius, 0, Math.PI * 2);
        context.fill();
      }
    }

    context.lineWidth = Math.max(2, Math.min(4, cell / 6));
    for (const step of steps) {
      context.strokeStyle = { [EQUAL]: colors.ink, [DELETE]: colors.delete, [INSERT]: colors.insert }[step.type];
      context.beginPath();
      context.moveTo(px(step.x0), py(step.y0));
      context.lineTo(px(step.x1), py(step.y1));
      context.stroke();
    }

    context.fillStyle = colors.ink;
    for (const [x, y] of [[0, 0], [n, m]]) {
      context.beginPath();
      context.arc(px(x), py(y), 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function update() {
    const a = tokenize(beforeInput.value, mode);
    const b = tokenize(afterInput.value, mode);
    const steps = myersDiff(a, b);
    const deletions = steps.filter((step) => step.type === DELETE).length;
    const insertions = steps.filter((step) => step.type === INSERT).length;
    current = { a, b, steps, deletions, insertions };

    renderInline(steps);
    stats.textContent =
      `D = ${plural(deletions + insertions, "edit")} · ${plural(deletions, "deletion")} · ${plural(insertions, "insertion")}`;
    drawGraph();
  }

  beforeInput.addEventListener("input", update);
  afterInput.addEventListener("input", update);

  function setMode(nextMode) {
    mode = nextMode;
    for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }

  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      setMode(button.dataset.mode);
      update();
    });
  }

  scenarioSelect.addEventListener("change", () => {
    const scenario = SCENARIOS[scenarioSelect.value];
    if (!scenario) return;
    beforeInput.value = scenario.before;
    afterInput.value = scenario.after;
    setMode(scenario.mode);
    update();
  });

  beforeInput.value = SCENARIOS["purchase-order"].before;
  afterInput.value = SCENARIOS["purchase-order"].after;
  setMode(SCENARIOS["purchase-order"].mode);

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    if (section.hidden || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      drawGraph();
    });
  });

  demoActivators.myers = () => {
    update();
  };
}
