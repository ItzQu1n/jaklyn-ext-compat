(() => {
  let enabled = false;

  document.addEventListener('keydown', (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() !== 'g') return;
    event.preventDefault();
    enabled = !enabled;
    document.documentElement.style.filter = enabled ? 'grayscale(1)' : '';
  });
})();
