/**
 * «Меняла»: сервер заявок на Google Таблице. Заменяет функцию Supabase.
 * 1. Создайте таблицу, откройте Расширения → Apps Script и вставьте этот файл целиком.
 * 2. Настройки проекта (шестерёнка) → Свойства скрипта: OPERATOR_KEY = свой ключ, от 16 знаков.
 * 3. Выберите функцию setup и нажмите «Выполнить», разрешите доступ.
 * 4. Развернуть → Новое развертывание → Веб-приложение: выполнять «от моего имени», доступ «Все».
 * Ключ хранится только в свойствах скрипта, не в таблице и не в коде.
 */
var ADMIN_ID = 8147881651; // Telegram ID, кому бот пишет о заявках
var SITE = 'https://timurmozgo.github.io/menyala/zvezdy/';
var BOT = 'MenyalaStarsBot';
var EXEC = 'https://script.google.com/macros/s/AKfycbx9H0ttSFzj64wC-KBSfdSPMTSfLa1Ex_1qheL_nB1WzbGvHcolbs1fUSLQu_8UJCQb-Q/exec';
var ALFA_PER_STAR = 5; // кэшбэк покупателю за каждую выданную звезду
var ALFA_PER_FRIEND_STAR = 1; // пригласившему за каждую звезду друга
var prize = function (kind, amount, chance) { return { kind: kind, amount: amount, chance: chance }; };
var paidBox = function (price, k) { return { on: true, price: price, prizes: [prize('ALFA', 20 * k, 50), prize('STAR', k, 40), prize('STAR', 5 * k, 10)] }; };
/** Боксы: в среднем платный возвращает 1 ★ с каждых 100 ALFA. Изменения из админки лежат в «Настройках», строка game. */
var GAME = {
  boxes: [{ on: true, price: 0, prizes: [prize('ALFA', 1, 60), prize('ALFA', 5, 30), prize('ALFA', 10, 10)] }, paidBox(100, 1), paidBox(500, 5), paidBox(2500, 25), paidBox(10000, 100)],
  alfaPerStar: 8.2, minWithdraw: 15,
};
/** Время в таблице пишем по-человечески, по Киеву; внутри скрипт считает в миллисекундах. */
var ZONE = 'Europe/Kiev', FORMAT = 'dd.MM.yyyy HH:mm:ss';
var TIMES = ['created', 'deadline', 'updated'];
function stamp(ms) { return Number(ms) ? Utilities.formatDate(new Date(Number(ms)), ZONE, FORMAT) : ''; }
/** Читает и новый вид, и старые строки с миллисекундами. */
function unstamp(text) {
  var t = String(text || '');
  return /^\d*$/.test(t) ? Number(t) : Utilities.parseDate(t, ZONE, FORMAT).getTime();
}
/**
 * Пишем всё текстом через апостроф. Формат ячеек не трогаем: если лист превращён в «таблицу» Google,
 * смена формата падает с ошибкой, и заявка остаётся без уведомления.
 */
function put(range, rows) { range.setValues(rows.map(function (r) { return r.map(function (v) { return "'" + String(v); }); })); }
var locked = false; // менять лист можно только под блокировкой
var note = null; // сообщения в Telegram: отправляются после снятия блокировки
var WALLET = 'UQADek6md1mcky6bDdM-CMdMm9ewJXypyDUopwlTORX2aT_o';
var COLS = ['id', 'no', 'created', 'deadline', 'username', 'stars', 'amount', 'wallet', 'status', 'ref', 'updated', 'tg', 'reason', 'client']; // tg: проверенный Telegram ID клиента, reason: причина отказа, client: его имя
var MOVES = { wait: ['check'], check: ['payout', 'dispute', 'rejected'], payout: ['done', 'dispute'], dispute: ['payout', 'refund', 'rejected'], closed: ['dispute'], rejected: ['dispute'], done: [], refund: [] };

function setup() {
  var book = SpreadsheetApp.getActive();
  var make = function (name, rows) {
    if (book.getSheetByName(name)) return;
    var s = book.insertSheet(name);
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).setNumberFormat('@'); // всё текстом, чтобы суммы не превращались в даты
    s.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    s.setFrozenRows(1);
  };
  make('Заявки', [COLS]);
  make('Настройки', [['что', 'значение'], ['starUsd', '0.018'], ['wallet', WALLET], ['minutes', '15'], ['operator', 'нет']]);
  make('Журнал', [['Когда', 'Что случилось', 'Кто', 'Подробности', 'ID']]);
}

function doGet() { return reply({ ok: 'Меняла: сервер заявок работает.' }); }

function doPost(e) {
  if (e.parameter && e.parameter.hook) return hook(e);
  try {
    var q = JSON.parse(e.postData.contents);
    note = null;
    var path = String(q.path || ''), lock = null;
    // Блокировка только там, где что-то меняется: чтения идут параллельно и не выстраиваются в очередь.
    locked = writes(path, q.body || {});
    if (locked) { lock = LockService.getScriptLock(); lock.waitLock(20000); }
    var result;
    try { result = route(path, q.body, String(q.key || '')); } finally { if (lock) lock.releaseLock(); }
    if (note && note.order) notify(note.order, note.receipt, note.from);
    if (note && note.admin) send('sendMessage', note.admin);
    if (note && note.tg) send('sendMessage', { chat_id: note.tg, text: note.text });
    return reply(result);
  } catch (err) {
    if (!err.refuse) console.error(err);
    return reply({ error: err.refuse ? err.message : 'Сервер споткнулся, попробуйте ещё раз.' });
  }
}

