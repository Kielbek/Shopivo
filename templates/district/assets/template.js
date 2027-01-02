/*
 * DISTRICT — behaviour from the design, reading the server-rendered markup instead of building it from a product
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
      tabs.forEach(t => { t.tabIndex = t === tab ? 0 : -1; t.setAttribute('aria-selected', String(t === tab)); });
      tracks.forEach((t) => { t.hidden = t.dataset.track !== tab.dataset.tab; t.style.transform = ''; });
      offset = 0;
      move(0);
    }));
    section.querySelector('.tabs')?.addEventListener('keydown', (e) => {
      if (!tabs.length || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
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
    if (button.dataset.districtReady) return;
    button.dataset.districtReady = '1';
    const mobileMenu = matchMedia('(max-width: 760px)');
    const scrim = document.querySelector('.district-drawer-scrim');
    const setOpen = (open, focus = false) => {
      links.hidden = !open; button.setAttribute('aria-expanded', String(open));
      const modal = open && mobileMenu.matches;
      if (scrim) scrim.hidden = !modal;
      document.body.classList.toggle('district-drawer-open', modal);
      if (modal) { links.setAttribute('role','dialog'); links.setAttribute('aria-modal','true'); }
      else { links.removeAttribute('role'); links.removeAttribute('aria-modal'); }
      const main = document.querySelector('#studio-main'); if(main) main.inert = modal;
      if (focus) (modal ? links.querySelector('[data-district-close]') : button)?.focus();
    };
    button.addEventListener('click', () => setOpen(links.hidden, true));
    document.querySelectorAll('[data-district-close]').forEach(x=>x.addEventListener('click',()=>setOpen(false,true)));
    document.querySelector('[data-district-search]')?.addEventListener('click',()=>{setOpen(true);links.querySelector('input')?.focus()});
    links.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', e => {
      if(links.hidden) return;
      if(e.key==='Escape')setOpen(false,true);
      if(e.key==='Tab'&&mobileMenu.matches){const els=[...links.querySelectorAll('a,button,input')].filter(x=>x.getClientRects().length);if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0]?.focus()}}
    });
    mobileMenu.addEventListener('change',()=>setOpen(false));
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
        if (open) { document.querySelectorAll('.studio-mega[open]').forEach(el => el.open = false); form.querySelector('input')?.focus(); }
      });
    });


    root.querySelectorAll('[data-studio-filter]').forEach(button => {
      if (button.dataset.studioReady) return;
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      if (!panel) return;
      button.dataset.studioReady = '1';
      const open = () => {
        panel.showModal();
        button.setAttribute('aria-expanded', 'true');
      };
      button.addEventListener('click', open);
      panel.querySelector('[data-filter-close]').addEventListener('click', () => panel.close());
      panel.addEventListener('submit', event => { if (!event.submitter?.closest('[data-shop-facet]')) panel.close(); });
      panel.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
      panel.addEventListener('click', event => {
        if (event.target !== panel) return;
        const rect = panel.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
      });
      if (location.hash === '#filtry') open();
    });

  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls')); if(form){closeSearch(button,form);button.focus();}});
    document.querySelectorAll('.studio-mega[open]').forEach(el => {el.open=false;el.querySelector('summary')?.focus();});
  });
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    document.querySelectorAll('.studio-mega[open]').forEach(el => {if(!el.contains(e.target))el.open=false;});
    document.querySelectorAll('[data-studio-search][aria-expanded=true]').forEach(button => {const form=document.getElementById(button.getAttribute('aria-controls'));if(form&&!form.contains(e.target)&&!button.contains(e.target))closeSearch(button,form);});
  });
  const header = document.querySelector('.studio-header-wrap');
  if (header && 'ResizeObserver' in window) new ResizeObserver(() => {document.documentElement.style.setProperty('--studio-header-height',`${header.offsetHeight+12}px`);}).observe(header);
  setup(); document.addEventListener('shop:section-load',e=>setup(e.target));
})();


/* FAQ — delegated events work after SPA navigation and section reloads. */
(()=>{'use strict';const sel='[data-district-faq]';const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l');
function refresh(root) {
  const category = root.querySelector('[data-faq-category][aria-pressed=true]')?.dataset.faqCategory || 'all';
  const query = norm(root.querySelector('[data-faq-search]').value.trim());
  const words = query.split(/\s+/);
  let count = 0;
  root.querySelectorAll('[data-faq-group]').forEach(group => {
    const topic = group.querySelector('h2')?.textContent || '';
    let visible = 0;
    group.querySelectorAll('.dh-question').forEach(item => {
      const text = norm([topic, item.querySelector('summary').textContent, item.querySelector('.dh-answer').textContent].join(' '));
      item.hidden = (category !== 'all' && category !== group.dataset.faqGroup) || !words.every(word => text.includes(word));
      if (!item.hidden) visible++;
    });
    group.hidden = !visible;
    count += visible;
  });
  const few = count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14);
  root.querySelector('[data-faq-count]').textContent = count + (count === 1 ? ' pytanie' : few ? ' pytania' : ' pytań');
  root.querySelector('[data-faq-empty]').hidden = !!count;
  root.querySelector('[data-faq-clear]').hidden = !query;
  root.querySelector('[data-faq-expand]').disabled = !count;
  sync(root);
}

function revealQuestion() {
  const item = document.getElementById(location.hash.slice(1));
  const root = item?.closest(sel);
  if (!root || !item.matches('.dh-question')) return;
  if (item.hidden) {
    root.querySelector('[data-faq-search]').value = '';
    root.querySelector('[data-faq-category="all"]').click();
  }
  item.open = true;
  item.scrollIntoView({block:'start'});
}
function sync(root){const ds=[...root.querySelectorAll('.dh-question:not([hidden])')];const all=ds.length>0&&ds.every(d=>d.open);const b=root.querySelector('[data-faq-expand]');b.textContent=all?'Zwiń wszystkie −':'Rozwiń wszystkie +';b.setAttribute('aria-expanded',String(all));}
function init(){document.querySelectorAll(sel+':not([data-faq-ready])').forEach(root=>{root.dataset.faqReady='true';root.querySelectorAll('[data-faq-controls]').forEach(x=>x.hidden=false);refresh(root);});}
document.addEventListener('input',e=>{if(e.target.matches('[data-faq-search]'))refresh(e.target.closest(sel));});document.addEventListener('click',e=>{const b=e.target.closest('button');const root=b?.closest(sel);if(!root)return;if(b.hasAttribute('data-faq-category')){root.querySelectorAll('[data-faq-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));refresh(root);}else if(b.hasAttribute('data-faq-clear')||b.hasAttribute('data-faq-reset')){const i=root.querySelector('[data-faq-search]');i.value='';if(b.hasAttribute('data-faq-reset'))root.querySelectorAll('[data-faq-category]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.faqCategory==='all')));refresh(root);i.focus();}else if(b.hasAttribute('data-faq-expand')){const open=b.getAttribute('aria-expanded')!=='true';root.querySelectorAll('.dh-question:not([hidden])').forEach(d=>d.open=open);sync(root);}});document.addEventListener('toggle',e=>{if(e.target.matches?.('.dh-question')){const root=e.target.closest(sel);if(root)sync(root);}},true);const start=()=>{init();revealQuestion();};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();window.addEventListener('hashchange',revealQuestion);document.addEventListener('shop:section-load',init);new MutationObserver(init).observe(document.body,{childList:true,subtree:true});})();

