import { ReactNode, useEffect, useState } from 'react';
import { num } from './data';
import { isOwner } from './owner';
import { poll } from './poll';
import { MOVES, operList, operMove, OperSettings, operSave, StarOrder, Status, STATUS } from './server';

/** Страница оператора (index.html#operator). Ключ хранится только до закрытия вкладки. */
const read = () => { try { return sessionStorage.getItem('menyala-key') ?? ''; } catch { return ''; } };
const text = (e: unknown) => (e instanceof Error ? e.message : 'Не получилось.');

/** embedded: тот же экран внутри выезжающего раздела админки, без своей шапки. */
export function Operator({ embedded, entered }: { embedded?: boolean; entered?(): void }) {
  const [key, setKey] = useState(read());
  const signed = !!key || isOwner(); // хозяина в Telegram сервер узнаёт без ключа
  const [typed, setTyped] = useState('');
  const [orders, setOrders] = useState<StarOrder[]>([]);
  const [form, setForm] = useState<OperSettings>();
  const [price, setPrice] = useState('');
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async (k: string) => {
    const x = await operList(k);
    setOrders(x.orders);
    setForm((old) => { if (!old) setPrice(String(x.settings.starUsd)); return old ?? x.settings; });
  };
  useEffect(() => {
    if (!signed) return;
    void load(key).catch((e) => { setMsg(text(e)); });
    return poll(() => load(key).catch((e) => setMsg(text(e))), 12_000);
  }, [key]);
  const enter = async () => {
    setMsg('');
    try { await load(typed.trim()); try { sessionStorage.setItem('menyala-key', typed.trim()); } catch { /* до перезагрузки */ } setKey(typed.trim()); entered?.(); } catch (e) { setMsg(text(e)); }
  };
  const move = async (o: StarOrder, to: Status) => {
    // Первый клик взводит кнопку, второй подтверждает: деньги назад не отмотать.
    if (sure !== o.id + to) return setSure(o.id + to);
    setSure(''); setBusy(true); setMsg('');
    try { await operMove(key, o, to); } catch (e) { setMsg(text(e)); }
    await load(key).catch(() => {});
    setBusy(false);
  };
  const save = async (next: OperSettings) => {
    setBusy(true); setMsg('');
    try { setForm(await operSave(key, next)); setMsg('Сохранено.'); } catch (e) { setMsg(text(e)); }
    setBusy(false);
  };
  const page = (body: ReactNode) => embedded ? <>{body}</> : <div className="app admin"><header className="top"><strong>Оператор</strong><a className="chip" href="#admin">Админка</a><a className="chip" href="#">Приложение</a></header>{body}</div>;
  if (!signed) return page(<div className="bd"><section className="pl">
    <label className="af"><span>Ключ оператора</span><input type="password" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void enter(); }} /></label>
    {msg && <p className="warn" role="status">{msg}</p>}<button className="gold" disabled={!typed.trim()} onClick={() => void enter()}>Войти</button></section></div>);
  const hot = orders.filter((o) => ['check', 'payout', 'dispute'].includes(o.status)), rest = orders.filter((o) => !hot.includes(o));
  const card = (o: StarOrder) => (
    <section key={o.id} className="pl">
      <div className="row"><b>№{o.no}</b><span className={o.status === 'dispute' ? 'warn' : o.status === 'done' ? 'ok' : 'money'}>{STATUS[o.status]}</span></div>
      <div className="row"><span className="dim">Должно прийти</span><b>{o.amount} USDT</b></div>
      <div className="row"><span className="dim">Выдать</span><b>{num(o.stars)} ★ → @{o.username}</b></div>
      <div className="dim sm">Создана {new Date(o.created).toLocaleString('ru-RU')}, комментарий к переводу: {o.no}</div>
      {o.status === 'check' && <p className="sm dim">Скрин можно подделать. Сначала найдите перевод в MyWallet: точная сумма, монета USDT, сеть TON.</p>}
      {o.status === 'payout' && <a className="ghost mini" href="https://fragment.com/stars/buy" target="_blank" rel="noopener noreferrer">Открыть Fragment</a>}
      {MOVES[o.status].map(([to, label]) => <button key={to} className={`${to === 'dispute' || to === 'refund' ? 'ghost' : 'gold'} mini`} disabled={busy} onClick={() => void move(o, to)}>{sure === o.id + to ? 'Точно? Нажмите ещё раз' : label}</button>)}
    </section>);
  return page(<>
    <div className="bd">
      {msg && <p className="note" role="status">{msg}</p>}
      {form && <section className="pl">
        <button type="button" className={`opbtn ${form.operator ? 'on' : ''}`} aria-pressed={form.operator} disabled={busy} onClick={() => void save({ ...form, operator: !form.operator })}>● {form.operator ? 'Принимаем заявки' : 'Приём закрыт'}<small>Нажми, чтобы {form.operator ? 'закрыть приём' : 'открыть приём'}</small></button>
        <label className="af"><span>Цена одной звезды, USDT</span><input inputMode="decimal" value={price} onChange={(e) => { const v = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''); setPrice(v); setForm({ ...form, starUsd: Number(v) }); }} /></label>
        <label className="af"><span>Кошелёк USDT в сети TON</span><input value={form.wallet} spellCheck={false} onChange={(e) => setForm({ ...form, wallet: e.target.value.trim() })} /></label>
        <label className="af"><span>Минут на оплату</span><input inputMode="numeric" value={form.minutes || ''} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value.replace(/\D/g, '').slice(0, 3)) })} /></label>
        <button className="gold mini" disabled={busy} onClick={() => void save(form)}>Сохранить</button>
      </section>}
      <h2>В работе: {hot.length}</h2>{hot.map(card)}
      <h2>Остальные</h2>{rest.length ? rest.map(card) : <p className="dim">Пока пусто.</p>}
    </div>
  </>);
}
