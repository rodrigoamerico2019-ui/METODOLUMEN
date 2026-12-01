// =========================================================
//  INSTITUTO AMÉRICO — SISTEMA DE GESTÃO (estilo ERP)
//  Usuários, perfis e permissões (setor × ação), trilha de
//  auditoria, painel central, Financeiro, Tesouraria
//  (doações), Estoque e identidade visual dos pilares.
//  Dados clínicos da Terapia NUNCA passam por aqui: o painel
//  mostra só números gerais.
// =========================================================
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import express from 'express';

const SEGREDO = (process.env.JWT_SECRET || 'defina-JWT_SECRET-no-env') + ':instituto-gestao';
const ACOES = { ver: 'Ver', criar: 'Criar', editar: 'Editar', excluir: 'Excluir', aprovar: 'Aprovar', exportar: 'Exportar' };

// catálogo de setores (no SAP: "objetos de autorização")
export const MODULOS = [
  { id: 'painel', nome: 'Painel geral', grupo: 'Geral', acoes: ['ver'] },
  { id: 'terapia', nome: 'Terapia · números gerais', grupo: 'Terapia', acoes: ['ver'] },
  { id: 'social_familias', nome: 'Famílias', grupo: 'Américo Social', acoes: ['ver', 'criar', 'editar', 'exportar'] },
  { id: 'social_pedidos', nome: 'Pedidos e atendimentos', grupo: 'Américo Social', acoes: ['ver', 'editar', 'aprovar'] },
  { id: 'social_avisos', nome: 'Avisos às famílias', grupo: 'Américo Social', acoes: ['ver', 'criar', 'excluir'] },
  { id: 'financeiro', nome: 'Lançamentos (entradas e saídas)', grupo: 'Financeiro e Tesouraria', acoes: ['ver', 'criar', 'editar', 'excluir', 'aprovar', 'exportar'] },
  { id: 'contas', nome: 'Contas e caixas', grupo: 'Financeiro e Tesouraria', acoes: ['ver', 'criar', 'editar'] },
  { id: 'doacoes', nome: 'Doações recebidas', grupo: 'Financeiro e Tesouraria', acoes: ['ver', 'criar', 'editar', 'excluir', 'exportar'] },
  { id: 'estoque', nome: 'Estoque (cestas, alimentos, equipamentos)', grupo: 'Financeiro e Tesouraria', acoes: ['ver', 'criar', 'editar'] },
  { id: 'educacao', nome: 'Cursos, aulas e alunos', grupo: 'Futuro e Desenvolve', acoes: ['ver', 'criar', 'editar', 'excluir'] },
  { id: 'usuarios', nome: 'Usuários e perfis de acesso', grupo: 'Administração', acoes: ['ver', 'criar', 'editar', 'excluir'] },
  { id: 'auditoria', nome: 'Trilha de auditoria', grupo: 'Administração', acoes: ['ver'] },
  { id: 'config', nome: 'Identidade visual e configurações', grupo: 'Administração', acoes: ['ver', 'editar'] }
];
const TUDO = Object.fromEntries(MODULOS.map(m => [m.id, [...m.acoes]]));
const leitura = ids => Object.fromEntries(MODULOS.filter(m => ids.includes(m.id)).map(m => [m.id, ['ver']]));
const PERFIS_PADRAO = [
  { nome: 'Administrador geral', descricao: 'Acesso total a todos os setores, usuários e configurações.', permissoes: TUDO, sistema: true },
  { nome: 'Coordenação Social', descricao: 'Cuida das famílias, aprova pedidos, publica avisos e registra doações de itens.',
    permissoes: { painel: ['ver'], social_familias: ['ver', 'criar', 'editar', 'exportar'], social_pedidos: ['ver', 'editar', 'aprovar'], social_avisos: ['ver', 'criar', 'excluir'], doacoes: ['ver', 'criar'], estoque: ['ver'] } },
  { nome: 'Voluntário Social', descricao: 'Atende famílias e pedidos. Não aprova nem vê o financeiro.',
    permissoes: { painel: ['ver'], social_familias: ['ver', 'criar', 'editar'], social_pedidos: ['ver', 'editar'], social_avisos: ['ver'] } },
  { nome: 'Tesouraria', descricao: 'Financeiro completo: contas, lançamentos, aprovações, doações e estoque.',
    permissoes: { painel: ['ver'], financeiro: [...TUDO.financeiro], contas: [...TUDO.contas], doacoes: [...TUDO.doacoes], estoque: [...TUDO.estoque] } },
  { nome: 'Educação (Futuro e Desenvolve)', descricao: 'Cursos, aulas e alunos.', permissoes: { painel: ['ver'], educacao: [...TUDO.educacao] } },
  { nome: 'Diretoria (somente leitura)', descricao: 'Vê os números de todos os setores, sem alterar nada.',
    permissoes: leitura(['painel', 'terapia', 'social_familias', 'social_pedidos', 'social_avisos', 'financeiro', 'contas', 'doacoes', 'estoque', 'educacao', 'auditoria']) }
];
export const CAT_ENTRADA = ['Doação em dinheiro', 'Contribuição mensal', 'Evento', 'Bazar / vendas', 'Parceria / convênio', 'Cursos e treinamentos', 'Outras entradas'];
export const CAT_SAIDA = ['Alimentos e cestas', 'Aluguel', 'Água, luz e internet', 'Ajuda de custo / salários', 'Transporte', 'Material e equipamentos', 'Manutenção', 'Impostos e taxas', 'Outras saídas'];
const TIPOS_DOACAO = { dinheiro: 'Dinheiro', cesta: 'Cesta básica', alimento: 'Alimentos', equipamento: 'Equipamento', roupa: 'Roupas e calçados', higiene: 'Higiene e limpeza', outro: 'Outro' };
const PILARES = ['instituto', 'terapia', 'social', 'futuro', 'desenvolve'];

const so = v => String(v == null ? '' : v).trim();
const num = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? null : n; };
const numPonto = v => { if (v === '' || v == null) return null; const n = Number(typeof v === 'number' ? v : String(v).includes(',') ? String(v).replace(/\./g, '').replace(',', '.') : v); return isNaN(n) ? null : n; };

