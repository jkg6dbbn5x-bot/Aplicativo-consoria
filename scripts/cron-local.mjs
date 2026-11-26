// Agendador para rodar no seu computador ou num servidor sem cron:
//   APP_URL=http://localhost:3000 CRON_SECRET=... npm run cron:local
const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const every = Number(process.env.CRON_INTERVAL_SECONDS || 60) * 1000;
const headers = process.env.CRON_SECRET ? { Authorization: `Bearer ${process.env.CRON_SECRET}` } : {};

async function tick() {
  try {
    const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers });
    const body = await res.json().catch(() => ({}));
    console.log(new Date().toISOString(), res.status, JSON.stringify(body));
  } catch (e) {
    console.error(new Date().toISOString(), "falhou:", e.message);
  }
}

tick();
setInterval(tick, every);
