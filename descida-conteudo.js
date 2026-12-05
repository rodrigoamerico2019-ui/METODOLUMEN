// =========================================================
//  DESCIDA — conteúdo (fica só no servidor)
//  MEC: os 6 mecanismos do teste (parte grátis + chaves pagas)
//  FERRAMENTAS: os 47 mecanismos de defesa, cada um com uma ferramenta
//  Linguagem de autoconhecimento: sem diagnóstico, sem promessa de cura.
// =========================================================

export const ORDEM = ['recalque', 'projecao', 'racionalizacao', 'formacao', 'deslocamento', 'cisao'];

export const MEC = {
  recalque: {
    nome: 'Recalque',
    frase: '"O que você empurrou para o porão não morreu. Só aprendeu a falar mais baixo."',
    oque: 'Para Freud, o recalque é a pedra angular de todas as defesas: a mente afasta da consciência aquilo que seria doloroso demais sentir ou lembrar. Não é esquecer de propósito. É um esquecimento que acontece sozinho, para te poupar. Só que o conteúdo recalcado continua vivo, e volta disfarçado: no corpo, nos sonhos, nos lapsos e na ansiedade sem motivo aparente.',
    vida: ['Você lembra pouco de certas fases da vida, sobretudo da infância.', 'Diz "estou bem" com sinceridade, e mesmo assim o corpo cansa, aperta, adoece.', 'Certos assuntos te dão um branco, ou você muda de assunto sem perceber.'],
    protege: 'Te protege de sentir de uma vez algo que, na época, você não tinha recursos para suportar.',
    custo: 'O que não é lembrado tende a ser repetido. A energia que você gasta mantendo a porta fechada é a energia que falta para viver.',
    pergunta: 'Qual lembrança da sua vida você sempre conta rápido demais?'
  },
  projecao: {
    nome: 'Projeção',
    frase: '"Aquilo que mais te incomoda nos outros pode ser o endereço de algo que mora em você."',
    oque: 'Na projeção, a mente pega um sentimento, desejo ou traço que é seu e que você não suporta reconhecer, e o coloca do lado de fora, numa outra pessoa. Assim o perigo deixa de estar dentro e passa a estar "lá fora", onde parece mais fácil de combater. Freud a via nos ciúmes, na desconfiança e em muitas das nossas antipatias.',
    vida: ['Você sente com frequência que estão te julgando, te passando para trás ou contra você.', 'Certas pessoas te irritam de um jeito desproporcional, sem que você saiba explicar por quê.', 'É mais fácil enxergar a raiva, a inveja ou o egoísmo dos outros do que os seus.'],
    protege: 'Te protege da culpa e da vergonha de reconhecer em si algo que você aprendeu que era errado ou feio.',
    custo: 'Os relacionamentos viram campo de batalha, e você luta contra pedaços de você mesmo, só que no rosto dos outros.',
    pergunta: 'O que exatamente você não suporta naquela pessoa e já se pegou fazendo?'
  },
  racionalizacao: {
    nome: 'Racionalização',
    frase: '"Você tem uma explicação para tudo. Menos para o vazio que fica depois dela."',
    oque: 'A racionalização é a defesa dos inteligentes: diante de uma frustração, de um desejo ou de uma dor, a mente constrói rapidamente uma explicação lógica, aceitável e quase sempre convincente. Ela não é mentira. É uma verdade parcial que serve para não sentir a verdade inteira. Ernest Jones, discípulo de Freud, deu nome a esse mecanismo.',
    vida: ['Quando perde algo, logo conclui que "no fundo, nem queria tanto".', 'Fala das próprias feridas com clareza, mas sem emoção, como se fosse a história de outra pessoa.', 'Pessoas próximas dizem que você "pensa demais" e "sente de menos".'],
    protege: 'Te protege da impotência: se tudo tem explicação, nada te pega desprevenido.',
    custo: 'Entender não é o mesmo que elaborar. A dor explicada, mas não sentida, continua mandando nas suas escolhas.',
    pergunta: 'Se você não pudesse explicar, apenas sentir: o que você sentiria agora?'
  },
  formacao: {
    nome: 'Formação Reativa',
    frase: '"Às vezes a gentileza excessiva é uma muralha construída sobre uma raiva que não teve permissão de existir."',
    oque: 'Na formação reativa, a mente transforma um impulso inaceitável no seu oposto exato, e o exagera. A hostilidade vira doçura extrema; o desejo vira moralismo; a dependência vira autossuficiência rígida. Freud percebeu que o exagero é a pista: um sentimento verdadeiro é flexível; o reativo é rígido e cansativo.',
    vida: ['Você é "a pessoa boa" de todos os lugares, e se sente esgotado por isso.', 'Critica com força justamente aquilo que, em segredo, te atrai.', 'Ajuda todo mundo, mas não consegue pedir nada, nem quando precisa.'],
    protege: 'Te protege do medo de ser rejeitado, punido ou de perder o amor se mostrar o que sente de verdade.',
    custo: 'Viver o oposto do que se sente exige vigilância 24 horas. O resultado costuma ser exaustão, ressentimento silencioso e explosões raras e intensas.',
    pergunta: 'O que aconteceria se as pessoas soubessem o que você realmente sente por elas?'
  },
  deslocamento: {
    nome: 'Deslocamento',
    frase: '"Você não está brigando pelo que parece. Está brigando com quem não pôde enfrentar."',
    oque: 'No deslocamento, a emoção é verdadeira, mas o alvo é trocado. A raiva do chefe, do pai ou da vida cai sobre alguém mais seguro: o parceiro, os filhos, o pet, o motorista do lado. Freud mostrou esse mecanismo nos sonhos e nas fobias: a energia sai do lugar perigoso e se fixa num lugar substituto.',
    vida: ['Pequenas coisas te tiram do sério, enquanto as grandes você "engole".', 'Depois de explodir com alguém, percebe que o problema não era com aquela pessoa.', 'As discussões em casa raramente são sobre o assunto que realmente te dói.'],
    protege: 'Te protege do risco de enfrentar quem tem poder sobre você, ou de quem você tem medo de perder.',
    custo: 'Você fere quem está perto e segura, e o conflito verdadeiro nunca é resolvido, então a raiva sempre volta.',
    pergunta: 'Com quem é, de verdade, a briga que você vive repetindo?'
  },
  cisao: {
    nome: 'Cisão',
    frase: '"Ninguém é só bom ou só mau. Mas para uma parte sua, esse meio-termo ainda dá medo."',
    oque: 'Na cisão, a mente divide o mundo, e a si mesma, em polos que não se tocam: tudo bom ou tudo mau, herói ou vilão, incrível ou fracasso. Freud descreveu essa divisão do ego, e Melanie Klein a aprofundou: é uma defesa precoce, de quando ainda não suportávamos que a mesma pessoa que cuida também frustra.',
    vida: ['Você idealiza pessoas e, depois de uma decepção, passa a vê-las como totalmente más.', 'Oscila entre se achar incrível e se sentir um lixo, sem estação intermediária.', 'Os seus relacionamentos costumam ter começos intensos e finais abruptos.'],
    protege: 'Te protege da ambivalência, a dor de amar e odiar a mesma pessoa, ou de ser bom e falho ao mesmo tempo.',
    custo: 'Sem tons de cinza, cada frustração vira catástrofe e cada vínculo fica por um fio.',
    pergunta: 'Quem na sua vida você só consegue ver como herói ou como vilão?'
  }
};

