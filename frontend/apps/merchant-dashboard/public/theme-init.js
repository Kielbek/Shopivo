// Applies the saved light/dark choice before the panel renders, so a dark panel never flashes white.
// Kept as a file because the panel's Content-Security-Policy allows no inline scripts. Logic mirrors ThemePreference.
(function () {
  var choice = 'system';
  try { choice = localStorage.getItem('sv-theme') || 'system'; } catch (e) { /* storage blocked: follow the system */ }
  var dark = choice === 'dark' || (choice === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
