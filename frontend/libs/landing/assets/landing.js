// Header. The menus work without scripts (hover and keyboard focus on wide screens, <details> below 1024 px); this only
// closes them after a link is chosen, lets a tap on "O nas"/"Produkty" toggle the card on touch screens, and closes on Escape.
{
  const header = document.querySelector('.hdr');
  const drops = [...document.querySelectorAll('.navdrop')];
  const closeAll = () => {
    drops.forEach((d) => d.classList.remove('open'));
    header?.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open'));
  };
  // after a link in a card is chosen the card folds away, even with the pointer still over it, until the pointer leaves
  header?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { closeAll(); a.closest('.navdrop')?.classList.add('shut'); a.blur(); }));
  drops.forEach((d) => d.addEventListener('pointerleave', () => d.classList.remove('shut')));
  drops.forEach((d) => d.addEventListener('pointerenter', () => drops.forEach((o) => o !== d && o.classList.remove('open'))));
  drops.forEach((d) => d.querySelector('.navlink')?.addEventListener('click', (e) => {
    const open = !d.classList.contains('open');
    closeAll();
    if (open) d.classList.add('open'); else e.currentTarget.blur();
  }));
  document.addEventListener('click', (e) => { if (!e.target.closest?.('.navdrop')) drops.forEach((d) => d.classList.remove('open')); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const inside = document.activeElement?.closest?.('.navdrop, .menu');
    closeAll();
    if (inside) (inside.querySelector('.navlink, summary'))?.focus();
    if (document.activeElement?.classList.contains('navlink')) document.activeElement.blur();
  });
  matchMedia('(min-width:1024px)').addEventListener?.('change', closeAll);
}

// Contact form (/kontakt): sends to POST /api/v1/contact; Cloudflare Turnstile only where the platform has it on.
(() => {
  const form = document.querySelector('form[data-contact]');
  if (!form) return;
  const TEXT = {
    invalid: 'Uzupełnij imię, poprawny adres e-mail i wiadomość (co najmniej 10 znaków).',
    consent: 'Zaznacz zgodę na wykorzystanie danych do odpowiedzi na wiadomość.',
    captcha: 'Potwierdź, że nie jesteś robotem.',
    sending: 'Wysyłamy wiadomość…',
    sent: 'Dziękujemy! Wiadomość dotarła do nas — odpowiemy na podany adres e-mail.',
    limited: 'Wysłano już kilka wiadomości. Spróbuj ponownie za jakiś czas.',
    failed: 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.',
  };
  const status = form.querySelector('.status');
  const button = form.querySelector('button[type=submit]');
  const say = (text, kind) => { status.textContent = text; status.className = 'status v-ct-status' + (kind ? ' ' + kind : ''); };
  const captcha = { box: form.querySelector('[data-captcha]'), token: null, widget: null };
  if (captcha.box) {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => {
      captcha.widget = window.turnstile.render(captcha.box, { sitekey: captcha.box.dataset.captcha, language: 'pl',
        callback: (t) => { captcha.token = t; }, 'expired-callback': () => { captcha.token = null; } });
    };
    s.onerror = () => { captcha.box.textContent = 'Nie udało się wczytać zabezpieczenia formularza. Odśwież stronę.'; };
    document.head.appendChild(s);
  }
  // The topics on the left pick the form's topic without reloading the page and follow the one chosen in the form;
  // the counter under the message (the panel runs the same: startContact in @shopivo/landing).
  const topics = [...document.querySelectorAll('a[data-topic]')];
  const report = form.querySelector('[data-report]');
  const sync = () => {
    const topic = form.elements.topic.value;
    topics.forEach(a => a.dataset.topic === topic ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    if (report) report.hidden = topic !== 'SUPPORT' || !report.isConnected;
  };
  report?.querySelector('[data-report-remove]').addEventListener('click', () => {
    report.remove();
    history.replaceState(null, '', '/kontakt?temat=SUPPORT#formularz');
    form.elements.message.focus();
  });
  const selectTopic = () => {
    sync();
    const params = new URLSearchParams({temat: form.elements.topic.value});
    const ref = new URLSearchParams(location.search).get('poradnik');
    if (ref && report?.isConnected) params.set('poradnik', ref);
    history.replaceState(null, '', '/kontakt?' + params + '#formularz');
  };
  sync();
  const counter = document.querySelector('[data-contact-counter]');
  const count = () => { if (counter) counter.textContent = form.elements.message.value.length + ' / ' + form.elements.message.maxLength; };
  form.elements.message.addEventListener('input', count);
  form.elements.topic.addEventListener('change', selectTopic);
  form.addEventListener('reset', () => setTimeout(() => { count(); sync(); }));
  topics.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    form.elements.topic.value = a.dataset.topic;
    selectTopic();
    form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    form.elements.name.focus({ preventScroll: true });
  }));
  // Company and store address are optional and go first in the message (same as contactMessage in @shopivo/landing).
  const message = () => {
    const f = form.elements;
    const info = [];
    if (report?.isConnected && f.topic.value === 'SUPPORT') {
      info.push('Poradnik: ' + report.querySelector('[data-report-title]').textContent);
      const step = report.querySelector('select');
      if (step.value) info.push('Krok ' + step.selectedOptions[0].textContent);
    }
    const head = [...info, f.company && f.company.value.trim() && 'Firma: ' + f.company.value.trim(), f.shop && f.shop.value.trim() && 'Adres sklepu: ' + f.shop.value.trim()].filter(Boolean).join('\n');
    return head ? head + '\n\n' + f.message.value.trim() : f.message.value.trim();
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    let ok = true;
    for (const el of [f.name, f.email, f.message]) {
      const valid = el.value.trim() !== '' && el.checkValidity() && (el !== f.message || el.value.trim().length >= 10);
      el.setAttribute('aria-invalid', String(!valid));
      ok = ok && valid;
    }
    if (!ok) return say(TEXT.invalid, 'err');
    if (f.acknowledge && !f.acknowledge.checked) return say(TEXT.consent, 'err');
    if (captcha.box && !captcha.token) return say(TEXT.captcha, 'err');
    const over = message().length - 5000;
    if (over > 0) return say('Skróć wiadomość o co najmniej ' + over + ' znaków lub odłącz poradnik.', 'err');
    button.disabled = true;
    say(TEXT.sending);
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'shopivo' };
    if (captcha.token) headers['X-Captcha-Token'] = captcha.token;
    fetch('/api/v1/contact', { method: 'POST', headers, credentials: 'same-origin',
      body: JSON.stringify({ name: f.name.value, email: f.email.value, topic: f.topic.value, message: message(), website: f.website.value }) })
      .then(async (r) => {
        if (r.ok) {
          form.reset();
          say(TEXT.sent, 'ok');
          return;
        }
        const body = await r.json().catch(() => null);
        say(r.status === 429 ? TEXT.limited : (body && body.detail) || TEXT.failed, 'err');
      })
      .catch(() => say(TEXT.failed, 'err'))
      .finally(() => {
        button.disabled = false;
        if (captcha.widget !== null && window.turnstile) { captcha.token = null; window.turnstile.reset(captcha.widget); }
      });
  });
})();

