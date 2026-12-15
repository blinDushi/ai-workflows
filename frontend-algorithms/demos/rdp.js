// Algorithm 12: Ramer–Douglas–Peucker line simplification
{
  algorithms.rdp = {
    number: "12",
    label: "Lean geometry",
    title: "Line simplification",
    description:
      "Ramer–Douglas–Peucker keeps only the points that stray farther than a tolerance from the chord between endpoints, so long strokes shrink to a handful of points.",
  };

  // rdp-core:start
  // Squared distance from p to the segment a–b (not the infinite line through them).
  function segDist2(p, a, b) {
    let x = a.x;
    let y = a.y;
    let dx = b.x - x;
    let dy = b.y - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b.x;
        y = b.y;
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p.x - x;
    dy = p.y - y;
    return dx * dx + dy * dy;
  }

  // Marker array + explicit stack instead of recursion, so a stroke with
  // thousands of points can't overflow the call stack.
  function rdp(points, epsilon) {
    if (points.length < 3) return points.slice();
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const epsilon2 = epsilon * epsilon;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [first, last] = stack.pop();
      let max = epsilon2;
      let index = -1;
      for (let i = first + 1; i < last; i++) {
        const d = segDist2(points[i], points[first], points[last]);
        if (d > max) {
          max = d;
          index = i;
        }
      }
      if (index > -1) {
        keep[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }
    return points.filter((_, i) => keep[i]);
  }
  // rdp-core:end

  const section = document.querySelector("#demo-rdp");
  const stage = document.querySelector("#rdp-stage");
  const canvas = document.querySelector("#rdp-canvas");
  const context = canvas.getContext("2d");
  const emptyNote = document.querySelector("#rdp-empty");
  const readout = document.querySelector("#rdp-readout");
  const epsilonInput = document.querySelector("#rdp-epsilon");
  const epsilonOutput = document.querySelector("#rdp-epsilon-output");
  const numberFormat = new Intl.NumberFormat("en-US");

  let points = [];
  let size = { width: 0, height: 0 };
  let drawingPointer = null;
  let frameRequested = false;

  // A deterministic, slightly jittery loop-de-loop: 512 points in 0..1 space.
  function samplePoints(width, height) {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    const count = 512;
    const result = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const loop = Math.sin(t * Math.PI * 7);
      const x = 0.08 + 0.84 * t + 0.045 * Math.cos(t * Math.PI * 7);
      const y = 0.5 + 0.26 * Math.sin(t * Math.PI * 2.2) * (0.7 + 0.3 * loop) - 0.1 * loop;
      result.push({ x: x * width + random() * 1.2, y: y * height + random() * 1.2 });
    }
    return result;
  }

  function measure() {
    const rect = stage.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (!width || !height) return false;
    if (width !== size.width || height !== size.height) {
      // Keep an existing stroke in the same relative place when the stage resizes.
      if (size.width && size.height && points.length) {
        const sx = width / size.width;
        const sy = height / size.height;
        points = points.map((p) => ({ x: p.x * sx, y: p.y * sy }));
      }
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { width, height };
    }
    return true;
  }

  function strokePath(list) {
    context.beginPath();
    list.forEach((p, i) => (i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)));
    context.stroke();
  }

  function render() {
    frameRequested = false;
    if (section.hidden || !measure()) return;
    const epsilon = Number(epsilonInput.value);
    const simplified = rdp(points, epsilon);

    context.clearRect(0, 0, size.width, size.height);
    context.lineCap = "round";
    context.lineJoin = "round";

    context.strokeStyle = "rgba(17, 26, 24, 0.22)";
    context.lineWidth = 6;
    strokePath(points);

    context.strokeStyle = "#111a18";
    context.lineWidth = 2.5;
    strokePath(simplified);

    context.fillStyle = "#baff3f";
    context.strokeStyle = "#111a18";
    context.lineWidth = 1.5;
    for (const p of simplified) {
      context.beginPath();
      context.arc(p.x, p.y, 4, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }

    emptyNote.hidden = points.length > 0;
    epsilonOutput.textContent = `${epsilon} px`;
    if (points.length < 2) {
      readout.textContent = "Draw a stroke to simplify it";
      return;
    }
    const saved = Math.round((1 - simplified.length / points.length) * 100);
    readout.textContent = `${numberFormat.format(points.length)} → ${numberFormat.format(simplified.length)} points (${saved}% fewer)`;
  }

  function requestRender() {
    if (frameRequested) return;
    frameRequested = true;
    requestAnimationFrame(render);
  }

  function loadSample() {
    if (!measure()) return;
    points = samplePoints(size.width, size.height);
    requestRender();
  }

  function localPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function addPoint(point) {
    const last = points[points.length - 1];
    if (last && last.x === point.x && last.y === point.y) return;
    points.push(point);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drawingPointer !== null) return;
    drawingPointer = event.pointerId;
    canvas.setPointerCapture?.(event.pointerId);
    points = [localPoint(event)];
    event.preventDefault();
    requestRender();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drawingPointer) return;
    // Coalesced events recover the samples the browser merged between frames.
    const samples = event.getCoalescedEvents?.() ?? [];
    for (const sample of samples.length ? samples : [event]) addPoint(localPoint(sample));
    requestRender();
  });

  function endStroke(event) {
    if (event.pointerId !== drawingPointer) return;
    drawingPointer = null;
    requestRender();
  }
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);

  epsilonInput.addEventListener("input", requestRender);
  document.querySelector("#rdp-sample").addEventListener("click", loadSample);
  document.querySelector("#rdp-clear").addEventListener("click", () => {
    points = [];
    requestRender();
  });

  if ("ResizeObserver" in window) new ResizeObserver(requestRender).observe(stage);
  else window.addEventListener("resize", requestRender);

  demoActivators.rdp = () => {
    // The stage measures 0×0 while hidden, so the sample waits for the first visit.
    if (!points.length && !size.width) loadSample();
    else requestRender();
  };
}