// parte paga: de onde vem, como o corpo avisa e as 3 chaves para romper
const CHAVES = {
  recalque: {
    origem: 'Costuma se formar quando, cedo na vida, sentir certas coisas não era seguro: a tristeza não era acolhida, a raiva era punida, ou o que aconteceu era grande demais para uma criança entender. A mente fez o que podia: guardou no porão.',
    corpo: 'Cansaço sem causa, tensão na nuca e no estômago, brancos de memória, sono pesado demais ou insônia, ansiedade que chega "do nada".',
    chave: [
      'Escreva por 10 minutos sem parar e sem reler, começando com: "O que eu não quero lembrar é…". Não corrija nada. O recalcado não aparece quando você procura; aparece quando você deixa de vigiar.',
      'Durante 7 dias, anote ao acordar qualquer fragmento de sonho e, ao longo do dia, os seus lapsos (a palavra trocada, o nome esquecido). Freud chamou os sonhos de "estrada real para o inconsciente".',
      'Quando o corpo reagir sem motivo, pare e pergunte: "Se esse aperto tivesse uma lembrança, qual seria?". Espere a primeira imagem que vier, sem julgar.'
    ]
  },
  projecao: {
    origem: 'Nasce quando aprendemos que certos sentimentos faziam de nós alguém "mau" ou indigno de amor. Para continuar sendo amada, a criança empurra esse sentimento para fora, e passa a encontrá-lo nos outros.',
    corpo: 'Irritação imediata diante de certas pessoas, sensação de estar sendo vigiado ou julgado, mandíbula travada, vontade de se defender antes de qualquer ataque.',
    chave: [
      'Toda vez que alguém te irritar muito, complete por escrito: "O que eu não suporto nele(a) é…". Depois, com honestidade: "Onde isso já apareceu em mim?".',
      'Por uma semana, troque o "você é" pelo "eu sinto" nas conversas difíceis. A projeção vive do "você"; a elaboração começa no "eu".',
      'Antes de concluir o que o outro pensa de você, pergunte a ele. Conferir a realidade desmonta metade das projeções.'
    ]
  },
  racionalizacao: {
    origem: 'Comum em quem precisou crescer rápido, ou em casas onde emoção era vista como fraqueza. Pensar virou o jeito seguro de existir: quem entende tudo não é pego de surpresa.',
    corpo: 'Mente acelerada à noite, respiração curta e alta, dificuldade de chorar, sensação de estar "fora do corpo" em momentos emocionais.',
    chave: [
      'Quando surgir a explicação, pare e pergunte: "E o que eu sinto, antes de explicar?". Nomeie a emoção em uma palavra só: medo, raiva, tristeza, vergonha.',
      'Coloque a mão no peito por um minuto enquanto fala de algo difícil e observe o que muda. A emoção mora no corpo, não no argumento.',
      'Conte uma dor sua a alguém de confiança sem usar a palavra "porque". Só o que aconteceu e o que você sentiu.'
    ]
  },
  formacao: {
    origem: 'Costuma surgir onde demonstrar raiva, desejo ou necessidade colocava em risco o amor dos pais. Ser "o bonzinho", "o forte" ou "o certinho" virou garantia de pertencer.',
    corpo: 'Sorriso que cansa, ombros pesados, dor de cabeça depois de encontros sociais, explosões raras e desproporcionais que assustam até você.',
    chave: [
      'Diga um "não" pequeno por dia durante 7 dias, sem justificar. Observe que o mundo não acaba e o amor não vai embora.',
      'Ao perceber uma gentileza exagerada, pergunte: "Se eu não precisasse ser bom agora, o que eu sentiria?". A resposta é o sentimento que a defesa esconde.',
      'Escreva uma carta que não será enviada, dizendo tudo o que você realmente sente por alguém. Sem filtro, sem educação. Depois guarde ou rasgue.'
    ]
  },
  deslocamento: {
    origem: 'Aprendido quando enfrentar a pessoa certa era perigoso: um pai bravo, uma mãe frágil, alguém de quem você dependia. A raiva precisou de um alvo mais seguro, e encontrou.',
    corpo: 'Pavio curto no fim do dia, tensão nas mãos e no maxilar, culpa logo depois de explodir, sensação de estar sempre "carregado".',
    chave: [
      'Depois de cada explosão, pergunte: "Com quem era essa raiva, de verdade?". Escreva o nome. Quase nunca é o de quem estava na sua frente.',
      'Crie uma pausa de 90 segundos entre o gatilho e a resposta: respire fundo e, se precisar, saia do ambiente. É o tempo que a onda leva para baixar.',
      'Leve a conversa difícil para a pessoa certa, mesmo que primeiro seja só por escrito, numa carta que você ainda não vai enviar.'
    ]
  },
  cisao: {
    origem: 'Uma das defesas mais precoces: o bebê separa a "mãe boa" da "mãe que frustra" para suportar a frustração. Quando os cuidados foram instáveis, imprevisíveis ou ausentes, essa divisão permanece na vida adulta.',
    corpo: 'Euforia e queda bruscas, sensação de vazio, reações intensas a pequenas decepções, um "clique" interno que desliga o afeto por alguém.',
    chave: [
      'Sobre alguém que te decepcionou, escreva três coisas boas e três difíceis sobre essa pessoa, na mesma folha. A cura da cisão é segurar as duas ao mesmo tempo.',
      'Por uma semana, troque "sempre" e "nunca" por "às vezes", em voz alta e no pensamento.',
      'Antes de romper ou de idealizar alguém, espere 48 horas. A emoção intensa diminui e a pessoa real aparece.'
    ]
  }
};
for (const k of ORDEM) Object.assign(MEC[k], CHAVES[k]);