// Blog: search within the listed articles; "Kopiuj link" on an article. The panel runs the same (filterBlog).
const searchText = (s) => s.toLocaleLowerCase('pl').replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
(() => {
  const search = document.querySelector('[data-blog-search]');
  if (search) {
    // Searches every page of the list; an empty search brings back the current page, its pager and count.
    const list = document.querySelector('[data-current-page]');
    const posts = [...document.querySelectorAll('[data-current-page] .v-bl-post')];
    const empty = document.querySelector('[data-blog-empty]');
    const pager = document.querySelector('[data-blog-pager]');
    const count = document.querySelector('[data-blog-count]');
    const current = list && list.dataset.currentPage;
    const word = (n) => (n === 1 ? 'artykuł' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'artykuły' : 'artykułów');
    search.addEventListener('input', () => {
      const q = searchText(search.value.trim());
      let shown = 0;
      posts.forEach((p) => {
        p.hidden = q ? !p.dataset.search.includes(q) : !!current && !!p.dataset.page && p.dataset.page !== current;
        if (q && !p.hidden) shown++;
      });
      if (empty) empty.hidden = !q || shown > 0;
      if (pager) pager.hidden = !!q;
      if (count) count.textContent = q ? (shown ? `Znaleziono ${shown} ${word(shown)}` : '') : count.dataset.all;
    });
  }
  const group = document.querySelector('[data-share-url]');
  const status = document.querySelector('.share-feedback');
  const manual = document.querySelector('.share-manual');
  if (!group || !status || !manual) return;
  const url = group.dataset['shareUrl'];
  const native = group.querySelector('[data-native-share]');
  if (native) native.hidden = !window.navigator.share;
  let timer = 0;
  const click = async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    window.clearTimeout(timer);
    status.textContent = '';
    manual.hidden = true;
    const instagram = button.hasAttribute('data-instagram');
    if (button === native) {
      try {
        await window.navigator.share({ title: document.querySelector('article h1')?.textContent ?? '', url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await window.navigator.clipboard.writeText(url);
      status.textContent = instagram ? 'Link skopiowany. Wklej go w wiadomości na Instagramie lub dodaj jako naklejkę „Link” w relacji.' : 'Link do artykułu skopiowany.';
      timer = window.setTimeout(() => { status.textContent = ''; }, instagram ? 9000 : 3500);
    } catch {
      status.textContent = instagram ? 'Skopiuj adres i wklej go na Instagramie.' : 'Skopiuj zaznaczony adres artykułu.';
      manual.value = url;
      manual.hidden = false;
      manual.focus();
      manual.select();
    }
  };
  group.addEventListener('click', click);
})();

// Article (/blog/…): reading progress under the header and in the table of contents, and the contents link of the
// section being read (kept in view in a long list). The panel runs the same logic (trackReading in @shopivo/landing).
(() => {
  const prose = document.querySelector('[data-prose]');
  if (!prose) return;
  const bars = [...document.querySelectorAll('[data-read-bar]')];
  const pct = document.querySelector('[data-read-pct]');
  const list = document.querySelector('[data-toc] ol');
  const links = [...document.querySelectorAll('[data-toc] a[href^="#"]')]
    .map((a) => ({ a, h: document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))) }))
    .filter((x) => x.h);
  let frame = 0;
  let active = null;
  const update = () => {
    frame = 0;
    const r = prose.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight * 0.6)));
    bars.forEach((b) => { b.style.transform = `scaleX(${p})`; });
    if (pct) pct.textContent = `${Math.round(p * 100)}%`;
    let current = null;
    links.forEach((x) => { if (x.h.getBoundingClientRect().top <= 140) current = x.a; });
    if (current !== active) {
      if (active) { active.classList.remove('on'); active.removeAttribute('aria-current'); }
      active = current;
      if (active) {
        active.classList.add('on');
        active.setAttribute('aria-current', 'location');
        if (list && list.scrollHeight > list.clientHeight) {
          const top = active.offsetTop - list.offsetTop;
          if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 40) list.scrollTop = top - list.clientHeight / 3;
        }
      }
    }
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();
})();

