import { useEffect, useState } from 'react';
import { num } from './data';
import { Client, getClients } from './server';

/** Раздел админки: кто заходил, кто пригласил, что купил и выиграл. Те же цифры на листе «Клиенты». */
export function Clients() {
  const [list, setList] = useState<Client[]>();
  const [fail, setFail] = useState('');
  useEffect(() => {
    let key = ''; try { key = sessionStorage.getItem('menyala-key') ?? ''; } catch { /* по подписи Telegram */ }
    void getClients(key).then(setList, (e) => setFail(e instanceof Error ? e.message : 'Не получилось.'));
  }, []);
  if (!list) return <p className={fail ? 'warn' : 'dim'} role="status">{fail || 'Считаю…'}</p>;
  const row = (k: string, v: string) => <div className="row"><span className="dim">{k}</span><b>{v}</b></div>;
  return (<>
    {list.map((c) => <section key={c.id} className="pl">
      <div className="row"><b>{c.who}</b><span className="dim sm">ID {c.id}</span></div>
      {c.invitedBy && row('Кто пригласил', c.invitedBy)}
      {c.bought ? <>
        {row('Купил', `${num(c.bought)} ★`)}
        {row('Потратил', `${num(c.paid)} USDT`)}
      </> : row('Покупки', 'не покупал')}
      {c.cashback > 0 && row('Кэшбэк за свои покупки', `${num(c.cashback)} ALFA`)}
      {c.bonus > 0 && row('Кэшбэк за друзей', `${num(c.bonus)} ALFA`)}
      {c.spent > 0 && row('Потратил на боксы', `${num(c.spent)} ALFA`)}
      {(c.alfa > 0 || c.spent > 0) && row('Остаток', `${num(c.alfa)} ALFA`)}
      {c.wonStars > 0 && row('Выиграл из боксов', `${num(c.wonStars)} ★`)}
      {c.swapped > 0 && row('Обменял на ALFA', `−${num(c.swapped)} ★`)}
      {(c.wonStars > 0 || c.stars > 0) && row('Осталось выдать', `${num(c.stars)} ★`)}
    </section>)}
    {!list.length && <p className="dim">Пока пусто.</p>}
  </>);
}
