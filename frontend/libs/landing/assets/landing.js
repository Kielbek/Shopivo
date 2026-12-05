// Closes the phone menu after a link in it is chosen (the menu itself works without scripts).
document.querySelectorAll('.menulinks a').forEach((a) => a.addEventListener('click', () => a.closest('details')?.removeAttribute('open')));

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
    const posts = [...document.querySelectorAll('.posts .post')];
    const empty = document.querySelector('[data-blog-empty]');
    search.addEventListener('input', () => {
      const q = search.value.toLocaleLowerCase('pl').trim();
      let shown = 0;
      posts.forEach((p) => { p.hidden = !!q && !p.dataset.search.includes(q); if (!p.hidden) shown++; });
      if (empty) empty.hidden = shown > 0;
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
