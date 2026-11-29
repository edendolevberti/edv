/* Eden Dolev — progressive enhancement (the site works without JS) */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var WA = '__WA__';
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionOff = function () { return reduce || root.classList.contains('a11y-motion'); };

  /* Header border on scroll */
  var header = $('[data-header]');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* Focus trap helper for dialogs */
  function trap(container, onClose) {
    var last = d.activeElement;
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key !== 'Tab') return;
      var f = $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', container).filter(function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    function close() { d.removeEventListener('keydown', key); root.style.overflow = ''; onClose(); if (last && last.focus) last.focus(); }
    d.addEventListener('keydown', key); root.style.overflow = 'hidden';
    return close;
  }

  /* Mobile drawer */
  var drawer = $('[data-drawer]'), menuBtn = $('[data-menu-open]');
  if (drawer && menuBtn) {
    var closeDrawer = null;
    menuBtn.addEventListener('click', function () {
      drawer.hidden = false; menuBtn.setAttribute('aria-expanded', 'true');
      closeDrawer = trap(drawer, function () { drawer.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); closeDrawer = null; });
      var first = $('.drawer-head .icon-btn', drawer); if (first) first.focus();
    });
    $$('[data-menu-close]', drawer).forEach(function (b) { b.addEventListener('click', function () { if (closeDrawer) closeDrawer(); }); });
    $$('.drawer-nav a', drawer).forEach(function (a) { a.addEventListener('click', function () { if (closeDrawer) closeDrawer(); }); });
  }

  /* Reveal on scroll */
  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !motionOff()) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    reveals.forEach(function (el, i) { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add('is-in'); });

  /* Work filters */
  var chips = $$('[data-filter]'), cards = $$('[data-work] > li');
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.getAttribute('data-filter');
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
      var shown = 0;
      cards.forEach(function (card) {
        var ok = f === 'all' || card.getAttribute('data-type') === f;
        card.hidden = !ok;
        card.classList.toggle('is-wide', ok && shown === 0 && f === 'all');
        if (ok) shown++;
      });
    });
  });

  /* Contact form → WhatsApp message */
  var form = $('[data-wa-form]');
  if (form) {
    var err = $('[data-form-error]', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.name.value.trim();
      if (!name) { err.hidden = false; form.name.setAttribute('aria-invalid', 'true'); form.name.focus(); return; }
      err.hidden = true; form.name.removeAttribute('aria-invalid');
      var lines = ['היי עדן, הגעתי מהאתר 👋', 'שם: ' + name];
      if (form.phone.value.trim()) lines.push('טלפון: ' + form.phone.value.trim());
      if (form.goal.value) lines.push('מטרה: ' + form.goal.value);
      if (form.message.value.trim()) lines.push('על העסק: ' + form.message.value.trim());
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    });
    form.name.addEventListener('input', function () { if (form.name.value.trim()) { err.hidden = true; form.name.removeAttribute('aria-invalid'); } });
  }

  /* Project pages: slow auto-scroll of the full-page screenshot while it's on screen (stops when the visitor scrolls it) */
  $$('[data-autoscroll]').forEach(function (win) {
    if (motionOff()) return;
    var visible = false, paused = false, dir = 1, raf = 0, lastT = 0, resume = 0;
    var pause = function () { paused = true; clearTimeout(resume); resume = setTimeout(function () { paused = false; }, 4000); };
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (ev) { win.addEventListener(ev, pause, { passive: true }); });
    win.addEventListener('mouseenter', function () { paused = true; });
    win.addEventListener('mouseleave', function () { paused = false; });
    function step(t) {
      raf = requestAnimationFrame(step);
      var dt = lastT ? Math.min(t - lastT, 50) : 16; lastT = t;
      if (!visible || paused || root.classList.contains('a11y-motion')) return;
      var max = win.scrollHeight - win.clientHeight; if (max <= 0) return;
      win.scrollTop += dir * dt * 0.06;
      if (win.scrollTop >= max - 1) dir = -1; else if (win.scrollTop <= 0) dir = 1;
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.35 }).observe(win);
      raf = requestAnimationFrame(step);
    }
  });

  /* Accessibility menu */
  var aBtn = $('[data-a11y-open]'), aPanel = $('[data-a11y]');
  if (aBtn && aPanel) {
    var state; try { state = JSON.parse(localStorage.getItem('ed-a11y') || '{}'); } catch (e) { state = {}; }
    var save = function () { try { localStorage.setItem('ed-a11y', JSON.stringify(state)); } catch (e) {} };
    var sync = function () {
      ['contrast', 'links', 'motion', 'readable'].forEach(function (k) { root.classList.toggle('a11y-' + k, !!state[k]); var b = $('[data-a11y-toggle="' + k + '"]', aPanel); if (b) b.setAttribute('aria-pressed', state[k] ? 'true' : 'false'); });
      root.style.setProperty('--fs-scale', state.font || 1);
    };
    sync();
    var setOpen = function (o) { aPanel.hidden = !o; aBtn.setAttribute('aria-expanded', o ? 'true' : 'false'); if (o) $('button', aPanel).focus(); };
    aBtn.addEventListener('click', function () { setOpen(aPanel.hidden); });
    $('[data-a11y-close]', aPanel).addEventListener('click', function () { setOpen(false); aBtn.focus(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !aPanel.hidden) { setOpen(false); aBtn.focus(); } });
    $$('[data-a11y-toggle]', aPanel).forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-a11y-toggle'); state[k] = !state[k]; save(); sync(); }); });
    $$('[data-a11y-font]', aPanel).forEach(function (b) { b.addEventListener('click', function () { var f = (state.font || 1) + (+b.getAttribute('data-a11y-font')) * 0.1; state.font = Math.min(1.5, Math.max(0.9, Math.round(f * 10) / 10)); save(); sync(); }); });
    $('[data-a11y-reset]', aPanel).addEventListener('click', function () { state = {}; save(); sync(); });
  }
})();
