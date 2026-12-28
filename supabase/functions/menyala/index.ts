import postgres from 'npm:postgres@3.4.5';
import { app } from './app.ts';

/** Секреты задаются в панели Supabase и в репозиторий не попадают. */
const env = (k: string) => Deno.env.get(k) ?? '';
const sql = postgres(env('SUPABASE_DB_URL'), { prepare: false, max: 3 });
const bot = env('MENYALA_BOT_TOKEN'), chat = env('MENYALA_OPERATOR_CHAT');

/** Бот пишет оператору. Не настроен или не ответил: заявка всё равно видна на странице оператора. */
async function notify(text: string) {
  if (!bot || !chat) return;
  await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(5000),
  });
}
Deno.serve(app({ sql, key: env('MENYALA_OPERATOR_KEY'), notify }));