// Help centre (/faq): search (every word must match, diacritics ignored) with a clear button, "Rozwiń / Zwiń wszystkie",
// the category of the topic being read and a link to one question (/faq#…) opening it. The panel runs the same logic
// (startFaq in @shopivo/landing).
(() => {
  const search = document.querySelector('[data-faq-search]');
  if (!search) return;
  const items = [...document.querySelectorAll('[data-faq-item]')];
  const groups = [...document.querySelectorAll('[data-faq-group]')];
  const cats = [...document.querySelectorAll('[data-faq-cat]')];
  const expand = document.querySelector('[data-faq-expand]');
  const empty = document.querySelector('[data-faq-empty]');
  const clearBtn = document.querySelector('[data-faq-clear]');
  const count = document.querySelector('[data-faq-count]');
  const nav = document.querySelector('.hdr');
  const two = (n) => String(n).padStart(2, '0');
  const questions = (n) => `${n} ${n === 1 ? 'pytanie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'pytania' : 'pytań'}`;
  const syncExpand = () => {
    if (!expand) return;
    const visible = items.filter((d) => !d.hidden);
    const all = visible.length > 0 && visible.every((d) => d.open);
    expand.innerHTML = all ? 'Zwiń wszystkie <span aria-hidden="true">−</span>' : 'Rozwiń wszystkie <span aria-hidden="true">+</span>';
    expand.disabled = !visible.length;
  };
  const mark = (id) => cats.forEach((a) => (a.dataset.faqCat === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  let frame = 0;
  const highlight = () => {
    frame = 0;
    const visible = groups.filter((g) => !g.hidden);
    const edge = (nav ? nav.getBoundingClientRect().height : 0) + 60;
    let current = visible[0];
    visible.forEach((g) => { if (g.getBoundingClientRect().top <= edge) current = g; });
    mark(current && current.id);
  };
  const run = () => {
    const words = searchText(search.value.trim()).split(/\s+/).filter(Boolean).map((w) => (w.length >= 6 ? w.slice(0, -2) : w));
    let shown = 0;
    groups.forEach((g) => {
      let inGroup = 0;
      g.querySelectorAll('[data-faq-item]').forEach((it) => { it.hidden = !words.every((w) => it.dataset.search.includes(w)); if (!it.hidden) inGroup++; });
      g.hidden = inGroup === 0;
      const n = g.querySelector('[data-faq-group-count]');
      if (n) n.textContent = two(inGroup);
      const cat = cats.find((a) => a.dataset.faqCat === g.id);
      if (cat) cat.hidden = inGroup === 0;
      shown += inGroup;
    });
    if (empty) empty.hidden = shown > 0;
    if (clearBtn) clearBtn.hidden = !search.value;
    if (count) count.textContent = words.length ? `${shown} z ${items.length} pytań` : questions(items.length);
    syncExpand();
    highlight();
  };
  const clear = () => { search.value = ''; run(); search.focus(); };
  search.addEventListener('input', run);
  document.querySelectorAll('[data-faq-clear], [data-faq-reset]').forEach((b) => b.addEventListener('click', clear));
  if (expand) expand.addEventListener('click', () => { const v = items.filter((d) => !d.hidden), open = !v.every((d) => d.open); v.forEach((d) => { d.open = open; }); syncExpand(); });
  items.forEach((d) => d.addEventListener('toggle', syncExpand));
  cats.forEach((a) => a.addEventListener('click', () => mark(a.dataset.faqCat)));
  addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(highlight); }, { passive: true });
  const open = () => { const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el && el.tagName === 'DETAILS') el.open = true; };
  addEventListener('hashchange', open);
  open();
  syncExpand();
})();

