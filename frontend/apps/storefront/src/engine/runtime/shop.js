/*
 * Shopivo storefront runtime — the shop behaviour every template gets, wired through data-shop-* attributes in the
 * template's HTML (contract: docs/TEMPLATE_FORMAT.md). Plain browser JavaScript, no build step, no dependencies.
 *
 * The cart token and favourites are kept both in cookies (so the server can render the cart and favourites pages) and
 * in localStorage under the keys the checkout pages use, so the visitor keeps one cart across all pages.
 */
(() => {
  'use strict';
  const API = '/api/v1/storefront';
  const config = (() => {
    try {
      return JSON.parse(document.getElementById('shop-config')?.textContent || '{}');
    } catch {
      return {};
    }
  })();
  // ------------------------------------------------------------------------------------------- language
  // A page in another language (/en/…): the script's messages, the texts it adds to the page and its links follow it
  const LANGUAGE = config.language || null;
  const PREFIX = config.prefix || '';
  const MESSAGES = config.messages || {};
  const PATTERNS = Object.keys(MESSAGES).filter((k) => k.includes('{}')).map((k) => ({
    re: new RegExp('^' + k.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$'), out: MESSAGES[k],
    fixed: k.replace(/\{\}/g, '').length }))
    // the most specific first: "{} wygasł." before "Kod {}", which would otherwise take the whole sentence
    .sort((a, b) => b.fixed - a.fixed);
  /** A message in the page's language (as it is when there is no translation). */
  function tr(text) {
    if (!LANGUAGE || typeof text !== 'string') return text;
    const key = text.replace(/\s+/g, ' ').trim();
    if (MESSAGES[key] !== undefined) return MESSAGES[key];
    for (const p of PATTERNS) {
      const m = p.re.exec(key);
      // a part can be a message of its own ("{} Usuń kod…" around the reason the code was refused)
      if (m) return p.out.replace(/\{(\d)\}/g, (_, i) => tr(m[Number(i) + 1]));
    }
    return text;
  }
  /** A store page's address in the page's language ("/koszyk" → "/en/koszyk"). (`local` is the localStorage helper.) */
  function localPath(path) {
    if (!PREFIX || typeof path !== 'string' || !/^\/(?!\/)/.test(path) || /^\/(_shop|_t|api)\b/.test(path)) return path;
    if (path === PREFIX || path.startsWith(PREFIX + '/') || path.startsWith(PREFIX + '?')) return path;
    return path === '/' ? PREFIX : PREFIX + path;
  }
  /** A store path without the language prefix ("/en/koszyk" → "/koszyk"). */
  function plainPath(path) {
    if (!PREFIX) return path;
    if (path === PREFIX) return '/';
    return path.startsWith(PREFIX + '/') ? path.slice(PREFIX.length) : path;
  }
  /** Texts the script (or a template's own script) puts on the page are translated as they appear. */
  const SKIP = 'script,style,textarea,[translate="no"]';
  function translateElement(el) {
    for (const a of ['placeholder', 'aria-label', 'title']) {
      const v = el.getAttribute(a);
      if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
    // a link to the page in another language (the language switch) keeps its address
    if (el.tagName === 'A' && !el.hasAttribute('hreflang')) {
      const h = el.getAttribute('href');
      if (h && localPath(h) !== h) el.setAttribute('href', localPath(h));
    }
  }
  function translateNode(node) {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest(SKIP)) return;
      const t = tr(node.data);
      if (t !== node.data) node.data = node.data.replace(node.data.trim(), t);
      return;
    }
    if (node.nodeType !== 1 || node.closest(SKIP)) return;
    translateElement(node);
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === 3) {
        const t = tr(n.data);
        if (t !== n.data) n.data = n.data.replace(n.data.trim(), t);
      } else translateElement(n);
    }
  }
  if (LANGUAGE) {
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'childList') r.addedNodes.forEach(translateNode);
        else if (r.type === 'attributes' && r.target.nodeType === 1) {
          const v = r.target.getAttribute(r.attributeName);
          const t = tr(v);
          if (v && t !== v) r.target.setAttribute(r.attributeName, t);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
  }

  const CART_COOKIE = config.cartCookie || 'shopivo_cart';
  const FAV_COOKIE = config.favCookie || 'shopivo_fav';
  const CART_KEY = 'shopivo.cart';
  const CART_REVISION = 'shopivo.cart.revision';
  let cartRevision = local(CART_REVISION);
  function publishCartChange() {
    local(CART_REVISION, String(Date.now()));
    cartRevision = local(CART_REVISION);
  }
  const FAV_KEY = 'sf-wishlist';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const preview = new URLSearchParams(location.search).get('podglad');

  // ------------------------------------------------------------------------------------------- storage

  function getCookie(name) {
    for (const part of document.cookie.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === name) {
        try { return decodeURIComponent(v.join('=')); } catch { return null; }
      }
    }
    return null;
  }
  function setCookie(name, value, days) {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${value ? days * 86400 : 0}; SameSite=Lax${secure}`;
  }
  // Recently viewed (ids only, newest first, max 20, in this store's cookie): „Dla Ciebie” takes them into account
  const SEEN_COOKIE = config.seenCookie || 'shopivo_seen';
  if (config.seen && UUID.test(config.seen)) {
    const before = (getCookie(SEEN_COOKIE) || '').split(',').filter((id) => UUID.test(id) && id !== config.seen);
    setCookie(SEEN_COOKIE, [config.seen, ...before].slice(0, 20).join(','), 90);
  }
  function local(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* private mode: cookies still work */
    }
    return null;
  }

  function cartToken() {
    const fromCookie = getCookie(CART_COOKIE);
    if (fromCookie) return fromCookie;
    const fromCheckout = local(CART_KEY);
    if (fromCheckout) setCookie(CART_COOKIE, fromCheckout, 30);
    return fromCheckout;
  }
  function saveCartToken(token) {
    setCookie(CART_COOKIE, token || '', 30);
    local(CART_KEY, token || null);
  }

  let saved = config.saved ?? null;
  function favourites() { return saved ? saved.slice() : []; }
  function deviceFavourites() {
    if (config.demo) return [];
    const ids = new Set((getCookie(FAV_COOKIE) || '').split(',').filter((id) => UUID.test(id)));
    try {
      for (const id of JSON.parse(local(FAV_KEY) || '[]')) if (UUID.test(id)) ids.add(id);
    } catch {
      /* ignore a broken value */
    }
    return [...ids].slice(-60);
  }
  // ------------------------------------------------------------------------------------------- events

  /**
   * Template events (docs/TEMPLATE_CONTRACT.md): `shop:<name>` on document, detail = data. Cancelable ones let a
   * template replace the engine's default behaviour (e.g. its own toast) with event.preventDefault().
   */
  function emit(name, detail, cancelable = false) {
    return document.dispatchEvent(new CustomEvent('shop:' + name, { detail, cancelable }));
  }

  // ------------------------------------------------------------------------------------------- API

  /** Fields the API rejected, in the form being sent: marked and the first one focused. */
  function markInvalid(fields) {
    const form = document.activeElement?.closest?.('form');
    if (!form) return;
    let first = null;
    for (const f of fields) {
      const name = String(f.field || '').split(/[.[\]]/).filter(Boolean).pop();
      const input = name && [...form.elements].find((el) => el.name === name || el.name?.endsWith('.' + name));
      if (!input) continue;
      input.setAttribute('aria-invalid', 'true');
      input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true });
      first = first || input;
    }
    first?.focus();
  }

  async function api(method, path, body, token, extra) {
    // Template preview: example catalogue only; nothing is bought, saved or sent
    if (config.demo) {
      if (method !== 'GET') throw new Error('To podgląd szablonu z przykładowymi produktami — koszyk, zamówienia i zapisy działają w Twoim sklepie.');
      path = '/demo/' + config.demo + path;
    }
    // X-Requested-With: the API's CSRF check for account and newsletter requests (a cross-site form cannot set it)
    const headers = { Accept: 'application/json', 'X-Requested-With': 'shopivo', ...(extra || {}) };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['X-Cart-Token'] = token;
    if (preview) headers['X-Store-Preview'] = preview;
    if (LANGUAGE) headers['X-Shop-Language'] = LANGUAGE;
    const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const fields = Array.isArray(data?.errors) ? data.errors : [];
      // a rejected form: the first reason with it ("The form contains errors." alone says nothing) and that field marked
      const reason = fields[0]?.message ? ' ' + tr(fields[0].message) : '';
      const error = new Error(tr((data && data.detail) || 'Coś poszło nie tak. Spróbuj ponownie.') + reason);
      if (fields.length) markInvalid(fields);
      error.status = res.status;
      error.code = data?.code;
      throw error;
    }
    return data;
  }

  // ------------------------------------------------------------------------------------------- recommendations
  // „Sprzedaż z poleceń”: a product added from a recommendation (similar, bought together, cart suggestion) — straight
  // from its „Dodaj” or on its page after a click on it — goes to the cart with its source; the order keeps it.
  const REC_KEY = 'shopivo.recs';
  const REC_SOURCES = ['SIMILAR', 'TOGETHER', 'CART', 'FOR_YOU', 'RECENT'];
  const pageRecs = config.recs && typeof config.recs === 'object' ? config.recs : {};

  function slugOfLink(href) {
    try {
      const m = plainPath(new URL(href, location.href).pathname).match(/^\/produkt\/([^/]+)\/?$/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch {
      return null;
    }
  }

  function recSourceOf(el, slug) {
    const source = el.closest('[data-shop-rec]')?.getAttribute('data-shop-rec') || (slug ? pageRecs[slug] : null);
    return REC_SOURCES.includes(source) ? source : null;
  }

  function rememberedRecs() {
    try {
      const recs = JSON.parse(sessionStorage.getItem(REC_KEY) || '{}');
      return recs && typeof recs === 'object' ? recs : {};
    } catch {
      return {};
    }
  }

  function rememberRec(slug, source) {
    const recs = rememberedRecs();
    delete recs[slug];
    recs[slug] = source;
    const keys = Object.keys(recs).slice(-20);
    try { sessionStorage.setItem(REC_KEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, recs[k]])))); } catch { /* not counted */ }
  }

  /** The source of the product page being viewed, when it was opened from a recommendation in this visit. */
  function currentPageRec() {
    const slug = slugOfLink(location.href);
    const source = slug ? rememberedRecs()[slug] : null;
    return REC_SOURCES.includes(source) ? source : null;
  }

  document.addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    const slug = link && slugOfLink(link.getAttribute('href'));
    const source = slug && recSourceOf(link, slug);
    if (source) {
      rememberRec(slug, source);
      recClick(source);
    }
  }, true);

  // CTR of recommendations: a block counts as shown once per kind and page when half of it (or of a recommended
  // product's card) is on screen; a click on a product in it or its „Dodaj” counts as a click. Counters only.
  const recShown = new Set();
  const recSeen = new WeakSet();
  const recObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      recObserver.unobserve(e.target);
      const kind = e.target.closest('[data-shop-rec]')?.getAttribute('data-shop-rec') || pageRecs[slugOfLink(e.target.getAttribute('href') || '')];
      if (!REC_SOURCES.includes(kind) || recShown.has(kind)) continue;
      recShown.add(kind);
      visit('rec_view', { rec: kind });
    }
  }, { threshold: 0.5 }) : null;

  function observeRecs() {
    if (!recObserver || editingPreview) return;
    const targets = [];
    // A block with a box of its own is watched as a whole; a section wrapper (display: contents) through its products
    for (const box of document.querySelectorAll('[data-shop-rec]')) {
      if (getComputedStyle(box).display !== 'contents') targets.push(box);
      else targets.push(...box.querySelectorAll('a[href*="/produkt/"]'));
    }
    if (Object.keys(pageRecs).length) {
      for (const a of document.querySelectorAll('a[href*="/produkt/"]')) {
        const slug = slugOfLink(a.getAttribute('href'));
        if (slug && pageRecs[slug] && !a.closest('[data-shop-rec]')) targets.push(a);
      }
    }
    for (const el of targets) {
      if (recSeen.has(el)) continue;
      recSeen.add(el);
      recObserver.observe(el);
    }
  }

  function recClick(kind) {
    if (!editingPreview) visit('rec_click', { rec: kind });
  }

  // Serialize cart changes in this page, including creation of the first token. A failed operation
  // must not poison the queue; the next action can still run against the current cart.
  let cartQueue = Promise.resolve();
  function queueCart(operation) {
    const next = cartQueue.then(operation);
    cartQueue = next.catch(() => {});
    return next;
  }

  function addToCart(variantId, quantity, source) {
    return queueCart(async () => {
      const cart = await addToCartRaw(variantId, quantity, source);
      trackAddToCart(cart, variantId, quantity);
      publishCartChange();
      setCounts(cart.itemCount, cart);
      return cart;
    });
  }

  function changeQuantity(variantId, quantity) {
    return queueCart(async () => {
      const token = cartToken();
      if (!token) return null;
      const cart = await api('PATCH', '/cart/items/' + encodeURIComponent(variantId), { quantity }, token);
      publishCartChange();
      setCounts(cart.itemCount, cart);
      return cart;
    });
  }

  async function addToCartRaw(variantId, quantity, source) {
    const body = REC_SOURCES.includes(source) ? { variantId, quantity, source } : { variantId, quantity };
    let token = cartToken();
    if (!token) {
      const created = await api('POST', '/cart', null);
      token = created.token;
      saveCartToken(token);
    }
    try {
      return await api('POST', '/cart/items', body, token);
    } catch (e) {
      if (e.status !== 404) throw e;
      // A missing variant can also return 404. Only replace the cart after confirming that the cart
      // itself expired; otherwise the shopper would lose all previous items on a deleted product.
      try {
        await api('GET', '/cart', undefined, token);
      } catch (missing) {
        if (missing.status !== 404) throw missing;
        const created = await api('POST', '/cart', null);
        saveCartToken(created.token);
        return api('POST', '/cart/items', body, created.token);
      }
      throw e;
    }
  }

  // ------------------------------------------------------------------------------------------- UI helpers

  let toastTimer;
  function toast(message) {
    if (!emit('toast', { message }, true)) return;
    const el = document.querySelector('[data-shop-toast]');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  /** "Darmowa dostawa od …" bars: what is missing to the threshold for the cart's value. */
  function syncFreeShipping(subtotal) {
    document.querySelectorAll('[data-shop-free-shipping]').forEach((bar) => {
      const from = Number(bar.dataset.shopFreeShipping);
      if (!(from > 0)) return;
      const fmt = (v) => moneyFormat.format(v / 100).replace(',00', '');
      const missing = from - subtotal;
      const template = subtotal <= 0 ? bar.dataset.idle : missing > 0 ? bar.dataset.missing : bar.dataset.done;
      const text = bar.querySelector('[data-shop-free-shipping-text]');
      if (text) text.textContent = (template || '').replace('{kwota}', fmt(from)).replace('{brakuje}', fmt(Math.max(0, missing)));
      const track = bar.querySelector('[data-shop-free-shipping-track]');
      if (track) {
        track.hidden = subtotal <= 0;
        const fill = track.querySelector('[data-shop-free-shipping-fill]');
        if (fill) fill.style.width = Math.min(100, Math.floor((subtotal * 100) / from)) + '%';
      }
    });
  }

  function setCounts(cartCount, cart) {
    if (cart && typeof cart.subtotalMinor === 'number') syncFreeShipping(cart.subtotalMinor);
    if (cart) {
      emit('cart:updated', { cart, count: cartCount });
      void drawerChanged('cart');
    }
    if (typeof cartCount === 'number') {
      document.querySelectorAll('[data-shop-cart-count]').forEach((el) => { el.textContent = String(cartCount); el.dataset.count = String(cartCount); });
      document.querySelectorAll('[data-shop-cart-label]').forEach((el) => {
        el.setAttribute('aria-label', el.dataset.shopCartLabel.replace('{count}', String(cartCount)));
      });
    }
    const favs = favourites().length;
    document.querySelectorAll('[data-shop-fav-count]').forEach((el) => { el.textContent = String(favs); el.dataset.count = String(favs); });
    document.querySelectorAll('[data-shop-fav-label]').forEach((el) => {
      el.setAttribute('aria-label', el.dataset.shopFavLabel.replace('{count}', String(favs)));
    });
  }

  function syncFavButtons(root = document) {
    if (config.accountsDisabled) {
      root.querySelectorAll('[data-shop-fav], a[href="' + localPath('/ulubione') + '"]').forEach(el => el.remove());
      return;
    }
    const ids = new Set(favourites());
    root.querySelectorAll('[data-shop-fav]').forEach((b) => {
      const on = ids.has(b.dataset.shopFav);
      b.setAttribute('aria-pressed', String(on));
      if (b.dataset.on && b.dataset.off) b.textContent = on ? b.dataset.on : b.dataset.off;
      if (b.dataset.ariaOn && b.dataset.ariaOff) b.setAttribute('aria-label', on ? b.dataset.ariaOn : b.dataset.ariaOff);
    });
  }

  /** Re-renders sections of the current page on the server and swaps them in (cart page after a change…). */
  const refreshTickets = new Map();
  let refreshTicket = 0;
  function previewPath() {
    const url = new URL(location.href);
    if (config.demo) url.searchParams.set('szablon', config.demo);
    return url.pathname + url.search;
  }

  async function refreshSections(ids, onlyRegions) {
    const ticket = ++refreshTicket;
    for (const id of ids) refreshTickets.set(id, ticket);
    const path = previewPath();
    try {
      const res = await fetch(`/_shop/sections?path=${encodeURIComponent(path)}&ids=${encodeURIComponent(ids.join(','))}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('sections ' + res.status);
      const html = await res.json();
      for (const [id, markup] of Object.entries(html)) {
        // An older request finishing late cannot overwrite a more recent cart/filter state.
        if (refreshTickets.get(id) !== ticket) continue;
        const current = document.querySelector(`[data-shop-section="${CSS.escape(id)}"]`);
        if (!current) continue;
        const next = new DOMParser().parseFromString(markup, 'text/html').body.firstElementChild;
        if (!next) continue;
        const notify = (node) => {
          syncFavButtons(node);
          node.dispatchEvent(new CustomEvent('shop:section-load', { bubbles: true, detail: { id, partial: !!onlyRegions } }));
        };
        if (onlyRegions) {
          next.querySelectorAll('[data-shop-region]').forEach((region) => {
            const old = current.querySelector(`[data-shop-region="${CSS.escape(region.dataset.shopRegion)}"]`);
            if (old) { old.replaceWith(region); notify(region); }
          });
        } else {
          current.replaceWith(next);
          notify(next);
        }
      }
    } catch (e) {
      // Superseded filter requests must not reload the old URL on failure.
      if (ids.some((id) => refreshTickets.get(id) === ticket)) throw e;
    }
  }

  function sectionOf(el) {
    return el.closest('[data-shop-section]')?.dataset.shopSection;
  }

  // ------------------------------------------------------------------------------------------- actions

  async function quickAdd(button) {
    const slug = button.dataset.product;
    button.disabled = true;
    try {
      const product = await api('GET', '/products/' + encodeURIComponent(slug));
      const available = product.variants.filter((v) => v.available);
      // Products with options are chosen on their page
      if (product.variants.length !== 1 || available.length !== 1) {
        const source = recSourceOf(button, slug);
        if (source) {
          rememberRec(slug, source);
          recClick(source);
        }
        location.href = localPath('/produkt/' + encodeURIComponent(slug));
        return;
      }
      const recSource = recSourceOf(button, slug);
      if (recSource) recClick(recSource);
      await addToCart(available[0].id, 1, recSource);
      if (!openDrawer('cart')) toast('Dodano do koszyka');
    } catch (e) {
      toast(e.message);
    } finally {
      button.disabled = false;
    }
  }

  // Only the account API owns saved products. The former device list is offered for explicit import.
  const pendingHeart = 'shopivo.pending-heart';
  let saving = false;
  function signInForHeart(id) {
    try { sessionStorage.setItem(pendingHeart, JSON.stringify({ id, until: Date.now() + 900000 })); } catch {}
    location.href = localPath('/konto/logowanie?powrot=%2Fulubione');
  }

  async function changeSaved(ids, remove, button, importing = false) {
    if (saving || !ids.length) return;
    saving = true;
    button?.setAttribute('aria-busy', 'true');
    try {
      const updated = remove ? await api('DELETE', '/account/wishlist/' + ids[0])
        : await api('POST', '/account/wishlist', { productIds: ids });
      saved = updated;
      if (importing) {
        setCookie(FAV_COOKIE, '', 0);
        local(FAV_KEY, null);
      }
      emit('favorites:updated', { ids: favourites(), id: ids[0], added: !remove });
      syncFavButtons();
      setCounts();
      toast(remove ? 'Usunięto z ulubionych' : 'Dodano do ulubionych');
      const list = document.querySelector('[data-shop-favorites]');
      if (list) {
        const section = sectionOf(list);
        if (!section) return location.reload();
        await refreshSections([section]).catch(() => location.reload());
        offerImport();
      }
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        if (!remove && !importing) signInForHeart(ids[0]);
        else location.href = localPath('/konto/logowanie?powrot=%2Fulubione');
      } else toast(error.message);
    } finally {
      saving = false;
      button?.removeAttribute('aria-busy');
    }
  }

  function toggleFavourite(button) {
    if (config.demo || editingPreview) { toast('To podgląd szablonu — ulubione zapisujesz w swoim sklepie.'); return; }
    const id = button.dataset.shopFav;
    if (!UUID.test(id) || config.accountsDisabled) return;
    if (!saved) return signInForHeart(id);
    void changeSaved([id], saved.includes(id), button);
  }

  function offerImport() {
    if (!saved) return;
    const panel = document.querySelector('[data-saved-import]');
    if (!panel) return;
    const ids = deviceFavourites().filter(id => !saved.includes(id));
    panel.hidden = !ids.length;
    const button = panel.querySelector('button');
    button.onclick = () => changeSaved(ids, false, button, true);
  }

  function initSaved() {
    if (!saved || !document.querySelector('[data-shop-favorites]')) return;
    offerImport();
    try {
      const pending = JSON.parse(sessionStorage.getItem(pendingHeart) || 'null');
      sessionStorage.removeItem(pendingHeart);
      if (pending?.until > Date.now() && UUID.test(pending.id) && !saved.includes(pending.id)) {
        void changeSaved([pending.id], false);
      }
    } catch { /* session storage is optional */ }
  }

  // Keep the summary and controls in sync with server pricing. Never hide an unchecked line locally.
  function syncSelection() {
    const all = document.querySelector('[data-basket-all]');
    if (all) all.indeterminate = !!document.querySelector('[data-basket-line]:checked') && !!document.querySelector('[data-basket-line]:not(:checked)');
  }
  syncSelection();
  document.addEventListener('shop:section-load', syncSelection);

  async function refreshBasket(root, focusSelector) {
    const id = sectionOf(root);
    if (!id) return location.reload();
    const code = root.querySelector('[data-shop-discount-input]');
    const draft = code?.closest('details')?.open ? code.value : null;
    try {
      await refreshSections([id]);
    } catch { return location.reload(); }
    const next = document.querySelector('.basket-page');
    const input = next?.querySelector('[data-shop-discount-input]');
    if (input && draft !== null) {
      input.value = draft;
      input.closest('details').open = true;
    }
    if (focusSelector && document.activeElement === document.body) next?.querySelector(focusSelector)?.focus({ preventScroll: true });
  }

  document.addEventListener('change', async event => {
    const input = event.target.closest?.('[data-basket-all],[data-basket-line]');
    if (!input) return;
    const root = input.closest('.basket-page');
    const lines = [...root.querySelectorAll('[data-basket-line]')];
    const all = input.hasAttribute('data-basket-all');
    if (all) lines.forEach(line => line.checked = input.checked);
    const variantIds = lines.filter(line => line.checked).map(line => line.value);
    const token = cartToken();
    if (!token) return location.reload();
    root.setAttribute('aria-busy', 'true');
    root.inert = true;
    try {
      const cart = await queueCart(() => api('PATCH', '/cart/selection', { variantIds }, token));
      publishCartChange();
      setCounts(cart.itemCount, cart);
      await refreshBasket(root, all ? '[data-basket-all]' : '[data-basket-line][value="' + CSS.escape(input.value) + '"]');
    } catch (error) {
      root.querySelectorAll('input[type="checkbox"]').forEach(el => el.checked = el.defaultChecked);
      syncSelection();
      toast(error.message);
    } finally {
      root.inert = false;
      root.removeAttribute('aria-busy');
    }
  });

  // Only horizontal touch drags reveal removal. The normal button remains available without gestures.
  let basketDrag;
  let revealedRow;
  const revealWidth = 80;
  // Some touch browsers suppress a native click immediately after a swipe.
  // Handle a distinct, stationary tap only, never the end of the drag itself.
  function bindRemovalTap(button) {
    if (button.dataset.tapReady) return;
    button.dataset.tapReady = '1';
    let start;
    button.addEventListener('touchstart', e => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    }, { passive: true });
    button.addEventListener('touchcancel', () => { start = null; });
    button.addEventListener('touchend', e => {
      if (!start || !e.cancelable) return;
      e.preventDefault();
      const end = e.changedTouches[0];
      const tap = Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) < 10;
      start = null;
      if (tap && revealedRow?.contains(button)) button.click();
    }, { passive: false });
  }
  function settleBasket(row, open) {
    if (open) bindRemovalTap(row.querySelector('.basket-remove'));
    row.classList.remove('is-sliding');
    row.classList.toggle('is-revealed', open);
    row.style.removeProperty('--basket-offset');
    revealedRow = open ? row : null;
  }
  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const row = e.target.closest('.basket-row');
    if (revealedRow && row !== revealedRow) settleBasket(revealedRow, false);
    if (!row || e.pointerType !== 'touch' || innerWidth > 820 || e.target.closest('.basket-remove')) return;
    basketDrag = { row, id:e.pointerId, x:e.clientX, y:e.clientY, open:row === revealedRow };
  }, true);
  document.addEventListener('pointermove', e => {
    const drag = basketDrag;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.active) {
      const dy = Math.abs(e.clientY - drag.y);
      if (Math.max(Math.abs(dx), dy) < 9) return;
      if (Math.abs(dx) < dy * 1.4 || (!drag.open && dx > 0)) {
        basketDrag = null;
        return;
      }
      drag.active = true;
      drag.row.setPointerCapture(e.pointerId);
      drag.row.classList.add('is-sliding');
    }
    drag.dx = dx;
    const offset = Math.max(-revealWidth, Math.min(0, dx - (drag.open ? revealWidth : 0)));
    drag.row.style.setProperty('--basket-offset', offset + 'px');
  });
  function finishBasketDrag(e) {
    const drag = basketDrag;
    if (!drag || drag.id !== e.pointerId) return;
    basketDrag = null;
    if (!drag.active) return;
    const open = e.type === 'pointercancel' ? drag.open : drag.open ? drag.dx < 30 : drag.dx < -36;
    settleBasket(drag.row, open);
  }
  document.addEventListener('pointerup', finishBasketDrag);
  document.addEventListener('pointercancel', finishBasketDrag);
  document.addEventListener('click', e => {
    if (!revealedRow || !revealedRow.contains(e.target) || e.target.closest('.basket-remove')) return;
    // A captured swipe generates a click on the row itself.
    if (e.target === revealedRow || !e.detail) return;
    e.preventDefault();
    e.stopPropagation();
    settleBasket(revealedRow, false);
  }, true);
  document.addEventListener('keydown', e => {
    if (revealedRow && (e.key === 'Escape' || e.key === 'Tab')) settleBasket(revealedRow, false);
  });

  async function setQuantity(button) {
    const variant = button.dataset.shopCartSet;
    const quantity = Math.round(Math.max(0, Math.min(99, Number(button.dataset.quantity) || 0)));
    if (!UUID.test(variant)) return;
    const basket = button.closest('.basket-page');
    const panel = button.closest('[data-shop-drawer]');
    if (basket) {
      basket.inert = true;
      basket.setAttribute('aria-busy', 'true');
    }
    button.disabled = true;
    try {
      const cart = await changeQuantity(variant, quantity);
      if (!cart) return;
      if (basket) {
        const focus = quantity ? '[data-shop-cart-set="' + variant + '"][data-step="' + button.dataset.step + '"]:enabled' : '[data-basket-line],.buy-empty a';
        await refreshBasket(basket, focus);
        return;
      }
      if (panel) {
        // setCounts re-renders the panel; the cart page under it shows the same lines
        const page = document.querySelector('.basket-page');
        if (page) await refreshBasket(page);
        return;
      }
      const section = sectionOf(button);
      if (section) await refreshSections([section]);
    } catch (e) {
      toast(e.message);
    } finally {
      if (basket) {
        basket.inert = false;
        basket.removeAttribute('aria-busy');
      }
      button.disabled = false;
    }
  }

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const add = target.closest('button[data-shop-add]');
    if (add) {
      e.preventDefault();
      void quickAdd(add);
      return;
    }
    const fav = target.closest('[data-shop-fav]');
    if (fav) {
      e.preventDefault();
      toggleFavourite(fav);
      return;
    }
    const set = target.closest('[data-shop-cart-set]');
    if (set) {
      e.preventDefault();
      void setQuantity(set);
    }
  });

  // ------------------------------------------------------------------------------------------- side panel

  /*
   * Cart panel (mini-cart). The template draws all of it: its `cart-drawer` section, rendered by the
   * engine at /_shop/drawer (docs/TEMPLATE_CONTRACT.md). The runtime only puts that HTML in the page, opens and closes
   * it and refreshes it after a change. The section's markup:
   *   [data-shop-drawer-root]        the whole thing, appended to <body>; hidden + inert while closed
   *     [data-shop-drawer-close]     backdrop / close buttons (any number)
   *     [data-shop-drawer]           the dialog itself (role="dialog", aria-labelledby="shop-drawer-title")
   * Open state: html.shop-drawer-open (the template's CSS animates from it), html.shop-drawer-lock stops page scroll.
   * Off when the merchant chose „Osobna strona” in the header (config.drawers) and on the cart page.
   */
  const DRAWER_PATHS = { '/koszyk': 'cart' };
  let drawerRoot = null;
  let drawerKind = null;
  let drawerReturn = null;
  let drawerSeq = 0;
  const drawerPrefetch = {};

  function drawersOn(kind) {
    return kind === 'cart' && !!config.drawers && location.pathname !== localPath('/koszyk');
  }

  function fetchDrawer(kind) {
    const query = new URLSearchParams({ typ: 'koszyk' });
    if (LANGUAGE) query.set('lang', LANGUAGE);
    if (config.demo) query.set('szablon', config.demo);
    if (preview) query.set('podglad', preview);
    return fetch('/_shop/drawer?' + query, { headers: { Accept: 'text/html' }, credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error('drawer ' + res.status);
        return res.text();
      });
  }

  /** Warms the panel up when the pointer reaches a cart / favourites link (dropped after any change). */
  function prefetchDrawer(kind) {
    if (!drawersOn(kind) || drawerKind || drawerPrefetch[kind]) return;
    const p = fetchDrawer(kind);
    drawerPrefetch[kind] = p;
    p.catch(() => {});
    setTimeout(() => { if (drawerPrefetch[kind] === p) delete drawerPrefetch[kind]; }, 15000);
  }

  function dropPrefetch() {
    delete drawerPrefetch.cart;
  }

  function focusables(root) {
    return [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
  }

  /** Puts the section's HTML in the page: the first time as a new element, then in place of the previous content. */
  function placeDrawer(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const fresh = tpl.content.querySelector('[data-shop-drawer-root]');
    if (!fresh || !fresh.querySelector('[data-shop-drawer]')) throw new Error('cart-drawer: [data-shop-drawer-root] / [data-shop-drawer] missing');
    if (!drawerRoot) {
      fresh.hidden = true;
      fresh.inert = true;
      document.body.append(fresh);
      drawerRoot = fresh;
      drawerRoot.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const items = focusables(drawerRoot);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      return;
    }
    // Same element (its open state and transitions stay): the new attributes and content; focus kept at the same place
    const before = focusables(drawerRoot);
    const at = before.indexOf(document.activeElement);
    for (const a of [...drawerRoot.attributes]) if (a.name !== 'hidden' && a.name !== 'inert' && !fresh.hasAttribute(a.name)) drawerRoot.removeAttribute(a.name);
    for (const a of [...fresh.attributes]) if (a.name !== 'hidden' && a.name !== 'inert') drawerRoot.setAttribute(a.name, a.value);
    drawerRoot.replaceChildren(...fresh.childNodes);
    if (at >= 0) {
      const after = focusables(drawerRoot);
      (after[Math.min(at, after.length - 1)] ?? drawerRoot.querySelector('[data-shop-drawer-close]'))?.focus();
    }
  }

  async function loadDrawer(kind) {
    const seq = ++drawerSeq;
    drawerRoot?.setAttribute('data-busy', '');
    const pending = drawerPrefetch[kind];
    delete drawerPrefetch[kind];
    try {
      const html = await (pending ?? fetchDrawer(kind)).catch(() => fetchDrawer(kind));
      if (seq !== drawerSeq) return false;
      placeDrawer(html);
      syncFavButtons(drawerRoot);
      return true;
    } catch {
      if (seq !== drawerSeq) return false;
      // the panel cannot be shown: the page itself
      closeDrawer();
      location.href = localPath('/koszyk');
      return false;
    } finally {
      if (seq === drawerSeq) drawerRoot?.removeAttribute('data-busy');
    }
  }

  /** Opens the panel; false when panels are off (the caller then does what it did before). */
  function openDrawer(kind) {
    if (!drawersOn(kind)) return false;
    const root = document.documentElement;
    if (!drawerKind) drawerReturn = document.activeElement;
    drawerKind = kind;
    root.classList.add('shop-drawer-loading');
    void loadDrawer(kind).then((ok) => {
      if (!ok || drawerKind !== kind) return;
      root.classList.remove('shop-drawer-loading');
      const wasOpen = !drawerRoot.hidden;
      drawerRoot.hidden = false;
      drawerRoot.inert = false;
      root.classList.add('shop-drawer-lock');
      // next frame: the template's slide-in starts from its closed position
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (drawerKind === kind && drawerRoot && !drawerRoot.inert) root.classList.add('shop-drawer-open');
      }));
      const panel = drawerRoot.querySelector('[data-shop-drawer]');
      if (!panel.contains(document.activeElement)) (panel.querySelector('[data-shop-drawer-close]') ?? panel).focus();
      if (!wasOpen) emit('drawer:open', { kind });
    });
    return true;
  }

  function closeDrawer() {
    if (!drawerKind) return;
    const closed = drawerKind;
    drawerKind = null;
    drawerSeq++;
    const root = document.documentElement;
    root.classList.remove('shop-drawer-open', 'shop-drawer-lock', 'shop-drawer-loading');
    if (!drawerRoot || drawerRoot.hidden) return;
    const el = drawerRoot;
    el.inert = true;
    const done = () => { if (!drawerKind) el.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done();
    else setTimeout(done, 320);
    if (drawerReturn instanceof HTMLElement) drawerReturn.focus();
    drawerReturn = null;
    emit('drawer:close', { kind: closed });
  }

  /** After a change (here or through window.Shop): the open panel shows it, prefetched copies are dropped. */
  function drawerChanged(kind) {
    dropPrefetch();
    if (drawerKind === kind && drawerRoot && !drawerRoot.hidden) return loadDrawer(kind);
    return Promise.resolve(false);
  }

  for (const type of ['pointerover', 'focusin', 'touchstart']) {
    document.addEventListener(type, (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || link.closest('[data-shop-drawer], [data-shop-platform-page="checkout"]')) return;
      let url;
      try {
        url = new URL(link.href, location.href);
      } catch {
        return;
      }
      const kind = url.origin === location.origin && !url.search && !url.hash ? DRAWER_PATHS[plainPath(url.pathname)] : undefined;
      if (kind) prefetchDrawer(kind);
    }, { passive: true });
  }

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    // Template preview: „Zaloguj się przez Google” is shown, but signs in only in the merchant's store
    if (config.demo && target.closest('a[href="#podglad-google"]')) {
      e.preventDefault();
      toast('To podgląd szablonu — logowanie przez Google działa w Twoim sklepie po włączeniu go w panelu.');
      return;
    }
    if (target.closest('[data-shop-drawer-close]')) {
      e.preventDefault();
      closeDrawer();
      return;
    }
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = target.closest('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('hreflang') || link.closest('[data-shop-drawer], [data-shop-platform-page="checkout"]')) return;
    let url;
    try {
      url = new URL(link.href, location.href);
    } catch {
      return;
    }
    const kind = url.origin === location.origin && !url.search && !url.hash ? DRAWER_PATHS[plainPath(url.pathname)] : undefined;
    if (!kind || !drawersOn(kind)) return;
    e.preventDefault();
    // a menu of the template (mobile drawer) that the link sat in stays as the template leaves it
    openDrawer(kind);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawerKind) closeDrawer();
  });

  // ------------------------------------------------------------------------------------------- variant choice

  document.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('[data-quantity-step]');
    if (!button) return;
    const field = button.parentElement.querySelector('input[name="quantity"],input[data-return-item]');
    if (!field) return;
    field.stepUp(Number(button.dataset.quantityStep));
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });

  function revealOrderCase() {
    if (!/^#zgloszenie-\d+$/.test(location.hash)) return;
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.classList.contains('sp-order-case')) return;
    const reply = target.querySelector('details');
    if (reply) reply.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
  revealOrderCase();
  window.addEventListener?.('hashchange', revealOrderCase);

  function revealReviews() {
    const reviews = document.querySelector('details#opinie');
    if (reviews) reviews.open = true;
  }
  if (location.hash === '#opinie') revealReviews();
  window.addEventListener?.('hashchange', () => {
    if (location.hash === '#opinie') revealReviews();
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a[data-rating-link]')) revealReviews();
  });

  /*
   * Product options as buttons / colour swatches (shop-variant-picker): the chosen values select the variant, values
   * that cannot be bought with the other choices are marked, and the price and Omnibus line follow the variant.
   */
  const initialVariantMarkup = new WeakMap();
  const addingForms = new WeakSet();

  // All themes render their own price/Omnibus markup; the engine only swaps it.
  function showVariant(form, id, available) {
    if (!form) return;
    const scope = form.closest('[data-shop-section]') || form.closest('section, [data-section], main') || document;
    for (const kind of ['price', 'omnibus']) {
      const el = scope.querySelector('[data-shop-' + kind + ']');
      if (!el) continue;
      if (!initialVariantMarkup.has(el)) initialVariantMarkup.set(el, el.innerHTML);
      const tpl = id && form.querySelector('template[data-shop-variant-' + kind + '="' + CSS.escape(id) + '"]');
      el.innerHTML = tpl ? tpl.innerHTML : initialVariantMarkup.get(el);
    }
    const add = form.querySelector('button[type="submit"]');
    const status = form.querySelector('[data-shop-status]');
    if (add) add.disabled = addingForms.has(form) || available === false;
    if (status && !addingForms.has(form)) status.textContent = available === false && !(id && form.querySelector('[data-shop-stock-note]'))
      ? (id ? 'Ten wariant jest chwilowo niedostępny.' : 'Tej kombinacji nie ma w ofercie — wybierz inną.') : '';
  }
  function syncVariantSelect(select) {
    const option = select.selectedOptions[0];
    if (select.form) syncStockNote(select.form);
    showVariant(select.closest('form'), option?.value || '', option ? !option.disabled : false);
  }
  // The standalone form keeps its selector when there is no product picker.
  function syncStockAlert(form, variant) {
    const scope = form.closest('[data-shop-section], section, main');
    const panel = scope?.querySelector('.shop-notify');
    const alertForm = panel?.querySelector('[data-shop-form="notify"]');
    const field = alertForm?.querySelector('[name="variantId"]');
    if (!field) return;
    const id = variant && !variant.available ? variant.id : '';
    const option = field.tagName === 'SELECT' && [...field.options].find(o => o.value === id);
    panel.hidden = !id || (!option && field.value !== id);
    if (panel.hidden) return;
    if (alertForm.getAttribute('aria-busy') === 'true') {
      panel.hidden = field.value !== id;
      return;
    }
    if (field.value !== id) {
      field.value = id;
      alertForm.querySelector('[data-shop-error]').textContent = '';
      if (alertForm.hidden) {
        panel.querySelector('[data-shop-done]').hidden = true;
        alertForm.hidden = false;
        resetCaptcha(alertForm);
      }
    }
    panel.classList.add('is-linked');
    const details = panel.querySelector('details');
    if (details) details.open = true;
    panel.querySelector('[data-alert-choice]').textContent = option ? option.textContent : field.dataset.title;
  }
  function syncVariantPicker(box) {
    const form = box.closest('form');
    const groups = [...box.querySelectorAll('[data-shop-option]')];
    const variants = [...box.querySelectorAll('template[data-shop-variant]')].map((t) => {
      let options = [];
      try { options = JSON.parse(t.dataset.options || '[]'); } catch { /* malformed: never matches */ }
      if (!options.length && groups.length === 1) options = [t.dataset.shopVariant];
      return { id: t.dataset.shopVariant, options, available: t.dataset.available === 'true' };
    });
    const chosen = groups.map((g) => g.querySelector('input:checked')?.value ?? null);
    groups.forEach((g, i) => {
      for (const input of g.querySelectorAll('input[type="radio"]')) {
        const possible = variants.some((v) => v.available && v.options[i] === input.value
          && chosen.every((c, j) => j === i || c === null || v.options[j] === c));
        const label = input.closest('label');
        label?.classList.toggle('is-unavailable', !possible);
        const value = label?.querySelector?.('.shop-option__text')?.textContent || input.value;
        const description = possible ? value : value + ' (' + tr('Niedostępny') + ')';
        if (label) label.title = description;
        input.setAttribute?.('aria-label', description);
      }
      const current = g.querySelector('[data-shop-option-current]');
      if (current) current.textContent = chosen[i] ? ': ' + chosen[i] : '';
      if (chosen[i] !== null) g.removeAttribute('data-missing');
    });
    const complete = chosen.every((c) => c !== null);
    const match = complete ? variants.find((v) => v.options.length === chosen.length && v.options.every((o, i) => o === chosen[i])) ?? null : null;
    const field = box.querySelector('input[name="variant"]');
    if (field) field.value = match ? match.id : '';
    const sku = form?.closest('[data-shop-section], section, main')?.querySelector('[data-product-sku]');
    if (sku) {
      const item = match && box.querySelector('template[data-shop-variant="' + CSS.escape(match.id) + '"]');
      sku.textContent = item?.dataset.sku || '';
      sku.parentElement.hidden = !sku.textContent;
      const specs = sku.closest('[data-sku-only]');
      if (specs) specs.hidden = !sku.textContent;
    }
    showVariant(form, match?.id || '', complete ? !!match?.available : null);
    if (form) syncStockAlert(form, match);
    if (form) syncStockNote(form, complete);
  }
  // An incomplete choice and a combination that does not exist both have an empty ID.
  function syncStockNote(form, complete = true) {
    const note = form.querySelector('[data-shop-stock-note]');
    const field = form.querySelector('[name="variant"]');
    if (!note || !field) return;
    const entry = note.dataset.shopStockNote.split(',').find(item => item.startsWith(field.value + ':'));
    const [, state, left] = entry ? entry.split(':') : ['', complete ? 'unavailable' : 'pending'];
    note.dataset.stock = state;
    note.hidden = state === 'pending';
    note.textContent = state === 'low' ? tr(left ? `Ostatnie sztuki · w magazynie: ${left} szt.` : 'Ostatnie sztuki')
      : state === 'available' ? tr('Dostępny') : state === 'unavailable' ? tr('Niedostępny') : '';
    const dispatch = form.querySelector('[data-shop-dispatch]');
    if (dispatch) dispatch.hidden = state !== 'available' && state !== 'low';
  }
  document.addEventListener('change', (e) => {
    const box = e.target instanceof HTMLInputElement && e.target.closest('[data-shop-variants]');
    if (box) syncVariantPicker(box);
    else if (e.target instanceof Element && e.target.matches('[data-shop-add-form] select[name="variant"]')) syncVariantSelect(e.target);
  });
  document.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('.shop-size-guide button');
    if (!button) return;
    const guide = button.closest('.shop-size-guide');
    const dialog = guide.querySelector('dialog');
    const group = guide.closest('[data-shop-option]');
    const inputs = [...group.querySelectorAll('input[type="radio"]')];
    if (button.hasAttribute('data-size-open')) {
      for (const row of dialog.querySelectorAll('[data-size-value]')) {
        const input = inputs.find(el => el.value === row.dataset.sizeValue);
        row.setAttribute('aria-pressed', String(!!input?.checked));
        row.disabled = !input || input.disabled;
        row.closest('th').querySelector('[data-size-stock]').textContent =
          input?.closest('label')?.classList.contains('is-unavailable') ? tr('Niedostępny') : '';
        row.title = input?.getAttribute('aria-label') || '';
        row.setAttribute('aria-label', row.title || row.textContent);
      }
      dialog.showModal();
      dialog.scrollTop = 0;
      const selected = dialog.querySelector('[data-size-value][aria-pressed=true]');
      if (selected) {
        const bounds = selected.closest('tr').getBoundingClientRect();
        const panel = dialog.getBoundingClientRect();
        if (bounds.bottom > panel.bottom) {
          const top = dialog.querySelector('.sg-heading').offsetHeight + dialog.querySelector('thead').offsetHeight;
          dialog.scrollTop = bounds.top - panel.top - Math.max(top, (panel.height + top - bounds.height) / 2);
        }
      }
      return;
    }
    dialog.close();
    if (button.hasAttribute('data-size-value')) {
      const input = inputs.find(el => el.value === button.dataset.sizeValue);
      input?.click();
      input?.focus({ preventScroll: true });
    }
  });

  document.querySelectorAll('[data-shop-variants]').forEach(syncVariantPicker);

  // Product media use the theme's own thumbnails and native modal. One index drives
  // the inline photo, the expanded view and multi-photo editorial layouts.
  const productWidgets = new WeakSet();
  function setupGallery(dialog) {
    if (productWidgets.has(dialog)) return;
    const gallery = dialog.parentElement;
    const main = gallery.querySelector('[data-studio-main]');
    const zoom = gallery.querySelector('[data-studio-zoom]');
    const large = dialog.querySelector('[data-studio-large]');
    if (!main || !zoom || !large) return;
    productWidgets.add(dialog);
    const thumbs = [...gallery.querySelectorAll('[data-studio-thumb]')];
    const count = dialog.querySelector('[data-photo-index]');
    let index = Math.max(0, thumbs.findIndex(t => t.getAttribute('aria-pressed') === 'true'));
    let opener = zoom;
    const stage = large.parentElement;
    const magnify = dialog.querySelector('[data-magnify]');
    let suppressClick = false;
    let drag;
    large.draggable = false;
    large.addEventListener('pointerdown', event => {
      suppressClick = false;
      if (event.pointerType !== 'mouse' || event.button !== 0 || !stage.classList.contains('is-enlarged')) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
      large.setPointerCapture(event.pointerId);
    });
    large.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!suppressClick && Math.hypot(dx, dy) < 5) return;
      suppressClick = true;
      stage.classList.add('is-panning');
      stage.scrollLeft = drag.left - dx;
      stage.scrollTop = drag.top - dy;
    });
    large.addEventListener('lostpointercapture', () => {
      drag = null;
      stage.classList.remove('is-panning');
    });
    zoom.addEventListener('pointerdown', () => { suppressClick = false; });
    function scale(active, x = .5, y = .5) {
      stage.classList.toggle('is-enlarged', active);
      magnify.setAttribute('aria-pressed', String(active));
      stage.scrollLeft = active ? x * stage.scrollWidth - stage.clientWidth / 2 : 0;
      stage.scrollTop = active ? y * stage.scrollHeight - stage.clientHeight / 2 : 0;
    }
    magnify.addEventListener('click', () => scale(!stage.classList.contains('is-enlarged')));
    large.addEventListener('click', e => {
      if (suppressClick && e.detail) {
        suppressClick = false;
        return;
      }
      const r = large.getBoundingClientRect();
      scale(!stage.classList.contains('is-enlarged'), (e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height);
    });
    dialog.addEventListener('close', () => scale(false));
    function select(n) {
      if (!thumbs.length) return;
      scale(false);
      index = (n + thumbs.length) % thumbs.length;
      const thumb = thumbs[index];
      thumbs.forEach(t => t.setAttribute('aria-pressed', String(t === thumb)));
      main.src = thumb.dataset.src;
      main.alt = thumb.dataset.alt || '';
      if (count) count.textContent = (index + 1) + ' / ' + thumbs.length;
      if (dialog.open) {
        large.src = main.src;
        large.alt = main.alt;
      }
      const rail = thumb.parentElement;
      if (rail.scrollWidth > rail.clientWidth) {
        const rect = thumb.getBoundingClientRect();
        rail.scrollLeft += rect.left - rail.getBoundingClientRect().left + (rect.width - rail.clientWidth) / 2;
      }
    }
    function expand(source) {
      opener = source;
      large.src = main.src;
      large.alt = main.alt;
      dialog.showModal();
    }
    thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => select(i)));
    const gridPhotos = gallery.querySelectorAll('.ln-photos button');
    const product = gallery.closest('[data-shop-section], [id^="shop-section-"], main');
    const picker = product?.querySelector('[data-shop-add-form] [data-shop-variants]');
    if (picker && thumbs.length > 1) {
      function showOptionPhoto(input) {
        const group = input?.closest('[data-shop-option]');
        if (!group?.querySelector('[data-option-photo]')) return;
        const position = Number(input.dataset.optionPhoto || 1) - 1;
        if (!thumbs[position]) return;
        select(position);
        // Lunea displays the grid instead of the main photo on desktop.
        gridPhotos.forEach((photo, i) => { photo.style.order = i === position ? '-1' : ''; });
      }
      picker.addEventListener('change', event => showOptionPhoto(event.target));
      showOptionPhoto(picker.querySelector('input[data-option-photo]:checked'));
    }
    gridPhotos.forEach((photo, i) => {
      photo.addEventListener('click', () => { select(i); expand(photo); });
    });
    zoom.addEventListener('click', event => {
      if (!suppressClick || !event.detail) expand(zoom);
      suppressClick = false;
    });
    dialog.querySelector('[data-studio-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      // Lunea switches between a grid and a single opener at its breakpoint.
      const target = opener.getClientRects().length ? opener : gridPhotos[index]?.getClientRects().length ? gridPhotos[index] : zoom;
      target.focus({ preventScroll: true });
    });
    if (thumbs.length < 2) return;
    dialog.querySelectorAll('[data-photo-step]').forEach(button => button.addEventListener('click', () => select(index + Number(button.dataset.photoStep))));
    gallery.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      select(index + (event.key === 'ArrowLeft' ? -1 : 1));
      if (thumbs.includes(event.target)) thumbs[index].focus({ preventScroll: true });
    });
    for (const target of [zoom, large]) {
      let start;
      target.addEventListener('touchstart', event => {
        suppressClick = false;
        start = event.touches.length === 1 && !stage.classList.contains('is-enlarged') ? event.touches[0] : null;
      }, { passive: true });
      target.addEventListener('touchcancel', () => { start = null; });
      target.addEventListener('touchend', event => {
        if (!start || event.touches.length) return;
        const dx = event.changedTouches[0].clientX - start.clientX;
        const dy = event.changedTouches[0].clientY - start.clientY;
        start = null;
        if (Math.abs(dx) <= Math.max(38, Math.abs(dy) * 1.5)) return;
        suppressClick = true;
        select(index + (dx < 0 ? 1 : -1));
      }, { passive: true });
    }
  }

  document.querySelectorAll('[data-studio-lightbox]').forEach(setupGallery);

  document.querySelectorAll('[data-shop-add-form] select[name="variant"]').forEach(syncVariantSelect);

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const status = form.querySelector('[data-shop-status]');
    const say = (text) => { if (status) status.textContent = text; };

    if (form.matches('[data-shop-add-form]')) {
      e.preventDefault();
      if (addingForms.has(form)) return;
      const data = new FormData(form);
      const variant = String(data.get('variant') || '');
      const quantity = Number(data.get('quantity') || 1);
      const select = form.querySelector('select[name="variant"]');
      if (select?.selectedOptions[0]?.disabled) { say('Ten wariant jest chwilowo niedostępny.'); return; }
      const picker = form.querySelector('[data-shop-variants]');
      if (picker && !UUID.test(variant)) {
        const missing = [...picker.querySelectorAll('[data-shop-option]')].filter((g) => !g.querySelector('input:checked'));
        missing.forEach((g) => g.setAttribute('data-missing', ''));
        say(missing.length ? 'Wybierz: ' + missing.map((g) => g.dataset.name).join(', ') + '.' : 'Tej kombinacji nie ma w ofercie — wybierz inną.');
        missing[0]?.querySelector('input')?.focus();
        return;
      }
      if (picker && UUID.test(variant) && picker.querySelector('template[data-shop-variant="' + CSS.escape(variant) + '"]')?.dataset.available === 'false') {
        say('Ten wariant jest chwilowo niedostępny.');
        return;
      }
      if (!UUID.test(variant) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        say('Wybierz wariant i ilość (1–99).');
        return;
      }
      const button = form.querySelector('[type="submit"]');
      addingForms.add(form);
      if (button) button.disabled = true;
      addToCart(variant, quantity, currentPageRec())
        .then(() => {
          say('');
          if (!openDrawer('cart')) toast('Dodano do koszyka');
        })
        .catch((err) => say(err.message))
        .finally(() => {
          addingForms.delete(form);
          // Keep the latest choice's availability if the customer changed it while adding.
          const current = String(form.elements['variant']?.value || '');
          if (current !== variant && picker) syncVariantPicker(picker);
          else if (current !== variant && select) syncVariantSelect(select);
          else if (button) button.disabled = !!select?.selectedOptions[0]?.disabled;
        });
      return;
    }

    if (form.matches('[data-shop-newsletter]')) {
      e.preventDefault();
      if (!form.checkValidity()) {
        say('Podaj adres e-mail i zaznacz zgodę.');
        return;
      }
      const email = String(new FormData(form).get('email') || '').trim();
      const captcha = captchaToken(form);
      if (captcha === undefined) {
        say('Potwierdź, że nie jesteś robotem.');
        return;
      }
      api('POST', '/newsletter', { email }, null, captcha ? { 'X-Captcha-Token': captcha } : undefined)
        .then(() => {
          form.reset();
          say('Dziękujemy! Sprawdź skrzynkę i potwierdź zapis.');
        })
        .catch((err) => {
          resetCaptcha(form);
          say(err.message);
        });
      return;
    }

    if (form.matches('[data-shop-filter]')) {
      e.preventDefault();
      applyFilter(form);
    }
  });

  // Catalogue filters: results update in place, the address follows (shareable, back button friendly).
  function applyFilter(form) {
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (String(v).trim()) params.set(k, String(v).trim());
    if (preview) params.set('podglad', preview);
    if (config.demo) params.set('szablon', config.demo);
    const category = params.get('kategoria');
    // A category on its own page keeps its address; with other filters the list is /produkty?kategoria=…
    const base = form.getAttribute('action') || location.pathname;
    const url = base + (params.toString() ? '?' + params : '');
    history.replaceState(null, '', url);
    const section = sectionOf(form);
    if (section) refreshSections([section], true).catch(() => { location.href = url; });
    syncFilterState(form);
    return category;
  }
  // Price, brand and availability (shop-catalog-filters): the facets show which are set, the active ones are chips
  const FILTER_FIELDS = ['cena_od', 'cena_do', 'marka', 'dostepne'];
  const fieldsOf = (form, name) => [...form.querySelectorAll(`[name="${name}"]`)];
  const valueOf = (form, name) => {
    for (const el of fieldsOf(form, name)) {
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked && el.value) return el; }
      else if (String(el.value).trim()) return el;
    }
    return null;
  };
  function syncFilterState(form) {
    const box = form.querySelector('[data-shop-facets]');
    if (!box) return;
    form.querySelectorAll('[data-shop-facet]').forEach((d) => { d.open = false; });
    const from = valueOf(form, 'cena_od')?.value.trim(), to = valueOf(form, 'cena_do')?.value.trim();
    const brand = valueOf(form, 'marka'), available = valueOf(form, 'dostepne');
    const mark = (name, on) => {
      const el = fieldsOf(form, name)[0];
      (el?.closest('[data-shop-facet]')?.querySelector('summary') ?? el?.closest('.shop-facet__check'))?.classList.toggle('is-active', on);
    };
    mark('cena_od', !!(from || to));
    mark('marka', !!brand);
    mark('dostepne', !!available);
    const chips = box.querySelector('[data-shop-filter-chips]');
    if (!chips) return;
    const clear = chips.querySelector('[data-shop-filter-clear]');
    chips.querySelectorAll('.shop-chip').forEach((c) => c.remove());
    const chip = (label, fields) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'shop-chip';
      b.dataset.shopFilterRemove = fields;
      b.append(label);
      const x = document.createElement('span'); x.setAttribute('aria-hidden', 'true'); x.textContent = '×';
      const sr = document.createElement('span'); sr.className = 'shop-chip__sr'; sr.textContent = 'Usuń filtr';
      b.append(x, sr);
      chips.insertBefore(b, clear);
    };
    const unit = box.dataset.priceUnit || (config.currency === 'PLN' ? 'zł' : config.currency);
    const pricePrefix = (field, fallback) => LANGUAGE && valueOf(form, field)?.closest('label')?.firstElementChild?.textContent || fallback;
    if (from || to) chip(from && to ? `${from}–${to} ${unit}` : from ? `${pricePrefix('cena_od', 'od')} ${from} ${unit}` : `${pricePrefix('cena_do', 'do')} ${to} ${unit}`, 'cena_od,cena_do');
    if (brand) chip(brand.closest('label')?.textContent.trim() || brand.value, 'marka');
    if (available) chip('Tylko dostępne', 'dostepne');
    chips.hidden = !(from || to || brand || available);
  }
  function resetFields(form, names) {
    for (const name of names) {
      for (const el of fieldsOf(form, name)) {
        if (el.type === 'checkbox') el.checked = false;
        else if (el.type === 'radio') el.checked = el.value === '';
        else el.value = '';
      }
    }
  }
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const form = t?.closest('form[data-shop-filter]');
    // a facet panel closes when the customer clicks elsewhere
    document.querySelectorAll('[data-shop-facet][open]').forEach((d) => { if (!d.contains(t)) d.open = false; });
    if (!form) return;
    const remove = t.closest('[data-shop-filter-remove]');
    const clear = t.closest('[data-shop-filter-clear]');
    if (!remove && !clear) return;
    e.preventDefault();
    resetFields(form, remove ? remove.dataset.shopFilterRemove.split(',') : FILTER_FIELDS);
    applyFilter(form);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('[data-shop-facet][open]').forEach((d) => { d.open = false; d.querySelector('summary')?.focus(); });
  });
  let filterTimer;
  document.addEventListener('change', (e) => {
    const form = e.target instanceof Element ? e.target.closest('form[data-shop-filter]') : null;
    // selects, checkboxes and brands at once; prices with „Zastosuj” or Enter (the form's submit)
    if (form && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.type === 'radio')) applyFilter(form);
  });
  document.addEventListener('input', (e) => {
    const form = e.target instanceof Element ? e.target.closest('form[data-shop-filter]') : null;
    if (!form || e.target.type !== 'search') return;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => applyFilter(form), 350);
  });


  // ------------------------------------------------------------------------------------------- captcha

  /** Cloudflare Turnstile, only where a form has [data-shop-captcha="site key"] (the store has protection on). */
  const captchas = new WeakMap();
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
      s.onerror = () => reject(new Error('turnstile'));
      document.head.appendChild(s);
    });
  }
  function setupCaptcha(box) {
    if (captchas.has(box)) return;
    const state = { token: null, widget: null };
    captchas.set(box, state);
    loadTurnstile().then((t) => {
      state.widget = t.render(box, {
        sitekey: box.dataset.shopCaptcha, language: 'pl',
        callback: (token) => { state.token = token; },
        'expired-callback': () => { state.token = null; },
      });
    }).catch(() => { box.textContent = 'Nie udało się wczytać zabezpieczenia formularza. Odśwież stronę.'; });
  }
  /** The form's one-time captcha token (null when the form has no captcha; undefined when it is not solved yet). */
  function captchaToken(form) {
    const box = form.querySelector('[data-shop-captcha]');
    if (!box) return null;
    const state = captchas.get(box);
    return state && state.token ? state.token : undefined;
  }
  function resetCaptcha(form) {
    const box = form.querySelector('[data-shop-captcha]');
    const state = box && captchas.get(box);
    if (state && state.widget !== null && window.turnstile) {
      state.token = null;
      window.turnstile.reset(state.widget);
    }
  }
  document.querySelectorAll('[data-shop-captcha]').forEach(setupCaptcha);
  document.addEventListener('shop:section-load', (e) => {
    const root = e.target;
    if (!(root instanceof Element)) return;
    const init = (selector, fn) => {
      if (root.matches(selector)) fn(root);
      root.querySelectorAll(selector).forEach(fn);
    };
    init('[data-shop-captcha]', setupCaptcha);
    init('[data-shop-variants]', syncVariantPicker);
    init('[data-studio-lightbox]', setupGallery);
    init('[data-shop-add-form] select[name="variant"]', syncVariantSelect);
  });

  // ------------------------------------------------------------------------------------------- checkout

  // Amounts written the way the customer's language writes them, as the server renders them
  const moneyFormat = new Intl.NumberFormat(({ en: 'en-GB', de: 'de-DE', cs: 'cs-CZ', sk: 'sk-SK', uk: 'uk-UA' })[LANGUAGE] || 'pl-PL',
    { style: 'currency', currency: config.currency || 'PLN' });
  const fmt = (minor) => moneyFormat.format(minor / 100);

  function checkoutState(form) {
    const totals = form.querySelector('[data-shop-totals]');
    const subtotal = Number(totals?.dataset.subtotal || 0);
    // a discount code applied by the server: amount off the products, or free delivery
    const discount = Number(totals?.dataset.discount || 0);
    const freeShipping = totals?.dataset.freeShipping === '1';
    const freeShippingMax = totals?.dataset.freeShippingMax ? Number(totals.dataset.freeShippingMax) : null;
    const ship = form.querySelector('input[name="shippingMethodId"]:checked');
    const pay = form.querySelector('input[name="paymentMethod"]:checked');
    const freeFrom = ship && ship.dataset.freeFrom != null && ship.dataset.freeFrom !== '' ? Number(ship.dataset.freeFrom) : null;
    const freeFor = (price) => freeShipping && (freeShippingMax === null || price <= freeShippingMax);
    const shipping = ship ? (freeFor(Number(ship.dataset.price || 0)) || (freeFrom !== null && subtotal >= freeFrom) ? 0 : Number(ship.dataset.price || 0)) : null;
    const fee = pay ? Number(pay.dataset.fee || 0) : 0;
    // a paid gift note (Sklep i zakupy): charged only once the customer writes one
    const note = form.querySelector('textarea[name="giftMessage"]');
    const gift = note && note.value.trim() ? Number(note.dataset.fee || 0) : 0;
    const wrapBox = form.querySelector('input[name="giftWrap"]');
    const wrap = wrapBox && wrapBox.checked ? Number(wrapBox.dataset.fee || 0) : 0;
    const total = subtotal - discount + (shipping || 0) + fee + gift + wrap;
    // A gift card in the cart (same rule as the server): when its balance covers the order without the payment fee, the
    // order is paid with the card alone (no method, no fee); otherwise the balance is taken and the rest is paid as chosen.
    const cardRow = form.querySelector('[data-shop-gift-card]');
    const balance = cardRow ? Number(cardRow.dataset.shopGiftCard || 0) : 0;
    const covered = balance > 0 && balance >= total - fee;
    const due = covered ? total - fee : total;
    const card = Math.min(balance, due);
    return { subtotal, discount, freeFor, ship, pay: covered ? { value: 'GIFT_CARD', dataset: {} } : pay, shipping, fee: covered ? 0 : fee,
      gift, wrap, total: due, card, covered, due: due - card };
  }

  function updateCheckout(form) {
    const st = checkoutState(form);
    // "Gratis" next to methods that are free for this cart
    form.querySelectorAll('input[name="shippingMethodId"]').forEach((input) => {
      const label = input.closest('label')?.querySelector('[data-shop-shipping-price]');
      if (!label) return;
      const free = st.freeFor(Number(input.dataset.price || 0)) || (input.dataset.freeFrom != null && input.dataset.freeFrom !== '' && st.subtotal >= Number(input.dataset.freeFrom));
      label.textContent = free || Number(input.dataset.price) === 0 ? 'Gratis' : fmt(Number(input.dataset.price));
    });
    const set = (k, v) => { const el = form.querySelector(`[data-shop-total="${k}"]`); if (el) el.textContent = v; };
    set('shipping', st.shipping === null ? '—' : st.shipping === 0 ? 'Gratis' : fmt(st.shipping));
    set('fee', fmt(st.fee));
    const feeRow = form.querySelector('[data-shop-fee-row]');
    if (feeRow) feeRow.hidden = !st.fee;
    set('gift', fmt(st.gift));
    const giftRow = form.querySelector('[data-shop-gift-row]');
    if (giftRow) giftRow.hidden = !st.gift;
    set('wrap', fmt(st.wrap));
    const wrapRow = form.querySelector('[data-shop-wrap-row]');
    if (wrapRow) wrapRow.hidden = !st.wrap;
    // Gift card: its row sits just above the amount to pay; the payment choice gives way when the card pays everything
    const cardRow = form.querySelector('[data-shop-gift-card]');
    if (cardRow) {
      const totalRow = form.querySelector('[data-shop-total="total"]')?.parentElement;
      if (totalRow && cardRow.nextElementSibling !== totalRow && totalRow.parentElement === cardRow.parentElement) totalRow.before(cardRow);
      set('gift_card', '−' + fmt(st.card));
    }
    const radios = [...form.querySelectorAll('input[name="paymentMethod"]')];
    const payBox = radios[0]?.closest('fieldset');
    if (payBox) {
      radios.forEach((r) => { r.disabled = st.covered; const l = r.closest('label'); if (l) l.hidden = st.covered; });
      let note = payBox.querySelector('[data-shop-gift-card-covers]');
      if (st.covered && !note) {
        note = document.createElement('p');
        note.className = 'checkout-muted';
        note.dataset.shopGiftCardCovers = '';
        note.textContent = 'Karta podarunkowa pokrywa całe zamówienie — nie musisz wybierać płatności.';
        payBox.append(note);
      }
      if (note) note.hidden = !st.covered;
    }
    set('total', fmt(st.due));
    // Online payment: the order button says where the customer goes next ("…przez Przelewy24")
    const submit = form.querySelector('button[type="submit"]');
    if (submit && !submit.disabled) {
      submit.dataset.defaultLabel ??= submit.textContent;
      submit.textContent = st.pay?.dataset.submitLabel || submit.dataset.defaultLabel;
    }
    form.querySelectorAll('[data-shop-pickup]').forEach((box) => { box.hidden = !st.ship || st.ship.value !== box.dataset.shopPickup; });
    form.querySelectorAll('[data-shop-toggle]').forEach((t) => {
      form.querySelectorAll(`[data-shop-when="${CSS.escape(t.dataset.shopToggle)}"]`).forEach((el) => { el.hidden = !t.checked; });
    });
  }

  // Parcel lockers: search by postal code / city, or type the code
  const pickupRequests = new WeakMap();
  function clearPickupError(form) {
    const error = form.querySelector('[data-shop-error]');
    const message = tr('Wybierz paczkomat.');
    if (error?.textContent === message) error.textContent = '';
    for (const query of form.querySelectorAll('[data-shop-pickup-query][aria-invalid="true"]')) {
      query.removeAttribute('aria-invalid');
      const status = query.closest('[data-shop-pickup]').querySelector('[data-shop-pickup-status]');
      if (status?.textContent === message) status.textContent = '';
    }
  }

  function invalidatePickup(box) {
    const sequence = (pickupRequests.get(box) || 0) + 1;
    pickupRequests.set(box, sequence);
    return sequence;
  }
  async function searchPickup(box) {
    const ticket = invalidatePickup(box);
    const q = box.querySelector('[data-shop-pickup-query]').value.trim();
    const list = box.querySelector('[data-shop-pickup-results]');
    const status = box.querySelector('[data-shop-pickup-status]');
    list.replaceChildren();
    if (q.length < 2) { status.textContent = 'Wpisz co najmniej 2 znaki.'; return; }
    status.textContent = 'Szukam…';
    try {
      const points = await api('GET', `/pickup-points?metoda=${encodeURIComponent(box.dataset.shopPickup)}&q=${encodeURIComponent(q)}`);
      if (pickupRequests.get(box) !== ticket) return;
      status.textContent = points.length ? '' : 'Nie znaleźliśmy paczkomatów — spróbuj innej frazy albo wpisz kod paczkomatu.';
      const template = box.querySelector('template[data-shop-pickup-result]');
      if (!template && points.length) {
        status.textContent = 'Wpisz kod paczkomatu ręcznie.';
        return;
      }
      for (const p of points) {
        const row = template.content.cloneNode(true);
        const button = row.querySelector('button');
        const code = row.querySelector('[data-shop-pickup-result-code]');
        const address = row.querySelector('[data-shop-pickup-result-address]');
        const description = row.querySelector('[data-shop-pickup-result-description]');
        if (!button || !code || !address || !description) {
          status.textContent = 'Wpisz kod paczkomatu ręcznie.';
          break;
        }
        button.dataset.code = p.code;
        button.setAttribute('aria-pressed', String(p.code === box.querySelector('[data-shop-pickup-code]')?.value.trim().toUpperCase()));
        code.textContent = p.code;
        address.textContent = p.address;
        description.textContent = p.description || '';
        description.hidden = !p.description;
        list.append(row);
      }
    } catch (e) {
      if (pickupRequests.get(box) === ticket) status.textContent = e.message || 'Nie udało się wyszukać paczkomatów. Wpisz kod paczkomatu.';
    }
  }

  function pickupCode(form) {
    const st = checkoutState(form);
    if (!st.ship || !('pickup' in st.ship.dataset)) return null;
    const box = form.querySelector(`[data-shop-pickup="${CSS.escape(st.ship.value)}"]`);
    return box ? box.querySelector('[data-shop-pickup-code]').value.trim().toUpperCase() : '';
  }

  /** Postal code formats of the delivery countries (the same as the server's). */
  const POSTAL = {
    PL: /^\d{2}-\d{3}$/, AT: /^\d{4}$/, BE: /^\d{4}$/, BG: /^\d{4}$/, CY: /^\d{4}$/, CZ: /^\d{3} ?\d{2}$/, DE: /^\d{5}$/,
    DK: /^\d{4}$/, EE: /^\d{5}$/, ES: /^\d{5}$/, FI: /^\d{5}$/, FR: /^\d{5}$/, GR: /^\d{3} ?\d{2}$/, HR: /^\d{5}$/, HU: /^\d{4}$/,
    IE: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/, IT: /^\d{5}$/, LT: /^(LT-)?\d{5}$/, LU: /^(L-)?\d{4}$/, LV: /^(LV-)?\d{4}$/, MT: /^[A-Z]{3} ?\d{4}$/,
    NL: /^\d{4} ?[A-Z]{2}$/, PT: /^\d{4}-\d{3}$/, RO: /^\d{6}$/, SE: /^\d{3} ?\d{2}$/, SI: /^\d{4}$/, SK: /^\d{3} ?\d{2}$/,
  };
  const postalOf = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  const countryOf = (form) => String(form.elements['countryCode']?.value || 'PL').toUpperCase();
  const postalOk = (country, value) => !POSTAL[country] || POSTAL[country].test(postalOf(value));

  /**
   * The delivery country: only the methods that deliver there can be chosen, and the postal code field shows that
   * country's format. A chosen method that does not deliver there gives way to the first one that does.
   */
  function applyCountry(form) {
    const country = countryOf(form);
    const radios = [...form.querySelectorAll('input[name="shippingMethodId"]')];
    let visible = 0;
    for (const r of radios) {
      const ok = !r.dataset.countries || r.dataset.countries.split(' ').includes(country);
      const label = r.closest('label');
      if (label) label.hidden = !ok;
      r.disabled = !ok;
      if (!ok && r.checked) r.checked = false;
      if (ok) visible++;
    }
    if (!radios.some((r) => r.checked)) {
      const first = radios.find((r) => !r.disabled);
      if (first) first.checked = true;
    }
    form.querySelectorAll('[data-shop-pickup]').forEach((box) => {
      const r = radios.find((x) => x.value === box.dataset.shopPickup);
      if (r && r.disabled) box.hidden = true;
    });
    const box = radios[0]?.closest('fieldset') || form.querySelector('[data-shop-needs-shipping]');
    if (box) {
      let note = box.querySelector('[data-shop-no-country]');
      if (radios.length && !visible && !note) {
        note = document.createElement('p');
        note.setAttribute('role', 'alert');
        note.className = 'checkout-error';
        note.dataset.shopNoCountry = '';
        box.append(note);
      }
      if (note) {
        note.hidden = !!visible;
        note.textContent = 'Sklep nie wysyła do wybranego kraju.';
      }
    }
    const option = form.querySelector('[data-shop-country]')?.selectedOptions?.[0];
    const postal = form.elements['postalCode'];
    if (postal && option?.dataset.postalExample) postal.placeholder = option.dataset.postalExample;
  }

  /** Same rules as the server (which checks everything again). Returns the first problem or null. */
  function validateCheckout(form) {
    const v = (name) => String(form.elements[name]?.value ?? '').trim();
    const mark = (name, bad) => { const el = form.elements[name]; if (el && el.setAttribute) el.setAttribute('aria-invalid', String(bad)); return bad; };
    const shipping = !!form.querySelector('[data-shop-needs-shipping]');
    const invoice = !!form.elements['invoice']?.checked;
    const bad = [
      mark('email', !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v('email'))),
      mark('firstName', !v('firstName')),
      mark('lastName', !v('lastName')),
      shipping && mark('line1', !v('line1')),
      shipping && mark('postalCode', !v('postalCode') || !postalOk(countryOf(form), v('postalCode'))),
      shipping && mark('city', !v('city')),
      invoice && mark('companyName', !v('companyName')),
      invoice && mark('taxId', v('taxId').replace(/\D/g, '').length !== 10),
      mark('termsAccepted', !form.elements['termsAccepted']?.checked),
    ].some(Boolean);
    if (bad) return 'Uzupełnij zaznaczone pola i zaakceptuj regulamin.';
    const st = checkoutState(form);
    if (shipping && !st.ship) return form.querySelector('input[name="shippingMethodId"]:not(:disabled)')
      ? 'Wybierz sposób dostawy.' : 'Sklep nie wysyła do wybranego kraju.';
    if (pickupCode(form) === '') {
      const box = form.querySelector('[data-shop-pickup]:not([hidden])');
      const query = box?.querySelector('[data-shop-pickup-query]');
      query?.setAttribute('aria-invalid', 'true');
      const status = box?.querySelector('[data-shop-pickup-status]');
      if (status) status.textContent = tr('Wybierz paczkomat.');
      return 'Wybierz paczkomat.';
    }
    if (!st.pay) return 'Wybierz metodę płatności.';
    return null;
  }

  function busy(button, on) {
    if (!button) return;
    if (on) {
      button.dataset.label = button.textContent;
      if (button.dataset.busyLabel) button.textContent = button.dataset.busyLabel;
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
    }
    button.disabled = on;
  }

  function rememberOrder(token) {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${config.orderCookie || 'shopivo_order'}=${encodeURIComponent(token)}; Path=/; Max-Age=86400; SameSite=Lax${secure}`;
    try { sessionStorage.setItem('shopivo.lastOrder', token); } catch { /* the cookie is enough */ }
  }

  /** Renders the checkout again (new totals from the server), keeping what the customer typed and showing a message. */
  function reloadCheckout(form, notice) {
    try {
      if (notice) sessionStorage.setItem('shopivo.checkoutNotice', notice);
      const fields = {};
      for (const el of form.elements) {
        if (!el.name || el.type === 'password' || el.type === 'hidden' || el.type === 'submit') continue;
        if (el.type === 'radio') { if (el.checked) fields[el.name] = el.value; } else if (el.type === 'checkbox') fields[el.name] = el.checked;
        else fields[el.name] = el.value;
      }
      const pickup = {};
      form.querySelectorAll('[data-shop-pickup]').forEach((box) => {
        const code = box.querySelector('[data-shop-pickup-code]')?.value;
        if (code) pickup[box.dataset.shopPickup] = code;
      });
      sessionStorage.setItem('shopivo.checkoutFields', JSON.stringify({ fields, pickup }));
    } catch { /* the reload still shows the new totals */ }
    location.reload();
  }

  const checkoutBusy = new WeakSet();
  /** remove: false — apply the typed code (discount code or gift card); 'code' / 'card' — take it off the cart. */
  async function discountCode(form, box, remove) {
    if (checkoutBusy.has(form)) return;
    const error = box.querySelector('[data-shop-discount-error]');
    const input = box.querySelector('[data-shop-discount-input]');
    const button = box.querySelector(remove === 'card' ? '[data-shop-gift-card-remove]' : remove ? '[data-shop-discount-remove]' : '[data-shop-discount-apply]');
    const code = remove ? '' : String(input?.value || '').trim();
    if (!remove && !code) {
      if (error) error.textContent = 'Wpisz kod.';
      input?.focus();
      return;
    }
    const token = cartToken();
    if (!token) return;
    const submit = form.querySelector('button[type="submit"]');
    checkoutBusy.add(form);
    busy(button, true);
    if (submit) submit.disabled = true;
    try {
      await queueCart(() => api(remove ? 'DELETE' : 'POST', remove === 'card' ? '/cart/gift-card' : '/cart/discount', remove ? undefined : { code }, token));
      publishCartChange();
      if (form.matches('[data-shop-cart-codes]')) {
        const section = sectionOf(form);
        if (!section) location.reload();
        else await refreshSections([section]).catch(() => location.reload());
      } else reloadCheckout(form, remove ? '' : null);
    } catch (e) {
      checkoutBusy.delete(form);
      busy(button, false);
      if (submit) submit.disabled = false;
      if (error) error.textContent = e.message;
      else alert(e.message);
      input?.focus();
    }
  }

  // The cart section can be replaced after any quantity change.
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-shop-discount-apply],[data-shop-discount-remove],[data-shop-gift-card-remove]');
    const panel = button?.closest('[data-shop-cart-codes]');
    if (!panel) return;
    const remove = button.matches('[data-shop-gift-card-remove]') ? 'card'
      : button.matches('[data-shop-discount-remove]') ? 'code' : false;
    void discountCode(panel, button.closest('[data-shop-discount]'), remove);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !event.target.matches?.('[data-shop-cart-codes] [data-shop-discount-input]')) return;
    event.preventDefault();
    event.target.closest('[data-shop-discount]').querySelector('[data-shop-discount-apply]')?.click();
  });

  function flagChangedCart(form) {
    const notice = form.querySelector('[data-cart-changed]');
    if (!notice) return location.assign(localPath('/koszyk'));
    notice.hidden = false;
    form.querySelector('[type="submit"]').disabled = true;
    return notice;
  }

  // Also compare revisions after a back/forward cache restore, which may miss storage events.
  function checkCartRevision() {
    const revision = local(CART_REVISION);
    if (revision === cartRevision) return;
    cartRevision = revision;
    const form = document.querySelector('[data-shop-checkout]');
    if (form) {
      if (!checkoutBusy.has(form)) flagChangedCart(form);
      return;
    }
    const page = document.querySelector('.basket-page');
    if (page) void refreshBasket(page);
    const token = cartToken();
    if (!token) {
      setCounts(0);
      void drawerChanged('cart');
    } else {
      Shop.cart.get().then(cart => {
        if (cart && cartToken() === token) setCounts(cart.itemCount, cart);
      }).catch(() => {});
    }
  }
  window.addEventListener?.('storage', event => {
    if (event.key === CART_REVISION) checkCartRevision();
  });
  window.addEventListener?.('pageshow', event => {
    if (event.persisted) checkCartRevision();
  });

  async function submitCheckout(form) {
    if (form.querySelector('[data-cart-changed]:not([hidden])')) return;
    if (checkoutBusy.has(form)) return;
    const error = form.querySelector('[data-shop-error]');
    const say = (t) => { if (error) error.textContent = t || ''; };
    const problem = validateCheckout(form);
    if (problem) {
      say(problem);
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const captcha = captchaToken(form);
    if (captcha === undefined) {
      say('Potwierdź, że nie jesteś robotem (pole nad przyciskiem).');
      return;
    }
    const token = cartToken();
    if (!token) {
      location.href = localPath('/koszyk');
      return;
    }
    const v = (name) => String(form.elements[name]?.value ?? '').trim();
    const st = checkoutState(form);
    const shipping = !!form.querySelector('[data-shop-needs-shipping]');
    const invoice = !!form.elements['invoice']?.checked;
    const body = {
      email: v('email'), phone: v('phone') || null, firstName: v('firstName'), lastName: v('lastName'),
      shippingAddress: shipping ? { name: `${v('firstName')} ${v('lastName')}`.trim(), company: invoice ? v('companyName') : null,
        line1: v('line1'), line2: null, postalCode: postalOf(v('postalCode')), city: v('city'), countryCode: countryOf(form), phone: v('phone') || null } : null,
      billing: invoice ? { invoice: true, companyName: v('companyName'), taxId: v('taxId'), address: null } : null,
      shippingMethodId: shipping && st.ship ? st.ship.value : null, paymentMethod: st.pay.value,
      customerNote: v('customerNote') || null, termsAccepted: true, marketingConsent: !!form.elements['marketingConsent']?.checked,
      ageConfirmed: form.elements['ageConfirmed'] ? form.elements['ageConfirmed'].checked : null,
      giftMessage: v('giftMessage') || null,
      giftWrap: !!form.querySelector('input[name="giftWrap"]')?.checked,
      pickupPointCode: pickupCode(form) || null,
      // the server refuses the order when prices changed since this page was shown (e.g. a promotion ended)
      expectedSubtotalMinor: form.querySelector('[data-shop-totals]') ? st.subtotal : null,
      expectedDiscountMinor: form.querySelector('[data-shop-totals]') ? st.discount : null,
      // what the gift card pays as shown here (its balance may have been spent in another order meanwhile)
      expectedGiftCardMinor: form.querySelector('[data-shop-gift-card]') ? st.card : null,
    };
    const button = form.querySelector('[type="submit"]');
    checkoutBusy.add(form);
    busy(button, true);
    say('');
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Cart-Token': token, 'X-Requested-With': 'shopivo' };
      if (captcha) headers['X-Captcha-Token'] = captcha;
      if (preview) headers['X-Store-Preview'] = preview;
      if (LANGUAGE) headers['X-Shop-Language'] = LANGUAGE;
      if (config.checkoutLines) headers['X-Cart-Lines'] = config.checkoutLines;
      if (config.demo) throw new Error('To podgląd szablonu — zamówienia działają w Twoim sklepie.');
      const res = await fetch(API + '/checkout', { method: 'POST', headers, body: JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (!res.ok && data?.code === 'CART_CHANGED') {
        checkoutBusy.delete(form);
        busy(button, false);
        flagChangedCart(form)?.focus();
        return;
      }
      if (!res.ok && data && (data.code === 'PRICES_CHANGED' || data.code === 'DISCOUNT_CODE_INVALID' || data.code === 'GIFT_CARD_INVALID')) {
        // show the current prices: the page is rendered again, with the message on top
        reloadCheckout(form, tr(data.detail));
        return;
      }
      if (!res.ok) throw new Error(tr((data && data.detail) || 'Nie udało się złożyć zamówienia. Spróbuj ponownie.'));
      rememberOrder(data.orderToken);
      if (cartToken() === token) saveCartToken(data.remainingCartToken || null);
      publishCartChange();
      if (st.pay.value === 'ONLINE') {
        try {
          const pay = await api('POST', '/orders/pay', null, null, { 'X-Order-Token': data.orderToken });
          location.assign(pay.redirectUrl);
          return;
        } catch {
          // the confirmation page offers "Zapłać" again
        }
      }
      location.assign(localPath('/zamowienie/potwierdzenie'));
    } catch (e) {
      checkoutBusy.delete(form);
      resetCaptcha(form); // tokens are single-use
      say(e.message);
      busy(button, false);
    }
  }

  const initializedCheckouts = new WeakSet();
  function initCheckout(form) {
    if (initializedCheckouts.has(form)) return;
    initializedCheckouts.add(form);
    try {
      const notice = sessionStorage.getItem('shopivo.checkoutNotice');
      if (notice) {
        sessionStorage.removeItem('shopivo.checkoutNotice');
        const error = form.querySelector('[data-shop-error]');
        if (error) error.textContent = notice;
      }
      const stored = JSON.parse(sessionStorage.getItem('shopivo.checkoutFields') || 'null');
      sessionStorage.removeItem('shopivo.checkoutFields');
      const saved = stored?.fields || stored; // accepts the previous version's storage format
      if (saved) {
        for (const el of form.elements) {
          if (!el.name || !(el.name in saved)) continue;
          if (el.type === 'radio' || el.type === 'checkbox') {
            el.checked = el.type === 'radio' ? el.value === saved[el.name] : !!saved[el.name];
            el.dispatchEvent(new Event('change', { bubbles: true }));
          } else if (el.type !== 'password' && el.type !== 'hidden' && el.type !== 'submit') el.value = saved[el.name];
        }
        form.querySelectorAll('[data-shop-pickup]').forEach((box) => {
          const code = stored?.pickup?.[box.dataset.shopPickup];
          const input = box.querySelector('[data-shop-pickup-code]');
          if (input && typeof code === 'string') input.value = code;
        });
      }
    } catch { /* no storage: nothing to show */ }
    applyCountry(form);
    updateCheckout(form);
    form.addEventListener('change', (e) => {
      if (['shippingMethodId', 'countryCode'].includes(e.target?.name)) clearPickupError(form);
      if (e.target?.name === 'countryCode') applyCountry(form);
      updateCheckout(form);
    });
    form.addEventListener('input', (e) => { if (e.target.name === 'giftMessage') updateCheckout(form); });
    // The e-mail typed here, with the marketing consent, lets the store send one cart reminder (only with that consent)
    let sentContact = '';
    const sendContact = () => {
      const email = (form.elements['email']?.value || '').trim();
      const consent = !!form.elements['marketingConsent']?.checked;
      const key = email.toLowerCase() + '|' + consent;
      const token = cartToken();
      if (!token || config.demo || key === sentContact || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return;
      sentContact = key;
      api('PUT', '/cart/contact', { email, marketingConsent: consent }, token).catch(() => { sentContact = ''; });
    };
    form.elements['email']?.addEventListener('blur', sendContact);
    form.elements['marketingConsent']?.addEventListener('change', sendContact);
    const codeBox = form.querySelector('[data-shop-discount]');
    if (codeBox) {
      codeBox.addEventListener('click', (e) => {
        if (e.target.closest('[data-shop-discount-apply]')) discountCode(form, codeBox, false);
        else if (e.target.closest('[data-shop-discount-remove]')) discountCode(form, codeBox, 'code');
        else if (e.target.closest('[data-shop-gift-card-remove]')) discountCode(form, codeBox, 'card');
      });
      // Enter in the code field applies the code (instead of placing the order)
      codeBox.querySelector('[data-shop-discount-input]')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); discountCode(form, codeBox, false); }
      });
      const pending = local(PENDING_CODE);
      if (pending) {
        local(PENDING_CODE, null);
        const input = codeBox.querySelector('[data-shop-discount-input]');
        // Only when no code is on the cart yet; a wrong or unmet code shows its message under the field
        if (input && !codeBox.querySelector('[data-shop-discount-remove]')) {
          input.value = pending;
          void discountCode(form, codeBox, false);
        }
      }
    }
    form.addEventListener('input', (e) => {
      if (e.target.matches?.('[data-shop-pickup-code]')) {
        const box = e.target.closest('[data-shop-pickup]');
        clearPickupError(form);
        const current = e.target.value.trim().toUpperCase();
        box.querySelectorAll('[data-shop-pickup-results] button').forEach(button => {
          button.setAttribute('aria-pressed', String(button.dataset.code === current));
        });
        box.querySelector('[data-shop-pickup-status]').textContent = '';
      }
      if (e.target.matches?.('[data-shop-pickup-query]')) {
        const box = e.target.closest('[data-shop-pickup]');
        invalidatePickup(box);
        // A new search must not submit an old manually entered or restored locker code.
        const code = box.querySelector('[data-shop-pickup-code]');
        if (code) code.value = '';
        box.querySelector('[data-shop-pickup-results]')?.replaceChildren();
        const status = box.querySelector('[data-shop-pickup-status]');
        if (status) status.textContent = '';
      }
      if (e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') e.target.setAttribute('aria-invalid', 'false');
    });
    form.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const search = t && t.closest('[data-shop-pickup-search]');
      if (search) void searchPickup(search.closest('[data-shop-pickup]'));
      const change = t?.closest('[data-shop-pickup-change]');
      if (change) {
        const box = change.closest('[data-shop-pickup]');
        const code = box.querySelector('[data-shop-pickup-code]');
        code.value = '';
        code.dispatchEvent(new Event('input', { bubbles: true }));
        change.hidden = true;
        box.querySelector('[data-shop-pickup-editor]').hidden = false;
        const query = box.querySelector('[data-shop-pickup-query]');
        query.focus();
        query.select();
      }
      const choice = t && t.closest('[data-shop-pickup-results] button');
      if (choice) {
        const box = choice.closest('[data-shop-pickup]');
        const input = box.querySelector('[data-shop-pickup-code]');
        input.value = choice.dataset.code;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        box.querySelector('[data-shop-pickup-status]').textContent = tr('Wybrano: ' + choice.dataset.code + ' · ' + choice.querySelector('[data-shop-pickup-result-address]').textContent);
        const editor = box.querySelector('[data-shop-pickup-editor]');
        const button = box.querySelector('[data-shop-pickup-change]');
        if (editor && button) {
          editor.hidden = true;
          button.hidden = false;
          button.focus({ preventScroll: true });
          button.scrollIntoView({ block: 'nearest' });
        }
      }
    });
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-shop-pickup-query]')) {
        e.preventDefault();
        void searchPickup(e.target.closest('[data-shop-pickup]'));
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void submitCheckout(form);
    });
  }
  // A link with ?kod=… (e.g. the QR code on a printed discount card): the code is kept and typed in at checkout
  const PENDING_CODE = 'shopivo.pendingCode';
  try {
    const url = new URL(location.href);
    const linked = (url.searchParams.get('kod') || '').trim().toUpperCase();
    if (url.searchParams.has('kod')) {
      url.searchParams.delete('kod');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    if (/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(linked) && !document.getElementById('shop-editor-config')) {
      local(PENDING_CODE, linked);
      if (!document.querySelector('form[data-shop-checkout]')) toast(`Kod ${linked} dodamy przy kasie.`);
    }
  } catch { /* an unusual URL: nothing to keep */ }
  document.querySelectorAll('form[data-shop-checkout]').forEach(initCheckout);
  document.addEventListener('shop:section-load', (e) => {
    const root = e.target;
    if (!(root instanceof Element)) return;
    if (root.matches('form[data-shop-checkout]')) initCheckout(root);
    root.querySelectorAll('form[data-shop-checkout]').forEach(initCheckout);
  });

  // Order confirmation: after an online payment the operator's notice usually arrives within seconds
  document.querySelectorAll('[data-shop-order]').forEach((box) => {
    if (!('wait' in box.dataset)) return;
    const waiting = box.querySelector('[data-shop-order-waiting]');
    const retry = box.querySelector('[data-shop-order-retry]');
    const offline = box.querySelector('[data-shop-order-offline]');
    const check = box.querySelector('[data-shop-order-check]');
    const pay = box.querySelector('[data-shop-order-pay]');
    const error = box.querySelector('[data-shop-error]');
    const orderToken = getCookie(config.orderCookie || 'shopivo_order');
    const headers = { 'X-Order-Token': orderToken };
    const show = (state) => {
      waiting.hidden = state !== 'waiting';
      retry.hidden = state !== 'retry';
      offline.hidden = state !== 'offline';
      pay.hidden = state !== 'retry';
      check.hidden = state === 'waiting' || !orderToken;
      error.textContent = '';
    };
    // Only a confirmed unpaid order may offer a new payment. A failed GET proves nothing.
    const poll = async (remaining) => {
      try {
        const order = await api('GET', '/orders/status', undefined, null, headers);
        if (!order?.paymentStatus || !order.status) return show('offline');
        if (order.paymentStatus !== 'UNPAID' || order.status === 'CANCELED') {
          location.reload();
          return;
        }
        if (remaining > 1) setTimeout(() => poll(remaining - 1), 2500);
        else show('retry');
      } catch {
        show('offline');
      }
    };
    if (orderToken) setTimeout(() => poll(12), 2500);
    else show('offline');
    check.addEventListener('click', async () => {
      show('waiting');
      await poll(1);
      if (!check.hidden) check.focus({ preventScroll: true });
    });
    pay.addEventListener('click', async () => {
      busy(pay, true);
      check.disabled = true;
      error.textContent = '';
      try {
        const result = await api('POST', '/orders/pay', null, null, headers);
        location.assign(result.redirectUrl);
      } catch (err) {
        error.textContent = err.message;
        busy(pay, false);
        check.disabled = false;
      }
    });
  });


  // ------------------------------------------------------------------------------------------- account forms

  /** One-time secret from an e-mail link (#t=… or ?t=…), removed from the address bar at once. */
  function takeLinkToken() {
    const url = new URL(location.href);
    const token = new URLSearchParams(url.hash.replace(/^#/, '')).get('t') || url.searchParams.get('t');
    if (token) {
      url.searchParams.delete('t');
      history.replaceState(history.state, '', url.pathname + url.search);
    }
    return token && /^[A-Za-z0-9_-]{20,100}$/.test(token) ? token : null;
  }
  // Opening a second e-mail link in this tab may change only the fragment.
  // Start with a fresh document so no form, result or request uses the previous token.
  if (document.querySelector('[data-shop-needs-link-token], [data-shop-review-invite], [data-shop-newsletter-link]')) {
    window.addEventListener('hashchange', () => {
      if (new URLSearchParams(location.hash.slice(1)).has('t')) location.reload();
    });
  }
  const linkToken = document.querySelector('[data-shop-needs-link-token]') ? takeLinkToken() : null;
  function showLinkRecovery(section, expired = false) {
    const recovery = section.querySelector('[data-shop-link-missing]');
    const form = section.querySelector('form');
    if (!recovery || !form) return;
    const instruction = section.querySelector('[data-verify-instruction]');
    if (instruction) instruction.hidden = true;
    form.hidden = true;
    recovery.hidden = false;
    if (expired) {
      form.reset();
      const message = recovery.querySelector('[data-link-message]');
      if (message) message.textContent = tr(form.dataset.shopForm === 'verify'
        ? 'Link jest nieprawidłowy lub wygasł. Zarejestruj się ponownie, aby otrzymać nowy.'
        : 'Link jest nieprawidłowy lub wygasł. Poproś o nowy.');
      recovery.querySelector('a')?.focus();
    }
  }
  if (!linkToken) document.querySelectorAll('[data-shop-needs-link-token]').forEach(section => showLinkRecovery(section));

  /** A store-relative path from ?powrot= (no open redirects). */
  function backPath(fallback) {
    const p = new URLSearchParams(location.search).get('powrot');
    return p && /^\/(?![/\\])/.test(p) ? p : fallback;
  }

  const ACCOUNT = '/account';
  /**
   * Named form actions (the template only says which one): request, and what happens after success —
   * "done" shows [data-shop-done] instead of the form, "reload" re-renders the page, a path navigates there.
   */
  const ACTIONS = {
    login: (d) => ({ method: 'POST', path: ACCOUNT + '/login', body: { email: d.email.trim(), password: d.password }, then: backPath('/konto') }),
    register: (d) => ({ method: 'POST', path: ACCOUNT + '/register', captcha: true, then: 'done',
      body: { email: d.email.trim(), password: d.password, firstName: (d.firstName || '').trim(), lastName: (d.lastName || '').trim(), termsAccepted: !!d.termsAccepted } }),
    verify: (d) => ({ method: 'POST', path: ACCOUNT + '/verify', body: { token: linkToken, password: d.password }, then: '/konto' }),
    'reset-request': (d) => ({ method: 'POST', path: ACCOUNT + '/password-reset', captcha: true, body: { email: d.email.trim() }, then: 'done' }),
    reset: (d) => ({ method: 'POST', path: ACCOUNT + '/password-reset/confirm', body: { token: linkToken, password: d.password }, then: 'done' }),
    profile: (d) => ({ method: 'PATCH', path: ACCOUNT + '/me', body: { firstName: d.firstName.trim(), lastName: d.lastName.trim(), phone: (d.phone || '').trim() || null },
      then: 'message', message: 'Zapisano dane.' }),
    password: (d) => ({ method: 'POST', path: ACCOUNT + '/password', body: { currentPassword: d.currentPassword, newPassword: d.newPassword },
      then: 'message', message: 'Hasło zostało zmienione.', reset: true }),
    'delete-account': (d) => ({ method: 'POST', path: ACCOUNT + '/delete', body: { password: d.password }, then: '/',
      confirm: 'Usunąć konto na stałe? Tej operacji nie można cofnąć.' }),
    address: (d) => ({ method: d.id ? 'PUT' : 'POST', path: ACCOUNT + '/addresses' + (d.id ? '/' + encodeURIComponent(d.id) : ''), then: 'reload',
      body: { name: d.name.trim(), company: (d.company || '').trim() || null, line1: d.line1.trim(), line2: (d.line2 || '').trim() || null,
        postalCode: d.postalCode.trim(), city: d.city.trim(), countryCode: 'PL', phone: (d.phone || '').trim() || null, isDefault: !!d.isDefault } }),
    'address-delete': (d) => ({ method: 'DELETE', path: ACCOUNT + '/addresses/' + encodeURIComponent(d.id), then: 'reload', confirm: 'Usunąć ten adres?' }),
    'review-edit': (d) => ({ method: 'PUT', path: ACCOUNT + '/reviews', then: 'reload',
      body: { orderNumber: Number(d.orderNumber), productId: d.productId, rating: Number(d.rating), body: d.body.trim() || null,
        photos: d.removePhotos ? [] : null } }),
    review: (d) => ({ method: 'POST', path: ACCOUNT + '/reviews', then: 'done',
      body: { orderNumber: Number(d.orderNumber), productId: d.productId, rating: Number(d.rating), body: (d.body || '').trim() || null } }),
    return: (d, form) => ({ method: 'POST', path: ACCOUNT + `/orders/${Number(d.orderNumber)}/returns`, then: 'done',
      body: { kind: d.kind, reason: (d.reason || '').trim() || null, refundAccount: (d.refundAccount || '').trim() || null,
        items: [...form.querySelectorAll('[data-return-item]')].map((s) => ({ orderItemId: s.dataset.returnItem, quantity: Number(s.value) })).filter((i) => i.quantity > 0) } }),
    // Loyalty points → a one-off discount code (shown in the „Punkty” tab after the reload)
    'loyalty-redeem': (d) => ({ method: 'POST', path: ACCOUNT + '/loyalty/redeem', body: { units: Number(d.units) }, then: 'reload' }),
    logout: () => ({ method: 'POST', path: ACCOUNT + '/logout', then: '/' }),
    'order-pay': (d) => ({ method: 'POST', path: ACCOUNT + `/orders/${Number(d.orderNumber)}/pay`, then: 'payment' }),
    // The store's contact form (CMS page "kontakt"): goes to the store's inbox in the panel
    contact: (d) => ({ method: 'POST', path: '/contact', captcha: true, then: 'done',
      body: { name: d.name.trim(), email: d.email.trim(), phone: (d.phone || '').trim() || null, orderNumber: (d.orderNumber || '').trim() || null,
        subject: (d.subject || '').trim() || null, message: d.message.trim(), website: d.website || '' } }),
    // „Powiadom mnie, gdy wróci”: one e-mail when the variant is back (Sklep i zakupy → Katalog)
    notify: (d) => ({ method: 'POST', path: '/stock-alerts', captcha: true, then: 'done',
      body: { variantId: d.variantId, email: d.email.trim(), website: d.website || '' } }),
    // Review from an e-mail invitation (/opinia): authorised by the link's token, not by an account
    'invite-review': (d, form) => ({ method: 'POST', path: '/reviews', then: 'done', headers: { 'X-Review-Token': reviewToken },
      body: { productId: d.productId, rating: Number(d.rating), body: (d.body || '').trim() || null,
        authorName: (document.querySelector('[data-shop-review-author]')?.value || '').trim() || null } }),
  };

  // Only a local hint. The strength estimate never gates submission.
  function passwordLevel(value) {
    const simple = /^(?:password|passw0rd|has[lł]o|qwerty|admin|abc|123456|iloveyou|welcome|zaq1|shopivo|polska|kochamcie)|^\d+$|^(.{1,6})\1+$/i;
    if (value.length < 9 || simple.test(value) || new Set(value).size < 5) return 1;
    return value.length >= 14 && new Set(value).size >= 8 ? 3 : 2;
  }

  function checkNewPassword(field, serverMessage = '') {
    const hint = field.form.querySelector('#pass-hint');
    if (!hint) return true;
    const value = field.value;
    const email = field.form.elements.namedItem('email')?.value || '';
    const local = email.trim().split('@')[0].toLowerCase();
    const message = value.length < 6 ? 'Hasło jest za krótkie. Wpisz co najmniej 6 znaków.'
      : value.length > 128 ? 'Hasło jest za długie. Użyj maksymalnie 128 znaków.'
      : !/[0-9]/.test(value) ? 'Dodaj do hasła przynajmniej jedną cyfrę.'
      : local.length >= 4 && value.toLowerCase().includes(local) ? 'Hasło nie może zawierać nazwy z adresu e-mail.'
      : serverMessage;
    hint.textContent = message ? tr(message) : '';
    hint.hidden = !message;
    field.setAttribute('aria-invalid', String(!!message));
    return !message;
  }

  // Native minlength validation runs before the submit event.
  document.addEventListener('invalid', event => {
    const field = event.target;
    if (field.autocomplete === 'new-password' && field.validity.tooShort && field.form && !checkNewPassword(field)) {
      event.preventDefault();
      if (field.form.querySelector(':invalid') === field) field.focus();
    }
  }, true);

  function checkRepeat(form) {
    const repeat = form.elements.namedItem('passwordConfirmation');
    if (!repeat) return true;
    const matches = repeat.value === form.elements.namedItem('password').value;
    repeat.setAttribute('aria-invalid', String(!matches));
    form.querySelector('#shop-repeat-error').hidden = matches;
    return matches;
  }

  document.addEventListener('input', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || !target.form) return;
    const form = target.form;
    if (target.name === 'email' && form.dataset.shopForm === 'register' && form.querySelector('#pass-hint:not([hidden])')) {
      checkNewPassword(form.elements.namedItem('password'));
      return;
    }
    if (target.name === 'passwordConfirmation') {
      if (target.hasAttribute('aria-invalid')) checkRepeat(form);
      return;
    }
    if (target.autocomplete !== 'new-password') return;
    const meter = form.querySelector('[data-pass-meter]');
    if (!meter) return;
    if (form.querySelector('#pass-hint:not([hidden])')) checkNewPassword(target);
    meter.hidden = !target.value;
    const level = passwordLevel(target.value);
    meter.dataset.level = String(level);
    meter.querySelector('strong').textContent = tr(['Słabe', 'Średnie', 'Mocne'][level - 1]);
    if (form.elements.namedItem('passwordConfirmation')?.value) checkRepeat(form);
  });
  document.addEventListener('focusout', ({ target }) => {
    if (target.name === 'passwordConfirmation' && target.form && target.value) checkRepeat(target.form);
  });

  /** Checks a form action can be sent; returns the problem in words or null. */
  function precheck(name, d, form) {
    if (name === 'register' && !d.termsAccepted) return 'Zaakceptuj regulamin sklepu.';
    if (name === 'contact') {
      function invalid(field, message) {
        const input = form.elements.namedItem(field);
        const feedback = form.querySelector('[data-shop-error]');
        if (!input || !feedback) return message;
        const previous = input.getAttribute('aria-describedby');
        const marker = document.createComment('contact error');
        feedback.before(marker);
        feedback.id ||= 'contact-' + field + '-error';
        (input.closest('label') || input).after(feedback);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', [previous, feedback.id].filter(Boolean).join(' '));
        form.clearContactError = () => {
          input.removeAttribute('aria-invalid');
          if (previous) input.setAttribute('aria-describedby', previous);
          else input.removeAttribute('aria-describedby');
          feedback.textContent = '';
          marker.replaceWith(feedback);
          input.removeEventListener('input', form.clearContactError);
          delete form.clearContactError;
        };
        input.addEventListener('input', form.clearContactError);
        input.focus();
        return message;
      }
      form.clearContactError?.();
      if (!d.name.trim()) return invalid('name', 'Podaj imię i nazwisko.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) return invalid('email', 'Podaj prawidłowy adres e-mail.');
      if (d.message.trim().length < 10) return invalid('message', 'Napisz wiadomość (co najmniej 10 znaków).');
      if (!d.consent) return invalid('consent', 'Zaznacz zgodę na przetwarzanie danych w celu odpowiedzi.');
    }
    if (name === 'notify' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) return 'Podaj prawidłowy adres e-mail.';
    if ((name === 'verify' || name === 'reset') && !linkToken) return 'Link jest niepełny. Otwórz go ponownie z wiadomości e-mail.';
    if ((name === 'review' || name === 'invite-review') && !Number(d.rating)) return 'Wybierz ocenę od 1 do 5.';
    if (name === 'return') {
      if (![...form.querySelectorAll('[data-return-item]')].some((s) => Number(s.value) > 0)) return 'Wybierz co najmniej jeden produkt.';
      if (d.kind === 'COMPLAINT' && (d.reason || '').trim().length < 10) return 'Opisz wadę produktu (co najmniej 10 znaków).';
      const account = (d.refundAccount || '').replace(/[\s-]/g, '');
      if (account && !/^(PL)?\d{26}$/i.test(account)) return 'Numer rachunku powinien mieć 26 cyfr.';
    }
    return null;
  }

  document.addEventListener('click', event => {
    const filter = event.target.closest?.('[data-points-filter]');
    if (!filter) return;
    const history = filter.closest('[data-points-history]');
    history.querySelectorAll('[data-points-filter]').forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
    history.querySelectorAll('[data-points-kind]').forEach(row => {
      row.hidden = filter.dataset.pointsFilter !== 'all' && row.dataset.pointsKind !== filter.dataset.pointsFilter;
    });
    history.querySelector('[data-points-empty]').hidden = !!history.querySelector('[data-points-kind]:not([hidden])');
  });

  // Account actions use the same pricing, stock and discount endpoints as the cart.
  document.addEventListener('click', async event => {
    const button = event.target.closest?.('[data-reorder],[data-reward-copy],[data-reward-use]');
    if (!button || button.disabled) return;
    const reorder = button.hasAttribute('data-reorder');
    const box = button.closest(reorder ? '.sp-order-actions' : 'li');
    const result = box.querySelector(reorder ? '[data-reorder-result]' : '[data-reward-result]');
    result.hidden = false;
    result.textContent = '';
    busy(button, true);
    try {
      if (reorder) {
        const skipped = [];
        let added = 0;
        for (const item of box.querySelectorAll('[data-reorder-id]')) {
          try {
            if (!UUID.test(item.dataset.reorderId)) throw new Error();
            await addToCart(item.dataset.reorderId, Number(item.dataset.qty));
            added++;
          } catch { skipped.push(item.textContent); }
        }
        if (!skipped.length) return location.assign(localPath('/koszyk'));
        result.textContent = tr('Nie udało się dodać:') + ' ' + skipped.join(', ') + '. ';
        if (added) {
          const link = document.createElement('a');
          link.href = localPath('/koszyk');
          link.textContent = tr('Zobacz koszyk');
          result.append(link);
          button.hidden = true;
        }
      } else {
        const code = box.querySelector('code').textContent.trim();
        if (button.hasAttribute('data-reward-copy')) {
          await navigator.clipboard.writeText(code);
          result.textContent = tr('Skopiowano kod.');
        } else {
          const token = cartToken();
          if (!token) throw new Error(tr('Najpierw dodaj produkty do koszyka.'));
          const cart = await Shop.cart.get();
          if (!cart?.itemCount) throw new Error(tr('Najpierw dodaj produkty do koszyka.'));
          if (cart.discount?.code && cart.discount.code !== code && !window.confirm(tr('Zastąpić aktualny kod rabatowy?'))) return;
          await queueCart(() => api('POST', '/cart/discount', { code }, token));
          publishCartChange();
          location.assign(localPath('/koszyk'));
        }
      }
    } catch (error) {
      if (button.hasAttribute('data-reward-copy')) window.getSelection()?.selectAllChildren(box.querySelector('code'));
      result.textContent = button.hasAttribute('data-reward-copy') ? tr('Zaznacz i skopiuj kod ręcznie.') : error.message;
    } finally { busy(button, false); }
  });

  async function photoData(file) {
    if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 10485760)
      throw new Error(tr('Wybierz JPG, PNG lub WebP do 10 MB.'));
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      for (const size of [800, 640, 480, 320]) {
        const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg', 0.78).split(',')[1];
        if (jpeg.length <= 120000) return jpeg;
      }
      throw new Error(tr('Wybierz mniejsze zdjęcie.'));
    } finally { bitmap.close(); }
  }

  const attachments = new WeakMap();
  function renderAttachments(input, files) {
    const preview = input.form.querySelector('[data-photo-preview]');
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    input.files = transfer.files;
    attachments.set(input, files);
    preview.replaceChildren();
    for (const file of files) {
      const img = document.createElement('img');
      img.alt = file.name;
      img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(file);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', tr('Usuń zdjęcie') + ': ' + file.name);
      remove.append(img);
      remove.onclick = () => {
        renderAttachments(input, files.filter(item => item !== file));
        input.form.querySelector('[data-shop-error]').textContent = '';
        input.focus();
      };
      preview.append(remove);
    }
  }
  document.addEventListener('reset', event => {
    const input = event.target.querySelector?.('[data-customer-photos]');
    if (!input) return;
    attachments.delete(input);
    input.form.querySelector('[data-photo-preview]').replaceChildren();
  });
  document.addEventListener('change', event => {
    const input = event.target;
    if (!input.matches?.('[data-customer-photos]')) return;
    const previous = attachments.get(input) || [];
    const files = [...previous, ...input.files];
    const error = input.form.querySelector('[data-shop-error]');
    error.textContent = files.length > 2 ? tr('Wybierz maksymalnie dwa zdjęcia.') :
      files.some(file => !['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 10485760)
        ? tr('Wybierz JPG, PNG lub WebP do 10 MB.') : '';
    renderAttachments(input, error.textContent ? previous : files);
  });

  function returnStep(form, second) {
    const summary = form.querySelector('[data-return-summary]');
    if (summary) {
      summary.replaceChildren();
      if (second) {
        for (const input of form.querySelectorAll('[data-return-item]')) {
          if (!(Number(input.value) > 0)) continue;
          const line = input.closest('.sp-return-line');
          const item = document.createElement('li');
          const thumb = line.querySelector('.sp-ord-thumb');
          if (thumb) item.append(thumb.cloneNode(true));
          const quantity = document.createElement('strong');
          quantity.textContent = '× ' + input.value;
          item.append(line.querySelector('.sp-return-name').cloneNode(true), quantity);
          summary.append(item);
        }
      }
    }
    form.querySelector('[data-return-first]').hidden = second;
    form.querySelector('[data-return-second]').hidden = !second;
    form.querySelector('[data-return-next]').hidden = second;
    form.querySelector('.sp-dialog-actions [data-account-close]').hidden = second;
    form.querySelector('[data-return-back]').hidden = !second;
    form.querySelector('[type=submit]').hidden = !second;
    form.querySelector('[data-return-stage]').textContent = tr(second ? '2 / 2 · Szczegóły zgłoszenia' : '1 / 2 · Wybierz produkty');
    form.querySelector('[data-shop-error]').textContent = '';
    form.querySelector('.sp-dialog-content').scrollTop = 0;
  }
  document.addEventListener('click', event => {
    const btn = event.target.closest?.('[data-return-next],[data-return-back]');
    if (!btn || btn.form.getAttribute('aria-busy') === 'true') return;
    const form = btn.form;
    const next = btn.hasAttribute('data-return-next');
    if (next && ![...form.querySelectorAll('[data-return-item]')].some(el => Number(el.value) > 0)) {
      const error = form.querySelector('[data-shop-error]');
      error.textContent = tr('Wybierz co najmniej jeden produkt.');
      error.focus();
      return;
    }
    if (next && [...form.querySelectorAll('[data-return-item]')].some(input => !input.reportValidity())) return;
    returnStep(form, next);
    form.querySelector('[data-return-stage]').focus({ preventScroll: true });
  });

  const dialogSnapshot = form => JSON.stringify([...form.elements].map(el =>
    el.type === 'file' ? [...el.files].map(file => [file.name, file.size, file.lastModified]) :
    el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value));
  let changedForm = null;
  let originalValues = '';
  function hasEdits() {
    return changedForm && changedForm.closest('dialog')?.open && dialogSnapshot(changedForm) !== originalValues;
  }
  function canDiscard() {
    return !hasEdits() || window.confirm(tr('Odrzucić niezapisane zmiany?'));
  }
  window.addEventListener?.('beforeunload', event => {
    if (hasEdits()) { event.preventDefault(); event.returnValue = true; }
  });

  async function submitAction(form) {
    if (form.querySelector('[data-return-next]:not([hidden])')) {
      form.querySelector('[data-return-next]').click();
      return;
    }
    if (form.getAttribute('aria-busy') === 'true') return;
    const dialog = form.closest('.sp-account-dialog');
    const name = form.dataset.shopForm;
    const action = ACTIONS[name];
    if (!action) return;
    const error = form.querySelector('[data-shop-error]');
    const message = form.querySelector('[data-shop-status]');
    const say = (t, el = error) => { if (el) el.textContent = t || ''; };
    say('');
    say('', message);
    const d = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') d[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; }
      else d[el.name] = el.value;
    }
    if (['register', 'reset', 'password'].includes(name)) {
      const field = form.elements.namedItem(name === 'password' ? 'newPassword' : 'password');
      if (field && !checkNewPassword(field)) {
        field.focus();
        return;
      }
      if (name === 'register' && !checkRepeat(form)) {
        form.elements.namedItem('passwordConfirmation').focus();
        return;
      }
    }
    const problem = precheck(name, d, form);
    if (problem) {
      say(tr(problem));
      if (name === 'return') error?.focus();
      return;
    }
    const req = action(d, form);
    if (dialog && !dialog.open) return;
    if (req.confirm && !dialog && !window.confirm(tr(req.confirm))) return;
    const extra = { ...(req.headers || {}) };
    if (req.captcha) {
      const token = captchaToken(form);
      if (token === undefined) {
        say('Potwierdź, że nie jesteś robotem.');
        return;
      }
      if (token) extra['X-Captcha-Token'] = token;
    }
    const button = form.querySelector('[type="submit"]');
    busy(button, true);
    form.setAttribute('aria-busy', 'true');
    dialog?.querySelectorAll('[data-account-close]').forEach(control => control.disabled = true);
    try {
      const files = form.querySelector('[data-customer-photos]')?.files;
      if (files?.length) req.body.photos = await Promise.all([...files].map(photoData));
      const result = await api(req.method, req.path, req.body, null, extra);
      if (changedForm === form) changedForm = null;
      if (name === 'invite-review') {
        finishInvitationItem(form, true);
      } else if (req.then === 'done') {
        // Next to the form, or anywhere in its section (templates may wrap the form in their own boxes)
        const done = (dialog || form).parentElement.querySelector('[data-shop-done]')
          || form.closest('[id^="shop-section-"]')?.querySelector('[data-shop-done]');
        if (done) {
          if (dialog) {
            dialog.close();
            const opener = dialog.parentElement.querySelector('[data-account-open]');
            if (opener) opener.hidden = true;
          }
          if (name === 'review') {
            const list = form.closest('[data-review-list]');
            const score = done.querySelector('[data-review-score]');
            if (score) score.textContent = form.querySelector('input[name="rating"]:checked').getAttribute('aria-label');
            if (list) {
              const visible = list.querySelectorAll('[data-account-open]:not([hidden])').length;
              const offset = Number(list.dataset.offset || 0);
              const remaining = list.dataset.total ? Math.max(0, Number(list.dataset.total) - 1) : visible;
              list.dataset.total = String(remaining);
              // Submitted products leave the pending list. Shift the next page back so no item is skipped.
              document.querySelectorAll('[data-review-next]').forEach(link => {
                const url = new URL(link.href);
                url.searchParams.set('od', String(offset + visible));
                link.href = url.href;
              });
              document.querySelectorAll('[data-review-range]').forEach(range => {
                range.textContent = visible ? (offset + 1) + '–' + (offset + visible) + ' / ' + remaining : '';
              });
              document.querySelectorAll('[data-review-count]').forEach((counter) => {
                counter.hidden = remaining === 0;
                counter.textContent = ' (' + remaining + ')';
              });
            }
          }
          done.hidden = false;
          const n = done.querySelector('[data-shop-done-number]');
          if (n && result && result.number) n.textContent = String(result.number);
          const email = done.querySelector('[data-shop-done-email]');
          const typed = form.querySelector('input[name="email"]');
          if (email && typed && typed.value) email.textContent = typed.value;
          const editEmail = done.querySelector('[data-edit-auth-email]');
          if (editEmail && typed && (name === 'register' || name === 'reset-request')) {
            email.textContent = req.body.email;
            typed.value = req.body.email;
            for (const input of form.querySelectorAll('input[autocomplete="new-password"]')) {
              input.value = '';
              input.removeAttribute('aria-invalid');
              if (input.type === 'text') input.parentElement.querySelector('[data-shop-password-reveal], [data-vm-reveal]')?.click();
            }
            const meter = form.querySelector('[data-pass-meter]');
            if (meter) meter.hidden = true;
            editEmail.onclick = () => {
              done.hidden = true;
              form.hidden = false;
              resetCaptcha(form);
              typed.focus();
            };
          }
          form.hidden = true;
          done.focus?.();
        }
      } else if (req.then === 'reload' || (dialog && name === 'profile')) {
        if (dialog) {
          try { sessionStorage.setItem(accountNotice, name); } catch { /* optional */ }
        }
        location.reload();
        return;
      } else if (req.then === 'message') {
        if (dialog) {
          dialog.close();
          accountFeedback(name);
        } else say(tr(req.message), message);
        if (req.reset) form.reset();
      } else if (req.then === 'payment') {
        location.assign(result.redirectUrl);
        return;
      } else {
        location.assign(req.then);
        return;
      }
    } catch (e) {
      resetCaptcha(form);
      if (e.code === 'INVALID_TOKEN' && (name === 'verify' || name === 'reset') && form.closest('[data-shop-needs-link-token]')) {
        showLinkRecovery(form.closest('[data-shop-needs-link-token]'), true);
      } else if (e.code === 'WEAK_PASSWORD' && form.querySelector('#pass-hint')) {
        const field = form.elements.namedItem(name === 'password' ? 'newPassword' : 'password');
        // A slow response may refer to a value the customer has already edited.
        if (field && field.value === d[field.name] && form.elements.namedItem('email')?.value === d.email) {
          checkNewPassword(field, e.message);
          field.focus();
        }
      } else if (name === 'invite-review' && e.code === 'ALREADY_REVIEWED') finishInvitationItem(form, false);
      else {
        say(e.message);
        if (dialog) error?.focus();
      }
    }
    form.removeAttribute('aria-busy');
    if (name === 'notify') {
      const picker = form.closest('[data-shop-section], section, main')?.querySelector('[data-shop-variants]');
      if (picker) syncVariantPicker(picker);
    }
    dialog?.querySelectorAll('[data-account-close]').forEach(control => control.disabled = false);
    busy(button, false);
  }

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.shopForm) return;
    e.preventDefault();
    void submitAction(form);
  });

  // Platform account controls do not depend on a particular theme script.
  document.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('[data-shop-password-reveal]') : null;
    if (!button) return;
    const input = button.parentElement?.querySelector('input');
    if (!input || !['password', 'text'].includes(input.type)) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', tr(show ? 'Ukryj hasło' : 'Pokaż hasło'));
    button.textContent = tr(show ? 'Ukryj' : 'Pokaż');
  });

  function updateReturnQuantity(input) {
    const group = input.closest('.sp-return-qty');
    if (!group) return;
    group.querySelector('[data-return-less]').disabled = Number(input.value) <= 0;
    group.querySelector('[data-return-more]').disabled = Number(input.value) >= Number(input.max);
    input.form.querySelector('[data-shop-error]').textContent = '';
  }

  function updateReturnSelection(form) {
    const selection = form.querySelector('[data-return-selection]');
    if (!selection) return;
    let selected = 0, available = 0;
    for (const input of form.querySelectorAll('[data-return-item]')) {
      available += Number(input.max);
      if (input.validity.valid) selected += Number(input.value);
    }
    const estimate = form.querySelector('[data-estimate]');
    const picked = [...form.querySelectorAll('[data-return-item]')].filter(el => Number(el.value) > 0);
    estimate.hidden = !picked.length || picked.some(el => !el.dataset.net);
    if (!estimate.hidden) {
      const total = picked.reduce((sum, el) => sum + Math.round(Number(el.dataset.net) * Number(el.value) / Number(el.dataset.original)), 0);
      estimate.textContent = tr(form.elements.kind.value === 'COMPLAINT' ? 'Wartość produktów' : 'Szacowany zwrot za produkty') + ' · ' +
        new Intl.NumberFormat(document.documentElement.lang || 'pl', { style: 'currency', currency: estimate.dataset.currency }).format(total / 100);
    }
    selection.hidden = available < 2;
    const all = selection.querySelector('[data-return-all]');
    all.checked = selected === available && available > 0;
    all.indeterminate = selected > 0 && selected < available;
    selection.querySelector('[data-return-count]').textContent = selected + ' / ' + available;
  }

  document.addEventListener('input', (event) => {
    const input = event.target;
    if (input.matches('#account-return [data-return-all]')) {
      input.form.querySelectorAll('[data-return-item]').forEach(field => {
        field.value = input.checked ? field.max : '0';
        updateReturnQuantity(field);
      });
    } else if (input.matches('#account-return [data-return-item]')) {
      updateReturnQuantity(input);
    } else return;
    updateReturnSelection(input.form);
  });

  function updateReturnReason(form) {
    const complaint = form.elements.namedItem('kind').value === 'COMPLAINT';
    const reason = form.elements.namedItem('reason');
    reason.required = complaint;
    reason.minLength = complaint ? 10 : 0;
    form.querySelector('[data-reason-required]').hidden = !complaint;
    form.querySelector('[data-reason-optional]').hidden = complaint;
  }

  document.addEventListener('change', (event) => {
    if (event.target.matches('#account-return input[name="kind"]')) { updateReturnReason(event.target.form); updateReturnSelection(event.target.form); }
  });

  // Account dialogs use native focus confinement and return focus to the opener.
  const accountNotice = 'shopivo.accountNotice';
  const accountMessages = {
    'review-edit': 'Opinia została przekazana do moderacji.',
    address: 'Adres został zapisany.',
    'address-delete': 'Adres został usunięty.',
    profile: 'Zapisano dane.',
    password: 'Hasło zostało zmienione.',
  };
  function accountFeedback(key) {
    const feedback = document.querySelector('[data-account-feedback]');
    if (!feedback || !Object.hasOwn(accountMessages, key)) return;
    feedback.textContent = tr(accountMessages[key]);
    feedback.hidden = false;
  }
  try {
    const notice = sessionStorage.getItem(accountNotice);
    if (notice) {
      sessionStorage.removeItem(accountNotice);
      accountFeedback(notice);
    }
  } catch { /* Storage is optional. */ }

  document.addEventListener('click', (e) => {
    const trigger = e.target instanceof Element && e.target.closest('[data-shop-address-edit],[data-account-open],[data-account-close]');
    if (!trigger) return;
    if (trigger.hasAttribute('data-account-close')) {
      const current = trigger.closest('dialog');
      if (current && !current.querySelector('[aria-busy="true"]') && canDiscard()) current.close();
      return;
    }
    const kind = trigger.dataset.accountOpen || 'address';
    const dialog = document.getElementById('account-' + kind);
    if (!dialog || dialog.open) return;
    const form = dialog.querySelector('form');
    if (form) {
      form.reset();
      form.querySelector('[data-shop-error]').textContent = '';
      for (const phone of form.querySelectorAll('input[type="tel"]')) phone.value = phone.defaultValue;
    }
    if (kind === 'return') {
      returnStep(form, false);
      updateReturnReason(form);
      form.querySelectorAll('[data-return-item]').forEach(updateReturnQuantity);
      updateReturnSelection(form);
    }
    if (kind === 'address') {
      const data = JSON.parse(trigger.dataset.shopAddressEdit || '{}');
      // Hidden inputs keep their updated value across form.reset(). Never reuse an edit ID for a new address.
      form.elements.namedItem('id').value = '';
      for (const [k, v] of Object.entries(data)) {
        const input = form.elements.namedItem(k);
        if (!input) continue;
        if (input.type === 'checkbox') input.checked = !!v;
        else input.value = v ?? '';
      }
      const first = !document.querySelector('.sp-acc-address');
      const preferred = form.elements.namedItem('isDefault');
      preferred.checked = preferred.disabled = first || !!data.isDefault;
      form.querySelector('[data-shop-address-title]').textContent = tr(data.id ? 'Edytuj adres' : 'Nowy adres');
    } else if (kind === 'address-delete') {
      form.elements.namedItem('id').value = trigger.dataset.addressId;
      form.querySelector('[data-address-preview]').replaceChildren(trigger.closest('article').querySelector('address').cloneNode(true));
    } else if (kind === 'qr') {
      const card = trigger.closest('.shop-points-qr');
      dialog.querySelector('[data-account-code]').replaceChildren(card.querySelector('svg').cloneNode(true), card.querySelector('code').cloneNode(true));
    }
    changedForm = form;
    originalValues = form ? dialogSnapshot(form) : '';
    dialog.oncancel = (event) => {
      if (form?.getAttribute('aria-busy') === 'true' || !canDiscard()) event.preventDefault();
    };
    dialog.onclose = () => {
      if (changedForm === form) changedForm = null;
      const photos = form?.querySelector('[data-customer-photos]');
      if (photos) renderAttachments(photos, []);
      form?.querySelectorAll('[data-shop-password-reveal][aria-pressed="true"]').forEach(button => button.click());
      form?.reset();
    };
    dialog.showModal();
    dialog.querySelector('.sp-dialog-content').scrollTop = 0;
    dialog.querySelector('h2').focus({ preventScroll: true });
  });

  document.addEventListener('input', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.form?.dataset.shopForm !== 'address') return;
    if (input.name === 'postalCode' && /^\d{3,5}$/.test(input.value)) {
      input.value = input.value.slice(0, 2) + '-' + input.value.slice(2);
    }
  });

  // Review invitation (/opinia#t=…): the order's products, one form each (cloned from the template's <template>)
  function watchProductPhoto(photo) {
    const remove = () => photo.remove();
    photo.addEventListener('error', remove, { once: true });
  }
  document.querySelectorAll('img.shop-review-photo, img.sp-case-photo, .sp-co-thumb img, .sp-ord-thumb img').forEach((photo) => {
    watchProductPhoto(photo);
    if (photo.complete && !photo.naturalWidth) photo.remove();
  });

  function finishInvitationItem(form, sent, initial = false) {
    const done = form.parentElement.querySelector('[data-shop-done]');
    const box = form.closest('[data-shop-review-invite]');
    form.hidden = true;
    done.hidden = false;
    done.querySelector('[data-review-sent]').hidden = !sent;
    done.querySelector('[data-review-existing]').hidden = sent;
    if (sent) done.querySelector('[data-review-score]').textContent = form.querySelector('input[name="rating"]:checked').getAttribute('aria-label');
    if (!initial) {
      updateInvitation(box);
      done.focus();
    }
  }

  function updateInvitation(box) {
    const forms = box.querySelectorAll('[data-shop-form="invite-review"]');
    const submitted = Array.from(forms).filter(form => form.hidden).length;
    const complete = submitted === forms.length;
    const progress = box.querySelector('.shop-review-progress');
    if (progress) {
      progress.querySelector('progress').value = submitted;
      progress.querySelector('strong').textContent = submitted + ' / ' + forms.length;
    }
    box.querySelector('[data-shop-review-author]').closest('label').hidden = complete;
    box.querySelector('[data-review-return]').hidden = !complete;
  }

  let reviewToken = null;
  document.querySelectorAll('[data-shop-review-invite]').forEach((box) => {
    const show = (state) => box.querySelectorAll('[data-state]').forEach((el) => { el.hidden = el.dataset.state !== state; });
    reviewToken = takeLinkToken();
    if (!reviewToken) {
      show('missing');
      return;
    }
    fetch(API + '/review-invitation', { headers: { Accept: 'application/json', 'X-Review-Token': reviewToken, 'X-Requested-With': 'shopivo' } })
      .then(async (res) => {
        if (!res.ok) {
          show(res.status === 410 ? 'expired' : 'invalid');
          return;
        }
        const inv = await res.json();
        box.querySelectorAll('[data-shop-review-order]').forEach((el) => { el.textContent = String(inv.orderNumber); });
        const author = box.querySelector('[data-shop-review-author]');
        if (author && !author.value) author.value = inv.suggestedAuthor || '';
        const list = box.querySelector('[data-shop-review-items]');
        const tpl = box.querySelector('template[data-shop-review-item]');
        if (inv.items.length > 1) {
          const progress = document.createElement('label');
          progress.className = 'shop-review-progress';
          progress.innerHTML = '<span></span><strong aria-live="polite" aria-atomic="true"></strong><progress></progress>';
          progress.querySelector('span').textContent = tr('Ocenione produkty');
          progress.querySelector('progress').max = inv.items.length;
          author.closest('label').before(progress);
        }
        // On return, show outstanding products first. Keep forms in place while the customer is typing.
        const items = inv.items.slice().sort((a, b) => Number(a.reviewed) - Number(b.reviewed));
        for (const item of items) {
          const node = document.importNode(tpl.content.firstElementChild, true);
          node.querySelectorAll('[data-shop-review-name]').forEach((el) => {
            el.textContent = item.name;
            if (!item.imageUrl) return;
            const photo = document.createElement('img');
            photo.className = 'shop-review-photo';
            photo.width = photo.height = 72;
            photo.alt = '';
            photo.loading = 'lazy';
            photo.decoding = 'async';
            // A cached image can report complete with zero width before the template is attached.
            watchProductPhoto(photo);
            el.prepend(photo);
            photo.src = item.imageUrl;
          });
          node.querySelectorAll('input[name="productId"]').forEach((el) => { el.value = item.productId; });
          node.querySelectorAll('input[name="rating"]').forEach((el) => { el.name = 'rating'; el.id = `r-${item.productId}-${el.value}`; });
          list.append(node);
          if (item.reviewed) finishInvitationItem(node.querySelector('form'), false, true);
        }
        updateInvitation(box);
        show('ready');
      })
      .catch(() => show('invalid'));
  });

  // Newsletter link from an e-mail: confirm or unsubscribe at once
  document.querySelectorAll('[data-shop-newsletter-link]').forEach((box) => {
    const show = (state) => box.querySelectorAll('[data-state]').forEach((el) => { el.hidden = el.dataset.state !== state; });
    const token = takeLinkToken();
    if (!token) {
      show('invalid');
      return;
    }
    const unsubscribe = box.dataset.shopNewsletterLink === 'unsubscribe';
    api('POST', unsubscribe ? '/newsletter/unsubscribe' : '/newsletter/confirm', { token })
      .then(() => show(unsubscribe ? 'unsubscribed' : 'confirmed'))
      .catch(() => show('invalid'));
  });

  // Countdowns (each template's countdown and campaign banner): tick every second; at zero show the "after" message or remove the section
  const editingPreview = !!document.getElementById('shop-editor-config');
  function tickCountdowns() {
    const now = Date.now();
    document.querySelectorAll('[data-shop-countdown]').forEach((el) => {
      const end = Date.parse(el.dataset.shopCountdown);
      if (Number.isNaN(end)) return;
      const left = Math.max(0, Math.ceil((end - now) / 1000));
      const two = (n) => String(n).padStart(2, '0');
      const parts = { d: Math.floor(left / 86400), h: Math.floor(left / 3600) % 24, m: Math.floor(left / 60) % 60, s: left % 60 };
      el.querySelectorAll('[data-unit]').forEach((u) => { u.textContent = two(parts[u.dataset.unit]); });
      if (left > 0 || el.dataset.shopCountdownDone) return;
      el.dataset.shopCountdownDone = '1';
      if (el.dataset.after === 'hide') {
        if (!editingPreview) el.hidden = true;
        return;
      }
      // A teaser whose promotion has just started: render the section again (now with the discount and products)
      if (el.dataset.after === 'reload') {
        const section = sectionOf(el);
        if (section && !editingPreview) setTimeout(() => refreshSections([section]).catch(() => {}), 1500);
        return;
      }
      el.querySelectorAll('[data-shop-countdown-live]').forEach((x) => { x.hidden = true; });
      el.querySelectorAll('[data-shop-countdown-ended]').forEach((x) => { x.hidden = false; });
    });
  }
  let countdownTimer;
  function startCountdowns() {
    if (!document.querySelector('[data-shop-countdown]') && !editingPreview) return;
    tickCountdowns();
    countdownTimer ??= setInterval(tickCountdowns, 1000);
  }
  startCountdowns();
  document.addEventListener('shop:section-load', startCountdowns);

  // ------------------------------------------------------------------------------------------- consent and analytics

  // GA4, Google Tag Manager and Meta Pixel set up by the merchant. Nothing is loaded before the visitor chooses
  // (Consent Mode v2, basic): "Odrzuć" loads nothing, "Akceptuję" or the settings load only what was agreed to.
  const tracking = config.tracking || null;
  const CONSENT_COOKIE = 'shopivo_consent';
  const CONSENT_DAYS = 180;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  let loaded = { ga4: false, gtm: false, meta: false };

  function readConsent() {
    const m = /^1\.([01])([01])$/.exec(getCookie(CONSENT_COOKIE) || '');
    return m ? { analytics: m[1] === '1', marketing: m[2] === '1' } : null;
  }

  function googleConsent(c) {
    return {
      analytics_storage: c.analytics ? 'granted' : 'denied',
      ad_storage: c.marketing ? 'granted' : 'denied',
      ad_user_data: c.marketing ? 'granted' : 'denied',
      ad_personalization: c.marketing ? 'granted' : 'denied',
    };
  }

  function loadScript(src) {
    const el = document.createElement('script');
    el.async = true;
    el.src = src;
    document.head.appendChild(el);
  }

  function applyConsent(c) {
    if (!tracking) return;
    gtag('consent', 'update', googleConsent(c));
    if ((c.analytics || c.marketing) && !loaded.gtm && tracking.gtmId) {
      loaded.gtm = true;
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      loadScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(tracking.gtmId));
    }
    // A marketing-only choice must never initialize the standalone analytics integration.
    if (c.analytics && !loaded.ga4 && tracking.ga4Id) {
      loaded.ga4 = true;
      loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(tracking.ga4Id));
      gtag('js', new Date());
      gtag('config', tracking.ga4Id);
    }
    if (tracking.metaPixelId) {
      if (c.marketing && !loaded.meta) {
        loaded.meta = true;
        const fbq = (window.fbq = function () { fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments); });
        if (!window._fbq) window._fbq = fbq;
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        fbq.queue = [];
        loadScript('https://connect.facebook.net/en_US/fbevents.js');
        fbq('consent', 'grant');
        fbq('init', tracking.metaPixelId);
        fbq('track', 'PageView');
      } else if (window.fbq) {
        window.fbq('consent', c.marketing ? 'grant' : 'revoke');
      }
    }
    // Withdrawn consent: remove the cookies the tags had set on this site (best effort; set by their scripts)
    if (!c.analytics) dropCookies(/^(_ga|_gid|_gat)/);
    if (!c.marketing) dropCookies(/^(_fbp|_fbc|_gcl_)/);
  }

  function dropCookies(pattern) {
    const host = location.hostname;
    const domains = ['', host, '.' + host, '.' + host.split('.').slice(-2).join('.')];
    for (const part of document.cookie.split(';')) {
      const name = part.split('=')[0].trim();
      if (!pattern.test(name)) continue;
      for (const d of domains) document.cookie = `${name}=; Path=/; Max-Age=0${d ? '; Domain=' + d : ''}`;
    }
  }

  const META_EVENTS = { view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', purchase: 'Purchase' };

  function track(event) {
    const c = readConsent();
    if (!tracking || !event || !c) return;
    const params = { currency: event.currency, value: Math.round(event.value * 100) / 100, items: event.items };
    if (event.transaction_id) params.transaction_id = event.transaction_id;
    if (c.analytics || c.marketing) {
      if (tracking.gtmId) {
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({ event: event.name, ecommerce: params });
      }
      if (c.analytics && loaded.ga4) gtag('event', event.name, params);
    }
    const metaName = META_EVENTS[event.name];
    if (c.marketing && window.fbq && metaName) {
      const data = { currency: event.currency, value: params.value, content_type: 'product', num_items: event.items.reduce((n, i) => n + i.quantity, 0) };
      const ids = event.items.map((i) => i.item_id).filter(Boolean);
      if (ids.length) data.content_ids = ids;
      window.fbq('track', metaName, data, event.transaction_id ? { eventID: 'order-' + event.transaction_id } : undefined);
    }
  }

  /**
   * Statystyki → Ruch i konwersja: the store's own visit counting. One small request per page view and per add to
   * cart, without cookies or storage; the server keeps no address and no browser string (see the store's analytics).
   */
  function visit(event, extra) {
    const v = config.visit;
    if (!v) return;
    const body = JSON.stringify({ event, type: v.type, path: location.pathname + location.search, referrer: event === 'view' ? document.referrer : null,
      product: v.product ?? null, order: v.order ?? null, term: v.term ?? null, results: v.results ?? null, ...extra });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(API + '/visits', new Blob([body], { type: 'application/json' }))) return;
    } catch { /* fall back to fetch */ }
    fetch(API + '/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' }).catch(() => {});
  }

  function trackAddToCart(cart, variantId, quantity) {
    const line = cart && Array.isArray(cart.lines) ? cart.lines.find((l) => l.variantId === variantId) : null;
    if (!line) return;
    visit('cart', { product: line.productId });
    track({ name: 'add_to_cart', currency: cart.currency, value: (line.unitPriceMinor * quantity) / 100,
      items: [{ item_id: line.productId, item_name: line.name, item_variant: line.variantTitle, price: line.unitPriceMinor / 100, quantity }] });
  }

  function pageEventOnce() {
    const e = config.event;
    const consent = readConsent();
    if (!e || !consent || (!consent.analytics && !consent.marketing)) return;
    if (e.name === 'purchase') {
      // The confirmation page can be reloaded: report each order once per browser
      const key = 'shopivo.tracked.' + e.transaction_id;
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
      } catch { /* no storage: the ids still let GA4 and Meta drop duplicates */ }
    }
    track(e);
  }

  // The banner's text and behaviour are the same in every template (legal reasons); its look comes from the template:
  // shared.css draws it with the palette tokens and each template's styles.css restyles the .shop-consent classes.
  function consentBanner(initial) {
    document.querySelector('.shop-consent')?.remove();
    const c = initial || { analytics: false, marketing: false };
    const box = document.querySelector('template[data-shop-consent-template]')?.content.firstElementChild?.cloneNode(true);
    if (!box) return; // A mismatched cached page must never grant tracking consent automatically.
    const enabled = { analytics: !!(tracking.ga4Id || tracking.gtmId), marketing: !!(tracking.metaPixelId || tracking.gtmId) };
    for (const id of ['analytics', 'marketing']) {
      const row = box.querySelector(`[data-shop-consent-purpose="${id}"]`);
      if (!enabled[id]) row?.remove();
      else row.querySelector('input').checked = !!c[id];
    }
    const finish = (choice) => {
      choice = { analytics: enabled.analytics && choice.analytics, marketing: enabled.marketing && choice.marketing };
      setCookie(CONSENT_COOKIE, '1.' + (choice.analytics ? 1 : 0) + (choice.marketing ? 1 : 0), CONSENT_DAYS);
      box.remove();
      applyConsent(choice);
      reopenButton();
      if (!initial || (!initial.analytics && !initial.marketing)) pageEventOnce();
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      const act = b?.dataset.act;
      if (act === 'accept') finish({ analytics: true, marketing: true });
      else if (act === 'reject') finish({ analytics: false, marketing: false });
      else if (act === 'settings') {
        box.dataset.view = 'settings';
        box.querySelector('.shop-consent__purposes').hidden = false;
        b.dataset.act = 'save';
        b.textContent = 'Zapisz wybór';
        box.querySelector('.shop-consent__switch')?.focus({ preventScroll: true });
      } else if (act === 'save') {
        const on = (id) => !!box.querySelector(`[data-purpose="${id}"]`)?.checked;
        finish({ analytics: on('analytics'), marketing: on('marketing') });
      }
    });
    document.querySelector('.shop-consent-reopen')?.remove();
    document.body.appendChild(box);
    // Non-modal: the dialog takes focus (so keyboard users start in it) without highlighting either choice
    box.tabIndex = -1;
    box.focus({ preventScroll: true });
  }

  function reopenButton() {
    if (document.querySelector('.shop-consent-reopen')) return;
    const b = document.querySelector('template[data-shop-consent-reopen]')?.content.firstElementChild?.cloneNode(true);
    if (!b) return;
    b.addEventListener('click', () => consentBanner(readConsent() || { analytics: false, marketing: false }));
    document.body.appendChild(b);
  }

  if (tracking && !config.demo && !editingPreview) {
    gtag('consent', 'default', { ...googleConsent({ analytics: false, marketing: false }), wait_for_update: 500 });
    gtag('set', 'ads_data_redaction', true);
    const consent = readConsent();
    if (consent) {
      applyConsent(consent);
      reopenButton();
      pageEventOnce();
    } else consentBanner(null);
    document.addEventListener('click', (e) => {
      const link = e.target.closest('[data-shop-cookie-settings], a[href="#ustawienia-cookies"]');
      if (!link) return;
      e.preventDefault();
      consentBanner(readConsent() || { analytics: false, marketing: false });
    });
  }

  // Copy from the displayed transfer details, including any gift card deduction.
  const transferStatus = document.querySelector('[data-shop-transfer-status]');
  if (transferStatus) {
    const group = moneyFormat.formatToParts(10000).find(part => part.type === 'group')?.value || ' ';
    let clearStatus;
    document.querySelectorAll('[data-shop-transfer-copy]').forEach((button) => {
      const field = button.dataset.shopTransferCopy;
      const source = button.previousElementSibling;
      button.hidden = false;
      button.addEventListener('click', async () => {
        const text = source.textContent.trim();
        const value = field === 'account' ? text.replace(/\s/g, '')
          : field === 'amount' ? text.split(group).join('').replace(/[^0-9.,]/g, '') : text;
        clearTimeout(clearStatus);
        transferStatus.textContent = '';
        try {
          await navigator.clipboard.writeText(value);
          transferStatus.textContent = transferStatus.dataset.done + ' · ' + button.closest('div').querySelector('dt').textContent;
          clearStatus = setTimeout(() => { transferStatus.textContent = ''; }, 3000);
        } catch {
          window.getSelection().selectAllChildren(source);
          transferStatus.textContent = transferStatus.dataset.label;
        }
      });
    });
  }

  // ------------------------------------------------------------------------------------------- „Udostępnij” (product page)
  // „Kopiuj link”: the product's address to the clipboard; the other buttons are plain links to the services.
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-shop-share-copy]');
    if (!btn) return;
    const done = btn.closest('[data-shop-share]')?.querySelector('[data-shop-share-done]');
    try {
      await navigator.clipboard.writeText(btn.getAttribute('data-shop-share-copy'));
      if (done) done.textContent = 'Link skopiowany';
      emit('share', { method: 'copy' });
    } catch {
      if (done) done.textContent = 'Nie udało się skopiować — skopiuj adres z paska przeglądarki';
    }
    if (done) setTimeout(() => { done.textContent = ''; }, 2500);
  });

  // ------------------------------------------------------------------------------------------- age question (18+ store)
  // The engine draws it on every page until the visitor answers yes; the answer is kept for a year (cookie shopivo_age).
  const ageBox = document.querySelector('[data-shop-age]');
  if (ageBox) {
    ageBox.querySelector('[data-shop-age-yes]')?.focus();
    ageBox.addEventListener('click', (e) => {
      if (e.target.closest('[data-shop-age-yes]')) {
        document.cookie = 'shopivo_age=18; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
        ageBox.remove();
        document.body.classList.remove('shop-age-locked');
        emit('age-confirmed', {});
      } else if (e.target.closest('[data-shop-age-no]')) {
        ageBox.querySelector('[data-shop-age-sorry]').hidden = false;
        ageBox.querySelector('.shop-age__actions').hidden = true;
      }
    });
  }

  // ------------------------------------------------------------------------------------------- phone numbers

  // Every phone field gets a country picker with the flag and dialling code (+48 by default). The field shows only the
  // number; its value (read by the forms, and sent) is "+48 600 100 200". A number typed with its own "+…" is kept as typed.
  const phoneTemplate = document.querySelector('template[data-shop-phone-template]');
  const phoneFlags = document.querySelector('template[data-shop-phone-flags]');
  const countries = [...(phoneTemplate?.content.querySelectorAll('option[data-dial]') || [])]
    .map(option => [option.value, option.dataset.dial]);
  const BY_LENGTH = [...countries].sort((a, b) => b[1].length - a[1].length);
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function enhancePhone(input) {
    if (!phoneTemplate || !phoneFlags || input.dataset.shopTel || input.closest('.shop-tel') || !input.parentNode) return;
    const box = phoneTemplate.content.firstElementChild.cloneNode(true);
    const select = box.querySelector('select');
    const flag = box.querySelector('[data-shop-phone-flag]');
    const dialLabel = box.querySelector('[data-shop-phone-dial]');
    if (!select || !flag || !dialLabel) return;
    // Keep an implicit label useful: otherwise the inserted country select becomes its first labelable control.
    if (!input.hasAttribute('aria-label') && !input.hasAttribute('aria-labelledby')) {
      const label = input.labels?.[0]?.textContent.trim();
      if (label) input.setAttribute('aria-label', label);
    }
    input.dataset.shopTel = '1';
    const raw = { get: () => valueDesc.get.call(input), set: (v) => valueDesc.set.call(input, v) };
    input.parentNode.insertBefore(box, input);
    box.append(input);
    const dial = () => select.selectedOptions[0]?.dataset.dial || '';
    const paint = () => {
      const typedPlus = raw.get().trim().startsWith('+');
      const code = typedPlus ? '' : select.value;
      const svg = phoneFlags.content.querySelector(`[data-country="${CSS.escape(code)}"]`);
      flag.replaceChildren(...(svg ? [svg.cloneNode(true)] : []));
      dialLabel.textContent = typedPlus ? '+…' : dial() || '+…';
    };
    const split = (v) => {
      const text = String(v ?? '').trim();
      if (!text.startsWith('+')) return [null, text];
      const compact = text.replace(/[\s()-]/g, '');
      const hit = BY_LENGTH.find((c) => compact.startsWith(c[1]));
      if (!hit) return ['', text];
      // Drop the code and whatever separated it from the number
      let i = 0, n = 0;
      while (i < text.length && n < hit[1].length) { if (!/[\s()-]/.test(text[i])) n++; i++; }
      return [hit[0], text.slice(i).replace(/^[\s()-]+/, '')];
    };
    const full = () => {
      const number = raw.get().trim();
      if (!number || number.startsWith('+') || !dial()) return number;
      return `${dial()} ${number}`;
    };
    const setValue = (v) => {
      const [code, number] = split(v);
      if (code !== null) select.value = code;
      raw.set(code === '' ? String(v ?? '').trim() : number);
      paint();
    };
    Object.defineProperty(input, 'value', { configurable: true, get: full, set: setValue });
    // The prefix of the customer's country, guessed from the page's language (Polish when the list has none)
    const lang = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
    select.value = ({ de: 'DE', cs: 'CZ', sk: 'SK', uk: 'UA' })[lang] || 'PL';
    if (!select.value) select.value = 'PL';
    setValue(raw.get());
    input.dataset.shopTelFull = '1';
    if (input.closest('.sp-account-dialog')) {
      input.defaultValue = raw.get();
      const initialOption = select.selectedIndex;
      for (const option of select.options) option.defaultSelected = option.index === initialOption;
    }
    select.addEventListener('change', () => {
      paint();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    });
    input.addEventListener('input', paint);
    input.addEventListener('blur', () => { if (raw.get().trim().startsWith('+')) setValue(raw.get()); });
  }
  const enhancePhones = (root) => root.querySelectorAll?.('input[type="tel"]').forEach(enhancePhone);
  // Forms read their fields through FormData, which sees only what is typed: for the moment of sending, the field holds
  // the whole number with its code
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    for (const input of form.querySelectorAll('input[data-shop-tel-full]')) {
      const number = input.value;
      const typed = valueDesc.get.call(input);
      valueDesc.set.call(input, number);
      setTimeout(() => { if (valueDesc.get.call(input) === number) valueDesc.set.call(input, typed); }, 0);
    }
  }, true);
  enhancePhones(document);
  new MutationObserver((records) => {
    for (const r of records) for (const node of r.addedNodes) if (node.nodeType === 1) {
      if (node.matches?.('input[type="tel"]')) enhancePhone(node); else enhancePhones(node);
    }
  }).observe(document.body, { childList: true, subtree: true });

  // ------------------------------------------------------------------------------------------- FAQ

  // The /faq page (sections/main-faq.liquid): search, topic filter and „Rozwiń wszystkie”. Without the script the page is
  // a plain list of open-able questions and the topics are anchors.
  const FAQ = '[data-shop-faq]';
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
  // Filter the history already loaded for this account, without sending searches to the server.
  document.querySelectorAll('[data-history]').forEach(tools => {
    const list = tools.nextElementSibling;
    const search = tools.querySelector('input');
    const filters = tools.querySelector('[role="group"]');
    const empty = tools.querySelector('.sp-history-empty');
    const rows = Array.from(list.children, row => {
      const status = row.querySelector('.account-badge')?.textContent.trim();
      const labels = row.querySelectorAll('.sp-ord-meta:first-child strong, .sp-case-link strong, .sp-case-head strong, .sp-case-head a, .sp-case-product');
      const text = [row.dataset.products, ...Array.from(labels, label => label.textContent)].join(' ');
      return { row, status, text: fold(text) };
    });
    const statuses = [...new Set(rows.map(r => r.status).filter(Boolean))];
    if (statuses.length > 1) {
      for (const status of statuses) {
        const button = filters.firstElementChild.cloneNode(false);
        button.textContent = status;
        button.setAttribute('aria-pressed', 'false');
        filters.append(button);
      }
      filters.hidden = false;
    }
    function refresh() {
      const selected = filters.querySelector('[aria-pressed="true"]');
      const status = selected === filters.firstElementChild ? null : selected.textContent;
      const terms = fold(search.value).trim().replace(/^#(?=\d)/, '').split(/\s+/);
      let count = 0;
      for (const item of rows) {
        item.row.hidden = Boolean(status && status !== item.status) || !terms.every(term => item.text.includes(term));
        if (!item.row.hidden) count++;
      }
      list.hidden = count === 0;
      empty.hidden = count !== 0;
      tools.querySelector('output').textContent = count ? count + ' / ' + rows.length : empty.querySelector('strong').textContent;
    }
    function choose(selected) {
      for (const button of filters.children) button.setAttribute('aria-pressed', String(button === selected));
      refresh();
    }
    filters.addEventListener('click', event => {
      if (event.target.matches('button')) choose(event.target);
    });
    search.addEventListener('input', refresh);
    tools.querySelector('[data-history-reset]').addEventListener('click', () => {
      search.value = '';
      choose(filters.firstElementChild);
      search.focus();
    });
    tools.hidden = false;
    refresh();
  });

  const plural = (n) => (n === 1 ? '1 pytanie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} pytania` : `${n} pytań`);
  function faqRefresh(root) {
    const active = root.querySelector('[data-shop-faq-topic][aria-current="true"]')?.getAttribute('data-shop-faq-topic') || 'all';
    const input = root.querySelector('[data-shop-faq-search]');
    const q = fold(input ? input.value.trim() : '');
    let total = 0;
    root.querySelectorAll('[data-shop-faq-group]').forEach((group) => {
      let shown = 0;
      group.querySelectorAll('.shop-faq__item').forEach((item) => {
        const show = (active === 'all' || active === group.getAttribute('data-shop-faq-group')) && (!q || fold(item.textContent).includes(q));
        item.hidden = !show;
        if (show) {
          shown++;
          if (q) item.open = true;
        }
      });
      group.hidden = !shown;
      total += shown;
    });
    const count = root.querySelector('[data-shop-faq-count]');
    if (count) count.textContent = plural(total);
    const empty = root.querySelector('[data-shop-faq-empty]');
    if (empty) empty.hidden = total > 0;
    const clear = root.querySelector('[data-shop-faq-clear]');
    if (clear) clear.hidden = !q;
    faqSync(root);
  }
  function faqSync(root) {
    const button = root.querySelector('[data-shop-faq-expand]');
    if (!button) return;
    const items = [...root.querySelectorAll('.shop-faq__item:not([hidden])')];
    const all = items.length > 0 && items.every((d) => d.open);
    button.disabled = items.length === 0;
    button.textContent = all ? 'Zwiń wszystkie' : 'Rozwiń wszystkie';
    button.setAttribute('aria-expanded', String(all));
  }
  function faqInit() {
    document.querySelectorAll(FAQ + ':not([data-shop-faq-ready])').forEach((root) => {
      root.setAttribute('data-shop-faq-ready', '');
      root.querySelectorAll('[data-shop-faq-controls]').forEach((x) => { x.hidden = false; });
      // A link to one question (/faq#q3) opens it
      const target = location.hash.length > 1 ? root.querySelector(`.shop-faq__item[id="${CSS.escape(location.hash.slice(1))}"]`) : null;
      if (target) target.open = true;
      faqRefresh(root);
    });
  }
  document.addEventListener('input', (e) => {
    const input = e.target instanceof Element ? e.target.closest('[data-shop-faq-search]') : null;
    if (input) faqRefresh(input.closest(FAQ));
  });
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-shop-faq-topic], [data-shop-faq-clear], [data-shop-faq-reset], [data-shop-faq-expand]') : null;
    const root = el?.closest(FAQ);
    if (!el || !root) return;
    if (el.hasAttribute('data-shop-faq-topic')) {
      e.preventDefault();
      root.querySelectorAll('[data-shop-faq-topic]').forEach((x) => x.setAttribute('aria-current', String(x === el)));
      faqRefresh(root);
      root.querySelector('.shop-faq__main')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else if (el.hasAttribute('data-shop-faq-expand')) {
      const open = el.getAttribute('aria-expanded') !== 'true';
      root.querySelectorAll('.shop-faq__item:not([hidden])').forEach((d) => { d.open = open; });
      faqSync(root);
    } else {
      const input = root.querySelector('[data-shop-faq-search]');
      if (input) input.value = '';
      if (el.hasAttribute('data-shop-faq-reset')) root.querySelectorAll('[data-shop-faq-topic]').forEach((x) => x.setAttribute('aria-current', String(x.getAttribute('data-shop-faq-topic') === 'all')));
      faqRefresh(root);
      input?.focus();
    }
  });
  document.addEventListener('toggle', (e) => {
    const root = e.target instanceof Element && e.target.matches('.shop-faq__item') ? e.target.closest(FAQ) : null;
    if (root) faqSync(root);
  }, true);
  document.addEventListener('shop:section-load', faqInit);

  // ------------------------------------------------------------------------------------------- start

  syncFavButtons();
  setCounts();
  initSaved();
  faqInit();
  // Statystyki → Ruch i konwersja: this page view (not in the editor; the engine leaves it out of previews and demos)
  if (!editingPreview) visit('view');
  // Recommendations shown later (drawer, refreshed sections) are picked up as they are added to the page
  observeRecs();
  if (recObserver && !editingPreview && 'MutationObserver' in window) {
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; observeRecs(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  // The link from a cart reminder e-mail: a new cart with the reminded products, in this browser
  const restore = new URLSearchParams(location.search).get('przywroc');
  if (restore && !config.demo) {
    const url = new URL(location.href);
    url.searchParams.delete('przywroc');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    api('POST', '/cart/recover', { token: restore })
      .then((created) => {
        saveCartToken(created.token);
        sessionStorage.setItem('shopivo.cartRestored', '1');
        location.reload();
      })
      .catch((e) => toast(e.message));
  }
  try {
    if (sessionStorage.getItem('shopivo.cartRestored')) {
      sessionStorage.removeItem('shopivo.cartRestored');
      toast('Przywróciliśmy Twój koszyk.');
    }
  } catch { /* no storage */ }
  // A cart started on the checkout pages: show its count here too
  if (!config.demo && !getCookie(CART_COOKIE) && local(CART_KEY)) {
    const token = cartToken();
    queueCart(() => api('GET', '/cart', undefined, token)).then((cart) => {
      if (cartToken() === token) setCounts(cart.itemCount, cart);
    }).catch((e) => {
      if (e.status === 404 && cartToken() === token) saveCartToken(null);
      else toast(e.message);
    });
  }
  /*
   * Public API for templates' own scripts (docs/TEMPLATE_CONTRACT.md). Stable: new members may be added, none removed
   * without a new `version`. Everything returns promises or plain values; nothing here draws HTML.
   */
  /** The customer's currency: a cookie the pages and the store's API calls read; prices follow after the reload. */
  function setCurrency(code) {
    const c = String(code || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) return false;
    document.cookie = 'shopivo_currency=' + c + '; path=/; max-age=31536000; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '');
    location.reload();
    return true;
  }
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el && el.matches && el.matches('[data-shop-currency]')) setCurrency(el.value);
  });

  const Shop = Object.freeze({
    currency: Object.freeze({
      /** Switches the store's prices, cart and checkout to another of its currencies (reloads the page). */
      set: (code) => setCurrency(code),
    }),
    version: 1,
    toast,
    refreshSections,
    on(name, fn) {
      const handler = (e) => fn(e.detail, e);
      document.addEventListener('shop:' + name, handler);
      return () => document.removeEventListener('shop:' + name, handler);
    },
    cart: Object.freeze({
      get() {
        if (config.demo) return Promise.resolve(null);
        return queueCart(async () => {
          const token = cartToken();
          if (!token) return null;
          try {
            return await api('GET', '/cart', undefined, token);
          } catch (e) {
            if (e.status !== 404) throw e;
            if (cartToken() === token) saveCartToken(null);
            return null;
          }
        });
      },
      async add(variantId, quantity = 1) {
        if (!UUID.test(String(variantId))) throw new Error('Nieprawidłowy wariant.');
        return addToCart(variantId, Math.round(Math.max(1, Math.min(99, Number(quantity) || 1))));
      },
      async set(variantId, quantity) {
        if (!UUID.test(String(variantId))) return null;
        return changeQuantity(variantId, Math.round(Math.max(0, Math.min(99, Number(quantity) || 0))));
      },
    }),
    favorites: Object.freeze({
      list: () => favourites(),
      has: (id) => favourites().includes(id),
    }),
    drawer: Object.freeze({
      /** false when panels are off (the merchant chose separate pages) — then follow the link instead. */
      open: (kind) => {
        if (kind !== 'favorites') return openDrawer('cart');
        location.href = localPath('/ulubione');
        return true;
      },
      close: () => closeDrawer(),
    }),
    consent: Object.freeze({
      /** The visitor's choice ({ analytics, marketing }) or null before one; null also in a store without tags. */
      get: () => (tracking ? readConsent() : null),
      /** Opens the banner to change the choice. false in a store without analytics or ad tags (no banner there). */
      open() {
        if (!tracking || config.demo || editingPreview) return false;
        consentBanner(readConsent() || { analytics: false, marketing: false });
        return true;
      },
    }),
  });
  window.Shop = Shop;
  // the name used before v3 (editor, older template scripts)
  window.Shopivo = Shop;
})();

