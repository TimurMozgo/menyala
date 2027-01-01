import { useState } from 'react';
import { username } from './check';
import { num } from './data';
import { Out, OUT_STATUS, OUT_TONE, Purse, withdrawStars } from './server';

/** Вывод выигранных звёзд: клиент пишет, кому отправить, дальше решает админ. */
export function Withdraw({ stars, min, outs, done }: { stars: number; min: number; outs: Out[]; done(w: Purse): void }) {
  const me: string = (window as any).Telegram?.WebApp?.initDataUnsafe?.user?.username ?? '';
  const [to, setTo] = useState(me ? `@${me}` : '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const whole = Math.floor(stars), from = Math.max(50, min);
  const send = () => {
    setBusy(true); setNote('');
    void withdrawStars(to.replace(/^@/, '')).then((w) => { done(w); setNote('Заявка принята. Отправим звёзды и напишем в боте.'); },
      (e) => setNote(e instanceof Error ? e.message : 'Не получилось.')).finally(() => setBusy(false));
  };
  return (<>
    {whole >= from ? <>
      <label className="pl field"><small>Кому отправить</small><input value={to} placeholder="@username" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setTo(e.target.value.replace(/[^@a-z0-9_]/gi, '').slice(0, 33))} /></label>
      <button className="gold" disabled={busy || !username(to)} onClick={send}>{busy ? 'Отправляю заявку…' : `Вывести ${num(whole)} ★`}</button>
    </> : <button className="ghost" disabled>До вывода ещё {num(from - whole)} ★</button>}
    {note && <p className="note" role="status">{note}</p>}
    {outs.map((o) => <div key={o.id} className="pl row"><span>{num(o.stars)} ★ → @{o.username}</span><span className={`pl ${OUT_TONE[o.status]}`}>{OUT_STATUS[o.status]}</span></div>)}
  </>);
}
