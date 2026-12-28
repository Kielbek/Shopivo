/*
 * Velmira — behaviour from the design, reading the server-rendered markup instead of building it from a product
 * array: the hero slider (dots, optional autoplay), the product carousel with tabs (arrows, progress dots, swipe) and
 * the mobile menu. Cart, favourites, newsletter and filters are handled by the platform runtime (data-shop-*).
 */
(() => {
  'use strict';

  // Hero: one slide (photo + copy) visible at a time; dots switch slides.
  function setupHero(hero) {
    const images = [...hero.querySelectorAll('.hero-image')];
    const copies = [...hero.querySelectorAll('[data-hero-copy]')];
    const dots = [...hero.querySelectorAll('.hero-dots .dot')];
    const n = copies.length;
    if (n < 2) return;
    let current = 0;
    let timer = 0;
    function show(i) {
      current = (i + n) % n;
      images.forEach((img) => { img.hidden = img.dataset.slide !== String(current); });
      copies.forEach((c) => { c.hidden = c.dataset.heroCopy !== String(current); });
      dots.forEach((d) => d.setAttribute('aria-current', String(d.dataset.slide === String(current))));
    }
    let start;
    hero.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    hero.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(50, Math.abs(dy)*1.5)) {
        show(current + (dx < 0 ? 1 : -1));
        restart();
      }
    }, { passive: true });
    dots.forEach((d) => d.addEventListener('click', () => { show(Number(d.dataset.slide)); restart(); }));
    const seconds = Number(hero.dataset.autoplay) || 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function restart() {
      clearInterval(timer);
      if (seconds > 0 && !reduced && !hero.matches(":focus-within,:hover")) timer = setInterval(() => show(current + 1), seconds * 1000);
    }
    hero.addEventListener('focusin', () => clearInterval(timer));
    hero.addEventListener('focusout', () => requestAnimationFrame(restart));
    hero.addEventListener('mouseenter', () => clearInterval(timer));
    hero.addEventListener('mouseleave', restart);
    restart();
  }

  // Product carousel: the open tab's track moves by one card; dots show the position.
  function setupTabs(section) {
    const tabs = [...section.querySelectorAll('[data-tab]')];
    const tracks = [...section.querySelectorAll('[data-track]')];
    const prev = section.querySelector('[data-track-prev]');
    const next = section.querySelector('[data-track-next]');
    const progress = section.querySelector('[data-track-progress]');
    const windowEl = section.querySelector('[data-track-window]');
    tabs.forEach(tab => { tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1; });
    let offset = 0;
    const active = () => tracks.find((t) => !t.hidden) || tracks[0];
    function move(delta) {
      const t = active();
      if (!t) return;
      const visible = Number(getComputedStyle(t).getPropertyValue('--visible')) || 3;
      const max = Math.max(0, t.children.length - visible);
      offset = Math.max(0, Math.min(max, offset + delta));
      const width = t.firstElementChild?.getBoundingClientRect().width || 0;
      const gap = parseFloat(getComputedStyle(t).columnGap) || 0;
      t.style.transform = offset ? `translateX(-${offset * (width + gap)}px)` : '';
      if (prev) prev.disabled = offset === 0;
      if (next) next.disabled = offset === max;
      if (progress) {
        progress.replaceChildren(...Array.from({ length: max + 1 }, (_, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'dot';
          b.setAttribute('aria-label', `Pozycja ${i + 1}`);
          b.setAttribute('aria-current', String(i === offset));
          b.addEventListener('click', () => { offset = i; move(0); });
          return b;
        }));
      }
    }
    tabs.forEach((tab) => tab.addEventListener('click', () => {
      tabs.forEach(t => { t.tabIndex = t === tab ? 0 : -1; t.setAttribute('aria-selected', String(t === tab)); });
      tracks.forEach((t) => { t.hidden = t.dataset.track !== tab.dataset.tab; t.style.transform = ''; });
      offset = 0;
      move(0);
    }));
    section.querySelector('.tabs')?.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      const target = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      target.focus();
      target.click();
    });
    prev?.addEventListener('click', () => move(-1));
    next?.addEventListener('click', () => move(1));
    let touch = 0;
    windowEl?.addEventListener('touchstart', (e) => { touch = e.touches[0].clientX; }, { passive: true });
    windowEl?.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - touch;
      if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
    }, { passive: true });
    window.addEventListener('resize', () => move(0));
    move(0);
  }

  // Mobile menu: the button toggles the link list; Escape, a link or a wide window closes it.
  function setupMenu(root) {
    const button = root.querySelector('[data-menu]');
    const links = document.getElementById('mobileLinks');
    if (!button || !links) return;
    const close = () => { links.hidden = true; button.setAttribute('aria-expanded', 'false'); };
    button.addEventListener('click', () => {
      links.hidden = !links.hidden;
      button.setAttribute('aria-expanded', String(!links.hidden));
    });
    links.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', () => { if (innerWidth > 1100) close(); });
  }

  function init(root) {
    root.querySelectorAll('[data-hero-slider]').forEach(setupHero);
    root.querySelectorAll('[data-product-tabs]').forEach(setupTabs);
    setupMenu(root);
  }
  init(document);
  // A section re-rendered in the editor: set up its behaviour again
  document.addEventListener('shop:section-load', (e) => init(e.target));
})();