// Highlight only exact destinations, including category filters. Keep merchant URLs intact.
(() => {
  function markPage() {
    if (!document.querySelector('header')) return;
    const current = new URL(location.href);
    current.searchParams.sort();
    for (const link of document.querySelectorAll('header nav a[href], header .fc-link')) {
      if (!link.href || link.href.includes('#')) continue;
      let url;
      try { url = new URL(link.href); } catch { continue; }
      url.searchParams.sort();
      if (!url.hash && url.href === current.href.split('#')[0]) link.setAttribute('aria-current', 'page');
    }
  }
  markPage();
  document.addEventListener('shop:section-load', markPage);

  // The theme toggles its own panel. Use that same action for outside clicks and keyboard dismissal.
  function dismiss(target) {
    if (document.querySelector('dialog.shop-side[open]')) return;
    const toggle = document.querySelector('header:not(.district-grid-header) [data-menu][aria-expanded="true"]');
    if (!toggle) return;
    const nav = document.getElementById(toggle.getAttribute('aria-controls'));
    if (!nav || toggle.contains(target) || nav.contains(target)) return;
    toggle.click();
  }
  document.addEventListener('click', event => dismiss(event.target), true);
  document.addEventListener('focusin', event => dismiss(event.target));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const toggle = document.querySelector('header:not(.district-grid-header) [data-menu][aria-expanded="true"]');
    if (toggle) toggle.focus({ preventScroll: true });
  }, true);
})();

