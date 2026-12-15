// Algorithm 10: Cubic-bezier easing solver
(() => {
  algorithms.bezier = {
    number: "10",
    label: "Easing curves",
    title: "Cubic-bezier solver",
    description:
      "Find the moment t where the curve reaches the elapsed time x with Newton's method, fall back to bisection, then read off the eased progress Y(t).",
  };

  const section = document.querySelector("#demo-bezier");
  if (!section) return;

  // --- Solver -------------------------------------------------------------
  // Same recipe as WebKit's UnitBezier.h: a sampled first guess, at most four
  // Newton steps, then bisection. X(t) never decreases because x1 and x2 stay
  // in [0, 1], so bisection on [0, 1] always brackets the answer.
  const NEWTON_STEPS = 4;
  const EPSILON = 1e-7;
  const SPLINE_SAMPLES = 11;
  const BISECTION_LIMIT = 64;

  function createBezier(x1, y1, x2, y2) {
    const cx = 3 * x1;
    const bx = 3 * (x2 - x1) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * y1;
    const by = 3 * (y2 - y1) - cy;
    const ay = 1 - cy - by;

    const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
    const sampleY = (t) => ((ay * t + by) * t + cy) * t;
    const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;

    const samples = new Float64Array(SPLINE_SAMPLES);
    for (let index = 0; index < SPLINE_SAMPLES; index += 1) {
      samples[index] = sampleX(index / (SPLINE_SAMPLES - 1));
    }

    function initialGuess(x) {
      let index = 1;
      while (index < SPLINE_SAMPLES - 1 && samples[index] <= x) index += 1;
      index -= 1;
      const span = samples[index + 1] - samples[index];
      const fraction = span > 0 ? (x - samples[index]) / span : 0;
      return (index + fraction) / (SPLINE_SAMPLES - 1);
    }

    function solveT(x, stats) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;

      let t = initialGuess(x);
      let steps = 0;
      for (;;) {
        const error = sampleX(t) - x;
        if (Math.abs(error) < EPSILON) {
          if (stats) stats.newton += steps;
          return t;
        }
        if (steps === NEWTON_STEPS) break;
        const slope = slopeX(t);
        if (Math.abs(slope) < EPSILON) break;
        const next = t - error / slope;
        // Newton can overshoot out of the curve's domain; bisection is safer then.
        if (next < 0 || next > 1) break;
        t = next;
        steps += 1;
      }

      if (stats) {
        stats.newton += steps;
        stats.bisections += 1;
      }
      let low = 0;
      let high = 1;
      t = x;
      for (let index = 0; index < BISECTION_LIMIT; index += 1) {
        const value = sampleX(t);
        if (Math.abs(value - x) < EPSILON) break;
        if (value < x) low = t;
        else high = t;
        t = (low + high) / 2;
      }
      return t;
    }

    return {
      sampleX,
      sampleY,
      solveT,
      ease: (x, stats) => sampleY(solveT(x, stats)),
    };
  }

  // --- Plot geometry (SVG user units) --------------------------------------
  const SVG_NS = "http://www.w3.org/2000/svg";
  const UNIT = 180;
  const PAD = 18;
  const Y_MIN = -0.6;
  const Y_MAX = 1.6;
  const VIEW_WIDTH = UNIT + PAD * 2;
  const VIEW_HEIGHT = UNIT * (Y_MAX - Y_MIN) + PAD * 2;
  const KEY_STEP = 0.01;
  const KEY_STEP_LARGE = 0.1;
  const GRAB_RADIUS = 0.18;
  const RACE_MS = 1600;
  const STAT_SAMPLES = 200;

  const toViewX = (x) => PAD + x * UNIT;
  const toViewY = (y) => PAD + (Y_MAX - y) * UNIT;
  const round2 = (value) => Math.round(value * 100) / 100;
  const formatNumber = (value) => String(round2(value) + 0);

  const plot = section.querySelector("#bezier-plot");
  const valueOutput = section.querySelector("#bezier-value");
  const raceButton = section.querySelector("#bezier-race");
  const raceStatus = section.querySelector("#bezier-race-status");
  const cssDot = section.querySelector("#bezier-dot-css");
  const jsDot = section.querySelector("#bezier-dot-js");
  const statMid = section.querySelector("#bezier-stat-mid");
  const statNewton = section.querySelector("#bezier-stat-newton");
  const statBisect = section.querySelector("#bezier-stat-bisect");
  const statError = section.querySelector("#bezier-stat-error");
  const presetButtons = [...section.querySelectorAll("[data-bezier-preset]")];

  const points = [
    { x: 0.25, y: 0.1 },
    { x: 0.25, y: 1 },
  ];
  let raceFrame = 0;
  let dragIndex = -1;

  function svgElement(name, attributes, parent) {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    parent.append(element);
    return element;
  }

  plot.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`);

  // Unit square and quarter grid.
  svgElement("rect", {
    class: "bezier-square",
    x: toViewX(0),
    y: toViewY(1),
    width: UNIT,
    height: UNIT,
  }, plot);
  for (const step of [0.25, 0.5, 0.75]) {
    svgElement("line", { class: "bezier-grid", x1: toViewX(step), y1: toViewY(0), x2: toViewX(step), y2: toViewY(1) }, plot);
    svgElement("line", { class: "bezier-grid", x1: toViewX(0), y1: toViewY(step), x2: toViewX(1), y2: toViewY(step) }, plot);
  }
  svgElement("line", { class: "bezier-linear", x1: toViewX(0), y1: toViewY(0), x2: toViewX(1), y2: toViewY(1) }, plot);

  const arms = [
    svgElement("line", { class: "bezier-arm", x1: toViewX(0), y1: toViewY(0) }, plot),
    svgElement("line", { class: "bezier-arm", x1: toViewX(1), y1: toViewY(1) }, plot),
  ];
  const curve = svgElement("path", { class: "bezier-curve" }, plot);
  svgElement("circle", { class: "bezier-end", cx: toViewX(0), cy: toViewY(0), r: 4 }, plot);
  svgElement("circle", { class: "bezier-end", cx: toViewX(1), cy: toViewY(1), r: 4 }, plot);
  const progressMarker = svgElement("circle", { class: "bezier-progress", r: 5, cx: toViewX(0), cy: toViewY(0) }, plot);

  const handles = points.map((_, index) => {
    const group = svgElement("g", {
      class: "bezier-handle",
      tabindex: 0,
      role: "slider",
      "aria-label": `Control point ${index + 1}`,
      "aria-valuemin": 0,
      "aria-valuemax": 1,
      "data-index": index,
    }, plot);
    svgElement("circle", { class: "bezier-handle-hit", r: 18 }, group);
    svgElement("circle", { class: "bezier-handle-dot", r: 8 }, group);
    return group;
  });

  function currentBezier() {
    return createBezier(points[0].x, points[0].y, points[1].x, points[1].y);
  }

  function timingFunction() {
    const values = [points[0].x, points[0].y, points[1].x, points[1].y].map(formatNumber);
    return `cubic-bezier(${values.join(", ")})`;
  }

  function trackPosition(progress) {
    // 0 and 1 sit at 15% and 85% of the track so small overshoots stay visible.
    return `calc(${15 + 70 * progress}% - 9px)`;
  }

  function renderStats(bezier) {
    const stats = { newton: 0, bisections: 0 };
    let worst = 0;
    for (let index = 0; index < STAT_SAMPLES; index += 1) {
      const x = (index + 0.5) / STAT_SAMPLES;
      const t = bezier.solveT(x, stats);
      worst = Math.max(worst, Math.abs(bezier.sampleX(t) - x));
    }
    statMid.textContent = `y = ${bezier.ease(0.5).toFixed(4)}`;
    statNewton.textContent = (stats.newton / STAT_SAMPLES).toFixed(2);
    statBisect.textContent = `${stats.bisections} of ${STAT_SAMPLES}`;
    statError.textContent = worst === 0 ? "0" : worst.toExponential(1);
  }

  function render() {
    const [p1, p2] = points;
    curve.setAttribute(
      "d",
      `M ${toViewX(0)} ${toViewY(0)} C ${toViewX(p1.x)} ${toViewY(p1.y)}, ${toViewX(p2.x)} ${toViewY(p2.y)}, ${toViewX(1)} ${toViewY(1)}`,
    );
    points.forEach((point, index) => {
      arms[index].setAttribute("x2", toViewX(point.x));
      arms[index].setAttribute("y2", toViewY(point.y));
      handles[index].setAttribute("transform", `translate(${toViewX(point.x)} ${toViewY(point.y)})`);
      handles[index].setAttribute("aria-valuenow", formatNumber(point.x));
      handles[index].setAttribute("aria-valuetext", `x ${formatNumber(point.x)}, y ${formatNumber(point.y)}`);
    });

    const code = timingFunction();
    valueOutput.textContent = code;
    for (const button of presetButtons) {
      const preset = button.dataset.bezierPreset.split(",").map(Number);
      const active = preset.every((value, index) => value === [p1.x, p1.y, p2.x, p2.y][index]);
      button.setAttribute("aria-pressed", String(active));
    }
    renderStats(currentBezier());
  }

  function setPoint(index, x, y) {
    points[index].x = round2(Math.min(1, Math.max(0, x)));
    points[index].y = round2(Math.min(Y_MAX, Math.max(Y_MIN, y)));
    render();
  }

  // --- Pointer + keyboard -----------------------------------------------------
  function pointerToCurve(event) {
    const rect = plot.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const viewX = ((event.clientX - rect.left) / rect.width) * VIEW_WIDTH;
    const viewY = ((event.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
    return { x: (viewX - PAD) / UNIT, y: Y_MAX - (viewY - PAD) / UNIT };
  }

  plot.addEventListener("pointerdown", (event) => {
    const position = pointerToCurve(event);
    if (!position) return;
    let nearest = -1;
    let nearestDistance = GRAB_RADIUS;
    points.forEach((point, index) => {
      const distance = Math.hypot(point.x - position.x, point.y - position.y);
      if (distance <= nearestDistance) {
        nearest = index;
        nearestDistance = distance;
      }
    });
    if (nearest === -1) return;
    event.preventDefault();
    dragIndex = nearest;
    handles[nearest].focus();
    plot.setPointerCapture?.(event.pointerId);
    plot.classList.add("is-dragging");
  });

  plot.addEventListener("pointermove", (event) => {
    if (dragIndex === -1) return;
    const position = pointerToCurve(event);
    if (position) setPoint(dragIndex, position.x, position.y);
  });

  function endDrag(event) {
    if (dragIndex === -1) return;
    dragIndex = -1;
    plot.classList.remove("is-dragging");
    if (plot.hasPointerCapture?.(event.pointerId)) plot.releasePointerCapture(event.pointerId);
  }
  plot.addEventListener("pointerup", endDrag);
  plot.addEventListener("pointercancel", endDrag);

  const keyDirections = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
  };

  for (const handle of handles) {
    handle.addEventListener("keydown", (event) => {
      const direction = keyDirections[event.key];
      if (!direction) return;
      event.preventDefault();
      const index = Number(handle.dataset.index);
      const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
      setPoint(index, points[index].x + direction[0] * step, points[index].y + direction[1] * step);
    });
  }

  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      const [x1, y1, x2, y2] = button.dataset.bezierPreset.split(",").map(Number);
      points[0].x = x1;
      points[0].y = y1;
      points[1].x = x2;
      points[1].y = y2;
      render();
    });
  }

  // --- Race: real CSS transition vs. the JS solver ----------------------------
  function placeDots(progress) {
    cssDot.style.left = trackPosition(progress);
    jsDot.style.left = trackPosition(progress);
  }

  function moveMarker(x, y) {
    progressMarker.setAttribute("cx", toViewX(x));
    progressMarker.setAttribute("cy", toViewY(y));
  }

  function stopRace() {
    cancelAnimationFrame(raceFrame);
    raceFrame = 0;
    section.classList.remove("is-racing");
  }

  raceButton.addEventListener("click", () => {
    stopRace();
    const bezier = currentBezier();
    const code = timingFunction();

    cssDot.style.transition = "none";
    placeDots(0);
    moveMarker(0, 0);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      placeDots(1);
      moveMarker(1, 1);
      raceStatus.textContent = "Reduced motion is on, so both dots jump straight to the end.";
      return;
    }

    void cssDot.offsetWidth; // commit the start position before the transition begins
    cssDot.style.transition = `left ${RACE_MS}ms ${code}`;
    cssDot.style.left = trackPosition(1);
    section.classList.add("is-racing");
    raceStatus.textContent = `Racing with ${code}…`;

    const start = performance.now();
    const frame = (now) => {
      if (section.hidden) {
        stopRace();
        return;
      }
      const x = Math.min(1, Math.max(0, (now - start) / RACE_MS));
      const y = bezier.ease(x);
      jsDot.style.left = trackPosition(y);
      moveMarker(x, y);
      if (x < 1) {
        raceFrame = requestAnimationFrame(frame);
      } else {
        stopRace();
        raceStatus.textContent = "Finished. Run it again with a different curve.";
      }
    };
    raceFrame = requestAnimationFrame(frame);
  });

  placeDots(0);
  // The SVG scales with its viewBox, so showing the demo or resizing the
  // window needs no measuring; the activator just makes sure it is current.
  demoActivators.bezier = () => render();
})();
