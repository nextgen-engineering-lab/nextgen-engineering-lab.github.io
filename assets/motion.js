(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const film = document.querySelector('#film');
  const visibility = new Map();
  const observer = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    for (const entry of entries) visibility.get(entry.target)(entry.intersectionRatio);
  }, {threshold: [0, .2, .45]});
  let queue = Promise.resolve();

  // Share the connection between adjacent clips. Let the browser finish
  // fetching the current one before starting another on the same page.
  function enqueue(video, load) {
    queue = queue.then(() => new Promise(resolve => {
      const events = ['suspend', 'error', 'pause'];
      const deadline = setTimeout(finish, (navigator.connection?.downlink || Infinity) < 1.25 ? 15000 : 7500);
      function finish() {
        clearTimeout(deadline);
        events.forEach(type => video.removeEventListener(type, finish));
        resolve();
      }
      events.forEach(type => video.addEventListener(type, finish));
      if (!load()) finish();
    }));
  }

  // Pick a single file once. Resizing or rotating a phone must not restart the movie.
  function source(video) {
    const {src, mobile, lite} = video.dataset;
    if (!lite) return src;
    const network = navigator.connection;
    const speed = network?.downlink || Infinity;
    // Measure the rendered movie, including the extra pixels on a Retina screen.
    const width = video.clientWidth || video.width;
    const pixels = width * Math.min(window.devicePixelRatio || 1, 3);
    if (network?.saveData || /2g/.test(network?.effectiveType) || speed < 1.25) return lite;
    if (mobile) {
      // The drone scene needs roughly twice the average bitrate. Reserve
      // 1080p for dense displays with known headroom, even on a wide desktop.
      if (network?.effectiveType === '3g' || navigator.deviceMemory <= 2 ||
          navigator.hardwareConcurrency <= 2) return lite;
      return pixels > 1380 && network?.downlink >= 4.5 ? src : mobile;
    }
    // Small cards share bandwidth. Only downsize when the extra pixels won't show.
    return pixels < 530 || speed < 1.85 ? lite : src;
  }

  function install(holder) {
    const video = holder.querySelector('video');
    const canvas = holder.querySelector('canvas');
    const inView = canvas ? .45 : .2;
    let visible = false;
    let initialized = false;
    let tick = null;
    let frame = 0;
    let last = 0;
    let buffering = false;
    let queued = false;
    const active = () => visible && !document.hidden && !film?.open && !reduced.matches;

    // Keep the matching poster until a short lead is available. Some browsers
    // defer the first media request until play(), so don't wait indefinitely.
    function bufferStart() {
      buffering = true;
      const speed = navigator.connection?.downlink || Infinity;
      // On slow links the first card also shares the connection with fonts and posters.
      const hero = !!video.dataset.mobile;
      const slowCard = !hero && speed < 1.25;
      const lead = hero ? 3 : slowCard ? 3.4 : speed < 2 ? 2 : .8;
      const timeout = hero ? 2800 : slowCard ? 6800 : speed < 2 ? 2800 : 1600;
      const deadline = setTimeout(begin, timeout);
      // Safari can suspend after metadata alone. Check the actual lead,
      // with a bounded fallback for browsers that require play() to load.
      const suspended = hero ? check : begin;
      function begin() {
        clearTimeout(deadline);
        video.removeEventListener('progress', check);
        video.removeEventListener('canplay', check);
        video.removeEventListener('suspend', suspended);
        buffering = false;
        update();
      }
      function check() {
        if (video.buffered.length && video.buffered.end(0) >= lead) begin();
      }
      video.addEventListener('progress', check);
      video.addEventListener('canplay', check);
      video.addEventListener('suspend', suspended);
    }

    function start() {
      queued = false;
      if (!active()) return false;
      video.loop = true;
      video.muted = true;
      video.preload = 'auto';
      video.src = source(video);
      if (video.dataset.lite) bufferStart();
      else update();
      return true;
    }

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
      if (!window.createMichizane) return;
      const fallback = () => {
        tick = null;
        canvas.hidden = true;
        video.hidden = false;
        update();
      };
      try {
        tick = window.createMichizane(holder, fallback);
        video.hidden = true;
        canvas.hidden = false;
      } catch { tick = null; }
    }

    function update() {
      if (visible && canvas && !initialized) openRing();
      const play = active();
      if (!play || !tick) {
        cancelAnimationFrame(frame);
        frame = last = 0;
      } else if (!frame) {
        frame = requestAnimationFrame(animate);
      }
      if (!play || tick) {
        if (!video.paused) video.pause();
        return;
      }
      if (!video.hasAttribute('src')) {
        if (queued) return;
        if (holder.classList.contains('clip')) {
          queued = true;
          enqueue(video, start);
        } else start();
        return;
      }
      if (buffering) return;
      if (video.paused) video.play().catch(() => {
        // The poster stays visible when autoplay is disabled.
      });
    }

    // Retry with the smallest rendition if the selected video cannot load or decode.
    if (video.dataset.lite) video.addEventListener('error', () => {
      if (video.getAttribute('src') === video.dataset.lite) return;
      video.src = video.dataset.lite;
      update();
    });

    if (observer) {
      const target = canvas ? holder : video;
      visibility.set(target, ratio => {
        const seen = ratio >= inView;
        if (seen === visible) return;
        visible = seen;
        update();
      });
      observer.observe(target);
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
