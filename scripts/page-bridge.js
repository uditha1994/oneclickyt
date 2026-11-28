// Runs in the page's MAIN world so it can reach YouTube's own player API
// (#movie_player). The isolated content script talks to it through DOM
// events whose payloads are JSON strings, which cross worlds safely.
(() => {
  if (window.__oneClickYTBridge) return;
  window.__oneClickYTBridge = true;

  const REQUEST = 'oneclickyt:request';
  const RESPONSE = 'oneclickyt:response';

  const player = () => document.getElementById('movie_player');

  const methods = {
    getState() {
      const p = player();
      if (!p || typeof p.getPlaybackQuality !== 'function') return null;
      const data = p.getVideoData?.() || {};
      return {
        quality: p.getPlaybackQuality(),
        qualities: (p.getAvailableQualityLevels?.() || []).filter((q) => q !== 'auto'),
        volume: p.getVolume?.(),
        muted: p.isMuted?.(),
        title: data.title || '',
        author: data.author || '',
        isAd: player()?.classList.contains('ad-showing') || false
      };
    },

    setQuality(code) {
      const p = player();
      if (!p) return false;
      p.setPlaybackQualityRange?.(code, code);
      p.setPlaybackQuality?.(code);
      return true;
    },

    setHighestQuality() {
      const p = player();
      const levels = (p?.getAvailableQualityLevels?.() || []).filter((q) => q !== 'auto');
      if (!levels.length) return null;
      methods.setQuality(levels[0]); // YouTube lists levels highest first
      return levels[0];
    },

    setVolume(volume) {
      const p = player();
      if (!p?.setVolume) return false;
      if (volume > 0) p.unMute?.();
      p.setVolume(volume);
      return true;
    },

    setSpeed(rate) {
      const p = player();
      // The player API caps at 2x; go to the media element for faster rates.
      if (rate <= 2 && p?.setPlaybackRate) {
        p.setPlaybackRate(rate);
      } else {
        const video = document.querySelector('video');
        if (!video) return false;
        video.playbackRate = rate;
      }
      return true;
    }
  };

  window.addEventListener(REQUEST, (event) => {
    let message;
    try {
      message = JSON.parse(event.detail);
    } catch {
      return;
    }
    const { id, method, args = [] } = message || {};
    if (!Object.hasOwn(methods, method)) return;

    let result = null;
    try {
      result = methods[method](...args);
    } catch {
      result = null;
    }
    window.dispatchEvent(new CustomEvent(RESPONSE, { detail: JSON.stringify({ id, result }) }));
  });
})();
