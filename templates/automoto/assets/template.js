/*
 * AutoMoto — behaviour from the design, reading the server-rendered markup instead of building it from a product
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
    dots.forEach((d) => d.addEventListener('click', () => { show(Number(d.dataset.slide)); restart(); }));
    const seconds = Number(hero.dataset.autoplay) || 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function restart() {
      clearInterval(timer);
      if (seconds > 0 && !reduced) timer = setInterval(() => show(current + 1), seconds * 1000);
    }
    hero.addEventListener('focusin', () => clearInterval(timer));
    hero.addEventListener('focusout', restart);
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
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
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

  function setupRange(range) {
    const controls = range.querySelector('.am-controls');
    const buttons = [...controls.querySelectorAll('button')];
    if (buttons.length < 2) return;
    const lists = range.querySelectorAll('[data-am-list]');
    function choose(button) {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      lists.forEach(list => list.hidden = list.id !== button.getAttribute('aria-controls'));
    }
    buttons.forEach(b => b.addEventListener('click', () => choose(b)));
    choose(buttons[0]);
    controls.hidden = false;
  }

  function init(root) {
    root.querySelectorAll('[data-hero-slider]').forEach(setupHero);
    root.querySelectorAll('[data-product-tabs]').forEach(setupTabs);
    root.querySelectorAll('[data-am-range]').forEach(setupRange);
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
        if (open) { document.querySelectorAll('.studio-mega[open]').forEach(el => el.open = false); form.querySelector('input')?.focus(); }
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
      gallery.querySelectorAll('[data-studio-thumb]').forEach(thumb => thumb.addEventListener('click', () => {
        main.src = thumb.dataset.src; main.alt = thumb.dataset.alt || '';
        gallery.querySelectorAll('[data-studio-thumb]').forEach(t => t.setAttribute('aria-pressed', String(t === thumb)));
      }));
      const thumbs = [...gallery.querySelectorAll('[data-studio-thumb]')];
      let start;
      zoom?.addEventListener('pointerdown', e => {
        start = e.isPrimary && e.pointerType === 'touch' ? [e.clientX, e.clientY] : null;
      });
      zoom?.addEventListener('pointercancel', () => { start = null; });
      zoom?.addEventListener('click', e => {
        const origin = start;
        start = null;
        if (origin && e.detail && thumbs.length > 1) {
          const dx = e.clientX - origin[0], dy = e.clientY - origin[1];
          if (Math.abs(dx) > Math.max(36, Math.abs(dy))) {
            const index = Math.max(0, thumbs.findIndex(t => t.getAttribute('aria-pressed') === 'true'));
            thumbs[(index + (dx < 0 ? 1 : -1) + thumbs.length) % thumbs.length].click();
            return;
          }
        }
        large.src = main.currentSrc || main.src; large.alt = main.alt;
        if (typeof dialog.showModal === 'function') dialog.showModal();
      });
      dialog.querySelector('[data-studio-close]')?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
      dialog.addEventListener('close', () => zoom?.focus());
    });

    root.querySelectorAll('[data-studio-filter]').forEach(button => {
      if (button.dataset.studioReady) return;
      const form = document.getElementById(button.getAttribute('aria-controls')); if (!form) return;
      const sheet = form.nextElementSibling;
      if (!sheet?.matches('.am-filter-sheet') || !sheet.showModal) return;
      button.dataset.studioReady = '1';
      form.dataset.studioEnhanced = '1';
      const open = () => {
        if (!mobile.matches || sheet.open) return;
        sheet.append(form);
        button.setAttribute('aria-expanded', 'true');
        sheet.showModal();
      };
      sheet.addEventListener('close', () => {
        sheet.before(form);
        button.setAttribute('aria-expanded', 'false');
      });
      sheet.querySelector('[data-am-close]').onclick = () => sheet.close();
      sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
      button.addEventListener('click', open);
      form.addEventListener('submit', e => {
        if (sheet.open && !e.submitter?.closest('[data-shop-facet]')) sheet.close();
      });
      mobile.addEventListener('change', () => { if (sheet.open) sheet.close(); });
      if (location.hash === '#filtry') open();
    });
    root.querySelectorAll('[data-studio-mobile-buy]').forEach(bar => {
      if (bar.dataset.studioReady) return;
      const form = bar.closest('form'); const original = form?.querySelector('button[type="submit"]'); const button = bar.querySelector('button'); if (!original || !button) return;
      bar.dataset.studioReady = '1'; button.type = 'button';
      const amount = bar.querySelector('[data-am-mobile-price]');
      const current = form.closest('.am-detail')?.querySelector('[data-shop-price]');
      if (current && amount) {
        const syncPrice = () => {
          const price = current.cloneNode(true);
          price.querySelectorAll('del, s, .old-price').forEach(el => el.remove());
          amount.textContent = price.textContent.trim();
         };
        syncPrice();
        new MutationObserver(syncPrice).observe(current, { childList: true, subtree: true });
      }
      const update = () => {
        const pastBuyButton = original.getBoundingClientRect().bottom <= 0;
        bar.hidden = !(mobile.matches && original.getClientRects().length && pastBuyButton && !original.disabled);
      };
      button.addEventListener('click', () => { if (!original.disabled) original.click(); });
      if ('IntersectionObserver' in window) { const observer = new IntersectionObserver(() => { if (!bar.isConnected) {observer.disconnect();return;} update(); }); observer.observe(original); }
      new MutationObserver(update).observe(original, { attributes: true, attributeFilter: ['disabled'] });
      mobile.addEventListener('change',update); window.addEventListener('resize',update); update();
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls')); if(form){closeSearch(button,form);button.focus();}});
    const branch = document.activeElement?.closest('.am-branch[open]');
    if (branch) {
      branch.open = false;
      branch.querySelector('summary').focus();
      return;
    }
    document.querySelectorAll('.am-shop-menu[open],.am-catalog-menu[open],.studio-mega[open]').forEach(el => {
      el.open = false;
      if (el.getClientRects().length) el.querySelector('summary')?.focus();
    });

  });
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    document.querySelectorAll('.am-shop-menu[open],.am-catalog-menu[open],.studio-mega[open]').forEach(el => {if (!el.contains(e.target) || e.target.closest('a')) el.open = false;});
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls'));if(form&&!form.contains(e.target)&&!button.contains(e.target))closeSearch(button,form);});
  });
  const header = document.querySelector('.studio-header-wrap');
  if (header && 'ResizeObserver' in window) new ResizeObserver(() => {document.documentElement.style.setProperty('--studio-header-height',`${header.offsetHeight+12}px`);}).observe(header);
  setup(); document.addEventListener('shop:section-load',e=>setup(e.target));
})();


// Bind only the current section. Replacing it in Studio releases the old listeners.
function setupAutoMotoHelp(root) {
  const help = root.querySelector('[data-am-help]');
  if (!help || help.dataset.ready) return;
  help.dataset.ready = 'true';
  const input = help.querySelector('[data-faq-search]');
  const topics = [...help.querySelectorAll('[data-faq-category]')];
  const expand = help.querySelector('[data-faq-expand]');
  const plural = new Intl.PluralRules('pl');
  const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  const groups = [...help.querySelectorAll('[data-faq-group]')].map(group => ({
    group, questions: [...group.querySelectorAll('details')].map(item => ({
      item, text: normalize(group.querySelector('h2').textContent + ' ' + item.textContent)
    }))
  }));
  let visible = [];
  function sync() {
    const open = visible.length > 0 && visible.every(item => item.open);
    expand.textContent = open ? 'Zwiń wszystkie' : 'Rozwiń wszystkie';
    expand.setAttribute('aria-expanded', String(open));
    expand.hidden = !visible.length;
  }
  function filter(topic) {
    if (topic) topics.forEach(button => button.setAttribute('aria-pressed', String(button === topic)));
    const selected = topics.find(button => button.getAttribute('aria-pressed') === 'true');
    const words = normalize(input.value.trim()).split(/\s+/);
    visible = [];
    for (const { group, questions } of groups) {
      const match = selected.dataset.faqCategory === 'all' || selected.dataset.faqCategory === group.dataset.faqGroup;
      group.hidden = true;
      for (const { item, text } of questions) {
        item.hidden = !match || !words.every(word => text.includes(word));
        if (!item.hidden) {
          visible.push(item);
          group.hidden = false;
        }
      }
    }
    const n = visible.length;
    const label = { one: 'pytanie', few: 'pytania', many: 'pytań' }[plural.select(n)];
    help.querySelector('[data-faq-count]').textContent = n + ' ' + label;
    help.querySelector('[data-faq-empty]').hidden = n > 0;
    sync();
  }
  function revealHash() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target || !help.contains(target) || !target.matches('details,[data-faq-group]')) return;
    if (target.hidden) {
      input.value = '';
      filter(topics[0]);
    }
    if (target.matches('details')) target.open = true;
    target.scrollIntoView({ block: 'start' });
  }
  topics.forEach(button => button.addEventListener('click', () => filter(button)));
  input.addEventListener('input', () => filter());
  help.addEventListener('toggle', sync, true);
  expand.addEventListener('click', () => {
    const open = expand.getAttribute('aria-expanded') !== 'true';
    visible.forEach(item => { item.open = open; });
    sync();
  });
  help.querySelector('[data-faq-reset]').addEventListener('click', () => {
    input.value = '';
    filter(topics[0]);
    input.focus();
  });
  help.querySelectorAll('[data-faq-controls]').forEach(control => { control.hidden = false; });
  filter();
  revealHash();
  help.addEventListener('am:faq-hash', revealHash);
}
setupAutoMotoHelp(document);
document.addEventListener('shop:section-load', event => setupAutoMotoHelp(event.target));
window.addEventListener('hashchange', () => document.querySelector('[data-am-help]')?.dispatchEvent(new Event('am:faq-hash')));

// Initialise on focus so headers replaced by Studio work without global rebinding.
document.addEventListener('focusin', event => {
  const input = event.target;
  if (!input.matches('.am-shop-search input') || input.dataset.suggestReady) return;
  const form = input.form;
  const panel = form.querySelector('.am-suggest');
  if (!panel) return;
  input.dataset.suggestReady = '1';
  const list = panel.querySelector('[role=listbox]');
  const status = panel.querySelector('[role=status]');
  const all = panel.querySelector('button');
  const labels = Object.fromEntries(Array.from(panel.querySelector('[data-am-labels]').content.children,
    element => [element.dataset.key, element.textContent]));
  let timer, pending, selected;

  function fit() {
    const viewport = window.visualViewport;
    const bottom = viewport ? viewport.height + viewport.offsetTop : innerHeight;
    panel.style.setProperty('--am-room', Math.max(130, bottom - form.getBoundingClientRect().bottom - 18) + 'px');
  }
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  function close() {
    cancel();
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    window.visualViewport?.removeEventListener('resize', fit);
    window.removeEventListener('resize', fit);
  }
  function show(message, links, more = false) {
    selected = -1;
    input.removeAttribute('aria-activedescendant');
    links.forEach((link, index) => {
      link.id = list.id + '-' + index;
      link.tabIndex = -1;
      link.setAttribute('role', 'option');
      link.setAttribute('aria-selected', 'false');
    });
    list.replaceChildren(...links);
    status.textContent = message;
    all.hidden = !more;
    panel.hidden = false;
    panel.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    window.visualViewport?.addEventListener('resize', fit);
    window.addEventListener('resize', fit);
    fit();
  }
  function hit(item) {
    const link = form.querySelector('[data-am-hit]').content.firstElementChild.cloneNode(true);
    link.href = item.url;
    link.querySelector('span').textContent = item.name;
    link.querySelector('strong').textContent = item.release ? labels.release : item.soldOut ? labels.sold :
      (item.range ? labels.from + ' ' : '') + item.price;
    if (item.image) {
      const image = new Image();
      image.alt = '';
      image.src = item.image;
      image.onerror = () => image.remove();
      link.prepend(image);
    }
    return link;
  }
  function refresh() {
    form.closest('header').querySelectorAll('details[open]').forEach(menu => menu.open = false);
    cancel();
    const q = input.value.trim();
    if (q.length < 2) {
      const links = Array.from(form.querySelector('[data-am-categories]').content.cloneNode(true).children);
      return links.length ? show(labels.categories, links) : close();
    }
    show(labels.wait, []);
    timer = setTimeout(async () => {
      pending = new AbortController();
      const { signal } = pending;
      try {
        const params = new URLSearchParams({ q, lang: document.documentElement.lang });
        const response = await fetch('/_shop/search?' + params, { signal });
        if (!response.ok) throw new Error();
        const items = await response.json();
        if (!signal.aborted) show(items.length ? labels.products : labels.empty, items.map(hit), !!items.length);
      } catch {
        if (!signal.aborted) show(labels.error, [], true);
      }
    }, 240);
  }
  input.addEventListener('input', refresh);
  input.addEventListener('focus', refresh);
  input.addEventListener('click', () => { if (panel.hidden) refresh(); });
  panel.addEventListener('mousedown', e => {
    if (e.target.closest('a,button')) e.preventDefault();
  });
  form.addEventListener('focusout', e => { if (!form.contains(e.relatedTarget)) close(); });
  form.addEventListener('submit', close);
  form.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) {
      e.preventDefault();
      input.focus();
      close();
      return;
    }
    if (e.target !== input || panel.hidden || e.isComposing) return;
    const links = list.children;
    if (e.key === 'Enter' && links[selected]) {
      e.preventDefault();
      links[selected].click();
      close();
    }
    if (!links.length || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    links[selected]?.setAttribute('aria-selected', 'false');
    selected = e.key === 'ArrowDown' ? (selected + 1) % links.length : selected <= 0 ? links.length - 1 : selected - 1;
    links[selected].setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', links[selected].id);
    links[selected].scrollIntoView({ block: 'nearest' });
  });
  refresh();
});

// Render the same variant picker, prices and stock rules as the full product page.
document.addEventListener('click', async event => {
  const link = event.target.closest('a[data-am-quick]');
  const template = document.querySelector('template[data-am-preview]');
  if (!link || !template || event.defaultPrevented || event.button || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey || !window.HTMLDialogElement) return;
  event.preventDefault();
  const dialog = template.content.firstElementChild.cloneNode(true);
  const target = dialog.querySelector('[data-am-preview-content]');
  const controller = new AbortController();
  const close = () => dialog.close();
  dialog.querySelector('[data-am-close]').onclick = close;
  dialog.querySelector('[data-am-product-link]').href = link.href;
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    controller.abort();
    dialog.remove();
  });
  document.addEventListener('shop:drawer:open', close, { signal: controller.signal });
  (document.getElementById('studio-main') || document.body).append(dialog);
  dialog.showModal();
  try {
    const url = new URL(link.href);
    const params = new URLSearchParams({ path: url.pathname + url.search, ids: 'main' });
    const response = await fetch('/_shop/sections?' + params, { signal: controller.signal });
    if (!response.ok) throw new Error();
    const { main } = await response.json();
    if (!dialog.open) return;
    const doc = document.createElement('template');
    doc.innerHTML = main;
    const detail = doc.content.querySelector('.am-detail');
    if (!detail || detail.querySelector('.shop-release') || !detail.querySelector('[data-shop-add-form]')) throw new Error();
    detail.querySelectorAll('.pdp-info, .studio-buy-mobile, .studio-delivery, [data-shop-notify], .shop-share, script').forEach(el => el.remove());
    detail.setAttribute('data-shop-section', 'am-quick');
    const fav = link.closest('.product')?.querySelector('[data-shop-fav]');
    if (fav) detail.querySelector('[data-shop-fav]')?.setAttribute('aria-pressed', fav.getAttribute('aria-pressed'));
    target.replaceChildren(detail);
    target.setAttribute('aria-busy', 'false');
    detail.dispatchEvent(new CustomEvent('shop:section-load', { bubbles: true, detail: { id: 'am-quick' } }));
  } catch {
    if (dialog.open) location.assign(link.href);
  }
});

// Keep the code selectable when clipboard permissions are unavailable.
function setupRewardCodes(root) {
  if (!navigator.clipboard?.writeText) return;
  for (const code of root.querySelectorAll('.shop-loyalty__codes li:not(.is-used) [data-shop-loyalty-code]')) {
    if (code.parentElement.querySelector('.am-copy')) continue;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'am-copy';
    copy.textContent = 'Kopiuj kod';
    copy.setAttribute('aria-live', 'polite');
    let timer;
    copy.addEventListener('click', async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(code.textContent.trim());
        copy.textContent = 'Skopiowano';
      } catch {
        window.getSelection()?.selectAllChildren(code);
        copy.textContent = 'Skopiuj zaznaczony kod';
      }
      timer = setTimeout(() => { copy.textContent = 'Kopiuj kod'; }, 3000);
    });
    code.parentElement.append(copy);
  }
}
setupRewardCodes(document);
document.addEventListener('shop:section-load', event => setupRewardCodes(event.target));
