// =========================================================
//  DESCIDA — "Mapa da Psique" em PDF navegável e personalizado
//  Capa → como navegar → O MAPA (desenho clicável das camadas)
//  → retrato → áreas da vida → cada defesa (com constelação das 47)
//  → armadilhas → plano de 4 semanas → as 47 ferramentas.
//  Tudo ligado por links internos e marcadores (sumário do leitor).
// =========================================================
import PDFDocument from 'pdfkit';
import { ORDEM, MEC, CHAVE_MESTRA, CAMADA, NOMES_CAMADA, VERBO, CONSTELACAO, SAIDA, cruzar } from './descida-conteudo.js';

const FUNDO = '#0A1117', FUNDO2 = '#101A22', OURO = '#D8B45A', OURO2 = '#F0D78C', OURO_E = '#8A7136',
  TINTA = '#ECE3CC', SUAVE = '#B9AF98', FRACO = '#7D7563', LINHA = '#2C3A44', VERMELHO = '#D98B78', VERDE = '#9DB89A';
const NIVEL_NOME = { arcaica: 'Defesas arcaicas', imatura: 'Defesas imaturas', neurotica: 'Defesas neuróticas', madura: 'Defesas maduras' };
const NIVEL_SUB = { arcaica: 'as mais primitivas, nascidas nos primeiros anos de vida', imatura: 'aliviam na hora, cobram caro depois', neurotica: 'as clássicas descritas por Freud', madura: 'o destino: formas saudáveis de lidar com a dor' };
const INTENS = ['leve', 'moderada', 'alta'];
const limpa = s => String(s == null ? '' : s).replace(/[✦🔒🔓🗝️🛠️]/g, '').replace(/\s+/g, ' ').trim();

