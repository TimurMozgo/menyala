/** Повторяет запрос, но следующий только после ответа на прошлый: медленный сервер не получает очередь. */
export function poll(run: () => Promise<unknown>, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout>, stopped = false;
  const tick = () => { timer = setTimeout(() => { void run().catch(() => {}).then(() => { if (!stopped) tick(); }); }, ms); };
  tick();
  return () => { stopped = true; clearTimeout(timer); };
}
