import { useEffect, useState } from 'react';
import { getStats, Stats } from './server';

const when = (ms: number) => new Date(ms).toLocaleString('ru-RU', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Раздел админки: сколько людей заходило и кто из них ничего не купил. */
export function Visitors() {
  const [s, setS] = useState<Stats>();
  const [fail, setFail] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => {
    let key = ''; try { key = sessionStorage.getItem('menyala-key') ?? ''; } catch { /* по подписи Telegram */ }
    void getStats(key).then(setS, (e) => setFail(e instanceof Error ? e.message : 'Не получилось.'));
  }, []);
  if (!s) return <p className={fail ? 'warn' : 'dim'} role="status">{fail || 'Считаю…'}</p>;
  const people = all ? s.people : s.people.filter((p) => !p.bought);
  return (<>
    <section className="pl">
      {([['Сегодня', s.today], ['За 7 дней', s.week], ['Всего людей', s.total], ['Из них купили', s.buyers], ['Только смотрели', s.total - s.buyers]] as const).map(([k, v]) => <div key={k} className="row"><span className="dim">{k}</span><b>{v}</b></div>)}
    </section>
    <button type="button" className="chip" onClick={() => setAll(!all)}>{all ? 'Показать только тех, кто не купил' : 'Показать всех'}</button>
    {people.map((p, i) => <section key={i} className="pl"><div className="row"><b>{p.who}</b><span className={p.bought ? 'ok' : 'dim'}>{p.bought ? `${p.bought} ★` : 'не купил'}</span></div><div className="dim sm">Был {when(p.last)}, открывал приложение: {p.visits}</div></section>)}
    {!people.length && <p className="dim">Пока пусто.</p>}
  </>);
}
