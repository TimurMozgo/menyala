import { useState } from 'react';
import { safeLink, Slide } from './banners';
import { CFG, Config, DEFAULTS, EXCHANGE, PrizeKind, saveConfig } from './config';
import { BOXES, num } from './data';
import { gramPrice } from './live';

const ALL_FIELDS = [
  ['usdSell', 'Мы продаём $ (по нему клиент покупает)', '₴'], ['usdBuy', 'Мы покупаем $ (по нему клиент продаёт нам)', '₴'], ['gramUsd', 'Цена GRAM для расчёта призов (обмен идёт по Binance)', '$'], 
  ['starPrice', 'Цена одной звезды', '₴'], ['cashback', 'Кэшбэк с покупок', '%'], ['referral', 'Пригласившему с покупок друга', '%'],
  ['alfaPerStar', 'За одну звезду дают', 'ALFA'], ['minWithdraw', 'Вывод звёзд от', '★'], ['topUpLimit', 'Доплата звёздами в день', '★'],
] as const;
/** В магазине звёзд гривневые курсы и реквизиты не нужны: цена и кошелёк задаются на странице заявок. */
const FIELDS = ALL_FIELDS.filter(([k]) => EXCHANGE || k === 'alfaPerStar' || k === 'minWithdraw');

/** Картинка обрезается по центру до 1000×400 и сжимается: память браузера небольшая. */
async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = 1000; c.height = 400;
  const k = Math.max(c.width / bmp.width, c.height / bmp.height), w = bmp.width * k, h = bmp.height * k;
  c.getContext('2d')!.drawImage(bmp, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return c.toDataURL('image/webp', 0.82);
}
/** Числовое поле: хранит набранный текст, чтобы можно было писать «0,92». */
function Num({ value, set, label }: { value: number; set(n: number): void; label: string }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value).replace('.', ',') : '');
  return <input aria-label={label} inputMode="decimal" value={text} onChange={(e) => { const t = e.target.value.replace(/[^\d.,]/g, '').slice(0, 10); setText(t); set(t ? Number(t.replace(',', '.')) : NaN); }} />;
}
function problem(c: Config): string {
  for (const [k, label] of FIELDS) {
    const zeroOk = k === 'cashback' || k === 'referral' || k === 'topUpLimit';
    if (!Number.isFinite(c[k]) || (!zeroOk && !(c[k] > 0))) return `проверьте поле «${label}».`;
  }
  if (EXCHANGE && c.usdBuy > c.usdSell) return 'покупаете дороже, чем продаёте: это в убыток.';
  if (c.minWithdraw < 15) return 'самый дешёвый подарок стоит 15 звёзд.';
  for (const [i, b] of c.boxes.entries()) {
    const name = BOXES[i]!.name;
    if (i && !(Number.isInteger(b.price) && b.price > 0)) return `у бокса «${name}» нужна цена целым числом.`;
    if (!b.prizes.length || b.prizes.some((x) => !(x.amount > 0) || !(x.chance > 0))) return `в боксе «${name}» заполните количество и шанс.`;
    const sum = Math.round(b.prizes.reduce((s, x) => s + x.chance, 0) * 1000) / 1000;
    if (sum !== 100) return `в боксе «${name}» шансы дают ${num(sum)}%, а нужно 100%.`;
  }
  const wrong = c.banners.findIndex((b) => b.link.trim() && !safeLink(b.link));
  return wrong >= 0 ? `у баннера ${wrong + 1} неверная ссылка.` : '';
}

