// Algorithm 15: text balancing by binary search on width (react-wrap-balancer's relayout),
// shown next to the browser's default wrap and native `text-wrap: balance`.
{
  algorithms.balance = {
    number: "15",
    label: "Even headlines",
    title: "Text balancing",
    description:
      "Binary-search the narrowest width that keeps the same number of lines, so a headline never ends on a lonely word.",
  };

  const section = document.querySelector("#demo-balance");
  const textInput = document.querySelector("#balance-text");
  const widthInput = document.querySelector("#balance-width");
  const widthOutput = document.querySelector("#balance-width-output");
  const searchWrapper = document.querySelector("#balance-search-wrapper");
  const searchStats = document.querySelector("#balance-search-stats");
  const nativeNote = document.querySelector("#balance-native-note");
  const panels = [...document.querySelectorAll(".balance-panel")];
  const nativeSupported = typeof CSS !== "undefined" && CSS.supports("text-wrap", "balance");

  // Same steps as react-wrap-balancer's `relayout` (src/index.tsx): reset, measure the
  // container's height, then binary-search the wrapper's max-width between half the width
  // (or the overflow width, if larger) and the full width. A width that keeps the height
  // keeps the line count, so it becomes the new upper bound. Ratio is fixed at 1 here.
  function balance(wrapper) {
    const container = wrapper.parentElement;
    wrapper.style.maxWidth = "";
    const width = container.clientWidth;
    const height = container.clientHeight;
    let lower = width / 2 - 0.25;
    let upper = width + 0.5;
    let steps = 0;
    if (!width) return { width: 0, steps };

    wrapper.style.maxWidth = `${lower}px`;
    lower = Math.max(wrapper.scrollWidth, lower);
    while (lower + 1 < upper) {
      const middle = Math.round((lower + upper) / 2);
      wrapper.style.maxWidth = `${middle}px`;
      steps += 1;
      if (container.clientHeight === height) upper = middle;
      else lower = middle;
    }
    wrapper.style.maxWidth = `${upper}px`;
    return { width: upper, full: width, steps };
  }

  // Width of each rendered line: the text node's client rects, merged by line top.
  function lineWidths(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = new Map();
    for (const rect of range.getClientRects()) {
      if (rect.width === 0) continue;
      const top = Math.round(rect.top);
      const line = lines.get(top) ?? { left: rect.left, right: rect.right };
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      lines.set(top, line);
    }
    return [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, line]) => line.right - line.left);
  }

  function renderBars(panel, widths, boxWidth) {
    const bars = panel.querySelector(".balance-bars");
    const longest = Math.max(...widths, 1);
    bars.replaceChildren(...widths.map((width) => {
      const bar = document.createElement("span");
      bar.className = "balance-bar";
      bar.style.width = `${Math.max(2, (width / boxWidth) * 100)}%`;
      return bar;
    }));
    const summary = panel.querySelector(".balance-summary");
    if (widths.length < 2) {
      summary.textContent = `${widths.length} line`;
      return;
    }
    const last = Math.round((widths[widths.length - 1] / longest) * 100);
    summary.textContent = `${widths.length} lines · last line ${last}% of the longest`;
  }

  function render() {
    if (section.hidden) return;
    const text = textInput.value.trim() || " ";
    for (const panel of panels) panel.querySelector(".balance-text").textContent = text;

    const available = panels[0].parentElement.clientWidth;
    const width = Math.min(Number(widthInput.value), available || Number(widthInput.value));
    widthOutput.value = `${Math.round(width)} px`;
    for (const panel of panels) panel.querySelector(".balance-box").style.width = `${width}px`;

    const result = balance(searchWrapper);
    searchStats.textContent = result.full
      ? `${result.steps} binary-search steps · max-width ${Math.round(result.width)} of ${Math.round(result.full)} px`
      : "";

    for (const panel of panels) {
      const textElement = panel.querySelector(".balance-text");
      renderBars(panel, lineWidths(textElement), width);
    }
  }

  nativeNote.textContent = nativeSupported
    ? "Rendered by the browser with text-wrap: balance."
    : "This browser doesn’t support text-wrap: balance, so this copy wraps normally.";

  textInput.addEventListener("input", render);
  widthInput.addEventListener("input", render);

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    if (section.hidden || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      render();
    });
  });

  // Webfont swaps change line breaks, so re-measure once fonts are ready.
  document.fonts?.ready.then(render);

  demoActivators.balance = render;
}
