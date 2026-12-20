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

  // Each scene owns a decoder and a stable URL. Only one scene plays at a time.
  function makePlaylist(holder) {
    const scenes = Array.from(holder.querySelectorAll('.cinema video'));
    const button = holder.querySelector('.play-scenes');
    const bad = new Set();
    const slower = {hevc:'balanced', src:'balanced', balanced:'mobile', mobile:'lite'};
    const speed = navigator.connection?.downlink || Infinity;
    let tier = scenes[0].dataset.tier;
    let current = scenes[0], wanted = current;
    let enabled = false, started = false;
    let cutTimer, startupTimer, recoveryTimer, callback;
    let lastTime = -1, lastProgress = 0, lastRetry = -Infinity;
    let connectionSlow = false;
    const next = v => {
      const i = scenes.indexOf(v);
      for (let j=1; j<=scenes.length; j++) {
        const candidate = scenes[(i+j) % scenes.length];
        if (!bad.has(candidate)) return candidate;
      }
    };
    function lead(v) {
      for (let i=0; i<v.buffered.length; i++) {
        if (v.buffered.start(i) <= v.currentTime + .05 && v.buffered.end(i) > v.currentTime)
          return v.buffered.end(i) - v.currentTime;
      }
      return 0;
    }
    function load(v, quality) {
      v.dataset.tier = quality;
      v.muted = true;
      v.preload = 'auto';
      v.src = v.dataset[quality];
    }
    function prepare(v) {
      if (!v.hasAttribute('src')) load(v,tier);
      else if (v.ended || (v !== current && v.paused && v.currentTime > .01)) v.currentTime = 0;
    }
    function preload() {
      if (!enabled || wanted !== current || !started || current.paused) return;
      const remaining = current.duration - current.currentTime;
      if (!Number.isFinite(remaining)) return;
      // Keep the active stream first on constrained links. The next clip can
      // be read in parallel once the current one is safe or almost finished.
      const buffer = lead(current);
      const upcoming = next(current);
      if (!upcoming || upcoming === current) return;
      if (!upcoming.hasAttribute('src') && buffer < remaining - .06 && buffer < 2.6) {
        if (remaining > .85 || buffer < remaining * .55) return;
        if (!connectionSlow) tier = slower[tier] || tier;
      }
      prepare(upcoming);
    }
    function clearCut() {
      clearTimeout(cutTimer);
      if (callback != null) current.cancelVideoFrameCallback?.(callback);
      callback = null;
    }
    function play() {
      if (!enabled || !button.hidden || !wanted.paused) return;
      const v = wanted;
      v.muted = true;
      v.play().catch(e => {
        if (!enabled || v !== wanted || e.name === 'AbortError' || v.error) return;
        button.hidden = false;
      });
    }
    function reveal(v) {
      if (!enabled || v !== wanted || v.paused) return;
      started = true;
      clearTimeout(startupTimer);
      if (v !== current) {
        const old = current;
        clearCut();
        current = v;
        connectionSlow = false;
        v.classList.add('is-current');
        old.classList.remove('is-current');
        old.pause();
      }
      preload();
    }
    function advance(v) {
      if (!enabled || current !== v || wanted !== v) return;
      clearCut();
      const upcoming = next(v);
      if (!upcoming) { button.hidden = false; return; }
      wanted = upcoming;
      prepare(wanted);
      lastTime = -1;
      play();
    }
    // Prime the next scene before the last frame expires. The ended event
    // covers browsers without frame callbacks and late frame delivery.
    function armCut(v) {
      if (!enabled || v !== current || v !== wanted || v.paused ||
          !v.requestVideoFrameCallback || callback != null ||
          !(v.duration - v.currentTime < .65)) return;
      callback = v.requestVideoFrameCallback((now, frame) => {
        callback = null;
        if (!enabled || v !== current || v !== wanted || v.paused) return;
        const left = v.duration - frame.mediaTime;
        if (left > .042) { armCut(v); return; }
        const delay = frame.expectedDisplayTime - now + left * 1000 - 14;
        cutTimer = setTimeout(() => advance(v), Math.max(0,Math.min(delay,42)));
      });
    }
    function fail(v) {
      if (bad.has(v)) return;
      const lower = slower[v.dataset.tier];
      if (lower) {
        tier = lower;
        load(v,lower);
      } else {
        bad.add(v);
        if (v !== wanted) return;
        const another = next(v);
        if (!another) { button.hidden = false; return; }
        wanted = another;
        prepare(wanted);
      }
      if (v === current) clearCut();
      if (v === wanted || bad.has(v)) { lastTime = -1; play(); }
    }
    function watch() {
      if (!enabled) return;
      const t = performance.now();
      const v = wanted;
      const progress = v.readyState < 3 ? v.currentTime + lead(v) : v.currentTime;
      if (v.ended && v === current) advance(v);
      else if (progress !== lastTime || !button.hidden) {
        lastProgress = t;
        lastTime = progress;
      } else if (t - lastProgress > 2600) {
        lastProgress = t;
        if (v.paused) play();
        else if (v.readyState >= 3 && !v.seeking) {
          // A decoder can suspend during a tab or audio-route change.
          v.pause();
          play();
        } else if (lead(v) < .01 && slower[v.dataset.tier]) {
          fail(v);
        }
      }
      recoveryTimer = setTimeout(watch, 750);
    }
    function begin() {
      if (!enabled || started || wanted !== scenes[0]) return;
      clearTimeout(startupTimer);
      play();
    }
    for (const v of scenes) {
      v.addEventListener('playing', () => reveal(v));
      v.addEventListener('ended', () => advance(v));
      v.addEventListener('error', () => fail(v));
      v.addEventListener('pause', () => {
        if (!enabled || v !== wanted || !v.paused || v.ended || v.error || !button.hidden ||
            document.hidden || film?.open || reduced.matches || performance.now() - lastRetry < 750) return;
        lastRetry = performance.now();
        play();
      });
      v.addEventListener('waiting', () => {
        if (!connectionSlow && enabled && v === current && v.currentTime > .1 && v.duration - v.currentTime > .1) {
          connectionSlow = true;
          tier = slower[tier] || tier;
        }
      });
      v.addEventListener('progress', () => {
        if (v !== current) return;
        if (!started && lead(v) >= (speed < .85 ? 1.15 : .68)) begin();
        preload();
      });
      v.addEventListener('timeupdate', () => {
        if (v !== current) return;
        preload();
        armCut(v);
      });
    }
    button.addEventListener('click', () => {
      if (!enabled) return;
      button.hidden = true;
      if (bad.size === scenes.length) {
        bad.clear();
        wanted = scenes[0];
        load(wanted, 'lite');
      }
      play();
    });
    return on => {
      enabled = !!on;
      clearTimeout(recoveryTimer);
      clearTimeout(startupTimer);
      clearCut();
      if (!enabled) {
        for (const v of scenes) if (!v.paused) v.pause();
        return;
      }
      if (wanted.error) fail(wanted);
      else if (wanted.ended && wanted === current) advance(wanted);
      else {
        prepare(wanted);
        if (!wanted.paused && wanted.readyState >= 3) reveal(wanted);
        if (!started && speed < 2.1 && lead(wanted) < (speed < .85 ? 1.15 : .68))
          startupTimer = setTimeout(begin, speed < .85 ? 1300 : 750);
        else play();
      }
      lastTime = -1;
      preload();
      armCut(current);
      watch();
    };
  }

  function install(holder) {
    const video = holder.querySelector('video');
    const canvas = holder.querySelector('canvas');
    const playlist = video.dataset.tier && holder.querySelector('[data-scenes]') ? makePlaylist(holder) : null;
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
      // Match the live ring's 35-second rotation on devices without WebGL.
      if (canvas) video.defaultPlaybackRate = video.playbackRate = 42 / 35;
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
      if (playlist) return playlist(play);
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
    if (!playlist && video.dataset.lite) {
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