export function Admin() {
  const [f, setF] = useState<Config>(() => structuredClone(CFG));
  const [ver, setVer] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const edit = (change: (d: Config) => void) => { setF((old) => { const d = structuredClone(old); change(d); return d; }); setMsg(undefined); };
  // Стоимость приза: при обмене в гривнах, в магазине звёзд в звёздах (100 ALFA = 1 ★, GRAM по цене звезды 0.018 $).
  const worth = (kind: PrizeKind) => {
    const gram = gramPrice() ?? f.gramUsd;
    if (EXCHANGE) return kind === 'STAR' ? f.starPrice : kind === 'GRAM' ? gram * f.usdSell : 0.1;
    return kind === 'STAR' ? 1 : kind === 'GRAM' ? gram / 0.018 : 0.01;
  };
  const unit = EXCHANGE ? '₴' : '★';
  // Статус оператора применяется сразу, без «Сохранить»; остальные несохранённые поля не трогает.
  const toggleOperator = () => {
    const operator = !f.operator;
    edit((d) => { d.operator = operator; });
    if (!saveConfig({ ...CFG, operator })) setMsg({ ok: false, text: 'Статус применён, но браузер не дал его сохранить.' });
  };
  const save = () => {
    const bad = problem(f);
    if (bad) return setMsg({ ok: false, text: `Не сохранено: ${bad}` });
    setMsg({ ok: true, text: saveConfig(f) ? 'Сохранено. Откройте приложение, чтобы увидеть.' : 'Применено, но браузер не дал сохранить: после перезагрузки всё вернётся.' });
  };
  return (
    <div className="app admin">
      <header className="top"><strong>Админка МЕНЯЛЫ</strong><a className="chip" href="#operator">Заявки</a><a className="chip" href="#">Открыть приложение</a></header>
      <p className="demo">Макет: настройки сохраняются только в этом браузере, пароля пока нет.</p>
      <div key={ver} className="bd">
        {EXCHANGE && <section className="pl">
          <h2>Оператор и реквизиты</h2>
          <button type="button" className={`opbtn ${f.operator ? 'on' : ''}`} aria-pressed={f.operator} onClick={toggleOperator}>● {f.operator ? 'Оператор онлайн' : 'Оператор офлайн'}<small>Нажми, чтобы {f.operator ? 'уйти в офлайн' : 'выйти на связь'}</small></button>
          <label className="af"><span>Карта, куда клиент платит</span><input value={f.card} onChange={(e) => edit((d) => { d.card = e.target.value; })} /></label>
          <label className="af"><span>Наш кошелёк TON для продажи</span><input value={f.wallet} onChange={(e) => edit((d) => { d.wallet = e.target.value; })} /></label>
        </section>}
        {!EXCHANGE && <section className="pl">
          <h2>Цена, кошелёк и заявки</h2>
          <p className="sm dim">Цена звезды, наш кошелёк и приём заявок настраиваются на странице заявок.</p>
          <a className="chip" href="#operator">Открыть заявки</a>
        </section>}
        <section className="pl">
          <h2>{EXCHANGE ? 'Курсы и правила' : 'Звёзды в кабинете'}</h2>
          {FIELDS.map(([k, label, unit]) => <label key={k} className="af"><span>{label}, {unit}</span><Num label={label} value={f[k]} set={(n) => edit((d) => { d[k] = n; })} /></label>)}
        </section>
        {f.boxes.map((b, i) => {
          const price = b.price / (EXCHANGE ? 10 : 100), avg = b.prizes.reduce((s, x) => s + (x.chance / 100) * x.amount * worth(x.kind), 0), sum = b.prizes.reduce((s, x) => s + (x.chance || 0), 0);
          return (
            <section key={i} className="pl">
              <h2>{BOXES[i]!.name}: {BOXES[i]!.who}</h2>
              <label className="check"><input type="checkbox" checked={b.on} onChange={(e) => edit((d) => { d.boxes[i]!.on = e.target.checked; })} />Включён</label>
              {i > 0 && <label className="af"><span>Цена, ALFA</span><Num label="Цена" value={b.price} set={(n) => edit((d) => { d.boxes[i]!.price = n; })} /></label>}
              <div className="arow dim"><span>Что</span><span>Сколько</span><span>Шанс %</span><span /></div>
              {b.prizes.map((x, j) => (
                <div className="arow" key={`${j}-${b.prizes.length}`}>
                  <select aria-label="Что выпадает" value={x.kind} onChange={(e) => edit((d) => { d.boxes[i]!.prizes[j]!.kind = e.target.value as PrizeKind; })}><option value="ALFA">ALFA</option><option value="STAR">Звёзды</option>{(EXCHANGE || x.kind === 'GRAM') && <option value="GRAM">GRAM</option>}</select>
                  <Num label="Сколько" value={x.amount} set={(n) => edit((d) => { d.boxes[i]!.prizes[j]!.amount = n; })} />
                  <Num label="Шанс" value={x.chance} set={(n) => edit((d) => { d.boxes[i]!.prizes[j]!.chance = n; })} />
                  <button aria-label="Убрать приз" onClick={() => edit((d) => { d.boxes[i]!.prizes.splice(j, 1); })}>✕</button>
                </div>))}
              <button className="ghost mini" onClick={() => edit((d) => { d.boxes[i]!.prizes.push({ kind: 'ALFA', amount: 1, chance: NaN }); })}>Добавить приз</button>
              <p className={`sm ${sum === 100 && (!i || avg <= price + 1e-9) ? 'dim' : 'warn'}`}>
                Шансы: {num(sum)}%. Средний приз {Number.isFinite(avg) ? num(avg) : '?'} {unit}{i ? ` при цене бокса ${num(price)} ${unit}${avg > price + 1e-9 ? ': раздаёте больше, чем берёте' : ''}` : ''}.
              </p>
            </section>);
        })}
        <section className="pl">
          <h2>{EXCHANGE ? 'Баннеры во вкладке «Фарт»' : 'Баннеры на главной и в «Фарте»'}</h2>
          {f.banners.map((b, i) => (
            <fieldset key={i}>
              <legend>Баннер {i + 1}</legend>
              <label className="check"><input type="checkbox" checked={b.on} onChange={(e) => edit((d) => { d.banners[i]!.on = e.target.checked; })} />Показывать</label>
              <div className="preview"><Slide banner={b} index={i} /></div>
              <label className="ghost mini">Загрузить картинку<input type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void shrink(file).then((image) => edit((d) => { d.banners[i]!.image = image; }), () => setMsg({ ok: false, text: 'Не получилось прочитать картинку. Нужен PNG, JPG или WEBP.' })); }} /></label>
              {b.image && <button className="ghost mini" onClick={() => edit((d) => { d.banners[i]!.image = ''; })}>Убрать картинку</button>}
              {([['title', 'Название'], ['text', 'Описание'], ['link', 'Ссылка']] as const).map(([k, label]) => <label key={k} className="af"><span>{label}</span><input value={b[k]} maxLength={k === 'link' ? 300 : 60} onChange={(e) => edit((d) => { d.banners[i]![k] = e.target.value; })} /></label>)}
            </fieldset>))}
        </section>
      </div>
      <div className="bd">
        <button className="ghost" onClick={() => { setF(structuredClone(DEFAULTS)); setVer(ver + 1); setMsg({ ok: true, text: 'Подставлены начальные значения. Нажмите «Сохранить».' }); }}>Вернуть начальные значения</button>
      </div>
      <div className="asave">{msg && <p className={msg.ok ? 'ok' : 'warn'} role="status">{msg.text}</p>}<button className="gold" onClick={save}>Сохранить</button></div>
    </div>
  );
}
