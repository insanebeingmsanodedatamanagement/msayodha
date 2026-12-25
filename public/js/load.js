// The loading pictures: one fighter at a time, in one of the arenas, cut in with a slash while the game loads. Starts at a random one.
// Everything that moves here is CSS on its own layer, so it stays smooth while the game is busy behind it.
(() => {
  const box = document.querySelector('#load'), who = box.querySelector('.who');
  const ART = [['doll', 'Gudiya', '#ff3040'], ['volt', 'Vajra', '#58c7ff'], ['baba', 'Baba', '#8ea6ff'], ['ember', 'Jwala', '#ff6b2c'], ['hex', 'Mayavi', '#ff4fae'], ['ronin', 'Ranveer', '#ff4055'], ['shade', 'Saaya', '#a56bff'], ['titan', 'Parvat', '#3ddc97'], ['frost', 'Himani', '#a8e4ff'], ['reaver', 'Kaal', '#d3e83a'], ['msa', 'MSA', '#ffc23a']];
  const sparks = document.createElement('s'); sparks.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 22; i++) { const b = document.createElement('b'), r = Math.random; b.style.cssText = `left:${r() * 100}%;--d:${(5 + r() * 6).toFixed(1)}s;--w:-${(r() * 11).toFixed(1)}s;--x:${(r() * 160 - 40) | 0}px;--z:${(2 + r() * 4).toFixed(1)}px`; sparks.append(b); }
  box.querySelector('i').after(sparks);
  let n = Math.random() * ART.length | 0;
  const show = () => {
    const [art, a, ca] = ART[n++ % ART.length], old = box.querySelector('i:last-of-type'), src = `/art/${art}-${matchMedia('(max-aspect-ratio:1/1)').matches ? 'tall' : 'wide'}.webp`, img = new Image();
    img.src = src;
    img.decode().then(() => {
      if (!box.isConnected || box.classList.contains('done')) return;
      const el = document.createElement('i'), pic = document.createElement('u'); pic.style.setProperty('--wide', `url(/art/${art}-wide.webp)`); pic.style.setProperty('--tall', `url(/art/${art}-tall.webp)`); el.append(pic);
      box.style.setProperty('--c', ca); box.style.setProperty('--c2', ca);
      old.after(el); setTimeout(() => old.remove(), 900);
      const s = document.createElement('span'); s.textContent = a; s.style.color = ca; who.replaceChildren(s);
      // The next picture is fetched early, so the cut never waits.
      new Image().src = src.replace(art, ART[n % ART.length][0]);
    }).catch(() => {});
  };
  show(); const t = setInterval(() => box.isConnected && !box.classList.contains('done') ? show() : clearInterval(t), 4200);
})();
