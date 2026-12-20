(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const film = document.querySelector('#film');
  const hero = document.querySelector('.sequence');
  let heroInFocus = !!hero;
  const visibility = new Map();
  const observer = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    // Resolve both sections together so the callback order cannot start WebGL early.
    for (const entry of entries) {
      visibility.get(entry.target).ratio = entry.intersectionRatio;
      if (entry.target === hero) heroInFocus = entry.intersectionRatio >= .65;
    }
    for (const item of visibility.values()) {
      if (item.ratio !== null) item.check(item.ratio);
    }
  }, {threshold: [0, .12, .2, .45, .65, .9]});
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

  // The hero has already selected a format during HTML parsing. Reuse it
  // when starting later, for instance after a change in motion preferences.
  function source(video) {
    const {initial, src, mobile, lite} = video.dataset;
    if (initial || mobile || !lite) return initial || src;
    const network = navigator.connection;
    const speed = network?.downlink || Infinity;
    if (network?.saveData || /2g/.test(network?.effectiveType)) return lite;
    const width = video.clientWidth || video.width;
    const pixels = width * Math.min(window.devicePixelRatio || 1, 3);
    return pixels < 530 || speed < 1.85 ? lite : src;
  }

  function install(holder) {
    const video = holder.querySelector('video');
    const canvas = holder.querySelector('canvas');
    const inView = canvas ? .45 : .2;
    let visible = null;
    let initialized = false;
    let tick = null;
    let frame = 0;
    let last = 0;
    let buffering = false;
    let queued = false;
    const active = () => visible && !document.hidden && !film?.open && !reduced.matches;

    // Only the grid of research videos shares a prebuffer queue.
    function bufferCard() {
      buffering = true;
      const speed = navigator.connection?.downlink || Infinity;
      const lead = speed < 1.25 ? 3.4 : speed < 2 ? 2 : .8;
      const deadline = setTimeout(begin, speed < 1.25 ? 6800 : speed < 2 ? 2800 : 1600);
      function begin() {
        clearTimeout(deadline);
        video.removeEventListener('progress', check);
        video.removeEventListener('canplay', check);
        video.removeEventListener('suspend', begin);
        buffering = false;
        update();
      }
      function check() {
        if (video.buffered.length && video.buffered.end(0) >= lead) begin();
      }
      video.addEventListener('progress', check);
      video.addEventListener('canplay', check);
      video.addEventListener('suspend', begin);
    }

    function start() {
      queued = false;
      if (!active()) return false;
      video.loop = true;
      video.muted = true;
      video.preload = 'auto';
      video.src = source(video);
      if (video.dataset.lite && !video.dataset.mobile) bufferCard();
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
      // pageshow can arrive before the first visibility measurement.
      // Leave the inline player's first play request alone in that case.
      if (visible === null && !document.hidden && !film?.open && !reduced.matches) return;
      const play = active();
      if (play && canvas && !initialized) openRing();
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

    // Never discard a loaded prefix because the server was slow to respond.
    // Retry only a real media error, using AVC before reducing resolution.
    function onError() {
      const {src, hevc, balanced, lite} = video.dataset;
      const failed = video.getAttribute('src');
      if (!failed || failed === lite) return;
      video.src = failed === hevc ? src : failed === src && balanced ? balanced : lite;
      update();
    }
    if (video.dataset.lite) {
      video.addEventListener('error', onError);
      if (video.error) onError();
    }

    if (observer) {
      const target = canvas ? holder : video;
      visibility.set(target, {ratio: null, check(ratio) {
        // Leave a margin for slight scroll movements. Keep the ring poster
        // while most of the hero and only part of the ring are on screen.
        const threshold = video === hero && visible ? .12 : inView;
        const seen = ratio >= threshold && !(canvas && heroInFocus && ratio < .9);
        if (seen === visible) return;
        visible = seen;
        update();
      }});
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
