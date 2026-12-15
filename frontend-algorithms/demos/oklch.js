// Algorithm 14: OKLCH color ramps + CSS gamut mapping
//
// Conversion matrices are copied from the CSS Color 4 sample code:
// https://github.com/w3c/csswg-drafts/blob/main/css-color-4/conversions.js
// (lin_sRGB_to_XYZ, XYZ_to_lin_sRGB, XYZ_to_OKLab, OKLab_to_XYZ).
// The gamut mapping follows "Binary Search Gamut Map with Local MINDE":
// https://drafts.csswg.org/css-color-4/#css-gamut-mapping
(() => {
  // ---- Pure color math -------------------------------------------------

  const multiply = (m, v) => [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];

  const LIN_SRGB_TO_XYZ = [
    [506752 / 1228815, 87881 / 245763, 12673 / 70218],
    [87098 / 409605, 175762 / 245763, 12673 / 175545],
    [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
  ];
  const XYZ_TO_LIN_SRGB = [
    [12831 / 3959, -329 / 214, -1974 / 3959],
    [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
    [705 / 12673, -2585 / 12673, 705 / 667],
  ];
  const XYZ_TO_LMS = [
    [0.8190224379967030, 0.3619062600528904, -0.1288737815209879],
    [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
    [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
  ];
  const LMS_TO_OKLAB = [
    [0.2104542683093140, 0.7936177747023054, -0.0040720430116193],
    [1.9779985324311684, -2.4285922420485799, 0.4505937096174110],
    [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
  ];
  const LMS_TO_XYZ = [
    [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
    [-0.0405757452148008, 1.1122868032803170, -0.0717110580655164],
    [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
  ];
  const OKLAB_TO_LMS = [
    [1.0000000000000000, 0.3963377773761749, 0.2158037573099136],
    [1.0000000000000000, -0.1055613458156586, -0.0638541728258133],
    [1.0000000000000000, -0.0894841775298119, -1.2914855480194092],
  ];

  // sRGB transfer functions, extended to negative values like the spec's lin_sRGB / gam_sRGB.
  const toLinear = (value) => {
    const abs = Math.abs(value);
    if (abs <= 0.04045) return value / 12.92;
    return Math.sign(value) * ((abs + 0.055) / 1.055) ** 2.4;
  };
  const toGamma = (value) => {
    const abs = Math.abs(value);
    if (abs > 0.0031308) return Math.sign(value) * (1.055 * abs ** (1 / 2.4) - 0.055);
    return 12.92 * value;
  };

  function srgbToOklab(rgb) {
    const lms = multiply(XYZ_TO_LMS, multiply(LIN_SRGB_TO_XYZ, rgb.map(toLinear)));
    return multiply(LMS_TO_OKLAB, lms.map(Math.cbrt));
  }

  function oklabToSrgb(lab) {
    const lms = multiply(OKLAB_TO_LMS, lab).map((c) => c ** 3);
    return multiply(XYZ_TO_LIN_SRGB, multiply(LMS_TO_XYZ, lms)).map(toGamma);
  }

  // Hue is undefined (NaN) for achromatic colors, as in the spec's OKLab_to_OKLCH.
  function oklabToOklch([L, a, b]) {
    const C = Math.hypot(a, b);
    let H = (Math.atan2(b, a) * 180) / Math.PI;
    if (H < 0) H += 360;
    return [L, C, C <= 0.000004 ? NaN : H];
  }

  function oklchToOklab([L, C, H]) {
    const radians = ((Number.isNaN(H) ? 0 : H) * Math.PI) / 180;
    return [L, C * Math.cos(radians), C * Math.sin(radians)];
  }

  const srgbToOklch = (rgb) => oklabToOklch(srgbToOklab(rgb));
  const oklchToSrgb = (lch) => oklabToSrgb(oklchToOklab(lch));

  // A hair of tolerance so float noise (e.g. white → 1.0000000002) still counts as in gamut.
  const GAMUT_EPSILON = 1e-6;
  const inGamut = (rgb) => rgb.every((c) => c >= -GAMUT_EPSILON && c <= 1 + GAMUT_EPSILON);
  const clip = (rgb) => rgb.map((c) => Math.min(1, Math.max(0, c)));
  const deltaEOK = (labA, labB) => Math.hypot(labA[0] - labB[0], labA[1] - labB[1], labA[2] - labB[2]);

  // Binary Search Gamut Map with Local MINDE (CSS Color 4), with sRGB as the destination.
  // Simplifications: no alpha, and the destination is always sRGB, so the
  // "destination has no gamut limits" first step is skipped. `steps` counts
  // loop iterations so the demo can show how much searching was needed.
  function gamutMap(origin) {
    const [L, C, H] = origin;
    if (L >= 1) return { rgb: [1, 1, 1], steps: 0, clippedEarly: false };
    if (L <= 0) return { rgb: [0, 0, 0], steps: 0, clippedEarly: false };

    const originRgb = oklchToSrgb(origin);
    if (inGamut(originRgb)) return { rgb: clip(originRgb), steps: 0, clippedEarly: false };

    const JND = 0.02;
    const EPSILON = 0.0001;
    const deltaToClipped = (lch, rgb) => {
      const clipped = clip(rgb);
      return { clipped, E: deltaEOK(srgbToOklab(clipped), oklchToOklab(lch)) };
    };

    let current = [L, C, H];
    let { clipped, E } = deltaToClipped(current, originRgb);
    if (E < JND) return { rgb: clipped, steps: 0, clippedEarly: true };

    let min = 0;
    let max = C;
    let minInGamut = true;
    let steps = 0;

    while (max - min > EPSILON) {
      steps += 1;
      const chroma = (min + max) / 2;
      current = [L, chroma, H];
      const rgb = oklchToSrgb(current);

      if (minInGamut && inGamut(rgb)) {
        min = chroma;
        continue;
      }

      ({ clipped, E } = deltaToClipped(current, rgb));
      if (E < JND) {
        if (JND - E < EPSILON) return { rgb: clipped, steps, clippedEarly: false };
        minInGamut = false;
        min = chroma;
      } else {
        max = chroma;
      }
    }

    return { rgb: clipped, steps, clippedEarly: false };
  }

  function hslToSrgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  }

  function srgbHue([r, g, b]) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d === 0) return 0;
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  const toHex = (rgb) =>
    `#${clip(rgb)
      .map((c) => Math.round(c * 255).toString(16).padStart(2, "0"))
      .join("")}`;

  const math = {
    srgbToOklab, oklabToSrgb, oklabToOklch, oklchToOklab, srgbToOklch, oklchToSrgb,
    inGamut, clip, deltaEOK, gamutMap, hslToSrgb, srgbHue, toHex,
  };

  // Lets the node tests require this file; `module` does not exist in the browser.
  if (typeof module === "object" && module.exports) module.exports = math;
  if (typeof document === "undefined" || typeof algorithms === "undefined") return;

  // ---- Demo ------------------------------------------------------------

  algorithms.oklch = {
    number: "14",
    label: "Perceptual color",
    title: "OKLCH color ramps",
    description:
      "Step lightness in a perceptual color space so ramps look even, then binary-search chroma to bring out-of-gamut colors back on screen.",
  };

  const hueInput = document.querySelector("#oklch-hue");
  const chromaInput = document.querySelector("#oklch-chroma");
  if (!hueInput || !chromaInput) return;

  const hueOutput = document.querySelector("#oklch-hue-output");
  const chromaOutput = document.querySelector("#oklch-chroma-output");
  const hslRamp = document.querySelector("#oklch-hsl-ramp");
  const okRamp = document.querySelector("#oklch-ok-ramp");
  const hslNote = document.querySelector("#oklch-hsl-note");
  const okNote = document.querySelector("#oklch-ok-note");
  const detail = document.querySelector("#oklch-detail");
  const presets = [...document.querySelectorAll(".oklch-preset")];

  const STEPS = 10;
  const hslLightness = Array.from({ length: STEPS }, (_, i) => 0.92 - 0.09 * i);
  const okLightness = Array.from({ length: STEPS }, (_, i) => 0.96 - 0.08 * i);

  const fmtL = (L) => L.toFixed(2);
  const fmtHue = (H) => (Number.isNaN(H) ? "none" : `${Math.round(H)}°`);

  function makeRamp(container, kind) {
    return Array.from({ length: STEPS }, (_, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "oklch-swatch";
      button.tabIndex = index === 0 ? 0 : -1;
      button.dataset.kind = kind;
      button.dataset.index = String(index);
      const label = document.createElement("span");
      label.className = "oklch-swatch-l";
      button.append(label);
      container.append(button);
      return { button, label, info: null };
    });
  }

  const ramps = { hsl: makeRamp(hslRamp, "hsl"), ok: makeRamp(okRamp, "ok") };
  let selected = { kind: "ok", index: 0 };

  function describeSwatch(swatch, info) {
    const textIsDark = info.displayL > 0.62;
    swatch.button.style.backgroundColor = info.hex;
    swatch.button.classList.toggle("is-dark-text", textIsDark);
    swatch.button.classList.toggle("is-out", info.outOfGamut);
    swatch.label.textContent = fmtL(info.displayL);
    const gamutNote = info.outOfGamut ? ", outside sRGB, gamut mapped" : "";
    swatch.button.setAttribute(
      "aria-label",
      `${info.rampName} step ${info.index + 1}: ${info.hex}, OKLCH lightness ${fmtL(info.displayL)}${gamutNote}`,
    );
    swatch.info = info;
  }

  function lightnessGaps(values) {
    const gaps = values.slice(1).map((value, i) => Math.abs(values[i] - value));
    return { min: Math.min(...gaps), max: Math.max(...gaps) };
  }

  function render() {
    const hue = Number(hueInput.value);
    const chroma = Number(chromaInput.value);
    hueOutput.textContent = `${hue}°`;
    chromaOutput.textContent = chroma.toFixed(3);

    // HSL and OKLCH hue angles differ, so borrow the HSL hue of a mid-tone OKLCH color at this hue.
    const hslHue = Math.round(srgbHue(gamutMap([0.7, 0.12, hue]).rgb));

    const hslValues = hslLightness.map((l, index) => {
      const rgb = hslToSrgb(hslHue, 1, l);
      const [L] = srgbToOklch(rgb);
      describeSwatch(ramps.hsl[index], {
        rampName: "HSL ramp", index, hex: toHex(rgb), displayL: L, outOfGamut: false,
        target: null, hslLabel: `hsl(${hslHue} 100% ${Math.round(l * 100)}%)`,
      });
      return L;
    });

    okLightness.forEach((L, index) => {
      const target = [L, chroma, hue];
      const raw = oklchToSrgb(target);
      const outOfGamut = !inGamut(raw);
      const mapped = gamutMap(target);
      const [mappedL] = srgbToOklch(mapped.rgb);
      describeSwatch(ramps.ok[index], {
        rampName: "OKLCH ramp", index, hex: toHex(mapped.rgb), displayL: outOfGamut ? mappedL : L,
        outOfGamut, target, raw, mapped,
      });
    });

    const hslGaps = lightnessGaps(hslValues);
    hslNote.textContent = `hsl(${hslHue}° 100% 92% → 11%) · L steps ${hslGaps.min.toFixed(2)}–${hslGaps.max.toFixed(2)}`;
    okNote.textContent = `oklch(0.96 → 0.24 ${chroma.toFixed(3)} ${hue}°) · L steps 0.08`;
    renderDetail();
  }

  function addChip(parent, title, hex, lines) {
    const chip = document.createElement("div");
    chip.className = "oklch-chip";
    const color = document.createElement("span");
    color.className = "oklch-chip-color";
    color.style.backgroundColor = hex;
    const copy = document.createElement("div");
    const heading = document.createElement("strong");
    heading.textContent = `${title} · ${hex}`;
    copy.append(heading);
    for (const line of lines) {
      const small = document.createElement("small");
      small.textContent = line;
      copy.append(small);
    }
    chip.append(color, copy);
    parent.append(chip);
  }

  function renderDetail() {
    const { info } = ramps[selected.kind][selected.index];
    const title = document.createElement("p");
    title.className = "oklch-detail-title";
    const chips = document.createElement("div");
    chips.className = "oklch-chips";

    if (!info.target) {
      title.textContent = `${info.rampName} · step ${info.index + 1} · ${info.hslLabel}`;
      addChip(chips, "sRGB", info.hex, [`OKLCH lightness ${fmtL(info.displayL)} — HSL colors are always in gamut.`]);
      detail.replaceChildren(title, chips);
      return;
    }

    const [L, C, H] = info.target;
    title.textContent = `${info.rampName} · step ${info.index + 1} · target oklch(${fmtL(L)} ${C.toFixed(3)} ${H}°)`;

    if (!info.outOfGamut) {
      addChip(chips, "In gamut", info.hex, ["Fits inside sRGB — no mapping needed."]);
      detail.replaceChildren(title, chips);
      return;
    }

    const clippedRgb = clip(info.raw);
    const clippedLch = srgbToOklch(clippedRgb);
    const mappedLch = srgbToOklch(info.mapped.rgb);
    const clipError = deltaEOK(srgbToOklab(clippedRgb), oklchToOklab(info.target));
    addChip(chips, "Naive clip", toHex(clippedRgb), [
      `Each channel clamped to 0–1.`,
      `L ${fmtL(clippedLch[0])} · C ${clippedLch[1].toFixed(3)} · hue ${fmtHue(clippedLch[2])}`,
      `ΔEOK from target ${clipError.toFixed(3)}`,
    ]);
    const searchLine = info.mapped.clippedEarly
      ? "Clip was already within 0.02 ΔEOK, so no search needed."
      : `${info.mapped.steps} binary-search steps on chroma.`;
    addChip(chips, "Gamut mapped", info.hex, [
      searchLine,
      `L ${fmtL(mappedLch[0])} · C ${mappedLch[1].toFixed(3)} · hue ${fmtHue(mappedLch[2])}`,
      "Chroma reduced until clipping lands within 0.02 ΔEOK of the target’s lightness and hue.",
    ]);
    detail.replaceChildren(title, chips);
  }

  function select(kind, index) {
    selected = { kind, index };
    for (const [rampKind, swatches] of Object.entries(ramps)) {
      swatches.forEach((swatch, i) => {
        const active = rampKind === kind && i === index;
        swatch.button.classList.toggle("is-selected", active);
        swatch.button.setAttribute("aria-pressed", String(active));
      });
    }
    renderDetail();
  }

  function setRovingFocus(kind, index) {
    ramps[kind].forEach((swatch, i) => {
      swatch.button.tabIndex = i === index ? 0 : -1;
    });
  }

  const rampKeyOffsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };

  for (const container of [hslRamp, okRamp]) {
    container.addEventListener("click", (event) => {
      const button = event.target.closest(".oklch-swatch");
      if (button) select(button.dataset.kind, Number(button.dataset.index));
    });
    container.addEventListener("focusin", (event) => {
      const button = event.target.closest(".oklch-swatch");
      if (!button) return;
      setRovingFocus(button.dataset.kind, Number(button.dataset.index));
      select(button.dataset.kind, Number(button.dataset.index));
    });
    container.addEventListener("pointerover", (event) => {
      const button = event.target.closest(".oklch-swatch");
      if (button) select(button.dataset.kind, Number(button.dataset.index));
    });
    container.addEventListener("keydown", (event) => {
      const button = event.target.closest(".oklch-swatch");
      if (!button) return;
      const index = Number(button.dataset.index);
      let next;
      if (event.key in rampKeyOffsets) next = Math.min(STEPS - 1, Math.max(0, index + rampKeyOffsets[event.key]));
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = STEPS - 1;
      else return;
      event.preventDefault();
      ramps[button.dataset.kind][next].button.focus();
    });
  }

  hueInput.addEventListener("input", render);
  chromaInput.addEventListener("input", render);
  for (const preset of presets) {
    preset.addEventListener("click", () => {
      hueInput.value = preset.dataset.hue;
      chromaInput.value = preset.dataset.chroma;
      render();
      const firstOut = ramps.ok.findIndex((swatch) => swatch.info.outOfGamut);
      select("ok", Math.max(0, firstOut));
    });
  }

  let rendered = false;
  demoActivators.oklch = () => {
    if (rendered) return;
    rendered = true;
    render();
    const firstOut = ramps.ok.findIndex((swatch) => swatch.info.outOfGamut);
    select("ok", Math.max(0, firstOut));
  };
})();
