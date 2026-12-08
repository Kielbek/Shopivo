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
    captcha: 'Potwierdź, że nie jesteś robotem.',
    sending: 'Wysyłamy wiadomość…',
    sent: 'Dziękujemy! Wiadomość dotarła do nas — odpowiemy na podany adres e-mail.',
    limited: 'Wysłano już kilka wiadomości. Spróbuj ponownie za jakiś czas.',
    failed: 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.',
  };
  const status = form.querySelector('.status');
  const button = form.querySelector('button[type=submit]');
  const say = (text, kind) => { status.textContent = text; status.className = 'status' + (kind ? ' ' + kind : ''); };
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
  // "Zapytaj o ofertę" and the like pick the form's topic without reloading the page.
  document.querySelectorAll('a[data-topic]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    form.elements.topic.value = a.dataset.topic;
    history.replaceState(null, '', '/kontakt?temat=' + a.dataset.topic + '#formularz');
    form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    form.elements.name.focus({ preventScroll: true });
  }));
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
    if (captcha.box && !captcha.token) return say(TEXT.captcha, 'err');
    button.disabled = true;
    say(TEXT.sending);
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'shopivo' };
    if (captcha.token) headers['X-Captcha-Token'] = captcha.token;
    fetch('/api/v1/contact', { method: 'POST', headers, credentials: 'same-origin',
      body: JSON.stringify({ name: f.name.value, email: f.email.value, topic: f.topic.value, message: f.message.value, website: f.website.value }) })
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

// Blog: search within the listed articles; "Kopiuj link" on an article.
(() => {
  const search = document.querySelector('[data-blog-search]');
  if (search) {
    // Searches every page of the list; an empty search brings back the current page and its pager.
    const list = document.querySelector('.posts');
    const posts = [...document.querySelectorAll('.posts .post')];
    const empty = document.querySelector('[data-blog-empty]');
    const pager = document.querySelector('[data-blog-pager]');
    const current = list && list.dataset.currentPage;
    search.addEventListener('input', () => {
      const q = search.value.toLocaleLowerCase('pl').trim();
      let shown = 0;
      posts.forEach((p) => {
        p.hidden = q ? !p.dataset.search.includes(q) : !!current && !!p.dataset.page && p.dataset.page !== current;
        if (q && !p.hidden) shown++;
      });
      if (empty) empty.hidden = !q || shown > 0;
      if (pager) pager.hidden = !!q;
    });
  }
  const copy = document.querySelector('[data-copy-link]');
  if (copy && navigator.clipboard) {
    copy.addEventListener('click', () => navigator.clipboard.writeText(location.href.split('#')[0])
      .then(() => { copy.textContent = 'Skopiowano'; setTimeout(() => { copy.innerHTML = 'Kopiuj link <span aria-hidden="true">↗</span>'; }, 2000); }));
  } else if (copy) {
    copy.hidden = true;
  }
})();

// Article (/blog/…): reading progress under the header and in the table of contents, and the contents link of the
// section being read (kept in view in a long list). The panel runs the same logic (trackReading in @shopivo/landing).
(() => {
  const prose = document.querySelector('.article .prose');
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

// Help centre (/faq): the search hides questions (and whole topics) that do not match. The panel runs the same logic
// (filterFaq in @shopivo/landing).
(() => {
  const search = document.querySelector('[data-faq-search]');
  if (!search) return;
  const groups = [...document.querySelectorAll('[data-faq-group]')];
  const topics = document.querySelector('[data-faq-topics]');
  const empty = document.querySelector('[data-faq-empty]');
  const count = document.querySelector('[data-faq-count]');
  const word = (n) => (n === 1 ? 'odpowiedź' : 'odpowiedzi');
  search.addEventListener('input', () => {
    const q = search.value.toLocaleLowerCase('pl').trim();
    let shown = 0;
    groups.forEach((g) => {
      let inGroup = 0;
      g.querySelectorAll('[data-faq-item]').forEach((it) => { it.hidden = !!q && !it.dataset.search.includes(q); if (!it.hidden) inGroup++; });
      g.hidden = inGroup === 0;
      shown += inGroup;
    });
    if (topics) topics.hidden = !!q;
    if (empty) empty.hidden = shown > 0;
    if (count) count.textContent = q ? `Znalezione: ${shown} ${word(shown)}` : count.dataset.all;
  });
  // A link to one question (/faq#…) opens it.
  const open = () => { const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el && el.tagName === 'DETAILS') el.open = true; };
  addEventListener('hashchange', open);
  open();
})();

// Black pages (home, /cennik): hero photos drift with the scroll, the four steps stack while pinned, and
// "Miesięcznie / Rocznie" swaps the prices. The panel runs the same logic (startMotion in @shopivo/landing).
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const nav = document.querySelector('.hdr');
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