// Black pages (home, /cennik): hero photos drift with the scroll, the four steps stack while pinned, and
// "Miesięcznie / Rocznie" swaps the prices. The panel runs the same logic (startMotion in @shopivo/landing).
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const nav = document.querySelector('.hdr');
  // Header menus: one open at a time, closed by a click elsewhere, Escape or choosing a link
  const drops = [...document.querySelectorAll('.v-nav-dropdown, .v-menu-wrap')];
  const closeAll = (keep) => drops.forEach((x) => { if (x !== keep) x.open = false; });
  drops.forEach((x) => {
    x.addEventListener('toggle', () => { if (x.open) closeAll(x); });
    x.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { x.open = false; }));
  });
  document.addEventListener('click', (e) => drops.forEach((x) => { if (!x.contains(e.target)) x.open = false; }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  document.querySelectorAll('.v-mega-menu').forEach((m) => {
    let timer = 0, byHover = false;
    m.addEventListener('pointerenter', () => { if (!fine.matches) return; clearTimeout(timer); timer = setTimeout(() => { if (!m.open) { m.open = true; byHover = true; } }, 90); });
    m.addEventListener('pointerleave', () => { if (!fine.matches) return; clearTimeout(timer); if (byHover) timer = setTimeout(() => { m.open = false; }, 180); });
    m.addEventListener('toggle', () => { if (!m.open) byHover = false; });
    m.querySelector('summary')?.addEventListener('click', (e) => { if (byHover && m.open) { e.preventDefault(); byHover = false; } });
  });
  const navHeight = () => (nav ? nav.getBoundingClientRect().height : 0);

  document.querySelectorAll('[data-billing]').forEach((b) => b.addEventListener('click', () => {
    const period = b.dataset.billing === 'year' ? 'year' : 'month';
    document.querySelectorAll('[data-billing]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('.v-pc-amount, .v-pc-charge').forEach((x) => { x.textContent = x.dataset[period] ?? x.textContent; });
  }));

  const hero = document.querySelector('.v-hero');
  if (hero && !reduce.matches) {
    const photos = [...hero.querySelectorAll('.v-hero-photo')];
    let frame = 0, visible = true;
    const update = () => {
      frame = 0;
      if (!visible) return;
      const scroll = Math.min(scrollY, hero.offsetHeight);
      photos.forEach((el, i) => el.style.setProperty('--shift', `${scroll * ((i % 3) - 1) * 0.045}px`));
    };
    const queue = () => { if (!frame && visible) frame = requestAnimationFrame(update); };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; hero.classList.toggle('v-motion-paused', !visible); if (visible) queue(); }).observe(hero);
    queue();
  }

  const section = document.querySelector('[data-stack]');
  const pin = section?.querySelector('.v-stack-pin');
  if (!section || !pin) return;
  const steps = [...section.querySelectorAll('.v-stack-step')];
  const counter = section.querySelector('.v-stack-current');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => t * t * (3 - 2 * t);
  let frame = 0, active = -1;
  const update = () => {
    frame = 0;
    if (!section.classList.contains('v-is-enhanced')) return;
    const travel = section.offsetHeight - pin.offsetHeight;
    const progress = clamp((navHeight() - section.getBoundingClientRect().top) / Math.max(1, travel), 0, 1);
    const p = progress * (steps.length - 1), index = Math.floor(p), t = ease(clamp((p - index - 0.12) / 0.76, 0, 1));
    const current = Math.min(steps.length - 1, index + (t >= 0.5 ? 1 : 0));
    steps.forEach((el, i) => {
      const card = el.querySelector('.v-stack-card');
      const exit = (card ? card.offsetTop + card.offsetHeight : 0) + 55;
      const dist = i - index - t;
      let y = 0, scale = 1, copy = 0, copyY = 0;
      if (i < index) y = -exit;
      else if (i === index && index < steps.length - 1) { y = -t * exit; copy = 1 - ease(clamp(t * 2, 0, 1)); copyY = -t * 18; }
      else if (i === index) copy = 1;
      else { y = dist * 21; scale = 1 - dist * 0.045; if (i === index + 1) { copy = ease(clamp((t - 0.45) / 0.55, 0, 1)); copyY = (1 - t) * 18; } }
      el.style.setProperty('--y', `${y}px`);
      el.style.setProperty('--scale', String(scale));
      el.style.setProperty('--copy', String(copy));
      el.style.setProperty('--copy-y', `${copyY}px`);
      el.style.setProperty('--z', String(steps.length - i + 1));
      if (active !== current) el.setAttribute('aria-hidden', i === current ? 'false' : 'true');
    });
    if (active !== current) { active = current; if (counter) counter.textContent = String(current + 1).padStart(2, '0'); }
    section.style.setProperty('--progress', String(progress));
  };
  const configure = () => {
    const h = navHeight(), view = Math.max(280, innerHeight - h);
    section.style.setProperty('--stack-nav', `${h}px`);
    section.style.setProperty('--stack-view', `${view}px`);
    section.style.setProperty('--stack-travel', `${view * (steps.length - 1) * 0.86}px`);
    section.classList.toggle('v-is-enhanced', !reduce.matches && view >= 400);
    if (!section.classList.contains('v-is-enhanced')) {
      steps.forEach((el, i) => { el.removeAttribute('aria-hidden'); el.removeAttribute('style'); el.style.setProperty('--i', String(i)); });
      active = -1;
      return;
    }
    update();
  };
  addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', configure, { passive: true });
  reduce.addEventListener?.('change', configure);
  configure();
})();

