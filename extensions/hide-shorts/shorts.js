(() => {
  const style = document.createElement('style');
  style.textContent = `
    ytd-reel-shelf-renderer,
    ytd-rich-shelf-renderer[is-shorts],
    ytd-guide-entry-renderer a[title="Shorts"],
    ytm-reel-shelf-renderer {
      display: none !important;
    }
  `;
  document.documentElement.append(style);
})();