export const CHAVE_MESTRA = {
  titulo: 'A chave mestra: recordar, repetir, elaborar',
  texto: 'Em 1914 Freud escreveu que aquilo que não conseguimos recordar, nós repetimos, não como lembrança, mas como ação. Por isso você sente que muda e volta sempre ao mesmo ponto. A saída não é lutar contra as suas defesas: é vê-las agindo, nomeá-las e, aos poucos, dar palavras ao que elas guardam. Cada vez que você percebe uma defesa no momento em que ela liga, ela perde um pouco de força. É isso que a psicanálise chama de elaboração.',
  passos: [
    'Perceber: notar o sinal no corpo ou o comportamento automático no instante em que acontece.',
    'Nomear: dizer para si mesmo qual mecanismo está agindo ("isso é deslocamento").',
    'Perguntar: "do que essa defesa está me protegendo agora?".',
    'Escolher: fazer uma coisa diferente, pequena, no lugar da resposta automática.'
  ]
};

// os 47 mecanismos de defesa — cada um com o que é, como aparece e uma ferramenta
// nivel: arcaica (mais primitiva), imatura, neurotica, madura (saudável)
export const FERRAMENTAS = [
  // ---- arcaicas ----
  { nome: 'Negação', nivel: 'arcaica', oque: 'Recusar a realidade de algo que está acontecendo, como se não fosse verdade.', sinal: '"Não é nada", "isso não está acontecendo comigo", diante de fatos evidentes.', ferramenta: 'Escreva o fato em uma frase simples e leia em voz alta três vezes. A realidade nomeada fica mais fácil de encarar do que a realidade evitada.' },
  { nome: 'Recusa (desmentido)', nivel: 'arcaica', oque: 'Saber e não saber ao mesmo tempo: a pessoa reconhece um fato, mas age como se ele não existisse.', sinal: '"Eu sei que bebo demais… mas mesmo assim." Duas verdades que não conversam.', ferramenta: 'Complete: "Eu sei que ___, mas mesmo assim ___". Ler as duas metades juntas costuma quebrar o encanto.' },
  { nome: 'Projeção', nivel: 'arcaica', oque: 'Atribuir a outra pessoa um sentimento ou desejo que é seu.', sinal: 'Certeza de que os outros sentem raiva, inveja ou desprezo por você, sem provas.', ferramenta: 'Pergunte: "Se esse sentimento fosse meu, onde ele estaria?". Depois confira com o outro o que ele realmente pensa.' },
  { nome: 'Cisão', nivel: 'arcaica', oque: 'Dividir pessoas e a si mesmo em totalmente bons ou totalmente maus.', sinal: 'Idealizar e depois desprezar a mesma pessoa; oscilar entre se achar incrível e um fracasso.', ferramenta: 'Liste três qualidades e três limites da pessoa na mesma folha. Treine segurar as duas listas juntas.' },
  { nome: 'Identificação projetiva', nivel: 'arcaica', oque: 'Colocar um sentimento no outro e, sem perceber, levá-lo a sentir e agir daquele jeito.', sinal: 'Você teme ser rejeitado, age com frieza, e acaba de fato sendo rejeitado.', ferramenta: 'Antes de uma conversa importante, pergunte: "Que reação eu estou esperando do outro? Estou provocando isso?".' },
  { nome: 'Idealização', nivel: 'arcaica', oque: 'Atribuir qualidades perfeitas a alguém para se sentir protegido por essa pessoa.', sinal: 'Pessoas, líderes ou parceiros "sem defeito", até a primeira decepção.', ferramenta: 'Escreva um defeito real de quem você admira. Amar alguém de verdade inclui os limites dele.' },
  { nome: 'Desvalorização', nivel: 'arcaica', oque: 'Diminuir o valor de pessoas ou coisas para não sentir a dor de perdê-las ou de não tê-las.', sinal: '"Nem era tão bom assim", "ela não vale nada", depois de uma rejeição.', ferramenta: 'Pergunte: "O que eu perderia se admitisse que isso tinha valor para mim?". Nomeie a perda.' },
  { nome: 'Onipotência', nivel: 'arcaica', oque: 'Sentir-se capaz de tudo, sem limites, para não sentir a própria fragilidade.', sinal: 'Dificuldade de pedir ajuda, de aceitar erros e de admitir cansaço.', ferramenta: 'Peça uma ajuda pequena por dia durante uma semana. A fragilidade admitida é força, não perigo.' },
  { nome: 'Distorção', nivel: 'arcaica', oque: 'Remodelar a realidade para que ela combine com o que se deseja ou se teme.', sinal: 'Lembrar de conversas de um jeito muito diferente de quem estava junto.', ferramenta: 'Depois de um conflito, escreva sua versão e peça a versão da outra pessoa. Compare sem disputar.' },
  // ---- imaturas ----
  { nome: 'Fantasia (devaneio)', nivel: 'imatura', oque: 'Fugir para um mundo imaginário para escapar de conflitos reais.', sinal: 'Horas imaginando conversas, vinganças ou vidas ideais, e pouca ação na vida real.', ferramenta: 'Transforme uma fantasia em um passo concreto e pequeno que possa ser feito hoje.' },
  { nome: 'Regressão', nivel: 'imatura', oque: 'Voltar a comportamentos de fases anteriores da vida diante do estresse.', sinal: 'Birra, dependência, voz infantil, comer ou dormir demais quando as coisas apertam.', ferramenta: 'Pergunte: "Quantos anos eu tenho agora, por dentro?". Depois: "O que um adulto que cuida de mim faria?".' },
  { nome: 'Atuação (acting out)', nivel: 'imatura', oque: 'Transformar em ação impulsiva aquilo que não consegue ser pensado ou dito.', sinal: 'Compras, brigas, sexo, bebida ou rompimentos repentinos depois de uma emoção forte.', ferramenta: 'Regra dos 20 minutos: antes de agir no impulso, escreva o que sente. Se ainda quiser agir depois, decida com calma.' },
  { nome: 'Somatização', nivel: 'imatura', oque: 'A emoção que não encontra palavras se expressa pelo corpo.', sinal: 'Dores, gastrite, enxaqueca e cansaço que pioram em fases de conflito emocional.', ferramenta: 'Quando o corpo doer, pergunte: "O que aconteceu nas últimas 48 horas que eu não falei?". Sempre investigue também com um médico.' },
  { nome: 'Hipocondria', nivel: 'imatura', oque: 'Transformar angústias e queixas emocionais em preocupação constante com doenças.', sinal: 'Busca repetida por exames e sintomas, alívio que dura pouco.', ferramenta: 'Combine com seu médico uma rotina de cuidado. Fora dela, troque a pergunta "o que eu tenho?" por "o que eu sinto?".' },
  { nome: 'Agressão passiva', nivel: 'imatura', oque: 'Expressar raiva de forma indireta: atrasos, esquecimentos, silêncio, ironia.', sinal: '"Esqueci" exatamente o que o outro pediu; o "tudo bem" dito com os dentes.', ferramenta: 'Diga em uma frase direta e respeitosa: "Eu fiquei chateado quando ___". A raiva dita limpa a relação.' },
  { nome: 'Dissociação', nivel: 'imatura', oque: 'Desligar-se de pensamentos, emoções ou do próprio corpo para suportar algo intenso.', sinal: 'Sensação de irrealidade, "apagões", sentir-se fora do corpo ou no automático.', ferramenta: 'Técnica 5-4-3-2-1: cinco coisas que vê, quatro que toca, três que ouve, duas que cheira, uma que saboreia. Se acontece com frequência, procure ajuda profissional.' },
  { nome: 'Retraimento', nivel: 'imatura', oque: 'Afastar-se das pessoas e das situações para não correr o risco de sofrer.', sinal: 'Cancelar encontros, sumir, preferir ficar sozinho sempre que algo incomoda.', ferramenta: 'Faça um contato pequeno por dia: uma mensagem, um áudio, um café. Doses pequenas de vínculo.' },
  { nome: 'Introjeção', nivel: 'imatura', oque: 'Engolir para dentro de si vozes, valores e críticas de outras pessoas, como se fossem seus.', sinal: 'A voz que te critica por dentro tem o tom de alguém da sua história.', ferramenta: 'Quando ouvir a crítica interna, pergunte: "De quem é essa voz?". Depois: "E eu, o que penso sobre isso?".' },
  { nome: 'Identificação com o agressor', nivel: 'imatura', oque: 'Passar a agir como quem te feriu, para não se sentir mais a vítima.', sinal: 'Repetir com filhos ou parceiros exatamente o que você jurou nunca fazer.', ferramenta: 'Escreva a frase que mais te feriu na infância. Toda vez que ela estiver na sua boca, pare e diga outra coisa.' },
  { nome: 'Voltar-se contra si', nivel: 'imatura', oque: 'A agressividade que seria dirigida a outra pessoa se volta contra o próprio eu.', sinal: 'Autocrítica cruel, autossabotagem, culpa constante, "a culpa é sempre minha".', ferramenta: 'Fale consigo como falaria com uma criança que você ama. Se a autoagressão for intensa, procure ajuda hoje (CVV 188).' },
  { nome: 'Compulsão à repetição', nivel: 'imatura', oque: 'Reviver, sem perceber, situações dolorosas do passado, como se buscasse resolvê-las.', sinal: 'O mesmo tipo de parceiro, de chefe, de briga e de final.', ferramenta: 'Desenhe uma linha do tempo com as suas três últimas relações importantes. Circule o que se repete. O padrão visto pode ser interrompido.' },
  { nome: 'Sexualização', nivel: 'imatura', oque: 'Usar o desejo e a sedução para lidar com ansiedade, rejeição ou vazio.', sinal: 'Buscar conquista ou sexo quando se sente sozinho, triste ou sem valor.', ferramenta: 'Antes de buscar o outro, pergunte: "O que eu estou precisando de verdade agora?". Às vezes é colo, não conquista.' },
  { nome: 'Evitação', nivel: 'imatura', oque: 'Fugir de pessoas, lugares, conversas e tarefas que despertam angústia.', sinal: 'Procrastinação, assuntos que você nunca abre, caminhos que sempre desvia.', ferramenta: 'Escolha a menor versão da coisa evitada e faça por cinco minutos. A angústia diminui com a exposição, não com a fuga.' },
  { nome: 'Controle', nivel: 'imatura', oque: 'Tentar dominar pessoas, situações e detalhes para não sentir insegurança.', sinal: 'Dificuldade de delegar, irritação com imprevistos, necessidade de saber tudo.', ferramenta: 'Liste o que está nas suas mãos e o que não está. Entregue uma coisa da segunda lista por dia.' },
  // ---- neuróticas ----
  { nome: 'Recalque', nivel: 'neurotica', oque: 'Afastar da consciência lembranças, desejos e sentimentos dolorosos.', sinal: 'Brancos de memória, ansiedade sem motivo, sonhos que perturbam.', ferramenta: 'Escrita livre de 10 minutos começando com "O que eu não quero lembrar é…", sem reler.' },
  { nome: 'Supressão', nivel: 'neurotica', oque: 'Adiar conscientemente um pensamento ou emoção para outro momento.', sinal: '"Agora não dá para pensar nisso", e o depois nunca chega.', ferramenta: 'Marque na agenda um horário para pensar no assunto adiado. Supressão saudável tem data de volta.' },
  { nome: 'Deslocamento', nivel: 'neurotica', oque: 'Descarregar uma emoção em um alvo mais seguro do que o verdadeiro.', sinal: 'Explodir com quem está perto pelo que outra pessoa fez.', ferramenta: 'Depois de explodir, pergunte: "Com quem era essa raiva, de verdade?". Escreva o nome.' },
  { nome: 'Formação reativa', nivel: 'neurotica', oque: 'Transformar um impulso inaceitável no seu oposto exagerado.', sinal: 'Gentileza excessiva, moralismo rígido, autossuficiência que não pede nada.', ferramenta: 'Pergunte diante do exagero: "Se eu não precisasse ser assim agora, o que eu sentiria?".' },
  { nome: 'Racionalização', nivel: 'neurotica', oque: 'Criar explicações lógicas para não sentir frustração ou culpa.', sinal: '"No fundo eu nem queria", "foi melhor assim", logo depois de uma perda.', ferramenta: 'Antes de explicar, nomeie a emoção em uma palavra só.' },
  { nome: 'Intelectualização', nivel: 'neurotica', oque: 'Pensar e falar sobre as emoções de forma teórica, sem senti-las.', sinal: 'Saber explicar o próprio trauma com termos técnicos, sem nenhuma emoção.', ferramenta: 'Conte um episódio difícil usando só palavras simples, como se falasse com uma criança.' },
  { nome: 'Isolamento do afeto', nivel: 'neurotica', oque: 'Separar a lembrança da emoção que ela carrega: o fato fica, o sentimento some.', sinal: 'Contar algo terrível com voz neutra, "como se fosse com outra pessoa".', ferramenta: 'Ao contar uma lembrança difícil, pare no meio e pergunte: "O que meu corpo sente agora?".' },
  { nome: 'Anulação', nivel: 'neurotica', oque: 'Tentar "desfazer" um pensamento ou ato com outro ato, quase mágico.', sinal: 'Rituais depois de pensamentos ruins, presentes depois de brigas no lugar de conversar.', ferramenta: 'Troque o ritual de compensação por uma frase sincera: "Eu me arrependi de ___".' },
  { nome: 'Conversão', nivel: 'neurotica', oque: 'Um conflito psíquico se transforma em sintoma físico, como Freud descreveu na histeria.', sinal: 'Sintomas no corpo que surgem em momentos de conflito e que exames não explicam.', ferramenta: 'Investigue sempre com um médico. Em paralelo, anote em que situações o sintoma aparece e o que você sentia.' },
  { nome: 'Reversão', nivel: 'neurotica', oque: 'Transformar um sentimento no seu contrário, ou trocar o papel passivo pelo ativo.', sinal: 'Medo que vira coragem forçada; quem foi abandonado passa a abandonar primeiro.', ferramenta: 'Pergunte: "Qual era o sentimento original, antes de eu virá-lo do avesso?".' },
  { nome: 'Identificação', nivel: 'neurotica', oque: 'Assimilar traços de alguém importante para se sentir próximo ou seguro.', sinal: 'Gestos, frases e escolhas de vida que são cópia de pais ou figuras admiradas.', ferramenta: 'Liste três traços seus que vieram de alguém. Escolha conscientemente quais você quer manter.' },
  { nome: 'Moralização', nivel: 'neurotica', oque: 'Transformar conflitos emocionais em questões de certo e errado.', sinal: 'Julgamentos duros sobre o comportamento dos outros, dificuldade de sentir compaixão.', ferramenta: 'Quando julgar alguém, pergunte: "Se eu estivesse na história dele, o que eu sentiria?".' },
  { nome: 'Bloqueio', nivel: 'neurotica', oque: 'Interrupção súbita do pensamento ou da fala diante de algo carregado de emoção.', sinal: 'Branco em provas, entrevistas ou conversas importantes.', ferramenta: 'Quando der o branco, respire e diga: "Me deu um branco". Nomear alivia a pressão e o pensamento volta.' },
  { nome: 'Compensação', nivel: 'neurotica', oque: 'Exagerar em uma área para esconder um sentimento de inferioridade em outra.', sinal: 'Trabalhar, comprar ou se exibir em excesso para não sentir que não é suficiente.', ferramenta: 'Pergunte: "Do que eu estou tentando provar que não sou?". A resposta aponta a ferida.' },
  { nome: 'Ascetismo', nivel: 'neurotica', oque: 'Negar a si mesmo prazeres e necessidades, como descreveu Anna Freud na adolescência.', sinal: 'Culpa ao descansar, ao comer bem, ao sentir prazer.', ferramenta: 'Permita-se um prazer pequeno por dia sem justificativa e observe a culpa que aparece, sem obedecer a ela.' },
  { nome: 'Externalização', nivel: 'neurotica', oque: 'Atribuir aos outros e às circunstâncias a responsabilidade pelo que acontece com você.', sinal: '"Se não fosse ele…", "se as coisas fossem diferentes…".', ferramenta: 'Para cada problema, separe: o que é do outro, o que é da situação e o que é meu. Trabalhe só a sua parte.' },
  // ---- maduras (o destino: defesas saudáveis) ----
  { nome: 'Sublimação', nivel: 'madura', oque: 'Transformar impulsos em criação, trabalho e cuidado, como Freud via na arte e na cultura.', sinal: 'Raiva que vira esporte, dor que vira arte, ferida que vira missão.', ferramenta: 'Escolha um canal para a emoção difícil desta semana: escrever, treinar, desenhar, cantar, servir.' },
  { nome: 'Humor', nivel: 'madura', oque: 'Encontrar leveza na dor, sem negá-la.', sinal: 'Rir de si mesmo com carinho, não com desprezo.', ferramenta: 'Conte uma situação difícil a alguém de confiança e procure, juntos, o lado absurdo dela.' },
  { nome: 'Altruísmo', nivel: 'madura', oque: 'Cuidar dos outros de um jeito que também te faz bem, sem se anular.', sinal: 'Ajudar sem esperar retorno e sem se esgotar.', ferramenta: 'Antes de ajudar, pergunte: "Estou ajudando por amor ou por medo de ser rejeitado?".' },
  { nome: 'Antecipação', nivel: 'madura', oque: 'Preparar-se emocionalmente para algo difícil que está por vir.', sinal: 'Pensar com calma em cenários, sem catastrofizar.', ferramenta: 'Antes de um evento difícil, escreva: o que posso sentir, o que posso fazer, a quem posso pedir apoio.' },
  { nome: 'Afiliação', nivel: 'madura', oque: 'Buscar apoio nas pessoas, sem perder a própria responsabilidade.', sinal: 'Saber pedir colo e conselho na hora certa.', ferramenta: 'Faça a lista de três pessoas seguras para quem você pode ligar num dia ruim.' },
  { nome: 'Autoafirmação', nivel: 'madura', oque: 'Expressar sentimentos e opiniões de forma direta, sem agredir e sem manipular.', sinal: 'Dizer "não", "eu quero" e "isso me feriu" com respeito.', ferramenta: 'Use a fórmula: "Quando ___, eu senti ___, e eu preciso de ___".' },
  { nome: 'Auto-observação', nivel: 'madura', oque: 'Olhar para os próprios pensamentos, emoções e comportamentos com curiosidade.', sinal: 'Perceber "lá vou eu de novo" no meio da repetição.', ferramenta: 'Diário de 5 minutos por noite: o que senti hoje, quando senti, o que fiz com isso.' }
];

