// =========================================================
//  AMÉRICO SOCIAL — dignidade e cuidado
//  Cadastro da família, pedidos de ajuda com acompanhamento,
//  primeiro encontro ("conhecer a família") e painel da equipe.
//  Dados SEPARADOS da terapia: outra tabela, outro login, outro
//  segredo de token. A equipe Social nunca vê nada da terapia.
// =========================================================
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';

const SEGREDO = (process.env.JWT_SECRET || 'defina-JWT_SECRET-no-env') + ':americo-social';
// conta única da pessoa no Instituto (CPF + senha): serve ao Social e aos cursos (Futuro e Desenvolve)
export const tokenDaPessoa = id => jwt.sign({ sp: id }, SEGREDO, { expiresIn: '60d' });
export function pessoaDoPedido(req) {
  const h = req.headers.authorization || '';
  const t = jwt.verify(h.startsWith('Bearer ') ? h.slice(7) : '', SEGREDO);
  if (!t.sp) throw new Error('token');
  return t.sp;
}
export function cpfValidoBR(c) { return cpfValido(c); }
const CESTA_INTERVALO_DIAS = Number(process.env.SOCIAL_CESTA_DIAS || 30);   // 1 cesta por família a cada 30 dias
const SALARIO_MINIMO = Number(process.env.SALARIO_MINIMO || 1518);
export const TERMO_SOCIAL_VERSAO = '1.0';

export const TIPOS = {
  cesta_basica: 'Cesta básica',
  roupas: 'Roupas e calçados',
  remedios: 'Remédios',
  documentos: 'Ajuda com documentos',
  atendimento: 'Agendar atendimento',
  atendimento_psicologico: 'Atendimento psicológico',
  orientacao_juridica: 'Orientação jurídica',
  orientacao_espiritual: 'Apoio espiritual e oração',
  outro: 'Outro pedido de ajuda',
  acolhimento: 'Conhecer a família (primeiro encontro)'
};
export const STATUS = {
  recebido: 'Recebido', em_analise: 'Em análise', agendado: 'Agendado', aprovado: 'Aprovado',
  pronto_retirada: 'Pronto para retirar', entregue: 'Entregue / concluído', recusado: 'Não foi possível', cancelado: 'Cancelado'
};
const FINAIS = ['entregue', 'recusado', 'cancelado'];
const FAMILIA_STATUS = { novo: 'Aguardando o primeiro encontro', conhecida: 'Família acompanhada', inativa: 'Inativa' };

