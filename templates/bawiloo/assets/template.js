(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);

  // Promotions: one product in the middle, neighbours smaller; arrows, dots, keyboard and swipe. Endless.
  function setupPromoSlider(shell) {
    const stage = shell.querySelector('[data-promo-stage]');
    const section = shell.parentElement;
    const dots = section.querySelector('[data-promo-dots]');
    const status = section.querySelector('[data-promo-status]');
    const slides = [...stage.children];
    const n = slides.length;
    if (!n) return;
    let index = n > 1 ? 1 : 0;
    let busy = false;
    let queued = 0;
    const offsetOf = (i) => {
      const d = (i - index + n) % n;
      return d > Math.floor(n / 2) ? d - n : d;
    };
    function position(animate = true) {
      slides.forEach((el, i) => {
        const offset = offsetOf(i);
        const previous = Number(el.dataset.offset);
        const show = Math.abs(offset) <= 1;
        const jump = !animate || Math.abs(previous - offset) > 1;
        el.classList.toggle('no-motion', jump);
        el.dataset.offset = String(offset);
        el.dataset.visible = String(show);
        el.dataset.center = String(offset === 0);
        el.style.setProperty('--offset', offset);
        el.style.setProperty('--scale', offset === 0 ? 1 : Math.abs(offset) === 1 ? 0.79 : 0.69);
        el.style.setProperty('--visible', show ? 1 : 0);
        el.setAttribute('aria-hidden', String(!show));
        el.tabIndex = show ? 0 : -1;
        if (jump) {
          void el.offsetWidth;
          el.classList.remove('no-motion');
        }
      });
      [...(dots?.children ?? [])].forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
      const name = slides[index].querySelector('h3')?.textContent ?? '';
      if (status) status.textContent = `${name} — ${index + 1} / ${n}`;
    }
    function step(dir) {
      if (n < 2) return;
      if (busy) {
        queued = dir;
        return;
      }
      busy = true;
      index = (index + dir + n) % n;
      position();
      setTimeout(() => {
        busy = false;
        if (queued) {
          const d = queued;
          queued = 0;
          step(d);
        }
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 20 : 460);
    }
    section.querySelector('[data-promo-prev]')?.addEventListener('click', () => step(-1));
    section.querySelector('[data-promo-next]')?.addEventListener('click', () => step(1));
    dots?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-slide]');
      if (!dot || busy) return;
      const d = (Number(dot.dataset.slide) - index + n) % n;
      if (!d) return;
      // The shorter way round: one or two animated steps, further targets directly
      const forward = d <= n / 2;
      const steps = forward ? d : n - d;
      if (steps > 2) {
        index = Number(dot.dataset.slide);
        position();
        return;
      }
      step(forward ? 1 : -1);
      if (steps === 2) queued = forward ? 1 : -1;
    });
    shell.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
    let start = null;
    let lastSwipe = 0;
    stage.addEventListener('touchstart', (e) => { start = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start[0];
      const dy = e.changedTouches[0].clientY - start[1];
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        lastSwipe = Date.now();
        step(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    // A side product moves to the middle; only the middle one opens the product page. A swipe never opens anything.
    stage.addEventListener('click', (e) => {
      if (Date.now() - lastSwipe < 500) {
        e.preventDefault();
        return;
      }
      const slide = e.target.closest('.young-slide');
      if (slide && slide.dataset.center !== 'true') {
        e.preventDefault();
        step(Number(slide.dataset.offset) > 0 ? 1 : -1);
      }
    });
    position(false);
  }
  // "Kontakt" scrolls smoothly to the footer
  function setupContactLinks(root) {
    root.querySelectorAll('a[href="#contact"]').forEach((a) => a.addEventListener('click', (e) => {
      const footer = $('contact');
      if (!footer) return;
      e.preventDefault();
      footer.scrollIntoView({ behavior: 'smooth' });
    }));
  }

  function setupMenu(root) {
    const button = root.querySelector('[data-menu]');
    const nav = document.getElementById('mobileNav');
    if (!button || !nav) return;
    const close = () => { nav.hidden = true; button.setAttribute('aria-expanded', 'false'); };
    button.addEventListener('click', () => {
      nav.hidden = !nav.hidden;
      button.setAttribute('aria-expanded', String(!nav.hidden));
    });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', () => { if (innerWidth > 960) close(); });
  }

  const mobile = matchMedia('(max-width: 800px)');
  function init(root) {
    root.querySelectorAll('.toy-gallery').forEach(gallery => {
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
      function focusSearch() {
        if (mobile.matches && !sheet.open) button.click();
        form.querySelector('input[type="search"]')?.focus();
      }
      if (location.hash === '#szukaj') focusSearch();
      document.querySelectorAll('a[href="/produkty#szukaj"]').forEach(link => {
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          focusSearch();
        });
      });
      sheet.querySelector('button').addEventListener('click', () => sheet.close());
      sheet.addEventListener('close', () => button.setAttribute('aria-expanded','false'));
      sheet.addEventListener('click', event => {
        if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) sheet.close();
      });
      form.addEventListener('submit', () => sheet.close());
    });

    root.querySelectorAll('.toy-fast').forEach(bar => {
      const submit = bar.closest('form')?.querySelector('button[type="submit"]');
      if (!submit || !('IntersectionObserver' in window) || bar.dataset.ready) return;
      bar.dataset.ready = '1';
      const update = () => {
        const rect = submit.getBoundingClientRect();
        bar.hidden = !mobile.matches || !rect.width || rect.bottom > 0;
        bar.firstElementChild.disabled = submit.disabled;
      };
      bar.firstElementChild.addEventListener('click', () => submit.click());
      const observer = new IntersectionObserver(update);
      observer.observe(submit);
      new MutationObserver(update).observe(submit,{attributes:true,attributeFilter:['disabled']});
      mobile.addEventListener('change', update);
    });


    setupMenu(root);
    root.querySelectorAll('[data-promo-slider]').forEach(setupPromoSlider);
    setupContactLinks(root);
  }
  init(document);
  // A section re-rendered in the editor: set up its behaviour again
  document.addEventListener('shop:section-load', (e) => {
    init(e.target);

  });
})();