function writes(path, body) {
  var p = path.split('/').filter(String);
  if (p[0] === 'orders') return p.length !== 2;
  if (p[0] === 'operator' || p[0] === 'wallet') return p.length > 1;
  if (p[0] === 'admin') return !!body.decision; // просмотр заявок и выводов ничего не меняет
  if (p[0] === 'game') return !!body.boxes;
  return p[0] === 'visit' || p[0] === 'clients';
}
function reply(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
function refuse(message) { var e = new Error(message); e.refuse = true; throw e; }
function sheet(name) { return SpreadsheetApp.getActive().getSheetByName(name); }

function settings() {
  var map = {};
  sheet('Настройки').getDataRange().getDisplayValues().slice(1).forEach(function (r) { map[r[0]] = String(r[1]).trim(); });
  return { starUsd: Number(map.starUsd.replace(',', '.')), wallet: map.wallet, minutes: Number(map.minutes), operator: map.operator === 'да' };
}
function saveSettings(s) {
  put(sheet('Настройки').getRange(2, 1, 4, 2), [['starUsd', s.starUsd], ['wallet', s.wallet], ['minutes', s.minutes], ['operator', s.operator ? 'да' : 'нет']]);
}

function orders() {
  // Берём то, что видно в ячейке: число, принятое таблицей за дату, читается как было.
  return sheet('Заявки').getDataRange().getDisplayValues().slice(1).map(function (r, i) {
    var o = { row: i + 2 };
    COLS.forEach(function (c, k) { o[c] = String(r[k] || ''); });
    TIMES.forEach(function (c) { o[c] = String(unstamp(o[c])); });
    return o;
  });
}
/** Не appendRow: он сам угадывает тип и делает из суммы 1.8067 дату. Сначала «простой текст», потом значения. */
function addRow(name, values) {
  var s = sheet(name);
  put(s.getRange(s.getLastRow() + 1, 1, 1, values.length), [values]);
}
function view(o) {
  return { id: o.id, no: Number(o.no), username: o.username, stars: Number(o.stars), amount: String(o.amount).replace(',', '.'), wallet: o.wallet, status: o.status, created: Number(o.created), deadline: Number(o.deadline), reason: o.status === 'rejected' ? o.reason : '' };
}
function move(o, to, who) {
  var was = o.status;
  o.status = to;
  put(sheet('Заявки').getRange(o.row, COLS.indexOf('status') + 1), [[to]]);
  put(sheet('Заявки').getRange(o.row, COLS.indexOf('updated') + 1), [[stamp(Date.now())]]);
  var by = who === 'client' ? o.client || 'Клиент' : who === 'server' ? 'Сервер (время вышло)' : 'Админ';
  log('Заявка №' + o.no + ': ' + STATUS_RU[to], by, o.stars + ' ★ для @' + o.username + ', ' + o.amount + ' USDT', o.tg);
  if (to === 'done') { reward(o); refreshClients(); } // из «done» переходов нет, значит начислим один раз
  return view(o);
}
/** Журнал читает человек: что случилось, кто и подробности. ID в конце на случай разбора. */
var STATUS_RU = { wait: 'ждёт оплату', check: 'на рассмотрении', payout: 'одобрена', done: 'звёзды выданы', closed: 'закрыта', dispute: 'спор', refund: 'возврат', rejected: 'отклонена' };
function log(what, who, details, id) { addRow('Журнал', [stamp(Date.now()), what, who, details, id || '']); }
/** Имя по ID: из посещений и приглашений, а если там нет, спрашиваем у Telegram. */
function nameOf(id) {
  if (id === String(ADMIN_ID)) return 'Админ';
  var v = visits().filter(function (x) { return x.id === id; })[0];
  if (v) return v.who;
  var f = friends().filter(function (x) { return x.id === id; })[0];
  return f ? label(f.username, f.name, id) : inviter(id);
}
/** Просроченные неоплаченные заявки закрываются при любом обращении к списку. */
function fresh() {
  var list = orders();
  list.forEach(function (o) {
    if (o.status !== 'wait' || !(Number(o.deadline) < Date.now())) return;
    if (locked) move(o, 'closed', 'server'); else o.status = 'closed'; // без блокировки только показываем
  });
  return list;
}
function find(list, id) {
  var o = list.filter(function (x) { return x.id === id; })[0];
  if (!o) refuse('Заявка не найдена.');
  return o;
}

/**
 * Пишет админу в Telegram. Токен бота лежит в свойствах скрипта BOT_TOKEN.
 * Заявка уже сохранена: если Telegram не ответил, она всё равно видна в админке.
 */
function notify(o, receipt, from) {
  var who = /^[a-zA-Z0-9_]{4,32}$/.test(from.username) ? '@' + from.username : 'не назвался';
  if (from.id % 1 === 0 && from.id > 0) who += ' · ID ' + from.id;
  var text = [
    (o.status === 'dispute' ? 'Спор (оплата после закрытия): заявка №' : 'Новая заявка №') + o.no,
    'Клиент: ' + who,
    'Товар: ' + o.stars + ' STARS · TELEGRAM',
    'Сумма: ' + o.amount + ' USDT, комментарий ' + o.no,
    'Получатель: @' + o.username,
    (receipt ? 'Чек прикреплён. ' : 'Чека нет. ') + 'Проверьте поступление в кошельке перед выдачей: скрин можно подделать.'
  ].join('\n');
  var payload = { chat_id: String(ADMIN_ID), reply_markup: JSON.stringify({ inline_keyboard: [[
    { text: '✅ Одобрить', web_app: { url: SITE + '?v=5#ok-' + o.id } },
    { text: '❌ Отклонить', web_app: { url: SITE + '?v=5#no-' + o.id } },
  ]] }) };
  if (receipt) { payload.caption = text; payload.photo = Utilities.newBlob(Utilities.base64Decode(receipt), 'image/jpeg', 'check.jpg'); } else payload.text = text;
  send(receipt ? 'sendPhoto' : 'sendMessage', payload);
}

/** Клиенту бот пишет, только если тот открыл бота или разрешил ему сообщения: иначе Telegram откажет, и это не ошибка заявки. */
function send(method, payload) {
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token) return;
  try {
    var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, { method: 'post', payload: payload, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) console.error('Telegram: ' + res.getResponseCode() + ' ' + res.getContentText());
  } catch (e) { console.error('Telegram не ответил'); } // текст ошибки содержит адрес с токеном, в журнал его не пишем
}