// Template catalogue (/szablony): search, industry and style filters, sorting and the demo store in a full-screen
// preview (desktop / phone width). The panel runs the same logic (startTemplates in @shopivo/landing).
(() => {
  const grid = document.querySelector('[data-tpl-grid]');
  const filters = document.querySelector('.v-tpl-filters details');
  if (filters && matchMedia('(max-width:900px)').matches) filters.open = false;
  if (grid) {
    const els = [...grid.querySelectorAll('[data-tpl-item]')];
    const search = document.querySelector('[data-tpl-search]');
    const sort = document.querySelector('[data-tpl-sort]');
    const cats = [...document.querySelectorAll('[data-tpl-cat]')];
    const styles = [...document.querySelectorAll('[data-tpl-style]')];
    const count = document.querySelector('[data-tpl-count]');
    const empty = document.querySelector('[data-tpl-empty]');
    const apply = () => {
      const words = searchText(search ? search.value.trim() : '').split(/\s+/).filter(Boolean).map((w) => (w.length >= 6 ? w.slice(0, -2) : w));
      const on = (list) => list.filter((c) => c.checked).map((c) => c.value);
      const c = on(cats), st = on(styles), s = sort ? sort.value : 'featured';
      const order = els.slice().sort((a, b) => s === 'az' || s === 'za'
        ? a.dataset.name.localeCompare(b.dataset.name, 'pl') * (s === 'az' ? 1 : -1)
        : Number(a.dataset.order) - Number(b.dataset.order));
      order.forEach((e) => grid.appendChild(e));
      let n = 0;
      els.forEach((e) => {
        const ok = words.every((w) => e.dataset.search.includes(w)) && (!c.length || e.dataset.cats.split(' ').some((x) => c.includes(x))) && (!st.length || st.includes(e.dataset.style));
        e.hidden = !ok;
        if (ok) n++;
      });
      const all = Number(count.dataset.total);
      count.textContent = `${n} z ${all} ${all === 1 ? 'szablonu' : 'szablonów'}`;
      if (empty) empty.hidden = n > 0;
    };
    if (search) search.addEventListener('input', apply);
    if (sort) sort.addEventListener('change', apply);
    [...cats, ...styles].forEach((c) => c.addEventListener('change', apply));
    document.querySelectorAll('[data-tpl-reset]').forEach((b) => b.addEventListener('click', () => {
      if (search) search.value = '';
      [...cats, ...styles].forEach((c) => (c.checked = false));
      apply();
    }));
    apply();
  }
  const dialog = document.querySelector('[data-tpl-dialog]');
  if (dialog && typeof dialog.showModal === 'function') {
    const frame = dialog.querySelector('[data-tpl-frame]');
    const stage = dialog.querySelector('[data-tpl-stage]');
    const devices = [...dialog.querySelectorAll('[data-tpl-device]')];
    const device = (d) => { stage.classList.toggle('v-mobile', d === 'mobile'); devices.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tplDevice === d))); };
    document.querySelectorAll('[data-tpl-preview]').forEach((a) => a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      dialog.querySelector('[data-tpl-title]').textContent = a.dataset.tplName;
      device('desktop');
      frame.src = a.href;
      dialog.showModal();
    }));
    devices.forEach((b) => b.addEventListener('click', () => device(b.dataset.tplDevice)));
    dialog.querySelector('[data-tpl-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { frame.src = 'about:blank'; });
    // Frames of the demo host refused by the page's Content-Security-Policy: open the demo in a new tab instead
    document.addEventListener('securitypolicyviolation', (e) => {
      if (!dialog.open || !e.effectiveDirective.startsWith('frame') || !frame.src.startsWith(e.blockedURI)) return;
      const url = frame.src;
      dialog.close();
      window.open(url, '_blank', 'noopener');
    });
  }
})();

