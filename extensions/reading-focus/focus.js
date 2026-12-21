(() => {
  let highlighted = null;

  const clear = () => {
    if (!highlighted) return;
    highlighted.style.outline = '';
    highlighted.style.outlineOffset = '';
    highlighted.style.borderRadius = '';
    highlighted = null;
  };

  document.addEventListener(
    'mousemove',
    (event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest('p, li, pre, blockquote, h1, h2, h3, td')
          : null;
      if (target === highlighted) return;
      clear();
      if (!target) return;
      target.style.outline = '2px solid #7cc4ff';
      target.style.outlineOffset = '4px';
      target.style.borderRadius = '4px';
      highlighted = target;
    },
    { passive: true },
  );

  document.addEventListener('mouseleave', clear);
})();