// The mobile drawer clones the search form. Keep each result list with its own form.
document.addEventListener('focusin', event => {
  const input = event.target;
  const form = input.closest('.shop-side [data-district-find]');
  if (!form || input.name !== 'q' || form.nextElementSibling?.matches('.district-matches')) return;
  const source = form.querySelector('template').content;
  const [categories, products, empty, error, from, release, sold] = [...source.querySelectorAll('span')].map(el => el.textContent);
  const panel = document.createElement('div');
  panel.className = 'district-matches';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const list = document.createElement('div');
  panel.append(status, list);
  form.after(panel);
  let timer, pending;
  function refresh() {
    clearTimeout(timer);
    pending?.abort();
    const q = input.value.trim();
    list.replaceChildren();
    if (q.length < 2) {
      status.textContent = source.querySelector('a') ? categories : '';
      source.querySelectorAll('a').forEach(a => list.append(a.cloneNode(true)));
      return;
    }
    status.textContent = '…';
    timer = setTimeout(async () => {
      if (!panel.isConnected) return;
      pending = new AbortController();
      const { signal } = pending;
      try {
        const response = await fetch('/_shop/search?' + new URLSearchParams({ q, lang: document.documentElement.lang }), { signal });
        if (!response.ok) throw new Error();
        const items = await response.json();
        if (signal.aborted || !panel.isConnected) return;
        status.textContent = items.length ? products : empty;
        for (const item of items) {
          const link = document.createElement('a');
          link.href = item.url;
          if (item.image) {
            const img = new Image();
            img.alt = '';
            img.onerror = () => img.remove();
            img.src = item.image;
            link.append(img);
          }
          const name = document.createElement('span');
          name.textContent = item.name;
          const price = document.createElement('strong');
          price.textContent = item.release ? release : item.soldOut ? sold : (item.range ? from + ' ' : '') + item.price;
          link.append(name, price);
          list.append(link);
        }
      } catch {
        if (!signal.aborted) status.textContent = error;
      }
    }, 220);
  }
  input.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    clearTimeout(timer);
    pending?.abort();
    form.closest('.shop-side').querySelector('.shop-side-bar button').click();
  });
  input.addEventListener('input', refresh);
  refresh();
});

// A missing category photograph should leave the heading at full width.
document.addEventListener('error', event => {
  if (event.target.matches?.('.studio-catalog-hero > img')) event.target.remove();
}, true);
document.querySelectorAll('.studio-catalog-hero > img').forEach(image => {
  if (image.complete && !image.naturalWidth) image.remove();
});