// Scroll motion on the black pages (nothing is hidden without this script or with reduced motion): blocks rise in with
// a short stagger, the intro sentence lights up word by word and the numbers count up once.
// The panel runs the same logic (startReveal in @shopivo/landing).
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const SEL = '.v-intro .v-eyebrow, .v-more-head, .v-paths>*, .v-help>div, .v-stats>div:first-child, .v-stat-list>article, .v-integration-heading, .v-integration-row, .v-compare>.v-eyebrow, .v-compare>h2, .v-table-scroll, .v-pricing>.v-eyebrow, .v-pricing>h2, .v-plan, .v-plan-note, .v-pricing-more, .v-pc-intro>*, .v-pc-section-title, .v-pc-caption, .v-sf-cta-copy>*, .v-sf-cta-action, .v-sf-column';
  const vh = () => innerHeight || 800;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const items = [...document.querySelectorAll(SEL)].filter((el) => el.getBoundingClientRect().top > vh() * 0.92);
  items.forEach((el) => { el.style.opacity = '0'; });
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      const el = e.target;
      io.unobserve(el);
      el.style.opacity = '';
      el.animate?.([{ opacity: 0, transform: 'translateY(34px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
        { duration: 900, delay: i * 90, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
  const nums = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
    const el = e.target, m = /^(\d+)(.*)$/s.exec(el.textContent.trim());
    nums.unobserve(el);
    if (!m || +m[1] === 0) return;
    const n = +m[1], pad = m[1].length, rest = m[2], start = performance.now();
    const tick = (now) => {
      const t = clamp((now - start) / 1500);
      el.textContent = String(Math.round(n * ease(t))).padStart(pad, '0') + rest;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  document.querySelectorAll('.v-stat-list strong').forEach((el) => nums.observe(el));
  const intro = document.querySelector('.v-intro h2');
  const words = [];
  if (intro && intro.children.length === 0) {
    const text = intro.textContent;
    intro.textContent = '';
    text.split(/(\s+)/).forEach((w) => {
      if (!w.trim()) { intro.append(w); return; }
      const span = document.createElement('span');
      span.textContent = w;
      span.style.transition = 'opacity .35s';
      intro.append(span);
      words.push(span);
    });
  }
  let frame = 0;
  const update = () => {
    frame = 0;
    if (intro && words.length) {
      const r = intro.getBoundingClientRect();
      const lit = Math.round(clamp((vh() * 0.8 - r.top) / (r.height + vh() * 0.3)) * words.length);
      words.forEach((w, i) => { w.style.opacity = i < lit ? '1' : '0.22'; });
    }
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue, { passive: true });
  update();
})();

(() => {
  const input = document.querySelector('[data-service-search]');
  if (!input) return;
  const empty = document.querySelector('[data-service-empty]');
  const status = document.querySelector('[data-service-count]');
  const sections = [...document.querySelectorAll('.service-section')];
  const apply = () => {
    const words = searchText(input.value).trim().split(/\s+/);
    let total = 0;
    for (const section of sections) {
      let n = 0;
      for (const card of section.querySelectorAll('[data-service]')) {
        card.hidden = !words.every(w => card.dataset.service.includes(w));
        if (!card.hidden) n++;
      }
      total += n;
      section.hidden = !n;
      const link = document.querySelector('.services-layout nav a[href="#' + section.id + '"]');
      link.hidden = !n;
      link.querySelector('span').textContent = n;
    }
    empty.hidden = total > 0;
    status.textContent = input.value.trim() ? 'Liczba wyników: ' + total : '';
  };
  input.addEventListener('input', apply);
  empty.querySelector('button').addEventListener('click', () => {
    input.value = '';
    apply();
    input.focus();
  });
  apply();
})();

(() => {
  const example = document.querySelector('[data-variant-example]');
  if (!example) return;
  const stock = [[8, 0, 3], [2, 6, 5]];
  const update = () => {
    const data = new FormData(example);
    const color = Number(data.get('color'));
    const quantity = stock[color][Number(data.get('size'))];
    example.classList.toggle('orange', color === 1);
    example.querySelector('output').value = quantity ? 'W magazynie: ' + quantity + ' szt.' : 'Ten wariant jest wyprzedany';
  };
  example.addEventListener('change', update);
  update();
  example.hidden = false;
})();

(() => {
  const guide = document.querySelector('.guide');
  if (!guide) return;
  const dialog = guide.querySelector('dialog');
  if (dialog && typeof dialog.showModal === 'function') {
    const zoom = dialog.querySelector('[data-guide-zoom]');
    function setZoom(large) {
      dialog.classList.toggle('is-zoomed', large);
      zoom.textContent = large ? 'Dopasuj' : 'Powiększ';
      dialog.scrollTo(0, 0);
    }
    zoom.addEventListener('click', () => setZoom(!dialog.classList.contains('is-zoomed')));
    guide.querySelectorAll('.guide-shot').forEach(link => link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      const image = dialog.querySelector('img');
      image.src = link.href;
      image.alt = link.querySelector('img').alt;
      dialog.querySelector('a').href = link.href;
      dialog.showModal();
      setZoom(false);
    }));
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }
  const problem = guide.querySelector('#problemy');
  function openHelp() {
    if (location.hash === '#problemy') problem.open = true;
  }
  openHelp();
  window.addEventListener('hashchange', openHelp);
  const links = [...guide.querySelectorAll('nav a')];
  const index = guide.querySelector('[data-guide-index]');
  const mobile = matchMedia('(max-width:900px)');
  const syncIndex = () => { index.open = !mobile.matches; };
  syncIndex();
  mobile.addEventListener('change', syncIndex);
  index.addEventListener('click', event => {
    if (mobile.matches && event.target.closest('a')) index.open = false;
  });
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  links[links.length - 1].addEventListener('click', () => { problem.open = true; });
  let active;
  function highlight() {
    const current = sections.filter(section => section.getBoundingClientRect().top <= 155).length - 1;
    if (current === active) return;
    if (links[active]) links[active].removeAttribute('aria-current');
    if (links[current]) links[current].setAttribute('aria-current', 'step');
    active = current;
  }
  window.addEventListener('scroll', highlight, { passive: true });
  highlight();
})();

// Help centre. Plain links and the GET form also work without JavaScript.
(() => {
  const centre = document.querySelector('.hc');
  if (!centre) return;
  const form = centre.querySelector('.hc-search');
  const input = form.querySelector('input');
  const menu = form.querySelector('.hc-suggest');
  const normalize = value => value.toLocaleLowerCase('pl').replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const hints = Array.from(menu.querySelectorAll('a'), a => [a, normalize(a.textContent)]);
  function suggest() {
    const words = normalize(input.value).trim().replace(/in[ -]post/g,'inpost').split(/\s+/)
      .filter(word => word.length > 1 && !['jak','czy','do','na','sie','nie','gdzie'].includes(word))
      .map(word => word.length > 5 ? word.slice(0,-2) : word);
    let count = 0;
    for (const [a, text] of hints) {
      a.hidden = !words.length || count >= 5 || !words.every(w => text.includes(w));
      if (!a.hidden) count++;
    }
    menu.hidden = count === 0;
  }
  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  form.addEventListener('focusout', e => { if (!form.contains(e.relatedTarget)) menu.hidden = true; });
  form.addEventListener('keydown', e => {
    if (menu.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      input.focus();
      menu.hidden = true;
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [input, ...menu.querySelectorAll('a:not([hidden]),button')];
      const next = items.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
      items[(next + items.length) % items.length].focus();
    }
  });

  const list = centre.querySelector('.hc-check');
  if (list) {
    const boxes = [...list.querySelectorAll('input')];
    const note = list.querySelector('small');
    const key = 'sklepo.help.start.v1';
    function update() {
      const done = boxes.filter(box => box.checked).map(box => box.value);
      list.querySelector('progress').value = done.length;
      list.querySelector('output').textContent = done.length + ' z ' + boxes.length;
      return done;
    }
    const unavailable = () => { note.textContent = 'Postęp jest widoczny do zamknięcia tej strony.'; };
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      boxes.forEach(box => { box.checked = Array.isArray(saved) && saved.includes(box.value); });
    } catch { unavailable(); }
    update();
    list.querySelectorAll('[hidden]').forEach(el => { el.hidden = false; });
    list.addEventListener('change', () => {
      const done = update();
      try { localStorage.setItem(key, JSON.stringify(done)); } catch { unavailable(); }
    });
  }

  const actions = centre.querySelector('.hc-actions');
  if (actions) {
    actions.hidden = false;
    actions.querySelector('[data-hc-print]').onclick = () => window.print();
    actions.querySelector('[data-hc-copy]').onclick = async () => {
      const status = actions.querySelector('[role=status]');
      const url = location.origin + location.pathname;
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = 'Link skopiowany';
      } catch { status.textContent = url; }
    };
  }
})();

