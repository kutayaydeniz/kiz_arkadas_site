// The only server code of the site: the wish book in chapter V sends what she wrote here,
// and it is passed on to you. Nothing secret lives in this file: the keys are Cloudflare
// secrets, set in the dashboard (Workers > kiz-arkadas-site > Settings > Variables and Secrets):
//   TG_TOKEN + TG_CHAT   a Telegram bot's token and your chat id: each wish arrives as a message
//   NTFY_TOPIC           or, instead, a long secret ntfy.sh topic name: each wish arrives as a phone notification
// If a KV namespace is bound as DILEK, every wish is also kept there.
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/dilek') return env.ASSETS.fetch(req);
    const json = (o, s = 200) => new Response(JSON.stringify(o, null, 2), { status: s, headers: { 'content-type': 'application/json; charset=utf-8' } });
    // open /api/dilek?test=1 in a browser to send a test message and see what Telegram answers
    if (req.method === 'GET') {
      if (!url.searchParams.has('test')) return json({ ok: true, not: 'Dilekler buraya POST ile gelir. Denemek için adresin sonuna ?test=1 ekle.' });
      const out = { TG_TOKEN: env.TG_TOKEN ? 'var' : 'YOK', TG_CHAT: env.TG_CHAT ? 'var' : 'YOK', NTFY_TOPIC: env.NTFY_TOPIC ? 'var' : 'yok' };
      if (env.TG_TOKEN && env.TG_CHAT) {
        const r = await fetch(`https://api.telegram.org/bot${String(env.TG_TOKEN).trim()}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: String(env.TG_CHAT).trim(), text: '✅ Dilek defteri bağlantısı çalışıyor.' }) });
        const t = await r.json().catch(() => ({}));
        out.telegram = t.ok ? 'mesaj gönderildi' : ('Telegram hatası: ' + (t.description || r.status));
      }
      return json(out);
    }
    if (req.method !== 'POST') return json({ ok: false }, 405);
    let d;
    try { d = await req.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
    const cut = s => String(s || '').slice(0, 4000);
    const text = (d.tekrar ? '📖 Dilek defteri (yeniden yazdı)' : '📖 Dilek defteri') + '\n\n✦ Yeni yıldan dilediklerim:\n' + (cut(d.dilekler) || '—') +
      '\n\n✦ Yazmak istediklerim:\n' + (cut(d.yazmak) || '—') + '\n\n' + cut(d.zaman).slice(0, 40);
    const jobs = [];
    if (env.TG_TOKEN && env.TG_CHAT) jobs.push(fetch(`https://api.telegram.org/bot${String(env.TG_TOKEN).trim()}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: String(env.TG_CHAT).trim(), text }) }));
    if (env.NTFY_TOPIC) jobs.push(fetch('https://ntfy.sh/' + env.NTFY_TOPIC, { method: 'POST', headers: { Title: 'Dilek defteri' }, body: text }));
    if (env.DILEK) jobs.push(env.DILEK.put('dilek:' + Date.now(), text));
    const res = await Promise.allSettled(jobs);
    const ok = res.some(r => r.status === 'fulfilled' && (!r.value || r.value.ok !== false));
    return new Response(JSON.stringify({ ok, sent: jobs.length }), { status: ok ? 200 : 502, headers: { 'content-type': 'application/json' } });
  },
};
