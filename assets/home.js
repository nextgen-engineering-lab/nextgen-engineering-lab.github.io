// Run before lab.js so it can open and scroll to details inside older articles.
(() => {
  'use strict';
  const toggle = document.getElementById('news-toggle');
  const list = document.getElementById('news-list');
  const archive = Array.from(list.querySelectorAll(':scope > .news-item, :scope > .resource')).slice(3);
  if (!archive.length) return;

  const inArchive = hash => {
    const target = document.getElementById(hash.slice(1));
    return !!target && archive.some(item => item.contains(target));
  };
  function expand(open) {
    toggle.setAttribute('aria-expanded', String(open));
    for (const item of archive) item.hidden = !open;
  }
  toggle.addEventListener('click', () => {
    const show = toggle.getAttribute('aria-expanded') === 'false';
    if (!show && inArchive(location.hash)) history.replaceState(history.state, '', '#news');
    expand(show);
  });
  // Show linked rows before native fragment navigation, including repeated clicks.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        !event.altKey && inArchive(link.hash)) expand(true);
  });
  window.addEventListener('hashchange', () => {
    if (inArchive(location.hash)) expand(true);
  });
  expand(inArchive(location.hash));
  toggle.hidden = false;
})();
