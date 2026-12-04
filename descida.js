// =========================================================
//  DESCIDA — um mapa do seu inconsciente (TRILUMEN)
//  Teste gratuito "Qual mecanismo de defesa comanda a sua vida?"
//  Guarda o contato de quem fez o teste (lead), o resultado
//  e se a pessoa clicou para desbloquear o mapa completo.
//  O teste roda todo no navegador (public/descida.html).
// =========================================================
import rateLimit from 'express-rate-limit';

const so = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
const MECANISMOS = ['recalque', 'projecao', 'racionalizacao', 'formacao', 'deslocamento', 'cisao'];

export async function initDescida(pool) {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS descida_leads (
      id SERIAL PRIMARY KEY,
      nome TEXT, email TEXT, whatsapp TEXT,
      principal TEXT, pontos JSONB, respostas JSONB,
      quer_mapa BOOLEAN DEFAULT false, quer_mapa_em TIMESTAMPTZ,
      origem TEXT, consentimento TEXT,
      criado_em TIMESTAMPTZ DEFAULT now());
    CREATE INDEX IF NOT EXISTS descida_leads_email ON descida_leads (lower(email));
  `);
}

export function registrarDescida(app, { pool, adminKey }) {
  const limite = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Muitas tentativas. Espere alguns minutos.' } });

  app.get(['/descida', '/teste'], (req, res, next) => {
    const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    res.redirect('/descida.html' + qs);
  });

  // quem terminou o teste deixa o contato e recebe o resultado
  app.post('/api/descida/lead', limite, async (req, res) => {
    try {
      const b = req.body || {};
      const nome = so(b.nome, 80);
      const email = so(b.email, 120).toLowerCase();
      const whatsapp = so(b.whatsapp, 20).replace(/\D/g, '');
      if (nome.split(/\s+/).filter(x => x.length > 1).length < 2) return res.status(400).json({ error: 'Escreva seu nome completo (nome e sobrenome).' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Confira seu e-mail.' });
      if (whatsapp.length < 10 || whatsapp.length > 13) return res.status(400).json({ error: 'Confira seu WhatsApp com DDD.' });
      if (!b.consentimento) return res.status(400).json({ error: 'Marque a autorização para receber seu resultado.' });
      const pontos = {};
      for (const m of MECANISMOS) pontos[m] = Math.max(0, Math.min(100, Number(b.pontos && b.pontos[m]) || 0));
      const principal = MECANISMOS.includes(b.principal) ? b.principal : null;
      const respostas = Array.isArray(b.respostas) ? b.respostas.slice(0, 20).map(n => Number(n) || 0) : [];
      if (!pool) return res.json({ ok: true, id: null });
      const r = await pool.query(
        `INSERT INTO descida_leads (nome, email, whatsapp, principal, pontos, respostas, origem, consentimento)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [nome, email, whatsapp, principal, JSON.stringify(pontos), JSON.stringify(respostas), so(b.origem, 120) || null,
         'Autorizou receber o resultado e conteúdos da DESCIDA/TRILUMEN em ' + new Date().toISOString()]);
      res.json({ ok: true, id: r.rows[0].id });
    } catch (e) { res.status(500).json({ error: 'Não consegui salvar agora. Tente de novo.' }); }
  });

  // clique em "desbloquear o mapa completo" (mede a intenção de compra)
  app.post('/api/descida/quero', limite, async (req, res) => {
    try {
      const id = Number(req.body && req.body.id) || 0;
      if (pool && id) await pool.query('UPDATE descida_leads SET quer_mapa = true, quer_mapa_em = COALESCE(quer_mapa_em, now()) WHERE id = $1', [id]);
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: 'Falha ao registrar.' }); }
  });

  // números e lista para a equipe (cabeçalho x-admin-key = ADMIN_KEY)
  app.get('/api/descida/leads', async (req, res) => {
    if (!adminKey || req.headers['x-admin-key'] !== adminKey) return res.status(401).json({ error: 'Sem acesso.' });
    if (!pool) return res.json({ resumo: {}, leads: [] });
    const [resumo, porMec, leads] = await Promise.all([
      pool.query(`SELECT count(*)::int AS testes, count(*) FILTER (WHERE quer_mapa)::int AS querem_mapa,
                         count(*) FILTER (WHERE criado_em > now() - interval '24 hours')::int AS ultimas_24h FROM descida_leads`),
      pool.query('SELECT principal, count(*)::int AS n FROM descida_leads GROUP BY principal ORDER BY n DESC'),
      pool.query('SELECT id, nome, email, whatsapp, principal, quer_mapa, origem, criado_em FROM descida_leads ORDER BY id DESC LIMIT 500')
    ]);
    res.json({ resumo: resumo.rows[0], por_mecanismo: porMec.rows, leads: leads.rows });
  });
}