/**
 * Кто открыл приложение. Telegram подписывает эти данные токеном бота, поэтому чужой ID не подставить.
 * Возвращает ID или пустую строку.
 */
function tgUser(initData, maxAge) { // maxAge в секундах: для действий админа старая подпись не годится
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token || typeof initData !== 'string' || !initData || initData.length > 4096) return null;
  try {
    var hash = '', fields = {};
    initData.split('&').forEach(function (part) {
      var i = part.indexOf('='), k = decodeURIComponent(part.slice(0, i)), v = decodeURIComponent(part.slice(i + 1));
      if (k === 'hash') hash = v; else fields[k] = v;
    });
    var check = Object.keys(fields).sort().map(function (k) { return k + '=' + fields[k]; }).join('\n');
    var secret = Utilities.computeHmacSha256Signature(token, 'WebAppData');
    var sign = Utilities.computeHmacSha256Signature(Utilities.newBlob(check).getBytes(), secret)
      .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
    if (sign !== hash) return null;
    if (maxAge && !(Date.now() / 1000 - Number(fields.auth_date) < maxAge)) return null;
    var user = JSON.parse(fields.user);
    return user.id % 1 === 0 && user.id > 0 ? user : null;
  } catch (e) { return null; }
}
function tgId(initData, maxAge) {
  var user = tgUser(initData, maxAge);
  return user ? String(user.id) : '';
}

/** Запустите один раз из редактора: даёт разрешение на отправку и проверяет токен. */
function testBot() {
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token) throw new Error('Добавьте BOT_TOKEN в свойства скрипта.');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', { method: 'post', payload: { chat_id: String(ADMIN_ID), text: 'Меняла: уведомления о заявках подключены.' }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Telegram ответил: ' + res.getContentText());
}

/** Баланс ALFA, выигранные звёзды и бесплатный бокс. Ключ строки: проверенный Telegram ID. */
var WALLET_COLS = ['tg', 'alfa', 'stars', 'readyAt', 'turnover', 'who'];
function purse(tg) {
  var s = sheet('Кошельки'), rows = s ? s.getDataRange().getDisplayValues() : [];
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]) === tg) {
    var n = function (k) { return Number(String(rows[i][k]).replace(',', '.')) || 0; };
    return { row: i + 1, tg: tg, alfa: n(1), stars: n(2), readyAt: unstamp(rows[i][3]), turnover: n(4), who: String(rows[i][5] || '') };
  }
  return { row: 0, tg: tg, alfa: 0, stars: 0, readyAt: 0, turnover: 0, who: '' };
}
function keep(w) {
  if (!sheet('Кошельки')) { SpreadsheetApp.getActive().insertSheet('Кошельки'); addRow('Кошельки', WALLET_COLS); }
  var values = WALLET_COLS.map(function (c) { if (c === 'readyAt') return stamp(w[c]); return String(typeof w[c] === 'number' ? Math.round(w[c] * 1e4) / 1e4 : w[c]); });
  if (w.row) put(sheet('Кошельки').getRange(w.row, 1, 1, values.length), [values]);
  else addRow('Кошельки', values);
}
function give(tg, alfa, stars, why) {
  var w = purse(tg);
  w.alfa += alfa; w.turnover += stars; w.who = w.who || nameOf(tg);
  keep(w);
  log(why, w.who, 'начислено ' + alfa + ' ALFA', tg);
}
/** Кэшбэк и бонус за друга: только после выдачи звёзд, чтобы отклонённая заявка ничего не принесла. */
function reward(o) {
  if (!o.tg) return;
  tidy();
  var stars = Number(o.stars);
  give(o.tg, stars * ALFA_PER_STAR, stars, 'Кэшбэк за заявку №' + o.no);
  var seen = visits().filter(function (v) { return v.id === o.tg; })[0];
  if (seen) { seen.bought += stars; putVisit(seen); }
  var friend = friends().filter(function (f) { return f.id === o.tg; })[0];
  if (!friend) return;
  give(friend.ref, stars * ALFA_PER_FRIEND_STAR, 0, 'Бонус за друга, заявка №' + o.no);
  put(sheet('Рефералы').getRange(friend.row, 4, 1, 2), [[friend.bought + stars, friend.earned + stars * ALFA_PER_FRIEND_STAR]]);
}

/**
 * Одна строка на человека: когда зашёл, кто пригласил, что купил, сколько получил кэшбэка и выиграл звёзд.
 * Покупки берём из «Заявок» (только выданные), ALFA и боксы из «Журнала».
 */
