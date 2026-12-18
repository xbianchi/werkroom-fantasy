export function animateCounter(el, targetValue, duration = 520) {
  if (!el) return;
  const startValue = Number(el.dataset.value ?? el.textContent ?? 0) || 0;
  const endValue = Number(targetValue) || 0;
  if (startValue === endValue) {
    el.textContent = String(endValue);
    return;
  }

  const startTime = performance.now();
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function frame(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const current = Math.round(startValue + (endValue - startValue) * easeOut(progress));
    el.textContent = String(current);
    if (progress < 1) {
      requestAnimationFrame(frame);
    } else {
      el.dataset.value = String(endValue);
    }
  }
  requestAnimationFrame(frame);
}

export function transitionScreen(currentEl, nextEl, mountFn) {
  if (!currentEl || !nextEl || currentEl === nextEl) {
    mountFn?.();
    return;
  }
  currentEl.classList.add('is-leaving');
  setTimeout(() => {
    currentEl.hidden = true;
    currentEl.classList.remove('is-leaving');
    mountFn?.();
    nextEl.hidden = false;
    nextEl.classList.add('is-entering');
    setTimeout(() => nextEl.classList.remove('is-entering'), 240);
  }, 140);
}

export function applyStaggerReveal(container, selector = '.queen-orb', stepMs = 90) {
  if (!container) return;
  const nodes = [...container.querySelectorAll(selector)];
  nodes.forEach((node, idx) => {
    node.style.setProperty('--stagger', `${idx * stepMs}ms`);
    node.classList.remove('is-revealed');
    void node.offsetWidth;
    node.classList.add('is-revealed');
  });
}

export function flipReorderRows(container, mutateFn) {
  if (!container) return mutateFn?.();
  const firstRects = new Map();
  container.querySelectorAll('[data-queen-id]').forEach((row) => {
    firstRects.set(row.dataset.queenId, row.getBoundingClientRect());
  });

  mutateFn?.();

  container.querySelectorAll('[data-queen-id]').forEach((row) => {
    const prev = firstRects.get(row.dataset.queenId);
    if (!prev) return;
    const next = row.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (!dx && !dy) return;

    row.style.transition = 'none';
    row.style.transform = `translate(${dx}px, ${dy}px)`;
    void row.offsetWidth;
    row.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
    row.style.transform = '';
  });
}
