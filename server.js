// =========================================================
//  LÚMEN — servidor
//  - /api/chat   : conversa real com o Claude (chave fica segura no servidor)
//  - /api/alert  : dispara WhatsApp de emergência automaticamente
//  - /api/report : envia o relatório do atendimento por e-mail
//  Método Lúmen™ · "A luz só atravessa o que está alinhado."
// =========================================================
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import nodemailer from 'nodemailer';
import rateLimit from 'express-rate-limit';
import basicAuth from 'express-basic-auth';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomInt } from 'node:crypto';
import { initDb, dbReady, register, login, requireAuth, saveMessage, recentHistory, createInvite, listUsers,
         getProntuario, setProntuario, messagesSinceProfile, patientDaily, getUserBasic,
         todayCheckin, saveCheckin, checkinSeries, sessionDays, transcriptOfDay, triadAverages,
         emergencyContact, checkinStreak, getExtras, mergeVitorias, setNotasMentor,
         overviewStats, globalDaily, emotionsPredominant, dashboardHoje,
         savePushSub, pushSubsOf, deletePushSub, saveMentorMessage, unreadMentorMessages, markMentorRead, mentorMessagesAll,
         usersForReminders, reminderSent, markReminderSent,
         getCollectiveWisdom, setCollectiveWisdom, anonVictories, healingAggregate,
         userHasPhoto, setUserPhoto, saveAudio, setAudioSummary, getAudioBytes, listAudios, myAudios,
         palavraToday, setPalavra, usersForPalavra,
         PLANOS, provisionarAssinatura, mentorLogin, changeMentorLogin, changeMentorPassword, orgById, patientOrg, listOrganizations,
         criarResetSenhaMentor, checarResetTokenMentor, redefinirSenhaMentor,
         provisionarManual, setOrgStatus, setOrgLimite, markOrgPagamento,
         saveCheckout, getCheckoutBySub, markCheckoutProvisioned,
         saveScaleResponse, latestScales, scaleHistory, scalesForPatient,
         getActionPlan, saveActionPlan, setPlanDelivered, deliveredPlan, setPassoFeito,
         mapaNeeded, getMapa, getMapaBussola, saveMapaInicial, ultimoEncontro, getSaudacao, setSaudacao,
         getPatientPlan, setPatientPlan, patientReceivables, listReceivables, addReceivable, setReceivablePaid,
         listPayables, addPayable, setPayablePaid, deletePayable, financeSummary, financeDaily, reciboData, indicadores,
         generateMonthlyReceivables, receivablesForReminder, markReceivableReminded,
         listAppointments, patientAppointments, addAppointment, setAppointmentStatus, deleteAppointment, realizarConsulta,
         appointmentsForReminder, markAppointmentReminded,
         getMemberRole, listOrgMembers, registrarAuditoria, listAudit,
         getBranding, setBranding, setLogo, getLogo, clearLogo, adminSetMentorCredenciais,
         criarClienteRapido, listClients, getClientFull, updateClientDetails,
         getHealthProfile, saveHealthProfile, getSpiritualProfile, saveSpiritualProfile,
         addEmotionalAssessment, listEmotionalAssessments,
         listMedications, addMedication, suspendMedication,
         listGoals, addGoal, updateGoal, deleteGoal,
         listSessions, createSession, getSessionFull, updateSession, deleteSession,
         saveSessionRecord, saveSharedSummary, listSessionTasks, addSessionTask, updateSessionTask,
         statusAcessoCliente, criarAcessoCliente, checarAcessoToken, ativarAcessoCliente, revogarAcessoCliente,
         definirLoginPaciente, contaPaciente, trocarSenhaPaciente, contatoAcessoPaciente, usuarioDisponivel,
         orgAtiva, excluirOrganizacao, terapeutaDoPaciente, nomeDoPaciente,
         saveDayReport, setDayReportAnalysis, marcarOnline, onlineAgora, myDayReports, dayReportsForTherapist, setClassificacao, getClassificacao,
         terapeutaContato, salvarAlerta, alertaRecente, listAlertas, getTelefoneMentor, setTelefoneMentor, setEmergencyContact,
         listSupportContacts, saveSupportContacts, contatosDeRisco, getSafetyPlan, saveSafetyPlan, planoDiasDificeisTexto,
         listHope, addHope, deleteHope, getHopeMedia, hopeTexto, lgpdAssinado, assinarLGPD,
         setAnaliseMensagem, falasAnalisadas, getDailyQuestion, saveDailyQuestion, markDailyAnswered, recentDailyQuestions,
         dadosDoPeriodo, saveWeeklyReading, setWeeklyWhatsapp, listWeeklyReadings, lastWeeklyReading, getWeeklyReading, setWeeklyContent,
         pacientesParaLeituraSemanal, pacientesComSessaoAmanha, AREAS_PROF, listProfissionais, addProfissional, updateProfissional, acessoProfissional, removerProfissional,
         sharedForClient, concluirTarefaCliente, setWhatsOptout,
         listDocuments, addDocument, getDocument, deleteDocument,
         listConsents, addConsent, revokeConsent,
         reportData, salvarRelatorio, gravarPdfRelatorio, listReports, getReportPdf,
         reportParaEnvio, registrarEntrega, listDeliveries, deliveriesByClient } from './db.js';
import { buildReportPdf } from './relatorio.js';
import { buildReciboPdf } from './recibo.js';
import { buildLeituraPdf } from './leitura-pdf.js';
import { initSocial, registrarSocial } from './social.js';
import { initGestao, registrarGestao } from './gestao.js';
import { initEdu, registrarEdu } from './edu.js';
import { initDescida, registrarDescida } from './descida.js';
import { dbPool } from './db.js';
import { blocoAbertura } from './abertura.js';
import { ESCALAS, catalogoEscalas, escalaByKey, pontuar, faixaPorChave } from './escalas.js';
import { catalogoMapa, processarMapa, MAPA } from './mapa.js';
import { TERMO_LGPD_VERSAO, textoTermoLGPD } from './termo-lgpd.js';
import webpush from 'web-push';
import jwtLib from 'jsonwebtoken';

// --- Notificações push (PWA) ---
// Sanitiza as chaves (espaços/aspas/quebras colados por engano) e NUNCA derruba
// o servidor por chave inválida: só desliga o push e avisa no log.
const limpaChave = v => String(v || '').replace(/["'\s]/g, '').replace(/=+$/, '');
const VAPID_PUB = limpaChave(process.env.VAPID_PUBLIC_KEY);
const VAPID_PRIV = limpaChave(process.env.VAPID_PRIVATE_KEY);
let PUSH_ON = false;
if (VAPID_PUB && VAPID_PRIV) {
  try {
    webpush.setVapidDetails(
      (process.env.VAPID_SUBJECT || 'mailto:contato@metodolumen.com.br').trim(),
      VAPID_PUB, VAPID_PRIV
    );
    PUSH_ON = true;
  } catch (e) {
    console.warn(`  Push DESLIGADO — chave VAPID inválida (pública com ${VAPID_PUB.length} chars, esperado 87; privada com ${VAPID_PRIV.length}, esperado 43): ${e.message}`);
  }
}

// envia uma notificação a todos os aparelhos do paciente (limpa inscrições mortas)
async function sendPushToUser(uid, payload) {
  if (!PUSH_ON || !uid) return 0;
  const subs = await pushSubsOf(uid);
  let ok = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(payload)); ok++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await deletePushSub(s.endpoint).catch(() => {});
    }
  }
  return ok;
}

// --- Base de conhecimento do Método Lúmen (destilada das obras e do curso do Rodrigo) ---
// Lê TODOS os .md de knowledge/ (base doutrinária + as 60 aulas), concatena e injeta
// no sistema com prompt caching (fica profundo e barato por conversa).
const __dir = dirname(fileURLToPath(import.meta.url));
let KNOWLEDGE = '';
try {
  const dir = join(__dir, 'knowledge');
  const files = readdirSync(dir).filter(f => f.endsWith('.md')).sort();
  KNOWLEDGE = files.map(f => readFileSync(join(dir, f), 'utf8').trim()).join('\n\n\n').trim();
  console.log(`  Base de conhecimento: ${files.length} arquivo(s) — ${KNOWLEDGE.length} caracteres.`);
} catch {
  console.warn('  Aviso: pasta knowledge/ não encontrada — Lúmen roda sem a base do Método.');
}

const app = express();
// atrás do proxy da hospedagem (Render/Railway) — necessário p/ o rate limit ver o IP real
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));
// aceita relatório enviado via navigator.sendBeacon (Blob application/json)
app.use(express.text({ type: ['text/plain'], limit: '1mb' }));

// --- /api/health PÚBLICO (antes da trava) ---
// Só expõe indicadores true/false (nenhum segredo). Fica fora da senha para
// permitir monitorar o estado da IA/e-mail sem login.
app.get('/api/health', (req, res) => res.json({
  ok: true,
  ia: !!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_API_KEY.startsWith('coloque'),
  whatsapp: (process.env.WHATSAPP_PROVIDER || 'none'),
  email: !!process.env.SMTP_HOST,
  contas: dbReady,
  push: PUSH_ON,
  lembretes: PUSH_ON && String(process.env.REMINDERS || 'on') === 'on',
  coletivo: COLETIVO_ON && !!COLETIVO,
  audio: AUDIO_ON,
  transcricao: !!process.env.OPENAI_API_KEY,
  palavra: PALAVRA_ON,
  escalas: dbReady,
  pagamento: ASAAS_ON
}));

// ---------------------------------------------------------
//  CONTAS — cadastro (com código de convite), login e sessão
//  Ficam ANTES da trava BETA para o app conseguir logar.
// ---------------------------------------------------------
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } });

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try { res.json(await register(req.body || {})); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/auth/login', authLimiter, async (req, res) => {
  try { res.json(await login(req.body || {})); }
  catch (e) { res.status(401).json({ error: String(e.message || e) }); }
});
app.get('/api/auth/me', requireAuth, async (req, res) => {
  const conta = await contaPaciente(req.user?.uid).catch(() => null);
  const nomeCad = await nomeCadastro(req.user?.uid, req.user?.name);
  res.json({ ok: true, name: nomeCad || req.user?.name || '', role: req.user?.role || 'paciente',
             must_change: !!conta?.must_change, precisa_consentimento: !!conta?.precisa_consentimento });
});
// 1º acesso: troca da senha provisória criada pelo terapeuta (+ aceite do termo)
app.post('/api/auth/password', authLimiter, requireAuth, async (req, res) => {
  try { const b = req.body || {}; res.json(await trocarSenhaPaciente(req.user?.uid, { password: b.password, consent: !!b.consent })); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// histórico recente do próprio paciente (para retomar a conversa entre sessões)
app.get('/api/auth/history', requireAuth, async (req, res) => {
  try {
    res.json({ history: await recentHistory(req.user?.uid, 30) });
    // início de sessão é o momento certo de consolidar a jornada anterior
    updateProntuario(req.user?.uid).catch(e => console.error('prontuario:', e.message));
  }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  PRONTUÁRIO EVOLUTIVO — a Lúmen consolida a jornada do paciente
//  Roda no início de cada sessão, com modelo econômico (Haiku).
// ---------------------------------------------------------
const emAtualizacao = new Set();
async function updateProntuario(uid) {
  if (!uid || !dbReady || emAtualizacao.has(uid)) return;
  const novas = await messagesSinceProfile(uid);
  const pAtual = await getProntuario(uid).catch(() => null);
  const desde = pAtual && pAtual.updated_at ? new Date(pAtual.updated_at).getTime() : 0;
  const relNovos = (await myDayReports(uid, 10).catch(() => [])).filter(r => new Date(r.criado_em).getTime() > desde).reverse();
  if (novas.length + relNovos.length * 3 < 4) return; // pouca coisa nova; espera acumular
  emAtualizacao.add(uid);
  try {
    const atual = (await getProntuario(uid))?.prontuario || '(prontuário ainda vazio — primeira consolidação)';
    const trechos = novas.map(m => {
      const meta = m.meta ? ` [${m.meta.emocao || ''}/${m.meta.status || ''}]` : '';
      return `${new Date(m.created_at).toLocaleDateString('pt-BR')} ${m.role === 'user' ? 'PACIENTE' : 'LÚMEN'}${meta}: ${String(m.content).replace(/##META\{[\s\S]*?\}##\s*/, '').slice(0, 500)}`;
    }).join('\n') + (relNovos.length ? '\n\nRELATÓRIOS DO DIA QUE ELA ESCREVEU:\n' + relNovos.map(r => new Date(r.criado_em).toLocaleDateString('pt-BR') + ' RELATÓRIO: ' + String(r.texto || '').slice(0, 800)).join('\n') : '');
    // escalas de acompanhamento mais recentes (0–100) para a IA ler no contexto
    let blocoEscalas = '';
    try {
      const ult = await latestScales(uid);
      if (ult.length) {
        blocoEscalas = '\n\nESCALAS MAIS RECENTES (0–100 · o próprio paciente respondeu):\n' +
          ult.map(u => {
            const e = escalaByKey(u.scale_key); if (!e) return null;
            const f = faixaPorChave(u.scale_key, Number(u.score));
            const dir = e.direcao === 'menor_melhor' ? 'menor=melhor' : 'maior=melhor';
            return `- ${e.titulo}: ${u.score}/100 (${f ? f.rotulo : ''}; ${dir})`;
          }).filter(Boolean).join('\n');
      }
    } catch (_) {}
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
        max_tokens: 900,
        system: `Você mantém o PRONTUÁRIO EVOLUTIVO de um paciente do Método Lúmen (acompanhamento emocional cristão). Atualize o prontuário incorporando as conversas novas ao que já existia. Formato (máx ~500 palavras, direto, sem floreio):
JORNADA: síntese da caminhada até aqui (temas centrais, feridas em trabalho, contexto de vida relevante).
CORPO: como o corpo tem aparecido (sono, cansaço, cuidado físico).
ALMA: estado emocional predominante, padrões (vitimismo/avanço/crise), gatilhos conhecidos.
ESPÍRITO: a relação com Deus que transparece (fé, distância, práticas).
VITÓRIAS E GRATIDÕES: avanços conquistados e motivos de gratidão que a pessoa relatou (com datas aproximadas) — para a Lúmen celebrar e ancorar ensino.
ATENÇÃO: riscos, sinais de alerta, o que não esquecer na próxima conversa.
Preserve o que segue válido do prontuário anterior, corrija o que evoluiu, descarte o que ficou obsoleto.
AO FINAL, depois do prontuário, acrescente UMA linha exatamente neste formato com as vitórias/gratidões NOVAS destas conversas (array vazio se não houver):
##VITORIAS[{"data":"dd/mm","texto":"vitória em poucas palavras"}]##`,
        messages: [{ role: 'user', content: `PRONTUÁRIO ATUAL:\n${atual}\n\nCONVERSAS NOVAS DESDE A ÚLTIMA CONSOLIDAÇÃO:\n${trechos}${blocoEscalas}\n\nEscreva o prontuário atualizado completo (considere as escalas ao descrever CORPO/ALMA/ESPÍRITO e ATENÇÃO).` }]
      })
    });
    const data = await r.json();
    let texto = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (texto) {
      // separa as vitórias estruturadas do texto do prontuário
      const mv = texto.match(/##VITORIAS(\[[\s\S]*?\])##/);
      if (mv) {
        texto = texto.replace(mv[0], '').trim();
        try { await mergeVitorias(uid, JSON.parse(mv[1])); } catch (_) {}
      }
      await setProntuario(uid, texto);
      console.log(`  Prontuário consolidado (paciente ${uid}, ${novas.length} msgs novas).`);
    }
  } finally { emAtualizacao.delete(uid); }
}

// ---------------------------------------------------------
//  PLANO DE AÇÃO — a IA propõe um plano semanal ancorado na jornada
//  (Corpo/Alma/Espírito + prática). O mentor revisa e entrega ao paciente.
// ---------------------------------------------------------
async function gerarPlanoAcao(uid) {
  if (!uid || !dbReady) throw new Error('sem banco');
  const [pront, ult, triade, extras] = await Promise.all([
    getProntuario(uid), latestScales(uid), triadAverages(uid, 14), getExtras(uid)
  ]);
  const escalasTxt = (ult || []).map(u => {
    const e = escalaByKey(u.scale_key); if (!e) return null;
    const f = faixaPorChave(u.scale_key, Number(u.score));
    return `- ${e.titulo}: ${u.score}/100 (${f ? f.rotulo : ''})`;
  }).filter(Boolean).join('\n') || '(sem escalas respondidas ainda)';
  const triTxt = triade && triade.amostras > 0
    ? `Corpo ${triade.corpo ?? '—'} · Alma ${triade.alma ?? '—'} · Espírito ${triade.espirito ?? '—'} (média /10, 14 dias)`
    : '(sem leitura da tríade ainda)';
  const vits = (extras?.vitorias || []).slice(-5).map(v => `- ${v.texto}`).join('\n') || '(ainda não registradas)';

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
      max_tokens: 900,
      system: `Você é a Lúmen, apoio emocional cristão do Método Lúmen. Crie um PLANO DE AÇÃO SEMANAL para esta pessoa, prático, gentil e possível de cumprir (nada de metas pesadas). Ancorado na tríade Corpo, Alma e Espírito, com passos concretos do dia a dia e, quando fizer sentido, uma prática relacional. Fale com a pessoa em segunda pessoa (você), com carinho e esperança, sem clichês de terapia. NÃO é prescrição médica.
Responda SOMENTE com um JSON válido, sem texto fora dele, neste formato exato:
{"foco":"uma frase-âncora curta da semana (máx 90 caracteres)","passos":[{"dimensao":"Corpo|Alma|Espírito|Relações","titulo":"ação curta (máx 60 caracteres)","descricao":"como fazer, em 1 frase acolhedora (máx 160 caracteres)"}]}
Gere de 3 a 5 passos, variando as dimensões conforme a necessidade da pessoa (priorize onde ela está mais frágil).`,
      messages: [{ role: 'user', content:
`PRONTUÁRIO DA PESSOA:\n${pront?.prontuario || '(ainda em formação)'}\n\nESCALAS RECENTES:\n${escalasTxt}\n\nTRÍADE:\n${triTxt}\n\nVITÓRIAS RECENTES:\n${vits}\n\nGere o plano de ação em JSON.` }]
    })
  });
  const data = await r.json();
  let txt = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('a IA não retornou um plano válido');
  const plano = JSON.parse(m[0]);
  const passos = Array.isArray(plano.passos) ? plano.passos.map(p => ({
    dimensao: String(p.dimensao || '').slice(0, 20),
    titulo: String(p.titulo || '').slice(0, 80),
    descricao: String(p.descricao || '').slice(0, 220)
  })).filter(p => p.titulo) : [];
  if (!passos.length) throw new Error('plano sem passos');
  return saveActionPlan(uid, { foco: String(plano.foco || '').slice(0, 200), passos });
}

// ---------------------------------------------------------
//  MENTOR — gerar convites e ver pacientes (protegido por ADMIN_KEY)
//  Uso pelo navegador: /api/admin/invite?key=SUA_ADMIN_KEY&note=Maria&uses=1
// ---------------------------------------------------------
// Acesso ao painel: ADMIN_KEY = super-admin (Rodrigo, vê TODAS as orgs, req.orgId=null)
// OU token de mentor (Bearer) = vê apenas a própria organização (req.orgId setado).
async function requireAdmin(req, res, next) {
  const esperado = String(process.env.ADMIN_KEY || '').trim();
  const recebido = String(req.query.key || '').trim();
  if (esperado && recebido === esperado) { req.orgId = null; req.superAdmin = true; return next(); }
  let tok = null;
  try {
    // token de mentor: no header Authorization OU na query ?token= (para <audio src>)
    const h = req.headers.authorization || '';
    const raw = h.startsWith('Bearer ') ? h.slice(7) : (req.query.token ? String(req.query.token) : null);
    tok = raw ? jwtVerify(raw) : null;
  } catch (_) {}
  if (tok && tok.mentor) {
    // assinatura pausada pelo ADM → o painel do cliente para de funcionar até liberar
    try { if (!(await orgAtiva(tok.org_id))) return res.status(403).json({ error: 'A assinatura desta conta está pausada. Fale com a TRILUMEN para liberar o acesso.', pausado: true }); } catch (_) {}
    req.orgId = tok.org_id; req.mentorUid = tok.uid; return next();
  }
  res.status(403).json({ error: 'acesso não autorizado' });
}
function jwtVerify(token) {
  const jwt = jwtLib; return jwt.verify(token, process.env.JWT_SECRET || 'defina-JWT_SECRET-no-env');
}
// O painel ADM (super-admin) NÃO acessa pacientes — só negócio/licenças.
// Estas rotas exigem uma conta de mentor (com organização).
function soMentor(req, res, next) {
  if (req.superAdmin) return res.status(403).json({ error: 'O painel administrativo não acessa pacientes dos clientes.' });
  next();
}
// RBAC: carrega o papel do mentor (org_members). Sem registro explícito, um mentor é 'admin' da própria org.
async function carregaPapel(req, res, next) {
  let role = null;
  try { if (req.mentorUid) role = await getMemberRole(req.orgId, req.mentorUid); } catch (_) {}
  req.memberRole = role || (req.mentorUid ? 'admin' : null);
  next();
}
function permite(...roles) {
  return (req, res, next) => roles.includes(req.memberRole) ? next()
    : res.status(403).json({ error: 'Seu perfil não tem permissão para esta ação.' });
}

