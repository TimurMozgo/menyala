import win from './sfx/win.mp3';

/** Звук открытия идёт из ролика; здесь отклик и колокольчики выигрыша. */
let muted = false;
try { muted = localStorage.getItem('menyala-muted') === '1'; } catch { /* приватный режим */ }
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { localStorage.setItem('menyala-muted', v ? '1' : '0'); } catch { /* не критично */ } }
export function playWin() { if (!muted) void new Audio(win).play().catch(() => {}); }

type Feel = 'tick' | 'tap' | 'boom' | 'win';
export function feel(k: Feel) {
  const tg = (window as any).Telegram?.WebApp;
  const h = tg?.initData ? tg.HapticFeedback : undefined;
  if (h) {
    if (k === 'win') h.notificationOccurred('success');
    else h.impactOccurred(k === 'boom' ? 'heavy' : k === 'tap' ? 'medium' : 'light');
  } else if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(k === 'boom' ? 90 : k === 'win' ? [30, 40, 60] : 8);
}
