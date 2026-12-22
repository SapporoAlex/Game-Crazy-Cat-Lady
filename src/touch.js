// Touch controls for phones and tablets: a floating joystick on the left half of the screen,
// drag anywhere on the right to look, and on-screen buttons for the mouse button and the keys.
// Turned on for touch-first devices, or the first time anyone touches the screen.

export const stick = { x: 0, y: 0, run: false };   // x: strafe right, y: forward; run when pushed to the edge

/**
 * api: {
 *   canvas, isPlaying(), isBlocked() (panel/map/pause), isMap(),
 *   look(dx, dy), useDown(), useUp(), interact(), interactHold(), lift(), map(), pause(), mapTap(x, y), onEnable()
 * }
 */
export function initTouch(api) {
  let on = false;
  const ui = document.createElement('div');
  ui.id = 'touch';
  ui.className = 'hidden';
  ui.innerHTML = `
    <div id="t-stick"><div id="t-knob"></div></div>
    <div id="t-top"><button id="t-map" aria-label="Map">🗺️</button><button id="t-pause" aria-label="Pause">⏸</button></div>
    <div id="t-btns">
      <button id="t-lift" class="tb small" aria-label="Pick up or put down a cat">🐱<span>Lift</span></button>
      <button id="t-act" class="tb small" aria-label="Interact">👆<span>Interact</span></button>
      <button id="t-use" class="tb" aria-label="Use tool">✋<span>Use</span></button>
    </div>`;
  document.body.appendChild(ui);
  const $ = (id) => document.getElementById(id);
  const base = $('t-stick'), knob = $('t-knob');
  const R = 56;   // joystick radius in px

  function enable() {
    if (on) return;
    on = true;
    document.body.classList.add('touch');
    api.onEnable?.();
  }
  const coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
  if (coarse) enable();
  addEventListener('touchstart', enable, { once: true, passive: true });

  // ---- left: move (floating stick) · right: look
  let moveId = null, lookId = null, mx0 = 0, my0 = 0, lx = 0, ly = 0, tapX = 0, tapY = 0, tapT = 0;
  const cv = api.canvas;
  cv.addEventListener('touchstart', (e) => {
    if (!api.isPlaying()) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (api.isMap()) { tapX = t.clientX; tapY = t.clientY; tapT = performance.now(); continue; }
      if (api.isBlocked()) continue;
      if (t.clientX < innerWidth * 0.42 && moveId === null) {
        moveId = t.identifier; mx0 = t.clientX; my0 = t.clientY;
        base.style.left = mx0 + 'px'; base.style.top = my0 + 'px';
        base.classList.add('on'); knob.style.transform = 'translate(-50%,-50%)';
      } else if (lookId === null) {
        lookId = t.identifier; lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: false });
  cv.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        let dx = t.clientX - mx0, dy = t.clientY - my0;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        const m = Math.min(1, d / R);
        stick.x = m < 0.15 ? 0 : dx / R; stick.y = m < 0.15 ? 0 : -dy / R;
        stick.run = d > R * 1.6;
      } else if (t.identifier === lookId) {
        api.look(t.clientX - lx, t.clientY - ly);
        lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; stick.x = stick.y = 0; stick.run = false; base.classList.remove('on'); }
      if (t.identifier === lookId) lookId = null;
      if (api.isMap() && performance.now() - tapT < 400 && Math.hypot(t.clientX - tapX, t.clientY - tapY) < 20) api.mapTap(t.clientX, t.clientY);
    }
  };
  cv.addEventListener('touchend', end);
  cv.addEventListener('touchcancel', end);

  // ---- buttons (pointer events so they also work with a stylus or mouse)
  const hold = (el, down, up) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} el.classList.add('down'); down(); });
    const rel = () => { if (!el.classList.contains('down')) return; el.classList.remove('down'); up?.(); };
    el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('lostpointercapture', rel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  hold($('t-use'), () => api.useDown(), () => api.useUp());
  // Interact: tap = E; hold for half a second = the "R" action (take a photo out of a frame)
  let actT = 0, actTimer = 0;
  hold($('t-act'), () => { actT = performance.now(); actTimer = setTimeout(() => { actT = 0; api.interactHold(); }, 550); },
    () => { clearTimeout(actTimer); if (actT) api.interact(); actT = 0; });
  hold($('t-lift'), () => api.lift());
  hold($('t-map'), () => api.map());
  hold($('t-pause'), () => api.pause());

  return {
    get on() { return on; },
    show(v) { ui.classList.toggle('hidden', !v || !on); if (!v) { moveId = lookId = null; stick.x = stick.y = 0; base.classList.remove('on'); } },
  };
}

/** turn keyboard/mouse wording in on-screen hints into touch wording */
export function touchText(s) {
  return s
    .replace(/Hold click/g, 'Hold ✋').replace(/hold click/g, 'hold ✋')
    .replace(/Click/g, 'Tap ✋').replace(/\bclick\b/g, 'tap ✋')
    .replace(/\b[Pp]ress E\b/g, 'tap 👆')
    .replace(/\[E\]/g, '👆').replace(/\[Space\]/g, '⤴️').replace(/ · \[C\] play as them/, '').replace(/\[Q\]/g, '🐱').replace(/\[R\]/g, 'hold 👆')
    .replace(/Press M to return\./, 'Tap 🗺️ to return.')
    .replace(/ \(6\)/, '');
}
