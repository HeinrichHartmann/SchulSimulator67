// Small imgui-style tuning panel. Open with F2 (or the ` / ^ key), or start with ?dev in the URL.
// Values are in ticks (1 tick = 1/60 s) per tile: fewer ticks = faster.
import { chaseConfig } from './chase';
import { controls } from './controls';

const TICK_MS = 1000 / 60;
const STORE = 'schulsim.dev';

export function initDevMenu() {
  const vars = [
    { id: 'game', label: 'Spiel: Ticks pro Feld', get: () => controls.stepMs, set: (ms: number) => { controls.stepMs = ms; } },
    { id: 'chase', label: 'Jagd: Ticks pro Feld', get: () => chaseConfig().schrittMs, set: (ms: number) => { chaseConfig().schrittMs = ms; } },
  ].map((v) => ({ ...v, initial: v.get() }));
  // changed values survive a reload, but only in this browser tab
  const saved: Record<string, number> = JSON.parse(sessionStorage.getItem(STORE) ?? '{}');

  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;top:8px;right:8px;z-index:10;width:220px;padding:8px 10px;background:#15161eee;color:#dde;border:1px solid #4a6fb5;border-radius:4px;font:12px monospace;touch-action:manipulation';
  panel.hidden = !new URLSearchParams(location.search).has('dev');
  panel.innerHTML = '<b>Dev-Menü</b>';

  const rows = vars.map((v) => {
    if (saved[v.id]) v.set(saved[v.id] * TICK_MS);
    const row = document.createElement('label');
    row.style.cssText = 'display:block;margin-top:8px';
    const text = document.createElement('span');
    const slider = Object.assign(document.createElement('input'), { type: 'range', min: '4', max: '60', step: '1' });
    slider.style.width = '100%';
    const show = () => {
      const ticks = Math.round(v.get() / TICK_MS);
      slider.value = String(ticks);
      text.textContent = `${v.label}: ${ticks}`;
    };
    slider.oninput = () => {
      v.set(Number(slider.value) * TICK_MS);
      saved[v.id] = Number(slider.value);
      sessionStorage.setItem(STORE, JSON.stringify(saved));
      show();
    };
    slider.onchange = () => slider.blur(); // give the arrow keys back to the game
    row.append(text, slider);
    panel.append(row);
    show();
    return { v, show };
  });

  const reset = document.createElement('button');
  reset.textContent = 'Zurücksetzen';
  reset.style.cssText = 'margin-top:8px;font:12px monospace';
  reset.onclick = () => {
    sessionStorage.removeItem(STORE);
    for (const k of Object.keys(saved)) delete saved[k];
    for (const { v, show } of rows) { v.set(v.initial); show(); }
    reset.blur();
  };
  panel.append(reset);
  document.body.append(panel);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F2' || e.code === 'Backquote') panel.hidden = !panel.hidden;
  });
}
