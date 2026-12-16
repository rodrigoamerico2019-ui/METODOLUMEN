// =========================================================
//  DESCIDA — um mapa do seu inconsciente (TRILUMEN)
//  1. Teste gratuito (public/descida.html) → guarda o contato (lead)
//     e envia o relatório parcial por e-mail.
//  2. "Destravar as chaves" por R$ 14,90 → cobrança única no Asaas
//     (Pix ou cartão). O webhook confirma e libera na hora: mapa
//     completo + as chaves de cada defesa + as 47 ferramentas.
//  O resultado é aberto pelo link secreto /descida.html?r=TOKEN.
// =========================================================
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import { ORDEM, MEC, CHAVE_MESTRA, FERRAMENTAS } from './descida-conteudo.js';
import { gerarMapaPdf } from './descida-pdf.js';

export const DESCIDA_PRECO = 14.90;
const so = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BASE = () => String(process.env.DESCIDA_URL || 'https://trilumen.com.br').replace(/\/$/, '');

function cpfValido(c) {
  c = String(c || '').replace(/\D/g, '');
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let s = 0; for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}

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
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS token TEXT UNIQUE;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS cpf TEXT;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS asaas_payment TEXT;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS fatura_url TEXT;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS pago BOOLEAN DEFAULT false;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS pago_em TIMESTAMPTZ;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS valor NUMERIC;
    ALTER TABLE descida_leads ADD COLUMN IF NOT EXISTS email_enviado_em TIMESTAMPTZ;
  `);
}

// ranking pela pontuação (mesma regra do teste no navegador)
function ranking(pontos) {
  return ORDEM.slice().sort((a, b) => (pontos[b] || 0) - (pontos[a] || 0) || ORDEM.indexOf(a) - ORDEM.indexOf(b));
}
const LIVRE = k => { const m = MEC[k]; return { nome: m.nome, frase: m.frase, oque: m.oque, vida: m.vida, protege: m.protege, custo: m.custo, pergunta: m.pergunta }; };

// o que a pessoa vê: parte grátis sempre; o mapa completo só depois de pago
function montarResultado(lead) {
  const pontos = lead.pontos || {};
  const rank = ranking(pontos);
  const out = {
    nome: so(lead.nome).split(/\s+/)[0], principal: rank[0], pago: !!lead.pago, preco: DESCIDA_PRECO,
    aguardando: !!lead.asaas_payment && !lead.pago,
    rank: rank.map(k => ({ pct: Number(pontos[k]) || 0 })),
    mec: LIVRE(rank[0])
  };
  if (lead.pago) {
    out.completo = {
      defesas: rank.map((k, i) => ({ chave_id: k, pct: Number(pontos[k]) || 0, posicao: i + 1, ...MEC[k] })),
      mestra: CHAVE_MESTRA,
      ferramentas: FERRAMENTAS
    };
  }
  return out;
}

export function registrarDescida(app, { pool, adminKey, asaas, asaasOn, mailer }) {
  const limite = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Muitas tentativas. Espere alguns minutos.' } });
  const memoria = new Map(); // só para testar sem banco (local)
  let seq = 0;

  const db = {
    async criar(d) {
      if (!pool) { const l = { id: ++seq, ...d, pago: false }; memoria.set(d.token, l); return l; }
      const r = await pool.query(
        `INSERT INTO descida_leads (nome, email, whatsapp, principal, pontos, respostas, origem, consentimento, token)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [d.nome, d.email, d.whatsapp, d.principal, JSON.stringify(d.pontos), JSON.stringify(d.respostas), d.origem, d.consentimento, d.token]);
      return r.rows[0];
    },
    async porToken(t) {
      if (!t || !/^[a-f0-9]{32,64}$/.test(t)) return null;
      if (!pool) return memoria.get(t) || null;
      return (await pool.query('SELECT * FROM descida_leads WHERE token = $1', [t])).rows[0] || null;
    },
    async porId(id) {
      if (!pool) return [...memoria.values()].find(l => l.id === id) || null;
      return (await pool.query('SELECT * FROM descida_leads WHERE id = $1', [id])).rows[0] || null;
    },
    async atualizar(id, campos) {
      if (!pool) { const l = await db.porId(id); if (l) Object.assign(l, campos); return; }
      const ks = Object.keys(campos);
      await pool.query(`UPDATE descida_leads SET ${ks.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...ks.map(k => campos[k])]);
    }
  };

  async function enviarEmail(para, assunto, html, texto, anexos) {
    const t = mailer && mailer();
    if (!t) { console.log(`  [descida] e-mail não configurado — "${assunto}" para ${para}${anexos ? ' (com PDF)' : ''}`); return false; }
    try {
      await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: para, subject: assunto, html, text: texto, attachments: anexos });
      return true;
    } catch (e) { console.error('  [descida] e-mail:', e.message); return false; }
  }

  function moldura(conteudo) {
    return `<div style="background:#EFE1CF;padding:28px 14px;font-family:Montserrat,Arial,Helvetica,sans-serif">
      <div style="max-width:560px;margin:0 auto;background:#F7EEE2;border:1px solid #E9CDB5;border-radius:16px;padding:28px 24px;color:#3B2228">
        <p style="text-align:center;margin:0 0 6px"><img src="${BASE()}/descida-nina.png" alt="Nina Américo" width="58" style="width:58px;height:auto"></p>
        <p style="text-align:center;letter-spacing:6px;color:#5A1420;font-size:13px;margin:0;font-family:Georgia,serif">DESCIDA</p>
        <p style="text-align:center;letter-spacing:2px;color:#A8733A;font-size:10px;margin:4px 0 22px">UM MAPA DO SEU INCONSCIENTE · COM NINA AMÉRICO</p>
        ${conteudo}
        <p style="font-size:11px;color:#8a6d6a;line-height:1.6;margin-top:28px;border-top:1px solid #E9CDB5;padding-top:14px">
          Ferramenta de autoconhecimento inspirada na teoria psicanalítica. Não é diagnóstico e não substitui terapia.
          Em sofrimento intenso, ligue 188 (CVV, 24h, gratuito).</p>
      </div></div>`;
  }
  const botao = (url, txt) => `<p style="text-align:center;margin:26px 0 6px"><a href="${url}" style="background:#5A1420;color:#F7EEE2;text-decoration:none;font-weight:bold;padding:15px 26px;border-radius:12px;display:inline-block">${txt}</a></p>`;

  async function emailRelatorio(lead) {
    const m = MEC[lead.principal]; if (!m) return;
    const nome = esc(so(lead.nome).split(/\s+/)[0]);
    const link = `${BASE()}/descida.html?r=${lead.token}`;
    const html = moldura(`
      <p style="font-size:15px;line-height:1.6">${nome}, este é o seu relatório.</p>
      <p style="text-align:center;font-size:11px;letter-spacing:3px;color:#9a7b78;margin:22px 0 4px">O MECANISMO QUE MAIS AGE EM VOCÊ</p>
      <p style="text-align:center;font-size:32px;color:#5A1420;margin:0;font-family:Georgia,serif">${esc(m.nome)}</p>
      <p style="text-align:center;font-style:italic;font-size:18px;line-height:1.5;font-family:Georgia,serif;margin:18px 6px">${esc(m.frase)}</p>
      <p style="font-size:14px;line-height:1.7;color:#4a2f35">${esc(m.oque)}</p>
      <p style="font-size:12px;letter-spacing:2px;color:#A8733A;margin-top:20px">COMO APARECE NA SUA VIDA</p>
      <ul style="font-size:14px;line-height:1.7;color:#4a2f35;padding-left:18px">${m.vida.map(v => `<li>${esc(v)}</li>`).join('')}</ul>
      <p style="font-size:12px;letter-spacing:2px;color:#A8733A;margin-top:20px">O PREÇO QUE VOCÊ PAGA</p>
      <p style="font-size:14px;line-height:1.7;color:#4a2f35">${esc(m.custo)}</p>
      <div style="border:1px solid #D9A66B;background:#FBF4EA;border-radius:14px;padding:18px;margin-top:24px;text-align:center">
        <p style="font-size:15px;margin:0 0 8px"><b>🔒 Outras 5 defesas continuam trancadas.</b></p>
        <p style="font-size:13px;line-height:1.6;color:#6D5157;margin:0">São elas que fazem você mudar e voltar sempre ao mesmo ponto.
          As chaves para romper cada uma, e as 47 ferramentas, estão no seu mapa completo, por R$ 14,90.</p>
        ${botao(link, 'Destravar minhas chaves')}
      </div>`);
    const texto = `${so(lead.nome).split(/\s+/)[0]}, o mecanismo que mais age em você é ${m.nome}.\n\n${m.frase}\n\n${m.oque}\n\nSuas outras 5 defesas continuam trancadas. Destrave as chaves e as 47 ferramentas por R$ 14,90: ${link}\n\nNão é diagnóstico e não substitui terapia. CVV 188.`;
    const ok = await enviarEmail(lead.email, `${so(lead.nome).split(/\s+/)[0]}, seu mapa da DESCIDA: ${m.nome}`, html, texto);
    if (ok) await db.atualizar(lead.id, { email_enviado_em: new Date() }).catch(() => {});
  }

  async function emailAcesso(lead) {
    const nome = esc(so(lead.nome).split(/\s+/)[0]);
    const link = `${BASE()}/descida.html?r=${lead.token}`;
    const html = moldura(`
      <p style="font-size:22px;text-align:center;font-family:Georgia,serif;color:#5A1420;margin:6px 0 14px">Suas chaves estão liberadas.</p>
      <p style="font-size:15px;line-height:1.7">${nome}, o pagamento foi confirmado. Em anexo está o seu <b>Mapa da Psique</b>:
        um PDF pessoal e navegável, feito a partir das suas respostas e cruzado com os 47 mecanismos de defesa.</p>
      <p style="font-size:14px;line-height:1.7;color:#4a2f35">Toque nos círculos do mapa para descer até cada defesa. Lá estão a origem, os sinais do corpo,
        as chaves para romper, as armadilhas da sua mente, as áreas da vida em que você paga o preço e um plano de 4 semanas.</p>
      ${botao(link, 'Abrir meu mapa completo online')}
      <p style="font-size:12px;color:#9a7b78;text-align:center;line-height:1.6">Guarde este e-mail: este link é o seu acesso pessoal. Não compartilhe.</p>`);
    let anexos;
    try { anexos = [{ filename: nomeArquivo(lead), content: await gerarMapaPdf({ nome: lead.nome, pontos: lead.pontos || {} }), contentType: 'application/pdf' }]; }
    catch (e) { console.error('  [descida] pdf:', e.message); }
    await enviarEmail(lead.email, 'Seu Mapa da Psique chegou 🔓', html,
      `${so(lead.nome).split(/\s+/)[0]}, pagamento confirmado. Seu Mapa da Psique está em anexo. Versão online: ${link}\nGuarde este link: ele é o seu acesso pessoal.`, anexos);
  }

  const liberando = new Set(); // evita liberar duas vezes (webhook e conferência ao mesmo tempo)
  async function liberar(lead, valor) {
    if (!lead || lead.pago || liberando.has(lead.id)) return;
    liberando.add(lead.id);
    const atual = await db.porId(lead.id).catch(() => null);
    if (atual && atual.pago) { liberando.delete(lead.id); return; }
    await db.atualizar(lead.id, { pago: true, pago_em: new Date(), valor: valor ?? DESCIDA_PRECO });
    liberando.delete(lead.id);
    console.log(`  [descida] ${valor === 0 ? 'cortesia liberada' : 'pagamento confirmado'}: lead ${lead.id}`);
    await emailAcesso(lead);
  }

  const nomeArquivo = lead => 'Mapa-da-Psique-' + (so(lead.nome).split(/\s+/)[0] || 'DESCIDA').normalize('NFD').replace(/[^\w-]/g, '') + '.pdf';

  // o PDF navegável (só para quem pagou)
  app.get('/api/descida/pdf/:token', async (req, res) => {
    try {
      const lead = await db.porToken(req.params.token);
      if (!lead) return res.status(404).send('Mapa não encontrado.');
      const conferido = await conferirPagamento(lead);
      if (!conferido.pago) return res.status(402).send('Destrave as chaves para baixar o seu Mapa da Psique.');
      Object.assign(lead, conferido);
      const pdf = await gerarMapaPdf({ nome: lead.nome, pontos: lead.pontos || {}, data: lead.pago_em ? new Date(lead.pago_em) : new Date() });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${req.query.ver ? 'inline' : 'attachment'}; filename="${nomeArquivo(lead)}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdf);
    } catch (e) { console.error('  [descida] pdf:', e.message); res.status(500).send('Não consegui gerar o PDF agora.'); }
  });

  app.get(['/descida', '/teste'], (req, res) => {
    const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    res.redirect('/descida.html' + qs);
  });

  // quem terminou o teste deixa o contato, recebe o relatório por e-mail e o link secreto
  app.post('/api/descida/lead', limite, async (req, res) => {
    try {
      const b = req.body || {};
      const nome = so(b.nome, 80).replace(/\s+/g, ' ');
      const email = so(b.email, 120).toLowerCase();
      const whatsapp = so(b.whatsapp, 20).replace(/\D/g, '');
      if (nome.split(' ').filter(x => x.length > 1).length < 2) return res.status(400).json({ error: 'Escreva seu nome completo (nome e sobrenome).' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Confira seu e-mail.' });
      if (whatsapp.length < 10 || whatsapp.length > 13) return res.status(400).json({ error: 'Confira seu WhatsApp com DDD.' });
      if (!b.consentimento) return res.status(400).json({ error: 'Marque a autorização para receber seu resultado.' });
      const pontos = {};
      for (const m of ORDEM) pontos[m] = Math.max(0, Math.min(100, Number(b.pontos && b.pontos[m]) || 0));
      const respostas = Array.isArray(b.respostas) ? b.respostas.slice(0, 20).map(n => Number(n) || 0) : [];
      const lead = await db.criar({
        nome, email, whatsapp, pontos, respostas, principal: ranking(pontos)[0],
        origem: so(b.origem, 120) || null, token: crypto.randomBytes(20).toString('hex'),
        consentimento: 'Autorizou receber o resultado e conteúdos da DESCIDA/TRILUMEN em ' + new Date().toISOString()
      });
      // cortesia: e-mails em DESCIDA_CORTESIA (separados por vírgula) recebem o mapa completo sem pagar
      const cortesia = String(process.env.DESCIDA_CORTESIA || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
      if (cortesia.includes(email)) {
        await emailRelatorio(lead).catch(() => {});
        await liberar(lead, 0);
        const atual = await db.porId(lead.id);
        return res.json({ ok: true, token: lead.token, resultado: montarResultado(atual) });
      }
      emailRelatorio(lead).catch(() => {});
      res.json({ ok: true, token: lead.token, resultado: montarResultado(lead) });
    } catch (e) { console.error('  [descida] lead:', e.message); res.status(500).json({ error: 'Não consegui salvar agora. Tente de novo.' }); }
  });

  // confere direto no Asaas se a cobrança já foi paga (não depende só do webhook)
  const ultimaConsulta = new Map();
  async function conferirPagamento(lead) {
    if (!lead || lead.pago || !lead.asaas_payment || !asaasOn) return lead;
    const agora = Date.now();
    if (agora - (ultimaConsulta.get(lead.id) || 0) < 8000) return lead;
    ultimaConsulta.set(lead.id, agora);
    try {
      const pg = await asaas('/payments/' + lead.asaas_payment);
      if (['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(pg.status)) {
        console.log(`  [descida] pagamento conferido no Asaas (${pg.status}): lead ${lead.id}`);
        await liberar(lead, Number(pg.value) || DESCIDA_PRECO);
        return await db.porId(lead.id);
      }
    } catch (e) { console.error('  [descida] conferir pagamento:', e.message); }
    return lead;
  }

  // abre o resultado pelo link secreto (o mesmo do e-mail)
  app.get('/api/descida/r/:token', async (req, res) => {
    try {
      let lead = await db.porToken(req.params.token);
      if (!lead) return res.status(404).json({ error: 'Resultado não encontrado.' });
      lead = await conferirPagamento(lead);
      res.json(montarResultado(lead));
    } catch (e) { res.status(500).json({ error: 'Falha ao abrir o resultado.' }); }
  });

  // "destravar minhas chaves": cria a cobrança única de R$ 14,90 (Pix ou cartão) no Asaas
  app.post('/api/descida/comprar', limite, async (req, res) => {
    try {
      const lead = await db.porToken(so(req.body && req.body.token, 80));
      if (!lead) return res.status(404).json({ error: 'Faça o teste primeiro.' });
      if (lead.pago) return res.json({ ok: true, pago: true });
      await db.atualizar(lead.id, { quer_mapa: true, quer_mapa_em: lead.quer_mapa_em || new Date() });
      if (lead.fatura_url) return res.json({ ok: true, url: lead.fatura_url });
      const cpf = so(req.body && req.body.cpf, 20).replace(/\D/g, '');
      if (!cpfValido(cpf)) return res.status(400).json({ error: 'Confira o seu CPF.' });
      if (!asaasOn) return res.status(503).json({ error: 'O pagamento está sendo ativado. Tente de novo em alguns minutos.' });
      const cust = await asaas('/customers', 'POST', {
        name: lead.nome, email: lead.email, cpfCnpj: cpf, mobilePhone: lead.whatsapp || undefined,
        externalReference: 'descida-lead-' + lead.id, notificationDisabled: true
      });
      const pg = await asaas('/payments', 'POST', {
        customer: cust.id, billingType: 'UNDEFINED', value: DESCIDA_PRECO,
        dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        description: 'DESCIDA — Mapa completo, chaves e 47 ferramentas', externalReference: 'descida:' + lead.id
      });
      await db.atualizar(lead.id, { cpf, asaas_payment: pg.id, fatura_url: pg.invoiceUrl || null });
      res.json({ ok: true, url: pg.invoiceUrl });
    } catch (e) {
      console.error('  [descida] comprar:', e.message);
      res.status(400).json({ error: 'Não consegui gerar o pagamento agora: ' + String(e.message || e) });
    }
  });

  // só para testar no computador, sem banco e sem Asaas: simula o pagamento
  if (!pool && !asaasOn) {
    app.post('/api/descida/simular-pagamento', async (req, res) => {
      const lead = await db.porToken(so(req.body && req.body.token, 80));
      if (!lead) return res.status(404).json({ error: 'não encontrado' });
      await liberar(lead, DESCIDA_PRECO); res.json({ ok: true });
    });
  }

  // clique em "desbloquear" (mede a intenção de compra; mantido por compatibilidade)
  app.post('/api/descida/quero', limite, async (req, res) => {
    try {
      const lead = await db.porToken(so(req.body && req.body.token, 80));
      if (lead) await db.atualizar(lead.id, { quer_mapa: true, quer_mapa_em: lead.quer_mapa_em || new Date() });
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: 'Falha ao registrar.' }); }
  });

  // números e lista para a equipe (cabeçalho x-admin-key = ADMIN_KEY)
  app.get('/api/descida/leads', async (req, res) => {
    if (!adminKey || req.headers['x-admin-key'] !== adminKey) return res.status(401).json({ error: 'Sem acesso.' });
    if (!pool) return res.json({ resumo: {}, leads: [...memoria.values()] });
    const [resumo, porMec, leads] = await Promise.all([
      pool.query(`SELECT count(*)::int AS testes, count(*) FILTER (WHERE quer_mapa)::int AS clicaram_comprar,
                         count(*) FILTER (WHERE pago)::int AS compraram, COALESCE(sum(valor) FILTER (WHERE pago),0)::numeric AS receita,
                         count(*) FILTER (WHERE criado_em > now() - interval '24 hours')::int AS ultimas_24h FROM descida_leads`),
      pool.query('SELECT principal, count(*)::int AS n FROM descida_leads GROUP BY principal ORDER BY n DESC'),
      pool.query('SELECT id, nome, email, whatsapp, principal, quer_mapa, pago, pago_em, origem, criado_em FROM descida_leads ORDER BY id DESC LIMIT 500')
    ]);
    res.json({ resumo: resumo.rows[0], por_mecanismo: porMec.rows, leads: leads.rows });
  });

  // chamado pelo webhook do Asaas (server.js) quando a cobrança tem externalReference "descida:ID"
  return {
    async aoPagamento(pay) {
      const id = Number(String(pay.externalReference || '').split(':')[1]) || 0;
      console.log(`  [descida] webhook do Asaas: pagamento ${pay.id} (lead ${id})`);
      if (!id) return;
      await liberar(await db.porId(id), Number(pay.value) || DESCIDA_PRECO);
    }
  };
}