var CLIENT_COLS = ['Кто', 'Первый раз зашёл', 'Кто пригласил', 'Купил ★', 'Потратил USDT', 'Кэшбэк за свои покупки ALFA', 'Кэшбэк за друзей ALFA', 'Потратил на боксы ALFA', 'Остаток ALFA', 'Выиграл из боксов ★', 'Обменял на ALFA ★', 'Вывел ★', 'Осталось выдать ★', 'ID'];
function clients() {
  var all = {};
  var of = function (id) {
    return all[id] || (all[id] = { id: id, who: '', first: 0, ref: '', invitedBy: '', bought: 0, paid: 0, cashback: 0, bonus: 0, spent: 0, alfa: 0, wonStars: 0, swapped: 0, out: 0, stars: 0 });
  };
  visits().forEach(function (v) { var c = of(v.id); c.who = v.who; c.first = v.first; });
  friends().forEach(function (f) {
    var c = of(f.id);
    c.ref = f.ref; c.who = c.who || label(f.username, f.name, f.id); c.first = c.first || f.when;
    of(f.ref);
  });
  orders().forEach(function (o) {
    if (o.status !== 'done' || !o.tg) return;
    var c = of(o.tg);
    c.bought += Number(o.stars); c.paid += Number(String(o.amount).replace(',', '.')); c.who = c.who || o.client;
  });
  var s = sheet('Журнал'), rows = s ? s.getDataRange().getDisplayValues().slice(1) : [];
  rows.forEach(function (r) {
    var what = String(r[1]), text = String(r[3]), id = String(r[4] || ''), m;
    if (!id) return;
    if (/^Кэшбэк/.test(what) && (m = /начислено ([\d.]+) ALFA/.exec(text))) of(id).cashback += Number(m[1]);
    else if (/^Бонус за друга/.test(what) && (m = /начислено ([\d.]+) ALFA/.exec(text))) of(id).bonus += Number(m[1]);
    else if (/^Открыл /.test(what) && (m = /выпало ([\d.]+) (ALFA|★)/.exec(text))) {
      var c = of(id), price = /за ([\d.]+) ALFA/.exec(what);
      c.spent += price ? Number(price[1]) : 0;
      if (m[2] === '★') c.wonStars += Number(m[1]);
    } else if (/^Обменял/.test(what) && (m = /^([\d.]+) ★/.exec(text))) of(id).swapped += Number(m[1]);
  });
  var w = sheet('Кошельки');
  (w ? w.getDataRange().getDisplayValues().slice(1) : []).forEach(function (r) { var c = all[String(r[0])]; if (c) { c.alfa = Number(String(r[1]).replace(',', '.')) || 0; c.stars = Number(String(r[2]).replace(',', '.')) || 0; } });
  outs().forEach(function (o) {
    var c = all[o.tg];
    if (!c) return;
    if (o.status === 'done') c.out += o.stars; else if (o.status === 'wait') c.stars += o.stars; // ждёт отправки: всё ещё должны
  });
  var list = Object.keys(all).map(function (id) {
    var c = all[id];
    c.who = id === String(ADMIN_ID) ? 'Админ' : c.who || nameOf(id);
    c.paid = Math.round(c.paid * 1e4) / 1e4;
    return c;
  });
  list.forEach(function (c) { if (c.ref) c.invitedBy = all[c.ref].who; });
  return list.sort(function (a, b) { return b.paid - a.paid || b.first - a.first; });
}
/** Лист «Клиенты» переписываем целиком. Числа пишем числами, чтобы их можно было складывать. */
function writeClients(list) {
  if (!sheet('Клиенты')) SpreadsheetApp.getActive().insertSheet('Клиенты');
  var table = [CLIENT_COLS].concat(list.map(function (c) {
    return ["'" + c.who, "'" + (c.first ? stamp(c.first).slice(0, 16) : ''), "'" + c.invitedBy, c.bought, c.paid, c.cashback, c.bonus, c.spent, c.alfa, c.wonStars, -c.swapped, c.out, c.stars, "'" + c.id];
  }));
  sheet('Клиенты').clearContents(); // чтобы не оставались старые столбцы
  sheet('Клиенты').getRange(1, 1, table.length, CLIENT_COLS.length).setValues(table);
}
/** Лист статистики не должен ломать покупку или бокс. */
function refreshClients() { try { writeClients(clients()); } catch (e) { console.error(e); } }

function game() {
  var row = sheet('Настройки').getDataRange().getDisplayValues().filter(function (r) { return r[0] === 'game'; })[0];
  return row ? JSON.parse(row[1]) : GAME;
}
/** Админа узнаём по ключу оператора или по подписи Telegram. */
function adminOnly(body, key) {
  var secret = PropertiesService.getScriptProperties().getProperty('OPERATOR_KEY') || '';
  if (!(secret.length >= 16 && key === secret) && tgId(body.initData, 86400) !== String(ADMIN_ID)) { Utilities.sleep(1500); refuse('Это может только админ. Откройте из Telegram или войдите по ключу.'); }
}

/** Кто открывал бота и приложение: одна строка на человека. Админа не считаем. */
var VISIT_COLS = ['ID', 'Кто', 'Первый раз', 'Последний раз', 'Открывал приложение, раз', 'Купил ★'];
function visits() {
  var s = sheet('Посещения');
  if (!s) return [];
  return s.getDataRange().getDisplayValues().slice(1).map(function (r, i) {
    return { row: i + 2, id: String(r[0]), who: String(r[1]), first: unstamp(r[2]), last: unstamp(r[3]), visits: Number(r[4]) || 0, bought: Number(r[5]) || 0 };
  });
}
function putVisit(v) {
  var values = [v.id, v.who, stamp(v.first), stamp(v.last), v.visits, v.bought].map(String);
  if (v.row) put(sheet('Посещения').getRange(v.row, 1, 1, values.length), [values]);
  else addRow('Посещения', values);
}
function visit(from, opened) {
  var id = String(from.id), now = Date.now();
  if (id === String(ADMIN_ID)) return;
  if (!sheet('Посещения')) { SpreadsheetApp.getActive().insertSheet('Посещения'); addRow('Посещения', VISIT_COLS); }
  var v = visits().filter(function (x) { return x.id === id; })[0];
  if (!v) v = { row: 0, id: id, first: now, visits: 0, bought: orders().filter(function (o) { return o.tg === id && o.status === 'done'; }).reduce(function (sum, o) { return sum + Number(o.stars); }, 0) };
  v.who = label(from.username, from.first_name, id);
  v.last = now;
  v.visits += opened;
  var isNew = !v.row;
  putVisit(v);
  if (isNew) refreshClients();
}
function stats() {
  var list = visits().sort(function (a, b) { return b.last - a.last; });
  var day = stamp(Date.now()).slice(0, 10), week = Date.now() - 7 * 86400000;
  return {
    total: list.length,
    today: list.filter(function (v) { return stamp(v.last).slice(0, 10) === day; }).length,
    week: list.filter(function (v) { return v.last >= week; }).length,
    buyers: list.filter(function (v) { return v.bought > 0; }).length,
    people: list.slice(0, 200).map(function (v) { return { who: v.who, last: v.last, visits: v.visits, bought: v.bought }; }),
  };
}

