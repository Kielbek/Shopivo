/* Nordivo. Product data and prices come from Liquid, transactions from the shared shop runtime. */
(() => {
  'use strict';

  /** CSS gradient from the colours along the top edge of a (same-origin, loaded) image; null when it cannot be read. */
  function topEdge(img) {
    try {
      const steps = 24;
      const c = document.createElement('canvas');
      c.width = steps + 1;
      c.height = 1;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, img.naturalWidth, Math.max(1, Math.round(img.naturalHeight / 200)), 0, 0, steps + 1, 1);
      const d = g.getImageData(0, 0, steps + 1, 1).data;
      const stops = [];
      for (let i = 0; i <= steps; i++) {
        const hex = '#' + [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
        stops.push(`${hex} ${((i / steps) * 100).toFixed(3)}%`);
      }
      return `linear-gradient(90deg, ${stops.join(', ')})`;
    } catch {
      return null;
    }
  }
  function whenLoaded(img, fn) {
    if (img.complete && img.naturalWidth) fn();
    else img.addEventListener('load', fn, { once: true });
  }

  function setupArrivals(section) {
    const track = section.querySelector('[data-arrival-track]');
    const prev = section.querySelector('[data-arrival-prev]');
    const next = section.querySelector('[data-arrival-next]');
    const win = section.querySelector('[data-arrival-window]');
    let at = 0;
    function move(d) {
      const item = track.firstElementChild;
      if (!item) return;
      const visible = innerWidth <= 850 ? 2 : 3;
      const max = Math.max(0, track.children.length - visible);
      at = Math.max(0, Math.min(max, at + d));
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      track.style.transform = at ? `translateX(-${at * (item.getBoundingClientRect().width + gap)}px)` : '';
      prev.disabled = at === 0;
      next.disabled = at === max;
    }
    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    let x0 = 0;
    win.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    win.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1); }, { passive: true });
    window.addEventListener('resize', () => move(0));
    move(0);
  }

  function setupCatalog(section) {
    const buttons = [...section.querySelectorAll('[data-cat]')];
    const panels = [...section.querySelectorAll('[data-cat-panel]')];
    const more = section.querySelector('[data-cat-more]');
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      panels.forEach((p) => { p.hidden = p.dataset.catPanel !== b.dataset.cat; });
      if (more) more.setAttribute('href', b.dataset.cat ? '/kategoria/' + encodeURIComponent(b.dataset.cat) : '/produkty');
    }));
  }

  function setupCombo(section) {
    const slides = [...section.querySelectorAll('[data-combo-slide]')];
    let at = 0;
    const tones = new Map();
    function tone(slide) {
      const img = slide.querySelector('[data-tone-source]');
      if (!img) return;
      whenLoaded(img, () => {
        if (!tones.has(slide)) tones.set(slide, topEdge(img));
        if (!slide.hidden && tones.get(slide)) section.style.setProperty('--combo-bg', tones.get(slide));
      });
    }
    function show(i) {
      at = (i + slides.length) % slides.length;
      slides.forEach((s, j) => { s.hidden = j !== at; });
      const img = slides[at].querySelector('img');
      if (img) img.loading = 'eager';
      tone(slides[at]);
    }
    section.querySelectorAll('[data-combo-prev]').forEach((b) => b.addEventListener('click', () => show(at - 1)));
    section.querySelectorAll('[data-combo-next]').forEach((b) => b.addEventListener('click', () => show(at + 1)));
    show(0);
  }

  function setupHeader(root) {
    const menu = root.querySelector('[data-menu]');
    const nav = document.getElementById('mobileNav');
    const search = root.querySelector('[data-search-toggle]');
    const bar = document.getElementById('searchbar');
    if (menu && nav) {
      menu.addEventListener('click', () => { if (bar && search) { bar.hidden = true; search.setAttribute('aria-expanded','false'); }
        nav.hidden = !nav.hidden; menu.setAttribute('aria-expanded', String(!nav.hidden)); });
      nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.hidden = true; menu.setAttribute('aria-expanded', 'false'); } });
    }
    if (search && bar) {
      search.addEventListener('click', () => {
        if (menu && nav) { nav.hidden = true; menu.setAttribute('aria-expanded','false'); }
        bar.hidden = !bar.hidden;
        search.setAttribute('aria-expanded', String(!bar.hidden));
        if (!bar.hidden) bar.querySelector('input')?.focus();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (nav && !nav.hidden) {
        nav.hidden = true;
        menu?.setAttribute('aria-expanded', 'false');
        menu?.focus();
      }
      if (bar && !bar.hidden) {
        bar.hidden = true;
        search?.setAttribute('aria-expanded', 'false');
        search?.focus();
      }
    });
  }

  const mobile = matchMedia('(max-width: 800px)');
  function init(root) {
    root.querySelectorAll('.nd-gallery').forEach(gallery => {
      if (gallery.dataset.studioReady) return;
      gallery.dataset.studioReady = '1';
      const main = gallery.querySelector('[data-studio-main]');
      const zoom = gallery.querySelector('[data-studio-zoom]');
      const dialog = gallery.querySelector('[data-studio-lightbox]');
      const large = gallery.querySelector('[data-studio-large]');
      if (!main || !dialog || !large) return;
      const thumbs = [...gallery.querySelectorAll('[data-studio-thumb]')];
      const move = direction => {
        const active = thumbs.findIndex(t => t.getAttribute('aria-pressed') === 'true');
        const index = (Math.max(0, active) + direction + thumbs.length) % thumbs.length;
        thumbs[index].click();
      };
      thumbs.forEach(thumb => thumb.addEventListener('click', () => {
        main.src = thumb.dataset.src;
        main.alt = thumb.dataset.alt || '';
        thumbs.forEach(t => t.setAttribute('aria-pressed', String(t === thumb)));
        if (dialog.open) { large.src = main.src; large.alt = main.alt; }
      }));
      if (thumbs.length > 1) {
        gallery.addEventListener('keydown', event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
          if (thumbs.includes(event.target)) thumbs.find(t => t.getAttribute('aria-pressed') === 'true')?.focus();
        });
        for (const target of [zoom,large]) {
          let start;
          target?.addEventListener('touchstart', event => {
            start = event.touches.length === 1 ? event.touches[0] : null;
          }, { passive:true });
          target?.addEventListener('touchend', event => {
            if (!start || event.touches.length) return;
            const dx = event.changedTouches[0].clientX - start.clientX;
            const dy = event.changedTouches[0].clientY - start.clientY;
            start = null;
            if (Math.abs(dx) > Math.max(50, Math.abs(dy)*1.5)) move(dx < 0 ? 1 : -1);
          }, { passive:true });
        }
      }
      zoom?.addEventListener('click', () => {
        large.src = main.currentSrc || main.src; large.alt = main.alt;
        if (typeof dialog.showModal === 'function') dialog.showModal();
      });
      dialog.querySelector('[data-studio-close]')?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
      dialog.addEventListener('close', () => zoom?.focus());
    });
    root.querySelectorAll('[data-studio-filter]').forEach(button => {
      if (button.dataset.studioReady) return;
      const form = document.getElementById(button.getAttribute('aria-controls'));
      const sheet = form?.nextElementSibling;
      if (!form || !(sheet instanceof HTMLDialogElement)) return;
      button.dataset.studioReady = '1';
      button.setAttribute('aria-haspopup','dialog');
      const adapt = () => {
        if (mobile.matches) sheet.append(form);
        else { sheet.close(); button.after(form); }
      };
      adapt();
      mobile.addEventListener('change', adapt);
      button.addEventListener('click', () => {
        sheet.showModal();
        button.setAttribute('aria-expanded','true');
      });
      sheet.querySelector('button').addEventListener('click', () => sheet.close());
      sheet.addEventListener('close', () => button.setAttribute('aria-expanded','false'));
      sheet.addEventListener('click', event => {
        if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) sheet.close();
      });
      form.addEventListener('submit', () => sheet.close());
    });

    root.querySelectorAll('.nd-fast').forEach(bar => {
      const submit = bar.closest('form')?.querySelector('button[type="submit"]');
      if (!submit || !('IntersectionObserver' in window) || bar.dataset.ready) return;
      bar.dataset.ready = '1';
      const update = () => {
        const rect = submit.getBoundingClientRect();
        bar.hidden = !mobile.matches || !rect.width || rect.top < innerHeight && rect.bottom > 0;
        bar.firstElementChild.disabled = submit.disabled;
      };
      bar.firstElementChild.addEventListener('click', () => submit.click());
      const observer = new IntersectionObserver(update);
      observer.observe(submit);
      new MutationObserver(update).observe(submit,{attributes:true,attributeFilter:['disabled']});
      mobile.addEventListener('change', update);
    });

    root.querySelectorAll('[data-arrivals]').forEach(setupArrivals);
    root.querySelectorAll('[data-catalog]').forEach(setupCatalog);
    root.querySelectorAll('[data-combo]').forEach(setupCombo);
    setupHeader(root);
  }
  init(document);
  document.addEventListener('shop:section-load', (e) => init(e.target));
})();