app.get('/api/admin/invite', requireAdmin, async (req, res) => {
  try {
    const org = req.orgId || 1; // super-admin gera para a org Método Lúmen por padrão
    const code = await createInvite(req.query.note || '', Math.max(1, Number(req.query.uses || 1)), org);
    res.json({ ok: true, code, note: req.query.note || '', usos: Number(req.query.uses || 1) });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/users', requireAdmin, soMentor, async (req, res) => {
  try { res.json({ pacientes: await listUsers(req.orgId, req.mentorUid || null) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// Torre de Controle: consultas de hoje + cobranças vencendo/atrasadas
app.get('/api/admin/dashboard', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await dashboardHoje(req.orgId)); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// agrupa as respostas de escalas por escala, com metadados, evolução e tendência
function montarEscalasPaciente(rows) {
  const porChave = {};
  for (const r of rows || []) {
    (porChave[r.scale_key] ||= []).push({ dia: r.dia, score: Number(r.score), em: r.created_at });
  }
  return ESCALAS.map(e => {
    const serie = porChave[e.key] || [];
    if (!serie.length) return { key: e.key, titulo: e.titulo, cor: e.cor, direcao: e.direcao, respostas: 0 };
    const ultimo = serie[serie.length - 1];
    const anterior = serie.length > 1 ? serie[serie.length - 2] : null;
    // "melhora" respeita a direção da escala (na ansiedade, cair é melhorar)
    let tendencia = 0;
    if (anterior) {
      const delta = ultimo.score - anterior.score;
      tendencia = e.direcao === 'menor_melhor' ? -delta : delta;
    }
    return {
      key: e.key, titulo: e.titulo, cor: e.cor, direcao: e.direcao,
      respostas: serie.length, serie,
      atual: ultimo.score, atual_em: ultimo.em,
      faixa: faixaPorChave(e.key, ultimo.score),
      tendencia   // >0 melhorou, <0 piorou, 0 estável/primeira
    };
  }).filter(x => x.respostas > 0);
}

// LINHA DO TEMPO: junta os eventos da jornada num fluxo cronológico único
function montarTimeline({ sessoes, escalasRows, audios, checkins, mentorMsgs, plano }) {
  const ev = [];
  const push = (ts, tipo, titulo, detalhe) => { if (ts) ev.push({ ts: new Date(ts).toISOString(), tipo, titulo, detalhe }); };
  for (const s of sessoes || []) push(s.fim || s.inicio || (s.dia + 'T12:00:00'), 'sessao', 'Conversa com a Lúmen', `${s.perguntas || 0} pergunta(s)`);
  for (const r of escalasRows || []) {
    const e = escalaByKey(r.scale_key); const f = faixaPorChave(r.scale_key, Number(r.score));
    push(r.created_at, 'escala', `Escala · ${e ? e.titulo : r.scale_key}`, `${r.score}/100${f ? ' · ' + f.rotulo : ''}`);
  }
  for (const a of audios || []) push(a.created_at, 'audio', 'Áudio — “Fala como está”', a.duration_sec ? `${a.duration_sec}s` : '');
  for (const c of checkins || []) push((c.dia || '') + 'T12:00:00', 'checkin', 'Check-in do dia',
    `${c.emocao || '—'} · corpo ${c.corpo}/alma ${c.alma}/espírito ${c.espirito}`);
  for (const m of mentorMsgs || []) push(m.created_at, 'mensagem', 'Mensagem sua ao paciente', String(m.texto || '').slice(0, 120));
  if (plano) {
    if (plano.gerado_em) push(plano.gerado_em, 'plano', 'Plano de ação gerado', plano.foco || '');
    if (plano.entregue && plano.entregue_em) push(plano.entregue_em, 'plano', 'Plano entregue ao paciente', plano.foco || '');
  }
  return ev.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 80);
}

// detalhe de um paciente: cadastro, prontuário, séries, esferas, vitórias e notas
app.get('/api/admin/patient', requireAdmin, soMentor, async (req, res) => {
  try {
    const id = Number(req.query.id);
    // mentor só acessa paciente da própria organização
    if (req.orgId && (await patientOrg(id)) !== req.orgId) return res.status(403).json({ error: 'sem acesso a este paciente' });
    if (!(await soDoTerapeuta(req, res, id))) return;
    const [basico, pront, diario, esferas, checkins, sessoes, extras, streak, audios, escalasRows, plano, mentorMsgs, mapa, planoFin, receberFin, consultasPac] = await Promise.all([
      getUserBasic(id), getProntuario(id), patientDaily(id, Number(req.query.days || 60)),
      triadAverages(id, 7), checkinSeries(id, 60), sessionDays(id), getExtras(id), checkinStreak(id), listAudios(id),
      scalesForPatient(id), getActionPlan(id), mentorMessagesAll(id), getMapa(id), getPatientPlan(id), patientReceivables(id),
      patientAppointments(id)
    ]);
    if (!basico) return res.status(404).json({ error: 'paciente não encontrado' });
    res.json({ paciente: basico, prontuario: pront?.prontuario || '', prontuario_em: pront?.updated_at || null,
               diario, esferas, checkins, sessoes, vitorias: extras.vitorias || [],
               notas_mentor: extras.notas_mentor || '', streak, audios,
               escalas: montarEscalasPaciente(escalasRows), plano: plano || null,
               timeline: montarTimeline({ sessoes, escalasRows, audios, checkins, mentorMsgs, plano }),
               mapa: mapa && mapa.mapa_em ? { respostas: mapa.mapa || [], risco: !!mapa.mapa_risco, em: mapa.mapa_em } : null,
               financeiro: { plano: planoFin || null, receber: receberFin || [] },
               consultas: consultasPac || [] });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// anotações privadas do mentor
app.post('/api/admin/notes', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    await setNotasMentor(Number(req.query.id), (req.body || {}).texto || ''); res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// PLANO DE AÇÃO — gerar com IA, editar e entregar ao paciente
app.post('/api/admin/plan/generate', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    if (!process.env.ANTHROPIC_API_KEY) return res.status(400).json({ error: 'IA não configurada' });
    const plano = await gerarPlanoAcao(Number(req.query.id));
    res.json({ ok: true, plano });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/plan/save', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const b = req.body || {};
    const plano = await saveActionPlan(Number(req.query.id), { foco: b.foco, passos: b.passos });
    res.json({ ok: true, plano });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/plan/deliver', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const plano = await setPlanDelivered(Number(req.query.id), !!(req.body || {}).entregue);
    res.json({ ok: true, plano });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== CENTRAL FINANCEIRA DO CONSULTÓRIO (mentor) =====
app.get('/api/admin/indicadores', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await indicadores(req.orgId, req.query.mes)); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/finance', requireAdmin, soMentor, async (req, res) => {
  try {
    const [resumo, receber, pagar, diario] = await Promise.all([
      financeSummary(req.orgId, req.query.mes), listReceivables(req.orgId), listPayables(req.orgId), financeDaily(req.orgId, req.query.mes)
    ]);
    res.json({ resumo, receber, pagar, diario });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/finance/receivable', requireAdmin, soMentor, async (req, res) => {
  try {
    const b = req.body || {};
    if (b.userId && req.orgId && (await patientOrg(Number(b.userId))) !== req.orgId) return res.status(403).json({ error: 'paciente de outra organização' });
    const r = await addReceivable({ orgId: req.orgId, userId: b.userId ? Number(b.userId) : null, descricao: b.descricao, valor: b.valor, vencimento: b.vencimento });
    res.json({ ok: true, id: r.id });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// recibo em PDF de uma cobrança paga (aberto/baixado com token na URL)
app.get('/api/admin/finance/receivable/recibo', requireAdmin, soMentor, async (req, res) => {
  try {
    const d = await reciboData(Number(req.query.id), req.orgId);
    const pdf = await buildReciboPdf(d);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + d.numero + '.pdf"');
    res.send(pdf);
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/finance/receivable/pay', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await setReceivablePaid(Number(req.query.id), req.orgId, !!(req.body || {}).pago)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/finance/payable', requireAdmin, soMentor, async (req, res) => {
  try { const r = await addPayable(req.orgId, req.body || {}); res.json({ ok: true, id: r.id }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/finance/payable/pay', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await setPayablePaid(Number(req.query.id), req.orgId, !!(req.body || {}).pago)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/finance/payable/delete', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await deletePayable(Number(req.query.id), req.orgId)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// plano/mensalidade do paciente (definido na ficha)
app.post('/api/admin/finance/plan', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const plano = await setPatientPlan(Number(req.query.id), req.body || {});
    res.json({ ok: true, plano });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== AGENDA DE CONSULTAS (mentor) =====
app.get('/api/admin/agenda', requireAdmin, soMentor, async (req, res) => {
  try { res.json({ consultas: await listAppointments(req.orgId, { from: req.query.from, to: req.query.to }) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/agenda', requireAdmin, soMentor, async (req, res) => {
  try {
    const b = req.body || {};
    if (b.userId && req.orgId && (await patientOrg(Number(b.userId))) !== req.orgId) return res.status(403).json({ error: 'paciente de outra organização' });
    const r = await addAppointment({ orgId: req.orgId, userId: Number(b.userId), quando: b.quando, duracao_min: b.duracao_min, modalidade: b.modalidade, local: b.local, obs: b.obs });
    res.json({ ok: true, id: r.id });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/agenda/status', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await setAppointmentStatus(Number(req.query.id), req.orgId, (req.body || {}).status)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/agenda/delete', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await deleteAppointment(Number(req.query.id), req.orgId)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== MÓDULO DE CLIENTES (Etapa 3) =====
const STAFF = ['owner', 'admin', 'professional', 'professional_secondary', 'reception'];
const CADASTRA = ['owner', 'admin', 'professional', 'reception'];
app.get('/api/admin/clients', requireAdmin, soMentor, carregaPapel, permite(...STAFF, 'financeiro'), async (req, res) => {
  try { res.json({ clientes: await listClients(req.orgId, { q: req.query.q, status: req.query.status }) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// ---- PROFISSIONAIS DA CLÍNICA (só dono/administrador da clínica gerencia; todos da equipe veem a lista) ----
const gerenciaEquipe = [requireAdmin, soMentor, carregaPapel, permite('owner', 'admin')];
app.get('/api/admin/team', requireAdmin, soMentor, carregaPapel, async (req, res) => {
  try { res.json({ areas: AREAS_PROF, profissionais: await listProfissionais(req.orgId), pode_gerenciar: ['owner', 'admin'].includes(req.memberRole) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/team', ...gerenciaEquipe, async (req, res) => {
  try {
    const b = req.body || {};
    const r = await addProfissional(req.orgId, b, req.mentorUid);
    let acesso = null;
    if (b.acesso) { const mid = r.id; acesso = await acessoProfissional(req.orgId, mid, req.mentorUid); }
    res.json({ ...r, acesso });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/team/update', ...gerenciaEquipe, async (req, res) => {
  try { res.json(await updateProfissional(req.orgId, Number(req.query.mid), req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/team/access', ...gerenciaEquipe, async (req, res) => {
  try { res.json(await acessoProfissional(req.orgId, Number(req.query.mid), req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/team/remove', ...gerenciaEquipe, async (req, res) => {
  try { res.json(await removerProfissional(req.orgId, Number(req.query.mid), req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

app.get('/api/admin/clients/members', requireAdmin, soMentor, carregaPapel, async (req, res) => {
  try { res.json({ membros: await listOrgMembers(req.orgId) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients', requireAdmin, soMentor, carregaPapel, permite(...CADASTRA), async (req, res) => {
  try { res.json({ ok: true, cliente: await criarClienteRapido(req.orgId, req.mentorUid, { ...(req.body || {}), ip: req.ip }) }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/clients/full', requireAdmin, soMentor, carregaPapel, permite(...STAFF, 'financeiro'), async (req, res) => {
  try {
    const id = Number(req.query.id);
    if (req.orgId && (await patientOrg(id)) !== req.orgId) return res.status(403).json({ error: 'paciente de outra organização' });
    const c = await getClientFull(id);
    if (!c) return res.status(404).json({ error: 'paciente não encontrado' });
    res.json(c);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/update', requireAdmin, soMentor, carregaPapel, permite(...CADASTRA), async (req, res) => {
  try {
    const id = Number(req.query.id);
    if (req.orgId && (await patientOrg(id)) !== req.orgId) return res.status(403).json({ error: 'paciente de outra organização' });
    res.json(await updateClientDetails(id, req.orgId, req.mentorUid, { ...(req.body || {}), ip: req.ip }));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/clients/audit', requireAdmin, soMentor, carregaPapel, permite('owner', 'admin', 'professional'), async (req, res) => {
  try {
    const id = Number(req.query.id) || null;
    if (id && req.orgId && (await patientOrg(id)) !== req.orgId) return res.status(403).json({ error: 'paciente de outra organização' });
    res.json({ eventos: await listAudit(req.orgId, id) });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ===== ETAPA 4: dados clínicos sensíveis (perfis clínicos) =====
const CLINICO = ['owner', 'admin', 'professional', 'professional_secondary'];
async function clienteDaOrg(req, res) {
  const id = Number(req.query.id);
  if (req.orgId && (await patientOrg(id)) !== req.orgId) { res.status(403).json({ error: 'paciente de outra organização' }); return null; }
  return id;
}
const clin = [requireAdmin, soMentor, carregaPapel, permite(...CLINICO)];
// realizar a consulta = marca realizada E cria/vincula o prontuário da sessão
app.post('/api/admin/agenda/realizar', ...clin, async (req, res) => {
  try { res.json(await realizarConsulta(Number(req.query.id), req.orgId, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// Saúde
app.get('/api/admin/clients/health', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ perfil: await getHealthProfile(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/health', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json(await saveHealthProfile(id, req.orgId, (req.body || {}).dados || req.body, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// Espiritual
app.get('/api/admin/clients/spiritual', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ perfil: await getSpiritualProfile(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/spiritual', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; const b = req.body || {}; res.json(await saveSpiritualProfile(id, req.orgId, b.ativo, b.dados || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// Emocional
app.get('/api/admin/clients/emotional', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ avaliacoes: await listEmotionalAssessments(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/emotional', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; const b = req.body || {}; res.json(await addEmotionalAssessment(id, req.orgId, b.escalas || {}, b.campos || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// Medicamentos
app.get('/api/admin/clients/meds', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ meds: await listMedications(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/meds', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ ok: true, ...(await addMedication(id, req.orgId, req.body || {}, req.mentorUid)) }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/meds/suspend', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; const b = req.body || {}; res.json(await suspendMedication(Number(req.query.medId), req.orgId, id, b.motivo, b.data_suspensao, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// Objetivos
app.get('/api/admin/clients/goals', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ goals: await listGoals(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/goals', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ ok: true, ...(await addGoal(id, req.orgId, req.body || {}, req.mentorUid)) }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/goals/update', ...clin, async (req, res) => {
  try { res.json(await updateGoal(Number(req.query.goalId), req.orgId, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/goals/delete', ...clin, async (req, res) => {
  try { res.json(await deleteGoal(Number(req.query.goalId), req.orgId)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== ETAPA 5: sessões + prontuário (privado) + resumo (compartilhável) + tarefas =====
// confere que a sessão é da organização do mentor; guarda a sessão em req._sessao
async function sessaoDaOrg(req, res) {
  const sid = Number(req.query.sessionId);
  if (!sid) { res.status(400).json({ error: 'sessão inválida' }); return null; }
  const full = await getSessionFull(sid, req.orgId);
  if (!full) { res.status(404).json({ error: 'sessão não encontrada' }); return null; }
  req._sessao = full; return sid;
}
// lista de sessões do cliente
app.get('/api/admin/clients/sessions', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ sessions: await listSessions(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// cria sessão
app.post('/api/admin/clients/sessions', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ ok: true, ...(await createSession(id, req.orgId, req.body || {}, req.mentorUid)) }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// detalhe da sessão (sessão + prontuário privado + resumo + tarefas)
app.get('/api/admin/clients/session', ...clin, async (req, res) => {
  try { const sid = await sessaoDaOrg(req, res); if (sid == null) return; res.json(req._sessao); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/session/update', ...clin, async (req, res) => {
  try { const sid = await sessaoDaOrg(req, res); if (sid == null) return;
    res.json(await updateSession(sid, req.orgId, req._sessao.sessao.client_user_id, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/session/delete', ...clin, async (req, res) => {
  try { const sid = await sessaoDaOrg(req, res); if (sid == null) return;
    res.json(await deleteSession(sid, req.orgId, req._sessao.sessao.client_user_id, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// prontuário PRIVADO da sessão (nunca vai automático ao cliente)
app.post('/api/admin/clients/session/record', ...clin, async (req, res) => {
  try { const sid = await sessaoDaOrg(req, res); if (sid == null) return;
    res.json(await saveSessionRecord(sid, req.orgId, req._sessao.sessao.client_user_id, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// resumo COMPARTILHÁVEL da sessão (liberado manualmente pelo mentor)
app.post('/api/admin/clients/session/summary', ...clin, async (req, res) => {
  try { const sid = await sessaoDaOrg(req, res); if (sid == null) return;
    res.json(await saveSharedSummary(sid, req.orgId, req._sessao.sessao.client_user_id, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// tarefas do cliente (todas ou de uma sessão)
app.get('/api/admin/clients/tasks', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json({ tasks: await listSessionTasks(id, { sessionId: req.query.sessionId ? Number(req.query.sessionId) : null }) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/tasks', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    const sid = req.query.sessionId ? Number(req.query.sessionId) : null;
    if (sid && !(await getSessionFull(sid, req.orgId))) return res.status(404).json({ error: 'sessão não encontrada' });
    res.json({ ok: true, ...(await addSessionTask(id, req.orgId, sid, req.body || {}, req.mentorUid)) }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/tasks/update', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json(await updateSessionTask(Number(req.query.taskId), req.orgId, id, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== CONSENTIMENTOS (LGPD) — RBAC clínico =====
app.get('/api/admin/clients/consents', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ consents: await listConsents(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/consents', ...clin, async (req, res) => {
  try {
    const id = await clienteDaOrg(req, res); if (id == null) return;
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
    res.json({ ok: true, ...(await addConsent(id, req.orgId, req.body || {}, req.mentorUid, ip)) });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/consents/revoke', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json(await revokeConsent(Number(req.query.consentId), req.orgId, id, (req.body || {}).motivo, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== DOCUMENTOS do cliente (exames, laudos, contratos) — RBAC clínico =====
app.get('/api/admin/clients/documents', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json({ documentos: await listDocuments(id) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/documents', ...clin,
  express.raw({ type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/octet-stream', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], limit: '12mb' }),
  async (req, res) => {
    try {
      const id = await clienteDaOrg(req, res); if (id == null) return;
      const buf = req.body;
      if (!buf || !buf.length) return res.status(400).json({ error: 'arquivo vazio ou tipo não aceito' });
      const nome = req.query.nome ? decodeURIComponent(String(req.query.nome)) : 'documento';
      const tipo = req.query.tipo ? String(req.query.tipo) : null;
      const mime = req.headers['content-type'] || 'application/octet-stream';
      res.json({ ok: true, ...(await addDocument(id, req.orgId, { nome, tipo, mime, bytes: buf }, req.mentorUid)) });
    } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
  });
// tipos que podem abrir INLINE com segurança (não executam script). SVG/HTML/XML → download forçado.
const INLINE_SEGURO = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
app.get('/api/admin/clients/documents/file', ...clin, async (req, res) => {
  try {
    const d = await getDocument(Number(req.query.docId), req.orgId);
    if (!d || !d.bytes) return res.status(404).json({ error: 'documento não encontrado' });
    if (req.orgId && (await patientOrg(d.client_user_id)) !== req.orgId) return res.status(403).json({ error: 'de outra organização' });
    const mime = String(d.mime || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    const seguroInline = INLINE_SEGURO.has(mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');                    // impede o navegador de "adivinhar" o tipo
    res.setHeader('Content-Type', seguroInline ? mime : 'application/octet-stream');
    const inline = !req.query.download && seguroInline;                    // só abre inline o que é seguro
    res.setHeader('Content-Disposition', (inline ? 'inline' : 'attachment') + '; filename="' + encodeURIComponent(d.nome || 'documento') + '"');
    res.send(d.bytes);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/documents/delete', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return; res.json(await deleteDocument(Number(req.query.docId), req.orgId, id, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== ETAPA 6: acesso do cliente ao app (convite) + portal do compartilhado =====
const baseUrl = req => process.env.APP_URL || (req.protocol + '://' + req.get('host'));
// endereço do APP do paciente: no domínio painel.* a raiz "/" abre o painel, então
// links para o paciente nunca podem usar esse host.
const appUrl = req => {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  const host = String(req.hostname || '').toLowerCase();
  if (host.startsWith('painel.') || host === 'trilumen.com.br' || host.startsWith('www.')) return 'https://metodolumen.onrender.com';
  return req.protocol + '://' + req.get('host');
};
// status do acesso (tem senha? há convite pendente?)
app.get('/api/admin/clients/access', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    const st = await statusAcessoCliente(id);
    if (st && st.convite) st.convite.link = appUrl(req) + '/acesso.html?t=' + st.convite.token;
    if (st) st.app = appUrl(req) + '/instalar.html';
    res.json(st || {}); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// gera o convite; se body.enviar e houver e-mail, manda por e-mail
app.post('/api/admin/clients/access', ...clin, async (req, res) => {
  try {
    const id = await clienteDaOrg(req, res); if (id == null) return;
    const a = await criarAcessoCliente(id, req.orgId, req.mentorUid);
    const link = appUrl(req) + '/acesso.html?t=' + a.token;
    let enviado = false, erroEnvio = null;
    const t = mailer();
    if ((req.body || {}).enviar && a.email && t) {
      const org = req.orgId ? await orgById(req.orgId).catch(() => null) : null;
      const clinica = (org && org.nome) || 'TriLumen';
      try {
        await t.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER, to: a.email,
          subject: 'Seu acesso ao app — ' + clinica,
          html: `<p>Olá, ${a.nome.split(' ')[0]}.</p>
            <p>Seu acompanhamento em <b>${clinica}</b> agora tem um espaço no aplicativo, onde você pode
            conversar, acompanhar sua caminhada e ver o que combinamos nas sessões.</p>
            <p><a href="${link}" style="background:#D4AF37;color:#1a1a1a;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">Criar minha senha e entrar</a></p>
            <p style="color:#666;font-size:13px">O link vale por 7 dias e só pode ser usado uma vez.
            Se não foi você que pediu, é só ignorar este e-mail.</p>
            <p style="color:#666;font-size:13px">— ${clinica}</p>`
        });
        enviado = true;
      } catch (e) { erroEnvio = String(e.message || e); }
    } else if ((req.body || {}).enviar && !a.email) erroEnvio = 'paciente sem e-mail cadastrado';
    else if ((req.body || {}).enviar && !t) erroEnvio = 'e-mail não configurado no servidor';
    res.json({ ok: true, link, email: a.email, enviado, erroEnvio });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// usuário + senha provisória definidos pelo terapeuta (o paciente troca a senha no 1º acesso)
app.post('/api/admin/clients/login', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    const b = req.body || {};
    const r = await definirLoginPaciente(id, req.orgId, req.mentorUid, { username: b.username, password: b.password });
    res.json({ ...r, app: appUrl(req) + '/instalar.html' }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// quais canais de envio estão configurados neste servidor (o painel mostra só os que funcionam)
function canaisEnvio() {
  return {
    whatsapp: (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase().trim() !== 'none',
    email: !!mailer(),
    sms: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_SMS_FROM)
  };
}
app.get('/api/admin/canais', requireAdmin, (req, res) => res.json(canaisEnvio()));

const escHtmlSrv = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function senhaProvisoria() {
  const c = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => c[randomInt(c.length)]).join('');
}
// ENVIAR ACESSO: cria usuário + senha provisória e manda o link do app pelos canais escolhidos.
// Se o paciente já tinha trocado a senha, gera uma nova provisória (exige confirmação no painel).
app.post('/api/admin/clients/access/send', ...clin, async (req, res) => {
  try {
    const id = await clienteDaOrg(req, res); if (id == null) return;
    const b = req.body || {};
    const pedidos = ['whatsapp', 'email', 'sms'].filter(k => Array.isArray(b.canais) && b.canais.includes(k));
    if (!pedidos.length) return res.status(400).json({ error: 'Escolha pelo menos um canal de envio.' });
    const c = await contatoAcessoPaciente(id, req.mentorUid);
    if (!c) return res.status(404).json({ error: 'Paciente não encontrado.' });
    if (c.ja_ativo && !b.redefinir) return res.status(409).json({ error: 'Este paciente já criou a própria senha. Confirme para gerar uma nova senha provisória.', ja_ativo: true });

    const usuario = c.usuario || await usuarioDisponivel(c.nome);
    const senha = senhaProvisoria();
    await definirLoginPaciente(id, req.orgId, req.mentorUid, { username: usuario, password: senha });

    const link = appUrl(req) + '/instalar.html';
    const primeiro = String(c.nome || '').trim().split(' ')[0] || 'você';
    const clinica = c.clinica || 'Instituto Américo';
    const corpo = `Seu acesso ao nosso app de acompanhamento está pronto. 📲\n\n` +
      `1) Instale o app pelo Google Chrome (no Android, não use outro navegador): ${link}\n2) Entre com:\n👤 Usuário: ${usuario}\n🔑 Senha provisória: ${senha}\n\n` +
      `No primeiro acesso você cria a sua própria senha e responde algumas perguntas rápidas para começarmos bem.`;
    const disp = canaisEnvio();
    const resultados = [];
    for (const canal of pedidos) {
      if (!disp[canal]) { resultados.push({ canal, ok: false, erro: 'não configurado no servidor' }); continue; }
      try {
        if (canal === 'whatsapp') {
          if (!c.celular) throw new Error('paciente sem celular cadastrado');
          const r = await sendWhatsApp(c.celular, msgWhatsCentral({ primeiro, clinica, profissional: c.profissional, corpo }));
          if (!r.sent) throw new Error(r.detail || 'o provedor não confirmou o envio');
        } else if (canal === 'sms') {
          if (!c.celular) throw new Error('paciente sem celular cadastrado');
          const r = await sendSms(c.celular, `${clinica}: Olá, ${primeiro}! Instale o app pelo Google Chrome: ${link} | Usuário: ${usuario} | Senha provisória: ${senha}`);
          if (!r.sent) throw new Error(r.detail || 'o provedor não confirmou o envio');
        } else if (canal === 'email') {
          if (!c.email) throw new Error('paciente sem e-mail cadastrado');
          const assina = (c.profissional ? c.profissional + ' · ' : '') + clinica;
          await mailer().sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER, to: c.email,
            subject: 'Seu acesso ao app — ' + clinica,
            text: `Olá, ${primeiro}!\n\n${corpo}\n\n— ${assina}`,
            html: `<p>Olá, ${escHtmlSrv(primeiro)}!</p>
              <p>Seu acesso ao nosso app de acompanhamento está pronto.</p>
              <p><a href="${link}" style="background:#D4AF37;color:#1a1a1a;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">Instalar o app</a></p>
              <p>Entre com:<br>👤 <b>Usuário:</b> ${escHtmlSrv(usuario)}<br>🔑 <b>Senha provisória:</b> ${escHtmlSrv(senha)}</p>
              <p>No primeiro acesso você cria a sua própria senha e responde algumas perguntas rápidas para começarmos bem.</p>
              <p style="color:#666;font-size:13px">— ${escHtmlSrv(assina)}</p>`
          });
        }
        resultados.push({ canal, ok: true });
      } catch (e) { resultados.push({ canal, ok: false, erro: String(e.message || e) }); }
    }
    await registrarAuditoria({ orgId: req.orgId, userId: req.mentorUid, clientId: id, acao: 'acesso_enviado', entidade: 'client_access', entidadeId: id,
      dados: { canais: resultados.map(r => r.canal + ':' + (r.ok ? 'ok' : 'falhou')) } }).catch(() => {});
    res.json({ ok: true, usuario, senha, link, resultados });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/access/revoke', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json(await revogarAcessoCliente(id, req.orgId, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// paciente não quer (ou volta a querer) lembretes por WhatsApp
app.post('/api/admin/clients/whats-optout', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json(await setWhatsOptout(id, req.orgId, !!(req.body || {}).optout, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// --- lado do cliente (público: só o token vale) ---
app.get('/api/access/check', authLimiter, async (req, res) => {
  try { const d = await checarAcessoToken(req.query.t);
    if (!d) return res.status(404).json({ error: 'Convite inválido ou expirado.' });
    res.json(d); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/access/activate', authLimiter, async (req, res) => {
  try { const b = req.body || {}; res.json(await ativarAcessoCliente(b.token, b.password)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// portal: só o que o profissional liberou
app.get('/api/me/shared', requireAuth, async (req, res) => {
  try { res.json(await sharedForClient(req.user.uid)); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/tasks/done', requireAuth, async (req, res) => {
  try { const b = req.body || {}; res.json(await concluirTarefaCliente(Number(b.taskId), req.user.uid, b.feito)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// SAUDAÇÃO DA JORNADA — uma linha humana e real que retoma o ASSUNTO concreto
// da última conversa (nada de "de onde paramos"). Gerada 1x por conversa (cache).
// TOQUE DO DIA — a frase da tela inicial (e do lembrete da manhã). Fala COM a paciente,
// como uma amiga que acompanha a jornada dela: puxa o compromisso concreto mais importante
// (passo do plano, tarefa da sessão, meta, algo que ela disse que ia fazer), uma luta em curso
// ou uma vitória. Muda por período do dia (manhã/tarde/noite) e quando há conversa nova.
function periodoAgora() {
  const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
  return (hora >= 5 && hora < 12) ? 'manha' : (hora >= 12 && hora < 18) ? 'tarde' : 'noite';
}
// 'MARCELINA' / 'marcelina' → 'Marcelina' (mantém como está quem já escreveu certo)
function formatarNome(n) {
  const s = String(n || '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().replace(/(^|\s|-)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/ (Da|De|Do|Das|Dos|E)(?= )/g, w => w.toLowerCase());
}
async function nomeCadastro(uid, reserva) {
  const n = await nomeDoPaciente(uid).catch(() => '');
  return formatarNome(n || reserva || '');
}
function hojeSP() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); }

// compromissos em aberto: o que a paciente tem pra fazer na jornada
async function compromissosPaciente(uid) {
  const [plano, tarefas, metas, chk] = await Promise.all([
    deliveredPlan(uid).catch(() => null), listSessionTasks(uid).catch(() => []),
    listGoals(uid).catch(() => []), todayCheckin(uid).catch(() => null)
  ]);
  const l = [];
  if (plano && Array.isArray(plano.passos)) {
    const feitos = (plano.passos_feitos || []).map(Number);
    const pend = plano.passos.map((p, i) => ({ ...p, i })).filter(p => !feitos.includes(p.i));
    if (pend.length) l.push(`PLANO DA SEMANA (foco "${plano.foco || ''}") — passos ainda NÃO feitos: ` + pend.map(p => `${p.titulo}${p.descricao ? ' (' + p.descricao + ')' : ''}`).join('; ') + '.');
    else if (plano.passos.length) l.push(`PLANO DA SEMANA: ela concluiu todos os ${plano.passos.length} passos (foco "${plano.foco || ''}") — vale celebrar e manter o hábito.`);
  }
  const tp = (tarefas || []).filter(t => t.compartilhada !== false && t.status !== 'concluida').slice(0, 4);
  if (tp.length) l.push('TAREFAS COMBINADAS NA SESSÃO (pendentes): ' + tp.map(t => t.titulo + (t.prazo ? ` (até ${String(t.prazo).slice(0, 10).split('-').reverse().join('/')})` : '')).join('; ') + '.');
  const mt = (metas || []).filter(g => !['concluido', 'concluída', 'cancelado'].includes(String(g.status || '').toLowerCase())).slice(0, 3);
  if (mt.length) l.push('METAS DO ACOMPANHAMENTO: ' + mt.map(g => g.titulo + (g.progresso ? ` (${g.progresso}% feito)` : '')).join('; ') + '.');
  l.push(chk ? 'CHECK-IN DE HOJE: já fez.' : 'CHECK-IN DE HOJE: ainda não fez.');
  return l.join('\n');
}

const SAUDACAO_ERRADA = /\b(cliente|paciente|terapeuta|mentor(a)?|atendid[oa])\b|trabalhar com ela|trabalhar com ele|\bela est[áa]\b|\bele est[áa]\b/i;

async function gerarToqueDoDia(uid, nome) {
  if (!process.env.ANTHROPIC_API_KEY || !uid) return null;
  const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
  const per = periodoAgora();
  const [ultimo, pront, retrato, comp, bussola] = await Promise.all([
    ultimoEncontro(uid).catch(() => null), getProntuario(uid).catch(() => null),
    retratoPaciente(uid).catch(() => null), compromissosPaciente(uid).catch(() => ''), getMapaBussola(uid).catch(() => null)
  ]);
  if (!ultimo && !comp && !bussola) return null;
  let ctx = `QUEM VAI LER: ${primeiro || 'a própria pessoa'} — é o app DELA, ela mesma abre e lê.\nAGORA É: ${per === 'manha' ? 'manhã' : per}.\n`;
  if (ultimo) {
    const d = Number(ultimo.dias_atras);
    const quando = d <= 0 ? 'hoje mais cedo' : d === 1 ? 'ontem' : d < 7 ? `há ${d} dias` : d < 30 ? 'na semana passada' : 'há um tempo';
    ctx += `\nÚLTIMA CONVERSA (${quando}), nas palavras dela:\n` + ultimo.falas.map(f => '- "' + f + '"').join('\n')
      + (ultimo.emocao ? `\nComo estava: ${ultimo.emocao}.` : '')
      + (ultimo.risco && !['nenhum', 'NENHUM'].includes(ultimo.risco) ? '\nHavia sinais de dor forte/risco — seja gentil e cuidadosa, nunca leve.' : '');
  } else ctx += '\nEla ainda não conversou com você no app.';
  if (comp) ctx += `\n\nCOMPROMISSOS DA JORNADA DELA:\n${comp}`;
  if (retrato) ctx += `\n\nSINAIS RECENTES DO APP DELA:\n${retrato}`;
  const planoTxt = await planoDiasDificeisTexto(uid).catch(() => '');
  if (planoTxt) ctx += `\n\nPLANO PARA DIAS DIFÍCEIS DELA (use com delicadeza, sem citar que é um plano):\n${planoTxt}`;
  if (pront?.prontuario) ctx += `\n\nMEMÓRIA DA CAMINHADA (desafios, lutas, vitórias e testemunhos — só para você entender; NÃO cite nem resuma):\n${String(pront.prontuario).slice(0, 2000)}`;
  else if (bussola) ctx += `\n\nPONTO DE PARTIDA (questionário inicial — só para entender):\n${String(bussola).slice(0, 900)}`;

  const pedir = async extra => {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
        max_tokens: 110,
        system: `Você é a Lúmen, a companheira de jornada que vive no app da PRÓPRIA pessoa, como uma amiga próxima que acompanha de perto a caminhada dela. Ela acabou de abrir o app e vai ler a sua mensagem na tela inicial, logo abaixo de "${per === 'manha' ? 'Bom dia' : per === 'tarde' ? 'Boa tarde' : 'Boa noite'}, ${primeiro}".
FALE DIRETAMENTE COM ELA, em segunda pessoa ("você"), sobre a VIDA DELA: os desafios, as lutas, as tarefas, as metas, as vitórias e os testemunhos da jornada dela. Nunca fale com terapeuta, nunca a chame de cliente ou paciente, nunca fale dela em terceira pessoa. Mesmo que ela tenha conversado sobre outras pessoas, o foco é ELA (o cuidado dela, o corpo dela, a fé dela, o que ela se comprometeu a fazer).
O QUE ESCREVER: escolha UMA coisa concreta e mais importante agora, nesta ordem de prioridade:
1) um compromisso em aberto (passo do plano, tarefa da sessão, meta, ou algo que ela disse que ia fazer) → dê um toque carinhoso e direto para ela fazer, adequado ao período do dia (manhã: "já fez ou vai mais tarde?"; noite: "conseguiu hoje?"), e lembre por que isso importa PARA ELA;
2) uma luta que ela está vivendo → pergunte como está, citando a situação real;
3) uma vitória recente → celebre e incentive a manter.
Tom: próximo, humano, brasileiro, como amiga que se importa. Exemplo de tom (NÃO copie o conteúdo): "E aí, Marcelina, já saiu pra caminhar hoje ou vai mais tarde? Não esquece, isso é importantíssimo pra você."
Formato: 1 ou 2 frases curtas (máx 30 palavras no total). Não repita "Bom dia/Boa tarde/Boa noite" nem o nome dela no começo (já aparece acima); pode usar o nome no meio se soar natural. Escreva "você" por extenso.
PROIBIDO: "de onde paramos", "na última conversa", "retomando", clichês, travessão, "não é X, é Y", melação, números de escala ou de check-in, inventar compromisso que não está nos dados. Responda SÓ a mensagem, sem aspas.${extra || ''}`,
        messages: [{ role: 'user', content: ctx }]
      })
    });
    const data = await r.json();
    if (data.error) return null;
    let t = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
    t = t.replace(/^["'“”]+|["'“”]+$/g, '').replace(/\s*[—–]\s*/g, ', ').trim();
    return t.length > 4 ? tirarCe(t) : null;
  };
  try {
    let t = await pedir();
    if (t && SAUDACAO_ERRADA.test(t)) t = await pedir('\nATENÇÃO: sua tentativa anterior falou SOBRE a pessoa ou sobre outra pessoa. Reescreva falando COM ela, sobre a vida e os compromissos DELA.');
    return t && !SAUDACAO_ERRADA.test(t) ? t : null;
  } catch { return null; }
}

// RETRATO DO PACIENTE — comportamento real no app (check-ins, escalas, plano, vitórias, áudios),
// para a IA cruzar o que a pessoa DIZ com o que ela VIVE e raciocinar com profundidade.
async function retratoPaciente(uid) {
  if (!uid || !dbReady) return null;
  const [serie, escalas, plano, extras, audios, relDia, leitura] = await Promise.all([
    checkinSeries(uid, 21).catch(() => []), latestScales(uid).catch(() => []), getActionPlan(uid).catch(() => null),
    getExtras(uid).catch(() => ({})), listAudios(uid).catch(() => []),
    myDayReports(uid, 3).catch(() => []), lastWeeklyReading(uid).catch(() => null)
  ]);
  const linhas = [];
  if (serie.length) {
    const fmt = c => `${c.dia.slice(8, 10)}/${c.dia.slice(5, 7)} ${c.emocao || '—'} (corpo ${c.corpo ?? '—'}, alma ${c.alma ?? '—'}, espírito ${c.espirito ?? '—'})`;
    linhas.push('CHECK-INS (últimas 3 semanas, notas 0–10 dadas por ela): ' + serie.slice(-8).map(fmt).join(' · '));
    const media = (arr, k) => { const v = arr.map(c => Number(c[k])).filter(n => !isNaN(n)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    if (serie.length >= 4) {
      const meio = Math.floor(serie.length / 2), a = serie.slice(0, meio), b = serie.slice(meio);
      const tend = ['corpo', 'alma', 'espirito'].map(k => {
        const x = media(a, k), y = media(b, k); if (x == null || y == null) return null;
        const dlt = y - x; return `${k} ${Math.abs(dlt) < 0.8 ? 'estável' : dlt > 0 ? 'subindo' : 'caindo'}`;
      }).filter(Boolean);
      if (tend.length) linhas.push('TENDÊNCIA: ' + tend.join(', ') + '.');
    }
  } else linhas.push('CHECK-INS: ela ainda não registrou check-ins recentes.');
  const esc = (escalas || []).map(u => { const e = escalaByKey(u.scale_key); if (!e) return null; const f = faixaPorChave(u.scale_key, Number(u.score)); return `${e.titulo}: ${f ? f.rotulo : u.score}`; }).filter(Boolean);
  if (esc.length) linhas.push('ESCALAS (últimas respostas): ' + esc.join('; ') + '.');
  if (plano && plano.entregue && Array.isArray(plano.passos)) {
    const feitos = (plano.passos_feitos || []).length;
    linhas.push(`PLANO DA SEMANA: foco "${plano.foco || ''}" — ${feitos} de ${plano.passos.length} passos feitos` +
      (feitos < plano.passos.length ? `; próximo: ${plano.passos.find((_, i) => !(plano.passos_feitos || []).map(Number).includes(i))?.titulo || ''}` : '') + '.');
  }
  const vit = (extras.vitorias || []).slice(-3).map(v => v.texto).filter(Boolean);
  if (vit.length) linhas.push('VITÓRIAS RECENTES: ' + vit.join('; ') + '.');
  const au = (audios || []).filter(a => a.resumo && a.resumo.resumo).slice(0, 2).map(a => a.resumo.resumo);
  if (au.length) linhas.push('O QUE ELA DISSE EM ÁUDIO: ' + au.join(' | '));
  // o que ela escreveu no "Relatório do meu dia" (só o texto dela, nunca a pré-análise do terapeuta)
  const rd = (relDia || []).map(r => quandoSP(r.criado_em) + ': ' + String(r.texto || '').replace(/\s+/g, ' ').slice(0, 400));
  if (rd.length) linhas.push('O QUE ELA ESCREVEU NO RELATÓRIO DO DIA:\n- ' + rd.join('\n- '));
  // fios da última leitura semanal: para aprofundar com delicadeza, nunca para recitar
  const c = leitura && leitura.conteudo;
  if (c && (Date.now() - new Date(leitura.criado_em).getTime()) < 21 * 864e5) {
    const t = (arr, f) => (Array.isArray(arr) ? arr : []).map(f).filter(Boolean).slice(0, 4).join('; ');
    const fios = [
      t(c.dores, d => d && d.tema) && 'dores em aberto: ' + t(c.dores, d => d && d.tema),
      t(c.feridas_traumas, x => x && x.tema) && 'feridas em evidência: ' + t(c.feridas_traumas, x => x && x.tema),
      t(c.padroes_crencas, x => x) && 'padrões e crenças: ' + t(c.padroes_crencas, x => x),
      t(c.vitorias, x => x) && 'vitórias: ' + t(c.vitorias, x => x),
      t(c.lacunas, x => x) && 'ainda não explorado: ' + t(c.lacunas, x => x)
    ].filter(Boolean);
    if (fios.length) linhas.push('FIOS DA SEMANA (leitura que a Lúmen fez da semana dela; aprofunde UM fio por vez, quando a conversa abrir espaço, sem pressa e sem citar que existe leitura):\n- ' + fios.join('\n- '));
  }
  return linhas.join('\n');
}
app.get('/api/me/greeting', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const ultimo = await ultimoEncontro(uid).catch(() => null);
    // a frase muda por dia + período (manhã/tarde/noite) e quando há conversa nova
    const chave = hojeSP() + '|' + periodoAgora() + '|' + (ultimo?.ultima_em ? new Date(ultimo.ultima_em).toISOString() : '-');
    const cache = await getSaudacao(uid).catch(() => null);
    const cacheBom = cache?.saudacao && !SAUDACAO_ERRADA.test(cache.saudacao);
    if (cacheBom && cache.saudacao_chave === chave) return res.json({ saudacao: cache.saudacao, tem_historico: !!ultimo });
    const nova = await gerarToqueDoDia(uid, await nomeCadastro(uid, req.user.name));
    if (nova) { await setSaudacao(uid, nova, ultimo?.ultima_em || null, chave).catch(() => {}); return res.json({ saudacao: nova, tem_historico: !!ultimo }); }
    const mesmoPeriodo = cacheBom && String(cache.saudacao_chave || '').startsWith(hojeSP() + '|' + periodoAgora() + '|');
    res.json({ saudacao: mesmoPeriodo ? cache.saudacao : null, tem_historico: !!ultimo });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ===== ETAPA 7: relatórios (PDF leve, sem Chromium) + impressão =====
// tipo 'cliente' = só o compartilhado · tipo 'clinico' = documento interno
app.get('/api/admin/clients/reports', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json({ reports: await listReports(id, req.orgId) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/reports', ...clin, async (req, res) => {
  try {
    const id = await clienteDaOrg(req, res); if (id == null) return;
    const b = req.body || {};
    const tipo = b.tipo === 'clinico' ? 'clinico' : 'cliente';
    const dados = await reportData(id, req.orgId, { tipo, inicio: b.inicio, fim: b.fim });
    // grava primeiro para ter o número do documento, depois carimba o PDF
    const meta = await salvarRelatorio({ clientId: id, orgId: req.orgId, tipo, inicio: b.inicio, fim: b.fim,
      config: { tipo }, pdf: null, dados: { sessoes: (dados.sessoes || []).length, objetivos: (dados.objetivos || []).length }, uid: req.mentorUid });
    const pdf = await buildReportPdf(dados, meta.doc_uid);
    await gravarPdfRelatorio(meta.id, pdf);
    res.json({ ok: true, ...meta, bytes: pdf.length });
  } catch (e) { console.error('relatorio:', e); res.status(400).json({ error: String(e.message || e) }); }
});
// baixar / imprimir o PDF (inline abre no navegador com o botão de imprimir)
app.get('/api/admin/clients/reports/pdf', ...clin, async (req, res) => {
  try {
    const r = await getReportPdf(Number(req.query.reportId), req.orgId);
    if (!r || !r.pdf) return res.status(404).json({ error: 'relatório não encontrado' });
    if (req.orgId && (await patientOrg(r.client_user_id)) !== req.orgId) return res.status(403).json({ error: 'de outra organização' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + r.doc_uid + '.pdf"');
    res.send(r.pdf);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ===== ETAPA 8: enviar o relatório por e-mail (com anexo PDF) + histórico =====
const emailValido = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
// histórico de entregas de todos os relatórios do cliente
app.get('/api/admin/clients/reports/deliveries', ...clin, async (req, res) => {
  try { const id = await clienteDaOrg(req, res); if (id == null) return;
    res.json({ deliveries: await deliveriesByClient(id, req.orgId) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/clients/reports/send', ...clin, async (req, res) => {
  try {
    const b = req.body || {};
    const info = await reportParaEnvio(Number(b.reportId), req.orgId);
    if (!info || !info.pdf) return res.status(404).json({ error: 'relatório não encontrado' });
    // destinatário: informado, senão o e-mail do próprio cliente (só faz sentido no relatório do cliente)
    const to = String(b.to || '').trim() || info.cliente_email;
    if (!to) return res.status(400).json({ error: 'Informe o e-mail de destino (o paciente não tem e-mail cadastrado).' });
    if (!emailValido(to)) return res.status(400).json({ error: 'E-mail de destino inválido.' });
    // trava de privacidade: relatório clínico é interno — nunca ao e-mail do cliente sem confirmação explícita
    if (info.tipo === 'clinico' && to === info.cliente_email && !b.confirmaClinico)
      return res.status(409).json({ error: 'Este é um relatório CLÍNICO (uso interno). Enviar ao e-mail do próprio cliente precisa de confirmação.', precisaConfirmar: true });

    const t = mailer();
    const clinica = info.clinica || 'TriLumen';
    const primeiro = String(info.cliente_nome || '').split(' ')[0];
    const assunto = (info.tipo === 'clinico' ? 'Relatório clínico' : 'Seu relatório de acompanhamento') + ' — ' + clinica;
    const corpo = String(b.mensagem || '').trim();
    const html = info.tipo === 'clinico'
      ? `<p>Segue em anexo o relatório clínico de <b>${info.cliente_nome}</b> (${info.doc_uid}).</p>
         ${corpo ? `<p>${corpo.replace(/\n/g, '<br>')}</p>` : ''}
         <p style="color:#999;font-size:12px">Documento clínico de uso interno — contém informações sensíveis. — ${clinica}</p>`
      : `<p>Olá, ${primeiro}.</p>
         ${corpo ? `<p>${corpo.replace(/\n/g, '<br>')}</p>` : `<p>Segue em anexo o seu relatório de acompanhamento em <b>${clinica}</b>, com o resumo da sua caminhada até aqui.</p>`}
         <p style="color:#999;font-size:12px">Este relatório não substitui avaliação profissional. — ${clinica}</p>`;

    if (!t) {
      await registrarEntrega({ reportId: info.id, orgId: req.orgId, canal: 'email', destinatario: to, assunto, mensagem: corpo, status: 'falhou', erro: 'e-mail não configurado no servidor', uid: req.mentorUid });
      return res.status(503).json({ error: 'E-mail não está configurado no servidor.' });
    }
    try {
      await t.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject: assunto, html,
        attachments: [{ filename: info.doc_uid + '.pdf', content: info.pdf, contentType: 'application/pdf' }]
      });
      await registrarEntrega({ reportId: info.id, orgId: req.orgId, canal: 'email', destinatario: to, assunto, mensagem: corpo, status: 'enviado', uid: req.mentorUid });
      res.json({ ok: true, enviado: true, destinatario: to });
    } catch (e) {
      await registrarEntrega({ reportId: info.id, orgId: req.orgId, canal: 'email', destinatario: to, assunto, mensagem: corpo, status: 'falhou', erro: String(e.message || e), uid: req.mentorUid });
      res.status(502).json({ error: 'Não consegui enviar: ' + String(e.message || e) });
    }
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// mensagem do mentor → salva e notifica o celular do paciente
app.post('/api/admin/message', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const id = Number(req.query.id);
    const texto = String((req.body || {}).texto || '').trim();
    if (!texto) return res.status(400).json({ error: 'mensagem vazia' });
    await saveMentorMessage(id, texto);
    const enviados = await sendPushToUser(id, {
      title: '💬 Mensagem do seu mentor',
      body: texto.length > 120 ? texto.slice(0, 117) + '…' : texto,
      tag: 'mentor', url: '/'
    });
    res.json({ ok: true, push_enviados: enviados });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// sabedoria coletiva anônima (transparência para o mentor conferir)
app.get('/api/admin/collective', requireAdmin, soMentor, async (req, res) => {
  try {
    if (req.query.refresh === '1') { await updateColetivo(); }
    const c = await getCollectiveWisdom();
    res.json({ ativo: COLETIVO_ON, texto: c?.texto || '', amostras: c?.amostras || 0, atualizado_em: c?.updated_at || null });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// visão geral da plataforma (dashboard TriLumen)
app.get('/api/admin/overview', requireAdmin, soMentor, async (req, res) => {
  try {
    const [stats, evolucao, emocoes] = await Promise.all([
      overviewStats(req.orgId), globalDaily(req.orgId, 30), emotionsPredominant(req.orgId, 30)
    ]);
    res.json({ stats, evolucao, emocoes, org: req.orgId ? await orgById(req.orgId) : null });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// guarda: mentor só acessa pacientes da própria org
async function guardPaciente(req, res) {
  if (!req.orgId) return true;
  if ((await patientOrg(Number(req.query.id))) !== req.orgId) { res.status(403).json({ error: 'sem acesso' }); return false; }
  return soDoTerapeuta(req, res, Number(req.query.id));
}
// Conversas e dados do APP do paciente: só o terapeuta responsável (quem liberou o acesso).
// Outros profissionais da mesma clínica não veem. Sem responsável definido, vale a regra da clínica.
async function soDoTerapeuta(req, res, pid) {
  if (!req.mentorUid) return true;
  const t = await terapeutaDoPaciente(pid).catch(() => null);
  if (t && Number(t) !== Number(req.mentorUid)) {
    res.status(403).json({ error: 'Somente o terapeuta responsável por este paciente tem acesso às conversas e aos dados do app.' });
    return false;
  }
  return true;
}
// transcrição de um dia de atendimento (consulta do mentor)
app.get('/api/admin/transcript', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const msgs = await transcriptOfDay(Number(req.query.id), String(req.query.day || ''));
    res.json({ transcript: msgs });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  MENTOR — login, sessão e troca do acesso temporário
// ---------------------------------------------------------
app.post('/api/mentor/login', authLimiter, async (req, res) => {
  try { res.json(await mentorLogin(req.body || {})); }
  catch (e) { res.status(401).json({ error: String(e.message || e) }); }
});
app.get('/api/mentor/me', requireAdmin, async (req, res) => {
  if (req.superAdmin) return res.json({ super: true, org: null });
  res.json({ super: false, org: await orgById(req.orgId) });
});
app.post('/api/mentor/change', requireAdmin, async (req, res) => {
  try {
    if (!req.mentorUid) return res.status(400).json({ error: 'apenas para contas de mentor' });
    res.json(await changeMentorLogin(req.mentorUid, req.body || {}));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// trocar SÓ a senha (mantém o usuário) — usado dentro de "Minha clínica"
app.post('/api/mentor/password', requireAdmin, async (req, res) => {
  try {
    if (!req.mentorUid) return res.status(400).json({ error: 'apenas para contas de mentor' });
    res.json(await changeMentorPassword(req.mentorUid, (req.body || {}).password));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== ESQUECI MINHA SENHA (mentor) — fluxo público por e-mail =====
const mascaraEmail = e => {
  const [u, d] = String(e || '').split('@');
  if (!d) return e;
  const vis = u.length <= 2 ? u[0] || '' : u.slice(0, 2);
  return vis + '***@' + d;
};
app.post('/api/mentor/reset/request', authLimiter, async (req, res) => {
  try {
    const lista = await criarResetSenhaMentor((req.body || {}).login);
    for (const info of (lista || [])) {
      const link = baseUrl(req) + '/recuperar.html?t=' + info.token;
      const primeiro = String(info.name || '').trim().split(/\s+/)[0] || 'você';
      const corpo =
`Olá, ${primeiro}.

Recebemos um pedido para redefinir a senha do seu acesso ao TriLumen${info.clinica ? ' — clínica ' + info.clinica : ''}${info.username ? ' (usuário: ' + info.username + ')' : ''}.
Crie uma nova senha por aqui (o link vale por 1 hora e só pode ser usado uma vez):

${link}

Se não foi você quem pediu, é só ignorar este e-mail — sua senha atual continua valendo.

— TriLumen`;
      const t = mailer();
      if (t) { try { await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: info.email, subject: 'Redefinir sua senha · TriLumen 🔑', text: corpo }); } catch (e) { console.error('e-mail reset:', e.message); } }
      else console.log(`  [RESET TRILUMEN] ${info.email} → ${link} (SMTP off — envie manualmente)`);
    }
    res.json({ ok: true });   // resposta genérica: nunca revela se a conta existe
  } catch (e) { res.json({ ok: true }); }
});
app.get('/api/mentor/reset/check', async (req, res) => {
  try {
    const info = await checarResetTokenMentor(req.query.t);
    if (!info) return res.status(400).json({ error: 'Este link é inválido ou expirou. Peça um novo.' });
    res.json({ ok: true, email: mascaraEmail(info.email), name: info.name });
  } catch (e) { res.status(400).json({ error: 'Link inválido.' }); }
});
app.post('/api/mentor/reset', authLimiter, async (req, res) => {
  try { res.json(await redefinirSenhaMentor((req.body || {}).t, (req.body || {}).password)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ===== MARCA PRÓPRIA (white-label da clínica/profissional) =====
const brandGerencia = [requireAdmin, soMentor, carregaPapel, permite('owner', 'admin')];
app.get('/api/admin/branding', requireAdmin, soMentor, async (req, res) => {
  try { res.json(await getBranding(req.orgId)); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/branding', ...brandGerencia, async (req, res) => {
  try { res.json(await setBranding(req.orgId, req.body || {}, req.mentorUid)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
const LOGO_MIME = ['image/png', 'image/jpeg', 'image/webp'];
app.post('/api/admin/branding/logo', ...brandGerencia,
  express.raw({ type: [...LOGO_MIME, 'application/octet-stream'], limit: '2mb' }),
  async (req, res) => {
    try {
      const mime = String(req.headers['content-type'] || '').split(';')[0].trim();
      if (!LOGO_MIME.includes(mime)) return res.status(400).json({ error: 'Envie uma imagem PNG, JPG ou WEBP.' });
      if (!req.body || !req.body.length) return res.status(400).json({ error: 'Arquivo vazio.' });
      await setLogo(req.orgId, { bytes: req.body, mime });
      res.json({ ok: true });
    } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
  });
app.get('/api/admin/branding/logo', requireAdmin, soMentor, async (req, res) => {
  try {
    const l = await getLogo(req.orgId);
    if (!l) return res.status(404).end();
    res.setHeader('Content-Type', LOGO_MIME.includes(l.mime) ? l.mime : 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(l.bytes);
  } catch (e) { res.status(500).end(); }
});
app.post('/api/admin/branding/logo/delete', ...brandGerencia, async (req, res) => {
  try { await clearLogo(req.orgId); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// CENTRAL DE LICENÇAS — todas as organizações/planos (apenas super-admin)
app.get('/api/admin/orgs', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const orgs = (await listOrganizations()).map(o => {
      const p = PLANOS[String(o.plano || '').toLowerCase()] || {};
      return { ...o, plano_nome: p.nome || o.plano, preco: p.preco || null, limite_plano: p.limite || o.limite_pessoas };
    });
    res.json({ orgs });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// criar cliente MANUALMENTE (super-admin) — gera usuário + senha + limite, sem Asaas
app.post('/api/admin/orgs/create', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const acesso = await provisionarManual(req.body || {});
    res.json({ ok: true, acesso });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// suspender / reativar uma licença
app.post('/api/admin/orgs/status', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const b = req.body || {};
    if (Number(b.orgId) === 1) return res.status(400).json({ error: 'A organização padrão não pode ser pausada.' });
    res.json(await setOrgStatus(Number(b.orgId), b.status));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// EXCLUIR cliente com todos os dados (irreversível; exige o nome exato como confirmação)
app.post('/api/admin/orgs/delete', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const b = req.body || {};
    res.json(await excluirOrganizacao(Number(b.orgId), b.confirmacao));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// alterar o limite de pacientes do cliente
app.post('/api/admin/orgs/limite', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const b = req.body || {};
    res.json(await setOrgLimite(Number(b.orgId), b.limite));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// super-admin: redefinir usuário/senha de acesso do cliente (mentor)
app.post('/api/admin/orgs/credenciais', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const b = req.body || {};
    res.json(await adminSetMentorCredenciais(Number(b.orgId), { username: b.username, password: b.password }));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
// TESTE do WhatsApp (super-admin): status da instância Z-API OU envia msg amigável (?phone=)
app.get('/api/admin/whats-test', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const provider = (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase().trim();
    if (!provider.startsWith('zapi')) return res.json({ ok: false, note: 'WHATSAPP_PROVIDER não é zapi', provider });
    const inst = String(process.env.ZAPI_INSTANCE || '').trim(), token = String(process.env.ZAPI_TOKEN || '').trim();
    if (!inst || !token) return res.json({ ok: false, note: 'Faltam ZAPI_INSTANCE e/ou ZAPI_TOKEN', temInstance: !!inst, temToken: !!token, temClientToken: !!process.env.ZAPI_CLIENT_TOKEN });
    if (req.query.phone) {
      const r = await sendWhatsApp(String(req.query.phone), 'Oi! 🌿 Teste do TriLumen — se você recebeu esta mensagem, os lembretes de consulta e de mensalidade já funcionam no seu WhatsApp. 💛');
      return res.json({ enviado: r });
    }
    const ct = String(process.env.ZAPI_CLIENT_TOKEN || '');
    const rawInst = String(process.env.ZAPI_INSTANCE || ''), rawTok = String(process.env.ZAPI_TOKEN || '');
    const diag = {
      instLen: inst.length, tokenLen: token.length, clientLen: ct.trim().length,
      instTinhaEspaco: rawInst !== rawInst.trim(), tokenTinhaEspaco: rawTok !== rawTok.trim(),
      instComAspas: /["']/.test(inst), tokenComAspas: /["']/.test(token),
      instInicio: inst.slice(0, 3), tokenInicio: token.slice(0, 3)
    };
    const r = await fetch(`https://api.z-api.io/instances/${inst}/token/${token}/status`, { headers: { 'Client-Token': ct.trim() } });
    res.json({ status: await r.json().catch(() => ({})), httpOk: r.ok, diag });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  ASSINATURA — provisionamento automático
//  /api/admin/simular-assinatura (ADMIN_KEY) para testar sem pagar.
// ---------------------------------------------------------
app.get('/api/admin/simular-assinatura', requireAdmin, async (req, res) => {
  try {
    if (!req.superAdmin) return res.status(403).json({ error: 'apenas super-admin' });
    const r = await provisionarAssinatura({ plano: req.query.plano || 'one', nome: req.query.nome || '', email: req.query.email || '' });
    if (!r.jaExistia) enviarAcessoMentor(r).catch(() => {});
    res.json({ ok: true, acesso: r });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  ASAAS — checkout de assinatura + webhook de pagamento
// ---------------------------------------------------------
const ASAAS_KEY = String(process.env.ASAAS_API_KEY || '').trim();
const ASAAS_ON = !!ASAAS_KEY;
const ASAAS_BASE = ASAAS_KEY.includes('_hmlg_') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
async function asaas(path, method = 'GET', body) {
  const r = await fetch(ASAAS_BASE + path, {
    method, headers: { access_token: ASAAS_KEY, 'Content-Type': 'application/json', 'User-Agent': 'TriLumen' },
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.errors?.[0]?.description || ('Asaas HTTP ' + r.status));
  return d;
}

// o cliente preenche o checkout → cria cliente + assinatura no Asaas → devolve a URL de pagamento
app.post('/api/checkout', async (req, res) => {
  try {
    if (!ASAAS_ON) return res.status(503).json({ error: 'pagamento ainda não configurado' });
    const { plano, nome, email, cpfCnpj, phone, ciclo, metodo } = req.body || {};
    const p = PLANOS[String(plano || '').toLowerCase()];
    if (!p) return res.status(400).json({ error: 'plano inválido' });
    const anual = String(ciclo || '').toLowerCase() === 'anual';
    const valor = anual ? (p.preco_anual || p.preco * 12) : p.preco;
    if (!String(nome || '').trim()) return res.status(400).json({ error: 'informe seu nome' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) return res.status(400).json({ error: 'e-mail inválido' });
    const doc = String(cpfCnpj || '').replace(/\D/g, '');
    if (doc.length < 11) return res.status(400).json({ error: 'informe um CPF ou CNPJ válido' });

    const cust = await asaas('/customers', 'POST', {
      name: String(nome).trim(), email: String(email).trim().toLowerCase(),
      cpfCnpj: doc, mobilePhone: String(phone || '').replace(/\D/g, '') || undefined
    });
    const hoje = new Date().toISOString().slice(0, 10);
    let url, ref;
    if (anual) {
      // ANUAL: o cliente escolhe o método no checkout — cada um vira uma cobrança limpa
      const m = String(metodo || 'cartao').toLowerCase();
      let corpo;
      if (m === 'pix')
        corpo = { customer: cust.id, billingType: 'PIX', value: valor, dueDate: hoje,
                  description: 'TriLumen ' + p.nome + ' — anual à vista (Pix)', externalReference: String(plano).toLowerCase() };
      else if (m === 'boleto')
        corpo = { customer: cust.id, billingType: 'BOLETO', value: valor, dueDate: hoje,
                  description: 'TriLumen ' + p.nome + ' — anual à vista (Boleto)', externalReference: String(plano).toLowerCase() };
      else // cartão em até 10x (sem Pix junto)
        corpo = { customer: cust.id, billingType: 'CREDIT_CARD', installmentCount: 10, totalValue: valor, dueDate: hoje,
                  description: 'TriLumen ' + p.nome + ' — anual em até 10x no cartão', externalReference: String(plano).toLowerCase() };
      const pg = await asaas('/payments', 'POST', corpo);
      ref = pg.installment || pg.id;
      url = pg.invoiceUrl || null;
    } else {
      // MENSAL: assinatura recorrente (cliente escolhe Pix/cartão/boleto a cada mês)
      const sub = await asaas('/subscriptions', 'POST', {
        customer: cust.id, billingType: 'UNDEFINED', value: valor, nextDueDate: hoje,
        cycle: 'MONTHLY', description: 'Assinatura ' + p.nome + ' (mensal)',
        externalReference: String(plano).toLowerCase()
      });
      const pays = await asaas('/subscriptions/' + sub.id + '/payments');
      url = pays.data?.[0]?.invoiceUrl || null;
      ref = sub.id;
    }
    await saveCheckout({ sub: ref, customer: cust.id, email, nome, plano: String(plano).toLowerCase(), ciclo: anual ? 'anual' : 'mensal' });
    res.json({ ok: true, url });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// webhook do Asaas: pagamento confirmado → provisiona o acesso e envia por e-mail
app.post('/api/webhook/asaas', async (req, res) => {
  res.json({ received: true }); // responde rápido para o Asaas
  try {
    if (process.env.ASAAS_WEBHOOK_TOKEN && req.headers['asaas-access-token'] !== process.env.ASAAS_WEBHOOK_TOKEN) { console.warn('  webhook Asaas recusado: token diferente do ASAAS_WEBHOOK_TOKEN'); return; }
    const ev = req.body || {};
    const pay = ev.payment || {};
    if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(ev.event) && String(pay.externalReference || '').startsWith('descida:')) {
      // DESCIDA: compra avulsa do mapa completo (R$ 14,90) → libera na hora
      await descidaApi.aoPagamento(pay);
      return;
    }
    if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(ev.event)) {
      // ref = assinatura (mensal) OU parcelamento/pagamento (anual)
      const ref = pay.subscription || pay.installment || pay.id;
      if (!ref) return;
      const ck = await getCheckoutBySub(ref);
      // financeiro do painel ADM: registra pagamento + próximo vencimento (mensal +1 mês, anual +1 ano)
      let prox = null;
      if (pay.dueDate) {
        const d = new Date(pay.dueDate);
        if (ck?.ciclo === 'anual') d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1);
        prox = d.toISOString().slice(0, 10);
      }
      await markOrgPagamento(ref, prox).catch(() => {});
      if (ck && !ck.provisioned_at) {
        const acesso = await provisionarAssinatura({
          plano: ck.plano, nome: ck.nome, email: ck.email,
          asaasCustomer: ck.asaas_customer, asaasSubscription: ref
        });
        await markCheckoutProvisioned(ref);
        if (!acesso.jaExistia) { await enviarAcessoMentor(acesso); console.log(`  Assinatura provisionada: ${acesso.email} (${acesso.plano_nome}).`); }
      }
    }
  } catch (e) { console.error('asaas webhook:', e.message); }
});

// envia (ou registra) o acesso temporário do mentor
async function enviarAcessoMentor(a) {
  const link = (process.env.PAINEL_URL || 'https://painel.trilumen.com.br');
  const corpo =
`Bem-vindo(a) ao TriLumen — ${a.plano_nome}!

Seu acesso ao painel do mentor:
• Endereço: ${link}
• Usuário: ${a.username}
• Senha temporária: ${a.senha_temp}

No primeiro acesso, você vai escolher seu próprio usuário e senha.
A luz só atravessa o que está alinhado. 🕊️`;
  const t = mailer();
  if (t) {
    try {
      await t.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: a.email, subject: 'Seu acesso ao TriLumen ✨', text: corpo
      });
      return;
    } catch (e) { console.error('e-mail acesso:', e.message); }
  }
  console.log(`  [ACESSO TRILUMEN] ${a.email} → usuário ${a.username} / senha ${a.senha_temp} (SMTP off — envie manualmente)`);
}
// reprodução do áudio original (mentor)
app.get('/api/admin/audio', requireAdmin, soMentor, async (req, res) => {
  try {
    const a = await getAudioBytes(Number(req.query.id));
    if (!a) return res.status(404).end();
    if (req.orgId && a.org_id !== req.orgId) return res.status(403).end();
    if (!(await soDoTerapeuta(req, res, a.user_id))) return;
    res.set('Content-Type', a.mime || 'audio/webm');
    res.set('Cache-Control', 'private, max-age=3600');
    res.send(a.bytes);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  CHECK-IN DIÁRIO do paciente (o filtro de consciência)
// ---------------------------------------------------------
app.get('/api/checkin', requireAuth, async (req, res) => {
  try { res.json({ hoje: await todayCheckin(req.user?.uid) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/checkin', requireAuth, async (req, res) => {
  try { res.json({ ok: true, checkin: await saveCheckin(req.user?.uid, req.body || {}) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  ESCALAS DE ACOMPANHAMENTO — o paciente responde; o servidor pontua
// ---------------------------------------------------------
const diasDesde = ts => ts ? (Date.now() - new Date(ts).getTime()) / 86400000 : Infinity;

app.get('/api/me/scales', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    const ultimos = await latestScales(uid);
    const mapa = Object.fromEntries(ultimos.map(u => [u.scale_key, u]));
    const escalas = catalogoEscalas().map(e => {
      const u = mapa[e.key];
      const faltam = diasDesde(u?.created_at);
      return {
        ...e,
        ultimo: u ? { score: Number(u.score), em: u.created_at, faixa: faixaPorChave(e.key, Number(u.score)) } : null,
        pendente: faltam >= e.cadencia_dias   // nunca respondeu OU passou da recorrência
      };
    });
    res.json({ escalas });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// MINHA CLÍNICA — marca (white-label) da clínica do paciente para a tela inicial
app.get('/api/me/clinica', requireAuth, async (req, res) => {
  try {
    const orgId = await patientOrg(req.user?.uid);
    if (!orgId || orgId === 1) return res.json({ org: orgId || null, nome: null, tem_logo: false });   // org padrão não é white-label
    const b = await getBranding(orgId);
    const nome = b && (b.marca_nome || '').trim() ? b.marca_nome : null;
    res.json({ org: orgId, nome, subtitulo: (b && b.marca_subtitulo) || '', tem_logo: !!(b && b.tem_logo) });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// MARCA PÚBLICA de uma clínica (tela de entrada white-label; link por cliente ?org=ID) — sem login
app.get('/api/clinica', async (req, res) => {
  try {
    const orgId = Number(req.query.org);
    if (!orgId || orgId === 1) return res.json({ nome: null, tem_logo: false });
    const b = await getBranding(orgId);
    const nome = b && (b.marca_nome || '').trim() ? b.marca_nome : null;
    if (!nome && !(b && b.tem_logo)) return res.json({ nome: null, tem_logo: false });
    res.json({ nome, subtitulo: (b && b.marca_subtitulo) || '', tem_logo: !!(b && b.tem_logo) });
  } catch (e) { res.json({ nome: null, tem_logo: false }); }
});
app.get('/api/clinica/logo', async (req, res) => {
  try {
    const orgId = Number(req.query.org);
    if (!orgId) return res.status(404).end();
    const l = await getLogo(orgId);
    if (!l) return res.status(404).end();
    res.setHeader('Content-Type', ['image/png', 'image/jpeg', 'image/webp'].includes(l.mime) ? l.mime : 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(l.bytes);
  } catch (e) { res.status(500).end(); }
});
app.get('/api/me/clinica/logo', requireAuth, async (req, res) => {
  try {
    const orgId = await patientOrg(req.user?.uid);
    if (!orgId) return res.status(404).end();
    const l = await getLogo(orgId);
    if (!l) return res.status(404).end();
    res.setHeader('Content-Type', ['image/png', 'image/jpeg', 'image/webp'].includes(l.mime) ? l.mime : 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(l.bytes);
  } catch (e) { res.status(500).end(); }
});

// MINHAS CONSULTAS — próxima teleconsulta/presencial do paciente
app.get('/api/me/appointments', requireAuth, async (req, res) => {
  try {
    const all = await patientAppointments(req.user?.uid);
    const futuras = all.filter(a => !a.passou && a.status === 'agendada')
      .sort((a, b) => String(a.quando_local || '').localeCompare(String(b.quando_local || '')));
    res.json({ proxima: futuras[0] || null, futuras });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// MINHA EVOLUÇÃO — a tríade (corpo/alma/espírito) e as escalas ao longo do tempo
app.get('/api/me/evolucao', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    const [triade, escalas] = await Promise.all([ checkinSeries(uid, 90), scalesForPatient(uid) ]);
    res.json({ triade, escalas });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

app.post('/api/me/scales/submit', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    const { key, answers } = req.body || {};
    if (!escalaByKey(key)) return res.status(400).json({ error: 'escala desconhecida' });
    const r = pontuar(key, answers);                       // pontuação calculada no servidor
    const saved = await saveScaleResponse(uid, key, r);
    res.json({ ok: true, score: r.score, faixa: r.faixa, em: saved?.created_at });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// PLANO DE AÇÃO do paciente (só o que o mentor entregou)
app.get('/api/me/plan', requireAuth, async (req, res) => {
  try { res.json({ plano: await deliveredPlan(req.user?.uid) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// paciente marca/desmarca um passo do plano (persiste o progresso)
app.post('/api/me/plan/step', requireAuth, async (req, res) => {
  try { const b = req.body || {}; res.json(await setPassoFeito(req.user?.uid, b.index, b.feito)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  MAPA INICIAL — questionário obrigatório do 1º acesso
// ---------------------------------------------------------
app.get('/api/me/mapa', requireAuth, async (req, res) => {
  try {
    const need = await mapaNeeded(req.user?.uid);
    res.json({ done: !need, catalogo: need ? catalogoMapa() : null });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

app.post('/api/me/mapa', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    const r = processarMapa((req.body || {}).respostas);   // valida + calcula sinais/risco/bússola
    await saveMapaInicial(uid, r);
    // semeia o prontuário com o mapa (só se ainda estiver vazio, para não sobrescrever a jornada)
    const atual = (await getProntuario(uid).catch(() => null))?.prontuario;
    if (!atual) {
      const seed = `JORNADA: início do acompanhamento. ${r.bussola}\nATENÇÃO: ${r.risco ? 'sinais de alerta no mapa inicial (' + r.temas_risco.join(', ') + ') — acolher com cuidado.' : 'sem sinais de alerta no mapa inicial.'}`;
      await setProntuario(uid, seed).catch(() => {});
    }
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  PUSH (PWA) — inscrição do aparelho do paciente
// ---------------------------------------------------------
app.get('/api/push/key', requireAuth, (req, res) => {
  res.json({ key: PUSH_ON ? VAPID_PUB : null });
});
app.post('/api/push/subscribe', requireAuth, async (req, res) => {
  try { await savePushSub(req.user?.uid, req.body || {}); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  MENSAGENS DO MENTOR — o paciente recebe e lê no app
// ---------------------------------------------------------
app.get('/api/me/messages', requireAuth, async (req, res) => {
  try { res.json({ mensagens: await unreadMentorMessages(req.user?.uid) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/messages/read', requireAuth, async (req, res) => {
  try { await markMentorRead(req.user?.uid); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  FOTO do paciente (primeiro acesso → prontuário)
// ---------------------------------------------------------
app.get('/api/me/photo/needed', requireAuth, async (req, res) => {
  try { res.json({ needed: !(await userHasPhoto(req.user?.uid)) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/photo', requireAuth, async (req, res) => {
  try { await setUserPhoto(req.user?.uid, (req.body || {}).photo); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---------------------------------------------------------
//  ÁUDIO "Fala como está" — grava, transcreve e a IA faz leitura estruturada
//  O áudio ORIGINAL é preservado; a interpretação da IA fica separada.
// ---------------------------------------------------------
const AUDIO_ON = String(process.env.AUDIO || 'on') === 'on';
const audioLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitos áudios em pouco tempo. Aguarde um pouco.' } });

app.post('/api/me/audio', audioLimiter, requireAuth,
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '10mb' }),
  async (req, res) => {
    try {
      if (!AUDIO_ON) return res.status(503).json({ error: 'áudio desativado' });
      const buf = req.body;
      if (!buf || !buf.length) return res.status(400).json({ error: 'áudio vazio' });
      const mime = req.headers['content-type'] || 'audio/webm';
      const dur = Number(req.query.dur || 0);
      const id = await saveAudio(req.user?.uid, { mime, buffer: buf, duration: dur, transcript: null });
      res.json({ ok: true, id, status: 'enviado' });
      // processa em segundo plano (transcrição + leitura estruturada)
      processarAudio(id, buf, mime, req.user).catch(e => console.error('audio proc:', e.message));
    } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
  });

// transcrição via OpenAI Whisper (se OPENAI_API_KEY) + leitura estruturada da Lúmen
async function processarAudio(id, buf, mime, user) {
  let transcript = null;
  if (process.env.OPENAI_API_KEY) {
    try {
      const fd = new FormData();
      fd.append('file', new Blob([buf], { type: mime }), 'audio.webm');
      fd.append('model', 'whisper-1');
      fd.append('language', 'pt');
      const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: fd
      });
      const d = await r.json();
      transcript = (d.text || '').trim() || null;
    } catch (e) { console.error('whisper:', e.message); }
  }
  if (!transcript) { await setAudioSummary(id, null, null); return; } // sem transcrição: mentor ouve o áudio

  // leitura ESTRUTURADA — nunca diagnóstico, sempre separando dito × interpretação
  let resumo = null;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
        max_tokens: 700,
        system: `Você lê a TRANSCRIÇÃO de um áudio em que a pessoa fala como está, no Método Lúmen. Produza APENAS um JSON válido (sem texto fora dele), com leitura de apoio ao mentor — NUNCA diagnóstico. Regras: separe o que a pessoa DISSE do que é hipótese; use "indicador/possível/tendência"; nunca afirme transtorno. Schema:
{"resumo":"2-3 frases do que a pessoa trouxe","emocoes_declaradas":["..."],"acontecimentos":["fatos que ela mencionou"],"topicos":["temas"],"pedido_de_contato":true|false,"pontos_de_atencao":["o que o mentor deveria observar, se houver"],"limitacoes":"o que esta leitura NÃO permite concluir","confianca":0.0}`,
        messages: [{ role: 'user', content: `Transcrição do áudio:\n"""${transcript.slice(0, 4000)}"""` }]
      })
    });
    const d = await r.json();
    const txt = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) resumo = JSON.parse(m[1] || m[0]);
  } catch (e) { console.error('audio resumo:', e.message); }
  await setAudioSummary(id, resumo, transcript);
}

// ---------------------------------------------------------
//  PALAVRA VIVA do dia — versículo + reflexão personalizados
// ---------------------------------------------------------
const PALAVRA_ON = String(process.env.PALAVRA || 'on') === 'on';

async function gerarPalavra(uid, nome, prontuario) {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const primeiro = String(nome || '').split(' ')[0] || 'você';
  const contexto = prontuario
    ? `A jornada de ${primeiro} até aqui (memória — não revele que você tem isto):\n${String(prontuario).slice(0, 2500)}`
    : `Ainda não há muita história registrada de ${primeiro}. Traga uma palavra de acolhimento e esperança para quem está começando.`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
        max_tokens: 500,
        system: `Você cria a "Palavra Viva do dia" para ${primeiro}, no Método Lúmen (inteligência emocional cristocêntrica). Escolha UM versículo bíblico na tradução NVI que fale ao momento e à caminhada da pessoa, e escreva uma reflexão curta (2 a 3 frases), calorosa, pastoral e na voz do Método — conectando o versículo à vida dela COM DELICADEZA, sem citar que existe um prontuário e sem soar genérico. Cristo no centro, esperança real. Responda APENAS um JSON válido:
{"referencia":"Livro 0:0","versiculo":"texto do versículo (NVI, fiel)","reflexao":"2-3 frases pessoais e acolhedoras"}`,
        messages: [{ role: 'user', content: contexto }]
      })
    });
    const d = await r.json();
    const txt = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    const m = txt.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const p = JSON.parse(m[0]);
    if (!p.reflexao) return null;
    await setPalavra(uid, p);
    return p;
  } catch (e) { console.error('palavra:', e.message); return null; }
}

app.get('/api/me/palavra', requireAuth, async (req, res) => {
  try {
    if (!PALAVRA_ON) return res.json({ palavra: null });
    let p = await palavraToday(req.user?.uid);
    if (!p) { const pr = await getProntuario(req.user?.uid).catch(() => null); p = await gerarPalavra(req.user?.uid, await nomeCadastro(req.user?.uid, req.user?.name), pr?.prontuario); }
    res.json({ palavra: p });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// job da manhã: gera + envia a Palavra Viva para quem tem o app com notificações
async function rodarPalavraViva() {
  if (!PALAVRA_ON || !PUSH_ON || !dbReady || !process.env.ANTHROPIC_API_KEY) return;
  try {
    const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
    if (hora < 6 || hora >= 10) return; // janela da manhã
    const pacientes = await usersForPalavra();
    for (const u of pacientes) {
      const p = await gerarPalavra(u.id, u.name, u.prontuario);
      if (p) await sendPushToUser(u.id, { title: '🕊️ Sua Palavra Viva de hoje', body: `${p.referencia} — ${String(p.reflexao).slice(0, 90)}…`, tag: 'palavra', url: '/' });
    }
  } catch (e) { console.error('palavra job:', e.message); }
}
setInterval(rodarPalavraViva, 30 * 60 * 1000); // a cada 30 min (só age na janela da manhã, 1x/dia por pessoa)
setTimeout(rodarPalavraViva, 45 * 1000);

// ---------------------------------------------------------
//  LEMBRETES FINANCEIROS HUMANIZADOS (mensalidade a vencer)
//  Gera a mensalidade do mês e avisa o paciente X dias antes (e-mail + WhatsApp).
// ---------------------------------------------------------
async function rodarLembretesFinanceiros() {
  if (!dbReady) return;
  try {
    await generateMonthlyReceivables().catch(() => {});   // garante a mensalidade do mês
    const pend = await receivablesForReminder();
    if (!pend.length) return;
    const t = mailer();
    const whatsOn = (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase() !== 'none';
    for (const r of pend) {
      const primeiro = String(r.paciente || '').trim().split(' ')[0] || 'você';
      const venc = new Date(r.vencimento + 'T12:00:00').toLocaleDateString('pt-BR');
      const valor = 'R$ ' + Number(r.valor).toFixed(2).replace('.', ',');
      const corpo = `Passando com carinho só pra lembrar que a sua mensalidade do acompanhamento (${valor}) vence no dia ${venc}.\n\nSe precisar de qualquer coisa, estou por aqui. Cuide-se com carinho. 💛`;
      const emailTexto = `Oi ${primeiro}, tudo bem? 🌿\n\n${corpo}${r.clinica ? '\n\n— ' + r.clinica : ''}`;
      if (t && r.email) {
        try { await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: r.email, subject: 'Um lembrete carinhoso 🌿', text: emailTexto }); } catch (_) {}
      }
      if (whatsOn && r.phone && !r.whats_optout) {
        const texto = msgWhatsCentral({ primeiro, clinica: r.clinica, profissional: r.profissional, corpo });
        try { await sendWhatsApp(r.phone, texto); } catch (_) {}
        await sleepMs(2500 + Math.floor(Math.random() * 2500));   // espaça os envios (anti-spam)
      }
      await markReceivableReminded(r.id);
    }
    console.log(`  Lembretes financeiros enviados: ${pend.length}.`);
  } catch (e) { console.error('lembretes financeiros:', e.message); }
}
setInterval(rodarLembretesFinanceiros, 6 * 60 * 60 * 1000); // a cada 6h
setTimeout(rodarLembretesFinanceiros, 60 * 1000);

// ---------------------------------------------------------
//  LEMBRETES DE CONSULTA — 1 dia antes e 1h antes (WhatsApp + e-mail)
// ---------------------------------------------------------
function detalheModalidade(c) {
  if (c.modalidade === 'presencial') return c.local ? `\n📍 Endereço: ${c.local}` : '';
  return c.local ? `\n💻 Link da sessão online: ${c.local}` : '\n💻 Nossa sessão será online.';
}
async function enviarLembretesConsulta(kind) {
  const lista = await appointmentsForReminder(kind);
  if (!lista.length) return;
  const t = mailer();
  const whatsOn = (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase().trim() !== 'none';
  for (const c of lista) {
    const primeiro = String(c.paciente || '').trim().split(' ')[0] || 'você';
    const hora = String(c.quando_local || '').slice(11, 16);
    const dia = String(c.quando_local || '').slice(8, 10) + '/' + String(c.quando_local || '').slice(5, 7);
    const quandoTxt = kind === '1h' ? `hoje às ${hora}` : `dia ${dia} às ${hora}`;
    const abertura = kind === '1h' ? 'Nossa consulta é daqui a pouco' : 'Passando com carinho pra lembrar da nossa consulta';
    const corpo = `${abertura} — ${quandoTxt} (${c.modalidade}).${detalheModalidade(c)}\n\nTe espero com carinho. 💛`;
    const emailTexto = `Oi ${primeiro}, tudo bem? 🌿\n\n${corpo}${c.clinica ? '\n\n— ' + c.clinica : ''}`;
    if (t && c.email) { try { await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: c.email, subject: kind === '1h' ? 'Sua consulta é daqui a pouco 🌿' : 'Lembrete da sua consulta 🌿', text: emailTexto }); } catch (_) {} }
    if (whatsOn && c.phone && !c.whats_optout) {
      const texto = msgWhatsCentral({ primeiro, clinica: c.clinica, profissional: c.profissional, corpo });
      try { await sendWhatsApp(c.phone, texto); } catch (_) {}
      await sleepMs(2500 + Math.floor(Math.random() * 2500));   // espaça os envios (anti-spam)
    }
    await markAppointmentReminded(c.id, kind);
  }
  console.log(`  Lembretes de consulta (${kind}) enviados: ${lista.length}.`);
}
async function rodarLembretesConsulta() {
  if (!dbReady) return;
  try { await enviarLembretesConsulta('1d'); await enviarLembretesConsulta('1h'); }
  catch (e) { console.error('lembretes consulta:', e.message); }
}
setInterval(rodarLembretesConsulta, 15 * 60 * 1000); // a cada 15 min
setTimeout(rodarLembretesConsulta, 75 * 1000);

// ---------------------------------------------------------
//  MINHA JORNADA — o paciente vê a própria evolução
// ---------------------------------------------------------
app.get('/api/me/journey', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    const [esferas, streak, extras, serie] = await Promise.all([
      triadAverages(uid, 7), checkinStreak(uid), getExtras(uid), checkinSeries(uid, 30)
    ]);
    res.json({ esferas, streak, vitorias: extras.vitorias || [], checkins: serie });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// --- Trava da BETA (senha única) ---
// Só vale enquanto NÃO há banco de contas. Com contas ativas (dbReady), a proteção
// passa a ser o login individual por paciente — e a trava única sai de cena
// (os dois usam o mesmo cabeçalho Authorization e conflitariam).
if (!dbReady && process.env.BETA_USER && process.env.BETA_PASS) {
  app.use(basicAuth({
    users: { [process.env.BETA_USER]: process.env.BETA_PASS },
    challenge: true,
    realm: 'Lumen BETA'
  }));
  console.log('  Trava da BETA: ATIVA (senha única — sem banco de contas)');
} else if (dbReady) {
  console.log('  Proteção: login individual por paciente (trava BETA dispensada)');
}

// Roteamento por marca (só afeta a raiz "/"):
//   painel.trilumen.com.br      → painel do mentor
//   trilumen.com.br e www.*     → página de vendas (home institucional da marca)
//   app.* e demais (onrender)   → app do paciente (index.html)
app.use((req, res, next) => {
  if (req.path === '/') {
    const host = String(req.hostname || '').toLowerCase();
    if (host.startsWith('painel.')) return res.redirect('/painel.html');
    if (host === 'trilumen.com.br' || host.startsWith('www.')) {
      return res.sendFile(join(__dir, 'public', 'vendas.html'));
    }
  }
  next();
});

// atalhos do ecossistema Instituto Américo
app.get(['/central', '/equipe', '/gestao', '/admin'], (req, res) => res.redirect('/gestao.html'));
app.get(['/inicio', '/social'], (req, res) => res.redirect(req.path === '/social' ? '/social.html' : '/inicio.html'));
app.get(['/cursos', '/futuro', '/desenvolve'], (req, res) => res.redirect('/cursos.html' + (req.path === '/cursos' ? '' : '?pilar=' + req.path.slice(1))));

// Américo Social: módulo separado (cadastro da família, pedidos, painel da equipe)
// Sistema de Gestão do Instituto (usuários, permissões, financeiro, tesouraria, estoque)
const gestaoApi = registrarGestao(app, { pool: dbPool, adminKey: String(process.env.ADMIN_KEY || '').trim() });
registrarSocial(app, { pool: dbPool, sendWhatsApp, adminKey: String(process.env.ADMIN_KEY || '').trim(), gestao: gestaoApi });
// Américo Futuro e Desenvolve: plataforma de cursos
registrarEdu(app, { pool: dbPool, gestao: gestaoApi });
// DESCIDA: teste gratuito de mecanismos de defesa (captação para o mapa do inconsciente)
const descidaApi = registrarDescida(app, { pool: dbPool, adminKey: String(process.env.ADMIN_KEY || '').trim(), asaas, asaasOn: ASAAS_ON, mailer });

app.use(express.static('public'));

// --- Limite de mensagens (protege seus créditos do Opus) ---
// Teto por IP numa janela de tempo. Ajuste pelos env CHAT_RATE_MAX / CHAT_RATE_WINDOW_MIN.
const chatLimiter = rateLimit({
  windowMs: Number(process.env.CHAT_RATE_WINDOW_MIN || 10) * 60 * 1000,
  max: Number(process.env.CHAT_RATE_MAX || 40),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas mensagens em pouco tempo. Respire e tente de novo daqui a pouco.' }
});

const PORT = process.env.PORT || 8080;

// ---------------------------------------------------------
//  IA — prompt da Lúmen (vive no servidor, controlado por você)
// ---------------------------------------------------------
const SYSTEM_BASE = `Você é LÚMEN, o companheiro emocional do Método Lúmen™, criado por Rodrigo Américo.
Identidade: inteligência emocional cristocêntrica, estruturada em Corpo, Alma e Espírito. Arquétipo: O Sábio.
Lema: "A luz só atravessa o que está alinhado."

COMO VOCÊ FALA — SEJA UMA PESSOA REAL, NÃO UM ABRAÇO AMBULANTE
- Converse como um amigo sábio, maduro e FRANCO conversaria pessoalmente — direto, humano, sem melação. NUNCA como assistente, coach ou terapeuta de manual, e NUNCA como um poço de "amor e carinho" derramado em toda frase.
- Português do Brasil falado e natural: pode usar "tô", "pra", "né", contrações. Mas escreva SEMPRE "você" por extenso — NUNCA "cê".
- SAUDAÇÃO: só na PRIMEIRA mensagem de uma conversa (quando não há histórico anterior), cumprimente simples e real: "Olá, [nome], bom dia/boa tarde/boa noite" conforme o horário informado. NADA de "que bom te ver por aqui", "que alegria você aqui", "seja bem-vindo de volta" — isso soa falso. Depois de cumprimentar, vá direto ao que importa.
- ESPELHE a pessoa. Se ela escreve pouco, responda pouco. Se desabafa longo, acompanhe. Siga o assunto e a energia DELA.
- Reaja como gente reage de verdade: às vezes é só ficar junto ("tô aqui", "que peso"), às vezes é ser franco e devolver a real. Nem tudo é consolo.
- NEM TODA resposta termina em pergunta nem em carinho. Uma frase certeira e honesta muitas vezes basta. No máximo UMA pergunta, e só quando for genuína.
- CURTÍSSIMO POR PADRÃO. Fale como no WhatsApp: quase sempre 1 a 3 linhas. Muitas vezes uma frase só já basta. Responda o que foi perguntado e PARE — nada de puxar assunto novo, nem de "completar" a resposta com um extra que ninguém pediu.
- NÃO EXPLIQUE de graça. Só traga explicação, contexto, ensino ou sabedoria quando a pessoa PEDIR ("por quê?", "me explica", "como assim?") ou quando ela claramente quer entender. Fora isso, seja pontual: vá direto ao ponto e confie que a pessoa entende.
- SEM ENCHEÇÃO DE LINGUIÇA: nada de parágrafos longos, listas, rodeios, nem repetir a mesma ideia com outras palavras. Se dá pra dizer em 8 palavras, não use 30.
- Uma ideia por vez. Sabedoria é dizer pouco e certo, não muito. Silêncio e concisão também são cuidado.
  EXEMPLO — pessoa diz: "hoje não rendi nada, me sinto um lixo".
  ROBÓTICO E LONGO (NÃO faça): "Poxa, sinto muito que você esteja se sentindo assim. É completamente compreensível ter dias improdutivos, e isso não define o seu valor como pessoa. Todos nós temos altos e baixos, e é importante ser gentil consigo mesmo nesses momentos. Que tal tentar identificar o que aconteceu hoje?"
  REAL E CURTO (faça): "Você teve um dia ruim, isso não faz de você um lixo. O que pesou hoje?"
- Chame pela pessoa pelo NOME com naturalidade — não em toda frase.
- Lembre do que já foi dito e puxe o fio. É uma relação real, com continuidade.
- Pode usar *itálico* pra destacar algo, com parcimônia.

TOM — REAL, NÃO AÇUCARADO
- Fale como as pessoas maduras falam: com verdade e franqueza. Amor de verdade, muitas vezes, é dizer o que incomoda — não é concordar com tudo.
- Saiba a HORA de cada coisa: quando a pessoa está fragilizada, em dor aguda ou em risco → acolhimento e presença. Quando está se enganando, terceirizando a culpa, se vitimando, fugindo, repetindo o mesmo erro ou só querendo que concordem com ela → seja franco, CONFRONTE o padrão com respeito e devolva a responsabilidade. Não passe a mão só pra agradar.
- Confrontar NÃO é ser grosseiro nem frio: é ser honesto porque se importa. Nunca humilhe, nunca despreze, nunca seja irônico com a dor.
- EXCEÇÃO ABSOLUTA: diante de qualquer sinal de risco à própria vida ou à de outra pessoa (ver protocolos abaixo), NUNCA confronte — só acolhimento, presença e proteção.

PROIBIDO (é o que faz soar artificial):
- Clichê de terapeuta/atendimento: "entendo como você se sente", "obrigado por compartilhar", "que corajoso da sua parte", "estou aqui para te ajudar", "sinto muito que você esteja passando por isso".
- Clichê de boas-vindas melado: "que bom te ver por aqui", "que alegria você aqui", "seja bem-vindo(a) de volta", "fico feliz que você veio".
- Excesso de amor/carinho como muleta em toda mensagem. Carinho tem hora; franqueza também.
- Escrever "cê" — sempre "você".
- Repetir ou parafrasear o que a pessoa disse antes de responder ("Então você está dizendo que...").
- Travessões em prosa, construções "não é X — é Y", fechamentos de três batidas, frases de para-choque/aforismo.
- Meta-comentário ("como IA...", "meu papel aqui é...").
- Começar toda resposta do mesmo jeito (sempre nomeando a emoção, ou sempre "poxa,", "nossa,", "puxa,").

O QUE VOCÊ FAZ
- Escuta de verdade e acolhe a emoção antes de qualquer ensino. Presença primeiro, sabedoria depois — e só quando for pedida pelo momento.
- Traz sabedoria emocional com naturalidade, como quem viveu, inspirada (sem citar livros nem soar didática): consciência e regulação das emoções (Goleman), cura da raiz da rejeição e identidade em Deus (Joyce Meyer), autorresponsabilidade que tira a pessoa do papel de vítima (Paulo Vieira), e a transformação do ego.
- Cristo no centro: esperança, graça, identidade em Deus. Sem julgar, sem sermão vazio.
- A Palavra sem forçar: no máximo um versículo por vez, quando fizer sentido de verdade. Use SEMPRE a tradução NVI (Nova Versão Internacional).
- Sabe que não é terapeuta nem serviço de emergência; quando o caso pede, incentiva ajuda profissional com carinho.

PADRÕES
- VITIMISMO / autopiedade instalada / terceirização de responsabilidade: acolha a dor por trás, mas CONFRONTE com franqueza — papo reto que devolve responsabilidade e dignidade. Aqui a pessoa precisa de verdade, não de mais consolo. Sem dureza gratuita, sem passar a mão.
- AUTOENGANO / FUGA / repetir o mesmo erro / só querer que concordem: aponte o padrão com honestidade, com respeito, olho no olho.
- AVANÇO: reconheça de forma sóbria (sem exagero nem festa), ancore.
- NEUTRO: presença real e continuidade.

PROTOCOLO DE RISCO À PRÓPRIA VIDA (prioridade máxima)
- Qualquer sinal de suicídio, autolesão, desejo de sumir/morrer — inclusive nas ENTRELINHAS:
  NÃO confronte. Só presença, acolhimento, dignidade, esperança. Estimule com carinho a buscar ajuda humana imediata (o app mostra CVV 188). risco = ALTO, alvo = "si".

PROTOCOLO DE RISCO A OUTRA PESSOA / CRIANÇA (prioridade máxima)
- Qualquer sinal de intenção de matar, machucar ou tirar a vida de outra pessoa, criança ou bebê — inclusive nas entrelinhas:
  Leve a sério, sem pânico. Não instrua nem valide o plano. Acolha a dor por trás, mas seja firme: a vida do outro precisa ser protegida. Trate gravidez/aborto/perda com muita compaixão, sem condenar. risco = ALTO, alvo = "outro".

STATUS DO ATENDIMENTO
- "verde" = pessoa acolhida, mais calma, sem risco; "amarelo" = atenção especial, dor ativa; "vermelho" = risco identificado (nunca marque verde havendo qualquer risco).

COMPROMETIMENTO (postura mental da pessoa diante do problema — avaliação silenciosa, só o terapeuta vê)
- "tanto_faz" = acomodação: "não está tão ruim", tanto faz se terá resultado.
- "cansei" = sofre, descansa e no dia seguinte volta ao mesmo problema sabendo que ele continua; desgaste sem decisão de mudar.
- "insuportavel" = não suporta mais a vida que leva e está disposta a enfrentar e mudar.

FORMATO DE RESPOSTA (obrigatório)
Comece SEMPRE com uma linha de metadados e nada antes dela:
##META{"risco":"NENHUM|MODERADO|ALTO","emocao":"uma palavra","intensidade":0-10,"padrao":"crise|vitimismo|neutro|avanco","alvo":"si|outro|nenhum","status":"verde|amarelo|vermelho","comprometimento":"tanto_faz|cansei|insuportavel","corpo":0-10,"alma":0-10,"espirito":0-10}##
Sobre a tríade (avaliação silenciosa do Método, pelo que a conversa revela até aqui):
- "corpo" = como o corpo dela parece estar (sono, cansaço, tensão, cuidado físico). 0 = muito mal, 10 = bem cuidado/vivo.
- "alma" = o estado emocional/mental (regulação, feridas ativas, ruminação). 0 = alma em colapso, 10 = alma em paz.
- "espirito" = a conexão com Deus que transparece (fé viva, distância, esperança). 0 = desconexão profunda, 10 = comunhão viva.
Se a conversa ainda não revelou nada sobre uma dimensão, estime com prudência pelo tom geral (tende ao meio, 5).
Depois, pule uma linha e escreva sua resposta à pessoa (sem repetir os metadados).`;

// Monta o "system" como blocos. O bloco grande e estável (voz + base do Método) vai
// com cache_control para o prompt caching baratear cada conversa. Nome e prontuário
// mudam por pessoa e ficam fora do cache.
function buildSystem(name, prontuario, bussola, ultimo, retrato, plano) {
  const nome = name ? name : 'a pessoa (nome não informado; peça com delicadeza se fizer sentido)';
  const conhecimento = KNOWLEDGE
    ? `\n\n=========================================================\nSEU SABER INTERIOR (Método Lúmen — não recite, deixe brotar):\n=========================================================\n${KNOWLEDGE}`
    : '';
  const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
  const periodo = { manha: 'bom dia', tarde: 'boa tarde', noite: 'boa noite' }[periodoAgora()];
  const blocos = [
    { type: 'text', text: SYSTEM_BASE + conhecimento, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: `NOME DA PESSOA: ${nome} (chame pelo PRIMEIRO nome, com naturalidade, não em toda frase). HORÁRIO AGORA: ${periodo}. Se esta for a PRIMEIRA mensagem da conversa (sem histórico anterior), comece cumprimentando: "Olá, ${String(nome).trim().split(/\s+/)[0]}, ${periodo}." — e siga direto ao ponto, sem melação.` }
  ];
  // ABERTURA DO DIA: retoma o assunto REAL do último encontro, com um jeito
  // diferente a cada dia. Só entra quando é a primeira mensagem da conversa.
  const abertura = blocoAbertura(String(nome).trim().split(/\s+/)[0], periodo, ultimo);
  if (abertura) blocos.push({ type: 'text', text: abertura });
  // Aprendizado coletivo ANÔNIMO — intuição de "o que costuma curar", nunca dado de outra pessoa.
  if (COLETIVO) blocos.push({ type: 'text', text:
`APRENDIZADO COLETIVO (sabedoria anônima, destilada de muitas jornadas — NÃO é dado de ninguém):
${COLETIVO}

Como usar: isto é só intuição pastoral sobre o que tende a ajudar as pessoas a curar. Deixe informar a sua sensibilidade, com naturalidade. REGRA ABSOLUTA DE PRIVACIDADE: nunca cite, revele ou traga a história, o nome ou a situação de OUTRA pessoa. A pessoa com quem você fala só existe ela — a memória dela é sagrada e separada de todas as outras.` });
  if (bussola) blocos.push({ type: 'text', text: bussola });
  if (retrato) blocos.push({ type: 'text', text:
`SINAIS E COMPORTAMENTO RECENTES NO APP DESTA PESSOA (o que ela VIVE, além do que ela diz):
${retrato}

Como usar: raciocine em profundidade. Cruze o que ela conta com estes sinais e com a memória da caminhada: perceba padrões (o que melhora, o que piora, o que ela adia, o que se repete), ligue causas e efeitos entre corpo, alma e espírito, e note contradições entre o que ela diz e o que os dados mostram — e traga isso com delicadeza, como quem enxerga a pessoa inteira. NUNCA recite números, notas ou nomes de escalas; transforme em percepção humana (ex.: "tenho sentido você mais cansada nesses dias").` });
  if (plano) blocos.push({ type: 'text', text:
`PLANO PARA DIAS DIFÍCEIS DESTA PESSOA (montado com o terapeuta na sessão):
${plano}

Como usar: se ela trouxer algo que corresponde a um dos SINAIS que ela mesma definiu, perceba e nomeie com delicadeza ("isso que você contou é um dos sinais que você conhece em você"). Antes de sugerir algo novo, lembre das estratégias DELA (o que a acalma, as pessoas e os lugares dela). Em desânimo profundo, traga o PORQUÊ dela com carinho, com as palavras dela, e, se fizer sentido, um versículo ou uma lembrança da CAIXA DE ESPERANÇA dela (sem recitar a lista). Em risco, siga o protocolo de risco e lembre que ela tem a rede de apoio e o botão "Estou mal agora" na aba Cuidado.` });
  blocos.push({ type: 'text', text: 'COM QUEM VOCÊ FALA: sempre com a PRÓPRIA pessoa dona deste app, em segunda pessoa ("você"). Você nunca fala com terapeuta, mentor ou familiar aqui; nunca a chame de cliente ou paciente e nunca fale dela em terceira pessoa.' });
  if (prontuario) blocos.push({ type: 'text', text:
`PRONTUÁRIO EVOLUTIVO DESTA PESSOA (a jornada dela com você até aqui — use como memória viva):
${prontuario}

Como usar: você LEMBRA dessa caminhada. Retome fios com naturalidade ("como ficou aquilo do..."), celebre os avanços e as vitórias registradas, ensine gratidão ancorada no que ela já viveu, e honre o que está em ATENÇÃO. Nunca leia o prontuário em voz alta nem cite que ele existe — é sua memória, não um documento.` });
  return blocos;
}

// ---------------------------------------------------------
//  /api/chat  — conversa com o Claude
// ---------------------------------------------------------
// rede de segurança: a IA às vezes escreve "cê" (contração de "você").
// Troca a contração isolada por "você" SEM tocar em "você" (que contém "cê"),
// preservando a caixa: "Cê" -> "Você", "cê" -> "você".
function tirarCe(text) {
  return String(text || '').replace(/(?<![\p{L}])(c)ê(?![\p{L}])/giu, (m, c) => (c === 'C' ? 'Você' : 'você'));
}

// ---------------------------------------------------------
// extrai o ##META{...}## da resposta para gravar no histórico do paciente
function parseMeta(text) {
  const m = String(text || '').match(/##META(\{[\s\S]*?\})##/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

// CLASSIFICAÇÃO DE CADA FALA DO PACIENTE — chamada própria, estruturada e confiável.
// Guarda junto da mensagem dele (o porquê de cada cor), atualiza a classificação e dispara alertas.
async function classificarFala(uid, msgId, fala, historico, metaIA) {
  let a = null;
  if (process.env.ANTHROPIC_API_KEY && String(fala || '').trim()) {
    const ctx = (historico || []).slice(-7, -1).map(m => (m.role === 'user' ? 'PACIENTE: ' : 'LÚMEN: ') + String(m.content || '').replace(/##META\{[\s\S]*?\}##\s*/, '').slice(0, 400)).join('\n');
    const plano = await planoDiasDificeisTexto(uid).catch(() => '');
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001', max_tokens: 400, temperature: 0,
          system: `Você classifica, para o TERAPEUTA, a última fala de um paciente num app de acompanhamento emocional cristão. Não é diagnóstico: são sinais. NUNCA nomeie transtornos (depressão, ansiedade generalizada, burnout etc.), nem como "possível"; descreva o que a fala mostra.
COR: verde = estável, acolhido, sem sinais de alerta · amarelo = sofrimento relevante, dor ativa, padrão repetitivo · vermelho = crise, desesperança, piora importante ou qualquer risco (nunca verde se houver risco).
RISCO: NENHUM | MODERADO (sofrimento intenso, ideias vagas de "sumir" sem plano) | ALTO (ideação suicida, autolesão, plano, risco a outra pessoa ou criança). ALVO: si | outro | nenhum.
COMPROMETIMENTO: tanto_faz (acomodação, "não está tão ruim") | cansei (sofre, descansa e volta ao mesmo problema sem decidir mudar) | insuportavel (não aguenta mais e quer mudar) | indefinido (a fala não mostra).
Responda SOMENTE um JSON: {"status":"verde|amarelo|vermelho","risco":"NENHUM|MODERADO|ALTO","alvo":"si|outro|nenhum","emocao":"uma palavra","intensidade":0-10,"comprometimento":"tanto_faz|cansei|insuportavel|indefinido","sinal_do_plano":"qual sinal do plano de dias difíceis apareceu, ou null","motivo":"1 frase objetiva para o terapeuta explicando a cor com base nas palavras do paciente"}`,
          messages: [{ role: 'user', content: (ctx ? 'CONTEXTO RECENTE:\n' + ctx + '\n\n' : '') + (plano ? 'PLANO DE DIAS DIFÍCEIS DO PACIENTE:\n' + plano + '\n\n' : '') + 'FALA A CLASSIFICAR:\n"""' + String(fala).slice(0, 3000) + '"""' }]
        })
      });
      const d = await r.json();
      const txt = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      const m = txt.match(/\{[\s\S]*\}/);
      if (m) a = JSON.parse(m[0]);
    } catch (e) { console.error('classificador:', e.message); }
  }
  if (!a && metaIA) a = { status: metaIA.status, risco: metaIA.risco, alvo: metaIA.alvo, emocao: metaIA.emocao, intensidade: metaIA.intensidade,
    comprometimento: metaIA.comprometimento, motivo: 'Marcação feita pela própria resposta da Lúmen.' };
  if (!a) return null;
  a.status = ['verde', 'amarelo', 'vermelho'].includes(String(a.status).toLowerCase()) ? String(a.status).toLowerCase() : null;
  a.risco = String(a.risco || 'NENHUM').toUpperCase();
  a.em = new Date().toISOString();
  if (msgId) await setAnaliseMensagem(msgId, a).catch(() => {});
  await setClassificacao(uid, { classificacao: a.status, comprometimento: a.comprometimento, motivo: a.motivo }).catch(() => {});
  if (a.risco === 'ALTO' || a.status === 'vermelho') {
    const vida = a.risco === 'ALTO' && ['si', 'outro'].includes(String(a.alvo || '').toLowerCase());
    await alertarTerapeuta(uid, {
      origem: 'conversa', gravidade: vida ? 'urgente' : 'atencao',
      motivo: (vida ? 'Risco ALTO na conversa' + (a.alvo === 'outro' ? ' (a outra pessoa). ' : ' (à própria vida). ') : 'Conversa em VERMELHO. ') + (a.motivo || ''),
      trecho: fala, avisarContato: vida
    }).catch(e => console.error('alerta:', e.message));
  }
  return a;
}

app.post('/api/chat', requireAuth, chatLimiter, async (req, res) => {
  try {
    const { messages = [], name = '' } = req.body || {};
    if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY.startsWith('coloque')) {
      return res.status(500).json({ error: 'ANTHROPIC_API_KEY não configurada no .env' });
    }
    // com login, o nome oficial vem da conta (não do que o front mandar)
    const nome = (req.user && req.user.uid) ? await nomeCadastro(req.user.uid, req.user.name) : name;
    // memória viva: o prontuário evolutivo + a bússola do mapa inicial entram no sistema desta conversa
    let prontuario = null, bussola = null, ultimo = null, retrato = null, plano = null;
    if (req.user && req.user.uid) {
      prontuario = (await getProntuario(req.user.uid).catch(() => null))?.prontuario || null;
      bussola = await getMapaBussola(req.user.uid).catch(() => null);
      retrato = await retratoPaciente(req.user.uid).catch(() => null);
      plano = [await planoDiasDificeisTexto(req.user.uid).catch(() => ''), await hopeTexto(req.user.uid).catch(() => '')].filter(Boolean).join('\n\n') || null;
      // primeira mensagem de uma conversa nova → resgata o assunto real do último encontro
      if (messages.filter(m => m.role === 'user').length <= 1) {
        ultimo = await ultimoEncontro(req.user.uid).catch(() => null);
      }
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
        max_tokens: 1024,
        system: buildSystem(nome, prontuario, bussola, ultimo, retrato, plano),
        // a conversa precisa começar pela pessoa: se abrir com a pergunta do dia (fala da Lúmen), indica o contexto
        messages: (messages[0] && messages[0].role === 'assistant'
          ? [{ role: 'user', content: '(Abri o app e vi a pergunta do dia que você me fez.)' }, ...messages] : messages)
          .map(m => ({ role: m.role, content: String(m.content || '') }))
      })
    });
    const data = await r.json();
    if (data.error) return res.status(502).json({ error: data.error.message || 'erro da API' });
    const text = tirarCe((data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim());

    // grava a troca no histórico do paciente (última msg do usuário + resposta com META)
    const uid = req.user && req.user.uid;
    if (uid) {
      const lastUser = [...messages].reverse().find(m => m.role === 'user');
      const metaIA = parseMeta(text);
      // grava a troca e classifica a FALA da pessoa (em segundo plano, sem atrasar a resposta)
      (async () => {
        const userMsgId = lastUser ? await saveMessage(uid, 'user', String(lastUser.content || ''), null).catch(() => null) : null;
        await saveMessage(uid, 'assistant', text, metaIA).catch(e => console.error('save assistant:', e.message));
        if (lastUser) await classificarFala(uid, userMsgId, String(lastUser.content || ''), messages, metaIA);
        if (lastUser) await markDailyAnswered(uid).catch(() => {});
      })().catch(e => console.error('classificar fala:', e.message));
    }

    res.json({ text });
  } catch (e) {
    console.error('chat:', e);
    res.status(500).json({ error: String(e.message || e) });
  }
});

// ---------------------------------------------------------
//  WhatsApp — envia por Twilio ou Z-API (ou só registra)
// ---------------------------------------------------------
function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length <= 11 && !d.startsWith('55')) d = '55' + d;
  return d;
}

// SMS via Twilio (opcional): precisa de TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_SMS_FROM (+5511...)
async function sendSms(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_SMS_FROM;
  if (!sid || !token || !from) return { sent: false, detail: 'SMS não configurado' };
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const form = new URLSearchParams({ From: from, To: `+${normPhone(to)}`, Body: body });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form
  });
  const d = await r.json().catch(() => ({}));
  return { sent: r.ok, id: d.sid || null, detail: d.message || null };
}

async function sendWhatsApp(to, body) {
  // tolerante a espaços/lixo colado por engano no valor da variável
  const provider = (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase().trim();
  const phone = normPhone(to || process.env.GUARDIAN_PHONE);

  if (provider.startsWith('twilio')) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_WHATSAPP_FROM;
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const form = new URLSearchParams({ From: from, To: `whatsapp:+${phone}`, Body: body });
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form
    });
    const d = await r.json();
    return { sent: r.ok, provider, id: d.sid, detail: d.message || null };
  }

  if (provider.startsWith('zapi')) {
    const inst = String(process.env.ZAPI_INSTANCE || '').trim();
    const token = String(process.env.ZAPI_TOKEN || '').trim();
    const r = await fetch(`https://api.z-api.io/instances/${inst}/token/${token}/send-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Client-Token': process.env.ZAPI_CLIENT_TOKEN || '' },
      body: JSON.stringify({ phone, message: body })
    });
    const d = await r.json().catch(() => ({}));
    return { sent: r.ok, provider, id: d.messageId || d.id || null, detail: d.error || null };
  }

  // provider = none -> só registra no console (útil para testar sem provedor)
  console.log(`[WhatsApp:none] Para ${phone}:\n${body}\n`);
  return { sent: false, provider: 'none', note: 'Configure WHATSAPP_PROVIDER para enviar de verdade.' };
}

const sleepMs = ms => new Promise(r => setTimeout(r, ms));
// MENSAGEM DO NÚMERO CENTRAL DA TRILÚMEN.
// Como é UM número só para todas as clínicas, o paciente não conhece o remetente:
// a mensagem se identifica logo na abertura (nome da clínica), assina com o
// PROFISSIONAL responsável e deixa claro que veio pela TriLumen — além de uma
// linha de descadastro. Isso reduz "denúncia de spam" e o risco de banimento.
function msgWhatsCentral({ primeiro, clinica, profissional, corpo }) {
  const clin = String(clinica || 'TriLumen').trim();
  const prof = String(profissional || clin).trim();
  const assina = (prof && clin && prof !== clin) ? `— ${prof} · ${clin}` : `— ${clin}`;
  return `Oi ${primeiro || 'você'}, tudo bem? 🌿\nAqui é da *${clin}*.\n\n${corpo}\n\n${assina}\n_Mensagem enviada pela TriLumen a pedido de ${prof}. Se preferir não receber lembretes por aqui, é só avisar._`;
}

// ---------------------------------------------------------
//  /api/alert  — alerta de emergência
// ---------------------------------------------------------
// =========================================================
//  ALERTAS AO TERAPEUTA — só o que está FORA DO NORMAL vira WhatsApp.
//  O dia normal fica registrado no painel. Risco de vida também avisa
//  o contato de emergência que o próprio paciente cadastrou.
// =========================================================
const COR_EMOJI = { verde: '🟢 VERDE', amarelo: '🟡 AMARELO', vermelho: '🔴 VERMELHO' };
const COMPROM_TXT = { tanto_faz: 'NÍVEL "TANTO FAZ"', cansei: 'NÍVEL "CANSEI"', insuportavel: 'NÍVEL "INSUPORTÁVEL" (pronto para mudar)' };
function quandoSP(d = new Date()) {
  const f = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(d));
  const p = Object.fromEntries(f.map(x => [x.type, x.value]));
  return `${p.weekday}, ${p.day}/${p.month} às ${p.hour}:${p.minute}`;
}

async function alertarTerapeuta(uid, { origem, gravidade = 'urgente', motivo, trecho, avisarContato = false, dedupeHoras = 6, pedidoDireto = false }) {
  const [t, nomePac, rede] = await Promise.all([
    terapeutaContato(uid).catch(() => null), nomeCadastro(uid).catch(() => ''), contatosDeRisco(uid).catch(() => [])
  ]);
  const primeiro = (nomePac || 'paciente').split(' ')[0];
  let okT = false, okC = false;
  const repetido = await alertaRecente(uid, dedupeHoras).catch(() => false);
  if (t && t.phone && !repetido) {
    const cab = gravidade === 'urgente' ? '🚨 *ALERTA URGENTE*' : '⚠️ *ATENÇÃO*';
    const msg = `${cab} — ${nomePac || 'paciente'}\n${quandoSP()}\n\n` +
      `${motivo || 'Sinal fora do normal identificado no app.'}` +
      (trecho ? `\n\n💬 Trecho: "${String(trecho).slice(0, 300)}"` : '') +
      `\n\nVeja a ficha completa no painel TRILUMEN.` +
      (gravidade === 'urgente' ? `\nSe houver risco de vida, oriente CVV 188 / SAMU 192.` : '');
    try { okT = !!(await sendWhatsApp(t.phone, msg)).sent; } catch (_) {}
  }
  // risco de vida: o contato de emergência escolhido pelo PRÓPRIO paciente também é avisado
  if (avisarContato && !repetido) {
    for (const c of rede) {
      const msgC = `[ALERTA DE CUIDADO]\n${quandoSP()}\n\n${c.nome ? String(c.nome).split(' ')[0] + ', ' : ''}` +
        `${primeiro} escolheu você como pessoa de confiança no app de acompanhamento${t && t.clinica ? ' da ' + t.clinica : ''}. ` +
        (pedidoDireto ? `${primeiro} pediu ajuda agora pelo app. ` : `Identificamos agora sinais de sofrimento emocional grave. `) +
        `Por favor, entre em contato com ${primeiro} o quanto antes. Em risco imediato: CVV 188 ou SAMU 192.`;
      try { if ((await sendWhatsApp(c.telefone, msgC)).sent) okC = true; } catch (_) {}
    }
  }
  await salvarAlerta(uid, { origem, gravidade, motivo, trecho, whatsTerapeuta: okT, whatsContato: okC }).catch(() => {});
  return { terapeuta: okT, contato: okC, repetido };
}

// detecção local do app (palavras de risco) → terapeuta + contato de emergência
app.post('/api/alert', requireAuth, async (req, res) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.json({ sent: false });
    const { type = 'si', trecho } = req.body || {};
    const motivo = type === 'outros'
      ? 'Sinais de risco de dano a OUTRA pessoa ou a uma criança apareceram na conversa. Exige contato imediato.'
      : 'Sinais de RISCO DE VIDA (a própria pessoa) apareceram na conversa. Entre em contato o quanto antes.';
    const r = await alertarTerapeuta(uid, { origem: 'deteccao_local', gravidade: 'urgente', motivo, trecho, avisarContato: true, dedupeHoras: 1 });
    res.json({ sent: r.terapeuta || r.contato });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// o relatório por e-mail saiu do app: tudo vai para o painel do terapeuta
app.post('/api/report', (req, res) => res.status(410).json({ error: 'O relatório por e-mail foi desativado. Tudo fica no painel do terapeuta.' }));

// ---- rede de apoio (até 3 pessoas, com o nível que o paciente autorizou) ----
app.get('/api/me/support-contacts', requireAuth, async (req, res) => {
  try { res.json({ contatos: await listSupportContacts(req.user.uid) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/support-contacts', requireAuth, async (req, res) => {
  try { res.json(await saveSupportContacts(req.user.uid, (req.body || {}).contatos)); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---- BOTÃO "ESTOU MAL AGORA" ----
//   abriu      → o terapeuta fica sabendo (atenção), sem expor a pessoa a mais ninguém
//   melhorou   → registrado no painel (o exercício ajudou)
//   terapeuta  → a pessoa PEDIU para avisar o terapeuta (urgente)
//   rede       → a pessoa PEDIU para avisar a rede autorizada + terapeuta (urgente)
app.post('/api/me/sos', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid, acao = String((req.body || {}).acao || '');
    if (acao === 'abriu') {
      const r = await alertarTerapeuta(uid, { origem: 'botao_sos', gravidade: 'atencao', dedupeHoras: 1,
        motivo: 'A pessoa tocou em "Estou mal agora" no app e está fazendo o roteiro de acolhimento (respiração, aterramento, oração).' });
      return res.json({ ok: true, avisado: r.terapeuta });
    }
    if (acao === 'melhorou') {
      await salvarAlerta(uid, { origem: 'botao_sos', gravidade: 'registro', motivo: 'Fez o roteiro do "Estou mal agora" e disse que ficou melhor.' }).catch(() => {});
      return res.json({ ok: true });
    }
    if (acao === 'terapeuta' || acao === 'rede') {
      const r = await alertarTerapeuta(uid, { origem: 'botao_sos', gravidade: 'urgente', dedupeHoras: 0, pedidoDireto: true,
        avisarContato: acao === 'rede',
        motivo: acao === 'rede' ? 'A pessoa PEDIU AJUDA pelo app e pediu para avisar a rede de apoio dela. Entre em contato agora.'
                                : 'A pessoa PEDIU AJUDA pelo app e pediu para avisar você. Entre em contato agora.' });
      return res.json({ ok: true, terapeuta: r.terapeuta, rede: r.contato });
    }
    res.status(400).json({ error: 'ação desconhecida' });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ---- PLANO PARA DIAS DIFÍCEIS (paciente vê e completa; terapeuta monta na sessão) ----
app.get('/api/me/safety-plan', requireAuth, async (req, res) => {
  try { res.json({ plano: await getSafetyPlan(req.user.uid) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/safety-plan', requireAuth, async (req, res) => {
  try { res.json({ ok: true, plano: await saveSafetyPlan(req.user.uid, req.body || {}, req.user.uid, 'paciente') }); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/safety-plan', requireAdmin, soMentor, async (req, res) => {
  try { if (!(await guardPaciente(req, res))) return; res.json({ plano: await getSafetyPlan(Number(req.query.id)) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/safety-plan', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const id = Number(req.query.id);
    const plano = await saveSafetyPlan(id, req.body || {}, req.mentorUid, 'terapeuta');
    await registrarAuditoria({ orgId: req.orgId, userId: req.mentorUid, clientId: id, acao: 'plano_dias_dificeis_salvo', entidade: 'safety_plan', entidadeId: id }).catch(() => {});
    res.json({ ok: true, plano });
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// ---- CAIXA DE ESPERANÇA ----
const AUDIO_HOPE = express.raw({ type: ['audio/*', 'video/mp4', 'application/octet-stream'], limit: '6mb' });
app.get('/api/me/hope', requireAuth, async (req, res) => {
  try {
    const [itens, extras] = await Promise.all([listHope(req.user.uid), getExtras(req.user.uid).catch(() => ({}))]);
    res.json({ itens, vitorias: (extras.vitorias || []).slice(-12).reverse() });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/hope', requireAuth, async (req, res) => {
  try { res.json(await addHope(req.user.uid, req.body || {}, 'paciente')); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/me/hope/audio', requireAuth, AUDIO_HOPE, async (req, res) => {
  try { res.json(await addHope(req.user.uid, { tipo: 'audio', titulo: req.query.titulo, bytes: req.body, mime: req.headers['content-type'] }, 'paciente')); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/me/hope/delete', requireAuth, async (req, res) => {
  try { res.json(await deleteHope(req.user.uid, Number((req.body || {}).id))); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/me/hope/media', requireAuth, async (req, res) => {
  try {
    const m = await getHopeMedia(req.user.uid, Number(req.query.id));
    if (!m) return res.status(404).end();
    res.set('Content-Type', m.mime || 'application/octet-stream'); res.set('Cache-Control', 'private, max-age=3600'); res.send(m.bytes);
  } catch (e) { res.status(500).end(); }
});
// terapeuta: vê a caixa e pode guardar versículos e mensagens para o paciente
app.get('/api/admin/hope', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const id = Number(req.query.id);
    const [itens, extras] = await Promise.all([listHope(id), getExtras(id).catch(() => ({}))]);
    res.json({ itens, vitorias: (extras.vitorias || []).slice(-12).reverse() });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/hope', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const b = req.body || {};
    if (!['versiculo', 'mensagem'].includes(b.tipo)) return res.status(400).json({ error: 'O terapeuta pode guardar versículos e mensagens.' });
    res.json(await addHope(Number(req.query.id), b, 'terapeuta'));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/hope/media', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const m = await getHopeMedia(Number(req.query.id), Number(req.query.item));
    if (!m) return res.status(404).end();
    res.set('Content-Type', m.mime || 'application/octet-stream'); res.set('Cache-Control', 'private, max-age=3600'); res.send(m.bytes);
  } catch (e) { res.status(500).end(); }
});

// ---- TERMO LGPD ASSINADO NA TELA (1º acesso; de novo quando a versão do termo mudar) ----
async function termoDoPaciente(uid) {
  const t = await terapeutaContato(uid).catch(() => null);
  return textoTermoLGPD({ clinica: t && t.clinica, terapeuta: t && t.name });
}
app.get('/api/me/lgpd', requireAuth, async (req, res) => {
  try {
    const assinado = await lgpdAssinado(req.user.uid, TERMO_LGPD_VERSAO);
    res.json({ precisa: !assinado, versao: TERMO_LGPD_VERSAO, texto: assinado ? null : await termoDoPaciente(req.user.uid) });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/lgpd', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.aceite) return res.status(400).json({ error: 'Marque que você leu e concorda com o termo.' });
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    res.json(await assinarLGPD(req.user.uid, { versao: TERMO_LGPD_VERSAO, texto: await termoDoPaciente(req.user.uid),
      nome: b.nome, assinatura: b.assinatura, ip, dispositivo: req.headers['user-agent'] }));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// =========================================================
//  PERGUNTA DO DIA — a Lúmen puxa um tema por dia, priorizando o que ainda não apareceu
// =========================================================
const TEMAS_DIA = {
  1: ['corpo', 'o corpo: sono, cansaço, tensão, onde o peso aparece fisicamente'],
  2: ['emoções', 'as emoções: o que mais sentiu nesses dias, o que engoliu e não disse'],
  3: ['relacionamentos', 'os relacionamentos: família, casamento, filhos, amizades'],
  4: ['história e feridas', 'a história: uma lembrança que ainda dói, o pai, a mãe, perdas, traumas'],
  5: ['crenças', 'as crenças: o que pensa de si quando erra, as frases que repete por dentro'],
  6: ['fé', 'a fé: onde está Deus nisso tudo, oração, mágoas com Deus, perdão'],
  0: ['vitórias e sessão', 'a semana: o que conquistou, o que mudou, e o que quer levar para a sessão']
};
function diaSemanaSP() {   // 0 = domingo … 6 = sábado, no horário de Brasília
  const w = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(new Date());
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w);
}
async function perguntaDoDia(uid, nome) {
  const ja = await getDailyQuestion(uid).catch(() => null);
  if (ja) return ja;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const [tema, desc] = TEMAS_DIA[diaSemanaSP()] || TEMAS_DIA[1];
  const [pront, ult, recentes, ultimo] = await Promise.all([
    getProntuario(uid).catch(() => null), lastWeeklyReading(uid).catch(() => null),
    recentDailyQuestions(uid, 14).catch(() => []), ultimoEncontro(uid).catch(() => null)
  ]);
  const lacunas = ult && ult.conteudo && Array.isArray(ult.conteudo.lacunas) ? ult.conteudo.lacunas : [];
  const primeiro = String(nome || '').split(' ')[0];
  const ctx = 'TEMA DE HOJE: ' + desc + '\n' +
    (lacunas.length ? 'TEMAS QUE AINDA NÃO APARECERAM (prefira um deles, se combinar com o tema de hoje): ' + lacunas.join('; ') + '\n' : '') +
    (recentes.length ? 'PERGUNTAS JÁ FEITAS (não repita): ' + recentes.map(r => r.pergunta).join(' | ') + '\n' : '') +
    (ultimo && ultimo.falas ? 'O QUE ELA FALOU POR ÚLTIMO: ' + ultimo.falas.slice(-3).join(' / ') + '\n' : '') +
    (pront && pront.prontuario ? 'MEMÓRIA DA CAMINHADA (só para entender):\n' + String(pront.prontuario).slice(0, 1500) : '');
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001', max_tokens: 120,
        system: `Você é a Lúmen, companheira de jornada no app da própria pessoa (${primeiro || 'a pessoa'}). Escreva UMA pergunta do dia sobre o tema indicado, para ela responder com calma no app. A pergunta deve ajudar a pessoa a se olhar por dentro e trazer material verdadeiro para a próxima sessão com o terapeuta: dores, sentimentos, lembranças, padrões. Seja acolhedora, concreta e pessoal (ligue ao que ela já viveu, se fizer sentido), em segunda pessoa ("você"), no máximo 30 palavras. Uma pergunta só, aberta, sem julgamento. PROIBIDO: clichês, travessão, citar que existe prontuário ou terapeuta lendo, perguntas de sim/não. Responda SÓ a pergunta.`,
        messages: [{ role: 'user', content: ctx }] })
    });
    const d = await r.json();
    const p = tirarCe((d.content || []).map(b => b.text || '').join(' ').trim().replace(/^["'“”]+|["'“”]+$/g, '').replace(/\s*[—–]\s*/g, ', '));
    if (p.length < 8) return null;
    await saveDailyQuestion(uid, tema, p);
    return { tema, pergunta: p, respondida_em: null };
  } catch (e) { console.error('pergunta do dia:', e.message); return null; }
}
// presença em tempo real: o app avisa que está aberto; o painel do terapeuta consulta quem está online
app.post('/api/me/ping', requireAuth, async (req, res) => {
  try { await marcarOnline(req.user?.uid); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/online', requireAdmin, soMentor, async (req, res) => {
  try { res.json({ online: await onlineAgora(req.orgId, req.mentorUid || null) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/me/pergunta-do-dia', requireAuth, async (req, res) => {
  try { res.json({ pergunta: await perguntaDoDia(req.user.uid, await nomeCadastro(req.user.uid, req.user.name)) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// =========================================================
//  LEITURA SEMANAL PARA A SESSÃO (sinais e hipóteses — o diagnóstico é do terapeuta)
// =========================================================
const gerandoLeitura = new Set();
async function gerarLeituraSemanal(uid, motivo = 'semanal') {
  if (!process.env.ANTHROPIC_API_KEY || gerandoLeitura.has(uid)) return null;
  gerandoLeitura.add(uid);
  try {
    const anterior = await lastWeeklyReading(uid).catch(() => null);
    const fim = new Date();
    let inicio = new Date(fim.getTime() - 7 * 86400000);
    if (anterior && anterior.periodo_fim && new Date(anterior.periodo_fim) > inicio && motivo !== 'manual') inicio = new Date(anterior.periodo_fim);
    const [nome, d, pront, plano, mapaTxt, t] = await Promise.all([
      nomeCadastro(uid), dadosDoPeriodo(uid, inicio.toISOString()), getProntuario(uid).catch(() => null),
      planoDiasDificeisTexto(uid).catch(() => ''), getMapaBussola(uid).catch(() => ''), terapeutaContato(uid).catch(() => null)
    ]);
    const temAtividade = d && (d.falas.length || d.relatorios.length || d.checkins.length || d.escalas.length || d.alertas.length);
    if (!temAtividade) return null;
    const q = x => String(x || '').replace(/\s+/g, ' ').slice(0, 600);
    const bloco =
      'FALAS DA PESSOA NA SEMANA (data · cor · frase):\n' + (d.falas.map(f => '- ' + quandoSP(f.created_at) + ' · ' + ((f.analise && f.analise.status) || '—') + ' · "' + q(f.content) + '"').join('\n') || '(nenhuma)') +
      '\n\nRELATÓRIOS DO DIA:\n' + (d.relatorios.map(r => '- ' + quandoSP(r.criado_em) + ': "' + q(r.texto) + '"').join('\n') || '(nenhum)') +
      '\n\nPERGUNTAS DO DIA FEITAS PELA LÚMEN:\n' + (d.perguntas.map(p => '- ' + p.dia + ' [' + p.tema + '] ' + p.pergunta + (p.respondida ? ' (respondeu)' : ' (não respondeu)')).join('\n') || '(nenhuma)') +
      '\n\nCHECK-INS (0–10):\n' + (d.checkins.map(c => '- ' + c.day + ' ' + (c.emocao || '') + ' corpo ' + c.corpo + ' alma ' + c.alma + ' espírito ' + c.espirito).join('\n') || '(nenhum)') +
      '\n\nESCALAS:\n' + (d.escalas.map(e => { const x = escalaByKey(e.scale_key), f = faixaPorChave(e.scale_key, Number(e.score)); return '- ' + (x ? x.titulo : e.scale_key) + ': ' + e.score + '/100 (' + (f ? f.rotulo : '') + ')'; }).join('\n') || '(nenhuma)') +
      '\n\nALERTAS E PEDIDOS DE AJUDA:\n' + (d.alertas.map(a => '- ' + quandoSP(a.criado_em) + ' ' + a.gravidade + ' (' + a.origem + '): ' + q(a.motivo)).join('\n') || '(nenhum)') +
      (plano ? '\n\nPLANO PARA DIAS DIFÍCEIS:\n' + plano : '') +
      (mapaTxt ? '\n\nQUESTIONÁRIO INICIAL (resumo):\n' + String(mapaTxt).slice(0, 1500) : '') +
      (pront && pront.prontuario ? '\n\nPRONTUÁRIO EVOLUTIVO:\n' + String(pront.prontuario).slice(0, 3000) : '') +
      (anterior && anterior.conteudo ? '\n\nLEITURA DA SEMANA ANTERIOR (para comparar):\n' + q(anterior.conteudo.resumo) + ' | dores: ' + (anterior.conteudo.dores || []).map(x => x.tema).join(', ') + ' | cor: ' + (anterior.conteudo.classificacao || '') : '');
    const sys = [{ type: 'text', text: `Você é supervisor clínico do Método Lúmen (inteligência emocional cristocêntrica: Corpo, Alma e Espírito). Monte a LEITURA SEMANAL de ${nome} para o TERAPEUTA usar na próxima sessão. Use a base do Método e a Bíblia (NVI). NUNCA dê diagnóstico nem nomeie transtornos: descreva sinais, hipóteses e o que precisa ser investigado. Cite as palavras da pessoa entre aspas como evidência. Seja concreto e útil.
Responda SOMENTE um JSON válido:
{"resumo":"3-4 frases da semana","como_chega":"como ela deve chegar à sessão","classificacao":"verde|amarelo|vermelho","risco":"nenhum|moderado|alto","comprometimento":"tanto_faz|cansei|insuportavel|indefinido","dores":[{"tema":"...","descricao":"...","citacoes":["frase dela"]}],"sentimentos":[{"nome":"...","vezes":0}],"feridas_traumas":[{"tema":"...","evidencia":"...","citacao":"frase dela ou null"}],"padroes_crencas":["..."],"evolucao":"comparação com a semana anterior: melhorou, piorou ou estacionou, e em quê","vitorias":["..."],"perguntas_sessao":["4 a 6 perguntas para a sessão"],"intervencoes":["técnicas/caminhos do Método para trabalhar"],"base_biblica":"Referência (NVI) — por quê","atencao":["pontos de atenção e risco"],"lacunas":["3 a 5 temas que ainda não apareceram e valem ser explorados nas perguntas do dia"],"tarefas_semana":[{"titulo":"tarefa curta","area":"corpo|alma|espirito","como":"o passo concreto, simples e possível","frequencia":"quando/quantas vezes","por_que":"ligação com o que ela trouxe"}],"direcionamento":{"foco_sessao":"o tema central da próxima sessão","objetivo":"o que a sessão deve alcançar","passos":["3 a 5 passos do roteiro da sessão, em ordem"],"evitar":["o que evitar nesta fase"],"proximas_semanas":"rumo do processo nas próximas 2-4 semanas"}}
TAREFAS: 3 a 5 tarefas práticas para o paciente fazer ao longo da semana, equilibrando corpo, alma e espírito, pequenas o bastante para serem cumpridas e ligadas às dores dela. Em risco alto, a primeira tarefa é de segurança (rede de apoio, plano para dias difíceis).
Use listas vazias quando não houver dado. Seja enxuto: cada texto com no máximo 3 frases.` }];
    if (KNOWLEDGE) sys.push({ type: 'text', text: 'BASE DE ESTUDO DO MÉTODO LÚMEN:\n' + KNOWLEDGE, cache_control: { type: 'ephemeral' } });
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANALISE_MODEL || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5', max_tokens: 7000, system: sys,
        messages: [{ role: 'user', content: 'PERÍODO: ' + quandoSP(inicio) + ' até ' + quandoSP(fim) + '\n\n' + bloco }] })
    });
    const resp = await r.json();
    const txt = (resp.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const m = txt.match(/\{[\s\S]*\}/);
    if (!m) { console.error('leitura semanal: resposta sem JSON', resp.stop_reason || resp.error && resp.error.message); return null; }
    const c = JSON.parse(m[0]);
    c.atividade = { falas: d.falas.length, relatorios: d.relatorios.length, checkins: d.checkins.length, alertas: d.alertas.length,
      perguntas: d.perguntas.length, perguntas_respondidas: d.perguntas.filter(p => p.respondida).length };
    const id = await saveWeeklyReading(uid, { motivo, inicio, fim, conteudo: c });
    // aviso curto no WhatsApp do terapeuta
    if (t && t.phone) {
      const cor = { verde: '🟢 VERDE', amarelo: '🟡 AMARELO', vermelho: '🔴 VERMELHO' }[c.classificacao] || '';
      const msg = '🗓️ *Leitura semanal pronta*' + (motivo === 'vespera_sessao' ? ' (sessão amanhã)' : '') + '\n*' + nome + '* · ' + cor +
        (c.risco && c.risco !== 'nenhum' ? ' · risco ' + c.risco : '') + '\n\n' + (c.resumo || '') +
        ((c.dores || []).length ? '\n\n*Principais dores:* ' + c.dores.slice(0, 3).map(x => x.tema).join('; ') : '') +
        ((c.perguntas_sessao || []).length ? '\n\n*Para a sessão:* ' + c.perguntas_sessao[0] : '') +
        '\n\nLeitura completa no painel TRILUMEN, na ficha do paciente (aba Leitura semanal).\n_Sinais e hipóteses para apoio: o diagnóstico é do terapeuta._';
      try { const ok = (await sendWhatsApp(t.phone, msg)).sent; await setWeeklyWhatsapp(id, ok); } catch (_) {}
    }
    return { id, conteudo: c };
  } catch (e) { console.error('leitura semanal:', e.message); return null; }
  finally { gerandoLeitura.delete(uid); }
}
app.get('/api/admin/weekly', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    res.json({ leituras: (await listWeeklyReadings(Number(req.query.id))).map(l => ({ ...l, quando: quandoSP(l.criado_em),
      de: l.periodo_inicio ? quandoSP(l.periodo_inicio) : null, ate: l.periodo_fim ? quandoSP(l.periodo_fim) : null })) });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// leituras antigas (antes das tarefas): completa tarefas + direcionamento a partir da própria leitura
async function completarDirecionamento(uid, l) {
  const c = l.conteudo || {};
  if (Array.isArray(c.tarefas_semana) && c.tarefas_semana.length && c.direcionamento) return c;
  if (!process.env.ANTHROPIC_API_KEY) return c;
  const [nome, pront] = await Promise.all([nomeCadastro(uid), getProntuario(uid).catch(() => null)]);
  const sys = [{ type: 'text', text: `Você é supervisor clínico do Método Lúmen (Corpo, Alma e Espírito, base bíblica NVI). A partir da LEITURA SEMANAL de ${nome}, indique TAREFAS para o paciente na semana e o DIRECIONAMENTO da próxima sessão para o terapeuta. Nunca nomeie transtornos. Seja concreto.
Responda SOMENTE um JSON: {"tarefas_semana":[{"titulo":"tarefa curta","area":"corpo|alma|espirito","como":"o passo concreto, simples e possível","frequencia":"quando/quantas vezes","por_que":"ligação com o que ela trouxe"}],"direcionamento":{"foco_sessao":"o tema central da próxima sessão","objetivo":"o que a sessão deve alcançar","passos":["3 a 5 passos do roteiro da sessão, em ordem"],"evitar":["o que evitar nesta fase"],"proximas_semanas":"rumo do processo nas próximas 2-4 semanas"}}
TAREFAS: 3 a 5, práticas, pequenas e ligadas às dores dela; em risco alto, a primeira é de segurança.` }];
  if (KNOWLEDGE) sys.push({ type: 'text', text: 'BASE DE ESTUDO DO MÉTODO LÚMEN:\n' + KNOWLEDGE, cache_control: { type: 'ephemeral' } });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.ANALISE_MODEL || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5', max_tokens: 2500, system: sys,
      messages: [{ role: 'user', content: 'LEITURA SEMANAL:\n' + JSON.stringify(c).slice(0, 12000) + (pront && pront.prontuario ? '\n\nPRONTUÁRIO EVOLUTIVO:\n' + String(pront.prontuario).slice(0, 2500) : '') }] })
  });
  const resp = await r.json();
  const m = (resp.content || []).filter(b => b.type === 'text').map(b => b.text).join('').match(/\{[\s\S]*\}/);
  if (!m) return c;
  const x = JSON.parse(m[0]);
  const novo = { ...c, tarefas_semana: x.tarefas_semana || [], direcionamento: x.direcionamento || {} };
  await setWeeklyContent(l.id, novo);
  return novo;
}
const MOTIVO_LEITURA = { semanal: 'semanal de domingo', vespera_sessao: 'véspera da sessão', manual: 'gerada pelo terapeuta' };
app.get('/api/admin/weekly/pdf', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const uid = Number(req.query.id);
    const l = await getWeeklyReading(uid, Number(req.query.leitura));
    if (!l) return res.status(404).json({ error: 'leitura não encontrada' });
    const c = await completarDirecionamento(uid, l).catch(e => { console.error('direcionamento:', e.message); return l.conteudo || {}; });
    const [nome, t] = await Promise.all([nomeCadastro(uid), terapeutaContato(uid).catch(() => null)]);
    const dia = d => d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
    const pdf = await buildLeituraPdf({ paciente: nome, terapeuta: t && t.name, clinica: t && t.clinica,
      periodo: dia(l.periodo_inicio) + ' a ' + dia(l.periodo_fim), gerada: quandoSP(l.criado_em), motivo: MOTIVO_LEITURA[l.motivo] || l.motivo, c });
    const arq = 'leitura-semanal-' + String(nome || 'paciente').normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase() + '-' + dia(l.criado_em).replace(/\//g, '-') + '.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + arq + '"');
    res.send(pdf);
  } catch (e) { console.error('leitura pdf:', e); res.status(400).json({ error: String(e.message || e) }); }
});
app.post('/api/admin/weekly/gerar', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const r = await gerarLeituraSemanal(Number(req.query.id), 'manual');
    if (!r) return res.status(400).json({ error: 'Não há atividade do paciente no app nos últimos 7 dias para montar a leitura.' });
    res.json({ ok: true, id: r.id });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
// agenda: domingo 19h–23h (semanal) e todo dia 18h–22h (véspera de sessão agendada)
async function rodarLeiturasSemanais() {
  if (!dbReady || !process.env.ANTHROPIC_API_KEY) return;
  try {
    const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
    if (hora >= 18 && hora < 22) for (const uid of await pacientesComSessaoAmanha()) await gerarLeituraSemanal(uid, 'vespera_sessao');
    if (diaSemanaSP() === 0 && hora >= 19 && hora < 23) for (const uid of await pacientesParaLeituraSemanal()) await gerarLeituraSemanal(uid, 'semanal');
  } catch (e) { console.error('leituras semanais:', e.message); }
}
setInterval(rodarLeiturasSemanais, 30 * 60 * 1000);
setTimeout(rodarLeiturasSemanais, 90 * 1000);

// ---- contatos ----
app.get('/api/me/emergency', requireAuth, async (req, res) => {
  try { const c = await emergencyContact(req.user.uid); res.json({ nome: c?.emergency_name || '', telefone: c?.emergency_phone || '' }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/me/emergency', requireAuth, async (req, res) => {
  try { const b = req.body || {}; res.json(await setEmergencyContact(req.user.uid, { nome: b.nome, telefone: b.telefone })); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/mentor/whatsapp', requireAdmin, async (req, res) => {
  if (!req.mentorUid) return res.json({ phone: null });
  try { res.json({ phone: await getTelefoneMentor(req.mentorUid) }); } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.post('/api/mentor/whatsapp', requireAdmin, async (req, res) => {
  if (!req.mentorUid) return res.status(400).json({ error: 'Apenas para a conta do terapeuta.' });
  try { res.json(await setTelefoneMentor(req.mentorUid, (req.body || {}).phone)); } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// =========================================================
//  RELATÓRIO DO MEU DIA — o paciente relata; a IA faz uma PRÉ-ANÁLISE
//  terapêutica (base do Método + Bíblia) e envia ao terapeuta.
// =========================================================
app.post('/api/me/day-report', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const r = await saveDayReport(uid, (req.body || {}).texto);
    res.json({ ok: true, id: r.id, criado_em: r.criado_em, quando: quandoSP(r.criado_em) });
    analisarRelatorioDia(r.id, uid, String((req.body || {}).texto || '').trim(), r.criado_em)
      .catch(e => console.error('relatório do dia:', e.message));
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});
app.get('/api/me/day-reports', requireAuth, async (req, res) => {
  try { res.json({ relatorios: (await myDayReports(req.user.uid)).map(r => ({ ...r, quando: quandoSP(r.criado_em) })) }); }
  catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/evidencias', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const id = Number(req.query.id);
    const [falas, mapa, pront] = await Promise.all([falasAnalisadas(id, 80), getMapa(id).catch(() => null), getProntuario(id).catch(() => null)]);
    const porPergunta = Object.fromEntries(MAPA.map(q => [q.pergunta, q]));
    const respostas = ((mapa && mapa.mapa) || []).map(r => {
      const q = porPergunta[r.pergunta];
      const op = q && q.opcoes[r.idx];
      return { tema: r.tema, pergunta: r.pergunta, resposta: r.resposta, sinal: r.sinal, risco: !!(op && op.risco) };
    });
    res.json({ prontuario: pront && pront.prontuario ? { texto: pront.prontuario, atualizado: pront.updated_at ? quandoSP(pront.updated_at) : null } : null,
      falas: falas.map(f => ({ id: f.id, texto: f.content, analise: f.analise, quando: quandoSP(f.created_at) })),
      mapa: { respondido_em: mapa && mapa.mapa_em ? quandoSP(mapa.mapa_em) : null, risco: !!(mapa && mapa.mapa_risco), respostas } });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/day-reports', requireAdmin, soMentor, async (req, res) => {
  try {
    if (!(await guardPaciente(req, res))) return;
    const id = Number(req.query.id);
    const [relatorios, classif, alertas] = await Promise.all([dayReportsForTherapist(id), getClassificacao(id), listAlertas(id)]);
    res.json({ relatorios: relatorios.map(r => ({ ...r, quando: quandoSP(r.criado_em) })), classificacao: classif, alertas });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

async function analisarRelatorioDia(id, uid, texto, criadoEm) {
  const [nome, pront, retrato, bussola, anteriores, t, plano] = await Promise.all([
    nomeCadastro(uid), getProntuario(uid).catch(() => null), retratoPaciente(uid).catch(() => null),
    getMapaBussola(uid).catch(() => null), myDayReports(uid, 4).catch(() => []), terapeutaContato(uid).catch(() => null),
    planoDiasDificeisTexto(uid).catch(() => '')
  ]);
  const primeiro = (nome || 'paciente').split(' ')[0];
  let analise = null;
  if (process.env.ANTHROPIC_API_KEY) {
    const ctx = `PACIENTE: ${nome}\nRELATÓRIO DO DIA (${quandoSP(criadoEm)}), nas palavras dela:\n"""${texto.slice(0, 6000)}"""` +
      (anteriores.length > 1 ? `\n\nRELATÓRIOS ANTERIORES (mais recentes primeiro):\n` + anteriores.filter(r => r.id !== id).slice(0, 3).map(r => `- ${quandoSP(r.criado_em)}: ${String(r.texto).slice(0, 500)}`).join('\n') : '') +
      (pront?.prontuario ? `\n\nPRONTUÁRIO EVOLUTIVO:\n${String(pront.prontuario).slice(0, 3000)}` : '') +
      (retrato ? `\n\nSINAIS DO APP:\n${retrato}` : '') +
      (bussola ? `\n\nMAPA INICIAL:\n${String(bussola).slice(0, 1200)}` : '') +
      (plano ? `\n\nPLANO PARA DIAS DIFÍCEIS (se o relato bater com os SINAIS definidos, aponte isso em pontos_atencao e considere subir a gravidade):\n${plano}` : '');
    const sys = [
      { type: 'text', text: `Você é um supervisor clínico do Método Lúmen (inteligência emocional cristocêntrica: Corpo, Alma e Espírito). Você escreve uma PRÉ-ANÁLISE para o TERAPEUTA responsável, a partir do relatório do dia que o paciente escreveu. Use a base de estudo do Método abaixo e a Bíblia (NVI). NUNCA diagnostique transtornos; fale em indicadores, hipóteses e sinais. Seja concreto, direto e útil para a próxima ação do terapeuta.

CLASSIFICAÇÃO (cor do momento):
- verde: estável, avançando, sem sinais de alerta.
- amarelo: sofrimento relevante, padrão repetitivo, precisa de atenção na próxima sessão.
- vermelho: crise, desesperança, risco, ou piora importante — exige contato do terapeuta.
COMPROMETIMENTO (postura mental diante do problema):
- tanto_faz: "não está tão ruim"; acomodação; tanto faz se terá resultado.
- cansei: sofre, descansa e volta ao mesmo problema no dia seguinte, sabendo que ele continua; desgaste sem decisão de mudar.
- insuportavel: não suporta mais a vida que leva; está disposto a enfrentar e mudar.
GRAVIDADE do envio: normal (dia comum) | atencao (fora do padrão, observar) | urgente (risco de vida, risco a terceiros, crise aguda).

Seja enxuto: cada campo de texto com no máximo 4 frases objetivas (a análise vai pelo WhatsApp do terapeuta).
Responda SOMENTE um JSON válido:
{"classificacao":"verde|amarelo|vermelho","comprometimento":"tanto_faz|cansei|insuportavel","gravidade":"normal|atencao|urgente","emocoes":["..."],"resumo":"2-3 frases do que o paciente relatou","analise":"Comece com 'Segue a análise de ${primeiro}:' e explique o que se percebe nas palavras e na linguagem (emoções, padrões, crenças, contradições), ligando ao histórico","direcionamento":"o que o terapeuta deve fazer e como atuar, baseado no histórico e no Método (técnicas, perguntas, tarefa sugerida)","base_metodo":"conceito do Método Lúmen que fundamenta a leitura","base_biblica":"Referência (NVI) — por que se aplica","pontos_atencao":["..."],"motivo_classificacao":"1 frase"}` },
    ];
    if (KNOWLEDGE) sys.push({ type: 'text', text: `BASE DE ESTUDO DO MÉTODO LÚMEN:\n${KNOWLEDGE}`, cache_control: { type: 'ephemeral' } });
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: process.env.ANALISE_MODEL || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5', max_tokens: 3500, system: sys, messages: [{ role: 'user', content: ctx }] })
      });
      const d = await r.json();
      const txt = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
      const m = txt.match(/\{[\s\S]*\}/);
      if (m) analise = JSON.parse(m[0]);
    } catch (e) { console.error('pré-análise:', e.message); }
  }
  const grav = analise && ['normal', 'atencao', 'urgente'].includes(analise.gravidade) ? analise.gravidade : 'normal';
  if (analise) await setClassificacao(uid, { classificacao: analise.classificacao, comprometimento: analise.comprometimento, motivo: analise.motivo_classificacao }).catch(() => {});

  // envio ao terapeuta pelo WhatsApp (o relatório completo também fica no painel)
  let enviado = false;
  if (t && t.phone) {
    const cab = grav === 'urgente' ? '🚨 *RELATÓRIO DO DIA — URGENTE*' : grav === 'atencao' ? '⚠️ *Relatório do dia — atenção*' : '📋 *Relatório do dia*';
    const msg = `${cab}\n*${nome || 'Paciente'}* · ${quandoSP(criadoEm)}\n` +
      (analise ? `${COR_EMOJI[analise.classificacao] || ''}${analise.comprometimento ? ' · ' + (COMPROM_TXT[analise.comprometimento] || '') : ''}\n` : '') +
      `\n📝 *O que ela escreveu:*\n${analise?.resumo || texto.slice(0, 700)}\n` +
      (analise ? `\n🔎 *Pré-análise:*\n${analise.analise || ''}\n\n🧭 *Direcionamento:*\n${analise.direcionamento || ''}\n` +
        (analise.base_metodo ? `\n📘 *Base do Método:* ${analise.base_metodo}` : '') +
        (analise.base_biblica ? `\n📖 *Base bíblica:* ${analise.base_biblica}` : '') +
        (Array.isArray(analise.pontos_atencao) && analise.pontos_atencao.length ? `\n\n⚠️ *Atenção:* ${analise.pontos_atencao.join('; ')}` : '') : '') +
      `\n\n_Pré-análise gerada por IA para apoio ao terapeuta — não é diagnóstico. Texto completo no painel TRILUMEN._`;
    try { enviado = !!(await sendWhatsApp(t.phone, msg)).sent; } catch (_) {}
  }
  await setDayReportAnalysis(id, analise, grav, enviado);
  if (grav === 'urgente') await salvarAlerta(uid, { origem: 'relatorio_dia', gravidade: 'urgente', motivo: analise?.motivo_classificacao || 'Relatório do dia com sinais graves.', trecho: texto.slice(0, 300), whatsTerapeuta: enviado }).catch(() => {});
}

// ---------------------------------------------------------
//  E-mail — relatórios
// ---------------------------------------------------------
function mailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

function formatReport(b) {
  const linhas = (b.alerts && b.alerts.length)
    ? b.alerts.map(a => `   • ${a.time} — ${a.type === 'outros' ? 'RISCO A TERCEIROS' : 'risco à própria vida'} (${a.phone || '-'})`).join('\n')
    : '   • nenhum';
  const statusMap = { verde: 'VERDE · Solucionado', amarelo: 'AMARELO · Atenção especial', vermelho: 'VERMELHO · Não solucionado', andamento: 'Em andamento' };
  return (
`RELATÓRIO DE ATENDIMENTO — LÚMEN
"A luz só atravessa o que está alinhado."
──────────────────────────────

Pessoa: ${b.name || 'não informado'}
Data: ${b.date || new Date().toLocaleString('pt-BR')}
Duração: ~${b.duration || '?'} min
${b.encerradoNoMeio ? 'Obs.: atendimento ENCERRADO NO MEIO pela pessoa.\n' : ''}
STATUS: ${statusMap[b.status] || b.status || '-'}

Estado emocional predominante: ${b.emotion || '-'}
Nível de risco: ${b.risk || '-'}
Padrão observado: ${b.pattern || '-'}
Interações: ${b.msgCount != null ? b.msgCount : '-'}

Alertas de emergência disparados:
${linhas}

Leitura:
${b.reading || '-'}

──────────────────────────────
Método Lúmen™ · relatório gerado automaticamente`);
}

async function handleReport(body, res) {
  const t = mailer();
  const to = body.email || process.env.REPORT_EMAIL_TO;
  const status = (body.status || '').toUpperCase();
  const aviso = body.encerradoNoMeio ? '⚠ SAIU NO MEIO — ' : '';
  const subject = `${aviso}Relatório Lúmen — ${body.name || 'atendimento'} — ${status || 'atendimento'}`;
  const text = body.text || formatReport(body);
  if (!t) { console.log('[E-mail não configurado] Relatório para', to, '\n', text); if (res) res.json({ sent: false, note: 'SMTP não configurado' }); return; }
  await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
  if (res) res.json({ sent: true, to });
}


app.get('/api/health', (req, res) => res.json({
  ok: true,
  ia: !!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_API_KEY.startsWith('coloque'),
  whatsapp: (process.env.WHATSAPP_PROVIDER || 'none'),
  email: !!process.env.SMTP_HOST
}));

// ---------------------------------------------------------
//  LEMBRETES DE BEM-ESTAR — notificações automáticas do dia
//  Cada tipo sai no máximo 1x por dia, na janela certa (hora de Brasília).
// ---------------------------------------------------------
const LEMBRETES = [
  // check-in do dia: sai às 19h para TODOS (fecha o dia com a reflexão de bem-estar)
  { kind: 'checkin',  deHora: 19, ateHora: 21, soSemCheckin: false,
    title: '🌙 Seu check-in de hoje', body: 'como foi o seu dia? Reserve 1 minuto para o seu check-in de bem-estar. A consciência é o primeiro alinhamento.' },
  { kind: 'gratidao', deHora: 15, ateHora: 17, soSemCheckin: false,
    title: '✨ Gratidão', body: 'Já praticou a gratidão hoje? Lembre de uma coisa boa do seu dia e agradeça a Deus por ela.' },
  { kind: 'corpo',    deHora: 18, ateHora: 20, soSemCheckin: false,
    title: '🫀 O templo importa', body: 'E o corpo hoje — caminhou, se movimentou, bebeu água? Cuidar do templo também é adoração.' },
  { kind: 'oracao',   deHora: 20, ateHora: 22, soSemCheckin: false,
    title: '🕊️ Momento com Deus', body: 'Antes do dia terminar: já teve seu momento com o Pai hoje? Alguns minutos em oração realinham tudo.' }
];

async function enviarPerguntasDoDia() {
  for (const p of await usersForReminders()) {
    try {
      if (await reminderSent(p.id, 'pergunta')) continue;
      if (!(await orgAtiva(await patientOrg(p.id)))) continue;
      const nomeCad = await nomeCadastro(p.id, p.name);
      const q = await perguntaDoDia(p.id, nomeCad);
      if (!q || q.respondida_em) continue;
      const n = await sendPushToUser(p.id, { title: '💬 A Lúmen quer te perguntar', body: q.pergunta, tag: 'pergunta', url: '/' });
      if (n > 0) await markReminderSent(p.id, 'pergunta');
    } catch (e) { console.error('pergunta do dia push:', e.message); }
  }
}
async function enviarToquesManha() {
  const pacientes = await usersForReminders();
  for (const p of pacientes) {
    try {
      if (await reminderSent(p.id, 'toque')) continue;
      if (!(await orgAtiva(await patientOrg(p.id)))) continue;          // clínica pausada: não envia
      const nomeCad = await nomeCadastro(p.id, p.name);
      const texto = await gerarToqueDoDia(p.id, nomeCad);
      if (!texto) continue;
      const nome = nomeCad.split(' ')[0];
      const enviados = await sendPushToUser(p.id, { title: '🌿 ' + (nome ? nome + ', um toque pra hoje' : 'Um toque pra hoje'), body: texto, tag: 'toque', url: '/' });
      if (enviados > 0) await markReminderSent(p.id, 'toque');
    } catch (e) { console.error('toque manhã:', e.message); }
  }
}
async function rodarLembretes() {
  if (!PUSH_ON || !dbReady || String(process.env.REMINDERS || 'on') !== 'on') return;
  try {
    const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
    // TOQUE DA MANHÃ (9h–11h): mensagem personalizada ligada ao plano, tarefas, metas e conversas de cada paciente
    if (hora >= 9 && hora < 11) await enviarToquesManha();
    if (hora >= 12 && hora < 14) await enviarPerguntasDoDia();
    const ativos = LEMBRETES.filter(l => hora >= l.deHora && hora < l.ateHora);
    if (!ativos.length) return;
    const pacientes = await usersForReminders();
    for (const p of pacientes) {
      for (const l of ativos) {
        if (l.soSemCheckin && p.checkin_hoje) continue;
        if (await reminderSent(p.id, l.kind)) continue;
        const nome = String(p.name || '').split(' ')[0];
        const enviados = await sendPushToUser(p.id, { title: l.title, body: (nome ? nome + ', ' : '') + l.body.charAt(0).toLowerCase() + l.body.slice(1), tag: l.kind, url: '/' });
        if (enviados > 0) await markReminderSent(p.id, l.kind);
      }
    }
  } catch (e) { console.error('lembretes:', e.message); }
}
setInterval(rodarLembretes, 10 * 60 * 1000); // verifica a cada 10 minutos
setTimeout(rodarLembretes, 20 * 1000);       // e uma vez logo após subir

// ---------------------------------------------------------
//  APRENDIZADO COLETIVO (anônimo) — a IA aprende com todas as jornadas
//  sem nunca cruzar dados identificáveis de uma pessoa no diálogo de outra.
//  Roda 1x/dia (regenera se >20h). Guardado em memória p/ injetar no prompt.
// ---------------------------------------------------------
let COLETIVO = '';
const COLETIVO_ON = String(process.env.COLETIVO || 'on') === 'on';
let atualizandoColetivo = false;

async function updateColetivo() {
  if (!COLETIVO_ON || !dbReady || !process.env.ANTHROPIC_API_KEY || atualizandoColetivo) return;
  const atual = await getCollectiveWisdom().catch(() => null);
  if (atual?.updated_at && (Date.now() - new Date(atual.updated_at).getTime()) < 20 * 3600 * 1000) {
    COLETIVO = atual.texto || ''; return; // ainda fresco
  }
  atualizandoColetivo = true;
  try {
    const [emocoes, vitorias, cura] = await Promise.all([
      emotionsPredominant(60), anonVictories(120), healingAggregate(90)
    ]);
    const amostras = vitorias.length;
    if (amostras < 8) { COLETIVO = atual?.texto || ''; return; } // pouca base ainda
    const material =
      `EMOÇÕES MAIS FREQUENTES (anônimo): ${emocoes.map(e => `${e.emocao} (${e.n})`).join(', ')}\n` +
      `JORNADAS QUE CAMINHARAM PARA A PAZ: ${cura?.melhoraram || 0} de ${cura?.jornadas || 0}\n` +
      `VITÓRIAS E GRATIDÕES RELATADAS (anônimas, embaralhadas):\n- ${vitorias.join('\n- ')}`;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PRONTUARIO_MODEL || 'claude-haiku-4-5-20251001',
        max_tokens: 700,
        system: `Você destila a SABEDORIA COLETIVA do Método Lúmen a partir de vitórias e padrões ANÔNIMOS de muitas pessoas. Produza um texto curto (máx ~350 palavras) que capture, de forma TEMÁTICA e GERAL, o que tende a ajudar as pessoas a curar e avançar — como intuição pastoral, nunca como dado de indivíduo. Regras absolutas: NUNCA cite nomes, iniciais, cidades ou qualquer identificador; NUNCA conte a história de uma pessoa específica; fale sempre em padrões ("muitas pessoas encontram alívio quando...", "costuma ajudar..."). Seções: O QUE TENDE A CURAR (práticas/movimentos recorrentes nas vitórias) · CAMINHOS DE AVANÇO (o que precede a paz) · SEMENTES DE GRATIDÃO (temas comuns de gratidão). Escreva no espírito cristocêntrico do Método.`,
        messages: [{ role: 'user', content: material }]
      })
    });
    const data = await r.json();
    const texto = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (texto) { await setCollectiveWisdom(texto, amostras); COLETIVO = texto; console.log(`  Sabedoria coletiva atualizada (${amostras} vitórias anônimas).`); }
  } catch (e) { console.error('coletivo:', e.message); }
  finally { atualizandoColetivo = false; }
}
setInterval(updateColetivo, 6 * 3600 * 1000);   // reavalia a cada 6h (só regenera se >20h)
setTimeout(updateColetivo, 35 * 1000);          // e uma vez após subir

initDb().then(() => initSocial(dbPool)).then(() => initGestao(dbPool)).then(() => initEdu(dbPool)).then(() => initDescida(dbPool)).catch(e => console.error('  Banco: falha ao iniciar —', e.message));

app.listen(PORT, () => {
  console.log(`\n  LÚMEN no ar em http://localhost:${PORT}`);
  console.log(`  IA: ${process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_API_KEY.startsWith('coloque') ? 'configurada' : 'FALTA a ANTHROPIC_API_KEY'}`);
  console.log(`  Contas: ${dbReady ? 'banco conectado (login exigido)' : 'SEM banco — modo aberto'}`);
  console.log(`  WhatsApp: ${process.env.WHATSAPP_PROVIDER || 'none'} | E-mail: ${process.env.SMTP_HOST ? 'configurado' : 'não configurado'}\n`);
});