// =========================================================
//  MAPA DA PSIQUE (PDF): cruzamento do resultado com as 47
// =========================================================

// em que camada da mente cada defesa age (para o desenho do mapa)
export const CAMADA = { racionalizacao: 0, formacao: 1, deslocamento: 1, recalque: 2, projecao: 2, cisao: 2 };
export const NOMES_CAMADA = ['Consciente', 'Pré-consciente', 'Inconsciente'];

// o "jeito" de cada defesa, para escrever o retrato da pessoa
export const VERBO = {
  recalque: 'guardar no porão aquilo que dói',
  projecao: 'colocar do lado de fora o que é seu',
  racionalizacao: 'explicar para não precisar sentir',
  formacao: 'mostrar o oposto do que sente',
  deslocamento: 'descarregar a emoção no alvo errado',
  cisao: 'dividir tudo entre bom e mau'
};

// quais das 47 costumam andar junto com cada defesa (peso 0 a 1)
export const CONSTELACAO = {
  recalque: { 'Negação': .8, 'Supressão': .6, 'Somatização': .8, 'Conversão': .6, 'Isolamento do afeto': .5, 'Bloqueio': .7, 'Dissociação': .5, 'Compulsão à repetição': .7, 'Evitação': .5 },
  projecao: { 'Identificação projetiva': .8, 'Externalização': .8, 'Desvalorização': .5, 'Moralização': .5, 'Controle': .5, 'Agressão passiva': .4, 'Distorção': .5 },
  racionalizacao: { 'Intelectualização': .9, 'Isolamento do afeto': .8, 'Anulação': .4, 'Recusa (desmentido)': .6, 'Controle': .6, 'Evitação': .5, 'Supressão': .4 },
  formacao: { 'Reversão': .7, 'Ascetismo': .6, 'Moralização': .7, 'Compensação': .6, 'Anulação': .5, 'Voltar-se contra si': .7, 'Introjeção': .6, 'Controle': .4 },
  deslocamento: { 'Atuação (acting out)': .8, 'Agressão passiva': .7, 'Voltar-se contra si': .5, 'Somatização': .5, 'Regressão': .6, 'Sexualização': .4, 'Identificação com o agressor': .5 },
  cisao: { 'Idealização': .9, 'Desvalorização': .9, 'Onipotência': .5, 'Identificação projetiva': .6, 'Atuação (acting out)': .5, 'Compulsão à repetição': .6, 'Distorção': .5, 'Retraimento': .4, 'Fantasia (devaneio)': .4 }
};

