import { useEffect, useState } from 'react';
import { num } from './data';
import { decideOrder, StarOrder, STATUS, TONE } from './server';

const REASONS = ['Перевод не пришёл', 'Сумма не совпадает', 'Скрин не читается'];
const text = (e: unknown) => (e instanceof Error ? e.message : 'Не получилось.');

/** Экран из кнопок бота: #ok-<заявка> «Одобрить», #no-<заявка> «Отклонить». */
export function Decide({ id, reject }: { id: string; reject: boolean }) {
  const [o, setO] = useState<StarOrder>();
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setO(undefined); setMsg(''); void decideOrder(id).then(setO, (e) => setMsg(text(e))); }, [id, reject]);
  const act = async (d: 'approve' | 'reject' | 'done') => {
    setBusy(true); setMsg('');
    try { setO(await decideOrder(id, d, reason)); } catch (e) { setMsg(text(e)); }
    setBusy(false);
  };
  const open = o && (o.status === 'check' || o.status === 'dispute');
  return (<div className="app"><header className="top"><strong>{reject ? 'Отклонить заявку' : 'Одобрить заявку'}</strong></header><div className="bd">
    {!o && !msg && <p className="dim center">Загружаю…</p>}
    {o && <>
      <div className={`pl ${TONE[o.status]}`}><div className="row"><b>№{o.no}</b><b>{STATUS[o.status]}</b></div>
        <div className="row"><span>Должно прийти</span><b>{o.amount} USDT</b></div>
        <div className="row"><span>Выдать</span><b>{num(o.stars)} ★ → @{o.username}</b></div>
        {o.reason && <span>Причина: {o.reason}</span>}</div>
      {open && !reject && <><p className="dim sm center">Сначала найдите перевод в кошельке: скрин можно подделать.</p>
        <button className="green" disabled={busy} onClick={() => void act('approve')}>✅ Одобрить</button></>}
      {open && reject && <><section className="pl">
        <label className="af"><span>Причина отказа, клиент её увидит</span><input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></label>
        {REASONS.map((r) => <button key={r} type="button" className="chip" onClick={() => setReason(r)}>{r}</button>)}
      </section>
        <button className="gold" disabled={busy || reason.trim().length < 3} onClick={() => void act('reject')}>❌ Отклонить</button></>}
      {o.status === 'payout' && <><p className="dim sm center">Клиенту отправлено сообщение. Купите звёзды и отметьте выдачу.</p>
        <a className="ghost" href="https://fragment.com/stars/buy" target="_blank" rel="noopener noreferrer">Открыть Fragment</a>
        <button className="gold" disabled={busy} onClick={() => void act('done')}>Звёзды выданы</button></>}
    </>}
    {msg && <p className="note" role="status">{msg}</p>}
    <div className="sp" />
    <button className="link" onClick={() => (window as any).Telegram?.WebApp?.close?.()}>Закрыть</button>
  </div></div>);
}