function saveGame(body, key) {
  adminOnly(body, key);
  var bad = function () { refuse('Проверьте боксы: цены, призы и шансы (в каждом боксе 100%).'); };
  var positive = function (x) { return typeof x === 'number' && x > 0 && x <= 1000000; };
  if (!Array.isArray(body.boxes) || body.boxes.length !== 5 || !positive(body.alfaPerStar) || !(body.minWithdraw >= 15)) bad();
  var boxes = body.boxes.map(function (b, i) {
    if (i ? !(positive(b.price) && b.price % 1 === 0) : b.price !== 0) bad(); // первый бокс всегда бесплатный
    if (!b.prizes || !b.prizes.length || b.prizes.length > 10) bad();
    var sum = 0;
    var prizes = b.prizes.map(function (x) {
      if (['ALFA', 'STAR'].indexOf(x.kind) < 0 || !positive(x.amount) || !positive(x.chance)) bad();
      sum += x.chance;
      return prize(x.kind, x.amount, x.chance);
    });
    if (Math.abs(sum - 100) > 0.001) bad();
    return { on: b.on === true, price: b.price, prizes: prizes };
  });
  var next = { boxes: boxes, alfaPerStar: body.alfaPerStar, minWithdraw: Number(body.minWithdraw) };
  var s = sheet('Настройки'), names = s.getDataRange().getDisplayValues().map(function (r) { return r[0]; });
  var at = names.indexOf('game') + 1 || s.getLastRow() + 1;
  put(s.getRange(at, 1, 1, 2), [['game', JSON.stringify(next)]]);
  return next;
}
/** Всё про боксы решает сервер: приложение только показывает ролик и то, что выпало. */
function wallet(p, body) {
  var user = tgUser(body.initData);
  if (!user) refuse('Боксы и ALFA работают только внутри Telegram.');
  var me = String(user.id), g = game(), w = purse(me);
  w.who = label(user.username, user.first_name, me);
  var show = function () { return { outs: outs().filter(function (o) { return o.tg === me; }).slice(-5).reverse().map(outView), alfa: w.alfa, stars: w.stars, readyAt: w.readyAt, turnover: w.turnover, boxes: g.boxes, alfaPerStar: g.alfaPerStar, minWithdraw: g.minWithdraw }; };
  if (p.length === 1) return show();
  if (p[1] === 'open') {
    var box = g.boxes[body.box];
    if (!box || !box.on) refuse('Этот бокс сейчас закрыт.');
    if (!box.price) {
      if (w.readyAt > Date.now()) refuse('Бесплатный бокс ещё не готов.');
      w.readyAt = Date.now() + 86400000;
    } else {
      if (w.alfa < box.price) refuse('Не хватает ALFA.');
      w.alfa -= box.price;
    }
    var roll = Math.random() * 100, won = box.prizes[box.prizes.length - 1];
    for (var i = 0; i < box.prizes.length; i++) { roll -= box.prizes[i].chance; if (roll < 0) { won = box.prizes[i]; break; } }
    if (won.kind === 'STAR') w.stars += won.amount; else w.alfa += won.amount;
    keep(w);
    log(box.price ? 'Открыл бокс за ' + box.price + ' ALFA' : 'Открыл бесплатный бокс', w.who, 'выпало ' + won.amount + (won.kind === 'STAR' ? ' ★' : ' ALFA'), me);
    refreshClients();
    return { prize: won, wallet: show() };
  }
  if (p[1] === 'withdraw') { withdraw(w, g.minWithdraw, body); return show(); }
  if (p[1] === 'exchange') {
    var got = Math.floor(w.stars * g.alfaPerStar);
    if (!got) refuse('Пока нечего менять.');
    var spent = w.stars;
    w.alfa += got; w.stars = 0;
    keep(w);
    log('Обменял звёзды на ALFA', w.who, spent + ' ★ обменяны на ' + got + ' ALFA', me);
    refreshClients();
    return show();
  }
  refuse('Нет такого адреса.');
}

/** Что написать клиенту после решения по заявке. */
function tell(o, status) {
  if (status === 'payout') note = { tg: o.tg, text: '✅ Заявка №' + o.no + ' подтверждена.\n\n' + o.stars + ' ★ скоро поступят на баланс @' + o.username + '. Спасибо, что выбрали «Менялу»!' };
  if (status === 'rejected') note = { tg: o.tg, text: '❌ Заявка №' + o.no + ' отклонена.' + (o.reason ? '\nПричина: ' + o.reason : '') };
}

/** Кнопки «Одобрить» и «Отклонить» из сообщения бота. Ключ не нужен: админа узнаём по подписи Telegram. */
function decide(id, body) {
  if (tgId(body.initData, 86400) !== String(ADMIN_ID)) refuse('Это может только админ. Откройте кнопкой из сообщения бота.');
  var o = find(fresh(), id);
  if (!body.decision) return view(o);
  var to = { approve: 'payout', reject: 'rejected', done: 'done' }[body.decision];
  if (!to || MOVES[o.status].indexOf(to) < 0) refuse('Заявка уже изменилась, откройте её заново.');
  if (to === 'rejected') {
    var reason = String(body.reason || '').replace(/\s+/g, ' ').trim();
    if (reason.length < 3 || reason.length > 200) refuse('Напишите причину отказа, от 3 до 200 знаков.');
    o.reason = reason;
    put(sheet('Заявки').getRange(o.row, COLS.indexOf('reason') + 1), [[reason]]);
  }
  var result = move(o, to, 'admin');
  tell(o, to);
  return result;
}

