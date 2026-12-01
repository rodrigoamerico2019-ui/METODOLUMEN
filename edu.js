// =========================================================
//  AMÉRICO FUTURO e AMÉRICO DESENVOLVE — plataforma de cursos
//  Cursos → módulos → aulas (vídeo, texto, apostila PDF),
//  matrículas, progresso do aluno e certificado com código.
//  O aluno entra com a conta única do Instituto (CPF + senha).
//  A equipe administra pela Gestão (setor "educacao").
// =========================================================
import bcrypt from 'bcryptjs';
import express from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenDaPessoa, pessoaDoPedido, cpfValidoBR } from './social.js';

const LOGO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public', 'logo-instituto.png');
const PILARES = { futuro: 'Américo Futuro', desenvolve: 'Américo Desenvolve' };
export const TERMO_EDU_VERSAO = 'edu-1.0';
const so = v => String(v == null ? '' : v).trim();
const digitos = v => String(v || '').replace(/\D/g, '');

// aceita link do YouTube ou do Vimeo e devolve o endereço do player
export function videoEmbed(url) {
  const u = so(url); if (!u) return null;
  let m = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1] + '?rel=0&modestbranding=1';
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return 'https://player.vimeo.com/video/' + m[1];
  return null;
}

export async function initEdu(pool) {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS edu_arquivos (id SERIAL PRIMARY KEY, nome TEXT, mime TEXT, dados BYTEA, criado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS edu_cursos (
      id SERIAL PRIMARY KEY, pilar TEXT NOT NULL, titulo TEXT NOT NULL, resumo TEXT, descricao TEXT, instrutor TEXT,
      carga_horas NUMERIC DEFAULT 0, nivel TEXT, capa_id INT, acesso TEXT DEFAULT 'livre', publicado BOOLEAN DEFAULT false,
      certificado BOOLEAN DEFAULT true, ordem INT DEFAULT 0, criado_por TEXT, criado_em TIMESTAMPTZ DEFAULT now(), atualizado_em TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS edu_modulos (id SERIAL PRIMARY KEY, curso_id INT REFERENCES edu_cursos(id) ON DELETE CASCADE, titulo TEXT NOT NULL, ordem INT DEFAULT 0);
    CREATE TABLE IF NOT EXISTS edu_aulas (
      id SERIAL PRIMARY KEY, modulo_id INT REFERENCES edu_modulos(id) ON DELETE CASCADE, titulo TEXT NOT NULL,
      video_url TEXT, texto TEXT, material_id INT, duracao_min INT DEFAULT 0, ordem INT DEFAULT 0, previa BOOLEAN DEFAULT false);
    CREATE TABLE IF NOT EXISTS edu_matriculas (
      id SERIAL PRIMARY KEY, curso_id INT REFERENCES edu_cursos(id) ON DELETE CASCADE, pessoa_id INT REFERENCES social_pessoas(id) ON DELETE CASCADE,
      status TEXT DEFAULT 'ativa', criado_em TIMESTAMPTZ DEFAULT now(), aprovado_por TEXT, concluido_em TIMESTAMPTZ, certificado_codigo TEXT UNIQUE,
      UNIQUE (curso_id, pessoa_id));
    CREATE TABLE IF NOT EXISTS edu_progresso (
      pessoa_id INT REFERENCES social_pessoas(id) ON DELETE CASCADE, aula_id INT REFERENCES edu_aulas(id) ON DELETE CASCADE,
      concluida_em TIMESTAMPTZ DEFAULT now(), PRIMARY KEY (pessoa_id, aula_id));
  `);
}

export function registrarEdu(app, { pool, gestao }) {
  const q = (sql, p = []) => pool.query(sql, p);
  const erro = (res, e, st = 400) => res.status(st).json({ error: String(e && e.message || e) });
  const limite = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas tentativas. Espere alguns minutos.' } });

  // ---- quem está pedindo ----
  const aluno = (req, res, next) => { if (!pool) return erro(res, 'banco não configurado', 500); try { req.sp = pessoaDoPedido(req); next(); } catch (_) { erro(res, 'Entre na sua conta.', 401); } };
  const alunoOpcional = (req, res, next) => { try { req.sp = pessoaDoPedido(req); } catch (_) { req.sp = null; } next(); };
  const equipe = (acao = 'ver') => async (req, res, next) => {
    if (!pool) return erro(res, 'banco não configurado', 500);
    try { req.gu = await gestao.verificar(req); } catch (_) { return erro(res, 'Entre de novo no sistema.', 401); }
    if (!gestao.pode(req.gu, 'educacao', acao)) return erro(res, 'Você não tem permissão para esta ação em Cursos. Fale com o administrador.', 403);
    next();
  };

  // ---- estrutura de um curso (módulos + aulas), com progresso do aluno ----
  async function estrutura(cursoId, pessoaId) {
    const mods = (await q('SELECT id, titulo, ordem FROM edu_modulos WHERE curso_id=$1 ORDER BY ordem, id', [cursoId])).rows;
    const aulas = mods.length ? (await q(`SELECT a.id, a.modulo_id, a.titulo, a.video_url, a.texto, a.material_id, a.duracao_min, a.ordem, a.previa, f.nome material_nome
      FROM edu_aulas a LEFT JOIN edu_arquivos f ON f.id=a.material_id WHERE a.modulo_id = ANY($1) ORDER BY a.ordem, a.id`, [mods.map(m => m.id)])).rows : [];
    const feitas = pessoaId ? new Set((await q('SELECT aula_id FROM edu_progresso WHERE pessoa_id=$1 AND aula_id = ANY($2)', [pessoaId, aulas.map(a => a.id)])).rows.map(r => r.aula_id)) : new Set();
    return mods.map(m => ({ ...m, aulas: aulas.filter(a => a.modulo_id === m.id).map(a => ({ ...a, concluida: feitas.has(a.id) })) }));
  }
  async function matriculaDe(cursoId, pessoaId) {
    if (!pessoaId) return null;
    return (await q('SELECT * FROM edu_matriculas WHERE curso_id=$1 AND pessoa_id=$2', [cursoId, pessoaId])).rows[0] || null;
  }
  async function conferirConclusao(cursoId, pessoaId) {
    const r = (await q(`SELECT count(a.id)::int total, count(p.aula_id)::int feitas FROM edu_aulas a JOIN edu_modulos m ON m.id=a.modulo_id
      LEFT JOIN edu_progresso p ON p.aula_id=a.id AND p.pessoa_id=$2 WHERE m.curso_id=$1`, [cursoId, pessoaId])).rows[0];
    if (r.total && r.feitas >= r.total) {
      const codigo = 'IA-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      await q(`UPDATE edu_matriculas SET status='concluida', concluido_em=COALESCE(concluido_em, now()), certificado_codigo=COALESCE(certificado_codigo, $3)
        WHERE curso_id=$1 AND pessoa_id=$2 AND status IN ('ativa','concluida')`, [cursoId, pessoaId, codigo]);
      return true;
    }
    return false;
  }

  // ---------------- ALUNO ----------------
  app.post('/api/edu/cadastro', limite, async (req, res) => {
    try {
      const b = req.body || {};
      const cpf = digitos(b.cpf), nome = so(b.nome), tel = digitos(b.telefone), senha = String(b.senha || '');
      if (!nome || nome.split(/\s+/).length < 2) throw new Error('Escreva seu nome completo (ele vai no certificado).');
      if (!cpfValidoBR(cpf)) throw new Error('CPF inválido. Confira os números.');
      if (tel.length < 10) throw new Error('Informe um celular com DDD.');
      if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
      if (!b.consent) throw new Error('Para continuar, aceite o termo de uso dos seus dados.');
      if ((await q('SELECT 1 FROM social_pessoas WHERE cpf=$1', [cpf])).rows[0]) throw new Error('Este CPF já tem conta no Instituto. Use "Já tenho conta".');
      const r = await q(`INSERT INTO social_pessoas (cpf, nome, telefone, nascimento, email, senha_hash, consent_versao, consent_em, ultimo_acesso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,now(),now()) RETURNING id`, [cpf, nome, tel, b.nascimento || null, so(b.email) || null, await bcrypt.hash(senha, 10), TERMO_EDU_VERSAO]);
      res.json({ ok: true, token: tokenDaPessoa(r.rows[0].id) });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/login', limite, async (req, res) => {
    try {
      const b = req.body || {};
      const p = (await q('SELECT id, senha_hash FROM social_pessoas WHERE cpf=$1', [digitos(b.cpf)])).rows[0];
      if (!p || !(await bcrypt.compare(String(b.senha || ''), p.senha_hash))) throw new Error('CPF ou senha não conferem.');
      await q('UPDATE social_pessoas SET ultimo_acesso=now() WHERE id=$1', [p.id]);
      res.json({ ok: true, token: tokenDaPessoa(p.id) });
    } catch (e) { erro(res, e); }
  });
  // catálogo público (só cursos publicados)
  app.get('/api/edu/catalogo', alunoOpcional, async (req, res) => {
    try {
      if (!pool) return res.json({ cursos: [], pilares: PILARES });
      const cursos = (await q(`SELECT c.id, c.pilar, c.titulo, c.resumo, c.instrutor, c.carga_horas, c.nivel, c.capa_id, c.acesso, c.certificado,
          (SELECT count(*)::int FROM edu_aulas a JOIN edu_modulos m ON m.id=a.modulo_id WHERE m.curso_id=c.id) aulas,
          (SELECT count(*)::int FROM edu_matriculas x WHERE x.curso_id=c.id AND x.status IN ('ativa','concluida')) alunos
        FROM edu_cursos c WHERE c.publicado ORDER BY c.ordem, c.criado_em DESC`)).rows;
      let minhas = [];
      if (req.sp) minhas = (await q(`SELECT x.curso_id, x.status, x.certificado_codigo,
          (SELECT count(*)::int FROM edu_progresso p JOIN edu_aulas a ON a.id=p.aula_id JOIN edu_modulos m ON m.id=a.modulo_id WHERE p.pessoa_id=$1 AND m.curso_id=x.curso_id) feitas
        FROM edu_matriculas x WHERE x.pessoa_id=$1`, [req.sp])).rows;
      const pessoa = req.sp ? (await q('SELECT nome FROM social_pessoas WHERE id=$1', [req.sp])).rows[0] : null;
      res.json({ cursos, minhas, pilares: PILARES, pessoa });
    } catch (e) { erro(res, e, 500); }
  });
  app.get('/api/edu/curso', alunoOpcional, async (req, res) => {
    try {
      const c = (await q('SELECT * FROM edu_cursos WHERE id=$1 AND publicado', [Number(req.query.id)])).rows[0];
      if (!c) return erro(res, 'Curso não encontrado.', 404);
      const mat = await matriculaDe(c.id, req.sp);
      const liberado = mat && ['ativa', 'concluida'].includes(mat.status);
      const mods = await estrutura(c.id, liberado ? req.sp : null);
      // sem matrícula ativa: só títulos (e as aulas de prévia)
      mods.forEach(m => m.aulas.forEach(a => { a.video = (liberado || a.previa) ? videoEmbed(a.video_url) : null; if (!liberado && !a.previa) { a.texto = null; a.material_id = null; } delete a.video_url; }));
      res.json({ curso: c, modulos: mods, matricula: mat, pilar_nome: PILARES[c.pilar] });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/edu/matricular', aluno, async (req, res) => {
    try {
      const c = (await q('SELECT id, acesso FROM edu_cursos WHERE id=$1 AND publicado', [Number((req.body || {}).curso_id)])).rows[0];
      if (!c) throw new Error('Curso não encontrado.');
      const ja = await matriculaDe(c.id, req.sp);
      if (ja && ja.status !== 'cancelada') return res.json({ ok: true, status: ja.status });
      const st = c.acesso === 'aprovacao' ? 'pendente' : 'ativa';
      await q(`INSERT INTO edu_matriculas (curso_id, pessoa_id, status) VALUES ($1,$2,$3) ON CONFLICT (curso_id, pessoa_id) DO UPDATE SET status=$3, criado_em=now()`, [c.id, req.sp, st]);
      res.json({ ok: true, status: st });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/aula/concluir', aluno, async (req, res) => {
    try {
      const b = req.body || {};
      const a = (await q('SELECT a.id, m.curso_id FROM edu_aulas a JOIN edu_modulos m ON m.id=a.modulo_id WHERE a.id=$1', [Number(b.aula_id)])).rows[0];
      if (!a) throw new Error('Aula não encontrada.');
      const mat = await matriculaDe(a.curso_id, req.sp);
      if (!mat || !['ativa', 'concluida'].includes(mat.status)) throw new Error('Você não está matriculado neste curso.');
      if (b.desfazer) await q('DELETE FROM edu_progresso WHERE pessoa_id=$1 AND aula_id=$2', [req.sp, a.id]);
      else await q('INSERT INTO edu_progresso (pessoa_id, aula_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.sp, a.id]);
      const concluiu = b.desfazer ? false : await conferirConclusao(a.curso_id, req.sp);
      res.json({ ok: true, concluiu });
    } catch (e) { erro(res, e); }
  });
  // material (apostila): só para matriculados, ou se a aula for prévia
  app.get('/api/edu/material', async (req, res) => {
    try {
      let sp = null; try { sp = pessoaDoPedido({ headers: { authorization: 'Bearer ' + so(req.query.t) } }); } catch (_) {}
      const a = (await q('SELECT a.material_id, a.previa, m.curso_id FROM edu_aulas a JOIN edu_modulos m ON m.id=a.modulo_id WHERE a.id=$1', [Number(req.query.aula)])).rows[0];
      if (!a || !a.material_id) return erro(res, 'Material não encontrado.', 404);
      let ok = a.previa;
      if (!ok && sp) { const mat = await matriculaDe(a.curso_id, sp); ok = mat && ['ativa', 'concluida'].includes(mat.status); }
      if (!ok) { try { const u = await gestao.verificar({ headers: { authorization: 'Bearer ' + so(req.query.g) } }); ok = gestao.pode(u, 'educacao'); } catch (_) {} }
      if (!ok) return erro(res, 'Matricule-se no curso para baixar o material.', 403);
      const f = (await q('SELECT nome, mime, dados FROM edu_arquivos WHERE id=$1', [a.material_id])).rows[0];
      res.setHeader('Content-Type', f.mime || 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="' + encodeURIComponent(f.nome || 'material.pdf') + '"');
      res.send(f.dados);
    } catch (e) { erro(res, e, 500); }
  });
  app.get('/api/edu/capa/:id', async (req, res) => {
    try {
      const f = pool ? (await q('SELECT mime, dados FROM edu_arquivos WHERE id=$1', [Number(req.params.id)])).rows[0] : null;
      if (!f) return res.redirect('/logo-instituto.png');
      res.setHeader('Content-Type', f.mime); res.setHeader('Cache-Control', 'public, max-age=3600'); res.send(f.dados);
    } catch (_) { res.redirect('/logo-instituto.png'); }
  });

  // ---- certificado (PDF) e verificação pública pelo código ----
  function certificadoPdf({ nome, curso, pilar, horas, data, codigo, instrutor }) {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, info: { Title: 'Certificado ' + codigo } });
      const bufs = []; doc.on('data', b => bufs.push(b)); doc.on('end', () => resolve(Buffer.concat(bufs))); doc.on('error', reject);
      const W = doc.page.width, H = doc.page.height, AZUL = '#0D3B4E', OURO = '#B8912F';
      doc.rect(0, 0, W, H).fill('#F8F6EF');
      doc.lineWidth(3).strokeColor(OURO).rect(24, 24, W - 48, H - 48).stroke();
      doc.lineWidth(0.8).strokeColor(OURO).rect(34, 34, W - 68, H - 68).stroke();
      try { if (fs.existsSync(LOGO)) doc.image(LOGO, W / 2 - 45, 58, { width: 90, height: 90 }); } catch (_) {}
      doc.fillColor(OURO).font('Helvetica-Bold').fontSize(11).text((PILARES[pilar] || 'Instituto Américo').toUpperCase(), 0, 160, { width: W, align: 'center', characterSpacing: 3 });
      doc.fillColor(AZUL).font('Times-Bold').fontSize(40).text('Certificado de Conclusão', 0, 182, { width: W, align: 'center' });
      doc.fillColor('#3A4448').font('Helvetica').fontSize(13).text('Certificamos que', 0, 246, { width: W, align: 'center' });
      doc.fillColor(AZUL).font('Times-BoldItalic').fontSize(30).text(nome, 60, 268, { width: W - 120, align: 'center' });
      doc.fillColor('#3A4448').font('Helvetica').fontSize(13)
        .text('concluiu o curso', 0, 314, { width: W, align: 'center' });
      doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(18).text(curso, 80, 334, { width: W - 160, align: 'center' });
      doc.fillColor('#3A4448').font('Helvetica').fontSize(12)
        .text((horas ? 'com carga horária de ' + String(horas).replace('.', ',') + ' horas, ' : '') + 'em ' + new Date(data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }) + '.', 0, doc.y + 8, { width: W, align: 'center' });
      const ly = H - 118;
      doc.moveTo(W / 2 - 130, ly).lineTo(W / 2 + 130, ly).strokeColor(AZUL).lineWidth(0.8).stroke();
      doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(11).text('Instituto Américo', 0, ly + 6, { width: W, align: 'center' });
      if (instrutor) doc.fillColor('#5E6B6F').font('Helvetica').fontSize(9.5).text('Instrutor(a): ' + instrutor, 0, ly + 21, { width: W, align: 'center' });
      doc.fillColor('#5E6B6F').font('Helvetica').fontSize(8.5).text('Código de verificação: ' + codigo + '  ·  confira em trilumen.com.br/cursos.html?verificar=' + codigo, 0, H - 58, { width: W, align: 'center' });
      doc.end();
    });
  }
  async function dadosCertificado(where, params) {
    return (await q(`SELECT x.certificado_codigo codigo, x.concluido_em data, p.nome, c.titulo curso, c.pilar, c.carga_horas horas, c.instrutor, c.certificado
      FROM edu_matriculas x JOIN social_pessoas p ON p.id=x.pessoa_id JOIN edu_cursos c ON c.id=x.curso_id WHERE x.status='concluida' AND ${where}`, params)).rows[0];
  }
  app.get('/api/edu/certificado', async (req, res) => {
    try {
      let sp = null; try { sp = pessoaDoPedido({ headers: { authorization: 'Bearer ' + so(req.query.t) } }); } catch (_) {}
      if (!sp) return erro(res, 'Entre na sua conta.', 401);
      const d = await dadosCertificado('x.curso_id=$1 AND x.pessoa_id=$2', [Number(req.query.curso), sp]);
      if (!d) return erro(res, 'O certificado sai quando você concluir todas as aulas.', 404);
      if (!d.certificado) return erro(res, 'Este curso não emite certificado.', 400);
      const pdf = await certificadoPdf(d);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="certificado-' + d.codigo + '.pdf"');
      res.send(pdf);
    } catch (e) { erro(res, e, 500); }
  });
  app.get('/api/edu/verificar', async (req, res) => {
    try {
      const d = await dadosCertificado('x.certificado_codigo=$1', [so(req.query.codigo).toUpperCase()]);
      if (!d) return res.json({ valido: false });
      res.json({ valido: true, nome: d.nome, curso: d.curso, pilar: PILARES[d.pilar], horas: d.horas, data: d.data });
    } catch (e) { erro(res, e, 500); }
  });

  // ---------------- EQUIPE (Gestão) ----------------
  app.get('/api/edu/admin/cursos', equipe(), async (req, res) => {
    try {
      const cursos = (await q(`SELECT c.*,
          (SELECT count(*)::int FROM edu_modulos m WHERE m.curso_id=c.id) modulos,
          (SELECT count(*)::int FROM edu_aulas a JOIN edu_modulos m ON m.id=a.modulo_id WHERE m.curso_id=c.id) aulas,
          (SELECT count(*)::int FROM edu_matriculas x WHERE x.curso_id=c.id AND x.status IN ('ativa','concluida')) alunos,
          (SELECT count(*)::int FROM edu_matriculas x WHERE x.curso_id=c.id AND x.status='pendente') pendentes,
          (SELECT count(*)::int FROM edu_matriculas x WHERE x.curso_id=c.id AND x.status='concluida') concluidos
        FROM edu_cursos c ORDER BY c.pilar, c.ordem, c.criado_em DESC`)).rows;
      res.json({ cursos, pilares: PILARES });
    } catch (e) { erro(res, e, 500); }
  });
  app.get('/api/edu/admin/curso', equipe(), async (req, res) => {
    try {
      const c = (await q('SELECT * FROM edu_cursos WHERE id=$1', [Number(req.query.id)])).rows[0];
      if (!c) return erro(res, 'Curso não encontrado.', 404);
      const alunos = (await q(`SELECT x.id, x.status, x.criado_em, x.concluido_em, x.certificado_codigo, p.nome, p.telefone, p.email,
          (SELECT count(*)::int FROM edu_progresso g JOIN edu_aulas a ON a.id=g.aula_id JOIN edu_modulos m ON m.id=a.modulo_id WHERE g.pessoa_id=x.pessoa_id AND m.curso_id=x.curso_id) feitas
        FROM edu_matriculas x JOIN social_pessoas p ON p.id=x.pessoa_id WHERE x.curso_id=$1 ORDER BY x.status='pendente' DESC, x.criado_em DESC`, [c.id])).rows;
      res.json({ curso: c, modulos: await estrutura(c.id, null), alunos, pilares: PILARES });
    } catch (e) { erro(res, e, 500); }
  });
  app.post('/api/edu/admin/curso', equipe('criar'), async (req, res) => {
    try {
      const b = req.body || {};
      if (!PILARES[b.pilar]) throw new Error('Escolha o pilar: Futuro ou Desenvolve.');
      if (!so(b.titulo)) throw new Error('Dê um título ao curso.');
      const vals = [b.pilar, so(b.titulo), so(b.resumo), so(b.descricao), so(b.instrutor), Number(String(b.carga_horas || 0).replace(',', '.')) || 0, so(b.nivel),
        b.acesso === 'aprovacao' ? 'aprovacao' : 'livre', !!b.publicado, b.certificado !== false];
      let id = Number(b.id) || null;
      if (id) {
        if (!gestao.pode(req.gu, 'educacao', 'editar')) throw new Error('Sem permissão para editar cursos.');
        await q(`UPDATE edu_cursos SET pilar=$2, titulo=$3, resumo=$4, descricao=$5, instrutor=$6, carga_horas=$7, nivel=$8, acesso=$9, publicado=$10, certificado=$11, atualizado_em=now() WHERE id=$1`, [id, ...vals]);
      } else {
        id = (await q(`INSERT INTO edu_cursos (pilar, titulo, resumo, descricao, instrutor, carga_horas, nivel, acesso, publicado, certificado, criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`, [...vals, req.gu.nome])).rows[0].id;
      }
      await gestao.auditar(req, b.id ? 'alterou_curso' : 'criou_curso', 'educacao', id, { titulo: so(b.titulo), publicado: !!b.publicado });
      res.json({ ok: true, id });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/admin/curso/excluir', equipe('excluir'), async (req, res) => {
    try {
      const c = (await q('SELECT titulo FROM edu_cursos WHERE id=$1', [Number((req.body || {}).id)])).rows[0];
      if (!c) throw new Error('Curso não encontrado.');
      await q('DELETE FROM edu_cursos WHERE id=$1', [Number(req.body.id)]);
      await gestao.auditar(req, 'excluiu_curso', 'educacao', req.body.id, { titulo: c.titulo });
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  // arquivo (capa do curso ou apostila em PDF)
  app.post('/api/edu/admin/arquivo', equipe('editar'), express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'], limit: '12mb' }), async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw new Error('Envie uma imagem (capa) ou um PDF (apostila) de até 12 MB.');
      const mime = String(req.headers['content-type']).split(';')[0];
      const id = (await q('INSERT INTO edu_arquivos (nome, mime, dados) VALUES ($1,$2,$3) RETURNING id', [so(decodeURIComponent(req.query.nome || '')) || 'arquivo', mime, req.body])).rows[0].id;
      if (req.query.capa_de) await q('UPDATE edu_cursos SET capa_id=$2 WHERE id=$1', [Number(req.query.capa_de), id]);
      res.json({ ok: true, id });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/admin/modulo', equipe('editar'), async (req, res) => {
    try {
      const b = req.body || {};
      if (b.excluir) { await q('DELETE FROM edu_modulos WHERE id=$1', [Number(b.excluir)]); await gestao.auditar(req, 'excluiu_modulo', 'educacao', b.excluir); return res.json({ ok: true }); }
      if (b.mover) {
        const m = (await q('SELECT id, curso_id FROM edu_modulos WHERE id=$1', [Number(b.mover)])).rows[0];
        const lista = (await q('SELECT id FROM edu_modulos WHERE curso_id=$1 ORDER BY ordem, id', [m.curso_id])).rows.map(x => x.id);
        const i = lista.indexOf(m.id), j = i + (b.dir === 'cima' ? -1 : 1);
        if (j >= 0 && j < lista.length) { [lista[i], lista[j]] = [lista[j], lista[i]]; for (let k = 0; k < lista.length; k++) await q('UPDATE edu_modulos SET ordem=$2 WHERE id=$1', [lista[k], k]); }
        return res.json({ ok: true });
      }
      if (!so(b.titulo)) throw new Error('Dê um título ao módulo.');
      if (b.id) await q('UPDATE edu_modulos SET titulo=$2 WHERE id=$1', [Number(b.id), so(b.titulo)]);
      else await q('INSERT INTO edu_modulos (curso_id, titulo, ordem) VALUES ($1,$2,(SELECT coalesce(max(ordem)+1,0) FROM edu_modulos WHERE curso_id=$1))', [Number(b.curso_id), so(b.titulo)]);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/admin/aula', equipe('editar'), async (req, res) => {
    try {
      const b = req.body || {};
      if (b.excluir) { await q('DELETE FROM edu_aulas WHERE id=$1', [Number(b.excluir)]); await gestao.auditar(req, 'excluiu_aula', 'educacao', b.excluir); return res.json({ ok: true }); }
      if (b.mover) {
        const a = (await q('SELECT id, modulo_id FROM edu_aulas WHERE id=$1', [Number(b.mover)])).rows[0];
        const lista = (await q('SELECT id FROM edu_aulas WHERE modulo_id=$1 ORDER BY ordem, id', [a.modulo_id])).rows.map(x => x.id);
        const i = lista.indexOf(a.id), j = i + (b.dir === 'cima' ? -1 : 1);
        if (j >= 0 && j < lista.length) { [lista[i], lista[j]] = [lista[j], lista[i]]; for (let k = 0; k < lista.length; k++) await q('UPDATE edu_aulas SET ordem=$2 WHERE id=$1', [lista[k], k]); }
        return res.json({ ok: true });
      }
      if (!so(b.titulo)) throw new Error('Dê um título à aula.');
      if (so(b.video_url) && !videoEmbed(b.video_url)) throw new Error('Link de vídeo não reconhecido. Use um link do YouTube ou do Vimeo.');
      const vals = [so(b.titulo), so(b.video_url) || null, so(b.texto) || null, Number(b.material_id) || null, Number(b.duracao_min) || 0, !!b.previa];
      if (b.id) await q('UPDATE edu_aulas SET titulo=$2, video_url=$3, texto=$4, material_id=COALESCE($5, material_id), duracao_min=$6, previa=$7 WHERE id=$1', [Number(b.id), ...vals]);
      else await q('INSERT INTO edu_aulas (modulo_id, titulo, video_url, texto, material_id, duracao_min, previa, ordem) VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT coalesce(max(ordem)+1,0) FROM edu_aulas WHERE modulo_id=$1))', [Number(b.modulo_id), ...vals]);
      if (b.id && b.remover_material) await q('UPDATE edu_aulas SET material_id=NULL WHERE id=$1', [Number(b.id)]);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.post('/api/edu/admin/matricula', equipe('editar'), async (req, res) => {
    try {
      const b = req.body || {};
      const st = ['ativa', 'cancelada'].includes(b.status) ? b.status : null;
      if (!st) throw new Error('Ação inválida.');
      const r = await q('UPDATE edu_matriculas SET status=$2, aprovado_por=$3 WHERE id=$1 RETURNING curso_id', [Number(b.id), st, req.gu.nome]);
      if (!r.rows[0]) throw new Error('Matrícula não encontrada.');
      await gestao.auditar(req, st === 'ativa' ? 'aprovou_matricula' : 'cancelou_matricula', 'educacao', b.id);
      res.json({ ok: true });
    } catch (e) { erro(res, e); }
  });
  app.get('/api/edu/admin/resumo', equipe(), async (req, res) => {
    try {
      res.json((await q(`SELECT
        (SELECT count(*)::int FROM edu_cursos WHERE publicado AND pilar='futuro') futuro_cursos,
        (SELECT count(*)::int FROM edu_cursos WHERE publicado AND pilar='desenvolve') desenvolve_cursos,
        (SELECT count(DISTINCT x.pessoa_id)::int FROM edu_matriculas x JOIN edu_cursos c ON c.id=x.curso_id WHERE c.pilar='futuro' AND x.status IN ('ativa','concluida')) futuro_alunos,
        (SELECT count(DISTINCT x.pessoa_id)::int FROM edu_matriculas x JOIN edu_cursos c ON c.id=x.curso_id WHERE c.pilar='desenvolve' AND x.status IN ('ativa','concluida')) desenvolve_alunos,
        (SELECT count(*)::int FROM edu_matriculas WHERE status='pendente') pendentes,
        (SELECT count(*)::int FROM edu_matriculas WHERE status='concluida' AND concluido_em >= date_trunc('month', now())) concluidos_mes`)).rows[0]);
    } catch (e) { erro(res, e, 500); }
  });
}
