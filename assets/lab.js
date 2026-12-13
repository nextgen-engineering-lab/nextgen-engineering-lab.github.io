(() => {
  'use strict';
  const cfg = window.LAB_CONFIG || {};
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const root = document.documentElement;
  const langButton = $('.lang-button');
  const title = document.title;
  const enTitle = { index: 'Home', research: 'Research', publications: 'Publications', members: 'People',
    students: 'For students', contact: 'Contact', reception: 'Appointments' }[document.body.className];
  const header = $('.site-header');
  const menu = $('.menu-button');
  const nav = $('#site-nav');
  const search = $('#record-search');
  const records = $$('.publications article.record');
  const footerNav = $('.footer-nav');
  const english = () => root.lang === 'en';
  root.classList.add('enhanced');
  menu.hidden = langButton.hidden = false;

  if (cfg.bookingUrl?.startsWith('https://')) {
    $$('[data-booking]').forEach(a => a.href = cfg.bookingUrl);
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.email || '')) {
    $$('[data-email]').forEach(a => {
      a.textContent = cfg.email;
      a.href = 'mailto:' + cfg.email;
    });
  }
  $$('.contact-address').forEach(p => {
    if (cfg.addressJa) {
      p.hidden = false;
      p.dataset.ja = cfg.addressJa;
      p.dataset.en = cfg.addressEn || cfg.addressJa;
    }
  });
  $$('[data-ja]').forEach(el => {
    el.dataset.ja = el.dataset.ja.replaceAll('三条市立大学', cfg.affiliationJa || '三条市立大学')
      .replaceAll('次世代工学研究室', cfg.labNameJa || '次世代工学研究室');
    el.dataset.en = (el.dataset.en || el.dataset.ja).replaceAll('Sanjo City University', cfg.affiliationEn || 'Sanjo City University');
  });
  $$('[data-alt-en]').forEach(el => { el.dataset.altJa = el.alt; });

  function setMenu(open) {
    menu.setAttribute('aria-expanded',String(open));
    header.classList.toggle('open',open);
  }
  const menuOpen = () => header.classList.contains('open');
  menu.addEventListener('click', () => setMenu(!menuOpen()));
  nav.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menuOpen()) { setMenu(false); menu.focus(); }
  });
  ['pointerdown','focusin'].forEach(type => document.addEventListener(type, e => {
    if (menuOpen() && !header.contains(e.target)) setMenu(false);
  }));
  matchMedia('(max-width:1100px)').addEventListener('change', () => setMenu(false));

  // Index the original citations and their search terms in both languages.
  const normalize = text => text.normalize('NFKC').toLowerCase()
    .replace(/レーザー/g, 'レーザ').replace(/[\s-]+/g, '');
  const recordIndex = records.map(el => {
    const section = el.closest('section');
    const title = section.querySelector('h2');
    const badge = el.querySelector('.record-badge [data-ja], .record-badge[data-ja]');
    const authors = normalize(el.querySelector('.muted')?.textContent || '');
    const aliases = [
      /佐藤敦|atsushisato/.test(authors) ? '佐藤敦 Atsushi Sato' : '',
      /夏恒|watarunatsu/.test(authors) ? '夏恒 Wataru Natsu' : ''
    ];
    const words = [el.textContent, el.dataset.keywords, title.dataset.ja, title.dataset.en,
      badge?.dataset.ja, badge?.dataset.en, ...aliases];
    return { el, text: words.filter(Boolean).map(normalize).join(' ') };
  });
  function filterRecords() {
    if (!search) return;
    const terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    let matches = 0;
    recordIndex.forEach(({el, text}) => {
      el.hidden = !terms.every(term => text.includes(term));
      if (!el.hidden) matches++;
    });
    $$('.publications .record-groups section[id]').forEach(section => {
      const count = section.querySelectorAll('article.record:not([hidden])').length;
      const link = $('.field-links a[href="#' + section.id + '"]');
      section.hidden = !count;
      if (link) {
        link.hidden = !count;
        link.querySelector('.category-count').textContent = count;
      }
    });
    $('.field-links').hidden = !matches;
    const result = $('#result-count');
    if (!matches) {
      result.textContent = english() ? 'No matches. Try another keyword.' : '見つかりませんでした。別の言葉を入力してください。';
    } else if (terms.length) {
      result.textContent = english() ? matches + ' of ' + records.length : records.length + '件中 ' + matches + '件';
    } else {
      result.textContent = records.length + (english() ? ' records' : '件');
    }
    result.classList.toggle('no-results', !matches);
  }
  if (search) {
    $('.finder').hidden = false;
    search.addEventListener('input', filterRecords);
    window.addEventListener('pageshow', filterRecords);
  }
  $$('[data-label-en]').forEach(el => { el.dataset.labelJa = el.getAttribute('aria-label'); });
  function setLanguage(language) {

    root.lang = language === 'en' ? 'en' : 'ja';
    $$('[data-ja]').forEach(el => { el.textContent = el.dataset[root.lang]; });
    $$('[data-alt-en]').forEach(el => { el.alt = english() ? el.dataset.altEn : el.dataset.altJa; });
    $$('[data-label-en]').forEach(el => el.setAttribute('aria-label', english() ? el.dataset.labelEn : el.dataset.labelJa));
    langButton.querySelector('span').textContent = english() ? 'JP' : 'EN';
    langButton.setAttribute('aria-label', english() ? '日本語に切り替え' : 'Switch to English');
    nav.setAttribute('aria-label', english() ? 'Main navigation' : 'メインナビゲーション');
    footerNav.setAttribute('aria-label', english() ? 'Site map' : 'サイトマップ');
    document.title = english() ? enTitle + ' | ' + (cfg.labNameEn || 'Next-Generation Engineering Laboratory') : title;
    if (search) search.placeholder = english() ? 'Title, author or keyword' : '題名・著者・キーワード';
    filterRecords();
  }
  let saved;
  try { saved = localStorage.getItem('nextgen-language'); } catch {}
  setLanguage(saved);
  langButton.addEventListener('click', () => {
    setLanguage(english() ? 'ja' : 'en');
    try { localStorage.setItem('nextgen-language',root.lang); } catch {}
  });

  const topic = $('#contact-topic');
  if (topic && new URLSearchParams(location.search).get('topic') === 'visit') topic.value = '研究室見学';

  const film = $('#film');
  if (film && film.showModal) {
    const video = $('#lab-film');
    $('#in-motion').addEventListener('click', event => {
      event.preventDefault();
      film.showModal();
      video.play().catch(() => { /* Native controls and MP4 link remain available. */ });
    });
    film.querySelector('.close-film').addEventListener('click', () => film.close());
    film.addEventListener('click', event => {
      if (event.target === film) film.close();
    });
    film.addEventListener('close', () => video.pause());
  }

  // Preserve deep links to downloads, including nested instructions.
  function revealTarget() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target) return;
    if (search && target.hidden && target.matches('section')) {
      search.value = '';
      filterRecords();
    }
    let details = target.closest('details');
    if (!details) return;
    while (details) {
      details.open = true;
      details = details.parentElement.closest('details');
    }
    target.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange', revealTarget);
  document.addEventListener('click', event => {
    const a = event.target.closest('a');
    if (a && a.hash && a.href === location.href) revealTarget();
  });
  revealTarget();
})();
