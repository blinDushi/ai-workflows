// Algorithm 13: Cooperative time-slicing (the idea behind React's Scheduler)
{
  algorithms.slicing = {
    number: "13",
    label: "Responsive work",
    title: "Cooperative time-slicing",
    description:
      "Split a long task into small chunks and yield to the browser after a few milliseconds, so input and animation stay smooth while the work finishes.",
  };

  // slicing-core:start
  const TOTAL_ITEMS = 200000;
  const BATCH_SIZE = 100; // check the clock every 100 items, not every item
  const BUDGET_MS = 5; // React's Scheduler: frameYieldMs = 5

  // Deliberately CPU-bound: fill, sort and fold a small array a few times.
  const scratch = new Float64Array(24);
  function processItem(i) {
    let seed = (i * 2654435761) >>> 0;
    let acc = 0;
    for (let round = 0; round < 8; round++) {
      for (let k = 0; k < scratch.length; k++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        scratch[k] = seed / 4294967296;
      }
      scratch.sort();
      for (let k = 0; k < scratch.length; k++) {
        acc += Math.sqrt(scratch[k]) * Math.sin(k + round) + Math.atan2(scratch[k], k + 1);
      }
    }
    return acc;
  }

  // A job is called repeatedly; it does one small batch and returns false when finished.
  // MessageChannel posts a macrotask without setTimeout's ≥4 ms clamp on nested calls.
  function createScheduler({ budget = BUDGET_MS, now = () => performance.now(), onChunk } = {}) {
    const channel = new MessageChannel();
    let job = null;
    channel.port1.onmessage = () => {
      if (!job) return;
      const start = now();
      const deadline = start + budget;
      while (job && now() < deadline) {
        if (job() === false) job = null;
      }
      onChunk?.(now() - start, job === null);
      if (job) channel.port2.postMessage(null);
    };
    return {
      schedule(fn) {
        job = fn;
        channel.port2.postMessage(null);
      },
      cancel() {
        job = null;
      },
      get busy() {
        return job !== null;
      },
    };
  }

  function createBatchJob(total, batchSize, work) {
    const state = { processed: 0, checksum: 0 };
    state.step = () => {
      const end = Math.min(state.processed + batchSize, total);
      for (let i = state.processed; i < end; i++) state.checksum += work(i);
      state.processed = end;
      return end < total;
    };
    return state;
  }
  // slicing-core:end

  const section = document.querySelector("#demo-slicing");
  const runButton = document.querySelector("#slicing-run");
  const cancelButton = document.querySelector("#slicing-cancel");
  const statusText = document.querySelector("#slicing-status");
  const statsText = document.querySelector("#slicing-stats");
  const progress = document.querySelector("#slicing-progress");
  const progressFill = document.querySelector("#slicing-progress-fill");
  const track = document.querySelector("#slicing-track");
  const ball = document.querySelector("#slicing-ball");
  const clock = document.querySelector("#slicing-clock");
  const chart = document.querySelector("#slicing-chart");
  const chartContext = chart.getContext("2d");
  const modeInputs = [...section.querySelectorAll('input[name="slicing-mode"]')];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const numberFormat = new Intl.NumberFormat("en-US");

  const FRAME_HISTORY = 120;
  const SLOW_FRAME_MS = 50;
  const CHART_MAX_MS = 100;
  const frames = [];

  let meterRunning = false;
  let lastFrameTime = 0;
  let clockStart = 0;
  let trackRange = 0;
  let chartSize = { width: 0, height: 0 };
  let run = null; // { mode, job, start, chunks, chunkTotal, longestFrame, done, measuring }
  let shownPercent = -1;

  const scheduler = createScheduler({
    onChunk(duration, finished) {
      if (!run || run.mode !== "sliced") return;
      run.chunks += 1;
      run.chunkTotal += duration;
      if (finished) finishRun("Done");
    },
  });

  function formatMs(ms) {
    return ms < 10 ? `${ms.toFixed(1)} ms` : `${numberFormat.format(Math.round(ms))} ms`;
  }

  function renderStats() {
    if (!run) return;
    const chunkWord = run.chunks === 1 ? "chunk" : "chunks";
    const average = run.chunks ? run.chunkTotal / run.chunks : 0;
    const longest = run.longestFrame ? formatMs(run.longestFrame) : "measuring…";
    statsText.textContent = `${numberFormat.format(run.chunks)} ${chunkWord} · avg ${formatMs(average)} · longest frame ${longest}`;
  }

  function renderProgress() {
    const processed = run ? run.job.processed : 0;
    const percent = Math.round((processed / TOTAL_ITEMS) * 100);
    progressFill.style.transform = `scaleX(${processed / TOTAL_ITEMS})`;
    if (percent !== shownPercent) {
      shownPercent = percent;
      progress.setAttribute("aria-valuenow", String(percent));
    }
  }

  function setBusy(busy, mode) {
    runButton.disabled = busy;
    cancelButton.disabled = !(busy && mode === "sliced");
    for (const input of modeInputs) input.disabled = busy;
  }

  function finishRun(label) {
    run.done = true;
    const elapsed = performance.now() - run.start;
    const percent = Math.round((run.job.processed / TOTAL_ITEMS) * 100);
    statusText.textContent =
      label === "Done" ? `Done in ${formatMs(elapsed)}` : `Cancelled at ${percent}%`;
    setBusy(false);
    const focusLost = !document.activeElement || document.activeElement === document.body;
    if (run.refocus && focusLost) runButton.focus();
    renderProgress();
    renderStats();
  }

  async function startRun() {
    const mode = modeInputs.find((input) => input.checked).value;
    run = {
      mode,
      job: createBatchJob(TOTAL_ITEMS, BATCH_SIZE, processItem),
      start: 0,
      chunks: 0,
      chunkTotal: 0,
      longestFrame: 0,
      done: false,
      measuring: true,
      // The run button is disabled while busy, which drops its focus; give it back afterwards.
      refocus: document.activeElement === runButton,
    };
    setBusy(true, mode);
    statusText.textContent = "Working…";
    statsText.textContent = "Running…";
    renderProgress();

    if (mode === "sliced") {
      run.start = performance.now();
      scheduler.schedule(run.job.step);
      return;
    }

    // Let "Working…" paint first: wait for the next frame, then one more task.
    const current = run;
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    if (run !== current) return;
    current.start = performance.now();
    while (current.job.step()) {
      // Blocking: the whole loop runs without ever returning to the browser.
    }
    current.chunks = 1;
    current.chunkTotal = performance.now() - current.start;
    finishRun("Done");
  }

  function cancelRun() {
    if (!run || run.done || run.mode !== "sliced") return;
    scheduler.cancel();
    const hadFocus = document.activeElement === cancelButton;
    finishRun("Cancelled");
    // Cancel becomes disabled, so hand focus to the run button instead of losing it.
    if (hadFocus) runButton.focus();
  }

  function measureLayout() {
    trackRange = Math.max(0, track.clientWidth - ball.offsetWidth - 16);
    const rect = chart.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (!width || !height || (width === chartSize.width && height === chartSize.height)) return;
    const dpr = window.devicePixelRatio || 1;
    chart.width = Math.round(width * dpr);
    chart.height = Math.round(height * dpr);
    chartContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    chartSize = { width, height };
  }

  function drawChart() {
    const { width, height } = chartSize;
    if (!width) return;
    chartContext.clearRect(0, 0, width, height);
    const yFor = (ms) => height - (Math.min(ms, CHART_MAX_MS) / CHART_MAX_MS) * (height - 4);

    chartContext.strokeStyle = "rgba(255, 253, 246, 0.16)";
    chartContext.lineWidth = 1;
    chartContext.beginPath();
    chartContext.moveTo(0, Math.round(yFor(16.7)) + 0.5);
    chartContext.lineTo(width, Math.round(yFor(16.7)) + 0.5);
    chartContext.stroke();

    chartContext.strokeStyle = "rgba(255, 128, 87, 0.55)";
    chartContext.setLineDash([4, 4]);
    chartContext.beginPath();
    chartContext.moveTo(0, Math.round(yFor(SLOW_FRAME_MS)) + 0.5);
    chartContext.lineTo(width, Math.round(yFor(SLOW_FRAME_MS)) + 0.5);
    chartContext.stroke();
    chartContext.setLineDash([]);

    const slot = width / FRAME_HISTORY;
    const barWidth = Math.max(1, slot - 1);
    const offset = FRAME_HISTORY - frames.length;
    frames.forEach((ms, i) => {
      chartContext.fillStyle = ms > SLOW_FRAME_MS ? "#ff8057" : "#baff3f";
      const y = yFor(ms);
      chartContext.fillRect((offset + i) * slot, y, barWidth, height - y);
    });

    chartContext.fillStyle = "rgba(255, 253, 246, 0.6)";
    chartContext.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    chartContext.fillText("50 ms", 4, yFor(SLOW_FRAME_MS) - 4);
  }

  function tick(now) {
    if (section.hidden) {
      // Leaving the tab stops both the meter and any sliced work.
      meterRunning = false;
      if (run && !run.done && run.mode === "sliced") cancelRun();
      return;
    }
    if (lastFrameTime) {
      const delta = now - lastFrameTime;
      frames.push(delta);
      if (frames.length > FRAME_HISTORY) frames.shift();
      if (run && run.measuring) {
        run.longestFrame = Math.max(run.longestFrame, delta);
        if (run.done) {
          // This frame includes the end of the work, so the measurement is complete.
          run.measuring = false;
          renderStats();
        }
      }
    }
    lastFrameTime = now;

    const seconds = (now - clockStart) / 1000;
    clock.textContent = `${seconds.toFixed(1)} s`;
    const swing = reducedMotion.matches ? 0 : (1 - Math.cos(seconds * Math.PI)) / 2;
    ball.style.transform = `translateX(${(swing * trackRange).toFixed(1)}px)`;
    if (run && !run.done) renderProgress();
    drawChart();
    requestAnimationFrame(tick);
  }

  function startMeter() {
    measureLayout();
    if (meterRunning) return;
    meterRunning = true;
    lastFrameTime = 0; // don't count the time spent on another tab as one long frame
    if (!clockStart) clockStart = performance.now();
    requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", () => {
    lastFrameTime = 0;
  });
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(measureLayout);
    observer.observe(chart);
    observer.observe(track);
  } else window.addEventListener("resize", measureLayout);

  runButton.addEventListener("click", startRun);
  cancelButton.addEventListener("click", cancelRun);

  demoActivators.slicing = startMeter;
}
