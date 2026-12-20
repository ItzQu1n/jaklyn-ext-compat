(() => {
  const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

  const biggestVideo = () => {
    const videos = [...document.querySelectorAll('video')];
    if (videos.length === 0) return null;
    return videos.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  };

  const flash = (text) => {
    const host = document.createElement('jaklyn-video-speed');
    host.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;';
    const shadow = host.attachShadow({ mode: 'open' });
    const label = document.createElement('div');
    label.textContent = text;
    label.style.cssText =
      'position: fixed; top: 16px; left: 50%; transform: translateX(-50%); padding: 10px 18px; border-radius: 10px; background: rgba(18,20,26,.9); color: #fff; font: 600 20px system-ui, sans-serif;';
    shadow.append(label);
    document.documentElement.append(host);
    setTimeout(() => host.remove(), 900);
  };

  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return;
      if (!['ArrowUp', 'ArrowDown', '0'].includes(event.key)) return;

      const video = biggestVideo();
      if (!video) return;

      event.preventDefault();
      const rate = video.playbackRate || 1;
      const index = STEPS.findIndex((step) => step >= rate - 0.001);

      if (event.key === '0') {
        video.playbackRate = 1;
      } else if (event.key === 'ArrowUp') {
        video.playbackRate = STEPS[Math.min(STEPS.length - 1, index + 1)];
      } else {
        video.playbackRate = STEPS[Math.max(0, index - 1)];
      }
      flash(`${video.playbackRate.toFixed(2)}x`);
    },
    true,
  );
})();