// para onde ir: as defesas maduras que substituem cada uma
export const SAIDA = {
  recalque: ['Supressão', 'Antecipação', 'Sublimação'],
  projecao: ['Auto-observação', 'Autoafirmação', 'Humor'],
  racionalizacao: ['Auto-observação', 'Humor', 'Afiliação'],
  formacao: ['Autoafirmação', 'Altruísmo', 'Sublimação'],
  deslocamento: ['Sublimação', 'Autoafirmação', 'Antecipação'],
  cisao: ['Afiliação', 'Humor', 'Auto-observação']
};

// áreas da vida: onde as defesas da pessoa podem estar cobrando o preço
export const AREAS = [
  { id: 'amor', nome: 'Relacionamentos e amor', peso: { cisao: .35, projecao: .3, deslocamento: .2, formacao: .15 },
    txt: ['Seus vínculos tendem a suportar bem as frustrações. Ainda assim, observe se nas relações mais próximas algum padrão antigo se repete.',
          'Nos relacionamentos, suas defesas aparecem com alguma frequência: desconfianças, decepções rápidas ou brigas que não são sobre o assunto real. Vale olhar com atenção para o tipo de pessoa que você escolhe e para o momento em que as coisas costumam se romper.',
          'Esta é provavelmente a área em que você mais paga o preço. Começos intensos, decepções profundas, a sensação de que as pessoas acabam te ferindo ou te abandonando. Não é falta de sorte: é a sua mente repetindo, no amor, uma cena que ainda não foi elaborada.'] },
  { id: 'raiva', nome: 'Raiva e conflitos', peso: { deslocamento: .4, projecao: .25, formacao: .2, cisao: .15 },
    txt: ['Você tende a lidar com os conflitos sem grandes explosões. Observe apenas se a raiva não está sendo guardada em silêncio.',
          'A raiva aparece de forma indireta: em quem não tem culpa, no momento errado ou disfarçada de outra coisa. O conflito verdadeiro fica sem ser resolvido, e por isso volta.',
          'A raiva é um ponto sensível no seu mapa. Ela tende a sair no alvo errado, a ser vista nos outros ou a ser trancada até explodir. Quem paga costuma ser quem está mais perto de você, e depois vem a culpa.'] },
  { id: 'corpo', nome: 'Corpo e ansiedade', peso: { recalque: .45, formacao: .2, racionalizacao: .15, deslocamento: .2 },
    txt: ['Seu corpo não parece ser o principal canal das suas emoções. Mesmo assim, preste atenção nos sinais de cansaço e tensão.',
          'Parte do que você não sente com a mente pode estar sendo sentida pelo corpo: tensão, cansaço, dor de cabeça, estômago, sono desregulado. Vale sempre investigar com um médico e, em paralelo, perguntar o que o corpo está tentando dizer.',
          'O corpo é um dos grandes mensageiros do seu inconsciente. Ansiedade sem motivo, aperto no peito, sintomas que pioram em fases de conflito: é comum quando muito é guardado e pouco é dito. Cuide da saúde com um médico e leve a sério este sinal.'] },
  { id: 'estima', nome: 'Autoestima e culpa', peso: { cisao: .3, formacao: .3, recalque: .2, projecao: .2 },
    txt: ['Sua imagem de si mesmo parece relativamente estável. Observe os momentos em que a autocrítica fica mais dura do que o necessário.',
          'Você oscila entre se cobrar demais e se esconder atrás de uma imagem que agrada. A culpa aparece com facilidade, muitas vezes sem que você tenha feito algo de errado.',
          'A forma como você se enxerga é um campo de batalha: dias em que se sente forte, dias em que se sente sem valor, e uma voz interna que cobra, julga e condena. Essa voz não nasceu com você; ela foi aprendida, e pode ser questionada.'] },
  { id: 'realizacao', nome: 'Decisões e autossabotagem', peso: { racionalizacao: .35, recalque: .25, formacao: .2, cisao: .2 },
    txt: ['Você costuma conseguir agir quando decide. Observe apenas se não existem desejos que você deixou de lado com uma boa explicação.',
          'Existem desejos que você adia ou abandona com boas justificativas. Quando chega perto de algo importante, algo trava, e a explicação aparece logo em seguida.',
          'A autossabotagem tem peso no seu mapa. Você sabe o que precisa fazer e, mesmo assim, algo em você trava, adia ou desiste, e encontra uma razão convincente para isso. Essa trava tem uma função: proteger você de algo que ainda não foi visto.'] },
  { id: 'emocao', nome: 'Contato com as emoções', peso: { racionalizacao: .4, recalque: .35, formacao: .25 },
    txt: ['Você tem um acesso razoável ao que sente. Continue nomeando as emoções em vez de apenas explicá-las.',
          'Às vezes você entende o que está acontecendo, mas não sente. Ou sente, mas não sabe de onde vem. A ponte entre a cabeça e o coração ainda tem trechos interrompidos.',
          'Sentir é, provavelmente, o seu maior desafio. Você explica, guarda, mostra outra coisa, mas a emoção em si fica do lado de fora. Muitas pessoas com esse perfil dizem "eu estou bem" e, por dentro, carregam um vazio que não sabem nomear.'] }
];