// Illustrations follow the selected step on narrow screens, staying alongside the steps on desktop.
(() => {
  const calculator = document.querySelector('[data-math]');
  if (!calculator) return;
  const [a,b] = calculator.querySelectorAll('input');
  const result = calculator.querySelector('output');
  const money = new Intl.NumberFormat('pl-PL',{style:'currency',currency:'PLN'});
  const show = cents => money.format(cents/100);
  function compute() {
    if (!a.validity.valid || !b.validity.valid) {
      result.replaceChildren('Sprawdź zakres i dokładność obu wartości.');
      return;
    }
    const cents = Math.round(a.valueAsNumber*100);
    const value = b.valueAsNumber;
    result.replaceChildren();
    const line = (cls, text) => { const el = document.createElement('span'); el.className = cls; el.textContent = text; result.append(el); };
    if (calculator.dataset.math === 'delivery') {
      const remaining = Math.round(value*100)-cents;
      line('now', show(Math.max(remaining, 0)));
      line('save', remaining>0 ? 'Tyle brakuje do darmowej dostawy' : 'Próg osiągnięty, dostawa za 0 zł');
    } else if (calculator.dataset.math === 'discount') {
      const saving = Math.round(cents*Math.round(value*100)/10000);
      if (saving > 0) line('was', show(cents));
      line('now', show(cents-saving));
      line('save', saving > 0 ? 'Klient oszczędza '+show(saving) : 'Bez rabatu');
    } else {
      line('now', show(Math.round(cents/value)));
      line('save', 'Średnia wartość zamówienia');
    }
  }
  calculator.hidden = false;
  calculator.addEventListener('input',compute);
  compute();
})();

