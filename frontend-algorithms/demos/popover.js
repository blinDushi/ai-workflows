// Algorithm 11: Popover collision handling (flip + shift)
(() => {
  algorithms.popover = {
    number: "11",
    label: "Smart positioning",
    title: "Popover collisions",
    description:
      "Measure how far a floating element overflows each edge, flip it to the opposite side when it doesn't fit, then shift it along the anchor to stay inside.",
  };

  const section = document.querySelector("#demo-popover");
  if (!section) return;

  // --- Positioning (pure: plain rects in, coordinates out) ------------------
  const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
  const SIDES = ["top", "right", "bottom", "left"];
  const GAP = 10; // space between anchor and popover
  const PADDING = 8; // keep this far from the boundary edges
  const ARROW_INSET = 12; // keep the arrow off the rounded corners

  const isVertical = (placement) => placement === "top" || placement === "bottom";

  function coordsFor(placement, anchor, size) {
    const centerX = anchor.left + anchor.width / 2;
    const centerY = anchor.top + anchor.height / 2;
    if (placement === "top") return { x: centerX - size.width / 2, y: anchor.top - GAP - size.height };
    if (placement === "bottom") return { x: centerX - size.width / 2, y: anchor.top + anchor.height + GAP };
    if (placement === "left") return { x: anchor.left - GAP - size.width, y: centerY - size.height / 2 };
    return { x: anchor.left + anchor.width + GAP, y: centerY - size.height / 2 };
  }

  // Positive = that many pixels are clipped on that side.
  function detectOverflow(coords, size, boundary) {
    return {
      top: boundary.top + PADDING - coords.y,
      right: coords.x + size.width - (boundary.right - PADDING),
      bottom: coords.y + size.height - (boundary.bottom - PADDING),
      left: boundary.left + PADDING - coords.x,
    };
  }

  const totalOverflow = (overflow) => SIDES.reduce((sum, side) => sum + Math.max(0, overflow[side]), 0);

  function computePopover({ anchor, size, boundary, placement, flip, shift }) {
    const preferredOverflow = detectOverflow(coordsFor(placement, anchor, size), size, boundary);
    let resolved = placement;
    let reason = "fits";

    if (flip && preferredOverflow[placement] > 0) {
      const opposite = OPPOSITE[placement];
      const oppositeOverflow = detectOverflow(coordsFor(opposite, anchor, size), size, boundary);
      if (oppositeOverflow[opposite] <= 0) {
        resolved = opposite;
        reason = "flipped";
      } else {
        // Neither side fits: keep whichever clips the fewest pixels in total.
        resolved = totalOverflow(oppositeOverflow) < totalOverflow(preferredOverflow) ? opposite : placement;
        reason = "best-fit";
      }
    } else if (preferredOverflow[placement] > 0) {
      reason = "clipped";
    }

    const coords = coordsFor(resolved, anchor, size);
    let shiftBy = 0;
    if (shift) {
      // Slide along the anchor's edge. If the popover is bigger than the
      // boundary, the start edge wins (same as Floating UI's clamp).
      const axis = isVertical(resolved) ? "x" : "y";
      const length = axis === "x" ? size.width : size.height;
      const min = (axis === "x" ? boundary.left : boundary.top) + PADDING;
      const max = (axis === "x" ? boundary.right : boundary.bottom) - PADDING - length;
      const clamped = Math.max(min, Math.min(coords[axis], max));
      shiftBy = clamped - coords[axis];
      coords[axis] = clamped;
    }

    // The arrow points at the anchor's center, wherever shift moved the box.
    const anchorCenter = isVertical(resolved)
      ? anchor.left + anchor.width / 2 - coords.x
      : anchor.top + anchor.height / 2 - coords.y;
    const arrowLength = isVertical(resolved) ? size.width : size.height;
    const arrow = Math.max(ARROW_INSET, Math.min(anchorCenter, arrowLength - ARROW_INSET));

    return {
      placement: resolved,
      reason,
      x: coords.x,
      y: coords.y,
      shift: shiftBy,
      arrow,
      preferredOverflow,
      finalOverflow: detectOverflow(coords, size, boundary),
    };
  }

  // --- DOM -------------------------------------------------------------------
  const stage = section.querySelector("#popover-stage");
  const anchorButton = section.querySelector("#popover-anchor");
  const tip = section.querySelector("#popover-tip");
  const tipPlacement = section.querySelector("#popover-tip-placement");
  const arrow = section.querySelector("#popover-arrow");
  const placementSelect = section.querySelector("#popover-placement");
  const flipInput = section.querySelector("#popover-flip");
  const shiftInput = section.querySelector("#popover-shift");
  const preferredLabel = section.querySelector("#popover-preferred");
  const resolvedLabel = section.querySelector("#popover-resolved");
  const reasonLabel = section.querySelector("#popover-reason");
  const overflowCells = Object.fromEntries(
    SIDES.map((side) => [side, section.querySelector(`#popover-overflow-${side}`)]),
  );

  const KEY_STEP = 8;
  const KEY_STEP_LARGE = 32;
  const keyDirections = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  // Anchor center as a fraction of the stage, so resizing keeps it in place.
  const anchorPosition = { x: 0.5, y: 0.16 };
  let drag = null;

  const reasonText = {
    fits: () => "Preferred side fits.",
    flipped: () => "Flipped: the preferred side would clip.",
    "best-fit": () => "Neither side fits, so it keeps the one that clips least.",
    clipped: () => "Flip is off, so it stays on the preferred side and clips.",
  };

  function stageSize() {
    return { width: stage.clientWidth, height: stage.clientHeight };
  }

  function placeAnchor() {
    const { width, height } = stageSize();
    const halfWidth = anchorButton.offsetWidth / 2;
    const halfHeight = anchorButton.offsetHeight / 2;
    const centerX = Math.max(halfWidth, Math.min(anchorPosition.x * width, width - halfWidth));
    const centerY = Math.max(halfHeight, Math.min(anchorPosition.y * height, height - halfHeight));
    anchorButton.style.left = `${centerX - halfWidth}px`;
    anchorButton.style.top = `${centerY - halfHeight}px`;
  }

  // Rect of an element relative to the stage's inner (padding) box.
  function relativeRect(element) {
    const stageRect = stage.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const originX = stageRect.left + stage.clientLeft;
    const originY = stageRect.top + stage.clientTop;
    return { left: rect.left - originX, top: rect.top - originY, width: rect.width, height: rect.height };
  }

  function update() {
    placeAnchor();
    const { width, height } = stageSize();
    const placement = placementSelect.value;
    const result = computePopover({
      anchor: relativeRect(anchorButton),
      // offsetWidth/Height ignore transforms, so the entrance animation can't skew them.
      size: { width: tip.offsetWidth, height: tip.offsetHeight },
      boundary: { top: 0, left: 0, right: width, bottom: height },
      placement,
      flip: flipInput.checked,
      shift: shiftInput.checked,
    });

    tip.dataset.placement = result.placement;
    tip.style.left = `${Math.round(result.x)}px`;
    tip.style.top = `${Math.round(result.y)}px`;
    arrow.style.left = "";
    arrow.style.top = "";
    arrow.style[isVertical(result.placement) ? "left" : "top"] = `${Math.round(result.arrow)}px`;
    tipPlacement.textContent = result.placement;

    preferredLabel.textContent = placement;
    for (const side of SIDES) {
      const value = Math.round(result.preferredOverflow[side]);
      overflowCells[side].textContent = String(value);
      overflowCells[side].classList.toggle("is-over", value > 0);
    }

    const shifted = Math.round(result.shift);
    resolvedLabel.textContent = result.placement;
    reasonLabel.textContent = shifted === 0
      ? reasonText[result.reason]()
      : `${reasonText[result.reason]()} Shifted ${Math.abs(shifted)}px.`;
    section.classList.toggle("popover-is-clipped", totalOverflow(result.finalOverflow) > 0);
  }

  function moveAnchorTo(centerX, centerY) {
    const { width, height } = stageSize();
    if (!width || !height) return;
    anchorPosition.x = Math.max(0, Math.min(centerX / width, 1));
    anchorPosition.y = Math.max(0, Math.min(centerY / height, 1));
    update();
  }

  function anchorCenter() {
    const rect = relativeRect(anchorButton);
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  anchorButton.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    anchorButton.focus();
    const stageRect = stage.getBoundingClientRect();
    const center = anchorCenter();
    drag = {
      offsetX: event.clientX - stageRect.left - stage.clientLeft - center.x,
      offsetY: event.clientY - stageRect.top - stage.clientTop - center.y,
    };
    anchorButton.setPointerCapture?.(event.pointerId);
    stage.classList.add("is-dragging");
  });

  anchorButton.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const stageRect = stage.getBoundingClientRect();
    moveAnchorTo(
      event.clientX - stageRect.left - stage.clientLeft - drag.offsetX,
      event.clientY - stageRect.top - stage.clientTop - drag.offsetY,
    );
  });

  function endDrag(event) {
    if (!drag) return;
    drag = null;
    stage.classList.remove("is-dragging");
    if (anchorButton.hasPointerCapture?.(event.pointerId)) anchorButton.releasePointerCapture(event.pointerId);
  }
  anchorButton.addEventListener("pointerup", endDrag);
  anchorButton.addEventListener("pointercancel", endDrag);

  anchorButton.addEventListener("keydown", (event) => {
    const direction = keyDirections[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const center = anchorCenter();
    moveAnchorTo(center.x + direction[0] * step, center.y + direction[1] * step);
  });

  for (const control of [placementSelect, flipInput, shiftInput]) {
    control.addEventListener("change", update);
  }

  // The stage changes size when the window resizes or the side panel collapses.
  const updateIfVisible = () => {
    if (!section.hidden) update();
  };
  if ("ResizeObserver" in window) new ResizeObserver(updateIfVisible).observe(stage);
  else window.addEventListener("resize", updateIfVisible);

  demoActivators.popover = update;
})();