// cruza os 6 resultados com as 47: intensidade estimada de cada mecanismo
export function cruzar(pontos) {
  const idxNome = {}; FERRAMENTAS.forEach((f, i) => { idxNome[f.nome] = i; });
  const nucleo = { recalque: 'Recalque', projecao: 'Projeção', racionalizacao: 'Racionalização', formacao: 'Formação reativa', deslocamento: 'Deslocamento', cisao: 'Cisão' };
  const int = FERRAMENTAS.map(() => 0);
  for (const k of ORDEM) {
    const p = (Number(pontos[k]) || 0) / 100;
    int[idxNome[nucleo[k]]] = Math.max(int[idxNome[nucleo[k]]], p);
    for (const [nome, w] of Object.entries(CONSTELACAO[k])) if (idxNome[nome] != null) int[idxNome[nome]] = Math.max(int[idxNome[nome]], p * w);
  }
  const lista = FERRAMENTAS.map((f, i) => ({ ...f, i, int: f.nivel === 'madura' ? null : Math.round(Math.max(.06, int[i]) * 100), nucleo: Object.values(nucleo).includes(f.nome) }));
  const armadilhas = lista.filter(f => f.int != null && !f.nucleo).sort((a, b) => b.int - a.int).slice(0, 10);
  const areas = AREAS.map(a => {
    let s = 0, t = 0; for (const [k, w] of Object.entries(a.peso)) { s += (Number(pontos[k]) || 0) * w; t += w; }
    const v = Math.round(s / t); const nivel = v < 35 ? 0 : v < 60 ? 1 : 2;
    return { ...a, valor: v, nivel, texto: a.txt[nivel] };
  }).sort((a, b) => b.valor - a.valor);
  return { lista, armadilhas, areas, idxNome };
}
