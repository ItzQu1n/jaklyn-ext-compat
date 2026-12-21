(() => {
  const style = document.createElement('style');
  style.textContent = `
    ytd-watch-flexy #secondary,
    ytd-watch-flexy #comments,
    ytd-watch-next-secondary-results-renderer,
    #related {
      display: none !important;
    }
    ytd-watch-flexy[flexy] #primary {
      max-width: 100% !important;
    }
  `;
  document.documentElement.append(style);
})();
