/*
 * Vercel serverless function: /api/leads.js
 * Receives the funnel form and forwards it to the n8n funnel workflow, so the n8n address
 * stays private and there are no browser CORS problems.
 *
 * Vercel setup: Project > Settings > Environment Variables (Production), add
 *   N8N_FUNNEL_WEBHOOK = https://analytiqfunnell.app.n8n.cloud/webhook/analytiq-funnel
 * then redeploy. (N8N_WEBHOOK_URL is also accepted as an alternative name.)
 *
 * CommonJS version. If package.json contains "type": "module", change the first line to
 * `export default async function handler(req, res) {` and delete the last line.
 */
async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const url = (process.env.N8N_FUNNEL_WEBHOOK || process.env.N8N_WEBHOOK_URL || '').trim();
  if (!url) {
    console.error('leads: N8N_FUNNEL_WEBHOOK is not set');
    return res.status(500).json({ ok: false, error: 'Form submissions are not configured. Set the N8N_FUNNEL_WEBHOOK environment variable and redeploy.' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body && typeof body === 'object' ? body : {};

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const data = await r.json().catch(() => ({}));

    if (!r.ok || data.ok === false) {
      // Shows in Vercel > Logs, so you can see exactly what n8n answered.
      console.error('leads: n8n replied', r.status, JSON.stringify(data));
      return res.status(r.status === 422 ? 422 : 502).json({
        ok: false,
        error: data.error || 'We could not save your details. Please try WhatsApp instead.'
      });
    }
    return res.status(200).json({ ok: true, redirectUrl: data.redirectUrl, ref: data.ref });
  } catch (e) {
    console.error('leads: request to n8n failed', e && e.name, e && e.message);
    return res.status(504).json({ ok: false, error: 'That took too long. Please try again or use WhatsApp.' });
  } finally {
    clearTimeout(timer);
  }
}
module.exports = handler;
