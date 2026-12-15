// Algorithm 08: keyed list diff with the longest increasing subsequence
{
  algorithms.lis = {
    number: "08",
    label: "Keyed lists",
    title: "Longest increasing subsequence",
    description:
      "Find the items of a reordered list that are already in the right relative order, so only the rest need to move in the DOM.",
  };

  // Patience sorting with predecessor links, O(n log n). Returns the INDICES
  // (into `arr`) of one longest strictly increasing subsequence. Same idea as
  // Vue 3's getSequence(), minus Vue's "0 means new node" special case.
  function longestIncreasingSubsequence(arr) {
    if (arr.length === 0) return [];
    const predecessors = arr.slice();
    const result = [0];

    for (let i = 1; i < arr.length; i += 1) {
      const value = arr[i];
      if (arr[result[result.length - 1]] < value) {
        predecessors[i] = result[result.length - 1];
        result.push(i);
        continue;
      }

      let low = 0;
      let high = result.length - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (arr[result[middle]] < value) low = middle + 1;
        else high = middle;
      }

      if (value < arr[result[low]]) {
        if (low > 0) predecessors[i] = result[low - 1];
        result[low] = i;
      }
    }

    let length = result.length;
    let index = result[length - 1];
    while (length-- > 0) {
      result[length] = index;
      index = predecessors[index];
    }
    return result;
  }

  // React's reconcileChildrenArray/placeChild: walk the new order and remember
  // the highest old index placed so far. Anything that was before it must move.
  function reactMoves(oldIndices) {
    const moved = new Set();
    let lastPlacedIndex = 0;
    oldIndices.forEach((oldIndex, newIndex) => {
      if (oldIndex < lastPlacedIndex) moved.add(newIndex);
      else lastPlacedIndex = oldIndex;
    });
    return moved;
  }

  const letters = "ABCDEFGHIJKL".split("");
  const list = document.querySelector("#lis-list");
  const sequence = document.querySelector("#lis-seq");
  const counter = document.querySelector("#lis-counter");
  const modeButtons = [...document.querySelectorAll(".lis-mode-button")];
  const chips = new Map();
  const runningAnimations = new WeakMap();

  let order = letters.slice();
  let mode = "vue";
  let lastDiff = null;
  let built = false;

  function createChip(letter) {
    const chip = document.createElement("li");
    chip.className = "lis-chip";
    chip.dataset.key = letter;
    const name = document.createElement("strong");
    name.textContent = letter;
    const was = document.createElement("small");
    chip.append(name, was);
    return chip;
  }

  function build() {
    for (const letter of letters) chips.set(letter, createChip(letter));
    list.replaceChildren(...order.map((letter) => chips.get(letter)));
    built = true;
    render();
  }

  function diff(previous, next) {
    const oldPosition = new Map(previous.map((key, index) => [key, index]));
    const oldIndices = next.map((key) => oldPosition.get(key));
    const stable = new Set(longestIncreasingSubsequence(oldIndices));
    const vueMoved = new Set(next.map((_, index) => index).filter((index) => !stable.has(index)));
    return { oldIndices, vueMoved, reactMoved: reactMoves(oldIndices) };
  }

  // Apply the new order the way Vue's patchKeyedChildren does: walk backwards,
  // keep LIS members where they are, insert everything else before its right neighbour.
  function patchDom(next, vueMoved) {
    for (let index = next.length - 1; index >= 0; index -= 1) {
      if (!vueMoved.has(index)) continue;
      const anchor = index + 1 < next.length ? chips.get(next[index + 1]) : null;
      list.insertBefore(chips.get(next[index]), anchor);
    }
  }

  function reorder(next) {
    if (!built) build();
    const elements = [...list.children];
    const first = new Map(elements.map((element) => [element, element.getBoundingClientRect()]));
    for (const element of elements) {
      runningAnimations.get(element)?.cancel();
      runningAnimations.delete(element);
    }

    lastDiff = diff(order, next);
    patchDom(next, lastDiff.vueMoved);
    order = next;
    render();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const element of elements) {
      const before = first.get(element);
      const after = element.getBoundingClientRect();
      const deltaX = before.left - after.left;
      const deltaY = before.top - after.top;
      if (deltaX === 0 && deltaY === 0) continue;
      const animation = element.animate(
        [
          { transform: `translate(${deltaX}px, ${deltaY}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 560, easing: "cubic-bezier(.2, .8, .2, 1)" },
      );
      runningAnimations.set(element, animation);
    }
  }

  function render() {
    const moved = lastDiff ? lastDiff[mode === "vue" ? "vueMoved" : "reactMoved"] : new Set();

    order.forEach((letter, index) => {
      const chip = chips.get(letter);
      const isMove = moved.has(index);
      chip.classList.toggle("is-move", Boolean(lastDiff) && isMove);
      chip.classList.toggle("is-stay", Boolean(lastDiff) && !isMove);
      const oldIndex = lastDiff ? lastDiff.oldIndices[index] : index;
      chip.querySelector("small").textContent = `was ${oldIndex}`;
      let status = "unchanged";
      if (lastDiff) status = isMove ? "moves" : "stays";
      chip.setAttribute("aria-label", `${letter}, previously position ${oldIndex}, ${status}`);
    });

    sequence.replaceChildren(
      ...order.map((_, index) => {
        const item = document.createElement("li");
        item.className = "lis-seq-item";
        item.textContent = String(lastDiff ? lastDiff.oldIndices[index] : index);
        if (lastDiff) item.classList.add(moved.has(index) ? "is-move" : "is-stay");
        return item;
      }),
    );

    if (!lastDiff) {
      counter.textContent = "Pick a reorder to compare. DOM moves — LIS (Vue): 0 · lastPlacedIndex (React): 0";
      return;
    }
    const keep = order.length - lastDiff.vueMoved.size;
    counter.textContent =
      `DOM moves — LIS (Vue): ${lastDiff.vueMoved.size} · lastPlacedIndex (React): ${lastDiff.reactMoved.size}` +
      ` · ${keep} of ${order.length} items are already in order`;
  }

  function shuffled(items) {
    const copy = items.slice();
    do {
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
    } while (copy.every((item, index) => item === items[index]));
    return copy;
  }

  document.querySelector("#lis-shuffle").addEventListener("click", () => reorder(shuffled(order)));
  document.querySelector("#lis-last-first").addEventListener("click", () => {
    reorder([order[order.length - 1], ...order.slice(0, -1)]);
  });
  document.querySelector("#lis-reverse").addEventListener("click", () => reorder(order.slice().reverse()));
  document.querySelector("#lis-reset").addEventListener("click", () => reorder(letters.slice()));

  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      mode = button.dataset.mode;
      for (const other of modeButtons) other.setAttribute("aria-pressed", String(other === button));
      if (built) render();
    });
  }

  demoActivators.lis = () => {
    if (!built) build();
  };
}