(() => {
  const sheet = document.querySelector('.n-sheet');
  if (sheet) {
    const fields = [...sheet.querySelectorAll('input')];
    const out = sheet.querySelector('output');
    const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
    const calculate = () => {
      if (!fields.every(f => f.validity.valid)) {
        out.textContent = 'Sprawdź kwoty i liczbę zamówień. Prowizja może wynosić od 0 do 100%.';
        return;
      }
      const [count, average, fixed, fee, marketplace] = fields.map(f => f.valueAsNumber);
      const volume = count * Math.round(average * 100);
      const commission = rate => Math.round(volume * Math.round(rate * 100) / 10000);
      const shop = Math.round(fixed * 100) + commission(fee);
      const other = commission(marketplace);
      out.textContent = `Własny sklep · ${currency.format(shop / 100)}\nMarketplace · ${currency.format(other / 100)}\n` +
        (shop === other ? 'Koszty są równe.' : `${shop < other ? 'Własny sklep' : 'Marketplace'} kosztuje o ${currency.format(Math.abs(shop - other) / 100)} mniej.`);
    };
    sheet.addEventListener('input', calculate);
    calculate();
  }

  const shirt = document.querySelector('.n-shirt');
  if (shirt) {
    const img = shirt.querySelector('img');
    const update = () => {
      const [color, size] = [...shirt.querySelectorAll('input:checked')].map(el => Number(el.value));
      const stock = [[4, 2, 0], [1, 0, 5]][color][size];
      img.src = '/_sklepo/niche/' + (color ? 'kobalt' : 'czerwien') + '.webp';
      img.alt = color ? 'Kobaltowa koszula na wieszaku' : 'Czerwona koszula na wieszaku';
      shirt.querySelector('output').textContent = `${color ? 'Kobalt' : 'Czerwień'} · ${['S','M','L'][size]} · ` +
        (stock ? `Dostępne sztuki · ${stock}` : 'Wyprzedane');
    };
    shirt.addEventListener('change', update);
    update();
  }

  const phone = document.querySelector('.n-display');
  if (phone) {
    const steps = [...phone.querySelector('[aria-live]').children];
    const next = phone.querySelector('button');
    let index = 0;
    next.addEventListener('click', () => {
      index = (index + 1) % steps.length;
      steps.forEach((s,i) => { s.hidden = i !== index; });
      next.textContent = ['Zobacz torbę', 'Dodaj do koszyka', 'Symuluj płatność', 'Pokaż jeszcze raz'][index];
    });
  }
})();

// Header over the home page photo: transparent at the top, solid black once the page scrolls (otherwise the menu would
// sit on top of the content below and become unreadable).
{
  const header = document.querySelector('.v-site-nav');
  if (header && header.nextElementSibling?.classList.contains('studio')) {
    const update = () => header.classList.toggle('v-solid', window.scrollY > 24);
    window.addEventListener('scroll', update, { passive: true });
    update();
  }
}