export function gerarMapaPdf({ nome, pontos, data = new Date() }) {
  return new Promise((resolve, reject) => {
    const primeiro = limpa(nome).split(' ')[0] || 'Você';
    const rank = ORDEM.slice().sort((a, b) => (pontos[b] || 0) - (pontos[a] || 0) || ORDEM.indexOf(a) - ORDEM.indexOf(b));
    const cx = cruzar(pontos);
    const doc = new PDFDocument({ size: 'A5', margins: { top: 46, bottom: 52, left: 34, right: 34 }, autoFirstPage: false,
      info: { Title: `Mapa da Psique de ${limpa(nome)}`, Author: 'DESCIDA · TriLumen', Subject: 'Mapa pessoal de mecanismos de defesa' } });
    const partes = []; doc.on('data', b => partes.push(b)); doc.on('end', () => resolve(Buffer.concat(partes))); doc.on('error', reject);
    const W = 419.53, H = 595.28, L = W - 68;
    let comRodape = false;

    // fundo + rodapé com "voltar ao mapa" em toda página
    doc.on('pageAdded', () => {
      doc.save().rect(0, 0, W, H).fill(FUNDO).restore();
      if (!comRodape) return;
      const mb = doc.page.margins.bottom; doc.page.margins.bottom = 0;
      const y0 = doc.y;
      doc.font('Helvetica').fontSize(6.5).fillColor(FRACO)
        .text(`DESCIDA · MAPA DA PSIQUE DE ${limpa(nome).toUpperCase()}`, 34, 22, { width: L - 90, lineBreak: false, characterSpacing: 1 });
      doc.font('Helvetica-Bold').fontSize(7).fillColor(OURO).text('VOLTAR AO MAPA', W - 34 - 80, 22, { width: 80, align: 'right', lineBreak: false, characterSpacing: 1 });
      doc.goTo(W - 34 - 80, 18, 80, 14, 'mapa');
      doc.font('Helvetica').fontSize(6.5).fillColor(FRACO).text('Autoconhecimento inspirado na psicanálise. Não é diagnóstico nem substitui terapia. CVV 188.', 34, H - 30, { width: L, align: 'center', lineBreak: false });
      doc.page.margins.bottom = mb; doc.x = 34; doc.y = Math.max(y0, 46);
    });

    // ---------- helpers de texto ----------
    const titulo = (t, o = {}) => { doc.font('Times-Bold').fontSize(o.tam || 22).fillColor(o.cor || OURO2).text(t, { width: L, align: o.align || 'left', lineGap: 2 }); doc.moveDown(o.depois ?? .4); };
    const rotulo = (t, cor = OURO) => { doc.moveDown(.5); doc.font('Helvetica-Bold').fontSize(7.5).fillColor(cor).text(t.toUpperCase(), { width: L, characterSpacing: 1.6 }); doc.moveDown(.35); };
    const par = (t, o = {}) => { doc.font(o.fonte || 'Helvetica').fontSize(o.tam || 9.6).fillColor(o.cor || TINTA).text(limpa(t), { width: o.w || L, align: o.align || 'left', lineGap: 2.6, indent: o.indent || 0 }); doc.moveDown(o.depois ?? .55); };
    const citacao = t => { doc.font('Times-Italic').fontSize(13.5).fillColor(OURO2).text(limpa(t), { width: L, align: 'center', lineGap: 2 }); doc.moveDown(.7); };
    const marcadores = itens => itens.forEach(t => {
      const y = doc.y + 4; doc.save().circle(39, y, 2.2).lineWidth(.8).stroke(OURO).restore();
      doc.font('Helvetica').fontSize(9.4).fillColor(TINTA).text(limpa(t), 48, doc.y, { width: L - 14, lineGap: 2.4 }); doc.moveDown(.4); doc.x = 34;
    });
    const barra = (x, y, w, v, cor = OURO) => { doc.save().roundedRect(x, y, w, 4, 2).fill(LINHA).roundedRect(x, y, Math.max(4, w * v / 100), 4, 2).fill(cor).restore(); };
    // ================= 1. CAPA =================
    doc.addPage();
    const g = doc.radialGradient(W / 2, 250, 10, W / 2, 250, 260); g.stop(0, '#3A2F12').stop(.35, '#16191A').stop(1, FUNDO);
    doc.save().rect(0, 0, W, H).fill(g).restore();
    [150, 118, 88, 60, 34].forEach((r, i) => doc.save().circle(W / 2, 250, r).lineWidth(.7).strokeOpacity(.25 + i * .14).stroke(OURO).restore());
    doc.save().circle(W / 2, 250, 9).fill('#000').circle(W / 2, 250, 9).lineWidth(1.4).stroke(OURO2).restore();
    doc.font('Helvetica-Bold').fontSize(9).fillColor(OURO).text('D E S C I D A', 34, 70, { width: L, align: 'center', characterSpacing: 3 });
    doc.font('Helvetica').fontSize(7).fillColor(FRACO).text('UM MAPA DO SEU INCONSCIENTE · TRILUMEN', { width: L, align: 'center', characterSpacing: 1.5 });
    doc.font('Times-Bold').fontSize(30).fillColor(OURO2).text('Mapa da Psique', 34, 418, { width: L, align: 'center' });
    doc.font('Times-Italic').fontSize(17).fillColor(TINTA).text(limpa(nome), { width: L, align: 'center' });
    doc.moveDown(.8);
    doc.font('Helvetica').fontSize(8.5).fillColor(SUAVE).text(`Defesa dominante: ${MEC[rank[0]].nome}  ·  ${data.toLocaleDateString('pt-BR')}`, { width: L, align: 'center' });
    doc.page.margins.bottom = 0;
    doc.font('Helvetica-Bold').fontSize(7).fillColor(OURO_E).text('DOCUMENTO PESSOAL E CONFIDENCIAL', 34, H - 60, { width: L, align: 'center', characterSpacing: 2, lineBreak: false });
    doc.page.margins.bottom = 52;
    doc.outline.addItem('Capa');

    // ================= 2. COMO NAVEGAR + SUMÁRIO =================
    comRodape = true;
    doc.addPage(); doc.outline.addItem('Como navegar');
    titulo(`${primeiro}, antes de descer`);
    par('Este não é um texto para ler de uma vez. É um mapa. Ele foi montado a partir das suas respostas e cruzado com os 47 mecanismos de defesa descritos pela psicanálise. Cada parte conversa com as outras.');
    par('Toque em qualquer item dourado para ir direto até ele. Em todas as páginas, "VOLTAR AO MAPA", no alto, traz você de volta ao desenho central. O seu leitor de PDF também mostra o sumário lateral com todos os capítulos.');
    par('Leia devagar. Se algo doer, pare, respire e volte depois. Uma defesa existe porque um dia ela foi necessária.', { fonte: 'Helvetica-Oblique', cor: SUAVE });
    rotulo('Sumário');
    const sumario = [['O seu mapa da psique', 'mapa'], ['O seu retrato', 'retrato'], ['Onde as defesas cobram o preço', 'areas'],
      ...rank.map((k, i) => [`${i + 1}. ${MEC[k].nome} (${pontos[k]}%)`, 'def-' + k]),
      ['As 10 armadilhas da sua mente', 'armadilhas'], ['A chave mestra e o plano de 4 semanas', 'plano'], ['As 47 ferramentas', 'biblioteca']];
    sumario.forEach(([t, d]) => {
      const y = doc.y;
      doc.font('Helvetica').fontSize(10).fillColor(OURO2).text(t, 46, y, { width: L - 24, goTo: d, underline: false });
      doc.save().moveTo(34, y + 5).lineTo(40, y + 5).lineWidth(1).stroke(OURO).restore();
      doc.moveDown(.55); doc.x = 34;
    });

    // ================= 3. O MAPA (desenho clicável) =================
    doc.addPage(); doc.addNamedDestination('mapa'); doc.outline.addItem('O seu mapa da psique');
    titulo('O seu mapa da psique', { align: 'center', depois: .1 });
    par('Do consciente (borda) ao inconsciente (centro). O tamanho de cada círculo mostra a força da defesa. Toque para abrir.', { align: 'center', cor: SUAVE, tam: 8.4 });
    const MX = W / 2, MY = 305, R = [168, 120, 74];
    const gg = doc.radialGradient(MX, MY, 4, MX, MY, R[0]); gg.stop(0, '#000000').stop(.4, '#121A1F').stop(1, '#1B2830');
    doc.save().circle(MX, MY, R[0]).fill(gg).restore();
    R.forEach((r, i) => doc.save().circle(MX, MY, r).lineWidth(.8).dash(i === 0 ? 0.1 : 3, { space: i === 0 ? 0 : 3 }).strokeOpacity(.55).stroke(OURO).undash().restore());
    NOMES_CAMADA.forEach((n, i) => doc.font('Helvetica-Bold').fontSize(6.3).fillColor(OURO_E).text(n.toUpperCase(), MX - 60, MY - R[i] + 5, { width: 120, align: 'center', characterSpacing: 1.4, lineBreak: false }));
    // posições: cada defesa na sua camada, espalhadas em ângulo
    const pos = {}; const porCamada = [[], [], []];
    ORDEM.forEach(k => porCamada[CAMADA[k]].push(k));
    porCamada.forEach((ks, c) => ks.forEach((k, j) => {
      const raio = c === 0 ? (R[0] + R[1]) / 2 : c === 1 ? (R[1] + R[2]) / 2 + 2 : R[2] * .56;
      const ang = [.25, 2.2, -1.57][c] + (j / ks.length) * Math.PI * 2;
      pos[k] = { x: MX + Math.cos(ang) * raio, y: MY + Math.sin(ang) * raio * .96 };
    }));
    // constelação: as armadilhas mais fortes como pontos ligados à defesa de origem
    const orbitas = cx.armadilhas.slice(0, 8);
    orbitas.forEach((f, j) => {
      const dona = rank.find(k => CONSTELACAO[k][f.nome]) || rank[0];
      const p = pos[dona];
      // os mecanismos das 47 ficam na faixa externa, cada um num ângulo, ligados à defesa de origem
      const ang = -Math.PI / 2 + .35 + j * (Math.PI * 2 / orbitas.length), rr = R[1] + 16 + (j % 2) * 22;
      const x = MX + Math.cos(ang) * rr, y = MY + Math.sin(ang) * rr;
      doc.save().moveTo(p.x, p.y).lineTo(x, y).lineWidth(.5).strokeOpacity(.45).stroke(OURO).restore();
      doc.save().circle(x, y, 2.6 + f.int / 40).fillOpacity(.9).fill(VERMELHO).restore();
      doc.font('Helvetica').fontSize(5.6).fillColor(SUAVE).text(f.nome, x - 34, y + 4, { width: 68, align: 'center', lineBreak: false });
      doc.goTo(x - 8, y - 8, 16, 16, 'f-' + f.i);
    });
    rank.forEach((k, i) => {
      const p = pos[k], r = 9 + (pontos[k] || 0) / 100 * 15;
      const cg = doc.radialGradient(p.x, p.y, 1, p.x, p.y, r); cg.stop(0, i === 0 ? OURO2 : '#C9A84F').stop(1, i === 0 ? '#7A5E1A' : '#3E3418');
      doc.save().circle(p.x, p.y, r).fill(cg).restore();
      doc.save().circle(p.x, p.y, r).lineWidth(i === 0 ? 1.6 : .8).stroke(OURO2).restore();
      doc.font('Helvetica-Bold').fontSize(7.4).fillColor(i === 0 ? '#1A1405' : TINTA).text(String(pontos[k]) + '%', p.x - 20, p.y - 3.5, { width: 40, align: 'center', lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(7.6).fillColor(OURO2).text(MEC[k].nome.toUpperCase(), p.x - 45, p.y + r + 3, { width: 90, align: 'center', lineBreak: false, characterSpacing: .6 });
      doc.goTo(p.x - r, p.y - r, r * 2, r * 2 + 14, 'def-' + k);
    });
    doc.x = 34; doc.y = MY + R[0] + 14;
    doc.save().circle(42, doc.y + 4, 5).fill(OURO).restore();
    doc.font('Helvetica').fontSize(7.6).fillColor(SUAVE).text('suas 6 defesas principais', 52, doc.y + 1, { lineBreak: false });
    doc.save().circle(176, doc.y + 4, 3).fill(VERMELHO).restore();
    doc.text('mecanismos das 47 que andam com elas', 184, doc.y, { lineBreak: false });
    doc.x = 34; doc.y += 18;
    par(`A defesa mais forte em você, ${MEC[rank[0]].nome.toLowerCase()}, age na camada do ${NOMES_CAMADA[CAMADA[rank[0]]].toLowerCase()}. Os pontos vermelhos são as armadilhas das 47 que costumam acompanhar o seu perfil.`, { tam: 8.6, cor: SUAVE, align: 'center' });

    // ================= 4. RETRATO =================
    doc.addPage(); doc.addNamedDestination('retrato'); doc.outline.addItem('O seu retrato');
    rotulo('O seu retrato');
    titulo(`${primeiro}, a sua mente aprendeu a ${VERBO[rank[0]]}.`, { tam: 19 });
    par(`Quando isso não basta, ela recorre a ${VERBO[rank[1]]}. E, nos momentos de maior pressão, a ${VERBO[rank[2]]}. Essas três defesas formam o núcleo do seu jeito de se proteger: juntas, respondem por boa parte das suas reações automáticas, das escolhas que você repete e do cansaço que você sente sem saber de onde vem.`);
    par(`As outras três (${rank.slice(3).map(k => MEC[k].nome.toLowerCase()).join(', ')}) aparecem com menos força, mas não estão desligadas. Costumam surgir em situações específicas, quando as defesas principais falham.`);
    citacao(MEC[rank[0]].frase);
    rotulo('O que mais protege você');
    par(MEC[rank[0]].protege);
    rotulo('O preço que você paga', VERMELHO);
    par(MEC[rank[0]].custo);
    rotulo('Onde você está mais exposto(a)');
    cx.areas.slice(0, 3).forEach(a => { par(`${a.nome}: tendência ${INTENS[a.nivel]} (${a.valor}%)`, { fonte: 'Helvetica-Bold', depois: .1, cor: a.nivel === 2 ? VERMELHO : OURO2 }); doc.font('Helvetica').fontSize(8.6).fillColor(OURO).text('ler mais', { goTo: 'area-' + a.id, width: L }); doc.moveDown(.4); });

    // ================= 5. ÁREAS DA VIDA =================
    doc.addPage(); doc.addNamedDestination('areas'); doc.outline.addItem('Onde as defesas cobram o preço');
    titulo('Onde as defesas cobram o preço');
    par('Cada defesa protege de um lado e cobra do outro. Cruzando as suas seis defesas, estas são as áreas da sua vida em que o custo tende a aparecer, da mais exposta para a menos exposta.', { cor: SUAVE });
    cx.areas.forEach(a => {
      if (doc.y > H - 150) doc.addPage();
      doc.addNamedDestination('area-' + a.id);
      const y = doc.y;
      doc.font('Times-Bold').fontSize(13).fillColor(TINTA).text(a.nome, 34, y, { width: L - 90 });
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(a.nivel === 2 ? VERMELHO : a.nivel === 1 ? OURO : VERDE).text(`TENDÊNCIA ${INTENS[a.nivel].toUpperCase()}`, W - 34 - 90, y + 3, { width: 90, align: 'right' });
      doc.y = Math.max(doc.y, y + 16); barra(34, doc.y + 2, L, a.valor, a.nivel === 2 ? VERMELHO : OURO); doc.y += 12; doc.x = 34;
      par(a.texto);
      const ligadas = Object.keys(a.peso).sort((x, z) => (pontos[z] || 0) * a.peso[z] - (pontos[x] || 0) * a.peso[x]).slice(0, 2);
      doc.font('Helvetica').fontSize(8).fillColor(FRACO).text('Defesas envolvidas: ', { continued: true });
      ligadas.forEach((k, i) => doc.fillColor(OURO).text(MEC[k].nome + (i < ligadas.length - 1 ? ', ' : ''), { goTo: 'def-' + k, continued: i < ligadas.length - 1 }));
      doc.moveDown(1);
    });

    // ================= 6. CADA DEFESA =================
    const defOutline = doc.outline.addItem('As suas 6 defesas');
    rank.forEach((k, i) => {
      const m = MEC[k];
      doc.addPage(); doc.addNamedDestination('def-' + k); defOutline.addItem(`${i + 1}. ${m.nome}`);
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(OURO).text(`DEFESA ${i + 1} DE 6  ·  CAMADA: ${NOMES_CAMADA[CAMADA[k]].toUpperCase()}`, { characterSpacing: 1.5 });
      doc.moveDown(.3);
      titulo(m.nome, { tam: 28, depois: .1 });
      barra(34, doc.y + 2, L, pontos[k] || 0); doc.y += 9;
      doc.font('Helvetica').fontSize(8).fillColor(SUAVE).text(`presente em ${pontos[k]}% das suas respostas`); doc.moveDown(.8);
      citacao(m.frase);
      rotulo('O que é'); par(m.oque);
      rotulo('Como aparece na sua vida'); marcadores(m.vida);
      rotulo('De onde vem'); par(m.origem);
      rotulo('Como o seu corpo avisa'); par(m.corpo);
      rotulo('Do que te protege'); par(m.protege);
      rotulo('O preço', VERMELHO); par(m.custo);
      // constelação das 47
      rotulo('A constelação: mecanismos das 47 que andam com ela');
      const consts = Object.entries(CONSTELACAO[k]).map(([n, w]) => ({ n, w, i: cx.idxNome[n] })).sort((a, b) => b.w - a.w);
      consts.forEach(c => {
        if (doc.y > H - 70) doc.addPage();
        const v = Math.round((pontos[k] || 0) * c.w); const y = doc.y;
        doc.font('Helvetica').fontSize(9).fillColor(OURO2).text(c.n, 34, y, { width: 150, goTo: 'f-' + c.i, lineBreak: false });
        barra(190, y + 3, L - 190 + 34 - 34, v, VERMELHO);
        doc.font('Helvetica').fontSize(7.5).fillColor(FRACO).text(v + '%', W - 34 - 30, y, { width: 30, align: 'right', lineBreak: false });
        doc.x = 34; doc.y = y + 15;
      });
      doc.moveDown(.6);
      // chaves
      if (doc.y > H - 200) doc.addPage();
      rotulo('As chaves para romper');
      m.chave.forEach((c, j) => {
        if (doc.y > H - 90) doc.addPage();
        const y = doc.y;
        doc.save().circle(44, y + 7, 8).lineWidth(.9).stroke(OURO).restore();
        doc.font('Times-Bold').fontSize(10).fillColor(OURO2).text(String(j + 1), 36, y + 2, { width: 16, align: 'center', lineBreak: false });
        doc.font('Helvetica').fontSize(9.4).fillColor(TINTA).text(limpa(c), 60, y, { width: L - 26, lineGap: 2.5 });
        doc.x = 34; doc.moveDown(.7);
      });
      rotulo('Para onde ir: as defesas maduras que a substituem', VERDE);
      { let xx = 34; const yy = doc.y; doc.font('Helvetica').fontSize(9.2);
        SAIDA[k].forEach(n => { const w = doc.widthOfString(n); doc.fillColor(VERDE).text(n, xx, yy, { width: w + 2, lineBreak: false, goTo: 'f-' + cx.idxNome[n] }); xx += w + 22; });
        doc.x = 34; doc.y = yy + 14; }
      doc.moveDown(1);
      if (doc.y > H - 120) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(7).fillColor(OURO).text('LEVE ESTA PERGUNTA COM VOCÊ', { width: L, align: 'center', characterSpacing: 1.5 });
      doc.moveDown(.3); citacao(m.pergunta);
    });

    // ================= 7. ARMADILHAS =================
    doc.addPage(); doc.addNamedDestination('armadilhas'); doc.outline.addItem('As 10 armadilhas da sua mente');
    titulo('As 10 armadilhas da sua mente');
    par('Cruzando as suas defesas com os 47 mecanismos, estes são os que têm mais chance de estar agindo em você, além das seis principais. São possibilidades, não sentenças: leia e veja o que se reconhece.', { cor: SUAVE });
    cx.armadilhas.forEach((f, j) => {
      if (doc.y > H - 140) doc.addPage();
      const y = doc.y;
      doc.font('Times-Bold').fontSize(12.5).fillColor(TINTA).text(`${j + 1}. ${f.nome}`, 34, y, { width: L - 70, goTo: 'f-' + f.i });
      doc.font('Helvetica-Bold').fontSize(8).fillColor(f.int >= 60 ? VERMELHO : OURO).text(f.int + '%', W - 34 - 60, y + 2, { width: 60, align: 'right' });
      doc.y = Math.max(doc.y, y + 15); doc.x = 34;
      par(f.sinal, { tam: 9, cor: SUAVE, depois: .2 });
      par('Ferramenta: ' + f.ferramenta, { tam: 9, depois: .8 });
    });

    // ================= 8. CHAVE MESTRA + PLANO =================
    doc.addPage(); doc.addNamedDestination('plano'); doc.outline.addItem('A chave mestra e o plano de 4 semanas');
    rotulo('A chave mestra');
    titulo(CHAVE_MESTRA.titulo, { tam: 18 });
    par(CHAVE_MESTRA.texto);
    CHAVE_MESTRA.passos.forEach((p, j) => par(`${j + 1}. ${p}`, { indent: 0, depois: .3 }));
    doc.addPage();
    rotulo('O seu plano de 4 semanas');
    const [a, b, c] = rank;
    const semanas = [
      ['Semana 1 · Enxergar', `Foque só em ${MEC[a].nome.toLowerCase()}. Use a chave 1 todos os dias e anote cada vez que perceber a defesa ligando.`, a],
      ['Semana 2 · Nomear', `Continue com ${MEC[a].nome.toLowerCase()} (chaves 2 e 3) e comece a observar ${MEC[b].nome.toLowerCase()} com a chave 1.`, b],
      ['Semana 3 · Perguntar', `Trabalhe ${MEC[b].nome.toLowerCase()} (chaves 2 e 3) e observe ${MEC[c].nome.toLowerCase()}. Releia as suas 10 armadilhas e marque as que reconheceu.`, c],
      ['Semana 4 · Escolher', `Escolha uma defesa madura (${SAIDA[a].join(', ').toLowerCase()}) e pratique uma vez por dia. Releia o seu retrato e veja o que mudou.`, null]
    ];
    semanas.forEach(([t, d, k]) => {
      if (doc.y > H - 110) doc.addPage();
      doc.font('Times-Bold').fontSize(12).fillColor(OURO2).text(t); doc.moveDown(.15);
      par(d, { depois: .15 });
      if (k) { doc.font('Helvetica').fontSize(8.2).fillColor(OURO).text('abrir as chaves de ' + MEC[k].nome, { goTo: 'def-' + k }); }
      doc.moveDown(.45);
    });
    par('Se o que surgir pesar demais, não atravesse sozinho(a): procure um profissional. Em sofrimento intenso, CVV 188.', { fonte: 'Helvetica-Oblique', cor: SUAVE, tam: 8.4 });

    // ================= 9. AS 47 FERRAMENTAS =================
    doc.addPage(); doc.addNamedDestination('biblioteca');
    const bibOutline = doc.outline.addItem('As 47 ferramentas');
    titulo('As 47 ferramentas');
    par('Todos os mecanismos de defesa, do mais primitivo ao mais maduro. A barra mostra a intensidade estimada em você, a partir das suas respostas. As defesas maduras não têm barra: elas são o destino.', { cor: SUAVE });
    let nivelAtual = null, grupo = null;
    cx.lista.forEach(f => {
      if (f.nivel !== nivelAtual) {
        nivelAtual = f.nivel;
        if (doc.y > H - 170) doc.addPage();
        doc.moveDown(.4);
        doc.font('Times-Bold').fontSize(15).fillColor(OURO2).text(NIVEL_NOME[f.nivel]);
        doc.font('Helvetica').fontSize(8).fillColor(FRACO).text(NIVEL_SUB[f.nivel]); doc.moveDown(.5);
        grupo = bibOutline.addItem(NIVEL_NOME[f.nivel]);
      }
      if (doc.y > H - 150) doc.addPage();
      doc.addNamedDestination('f-' + f.i); grupo.addItem(`${f.i + 1}. ${f.nome}`);
      const y = doc.y;
      doc.save().moveTo(34, y).lineTo(W - 34, y).lineWidth(.4).stroke(LINHA).restore();
      doc.y = y + 7;
      const yNome = doc.y;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(OURO_E).text(String(f.i + 1).padStart(2, '0'), 34, yNome + 2, { width: 18, lineBreak: false });
      doc.y = yNome;
      doc.font('Times-Bold').fontSize(12).fillColor(f.nucleo ? OURO2 : TINTA).text(f.nome + (f.nucleo ? '  (uma das suas 6)' : ''), 54, yNome, { width: L - 110 });
      const yTexto = doc.y;
      if (f.int != null) { barra(W - 34 - 70, y + 12, 44, f.int, f.int >= 60 ? VERMELHO : OURO); doc.font('Helvetica').fontSize(7).fillColor(FRACO).text(f.int + '%', W - 34 - 22, y + 9, { width: 22, align: 'right', lineBreak: false }); }
      doc.x = 54; doc.y = yTexto; doc.moveDown(.25);
      doc.font('Helvetica').fontSize(8.8).fillColor(TINTA).text(limpa(f.oque), 54, doc.y, { width: L - 20, lineGap: 2 }); doc.moveDown(.25);
      doc.font('Helvetica-Oblique').fontSize(8.6).fillColor(SUAVE).text('Como aparece: ' + limpa(f.sinal), 54, doc.y, { width: L - 20, lineGap: 2 }); doc.moveDown(.25);
      doc.font('Helvetica').fontSize(8.8).fillColor(f.nivel === 'madura' ? VERDE : OURO2).text('Ferramenta: ' + limpa(f.ferramenta), 54, doc.y, { width: L - 20, lineGap: 2 });
      doc.x = 34; doc.moveDown(.9);
    });

    // ================= fecho =================
    doc.addPage(); doc.outline.addItem('Uma última palavra');
    doc.y = 150;
    titulo('Uma última palavra', { align: 'center' });
    par(`${primeiro}, as suas defesas não são defeitos. Cada uma delas foi, um dia, a melhor forma que você encontrou para sobreviver ao que sentia. O que este mapa propõe não é destruí-las, mas conhecê-las tão bem que elas deixem de decidir por você.`, { align: 'center' });
    citacao('"Onde estava o isso, ali deverá advir o eu."');
    doc.font('Helvetica').fontSize(8).fillColor(FRACO).text('Sigmund Freud', { width: L, align: 'center' });
    doc.moveDown(2);
    doc.font('Helvetica').fontSize(8.6).fillColor(OURO).text('Voltar ao mapa', { width: L, align: 'center', goTo: 'mapa' });

    doc.end();
  });
}