// The server renders every link for crawlers and visitors without JS. Keep the
// original nodes (including editor IDs) when moving overflow into the top layer.
(() => {
  if (!('showPopover' in HTMLElement.prototype)) return;
  let current;
  function mountMenu() {
    const nav = document.querySelector('[data-shop-nav]');
    if (current?.nav === nav) return;
    current?.observer.disconnect();
    current?.events.abort();
    current = null;
    if (!nav) return;
    const links = Array.from(nav.children).filter(el => el.tagName === 'A');
    if (!links.length) return;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'shop-menu-more';
    more.setAttribute('popovertarget', 'shop-menu-extra');
    const panel = document.createElement('div');
    panel.id = 'shop-menu-extra';
    panel.setAttribute('popover', 'auto');
    panel.setAttribute('role', 'navigation');
    panel.setAttribute('aria-label', 'Pozostałe linki');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Menu';
    close.setAttribute('aria-label', 'Zamknij menu');
    close.addEventListener('click', () => panel.hidePopover());
    panel.addEventListener('click', e => {
      if (e.target.closest('a')) panel.hidePopover();
    });
    const events = new AbortController();
    const options = { signal: events.signal };
    more.setAttribute('aria-controls', panel.id);
    // Keep the top-layer panel aligned even inside clipped or sticky headers.
    function positionMenu() {
      const rect = more.getBoundingClientRect();
      const bottom = (nav.closest('.am-shop-nav') || header || more).getBoundingClientRect().bottom;
      if (bottom < 0 || rect.top >= innerHeight) return panel.hidePopover();
      const top = Math.min(bottom + 6, Math.max(rect.bottom + 4, innerHeight - 200));
      const width = panel.offsetWidth;
      const center = rect.left + rect.width / 2;
      const left = Math.max(12, Math.min(center - width / 2, document.documentElement.clientWidth - width - 12));
      panel.style.setProperty('--menu-x', left + 'px');
      panel.style.setProperty('--menu-y', top + 'px');
    }
    panel.addEventListener('beforetoggle', event => {
      if (event.newState === 'open') {
        requestAnimationFrame(() => { if (panel.matches(':popover-open')) positionMenu(); });
        header?.querySelectorAll('details.am-catalog-menu[open]').forEach(el => el.open = false);
        panel.scrollTop = 0;
      }
    });
    panel.addEventListener('toggle', () => {
      if (panel.matches(':popover-open')) positionMenu();
    });
    window.addEventListener('scroll', () => {
      if (panel.matches(':popover-open')) positionMenu();
    }, { ...options, passive: true });
    panel.addEventListener('focusout', event => {
      if (event.relatedTarget && !panel.contains(event.relatedTarget) && event.relatedTarget !== more) panel.hidePopover();
    });
    more.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      if (!panel.matches(':popover-open')) more.click();
      if (panel.matches(':popover-open')) panel.querySelector(event.key === 'ArrowDown' ? 'a' : 'a:last-child')?.focus();
    });
    panel.addEventListener('keydown', event => {
      const across = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      if (across ? getComputedStyle(panel).display !== 'grid' :
        !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = Array.from(panel.querySelectorAll('a'));
      const i = items.indexOf(document.activeElement);
      event.preventDefault();
      if (across) {
        const step = Math.ceil(items.length / 2);
        items[i + (event.key === 'ArrowLeft' ? -step : step)]?.focus();
        return;
      }
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        (i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    });
    panel.append(close);
    nav.append(more, panel);
    const header = nav.closest('header');
    for (const link of links) {
      if (!link.title) link.title = link.textContent.trim();
    }
    function fit() {
      if (!nav.isConnected || !nav.clientWidth) return;
      if (panel.matches(':popover-open')) panel.hidePopover();
      more.hidden = true;
      for (const link of links) nav.insertBefore(link, more);
      let count = links.length;
      const compact = nav.id === 'headerNav' && nav.clientWidth < 180;
      const limit = compact ? 0 : Number(nav.dataset.shopNav) || 5;
      // Move a long label and its successors into the panel instead of cutting the name.
      const clipped = links.findIndex(link => link.scrollWidth > link.clientWidth + 1);
      const overflows = () => (clipped >= 0 && count > clipped) || nav.scrollWidth > nav.clientWidth + 1 ||
        (header && header.scrollWidth > header.clientWidth + 1);
      while (count && (count > limit || overflows())) {
        more.hidden = false;
        panel.insertBefore(links[--count], close.nextSibling);
        more.textContent = count ? 'Więcej' : 'Menu';
      }
      if (!more.hidden) {
        panel.classList.toggle('shop-menu-wide', links.length - count >= 7);
        panel.style.setProperty('--menu-rows', String(Math.ceil((links.length - count) / 2)));
        panel.setAttribute('aria-label', count ? 'Więcej w sklepie' : 'Menu główne');
      }
    }
    const observer = new ResizeObserver(fit);
    observer.observe(header || nav);
    current = { nav, observer, events };
    fit();
    document.fonts?.ready.then(fit);
  }
  mountMenu();
  document.addEventListener('shop:section-load', mountMenu);
})();
// Mobile navigation uses the visible catalogue tree, independently of the desktop link list.
(() => {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const mobile = matchMedia('(max-width: 800px)');
  let active;
  document.addEventListener('click', event => {
    const trigger = event.target.closest('header [data-menu], header .am-shop-menu > summary, header [data-district-search]');
    if (!trigger || !mobile.matches || active) return;
    const header = trigger.closest('header');
    const search = trigger.hasAttribute('data-district-search');
    const source = search ? header.querySelector('#mobileLinks form[role="search"]')
      : header.querySelector('template[data-side-categories]')?.content;
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    const dialog = document.createElement('dialog');
    dialog.className = 'shop-side';
    dialog.setAttribute('aria-label', search ? 'Szukaj produktów' : 'Kategorie');
    dialog.innerHTML = '<div class="shop-side-bar"><strong></strong><button type="button" aria-label="Zamknij menu" autofocus><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div><nav aria-label="Menu główne"></nav>';
    const brand = header.querySelector('.logo,.fc-brand,.am-shop-logo,.brand,#storeHeader > a');
    const title = dialog.querySelector('strong');
    title.textContent = brand?.querySelector('img')?.alt || brand?.textContent.trim() || 'Menu';
    if (brand) title.style.fontFamily = getComputedStyle(brand).fontFamily;
    dialog.classList.toggle('shop-side-dark', header.classList.contains('district-grid-header'));
    const nav = dialog.querySelector('nav');
    nav.setAttribute('aria-label', dialog.getAttribute('aria-label'));
    nav.style.fontFamily = getComputedStyle(header).fontFamily;
    nav.append(source.cloneNode(true));
    for (const link of nav.querySelectorAll('a')) {
      if (link.pathname !== location.pathname) continue;
      link.setAttribute('aria-current', 'page');
      for (let parent = link.closest('details'); parent; parent = parent.parentElement.closest('details')) {
        parent.open = true;
      }
    }
    const previous = trigger.getAttribute('aria-expanded');
    trigger.setAttribute('aria-expanded', 'true');
    const events = new AbortController();
    const options = { signal: events.signal };
    function finish() {
      if (active !== dialog) return;
      active = null;
      events.abort();
      if (previous === null) trigger.removeAttribute('aria-expanded');
      else trigger.setAttribute('aria-expanded', previous);
      dialog.close();
      dialog.remove();
    }
    function close() {
      if (dialog.classList.contains('closing')) return;
      dialog.classList.add('closing');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
      dialog.addEventListener('animationend', e => {
        if (e.animationName === 'shop-side-out') finish();
      });
      setTimeout(finish, 240);
    }
    dialog.querySelector('button').addEventListener('click', close);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    dialog.addEventListener('close', finish);
    dialog.addEventListener('click', e => {
      if (e.target.closest('a')) finish();
      else if (e.target === dialog && e.clientX >= dialog.getBoundingClientRect().right) close();
    });
    let start;
    dialog.addEventListener('touchstart', e => {
      start = e.touches.length === 1 && !e.target.closest('input') ? e.touches[0] : null;
    }, { passive: true });
    dialog.addEventListener('touchend', e => {
      if (!start) return;
      const end = e.changedTouches[0];
      const dx = start.clientX - end.clientX;
      if (dx > 60 && dx > 1.6 * Math.abs(start.clientY - end.clientY)) close();
      start = null;
    }, { passive: true });
    mobile.addEventListener('change', finish, options);
    window.addEventListener('pagehide', finish, options);
    document.addEventListener('shop:section-load', () => { if (!header.isConnected) finish(); }, options);
    active = dialog;
    document.body.append(dialog);
    dialog.showModal();
    if (search) nav.querySelector('input')?.focus();
  }, true);
})();
