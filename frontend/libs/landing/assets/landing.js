// Closes the phone menu after a link in it is chosen (the menu itself works without scripts).
document.querySelectorAll('.menulinks a').forEach((a) => a.addEventListener('click', () => a.closest('details')?.removeAttribute('open')));
