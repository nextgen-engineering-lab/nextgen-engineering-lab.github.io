(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const film = document.querySelector('#film');

  // Decorative films are silent and never navigate or receive keyboard focus.
  function install(holder) {
    const videos = Array.from(holder.querySelectorAll('video'));
    const canvas = holder.querySelector('canvas');
    const cycle = videos.length > 1;
    const failed = new Set();
    let visible = false;
    let selected = 0;
    let initialized = false;
    let tick = null;
    let frame = 0;
    let last = 0;
    const current = () => videos[selected];
    const active = () => visible && !document.hidden && !film?.open && !reduced.matches;

    function animate(now) {
      if (!active() || !tick) {
        frame = 0;
        return;
      }
      if (!last || now - last >= 1000 / 32) {
        tick(last ? Math.min(.075, (now - last) / 1000) : 0);
        last = now;
      }
      frame = requestAnimationFrame(animate);
    }

    function openRing() {
      initialized = true;
      if (!canvas || !window.createMichizane) return;
      const fallback = () => {
        tick = null;
        canvas.hidden = true;
        current().hidden = false;
        update();
      };
      try {
        tick = window.createMichizane(holder, fallback);
        current().hidden = true;
        canvas.hidden = false;
      } catch { tick = null; }
    }

    function load(video) {
      if (!video.hasAttribute('src') && video.dataset.src) video.src = video.dataset.src;
    }

    function update() {
      if (visible && !initialized) openRing();
      const play = active();
      if (!play || !tick) {
        cancelAnimationFrame(frame);
        frame = last = 0;
      } else if (!frame) {
        frame = requestAnimationFrame(animate);
      }
      for (const video of videos) {
        if (!play || tick || video !== current()) {
          if (!video.paused) video.pause();
          continue;
        }
        if (failed.has(video)) continue;
        load(video);
        video.loop = !cycle;
        video.muted = true;
        if (video.paused) video.play().catch(() => {
          // When the browser forbids autoplay, retain the opening frame.
        });
      }
    }

    function next() {
      for (let offset = 1; offset <= videos.length; offset++) {
        const index = (selected + offset) % videos.length;
        if (!failed.has(videos[index])) return index;
      }
      return -1;
    }

    function advance() {
      const index = next();
      if (index < 0) return;
      selected = index;
      videos.forEach((video, i) => video.setAttribute('aria-hidden', String(i !== index)));
      update();
    }

    if (cycle) videos.forEach((video, i) => {
      video.setAttribute('aria-hidden', String(i !== selected));
      video.addEventListener('ended', () => {
        if (i === selected) advance();
      });
      video.addEventListener('error', () => {
        failed.add(video);
        if (i === selected) advance();
      });
      video.addEventListener('timeupdate', () => {
        if (!active() || i !== selected || navigator.connection?.saveData) return;
        if (video.duration - video.currentTime < 1.8) {
          const upcoming = videos[next()];
          if (upcoming && !upcoming.hasAttribute('src')) {
            upcoming.preload = 'auto';
            load(upcoming);
          }
        }
      });
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        const entry = entries[entries.length - 1];
        visible = entry.isIntersecting && entry.intersectionRatio >= .12;
        update();
      }, {threshold: [0, .12]}).observe(holder);
    } else {
      visible = true;
      update();
    }
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pageshow', update);
    reduced.addEventListener('change', update);
    if (film) new MutationObserver(update).observe(film, {attributes:true, attributeFilter:['open']});
  }
  document.querySelectorAll('[data-motion]').forEach(install);
})();
