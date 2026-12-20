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

  // Give the homepage the full source on both desktop and mobile. When a
  // speed estimate is unavailable, check the real preload before playing.
  function source(video) {
    const {src, balanced, mobile, lite} = video.dataset;
    if (!lite) return src;
    const network = navigator.connection;
    const speed = network?.downlink || Infinity;
    if (network?.saveData || /2g/.test(network?.effectiveType)) return lite;
    if (mobile) {
      if (speed < .85) return lite;
      if (speed < 1.45) return mobile;
      if (speed < 2.4) return balanced || mobile;
      return src;
    }
    // Small cards share bandwidth. Only downsize when the extra pixels won't show.
    const width = video.clientWidth || video.width;
    const pixels = width * Math.min(window.devicePixelRatio || 1, 3);
    return pixels < 530 || speed < 1.85 ? lite : src;
  }

  // These thresholds reflect the opening two seconds of each 17s encode.
  // Step down at most once, before the first play. Only use active downloads,
  // since iOS may suspend preloading after fetching only the metadata.
  function slowerSource(video, ahead) {
    const {src, balanced, mobile, lite} = video.dataset;
    const current = video.getAttribute('src');
    if (video.networkState !== 2 || current === lite) return;
    if (current === src && ahead < 2.25) {
      if (ahead >= 1.5 && balanced) return balanced;
      return ahead >= .9 ? mobile : lite;
    }
    if (current === balanced && ahead < 2.0) return ahead >= 1.35 ? mobile : lite;
    if (current === mobile && ahead < 2.1) return lite;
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

    // Use native inline playback and keep the same source throughout the
    // loop, including after a resize, rotation or return from the film dialog.
    let stopBuffering;
    function bufferStart(canAdapt) {
      stopBuffering?.();
      buffering = true;
      const hero = !!video.dataset.mobile;
      const speed = navigator.connection?.downlink || Infinity;
      const lead = hero ? 4 : speed < 1.25 ? 3.4 : speed < 2 ? 2 : .8;
      const timeout = hero ? (canAdapt ? 1950 : 2800) :
        speed < 1.25 ? 6800 : speed < 2 ? 2800 : 1600;
      const deadline = setTimeout(onDeadline, timeout);
      const suspended = hero ? check : begin;
      function ahead() {
        const ranges = video.buffered;
        return ranges.length && ranges.start(0) < .1 ? ranges.end(0) : 0;
      }
      function clear() {
        clearTimeout(deadline);
        video.removeEventListener('progress', check);
        video.removeEventListener('canplay', check);
        video.removeEventListener('suspend', suspended);
        stopBuffering = null;
        buffering = false;
      }
      function begin() {
        clear();
        update();
      }
      function check() {
        if (ahead() >= lead) begin();
      }
      function onDeadline() {
        const next = canAdapt && active() && slowerSource(video, ahead());
        if (!next) return begin();
        clear();
        video.src = next;
        bufferStart(false);
      }
      stopBuffering = clear;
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
      if (video.dataset.lite) bufferStart(!!video.dataset.mobile);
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
      stopBuffering?.();
      if (video.getAttribute('src') === video.dataset.lite) return;
      video.src = video.dataset.lite;
      if (video.dataset.mobile) bufferStart(false);
      else update();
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
