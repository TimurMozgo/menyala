import { useEffect, useState } from 'react';
import { num } from './data';
import { Client, getClients } from './server';

type Filter = 'all' | 'bought' | 'owe';
const FILTERS: [Filter, string][] = [['all', 'Все'], ['bought', 'Покупали'], ['owe', 'Надо выдать ★']];

const Row = ({ k, v }: { k: string; v: string }) => <div className="row"><span className="dim">{k}</span><b>{v}</b></div>;

/** Раздел админки: короткий список клиентов, подробности по нажатию. Те же цифры на листе «Клиенты». */
export function Clients() {
  const [list, setList] = useState<Client[]>();
  const [fail, setFail] = useState('');
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState('');
  useEffect(() => {
    let key = ''; try { key = sessionStorage.getItem('menyala-key') ?? ''; } catch { /* по подписи Telegram */ }
    void getClients(key).then(setList, (e) => setFail(e instanceof Error ? e.message : 'Не получилось.'));
  }, []);
  if (!list) return <p className={fail ? 'warn' : 'dim'} role="status">{fail || 'Считаю…'}</p>;
  const total = (k: 'paid' | 'stars') => list.reduce((s, c) => s + c[k], 0);
  const q = find.trim().toLowerCase();
  const shown = list.filter((c) => (filter === 'all' || (filter === 'bought' ? c.bought > 0 : c.stars > 0)) && (!q || c.who.toLowerCase().includes(q) || c.id.includes(q)));
  return (<>
    <div className="cltotals">
      <div className="pl"><small>Получили</small><b>{num(total('paid'))} USDT</b></div>
      <div className="pl"><small>Должны выдать</small><b>{num(total('stars'))} ★</b></div>
    </div>
    <input className="clfind" type="search" placeholder="Найти по имени или ID" aria-label="Найти клиента" value={find} onChange={(e) => setFind(e.target.value)} />
    <div className="clchips">{FILTERS.map(([k, label]) => <button key={k} type="button" className={`chip ${filter === k ? 'on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}</div>
    {shown.map((c) => {
      const on = open === c.id;
      return (<section key={c.id} className="pl client">
        <button type="button" className="clhead" aria-expanded={on} onClick={() => setOpen(on ? '' : c.id)}>
          <span><b>{c.who}</b><small>ALFA {num(c.alfa)} · выдать {num(c.stars)} ★</small></span>
          <em className={c.bought ? 'ok' : 'dim'}>{c.bought ? `${num(c.bought)} ★` : 'не купил'}</em><i aria-hidden="true">{on ? '▾' : '›'}</i>
        </button>
        {on && <div className="clbody">
          <div className="clblock buy"><h3>Покупки</h3>
            <Row k="Купил" v={`${num(c.bought)} ★`} />
            <Row k="Потратил" v={`${num(c.paid)} USDT`} />
            <Row k="Кто пригласил" v={c.invitedBy || 'сам пришёл'} />
          </div>
          <div className="clblock alfa"><h3>ALFA</h3>
            <Row k="Кэшбэк за свои покупки" v={num(c.cashback)} />
            <Row k="Кэшбэк за друзей" v={num(c.bonus)} />
            <Row k="Потратил на боксы" v={num(c.spent)} />
            <Row k="Остаток" v={num(c.alfa)} />
          </div>
          <div className="clblock star"><h3>Звёзды из боксов</h3>
            <Row k="Выиграл" v={`${num(c.wonStars)} ★`} />
            <Row k="Обменял на ALFA" v={c.swapped ? `−${num(c.swapped)} ★` : '0 ★'} />
            <Row k="Вывел" v={`${num(c.out)} ★`} />
            <Row k="Осталось выдать" v={`${num(c.stars)} ★`} />
          </div>
          <p className="dim sm">ID {c.id}</p>
        </div>}
      </section>);
    })}
    {!shown.length && <p className="dim">{list.length ? 'Никого не нашлось.' : 'Пока пусто.'}</p>}
  </>);
}
