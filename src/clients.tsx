import { useEffect, useState } from 'react';
import { num } from './data';
import { Client, getClients } from './server';

/** Раздел админки: что каждый клиент купил, получил и потратил. Те же цифры на листе «Клиенты». */
export function Clients() {
  const [list, setList] = useState<Client[]>();
  const [fail, setFail] = useState('');
  useEffect(() => {
    let key = ''; try { key = sessionStorage.getItem('menyala-key') ?? ''; } catch { /* по подписи Telegram */ }
    void getClients(key).then(setList, (e) => setFail(e instanceof Error ? e.message : 'Не получилось.'));
  }, []);
  if (!list) return <p className={fail ? 'warn' : 'dim'} role="status">{fail || 'Считаю…'}</p>;
  const sum = (k: 'paid' | 'bought' | 'wonStars' | 'profit') => list.reduce((s, c) => s + c[k], 0);
  const row = (k: string, v: string) => <div key={k} className="row"><span className="dim">{k}</span><b>{v}</b></div>;
  return (<>
    <section className="pl">
      {row('Всего заплатили', `${num(sum('paid'))} USDT`)}
      {row('Купили звёзд', `${num(sum('bought'))} ★`)}
      {row('Выиграли в боксах', `${num(sum('wonStars'))} ★`)}
      {row('Наш заработок', `${num(sum('profit'))} USDT`)}
    </section>
    {list.map((c) => <section key={c.id} className="pl">
      <div className="row"><b>{c.who}</b><span className="dim sm">ID {c.id}</span></div>
      {row(`Купил (раз: ${c.orders})`, `${num(c.bought)} ★ за ${num(c.paid)} USDT`)}
      {row('Кэшбэк', `${num(c.cashback)} ALFA`)}
      {c.bonus > 0 && row('Бонус за друзей', `${num(c.bonus)} ALFA`)}
      {row(`Боксы (открыл: ${c.opened})`, `потратил ${num(c.spent)} ALFA`)}
      {row('Выпало из боксов', `${num(c.wonStars)} ★ и ${num(c.wonAlfa)} ALFA`)}
      {c.swapped > 0 && row('Обменял на ALFA', `${num(c.swapped)} ★`)}
      {row('Сейчас на счету', `${num(c.stars)} ★ и ${num(c.alfa)} ALFA`)}
      {row('Наш заработок', `${num(c.profit)} USDT`)}
    </section>)}
    {!list.length && <p className="dim">Пока пусто.</p>}
    <p className="dim sm">Считаются только выданные заявки. Заработок: оплата минус купленные и выигранные звёзды по 0,015 USDT, без учёта остатка ALFA.</p>
  </>);
}