const so = v => String(v == null ? '' : v).trim();
const digitos = v => String(v || '').replace(/\D/g, '');
function cpfValido(c) {
  c = digitos(c);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
const idade = d => { if (!d) return null; const n = new Date(d); if (isNaN(n)) return null; return Math.floor((Date.now() - n.getTime()) / 31557600000); };

// prioridade pela vulnerabilidade (para ordenar a fila da equipe)
function vulnerabilidade(f) {
  if (!f) return { nivel: 'normal', motivos: [] };
  const membros = Array.isArray(f.membros) ? f.membros : [];
  const pessoas = membros.length + 1;
  const motivos = [];
  const per = f.renda_total != null ? Number(f.renda_total) / pessoas : null;
  if (per != null && per <= SALARIO_MINIMO / 4) motivos.push('renda por pessoa até 1/4 do salário mínimo');
  else if (per != null && per <= SALARIO_MINIMO / 2) motivos.push('renda por pessoa até 1/2 salário mínimo');
  const criancas = membros.filter(m => { const i = idade(m.nascimento); return i != null && i < 12; }).length;
  const idosos = membros.filter(m => { const i = idade(m.nascimento); return i != null && i >= 60; }).length;
  if (criancas) motivos.push(criancas + ' criança(s)');
  if (idosos) motivos.push(idosos + ' idoso(s)');
  if (membros.some(m => m.deficiencia) || so(f.necessidades)) motivos.push('necessidades especiais');
  if (['rua', 'ocupacao', 'cedida'].includes(f.moradia)) motivos.push('moradia instável');
  const alta = (per != null && per <= SALARIO_MINIMO / 4) || motivos.length >= 3 || f.moradia === 'rua';
  return { nivel: alta ? 'alta' : motivos.length ? 'media' : 'normal', motivos };
}

export async function initSocial(pool) {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS social_pessoas (
      id SERIAL PRIMARY KEY, cpf TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, telefone TEXT, nascimento DATE,
      email TEXT, senha_hash TEXT NOT NULL, consent_versao TEXT, consent_em TIMESTAMPTZ,
      criado_em TIMESTAMPTZ DEFAULT now(), ultimo_acesso TIMESTAMPTZ);
    CREATE TABLE IF NOT EXISTS social_familias (
      id SERIAL PRIMARY KEY, responsavel_id INT UNIQUE REFERENCES social_pessoas(id) ON DELETE CASCADE,
      endereco TEXT, bairro TEXT, cidade TEXT, referencia TEXT, moradia TEXT, renda_total NUMERIC,
      beneficios TEXT, membros JSONB DEFAULT '[]', necessidades TEXT,
      status TEXT DEFAULT 'novo', conhecida_em TIMESTAMPTZ, conhecida_por TEXT, obs_equipe TEXT,
      criado_em TIMESTAMPTZ DEFAULT now(), atualizado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS social_pedidos (
      id SERIAL PRIMARY KEY, familia_id INT REFERENCES social_familias(id) ON DELETE CASCADE,
      pessoa_id INT REFERENCES social_pessoas(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL, descricao TEXT, preferencia TEXT, status TEXT DEFAULT 'recebido',
      resposta TEXT, agendado_em TIMESTAMPTZ, local TEXT,
      criado_em TIMESTAMPTZ DEFAULT now(), atualizado_em TIMESTAMPTZ DEFAULT now(), atualizado_por TEXT);
    CREATE INDEX IF NOT EXISTS social_pedidos_fam ON social_pedidos(familia_id, criado_em DESC);
    CREATE TABLE IF NOT EXISTS social_eventos (
      id SERIAL PRIMARY KEY, pedido_id INT REFERENCES social_pedidos(id) ON DELETE CASCADE,
      status TEXT, texto TEXT, por TEXT, em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS social_equipe (
      id SERIAL PRIMARY KEY, nome TEXT NOT NULL, usuario TEXT UNIQUE NOT NULL, senha_hash TEXT NOT NULL,
      papel TEXT DEFAULT 'voluntario', telefone TEXT, ativo BOOLEAN DEFAULT true,
      criado_em TIMESTAMPTZ DEFAULT now(), ultimo_acesso TIMESTAMPTZ);
    CREATE TABLE IF NOT EXISTS social_avisos (
      id SERIAL PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT, ativo BOOLEAN DEFAULT true,
      criado_em TIMESTAMPTZ DEFAULT now(), criado_por TEXT);
  `);
}

export function registrarSocial(app, { pool, sendWhatsApp, adminKey, gestao }) {
  const limiteCadastro = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Muitas tentativas. Espere alguns minutos e tente de novo.' } });
  const q = (sql, p = []) => pool.query(sql, p);
  const tokenPessoa = id => jwt.sign({ sp: id }, SEGREDO, { expiresIn: '60d' });
  const tokenEquipe = m => jwt.sign({ ss: m.id, papel: m.papel, nome: m.nome }, SEGREDO, { expiresIn: '30d' });
  const bearer = req => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : null; };
  const erro = (res, e, st = 400) => res.status(st).json({ error: String(e && e.message || e) });

  function pessoa(req, res, next) {
    if (!pool) return erro(res, 'banco não configurado', 500);
    try { const t = jwt.verify(bearer(req) || '', SEGREDO); if (!t.sp) throw 0; req.sp = t.sp; return next(); }
    catch (_) { return erro(res, 'Entre de novo na sua conta.', 401); }
  }
  // equipe: token de membro OU a chave de administrador (Rodrigo) no cabeçalho
  async function equipe(req, res, next) {
    if (!pool) return erro(res, 'banco não configurado', 500);
    const chave = so(req.headers['x-admin-key']);
    if (adminKey && chave && chave === adminKey) { req.eq = { id: null, nome: 'Administrador', papel: 'coordenador', super: true }; return next(); }
    try {
      const t = jwt.verify(bearer(req) || '', SEGREDO); if (!t.ss) throw 0;
      const r = await q('SELECT id, nome, papel, ativo FROM social_equipe WHERE id=$1', [t.ss]);
      if (!r.rows[0] || !r.rows[0].ativo) throw 0;
      req.eq = r.rows[0]; return next();
    } catch (_) {}
    // login do Sistema de Gestão do Instituto: vale com as permissões de Social do usuário
    if (gestao) {
      try {
        const u = await gestao.verificar(req);
        if (!['social_familias', 'social_pedidos', 'social_avisos'].some(m => gestao.pode(u, m))) return erro(res, 'Você não tem acesso ao Américo Social. Fale com o administrador.', 403);
        req.eq = { id: null, nome: u.nome, papel: gestao.pode(u, 'social_pedidos', 'aprovar') ? 'coordenador' : 'voluntario', gu: u };
        return next();
      } catch (_) {}
    }
    return erro(res, 'Entre de novo no painel.', 401);
  }
  // permissão fina por setor × ação (para quem entra pela Gestão; acessos antigos seguem o papel)
  const perm = (mod, acao = 'ver') => (req, res, next) => {
    if (!req.eq || !req.eq.gu || gestao.pode(req.eq.gu, mod, acao)) return next();
    return erro(res, 'Você não tem permissão para esta ação no Américo Social. Fale com o administrador.', 403);
  };
  const auditarG = (req, acao, id, det) => { if (req.eq && req.eq.gu && gestao) gestao.auditar({ gu: req.eq.gu, ip: req.ip }, acao, 'social', id, det); };
  const coordenador = (req, res, next) => req.eq && req.eq.papel === 'coordenador' ? next() : erro(res, 'Só coordenadores podem fazer isso.', 403);

  async function avisarFamilia(pedidoId, texto) {
    try {
      const r = await q(`SELECT p.nome, p.telefone FROM social_pedidos d JOIN social_pessoas p ON p.id=d.pessoa_id WHERE d.id=$1`, [pedidoId]);
      const p = r.rows[0]; if (!p || !p.telefone || !sendWhatsApp) return;
      await sendWhatsApp(p.telefone, 'Olá, ' + so(p.nome).split(/\s+/)[0] + '! Aqui é o *Américo Social* (Instituto Américo).\n\n' + texto + '\n\nAcompanhe pelo app do Instituto Américo.');
    } catch (_) {}
  }
  async function evento(pedidoId, status, texto, por) {
    await q('INSERT INTO social_eventos (pedido_id, status, texto, por) VALUES ($1,$2,$3,$4)', [pedidoId, status, texto || null, por || null]);
  }
  async function familiaDe(pid) { return (await q('SELECT * FROM social_familias WHERE responsavel_id=$1', [pid])).rows[0] || null; }
  async function ultimaCesta(fid) {
    const r = await q(`SELECT criado_em, status FROM social_pedidos WHERE familia_id=$1 AND tipo='cesta_basica' AND status NOT IN ('recusado','cancelado') ORDER BY criado_em DESC LIMIT 1`, [fid]);
    return r.rows[0] || null;
  }
  function regraCesta(f, ult) {
    if (!f) return { pode: false, motivo: 'Complete o cadastro da sua família primeiro.' };
    if (f.status !== 'conhecida') return { pode: false, motivo: 'A cesta básica é liberada depois do primeiro encontro com a nossa equipe. Assim conhecemos a sua família e cuidamos melhor de vocês.' };
    if (ult) {
      const prox = new Date(new Date(ult.criado_em).getTime() + CESTA_INTERVALO_DIAS * 86400000);
      if (prox > new Date()) return { pode: false, motivo: 'Cada família pode pedir 1 cesta a cada ' + CESTA_INTERVALO_DIAS + ' dias. O próximo pedido fica disponível em ' + prox.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + '.', proxima: prox };
    }
    return { pode: true };
  }

  // ---------------- PESSOA / FAMÍLIA ----------------
  app.post('/api/social/cadastro', limiteCadastro, async (req, res) => {
    try {
      const b = req.body || {};
      const cpf = digitos(b.cpf), nome = so(b.nome), tel = digitos(b.telefone), senha = String(b.senha || '');
      if (!nome || nome.split(/\s+/).length < 2) throw new Error('Escreva seu nome completo.');
      if (!cpfValido(cpf)) throw new Error('CPF inválido. Confira os números.');
      if (tel.length < 10) throw new Error('Informe um celular com DDD.');
      if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
      if (!b.consent) throw new Error('Para continuar, aceite o termo de uso dos seus dados.');
      const ja = await q('SELECT id FROM social_pessoas WHERE cpf=$1', [cpf]);
      if (ja.rows[0]) throw new Error('Este CPF já tem cadastro. Use "Já tenho conta" para entrar.');
      const h = await bcrypt.hash(senha, 10);
      const r = await q(`INSERT INTO social_pessoas (cpf, nome, telefone, nascimento, email, senha_hash, consent_versao, consent_em, ultimo_acesso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,now(),now()) RETURNING id`, [cpf, nome, tel, b.nascimento || null, so(b.email) || null, h, TERMO_SOCIAL_VERSAO]);
      res.json({ ok: true, token: tokenPessoa(r.rows[0].id) });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/social/login', limiteCadastro, async (req, res) => {
    try {
      const b = req.body || {};
      const r = await q('SELECT id, senha_hash FROM social_pessoas WHERE cpf=$1', [digitos(b.cpf)]);
      const p = r.rows[0];
      if (!p || !(await bcrypt.compare(String(b.senha || ''), p.senha_hash))) throw new Error('CPF ou senha não conferem.');
      await q('UPDATE social_pessoas SET ultimo_acesso=now() WHERE id=$1', [p.id]);
      res.json({ ok: true, token: tokenPessoa(p.id) });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/social/me', pessoa, async (req, res) => {
    try {
      const p = (await q('SELECT id, nome, cpf, telefone, nascimento, email FROM social_pessoas WHERE id=$1', [req.sp])).rows[0];
      if (!p) return erro(res, 'Conta não encontrada.', 401);
      q('UPDATE social_pessoas SET ultimo_acesso=now() WHERE id=$1', [req.sp]).catch(() => {});
      const f = await familiaDe(req.sp);
      const pedidos = f ? (await q(`SELECT id, tipo, descricao, preferencia, status, resposta, agendado_em, local, criado_em, atualizado_em
        FROM social_pedidos WHERE familia_id=$1 ORDER BY criado_em DESC LIMIT 50`, [f.id])).rows : [];
      const ev = pedidos.length ? (await q('SELECT pedido_id, status, texto, em FROM social_eventos WHERE pedido_id = ANY($1) ORDER BY em', [pedidos.map(x => x.id)])).rows : [];
      pedidos.forEach(x => { x.eventos = ev.filter(e => e.pedido_id === x.id); });
      const avisos = (await q('SELECT id, titulo, texto, criado_em FROM social_avisos WHERE ativo ORDER BY criado_em DESC LIMIT 10')).rows;
      res.json({ pessoa: { ...p, cpf: p.cpf.replace(/^(\d{3})\d{6}(\d{2})$/, '$1.***.***-$2') },
        familia: f ? { ...f, obs_equipe: undefined, conhecida_por: undefined, status_txt: FAMILIA_STATUS[f.status] || f.status } : null,
        pedidos, avisos, cesta: regraCesta(f, f ? await ultimaCesta(f.id) : null), tipos: TIPOS, status: STATUS });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/social/familia', pessoa, async (req, res) => {
    try {
      const b = req.body || {};
      const membros = (Array.isArray(b.membros) ? b.membros : []).slice(0, 20).map(m => ({
        nome: so(m.nome).slice(0, 120), parentesco: so(m.parentesco).slice(0, 40), nascimento: so(m.nascimento) || null, deficiencia: !!m.deficiencia
      })).filter(m => m.nome);
      if (!so(b.endereco) || !so(b.bairro)) throw new Error('Informe o endereço e o bairro.');
      const renda = b.renda_total === '' || b.renda_total == null ? null : Number(String(b.renda_total).replace(/\./g, '').replace(',', '.'));
      const vals = [req.sp, so(b.endereco), so(b.bairro), so(b.cidade), so(b.referencia), so(b.moradia), isNaN(renda) ? null : renda, so(b.beneficios), JSON.stringify(membros), so(b.necessidades)];
      const ja = await familiaDe(req.sp);
      if (ja) {
        await q(`UPDATE social_familias SET endereco=$2, bairro=$3, cidade=$4, referencia=$5, moradia=$6, renda_total=$7, beneficios=$8, membros=$9, necessidades=$10, atualizado_em=now() WHERE responsavel_id=$1`, vals);
        return res.json({ ok: true });
      }
      const f = (await q(`INSERT INTO social_familias (responsavel_id, endereco, bairro, cidade, referencia, moradia, renda_total, beneficios, membros, necessidades)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, vals)).rows[0];
      // primeiro passo de toda família: o encontro para a equipe conhecer
      const d = (await q(`INSERT INTO social_pedidos (familia_id, pessoa_id, tipo, descricao) VALUES ($1,$2,'acolhimento',$3) RETURNING id`,
        [f.id, req.sp, 'Primeiro encontro para conhecermos a família.'])).rows[0];
      await evento(d.id, 'recebido', 'Cadastro recebido. Nossa equipe vai combinar com você o dia do primeiro encontro.', 'sistema');
      res.json({ ok: true, primeiro: true });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/social/pedidos', pessoa, async (req, res) => {
    try {
      const b = req.body || {};
      const tipo = so(b.tipo);
      if (!TIPOS[tipo] || tipo === 'acolhimento') throw new Error('Escolha o tipo de pedido.');
      const f = await familiaDe(req.sp);
      if (!f) throw new Error('Complete o cadastro da sua família primeiro.');
      if (f.status === 'inativa') throw new Error('Seu cadastro está inativo. Fale com a equipe do Instituto Américo.');
      if (tipo === 'cesta_basica') { const rg = regraCesta(f, await ultimaCesta(f.id)); if (!rg.pode) throw new Error(rg.motivo); }
      const abertos = await q(`SELECT count(*)::int n FROM social_pedidos WHERE familia_id=$1 AND tipo=$2 AND status NOT IN ('entregue','recusado','cancelado')`, [f.id, tipo]);
      if (abertos.rows[0].n) throw new Error('Você já tem um pedido de "' + TIPOS[tipo] + '" em andamento. Acompanhe em "Meus pedidos".');
      const d = (await q(`INSERT INTO social_pedidos (familia_id, pessoa_id, tipo, descricao, preferencia) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [f.id, req.sp, tipo, so(b.descricao).slice(0, 2000), so(b.preferencia).slice(0, 300)])).rows[0];
      await evento(d.id, 'recebido', 'Pedido recebido. Vamos analisar e responder por aqui.', 'sistema');
      res.json({ ok: true, id: d.id });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/social/pedidos/cancelar', pessoa, async (req, res) => {
    try {
      const r = await q(`UPDATE social_pedidos SET status='cancelado', atualizado_em=now(), atualizado_por='a própria pessoa'
        WHERE id=$1 AND pessoa_id=$2 AND status IN ('recebido','em_analise') AND tipo <> 'acolhimento' RETURNING id`, [Number((req.body || {}).id), req.sp]);
      if (!r.rows[0]) throw new Error('Este pedido não pode mais ser cancelado.');
      await evento(r.rows[0].id, 'cancelado', 'Cancelado por você.', 'pessoa');
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });

  // ---------------- EQUIPE ----------------
  app.post('/api/social/equipe/login', limiteCadastro, async (req, res) => {
    try {
      const b = req.body || {};
      const r = await q('SELECT * FROM social_equipe WHERE lower(usuario)=lower($1)', [so(b.usuario)]);
      const m = r.rows[0];
      if (!m || !m.ativo || !(await bcrypt.compare(String(b.senha || ''), m.senha_hash))) throw new Error('Usuário ou senha não conferem.');
      await q('UPDATE social_equipe SET ultimo_acesso=now() WHERE id=$1', [m.id]);
      res.json({ ok: true, token: tokenEquipe(m), nome: m.nome, papel: m.papel });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/social/equipe/eu', equipe, (req, res) => res.json({ nome: req.eq.nome, papel: req.eq.papel, super: !!req.eq.super }));

  app.get('/api/social/equipe/pedidos', equipe, perm('social_pedidos'), async (req, res) => {
    try {
      const st = so(req.query.status);
      const filtro = st === 'abertos' || !st ? "d.status NOT IN ('entregue','recusado','cancelado')" : st === 'todos' ? 'true' : 'd.status=$1';
      const r = await q(`SELECT d.*, p.nome, p.telefone, f.bairro, f.status AS familia_status, f.renda_total, f.membros, f.moradia, f.necessidades
        FROM social_pedidos d JOIN social_pessoas p ON p.id=d.pessoa_id JOIN social_familias f ON f.id=d.familia_id
        WHERE ${filtro} ORDER BY d.criado_em DESC LIMIT 300`, filtro.includes('$1') ? [st] : []);
      const peso = { alta: 0, media: 1, normal: 2 };
      const lista = r.rows.map(x => { const v = vulnerabilidade(x); const o = { ...x, prioridade: v.nivel, motivos: v.motivos };
        delete o.renda_total; delete o.membros; delete o.necessidades; delete o.moradia; return o; });
      lista.sort((a, b) => (FINAIS.includes(a.status) - FINAIS.includes(b.status)) || (peso[a.prioridade] - peso[b.prioridade]) || (new Date(a.criado_em) - new Date(b.criado_em)));
      res.json({ pedidos: lista, tipos: TIPOS, status: STATUS });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/social/equipe/pedido', equipe, perm('social_pedidos', 'editar'), async (req, res) => {
    try {
      const b = req.body || {};
      const st = so(b.status);
      if (!STATUS[st]) throw new Error('Situação inválida.');
      if (['aprovado', 'recusado'].includes(st) && req.eq.gu && !gestao.pode(req.eq.gu, 'social_pedidos', 'aprovar')) throw new Error('Aprovar ou recusar pedidos é com a coordenação. Você pode agendar e registrar o andamento.');
      const cur = (await q('SELECT * FROM social_pedidos WHERE id=$1', [Number(b.id)])).rows[0];
      if (!cur) throw new Error('Pedido não encontrado.');
      const quando = b.agendado_em ? new Date(b.agendado_em) : null;
      if (st === 'agendado' && (!quando || isNaN(quando))) throw new Error('Informe o dia e o horário do agendamento.');
      await q(`UPDATE social_pedidos SET status=$2, resposta=COALESCE($3, resposta), agendado_em=COALESCE($4, agendado_em), local=COALESCE($5, local), atualizado_em=now(), atualizado_por=$6 WHERE id=$1`,
        [cur.id, st, so(b.resposta) || null, quando && !isNaN(quando) ? quando : null, so(b.local) || null, req.eq.nome]);
      const dataTxt = quando && !isNaN(quando) ? quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const msg = (cur.tipo === 'acolhimento' && st === 'entregue' ? 'Primeiro encontro realizado. Sua família agora é acompanhada pelo Américo Social' : STATUS[st]) + (dataTxt ? ' para ' + dataTxt : '') + (so(b.local) ? ' · ' + so(b.local) : '') + (so(b.resposta) ? '. ' + so(b.resposta) : '');
      await evento(cur.id, st, msg, req.eq.nome);
      // primeiro encontro concluído → a família passa a ser acompanhada (libera a cesta)
      if (cur.tipo === 'acolhimento' && st === 'entregue') {
        await q(`UPDATE social_familias SET status='conhecida', conhecida_em=now(), conhecida_por=$2 WHERE id=$1 AND status='novo'`, [cur.familia_id, req.eq.nome]);
      }
      if (cur.tipo === 'cesta_basica' && st === 'entregue' && gestao) gestao.cestaEntregue(cur.id, req.eq.nome);
      auditarG(req, 'pedido_' + st, cur.id, { tipo: cur.tipo });
      if (b.avisar !== false) avisarFamilia(cur.id, '*' + (TIPOS[cur.tipo] || 'Seu pedido') + '*: ' + msg);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/social/equipe/familias', equipe, perm('social_familias'), async (req, res) => {
    try {
      const r = await q(`SELECT f.id, f.bairro, f.cidade, f.status, f.renda_total, f.membros, f.moradia, f.necessidades, f.criado_em, f.conhecida_em,
          p.nome, p.telefone,
          (SELECT max(criado_em) FROM social_pedidos d WHERE d.familia_id=f.id AND d.tipo='cesta_basica' AND d.status='entregue') AS ultima_cesta,
          (SELECT count(*)::int FROM social_pedidos d WHERE d.familia_id=f.id AND d.status NOT IN ('entregue','recusado','cancelado')) AS abertos
        FROM social_familias f JOIN social_pessoas p ON p.id=f.responsavel_id ORDER BY f.criado_em DESC LIMIT 500`);
      res.json({ familias: r.rows.map(f => { const v = vulnerabilidade(f); return { id: f.id, nome: f.nome, telefone: f.telefone, bairro: f.bairro, cidade: f.cidade,
        status: f.status, status_txt: FAMILIA_STATUS[f.status], pessoas: (f.membros || []).length + 1, prioridade: v.nivel, motivos: v.motivos,
        criado_em: f.criado_em, conhecida_em: f.conhecida_em, ultima_cesta: f.ultima_cesta, abertos: f.abertos }; }) });
    } catch (e) { erro(res, e, 500); }
  });
  app.get('/api/social/equipe/familia', equipe, perm('social_familias'), async (req, res) => {
    try {
      const f = (await q(`SELECT f.*, p.nome, p.cpf, p.telefone, p.nascimento, p.email, p.consent_em, p.ultimo_acesso FROM social_familias f
        JOIN social_pessoas p ON p.id=f.responsavel_id WHERE f.id=$1`, [Number(req.query.id)])).rows[0];
      if (!f) return erro(res, 'Família não encontrada.', 404);
      const pedidos = (await q('SELECT * FROM social_pedidos WHERE familia_id=$1 ORDER BY criado_em DESC', [f.id])).rows;
      const ev = pedidos.length ? (await q('SELECT * FROM social_eventos WHERE pedido_id = ANY($1) ORDER BY em', [pedidos.map(x => x.id)])).rows : [];
      pedidos.forEach(x => { x.eventos = ev.filter(e => e.pedido_id === x.id); });
      const v = vulnerabilidade(f);
      res.json({ familia: { ...f, cpf: f.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4'), status_txt: FAMILIA_STATUS[f.status], prioridade: v.nivel, motivos: v.motivos,
        cesta: regraCesta(f, await ultimaCesta(f.id)) }, pedidos, tipos: TIPOS, status: STATUS });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/social/equipe/familia', equipe, perm('social_familias', 'editar'), async (req, res) => {
    try {
      const b = req.body || {};
      auditarG(req, 'familia_atualizada', b.id, { status: b.status || null });
      const st = so(b.status);
      if (st && !FAMILIA_STATUS[st]) throw new Error('Situação inválida.');
      await q(`UPDATE social_familias SET status=COALESCE($2::text, status), obs_equipe=COALESCE($3::text, obs_equipe),
          conhecida_em=CASE WHEN $2::text='conhecida' AND conhecida_em IS NULL THEN now() ELSE conhecida_em END,
          conhecida_por=CASE WHEN $2::text='conhecida' AND conhecida_por IS NULL THEN $4::text ELSE conhecida_por END, atualizado_em=now() WHERE id=$1`,
        [Number(b.id), st || null, b.obs_equipe == null ? null : so(b.obs_equipe).slice(0, 4000), req.eq.nome]);
      if (st === 'conhecida') {
        const a = (await q(`SELECT id FROM social_pedidos WHERE familia_id=$1 AND tipo='acolhimento' AND status NOT IN ('entregue','cancelado') LIMIT 1`, [Number(b.id)])).rows[0];
        if (a) { await q(`UPDATE social_pedidos SET status='entregue', atualizado_em=now(), atualizado_por=$2 WHERE id=$1`, [a.id, req.eq.nome]);
          await evento(a.id, 'entregue', 'Primeiro encontro realizado. Sua família agora é acompanhada pelo Américo Social.', req.eq.nome); }
      }
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/social/equipe/resumo', equipe, async (req, res) => {
    try {
      const r = (await q(`SELECT
          (SELECT count(*)::int FROM social_familias) familias,
          (SELECT count(*)::int FROM social_familias WHERE status='novo') aguardando,
          (SELECT count(*)::int FROM social_pedidos WHERE status NOT IN ('entregue','recusado','cancelado')) abertos,
          (SELECT count(*)::int FROM social_pedidos WHERE tipo='cesta_basica' AND status='entregue' AND atualizado_em >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) cestas_mes,
          (SELECT count(*)::int FROM social_pedidos WHERE status='entregue' AND atualizado_em >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) atendidos_mes`)).rows[0];
      const porTipo = (await q(`SELECT tipo, count(*)::int n FROM social_pedidos WHERE status='entregue' AND atualizado_em >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') GROUP BY tipo`)).rows;
      const porBairro = (await q(`SELECT coalesce(nullif(bairro,''),'(sem bairro)') bairro, count(*)::int n FROM social_familias GROUP BY 1 ORDER BY 2 DESC LIMIT 10`)).rows;
      res.json({ ...r, porTipo, porBairro, tipos: TIPOS });
    } catch (e) { erro(res, e, 500); }
  });
  // avisos para as famílias
  app.get('/api/social/equipe/avisos', equipe, perm('social_avisos'), async (req, res) => {
    try { res.json({ avisos: (await q('SELECT * FROM social_avisos ORDER BY criado_em DESC LIMIT 50')).rows }); } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/social/equipe/avisos', equipe, async (req, res) => {
    try {
      const b = req.body || {};
      if (req.eq.gu && !gestao.pode(req.eq.gu, 'social_avisos', b.remover ? 'excluir' : 'criar')) return erro(res, 'Você não tem permissão para ' + (b.remover ? 'retirar' : 'publicar') + ' avisos.', 403);
      auditarG(req, b.remover ? 'retirou_aviso' : 'publicou_aviso', b.remover || null, { titulo: b.titulo || null });
      if (b.remover) { await q('UPDATE social_avisos SET ativo=false WHERE id=$1', [Number(b.remover)]); return res.json({ ok: true }); }
      if (!so(b.titulo)) throw new Error('Escreva o título do aviso.');
      await q('INSERT INTO social_avisos (titulo, texto, criado_por) VALUES ($1,$2,$3)', [so(b.titulo).slice(0, 140), so(b.texto).slice(0, 2000), req.eq.nome]);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  // equipe (coordenadores cuidam de quem entra)
  app.get('/api/social/equipe/membros', equipe, coordenador, async (req, res) => {
    try { res.json({ membros: (await q('SELECT id, nome, usuario, papel, telefone, ativo, criado_em, ultimo_acesso FROM social_equipe ORDER BY ativo DESC, nome')).rows }); }
    catch (e) { erro(res, e, 500); }
  });
  app.post('/api/social/equipe/membros', equipe, coordenador, async (req, res) => {
    try {
      const b = req.body || {};
      if (b.desativar) { await q('UPDATE social_equipe SET ativo=false WHERE id=$1', [Number(b.desativar)]); return res.json({ ok: true }); }
      if (b.reativar) { await q('UPDATE social_equipe SET ativo=true WHERE id=$1', [Number(b.reativar)]); return res.json({ ok: true }); }
      const nome = so(b.nome), usuario = so(b.usuario).toLowerCase(), senha = String(b.senha || '');
      const papel = b.papel === 'coordenador' ? 'coordenador' : 'voluntario';
      if (!nome || !/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error('Informe o nome e um usuário (letras, números, ponto; mínimo 3).');
      if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
      await q('INSERT INTO social_equipe (nome, usuario, senha_hash, papel, telefone) VALUES ($1,$2,$3,$4,$5)', [nome, usuario, await bcrypt.hash(senha, 10), papel, digitos(b.telefone) || null]);
      res.json({ ok: true });
    } catch (e) { erro(res, String(e.message || e).includes('duplicate') ? 'Este usuário já existe.' : e); }
  });
}
