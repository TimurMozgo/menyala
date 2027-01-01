import { useEffect, useState } from 'react';
import { num } from './data';
import { decideOut, getOuts, Out, OUT_STATUS, OUT_TONE } from './server';

const read = () => { try { return sessionStorage.getItem('menyala-key') ?? ''; } catch { return ''; } };
const text = (e: unknown) => (e instanceof Error ? e.message : 'Не получилось.');

/** Раздел админки: кому отправить выигранные звёзды. */
export function Payouts() {
  const [list, setList] = useState<Out[]>();
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void getOuts(read()).then(setList, (e) => setMsg(text(e))); }, []);
  const decide = (o: Out, d: 'done' | 'reject') => {
    // Первое нажатие взводит кнопку, второе подтверждает.
    if (sure !== o.id + d) return setSure(o.id + d);
    setSure(''); setBusy(true); setMsg('');
    void decideOut(read(), o.id, d).then(setList, (e) => setMsg(text(e))).finally(() => setBusy(false));
  };
  if (!list) return <p className={msg ? 'warn' : 'dim'} role="status">{msg || 'Загружаю…'}</p>;
  return (<>
    {msg && <p className="note" role="status">{msg}</p>}
    {list.map((o) => <section key={o.id} className="pl">
      <div className="row"><b>№{o.no} · {num(o.stars)} ★</b><span className={`pl ${OUT_TONE[o.status]}`}>{OUT_STATUS[o.status]}</span></div>
      <div className="row"><span className="dim">Отправить на</span><b>@{o.username}</b></div>
      <div className="dim sm">{o.who}, {new Date(o.created).toLocaleString('ru-RU')}</div>
      {o.status === 'wait' && <>
        <a className="ghost mini" href="https://fragment.com/stars/buy" target="_blank" rel="noopener noreferrer">Открыть Fragment</a>
        <button className="gold mini" disabled={busy} onClick={() => decide(o, 'done')}>{sure === o.id + 'done' ? 'Точно? Нажмите ещё раз' : 'Звёзды отправил'}</button>
        <button className="ghost mini" disabled={busy} onClick={() => decide(o, 'reject')}>{sure === o.id + 'reject' ? 'Точно? Звёзды вернутся клиенту' : 'Отклонить'}</button>
      </>}
    </section>)}
    {!list.length && <p className="dim">Заявок на вывод пока нет.</p>}
  </>);
}
