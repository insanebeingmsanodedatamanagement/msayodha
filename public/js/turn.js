// Shows the game sideways on a phone that's held upright and can't turn the screen for us: rotation lock is on, an iPhone,
// or the browser inside another app. The page is turned with CSS, so the player just turns the phone.
// Turned, the page's left edge is the top of the phone, and its top edge is the phone's right side.
let sheet = null; const root = document.documentElement;
export const turned = () => root.classList.contains('turned');

// The page's own width and height, and where things are in it, whichever way up it's drawn.
export const wide = () => turned() ? innerHeight : innerWidth, high = () => turned() ? innerWidth : innerHeight;
export const spot = e => turned() ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
export function rect(el) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!turned()) return r;
  return { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width };
}

// The same style sheet for a page on its side: every rule about the screen's width is now about its height, and the other way round.
export function sideways(css) {
  const swap = { width: 'height', height: 'width' }, other = { min: 'max', max: 'min' }, edge = { left: 'top', top: 'right', right: 'bottom', bottom: 'left' };
  return css.replace(/@media[^{]*/g, q => q.replace(/(min|max)-(width|height)/g, (_, m, d) => `${m}-${swap[d]}`).replace(/(min|max)-aspect-ratio:1\/1/g, (_, m) => `${other[m]}-aspect-ratio:1/1`))
    .replace(/([\d.])(vw|vh)\b/g, (_, n, u) => n + (u === 'vw' ? 'vh' : 'vw')).replace(/safe-area-inset-(left|top|right|bottom)/g, (_, e) => `safe-area-inset-${edge[e]}`) + `
html.turned body{position:fixed;left:0;top:0;width:100vh;width:100dvh;height:100vw;transform-origin:0 0;transform:translateX(100vw) rotate(90deg)}
html.turned dialog{inset:auto;left:50%;top:50%;margin:0;max-width:94vh;transform:translate(-50%,-50%) rotate(90deg)}`;
}
// Fetched ahead of time, so turning is instant and works with no internet.
let text = null; export const ready = () => text ??= fetch('style.css').then(r => { if (!r.ok) throw 0; return r.text(); }).then(sideways).catch(e => { text = null; throw e; });
let want = false;
export async function turn(on) {
  want = on; if (on === turned()) return;
  if (on && !sheet) { let css; try { css = await ready(); } catch { return; } if (!sheet) { sheet = document.createElement('style'); sheet.textContent = css; document.head.append(sheet); } if (want !== on) { sheet.disabled = true; return; } }
  if (sheet) sheet.disabled = !on; document.querySelector('link[rel=stylesheet]').disabled = on; root.classList.toggle('turned', on); dispatchEvent(new Event('resize'));
}