/* Studio enhancements. All mutations of commerce data remain in the platform runtime. */
(() => {
  'use strict';
  const mobile = window.matchMedia('(max-width: 800px)');
  const closeSearch = (button, form) => { form.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  function setup(root = document) {
    root.querySelectorAll('[data-studio-search]').forEach(button => {
      if (button.dataset.studioReady) return;
      const form = document.getElementById(button.getAttribute('aria-controls'));
      if (!form) return;
      button.dataset.studioReady = '1';
      button.addEventListener('click', () => {
        const open = form.hidden;
        form.hidden = !open; button.setAttribute('aria-expanded', String(open));
        if (open) { document.querySelectorAll('.studio-mega[open]').forEach(closeAnim); form.querySelector('input')?.focus(); }
      });
    });
    root.querySelectorAll('.studio-gallery').forEach(gallery => {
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
    root.querySelectorAll('select[data-studio-variant]').forEach(select => {
      if (select.dataset.studioReady) return;
      select.dataset.studioReady = '1';
      const options = [...select.options];
      const group = document.createElement('div'); group.className = 'studio-variants'; group.setAttribute('role','group'); group.setAttribute('aria-label','Szybki wybór wariantu');
      const buttons = options.map(option => {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = option.textContent; button.disabled = option.disabled;
        button.addEventListener('click', () => { select.value = option.value; select.dispatchEvent(new Event('input',{bubbles:true})); select.dispatchEvent(new Event('change',{bubbles:true})); sync(); });
        group.append(button); return button;
      });
      function sync(){ buttons.forEach((b,i) => { b.setAttribute('aria-pressed',String(options[i].selected)); b.disabled=options[i].disabled; }); }
      select.addEventListener('change', sync); select.closest('label')?.after(group); sync();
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
    root.querySelectorAll('[data-studio-mobile-buy]').forEach(bar => {
      if (bar.dataset.studioReady) return;
      const form = bar.closest('form'); const original = form?.querySelector('button[type="submit"]'); const button = bar.querySelector('button'); if (!original || !button) return;
      bar.dataset.studioReady = '1'; button.type = 'button';
      const update = () => { const r = original.getBoundingClientRect(); const visible = r.bottom > 0 && r.top < innerHeight; bar.hidden = !(mobile.matches && original.getClientRects().length && !visible && !original.disabled); };
      button.addEventListener('click', () => { if (!original.disabled) original.click(); });
      if ('IntersectionObserver' in window) { const observer = new IntersectionObserver(() => { if (!bar.isConnected) {observer.disconnect();return;} update(); }); observer.observe(original); }
      mobile.addEventListener('change',update); window.addEventListener('resize',update); update();
    });
  }
  // Quantity stepper on the product page (− / +), within the field's own min and max
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-vm-step]');
    if (!btn) return;
    const input = btn.parentElement.querySelector('input[type=number]');
    if (!input) return;
    const min = Number(input.min) || 1, max = Number(input.max) || 99;
    input.value = String(Math.min(max, Math.max(min, (Number(input.value) || min) + Number(btn.dataset.vmStep))));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // "Pokaż" / "Ukryj" next to a password field
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-vm-reveal]');
    if (!btn) return;
    const input = btn.parentElement.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Ukryj' : 'Pokaż';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Ukryj hasło' : 'Pokaż hasło');
  });
  // Drop-downs that slide open and closed (Kategorie in the header and in the phone menu); without JS they still work as <details>
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function openAnim(el) {
    if (el.open && el.classList.contains('is-open')) return;
    clearTimeout(el._studioTimer);
    if (el.classList.contains('studio-mega')) document.querySelectorAll('.studio-mega[open]').forEach(o => { if (o !== el) closeAnim(o); });
    el.open = true;
    el.querySelector('summary')?.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-open')));
  }
  function closeAnim(el) {
    if (!el.open) return;
    el.classList.remove('is-open');
    el.querySelector('summary')?.setAttribute('aria-expanded', 'false');
    clearTimeout(el._studioTimer);
    el._studioTimer = setTimeout(() => { if (!el.classList.contains('is-open')) el.open = false; }, reduced.matches ? 0 : 260);
  }
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  function setupAnim(root) {
    root.querySelectorAll('details[data-studio-anim]').forEach(el => {
      if (el.dataset.studioAnimReady) return;
      el.dataset.studioAnimReady = '1';
      const summary = el.querySelector('summary');
      summary?.setAttribute('aria-expanded', String(el.open));
      if (el.open) el.classList.add('is-open');
      summary?.addEventListener('click', e => { e.preventDefault(); el.classList.contains('is-open') ? closeAnim(el) : openAnim(el); });
      if (el.classList.contains('studio-mega')) {
        // Desktop: opens on hover too, closes a moment after the pointer leaves (no flicker on the way to the panel)
        el.addEventListener('mouseenter', () => { if (hover.matches) { clearTimeout(el._studioLeave); openAnim(el); } });
        el.addEventListener('mouseleave', () => { if (hover.matches) el._studioLeave = setTimeout(() => closeAnim(el), 180); });
        el.addEventListener('focusout', e => { if (!el.contains(e.relatedTarget)) closeAnim(el); });
      }
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls')); if(form){closeSearch(button,form);button.focus();}});
    document.querySelectorAll('details[data-studio-anim][open]').forEach(el => {if(!el.closest('.mobile-links')||el.classList.contains('is-open')){closeAnim(el);el.querySelector('summary')?.focus();}});
  });
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    document.querySelectorAll('.studio-mega[open]').forEach(el => {if(!el.contains(e.target))closeAnim(el);});
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls'));if(form&&!form.contains(e.target)&&!button.contains(e.target))closeSearch(button,form);});
  });
  const header = document.querySelector('.studio-header-wrap');
  if (header && 'ResizeObserver' in window) new ResizeObserver(() => {document.documentElement.style.setProperty('--studio-header-height',`${header.offsetHeight+12}px`);}).observe(header);
  setup(); setupAnim(document); document.addEventListener('shop:section-load',e=>{setup(e.target);setupAnim(e.target);});
})();