/** Адрес TON: 48 символов и контрольная сумма CRC16. */
function tonAddress(s) {
  if (!/^(UQ|EQ)[A-Za-z0-9_+\/-]{46}$/.test(s)) return false;
  var b = Utilities.base64DecodeWebSafe(s.replace(/\+/g, '-').replace(/\//g, '_')).map(function (x) { return x & 255; });
  var crc = 0;
  for (var i = 0; i < 34; i++) {
    crc ^= b[i] << 8;
    for (var k = 0; k < 8; k++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc === ((b[34] << 8) | b[35]);
}

function create(body) {
  var username = String(body.username || '').trim().replace(/^@/, ''), stars = Number(body.stars);
  if (!/^[a-z][a-z0-9_]{4,31}$/i.test(username)) refuse('Проверьте @username.');
  if (!(stars % 1 === 0 && stars >= 50 && stars <= 999999)) refuse('Минимум 50 звёзд.');
  var s = settings();
  if (!s.operator || !tonAddress(s.wallet)) refuse('Оператор отошёл, заявки пока не принимаем.');
  var list = fresh(), now = Date.now(), user = tgUser(body.initData);
  // Адресов клиентов Google не показывает, поэтому предел общий.
  if (list.filter(function (o) { return o.status === 'wait'; }).length >= 100 || list.filter(function (o) { return Number(o.created) > now - 3600000; }).length >= 60) refuse('Слишком много заявок подряд, попробуйте позже.');
  var cents = Math.ceil(Math.round(stars * s.starUsd * 1e6) / 1e4);
  var taken = {};
  list.forEach(function (o) { if (['wait', 'check', 'dispute'].indexOf(o.status) >= 0) taken[o.amount] = true; });
  var free = [];
  for (var t = 1; t <= 99; t++) { var a = ((cents * 100 + t) / 1e4).toFixed(4); if (!taken[a]) free.push(a); }
  if (!free.length) refuse('Слишком много одинаковых заявок, попробуйте через пару минут.');
  var o = {
    id: Utilities.getUuid(), no: String(1048 + list.length), created: String(now), deadline: String(now + s.minutes * 60000), username: username,
    stars: String(stars), amount: free[Math.floor(Math.random() * free.length)], wallet: s.wallet, status: 'wait',
    ref: '', updated: String(now), tg: user ? String(user.id) : '', client: user ? label(user.username, user.first_name, user.id) : '',
  };
  var mine = o.tg && friends().filter(function (f) { return f.id === o.tg; })[0];
  if (mine) o.ref = mine.ref;
  addRow('Заявки', COLS.map(function (c) { return TIMES.indexOf(c) < 0 ? o[c] || '' : stamp(o[c]); }));
  return view(o);
}

/** Кто по чьей ссылке пришёл. Первые столбцы для человека, ID нужны скрипту. Лист создаётся сам. */
var FRIEND_COLS = ['Когда пришёл', 'Кто пригласил', 'Кого пригласил', 'Друг купил ★', 'Начислено пригласившему ALFA', 'ID пригласившего', 'ID друга', 'username друга', 'Имя друга'];
function friends() {
  var s = sheet('Рефералы');
  if (!s) return [];
  return s.getDataRange().getDisplayValues().slice(1).map(function (r, i) {
    return { row: i + 2, when: unstamp(r[0]), bought: Number(r[3]) || 0, earned: Number(String(r[4] || '').replace(',', '.')) || 0, ref: String(r[5] || ''), id: String(r[6] || ''), username: String(r[7] || ''), name: String(r[8] || '') };
  });
}
/** Имя пишет сам человек: без «=» и «+» в начале таблица не примет его за формулу. */
/**
 * Вывод выигранных звёзд. Списываем сразу при заявке, чтобы их нельзя было ещё и обменять;
 * админ отправляет звёзды через Fragment и отмечает «выдано», при отказе они возвращаются.
 */
var OUT_COLS = ['id', '№', 'Когда', 'ID клиента', 'Клиент', 'Получатель', 'Звёзд', 'Статус', 'Изменена'];
var OUT_MIN = 50; // меньше на Fragment не купить
function outs() {
  var s = sheet('Выводы');
  if (!s) return [];
  return s.getDataRange().getDisplayValues().slice(1).map(function (r, i) {
    return { row: i + 2, id: String(r[0]), no: Number(r[1]), created: unstamp(r[2]), tg: String(r[3]), who: String(r[4]), username: String(r[5]), stars: Number(r[6]) || 0, status: String(r[7]) };
  }).filter(function (o) { return o.id; });
}
function outView(o) { return { id: o.id, no: o.no, created: o.created, who: o.who, username: o.username, stars: o.stars, status: o.status }; }
function withdraw(w, min, body) {
  var username = String(body.username || '').trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) refuse('Укажите username получателя: от 5 до 32 латинских букв, цифр и «_».');
  var stars = Math.floor(w.stars);
  if (stars < Math.max(OUT_MIN, min)) refuse('Вывод от ' + Math.max(OUT_MIN, min) + ' ★.');
  if (!sheet('Выводы')) { SpreadsheetApp.getActive().insertSheet('Выводы').hideSheet(); addRow('Выводы', OUT_COLS); }
  var now = Date.now(), o = { id: Utilities.getUuid(), no: 1 + outs().length, created: now, tg: w.tg, who: w.who, username: username, stars: stars, status: 'wait' };
  w.stars -= stars;
  keep(w);
  addRow('Выводы', [o.id, o.no, stamp(now), o.tg, o.who, o.username, o.stars, o.status, stamp(now)]);
  log('Вывод №' + o.no + ': заявка', o.who, o.stars + ' ★ для @' + o.username, o.tg);
  refreshClients();
  note = { tg: o.tg, text: '⏳ Заявка на вывод №' + o.no + ' принята: ' + o.stars + ' ★ для @' + o.username + '. Напишем, когда отправим.', admin: {
    chat_id: String(ADMIN_ID),
    text: '⭐ Вывод звёзд №' + o.no + '\nКлиент: ' + o.who + ' · ID ' + o.tg + '\nОтправить: ' + o.stars + ' ★\nПолучатель: @' + o.username,
    reply_markup: JSON.stringify({ inline_keyboard: [[{ text: 'Открыть выводы', web_app: { url: SITE + '?v=8#out' } }]] }),
  } };
}
/** Список выводов для админа и решение по одному из них. */
function payouts(id, body, key) {
  adminOnly(body, key);
  if (id) {
    var o = outs().filter(function (x) { return x.id === id; })[0];
    if (!o) refuse('Заявка на вывод не найдена.');
    if (o.status !== 'wait') refuse('По этой заявке решение уже есть, обновите список.');
    if (body.decision !== 'done' && body.decision !== 'reject') refuse('Нет такого решения.');
    var done = body.decision === 'done';
    o.status = done ? 'done' : 'rejected';
    put(sheet('Выводы').getRange(o.row, 8, 1, 2), [[o.status, stamp(Date.now())]]);
    if (!done) { var w = purse(o.tg); w.stars += o.stars; keep(w); }
    log('Вывод №' + o.no + (done ? ': выдано' : ': отклонён'), 'Админ', o.stars + ' ★ для @' + o.username, o.tg);
    refreshClients();
    note = { tg: o.tg, text: done ? '✅ Отправили ' + o.stars + ' ★ на @' + o.username + '. Спасибо, что играете в «Меняле»!' : '❌ Вывод №' + o.no + ' отклонён. ' + o.stars + ' ★ вернулись на ваш баланс.' };
  }
  return outs().sort(function (a, b) { return (b.status === 'wait') - (a.status === 'wait') || b.created - a.created; }).slice(0, 100).map(outView);
}
function clean(name) { return String(name || '').replace(/^[\s=+]+/, '').slice(0, 40); }
function label(username, name, id) {
  var u = String(username || '').replace(/\W/g, ''), n = clean(name);
  if (u) return '@' + u + (n && n !== u ? ' (' + n + ')' : '');
  return n || 'ID ' + id;
}
/** Имя пригласившего спрашиваем у Telegram: по ссылке приходит только его ID. */
function inviter(id) {
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  try {
    var data = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getChat', { method: 'post', payload: { chat_id: id }, muteHttpExceptions: true }).getContentText());
    if (data.ok) return label(data.result.username, data.result.first_name, id);
  } catch (e) { console.error('Telegram не назвал пригласившего'); }
  return 'ID ' + id;
}
function friendRow(when, ref, id, username, name, who) {
  return [stamp(when), who || inviter(ref), label(username, name, id), 0, 0, ref, id, username, name];
}
/** Один раз переписывает старый лист (id, ref, username, name, when) в понятный вид. */
function tidy() {
  var s = sheet('Рефералы');
  if (!s) return;
  var rows = s.getDataRange().getDisplayValues();
  if (rows[0][0] !== 'id') return;
  var next = [FRIEND_COLS].concat(rows.slice(1).map(function (r) { return friendRow(unstamp(r[4]), r[1], r[0], r[2], r[3]); }));
  put(s.getRange(1, 1, next.length, FRIEND_COLS.length), next);
}
/** Засчитывается первое приглашение нового человека: своя ссылка и уже покупавшие не считаются. */
function addFriend(from, arg) {
  var m = /^ref_(\d{4,15})$/.exec(arg), id = String(from.id);
  if (!m || m[1] === id) return;
  tidy();
  if (friends().some(function (f) { return f.id === id; }) || orders().some(function (o) { return o.tg === id; })) return;
  if (!sheet('Рефералы')) { SpreadsheetApp.getActive().insertSheet('Рефералы'); addRow('Рефералы', FRIEND_COLS); }
  addRow('Рефералы', friendRow(Date.now(), m[1], id, String(from.username || '').replace(/\W/g, ''), clean(from.first_name)));
}

/** Сообщения боту присылает сам Telegram. Ответ через HtmlService: на обычный ответ скрипта Telegram шлёт сообщение повторно. */
function hook(e) {
  try {
    var secret = PropertiesService.getScriptProperties().getProperty('HOOK_KEY');
    var update = secret && e.parameter.hook === secret ? JSON.parse(e.postData.contents) : null;
    var m = update && update.message, cache = CacheService.getScriptCache();
    if (m && m.chat.type === 'private' && /^\/start(\s|$)/.test(m.text || '') && !cache.get('u' + update.update_id)) {
      cache.put('u' + update.update_id, '1', 21600);
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try { addFriend(m.from, m.text.split(/\s+/)[1] || ''); visit(m.from, 0); } finally { lock.releaseLock(); }
      var from = m.text.split(/\s+/)[1] === 'barsetka' ? '&barsetka' : ''; // из игры сразу к бесплатному боксу
      send('sendMessage', { chat_id: String(m.chat.id), text: 'Добро пожаловать в «Менялу»! Здесь покупают звёзды Telegram за USDT.', reply_markup: JSON.stringify({ inline_keyboard: [[{ text: '⭐ Открыть Менялу', web_app: { url: SITE + '?v=7' + from } }]] }) });
    }
  } catch (err) { console.error(err); }
  return HtmlService.createHtmlOutput('ok');
}

/** Запустите один раз из редактора: Telegram начнёт присылать боту сообщения сюда. */
function setBot() {
  var props = PropertiesService.getScriptProperties(), token = props.getProperty('BOT_TOKEN');
  if (!token) throw new Error('Добавьте BOT_TOKEN в свойства скрипта.');
  var api = function (method, payload) {
    var res;
    try { res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, { method: 'post', payload: payload || {}, muteHttpExceptions: true }); }
    catch (e) { throw new Error('Telegram не ответил, запустите ещё раз.'); }
    var data = JSON.parse(res.getContentText());
    if (!data.ok) throw new Error('Telegram ответил: ' + data.description);
    return data.result;
  };
  var now = api('getWebhookInfo').url;
  // Чужой обработчик не трогаем: у бота может быть своя программа.
  if (now && now.indexOf(EXEC) !== 0) throw new Error('У бота уже есть другой обработчик (' + now.split('/')[2] + '). Ничего не меняю.');
  var key = props.getProperty('HOOK_KEY') || Utilities.getUuid().replace(/-/g, '');
  props.setProperty('HOOK_KEY', key);
  api('setWebhook', { url: EXEC + '?hook=' + key, allowed_updates: '["message"]', drop_pending_updates: 'true' });
  console.log('Готово: бот отвечает на /start.');
}

function route(path, body, key) {
  var p = path.split('/').filter(String);
  body = body || {};
  if (p[0] === 'config') { var c = settings(); return { starUsd: c.starUsd, minutes: c.minutes, operator: c.operator && tonAddress(c.wallet) }; }
  if (p[0] === 'orders' && p.length === 1) return create(body);
  if (p[0] === 'mine') { // «Мои заявки» одним запросом, а не по запросу на каждую
    var ids = Array.isArray(body.ids) ? body.ids.slice(0, 20) : [], all = fresh();
    return ids.map(function (id) { return all.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean).map(view);
  }
  if (p[0] === 'visit') { var user = tgUser(body.initData); if (user) visit(user, 1); return { ok: true }; }
  if (p[0] === 'stats') { adminOnly(body, key); return stats(); }
  if (p[0] === 'clients') { adminOnly(body, key); var cl = clients(); writeClients(cl); return cl.slice(0, 200); }
  if (p[0] === 'wallet') return wallet(p, body);
  if (p[0] === 'game') return body.boxes ? saveGame(body, key) : game();
  if (p[0] === 'friends') {
    var me = tgId(body.initData);
    if (!me) refuse('Откройте приложение в Telegram, чтобы получить ссылку.');
    return { link: 'https://t.me/' + BOT + '?start=ref_' + me, friends: friends().filter(function (f) { return f.ref === me; }).reverse().slice(0, 100).map(function (f) { return { name: f.name, username: f.username, when: Number(f.when) }; }) };
  }
  if (p[0] === 'orders') {
    var o = find(fresh(), p[1]);
    if (p.length === 2) return view(o);
    if (p[2] === 'cancel' && o.status === 'wait') return move(o, 'closed', 'client');
    if (p[2] === 'paid') {
      if (o.status !== 'wait' && o.status !== 'closed') return view(o); // повторное нажатие не шлёт второе сообщение
      var receipt = String(body.receipt || '');
      // Только JPEG и не больше ~1 МБ: приложение само сжимает скрин до такого.
      if (receipt && !(receipt.indexOf('/9j/') === 0 && receipt.length < 1500000 && /^[A-Za-z0-9+\/=]+$/.test(receipt))) refuse('Не получилось прочитать скрин, прикрепите другой.');
      var moved = move(o, o.status === 'wait' ? 'check' : 'dispute', 'client');
      note = { order: moved, receipt: receipt, from: body.from || {}, tg: o.tg, text: moved.status === 'check'
        ? '⏳ Заявка №' + o.no + ' на рассмотрении.\n' + o.stars + ' ★ для @' + o.username + '.\n\nОператор проверяет оплату. Как только подтвердим, напишем сюда. Повторно переводить не нужно.'
        : '⏳ Заявка №' + o.no + ': оплата отмечена после того, как время вышло.\nОператор разберётся и свяжется с вами. Повторно переводить не нужно.' };
      return moved;
    }
    refuse('С этой заявкой так уже нельзя.');
  }
  if (p[0] === 'admin' && p[1] === 'orders' && p.length === 3) return decide(p[2], body);
  if (p[0] === 'admin' && p[1] === 'outs') return payouts(p[2], body, key);
  if (p[0] === 'operator') {
    // Хозяину ключ не нужен: его узнаём по подписи Telegram. Остальным только по ключу.
    if (tgId(body && body.initData, 86400) !== String(ADMIN_ID)) {
      var secret = PropertiesService.getScriptProperties().getProperty('OPERATOR_KEY') || '';
      if (secret.length < 16) refuse('Ключ оператора ещё не задан в свойствах скрипта.');
      if (key !== secret) { Utilities.sleep(1500); refuse(key ? 'Неверный ключ.' : 'Закройте приложение и откройте его из бота заново.'); }
    }
    if (p.length === 1) {
      var hot = ['check', 'payout', 'dispute'];
      var list = fresh().sort(function (a, b) { return (hot.indexOf(b.status) >= 0) - (hot.indexOf(a.status) >= 0) || b.created - a.created; });
      return { settings: settings(), orders: list.slice(0, 100).map(view) };
    }
    if (p[1] === 'settings') {
      var next = { starUsd: Number(body.starUsd), minutes: Number(body.minutes), wallet: String(body.wallet || '').trim(), operator: body.operator === true };
      if (!(next.starUsd > 0 && next.starUsd < 10)) refuse('Проверьте цену звезды.');
      if (!(next.minutes % 1 === 0 && next.minutes >= 5 && next.minutes <= 120)) refuse('Время на оплату: от 5 до 120 минут.');
      if (next.wallet && !tonAddress(next.wallet)) refuse('В адресе кошелька ошибка.');
      if (next.operator && !next.wallet) refuse('Сначала укажите кошелёк.');
      saveSettings(next);
      return settings();
    }
    if (p[1] === 'orders' && p.length === 3) {
      var x = find(fresh(), p[2]);
      if (body.was !== x.status) refuse('Заявка уже изменилась, обновите страницу.');
      if (MOVES[x.status].indexOf(body.status) < 0) refuse('Такой переход запрещён.');
      var result = move(x, body.status, 'operator');
      tell(x, body.status);
      return result;
    }
  }
  refuse('Нет такого адреса.');
}
