/*
 * Lullora — behaviour from the design, reading the server-rendered markup: the home catalogue filters by category in
 * place (every list is already on the page) and the mobile menu. Cart, favourites, newsletter and filters of the
 * catalogue page are handled by the platform runtime (data-shop-*).
 */
(() => {
  'use strict';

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
    window.addEventListener('resize', () => { if (innerWidth > 760) close(); });
  }

  // Product page: the favourites button text follows its state
  function setupWish(root) {
    root.querySelectorAll('.wish[data-shop-fav]').forEach((b) => {
      const label = b.querySelector('span');
      const sync = () => { if (label) label.textContent = b.getAttribute('aria-pressed') === 'true' ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'; };
      new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ['aria-pressed'] });
      sync();
    });
  }

  const mobile = matchMedia('(max-width: 800px)');
  function init(root) {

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




    root.querySelectorAll('[data-catalog]').forEach(setupCatalog);
    setupMenu(root);
    setupWish(root);
  }
  init(document);
  document.addEventListener('shop:section-load', (e) => init(e.target));
})();
