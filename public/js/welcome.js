// The first screen anyone sees: simple rules and the privacy note. Loads before the game so it works at once.
(() => {
  const VERSION = '3', box = document.getElementById('welcome'), form = box.querySelector('form');
  const read = () => { try { return localStorage.getItem('ll-ok'); } catch { return null; } };
  // Opens the full text over whatever is on screen. If it can't, goes to the page itself.
  let page; const text = () => page ??= fetch('privacy.html').then(r => { if (!r.ok) throw 0; return r.text(); }).catch(e => { page = null; throw e; });
  window.legal = async part => {
    try {
      const doc = new DOMParser().parseFromString(await text(), 'text/html'), d = document.createElement('dialog'), close = Object.assign(document.createElement('button'), { className: 'go', textContent: 'Close', onclick: () => d.close() });
      d.className = 'legaltext'; d.append(doc.getElementById(part), close); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); d.scrollTop = 0;
    } catch { location.href = 'privacy.html#' + part; }
  };
  for (const b of form.querySelectorAll('[data-l]')) b.onclick = () => window.legal(b.dataset.l);
  window.welcome = new Promise(done => {
    if (read() === VERSION) return done();
    box.hidden = false; text().catch(() => {});
    form.onsubmit = e => { e.preventDefault(); try { localStorage.setItem('ll-ok', VERSION); } catch { /* private mode: we'll ask again next time */ } box.hidden = true; done(); };
  });
})();