export async function initGestao(pool) {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ia_usuarios (
      id SERIAL PRIMARY KEY, nome TEXT NOT NULL, usuario TEXT UNIQUE NOT NULL, email TEXT, telefone TEXT,
      senha_hash TEXT NOT NULL, ativo BOOLEAN DEFAULT true, trocar_senha BOOLEAN DEFAULT true,
      criado_em TIMESTAMPTZ DEFAULT now(), criado_por TEXT, ultimo_acesso TIMESTAMPTZ);
    CREATE TABLE IF NOT EXISTS ia_perfis (
      id SERIAL PRIMARY KEY, nome TEXT UNIQUE NOT NULL, descricao TEXT, permissoes JSONB DEFAULT '{}',
      sistema BOOLEAN DEFAULT false, criado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS ia_usuario_perfis (
      usuario_id INT REFERENCES ia_usuarios(id) ON DELETE CASCADE, perfil_id INT REFERENCES ia_perfis(id) ON DELETE CASCADE,
      PRIMARY KEY (usuario_id, perfil_id));
    CREATE TABLE IF NOT EXISTS ia_auditoria (
      id BIGSERIAL PRIMARY KEY, em TIMESTAMPTZ DEFAULT now(), usuario_id INT, usuario_nome TEXT,
      acao TEXT, setor TEXT, entidade_id TEXT, detalhes JSONB, ip TEXT);
    CREATE INDEX IF NOT EXISTS ia_auditoria_em ON ia_auditoria(em DESC);
    CREATE TABLE IF NOT EXISTS ia_logos (pilar TEXT PRIMARY KEY, mime TEXT, dados BYTEA, atualizado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS fin_contas (
      id SERIAL PRIMARY KEY, nome TEXT NOT NULL, tipo TEXT DEFAULT 'banco', saldo_inicial NUMERIC DEFAULT 0, ativo BOOLEAN DEFAULT true, criado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS fin_lancamentos (
      id SERIAL PRIMARY KEY, tipo TEXT NOT NULL, data DATE NOT NULL, valor NUMERIC NOT NULL, conta_id INT REFERENCES fin_contas(id),
      categoria TEXT, descricao TEXT, pessoa TEXT, forma TEXT, documento TEXT, status TEXT DEFAULT 'realizado',
      doacao_id INT, criado_por TEXT, criado_em TIMESTAMPTZ DEFAULT now(), aprovado_por TEXT, aprovado_em TIMESTAMPTZ);
    CREATE INDEX IF NOT EXISTS fin_lanc_data ON fin_lancamentos(data DESC);
    CREATE TABLE IF NOT EXISTS estoque_itens (
      id SERIAL PRIMARY KEY, nome TEXT UNIQUE NOT NULL, unidade TEXT DEFAULT 'unidade', categoria TEXT, minimo NUMERIC DEFAULT 0, ativo BOOLEAN DEFAULT true);
    CREATE TABLE IF NOT EXISTS estoque_movs (
      id SERIAL PRIMARY KEY, item_id INT REFERENCES estoque_itens(id), tipo TEXT NOT NULL, quantidade NUMERIC NOT NULL,
      data DATE DEFAULT CURRENT_DATE, motivo TEXT, doacao_id INT, social_pedido_id INT, criado_por TEXT, criado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS doacoes (
      id SERIAL PRIMARY KEY, tipo TEXT NOT NULL, data DATE NOT NULL, doador_nome TEXT, doador_contato TEXT, doador_doc TEXT,
      descricao TEXT, quantidade NUMERIC, unidade TEXT, valor NUMERIC, item_id INT, conta_id INT, lancamento_id INT,
      anonima BOOLEAN DEFAULT false, criado_por TEXT, criado_em TIMESTAMPTZ DEFAULT now());
  `);
  // perfis padrão (só cria os que faltam; nunca sobrescreve ajustes feitos pelo administrador)
  for (const p of PERFIS_PADRAO) {
    await pool.query('INSERT INTO ia_perfis (nome, descricao, permissoes, sistema) VALUES ($1,$2,$3,$4) ON CONFLICT (nome) DO NOTHING',
      [p.nome, p.descricao, JSON.stringify(p.permissoes), !!p.sistema]);
  }
  // o Administrador geral sempre tem tudo (inclusive setores novos)
  await pool.query("UPDATE ia_perfis SET permissoes=$1 WHERE nome='Administrador geral'", [JSON.stringify(TUDO)]);
  await pool.query("INSERT INTO estoque_itens (nome, unidade, categoria) VALUES ('Cesta básica','cesta','Alimentos') ON CONFLICT (nome) DO NOTHING");
  const c = await pool.query('SELECT count(*)::int n FROM fin_contas');
  if (!c.rows[0].n) await pool.query("INSERT INTO fin_contas (nome, tipo) VALUES ('Caixa (dinheiro em espécie)','caixa'), ('Conta bancária do Instituto','banco')");
}

export function registrarGestao(app, { pool, adminKey }) {
  const q = (sql, p = []) => pool.query(sql, p);
  const erro = (res, e, st = 400) => res.status(st).json({ error: String(e && e.message || e) });
  const limite = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas tentativas. Espere alguns minutos.' } });
  const bearer = req => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : null; };

  // permissões efetivas = união dos perfis do usuário (relidas a cada pedido: tirar um acesso vale na hora)
  async function carregarUsuario(id) {
    const u = (await q('SELECT id, nome, usuario, email, telefone, ativo, trocar_senha FROM ia_usuarios WHERE id=$1', [id])).rows[0];
    if (!u || !u.ativo) return null;
    const ps = (await q('SELECT p.id, p.nome, p.permissoes FROM ia_perfis p JOIN ia_usuario_perfis up ON up.perfil_id=p.id WHERE up.usuario_id=$1', [id])).rows;
    const perms = {};
    for (const p of ps) for (const [m, acoes] of Object.entries(p.permissoes || {})) perms[m] = [...new Set([...(perms[m] || []), ...acoes])];
    return { ...u, perfis: ps.map(p => ({ id: p.id, nome: p.nome })), perms, admin: ps.some(p => p.nome === 'Administrador geral') };
  }
  // usado também pelo módulo Social para aceitar o login da Gestão
  async function verificar(req) {
    const t = jwt.verify(bearer(req) || '', SEGREDO);
    if (!t.gu) throw new Error('token');
    const u = await carregarUsuario(t.gu);
    if (!u) throw new Error('inativo');
    return u;
  }
  const pode = (u, mod, acao = 'ver') => !!(u && u.perms[mod] && u.perms[mod].includes(acao));
  function exige(mod, acao = 'ver') {
    return async (req, res, next) => {
      if (!pool) return erro(res, 'banco não configurado', 500);
      try { req.gu = await verificar(req); } catch (_) { return erro(res, 'Entre de novo no sistema.', 401); }
      if (mod && !pode(req.gu, mod, acao)) return erro(res, 'Você não tem permissão para ' + (ACOES[acao] || acao).toLowerCase() + ' em "' + ((MODULOS.find(m => m.id === mod) || {}).nome || mod) + '". Fale com o administrador.', 403);
      next();
    };
  }
  async function auditar(req, acao, setor, entidadeId, detalhes) {
    try {
      await q('INSERT INTO ia_auditoria (usuario_id, usuario_nome, acao, setor, entidade_id, detalhes, ip) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [req.gu ? req.gu.id : null, req.gu ? req.gu.nome : 'Configuração inicial', acao, setor, entidadeId == null ? null : String(entidadeId), detalhes ? JSON.stringify(detalhes) : null, req.ip || null]);
    } catch (e) { console.error('auditoria:', e.message); }
  }
  const token = u => jwt.sign({ gu: u.id }, SEGREDO, { expiresIn: '12h' });

  // ---------------- ACESSO ----------------
  app.get('/api/gestao/estado', async (req, res) => {
    try { res.json({ configurado: (await q('SELECT count(*)::int n FROM ia_usuarios')).rows[0].n > 0 }); }
    catch (e) { erro(res, e, 500); }
  });
  // configuração inicial: cria o primeiro Administrador geral (exige a chave de administrador do servidor)
  app.post('/api/gestao/configurar', limite, async (req, res) => {
    try {
      const b = req.body || {};
      if (!adminKey || so(b.chave) !== adminKey) throw new Error('Chave de administrador incorreta.');
      if ((await q('SELECT count(*)::int n FROM ia_usuarios')).rows[0].n > 0) throw new Error('O sistema já foi configurado. Entre com o seu usuário.');
      const nome = so(b.nome), usuario = so(b.usuario).toLowerCase(), senha = String(b.senha || '');
      if (!nome) throw new Error('Informe o seu nome.');
      if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error('Usuário: letras minúsculas, números ou ponto (mínimo 3).');
      if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      const u = (await q('INSERT INTO ia_usuarios (nome, usuario, email, senha_hash, trocar_senha, criado_por) VALUES ($1,$2,$3,$4,false,$5) RETURNING id',
        [nome, usuario, so(b.email) || null, await bcrypt.hash(senha, 10), 'configuração inicial'])).rows[0];
      await q("INSERT INTO ia_usuario_perfis (usuario_id, perfil_id) SELECT $1, id FROM ia_perfis WHERE nome='Administrador geral'", [u.id]);
      await auditar(req, 'configuracao_inicial', 'usuarios', u.id, { usuario });
      res.json({ ok: true, token: token(u) });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/gestao/login', limite, async (req, res) => {
    try {
      const b = req.body || {};
      const u = (await q('SELECT id, senha_hash, ativo FROM ia_usuarios WHERE lower(usuario)=lower($1) OR lower(email)=lower($1)', [so(b.usuario)])).rows[0];
      if (!u || !(await bcrypt.compare(String(b.senha || ''), u.senha_hash))) throw new Error('Usuário ou senha não conferem.');
      if (!u.ativo) throw new Error('Seu acesso está desativado. Fale com o administrador.');
      await q('UPDATE ia_usuarios SET ultimo_acesso=now() WHERE id=$1', [u.id]);
      req.gu = await carregarUsuario(u.id);
      await auditar(req, 'login', 'acesso', u.id);
      res.json({ ok: true, token: token(u) });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/gestao/eu', exige(null), (req, res) => {
    res.json({ usuario: req.gu, modulos: MODULOS, acoes: ACOES });
  });
  app.post('/api/gestao/minha-senha', exige(null), async (req, res) => {
    try {
      const b = req.body || {};
      const u = (await q('SELECT senha_hash FROM ia_usuarios WHERE id=$1', [req.gu.id])).rows[0];
      if (!(await bcrypt.compare(String(b.atual || ''), u.senha_hash))) throw new Error('A senha atual não confere.');
      if (String(b.nova || '').length < 8) throw new Error('A nova senha precisa ter pelo menos 8 caracteres.');
      await q('UPDATE ia_usuarios SET senha_hash=$2, trocar_senha=false WHERE id=$1', [req.gu.id, await bcrypt.hash(String(b.nova), 10)]);
      await auditar(req, 'trocou_a_propria_senha', 'acesso', req.gu.id);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });

  // ---------------- USUÁRIOS E PERFIS ----------------
  // ninguém concede o que não tem (segregação de funções)
  function cabeNasPermissoes(ator, perms) {
    if (ator.admin) return true;
    return Object.entries(perms || {}).every(([m, acoes]) => acoes.every(a => pode(ator, m, a)));
  }
  app.get('/api/gestao/usuarios', exige('usuarios'), async (req, res) => {
    try {
      const us = (await q(`SELECT u.id, u.nome, u.usuario, u.email, u.telefone, u.ativo, u.trocar_senha, u.criado_em, u.ultimo_acesso,
          coalesce(json_agg(json_build_object('id', p.id, 'nome', p.nome)) FILTER (WHERE p.id IS NOT NULL), '[]') perfis
        FROM ia_usuarios u LEFT JOIN ia_usuario_perfis up ON up.usuario_id=u.id LEFT JOIN ia_perfis p ON p.id=up.perfil_id
        GROUP BY u.id ORDER BY u.ativo DESC, u.nome`)).rows;
      const perfis = (await q('SELECT id, nome, descricao, permissoes, sistema FROM ia_perfis ORDER BY sistema DESC, nome')).rows;
      res.json({ usuarios: us, perfis, modulos: MODULOS, acoes: ACOES });
    } catch (e) { erro(res, e, 500); }
  });
  async function aplicarPerfis(req, uid, perfilIds) {
    const ids = (Array.isArray(perfilIds) ? perfilIds : []).map(Number).filter(Boolean);
    const ps = ids.length ? (await q('SELECT id, nome, permissoes FROM ia_perfis WHERE id = ANY($1)', [ids])).rows : [];
    for (const p of ps) if (!cabeNasPermissoes(req.gu, p.permissoes)) throw new Error('Você não pode atribuir o perfil "' + p.nome + '", porque ele dá permissões que você não tem.');
    if (Number(uid) === req.gu.id && !req.gu.admin) throw new Error('Você não pode alterar os seus próprios perfis.');
    await q('DELETE FROM ia_usuario_perfis WHERE usuario_id=$1', [uid]);
    for (const p of ps) await q('INSERT INTO ia_usuario_perfis (usuario_id, perfil_id) VALUES ($1,$2)', [uid, p.id]);
    return ps.map(p => p.nome);
  }
  app.post('/api/gestao/usuarios', exige('usuarios', 'criar'), async (req, res) => {
    try {
      const b = req.body || {};
      const nome = so(b.nome), usuario = so(b.usuario).toLowerCase(), senha = String(b.senha || '');
      if (!nome) throw new Error('Informe o nome.');
      if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error('Usuário: letras minúsculas, números ou ponto (mínimo 3).');
      if (senha.length < 8) throw new Error('A senha inicial precisa ter pelo menos 8 caracteres.');
      if ((await q('SELECT 1 FROM ia_usuarios WHERE lower(usuario)=$1', [usuario])).rows[0]) throw new Error('Este usuário já existe.');
      const u = (await q('INSERT INTO ia_usuarios (nome, usuario, email, telefone, senha_hash, trocar_senha, criado_por) VALUES ($1,$2,$3,$4,$5,true,$6) RETURNING id',
        [nome, usuario, so(b.email) || null, so(b.telefone) || null, await bcrypt.hash(senha, 10), req.gu.nome])).rows[0];
      const nomes = await aplicarPerfis(req, u.id, b.perfis);
      await auditar(req, 'criou_usuario', 'usuarios', u.id, { usuario, perfis: nomes });
      res.json({ ok: true, id: u.id });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/gestao/usuarios/editar', exige('usuarios', 'editar'), async (req, res) => {
    try {
      const b = req.body || {}, id = Number(b.id);
      const alvo = await carregarUsuario(id).catch(() => null) || (await q('SELECT id FROM ia_usuarios WHERE id=$1', [id])).rows[0];
      if (!alvo) throw new Error('Usuário não encontrado.');
      if (alvo.admin && !req.gu.admin) throw new Error('Só um Administrador geral altera outro Administrador geral.');
      if (b.nome != null) await q('UPDATE ia_usuarios SET nome=$2, email=$3, telefone=$4 WHERE id=$1', [id, so(b.nome), so(b.email) || null, so(b.telefone) || null]);
      if (b.ativo != null) {
        if (id === req.gu.id && !b.ativo) throw new Error('Você não pode desativar a si mesmo.');
        if (!b.ativo && alvo.admin) {
          const outros = (await q(`SELECT count(*)::int n FROM ia_usuarios u JOIN ia_usuario_perfis up ON up.usuario_id=u.id JOIN ia_perfis p ON p.id=up.perfil_id
            WHERE p.nome='Administrador geral' AND u.ativo AND u.id<>$1`, [id])).rows[0].n;
          if (!outros) throw new Error('O sistema precisa de pelo menos um Administrador geral ativo.');
        }
        await q('UPDATE ia_usuarios SET ativo=$2 WHERE id=$1', [id, !!b.ativo]);
      }
      let nomes;
      if (Array.isArray(b.perfis)) {
        // sempre precisa sobrar um Administrador geral ativo
        const admId = (await q("SELECT id FROM ia_perfis WHERE nome='Administrador geral'")).rows[0].id;
        if (alvo.admin && !b.perfis.map(Number).includes(admId)) {
          const outros = (await q(`SELECT count(*)::int n FROM ia_usuarios u JOIN ia_usuario_perfis up ON up.usuario_id=u.id
            WHERE up.perfil_id=$1 AND u.ativo AND u.id<>$2`, [admId, id])).rows[0].n;
          if (!outros) throw new Error('O sistema precisa de pelo menos um Administrador geral ativo.');
        }
        nomes = await aplicarPerfis(req, id, b.perfis);
      }
      if (b.nova_senha) {
        if (String(b.nova_senha).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        await q('UPDATE ia_usuarios SET senha_hash=$2, trocar_senha=true WHERE id=$1', [id, await bcrypt.hash(String(b.nova_senha), 10)]);
      }
      await auditar(req, 'alterou_usuario', 'usuarios', id, { ativo: b.ativo, perfis: nomes, redefiniu_senha: !!b.nova_senha });
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/gestao/perfis', exige('usuarios', 'editar'), async (req, res) => {
    try {
      const b = req.body || {};
      const perms = {};
      for (const m of MODULOS) { const a = (b.permissoes || {})[m.id]; if (Array.isArray(a)) { const ok = a.filter(x => m.acoes.includes(x)); if (ok.length) perms[m.id] = ok.includes('ver') ? ok : ['ver', ...ok]; } }
      if (!cabeNasPermissoes(req.gu, perms)) throw new Error('Você não pode criar um perfil com permissões que você não tem.');
      if (b.excluir) {
        const p = (await q('SELECT nome, sistema FROM ia_perfis WHERE id=$1', [Number(b.excluir)])).rows[0];
        if (!p) throw new Error('Perfil não encontrado.'); if (p.sistema) throw new Error('Este perfil é do sistema e não pode ser excluído.');
        await q('DELETE FROM ia_perfis WHERE id=$1', [Number(b.excluir)]);
        await auditar(req, 'excluiu_perfil', 'usuarios', b.excluir, { nome: p.nome }); return res.json({ ok: true });
      }
      if (!so(b.nome)) throw new Error('Dê um nome ao perfil.');
      if (b.id) {
        const p = (await q('SELECT nome FROM ia_perfis WHERE id=$1', [Number(b.id)])).rows[0];
        if (!p) throw new Error('Perfil não encontrado.');
        if (p.nome === 'Administrador geral') throw new Error('O Administrador geral sempre tem acesso total e não pode ser editado.');
        await q('UPDATE ia_perfis SET nome=$2, descricao=$3, permissoes=$4 WHERE id=$1', [Number(b.id), so(b.nome), so(b.descricao), JSON.stringify(perms)]);
        await auditar(req, 'alterou_perfil', 'usuarios', b.id, { nome: so(b.nome), permissoes: perms });
      } else {
        const r = await q('INSERT INTO ia_perfis (nome, descricao, permissoes) VALUES ($1,$2,$3) RETURNING id', [so(b.nome), so(b.descricao), JSON.stringify(perms)]);
        await auditar(req, 'criou_perfil', 'usuarios', r.rows[0].id, { nome: so(b.nome), permissoes: perms });
      }
      res.json({ ok: true });
    } catch (e) { erro(res, String(e.message || e).includes('duplicate') ? 'Já existe um perfil com esse nome.' : e); }
  });
  app.get('/api/gestao/auditoria', exige('auditoria'), async (req, res) => {
    try { res.json({ registros: (await q('SELECT id, em, usuario_nome, acao, setor, entidade_id, detalhes FROM ia_auditoria ORDER BY em DESC LIMIT 300')).rows }); }
    catch (e) { erro(res, e, 500); }
  });

  // ---------------- IDENTIDADE VISUAL (logos dos pilares) ----------------
  app.get('/api/gestao/logo/:pilar', async (req, res) => {
    try {
      const r = pool && PILARES.includes(req.params.pilar) ? (await q('SELECT mime, dados FROM ia_logos WHERE pilar=$1', [req.params.pilar])).rows[0] : null;
      if (!r) return res.redirect('/logo-instituto.png');
      res.setHeader('Content-Type', r.mime); res.setHeader('Cache-Control', 'public, max-age=300'); res.send(r.dados);
    } catch (_) { res.redirect('/logo-instituto.png'); }
  });
  app.get('/api/gestao/logos', async (req, res) => {
    try { res.json({ pilares: PILARES, com_logo: pool ? (await q('SELECT pilar, atualizado_em FROM ia_logos')).rows : [] }); } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/gestao/logo/:pilar', exige('config', 'editar'), express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'], limit: '3mb' }), async (req, res) => {
    try {
      if (!PILARES.includes(req.params.pilar)) throw new Error('Pilar inválido.');
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw new Error('Envie uma imagem PNG, JPG, WEBP ou SVG de até 3 MB.');
      await q(`INSERT INTO ia_logos (pilar, mime, dados, atualizado_em) VALUES ($1,$2,$3,now()) ON CONFLICT (pilar) DO UPDATE SET mime=$2, dados=$3, atualizado_em=now()`,
        [req.params.pilar, String(req.headers['content-type']).split(';')[0], req.body]);
      await auditar(req, 'trocou_logo', 'config', req.params.pilar);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });

  // ---------------- PAINEL CENTRAL ----------------
  app.get('/api/gestao/painel', exige('painel'), async (req, res) => {
    try {
      const u = req.gu, out = {};
      const um = async (sql, p) => (await q(sql, p)).rows[0];
      if (pode(u, 'terapia')) {
        out.terapia = await um(`SELECT
          (SELECT count(*)::int FROM organizations WHERE status='ativa') clinicas,
          (SELECT count(*)::int FROM users WHERE role='paciente') pacientes,
          (SELECT count(*)::int FROM users WHERE role='paciente' AND last_seen_at > now() - interval '2 minutes') online,
          (SELECT count(*)::int FROM users WHERE role='paciente' AND last_seen_at > now() - interval '7 days') ativos_semana,
          (SELECT count(*)::int FROM risk_alerts WHERE criado_em > now() - interval '7 days') alertas_semana`).catch(() => null);
      }
      if (pode(u, 'social_familias') || pode(u, 'social_pedidos')) {
        out.social = await um(`SELECT
          (SELECT count(*)::int FROM social_familias) familias,
          (SELECT count(*)::int FROM social_familias WHERE status='novo') aguardando,
          (SELECT count(*)::int FROM social_pedidos WHERE status NOT IN ('entregue','recusado','cancelado')) abertos,
          (SELECT count(*)::int FROM social_pedidos WHERE tipo='cesta_basica' AND status='entregue' AND atualizado_em >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) cestas_mes`).catch(() => null);
      }
      if (pode(u, 'financeiro')) {
        out.financeiro = await um(`SELECT
          (SELECT coalesce(sum(saldo_inicial),0) FROM fin_contas WHERE ativo) + coalesce((SELECT sum(CASE WHEN tipo='entrada' THEN valor ELSE -valor END) FROM fin_lancamentos WHERE status='realizado'),0) saldo,
          coalesce((SELECT sum(valor) FROM fin_lancamentos WHERE tipo='entrada' AND status='realizado' AND data >= date_trunc('month', CURRENT_DATE)),0) entradas_mes,
          coalesce((SELECT sum(valor) FROM fin_lancamentos WHERE tipo='saida' AND status='realizado' AND data >= date_trunc('month', CURRENT_DATE)),0) saidas_mes,
          (SELECT count(*)::int FROM fin_lancamentos WHERE status='pendente') pendentes`);
        out.financeiro.meses = (await q(`SELECT to_char(m, 'YYYY-MM') mes,
            coalesce((SELECT sum(valor) FROM fin_lancamentos WHERE tipo='entrada' AND status='realizado' AND date_trunc('month', data)=m),0) entradas,
            coalesce((SELECT sum(valor) FROM fin_lancamentos WHERE tipo='saida' AND status='realizado' AND date_trunc('month', data)=m),0) saidas
          FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '5 months', date_trunc('month', CURRENT_DATE), interval '1 month') m ORDER BY m`)).rows;
      }
      if (pode(u, 'doacoes')) {
        out.doacoes = await um(`SELECT count(*)::int qtd_mes, coalesce(sum(valor),0) valor_mes,
          (SELECT count(DISTINCT coalesce(nullif(doador_nome,''), 'anônimo'))::int FROM doacoes WHERE data >= date_trunc('month', CURRENT_DATE)) doadores_mes
          FROM doacoes WHERE data >= date_trunc('month', CURRENT_DATE)`);
        out.doacoes.por_tipo = (await q(`SELECT tipo, count(*)::int n FROM doacoes WHERE data >= date_trunc('month', CURRENT_DATE) GROUP BY tipo ORDER BY 2 DESC`)).rows;
      }
      if (pode(u, 'estoque')) {
        const itens = await saldoEstoque();
        out.estoque = { cestas: Number((itens.find(i => i.nome === 'Cesta básica') || {}).saldo || 0), abaixo_minimo: itens.filter(i => Number(i.minimo) > 0 && Number(i.saldo) < Number(i.minimo)).map(i => i.nome), itens: itens.length };
      }
      if (pode(u, 'educacao')) {
        out.educacao = await um(`SELECT
          (SELECT count(*)::int FROM edu_cursos WHERE publicado AND pilar='futuro') futuro_cursos,
          (SELECT count(*)::int FROM edu_cursos WHERE publicado AND pilar='desenvolve') desenvolve_cursos,
          (SELECT count(DISTINCT x.pessoa_id)::int FROM edu_matriculas x JOIN edu_cursos c ON c.id=x.curso_id WHERE c.pilar='futuro' AND x.status IN ('ativa','concluida')) futuro_alunos,
          (SELECT count(DISTINCT x.pessoa_id)::int FROM edu_matriculas x JOIN edu_cursos c ON c.id=x.curso_id WHERE c.pilar='desenvolve' AND x.status IN ('ativa','concluida')) desenvolve_alunos,
          (SELECT count(*)::int FROM edu_matriculas WHERE status='pendente') pendentes,
          (SELECT count(*)::int FROM edu_matriculas WHERE status='concluida' AND concluido_em >= date_trunc('month', now())) concluidos_mes`).catch(() => null);
      }
      if (pode(u, 'usuarios')) out.usuarios = await um('SELECT count(*) FILTER (WHERE ativo)::int ativos, count(*)::int total FROM ia_usuarios');
      res.json(out);
    } catch (e) { erro(res, e, 500); }
  });

  // ---------------- FINANCEIRO ----------------
  app.get('/api/gestao/financeiro/contas', exige('contas'), async (req, res) => {
    try {
      res.json({ contas: (await q(`SELECT c.*, c.saldo_inicial + coalesce((SELECT sum(CASE WHEN l.tipo='entrada' THEN l.valor ELSE -l.valor END) FROM fin_lancamentos l WHERE l.conta_id=c.id AND l.status='realizado'),0) saldo
        FROM fin_contas c ORDER BY c.ativo DESC, c.nome`)).rows });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/gestao/financeiro/contas', exige('contas', 'criar'), async (req, res) => {
    try {
      const b = req.body || {};
      if (b.id) {
        if (!pode(req.gu, 'contas', 'editar')) throw new Error('Sem permissão para editar contas.');
        await q('UPDATE fin_contas SET nome=$2, tipo=$3, saldo_inicial=$4, ativo=$5 WHERE id=$1', [Number(b.id), so(b.nome), so(b.tipo) || 'banco', numPonto(b.saldo_inicial) || 0, b.ativo !== false]);
        await auditar(req, 'alterou_conta', 'contas', b.id, { nome: so(b.nome) });
      } else {
        if (!so(b.nome)) throw new Error('Dê um nome à conta.');
        const r = await q('INSERT INTO fin_contas (nome, tipo, saldo_inicial) VALUES ($1,$2,$3) RETURNING id', [so(b.nome), so(b.tipo) || 'banco', numPonto(b.saldo_inicial) || 0]);
        await auditar(req, 'criou_conta', 'contas', r.rows[0].id, { nome: so(b.nome) });
      }
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/gestao/financeiro/lancamentos', exige('financeiro'), async (req, res) => {
    try {
      const de = so(req.query.de) || null, ate = so(req.query.ate) || null;
      const r = await q(`SELECT l.*, to_char(l.data,'YYYY-MM-DD') data, c.nome conta FROM fin_lancamentos l LEFT JOIN fin_contas c ON c.id=l.conta_id
        WHERE ($1::date IS NULL OR l.data >= $1) AND ($2::date IS NULL OR l.data <= $2) ORDER BY l.data DESC, l.id DESC LIMIT 1000`, [de, ate]);
      if (req.query.csv) {
        if (!pode(req.gu, 'financeiro', 'exportar')) return erro(res, 'Sem permissão para exportar.', 403);
        const linhas = [['data', 'tipo', 'valor', 'categoria', 'descricao', 'pessoa', 'conta', 'forma', 'status']].concat(r.rows.map(l => [l.data, l.tipo, String(l.valor).replace('.', ','), l.categoria, l.descricao, l.pessoa, l.conta, l.forma, l.status]));
        await auditar(req, 'exportou_lancamentos', 'financeiro', null, { de, ate, linhas: r.rows.length });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="lancamentos.csv"');
        return res.send('﻿' + linhas.map(l => l.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';')).join('\n'));
      }
      res.json({ lancamentos: r.rows, cat_entrada: CAT_ENTRADA, cat_saida: CAT_SAIDA });
    } catch (e) { erro(res, e, 500); }
  });
  async function criarLancamento(req, b, extra = {}) {
    const tipo = b.tipo === 'saida' ? 'saida' : 'entrada';
    const valor = numPonto(b.valor);
    if (!valor || valor <= 0) throw new Error('Informe um valor maior que zero.');
    if (!b.conta_id) throw new Error('Escolha a conta ou o caixa.');
    // saídas de quem não pode aprovar ficam pendentes (segregação de funções)
    const status = tipo === 'saida' && !pode(req.gu, 'financeiro', 'aprovar') ? 'pendente' : 'realizado';
    const r = await q(`INSERT INTO fin_lancamentos (tipo, data, valor, conta_id, categoria, descricao, pessoa, forma, documento, status, doacao_id, criado_por, aprovado_por, aprovado_em)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [tipo, so(b.data) || new Date().toISOString().slice(0, 10), valor, Number(b.conta_id), so(b.categoria) || null, so(b.descricao) || null, so(b.pessoa) || null,
        so(b.forma) || null, so(b.documento) || null, status, extra.doacao_id || null, req.gu.nome, status === 'realizado' ? req.gu.nome : null, status === 'realizado' ? new Date() : null]);
    return { id: r.rows[0].id, status };
  }
  app.post('/api/gestao/financeiro/lancamentos', exige('financeiro', 'criar'), async (req, res) => {
    try {
      const l = await criarLancamento(req, req.body || {});
      await auditar(req, 'lancou_' + ((req.body || {}).tipo === 'saida' ? 'saida' : 'entrada'), 'financeiro', l.id, { valor: (req.body || {}).valor, categoria: (req.body || {}).categoria, status: l.status });
      res.json({ ok: true, ...l });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/gestao/financeiro/lancamentos/acao', exige('financeiro'), async (req, res) => {
    try {
      const b = req.body || {}, id = Number(b.id);
      const l = (await q('SELECT * FROM fin_lancamentos WHERE id=$1', [id])).rows[0];
      if (!l) throw new Error('Lançamento não encontrado.');
      if (b.acao === 'aprovar') {
        if (!pode(req.gu, 'financeiro', 'aprovar')) throw new Error('Sem permissão para aprovar.');
        if (l.criado_por === req.gu.nome && !req.gu.admin) throw new Error('Quem lançou não pode aprovar o próprio lançamento. Peça a outra pessoa da Tesouraria.');
        await q("UPDATE fin_lancamentos SET status='realizado', aprovado_por=$2, aprovado_em=now() WHERE id=$1", [id, req.gu.nome]);
      } else if (b.acao === 'excluir') {
        if (!pode(req.gu, 'financeiro', 'excluir')) throw new Error('Sem permissão para excluir.');
        if (l.doacao_id) throw new Error('Este lançamento veio de uma doação. Exclua a doação.');
        await q('DELETE FROM fin_lancamentos WHERE id=$1', [id]);
      } else throw new Error('Ação inválida.');
      await auditar(req, b.acao + '_lancamento', 'financeiro', id, { valor: l.valor, tipo: l.tipo, descricao: l.descricao });
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });

  // ---------------- ESTOQUE ----------------
  async function saldoEstoque() {
    return (await q(`SELECT i.*, coalesce((SELECT sum(CASE WHEN m.tipo='saida' THEN -m.quantidade ELSE m.quantidade END) FROM estoque_movs m WHERE m.item_id=i.id),0) saldo
      FROM estoque_itens i WHERE i.ativo ORDER BY i.nome`)).rows;
  }
  async function movimentar(req, { item_id, tipo, quantidade, motivo, doacao_id, social_pedido_id, por }) {
    const qtd = numPonto(quantidade);
    if (!qtd || qtd <= 0) throw new Error('Informe a quantidade.');
    await q('INSERT INTO estoque_movs (item_id, tipo, quantidade, motivo, doacao_id, social_pedido_id, criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [Number(item_id), tipo, qtd, so(motivo) || null, doacao_id || null, social_pedido_id || null, por || (req && req.gu ? req.gu.nome : 'sistema')]);
  }
  app.get('/api/gestao/estoque', exige('estoque'), async (req, res) => {
    try {
      const movs = (await q(`SELECT m.*, i.nome item, i.unidade FROM estoque_movs m JOIN estoque_itens i ON i.id=m.item_id ORDER BY m.criado_em DESC LIMIT 200`)).rows;
      res.json({ itens: await saldoEstoque(), movimentos: movs });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/gestao/estoque/itens', exige('estoque', 'criar'), async (req, res) => {
    try {
      const b = req.body || {};
      if (!so(b.nome)) throw new Error('Dê um nome ao item.');
      const r = await q('INSERT INTO estoque_itens (nome, unidade, categoria, minimo) VALUES ($1,$2,$3,$4) RETURNING id', [so(b.nome), so(b.unidade) || 'unidade', so(b.categoria) || null, numPonto(b.minimo) || 0]);
      await auditar(req, 'criou_item_estoque', 'estoque', r.rows[0].id, { nome: so(b.nome) });
      res.json({ ok: true, id: r.rows[0].id });
    } catch (e) { erro(res, String(e.message || e).includes('duplicate') ? 'Já existe um item com esse nome.' : e); }
  });
  app.post('/api/gestao/estoque/mov', exige('estoque', 'editar'), async (req, res) => {
    try {
      const b = req.body || {};
      const tipo = ['entrada', 'saida', 'ajuste'].includes(b.tipo) ? b.tipo : null;
      if (!tipo) throw new Error('Escolha entrada ou saída.');
      if (tipo === 'saida') {
        const it = (await saldoEstoque()).find(i => i.id === Number(b.item_id));
        if (it && Number(it.saldo) < numPonto(b.quantidade)) throw new Error('Saldo insuficiente: há ' + Number(it.saldo) + ' ' + it.unidade + ' em estoque.');
      }
      await movimentar(req, { item_id: b.item_id, tipo, quantidade: b.quantidade, motivo: b.motivo });
      await auditar(req, 'estoque_' + tipo, 'estoque', b.item_id, { quantidade: b.quantidade, motivo: b.motivo });
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });

  // ---------------- DOAÇÕES (Tesouraria) ----------------
  app.get('/api/gestao/doacoes', exige('doacoes'), async (req, res) => {
    try {
      const r = await q(`SELECT d.*, to_char(d.data,'YYYY-MM-DD') data, i.nome item, c.nome conta FROM doacoes d LEFT JOIN estoque_itens i ON i.id=d.item_id LEFT JOIN fin_contas c ON c.id=d.conta_id ORDER BY d.data DESC, d.id DESC LIMIT 500`);
      if (req.query.csv) {
        if (!pode(req.gu, 'doacoes', 'exportar')) return erro(res, 'Sem permissão para exportar.', 403);
        const linhas = [['data', 'tipo', 'doador', 'contato', 'descricao', 'quantidade', 'unidade', 'valor']].concat(r.rows.map(d => [d.data, TIPOS_DOACAO[d.tipo] || d.tipo, d.anonima ? 'Anônima' : d.doador_nome, d.anonima ? '' : d.doador_contato, d.descricao, d.quantidade, d.unidade, d.valor == null ? '' : String(d.valor).replace('.', ',')]));
        await auditar(req, 'exportou_doacoes', 'doacoes', null, { linhas: r.rows.length });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="doacoes.csv"');
        return res.send('﻿' + linhas.map(l => l.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';')).join('\n'));
      }
      res.json({ doacoes: r.rows, tipos: TIPOS_DOACAO });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/gestao/doacoes', exige('doacoes', 'criar'), async (req, res) => {
    const cli = await pool.connect();
    try {
      const b = req.body || {};
      const tipo = TIPOS_DOACAO[b.tipo] ? b.tipo : null;
      if (!tipo) throw new Error('Escolha o tipo da doação.');
      const data = so(b.data) || new Date().toISOString().slice(0, 10);
      await cli.query('BEGIN');
      const d = (await cli.query(`INSERT INTO doacoes (tipo, data, doador_nome, doador_contato, doador_doc, descricao, quantidade, unidade, valor, anonima, criado_por)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [tipo, data, so(b.doador_nome) || null, so(b.doador_contato) || null, so(b.doador_doc) || null, so(b.descricao) || null,
          numPonto(b.quantidade), so(b.unidade) || null, numPonto(b.valor), !!b.anonima, req.gu.nome])).rows[0];
      if (tipo === 'dinheiro') {
        const valor = numPonto(b.valor);
        if (!valor || valor <= 0) throw new Error('Informe o valor recebido.');
        if (!b.conta_id) throw new Error('Escolha em qual conta ou caixa o dinheiro entrou.');
        const l = (await cli.query(`INSERT INTO fin_lancamentos (tipo, data, valor, conta_id, categoria, descricao, pessoa, forma, status, doacao_id, criado_por, aprovado_por, aprovado_em)
          VALUES ('entrada',$1,$2,$3,'Doação em dinheiro',$4,$5,$6,'realizado',$7,$8,$8,now()) RETURNING id`,
          [data, valor, Number(b.conta_id), so(b.descricao) || 'Doação', b.anonima ? 'Anônima' : (so(b.doador_nome) || null), so(b.forma) || null, d.id, req.gu.nome])).rows[0];
        await cli.query('UPDATE doacoes SET conta_id=$2, lancamento_id=$3 WHERE id=$1', [d.id, Number(b.conta_id), l.id]);
      } else {
        // itens entram no estoque (cria o item se for novo)
        const qtd = numPonto(b.quantidade);
        if (!qtd || qtd <= 0) throw new Error('Informe a quantidade doada.');
        let itemId = Number(b.item_id) || null;
        if (!itemId) {
          const nome = so(b.item_nome) || (tipo === 'cesta' ? 'Cesta básica' : '');
          if (!nome) throw new Error('Escolha o item do estoque ou escreva o nome de um item novo.');
          itemId = (await cli.query(`INSERT INTO estoque_itens (nome, unidade, categoria) VALUES ($1,$2,$3) ON CONFLICT (nome) DO UPDATE SET ativo=true RETURNING id`,
            [nome, so(b.unidade) || 'unidade', TIPOS_DOACAO[tipo]])).rows[0].id;
        }
        await cli.query('INSERT INTO estoque_movs (item_id, tipo, quantidade, motivo, doacao_id, criado_por) VALUES ($1,\'entrada\',$2,$3,$4,$5)',
          [itemId, qtd, 'Doação' + (b.anonima ? ' anônima' : so(b.doador_nome) ? ' de ' + so(b.doador_nome) : ''), d.id, req.gu.nome]);
        await cli.query('UPDATE doacoes SET item_id=$2 WHERE id=$1', [d.id, itemId]);
      }
      await cli.query('COMMIT');
      await auditar(req, 'registrou_doacao', 'doacoes', d.id, { tipo, valor: b.valor, quantidade: b.quantidade });
      res.json({ ok: true, id: d.id });
    } catch (e) { await cli.query('ROLLBACK').catch(() => {}); erro(res, e); }
    finally { cli.release(); }
  });
  app.post('/api/gestao/doacoes/excluir', exige('doacoes', 'excluir'), async (req, res) => {
    const cli = await pool.connect();
    try {
      const id = Number((req.body || {}).id);
      const d = (await cli.query('SELECT * FROM doacoes WHERE id=$1', [id])).rows[0];
      if (!d) throw new Error('Doação não encontrada.');
      await cli.query('BEGIN');
      await cli.query('DELETE FROM fin_lancamentos WHERE doacao_id=$1', [id]);
      await cli.query('DELETE FROM estoque_movs WHERE doacao_id=$1', [id]);
      await cli.query('DELETE FROM doacoes WHERE id=$1', [id]);
      await cli.query('COMMIT');
      await auditar(req, 'excluiu_doacao', 'doacoes', id, { tipo: d.tipo, valor: d.valor, quantidade: d.quantidade, doador: d.doador_nome });
      res.json({ ok: true });
    } catch (e) { await cli.query('ROLLBACK').catch(() => {}); erro(res, e); }
    finally { cli.release(); }
  });

  // gancho do Social: cesta entregue a uma família → sai 1 cesta do estoque (uma vez por pedido)
  async function cestaEntregue(pedidoId, por) {
    try {
      const it = (await q("SELECT id FROM estoque_itens WHERE nome='Cesta básica'")).rows[0];
      if (!it) return;
      const ja = (await q('SELECT 1 FROM estoque_movs WHERE social_pedido_id=$1', [pedidoId])).rows[0];
      if (ja) return;
      await movimentar(null, { item_id: it.id, tipo: 'saida', quantidade: 1, motivo: 'Entregue a uma família (Américo Social, pedido ' + pedidoId + ')', social_pedido_id: pedidoId, por });
    } catch (e) { console.error('estoque cesta:', e.message); }
  }

  return { verificar, pode, auditar, cestaEntregue };
}
