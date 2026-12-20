(() => {
  const SPEEDS = [1, 2, 4];
  let running = false;
  let speedIndex = 1;
  let frame = 0;

  const tick = () => {
    if (!running) return;
    window.scrollBy(0, SPEEDS[speedIndex]);
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      running = false;
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const toggle = () => {
    running = !running;
    if (running) {
      frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
    }
  };

  document.addEventListener('keydown', (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() !== 's') return;
    event.preventDefault();

    if (event.shiftKey && running) {
      // Alt+Shift+S cycles the speed while scrolling.
      speedIndex = (speedIndex + 1) % SPEEDS.length;
      return;
    }
    toggle();
  });
})();
