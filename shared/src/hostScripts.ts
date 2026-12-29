import type { HostPersona } from './enums';

/**
 * O que cada apresentador(a) diz. São falas originais, escritas no espírito de quem apresenta o programa (as duas
 * personalidades foram pesquisadas em entrevistas e resumos de episódios); nenhuma é citação.
 *
 * Como uma linha é escrita: a marcação de cena vem antes, sem sujeito (o nome e a foto de quem apresenta já aparecem na
 * tela), e a fala vem depois, entre aspas. Pode haver só uma das duas. Nada depende do gênero de quem apresenta nem de
 * quem é citado.
 *
 * Marcadores: {guest} quem é chamado de lado; {bold} e {shy}, quem se adianta e quem se esconde na pergunta ao grupo;
 * {victim} quem morreu; {count} quantos estão no castelo; {prize} o teto do prêmio.
 */

/** Uma variação: uma linha, ou várias que só fazem sentido juntas (a pergunta, a reação e o comentário). */
export type Variant = string | readonly string[];

/** Um passo da cena. As variações dizem a mesma coisa de jeitos diferentes: cada temporada recebe uma. */
export type Beat = readonly Variant[];

/** Momentos em que quem apresenta aparece depois do primeiro dia: uma fala só em cada. */
export type HostMoment =
  | 'MURDER'
  | 'NO_MURDER'
  | 'COFFINS'
  | 'POISON'
  | 'FINAL_DAY'
  | 'MISSION'
  | 'FINAL_MISSION'
  | 'FUNERAL'
  | 'TABLE'
  | 'FIRE_CIRCLE'
  | 'DINNER'
  | 'LAST_TABLE'
  | 'FIRE'
  | 'VERDICT'
  | 'FAITHFUL_WIN'
  | 'TRAITORS_WIN';

export interface HostScript {
  label: string;
  inspiration: string;
  description: string;
  /** A chegada, em frente ao castelo. */
  arrival: {
    entrance: Beat;
    welcome: Beat;
    look: Beat;
    tease: Beat;
    question: Beat;
    /** "Por enquanto, vocês são todos iguais." */
    equal: Beat;
    /** "Quando essa mesa redonda terminar, haverá Traidores e Fiéis." */
    table: Beat;
    rules: Beat;
    /** O prêmio com teto ({prize}) e sem teto. */
    prize: Beat;
    openPrize: Beat;
    aside: Beat;
    enter: Beat;
  };
  /** A escolha dos Traidores, à mesa redonda. */
  selection: {
    room: Beat;
    sit: Beat;
    last: Beat;
    how: Beat;
    warning: Beat;
    /** Sempre com "ponham as vendas" ou "coloquem as vendas": é o que escurece a tela (ver blindfoldCue). */
    blindfold: Beat;
    steps: readonly [Beat, Beat, Beat];
    /** Sempre com "tirar as vendas" ou "tirem as vendas". */
    unmask: Beat;
    changed: Beat;
    farewell: Beat;
    close: Beat;
  };
  /** O primeiro encontro na torre, só com os Traidores. `alone` troca o cumprimento quando há um só. */
  conclave: { entrance: Beat; greeting: Beat; alone: Beat; order: Beat };
  remarks: Readonly<Record<HostMoment, readonly string[]>>;
}

/** De olhos vendados, só quem está na cadeira percebe: os passos param atrás dela. */
export const PAUSE_BEHIND: Readonly<Record<'stop' | 'hold' | 'pass', readonly string[]>> = Object.freeze({
  stop: ['Os passos param atrás de {guest}.', 'Os passos ficam mais lentos. E param, bem atrás de {guest}.'],
  hold: ['Um segundo. Dois. Três. Dá para sentir alguém respirando.', 'Nada acontece. Por tempo demais, nada acontece.'],
  pass: ['E os passos seguem adiante.', 'Um passo para o lado. Outro. E vão embora.'],
});

const THEATRICAL: HostScript = {
  label: 'Teatral',
  inspiration: 'No espírito de Alan Cumming (EUA)',
  description: 'Vilania com capa e castiçal. Recebe todo mundo no “meu castelo”, distorce Shakespeare e saboreia cada silêncio.',
  arrival: {
    entrance: [
      'As portas do castelo se abrem sozinhas. No alto da escadaria, uma capa, um castiçal aceso e um sorriso que não promete nada de bom.',
      'A névoa se afasta, como quem cumpre ordens. No alto da escadaria, capa nos ombros e braços abertos: o castelo inteiro parece cenário.',
    ],
    welcome: [
      '"Jogadores! Bem-vindos às Highlands, bem-vindos ao jogo e, acima de tudo... bem-vindos ao meu castelo."',
      '"Ah, visitas. Carne fresca nas Highlands! Bem-vindos ao meu castelo. Limpem os pés e deixem os escrúpulos do lado de fora."',
      '"Bem-vindos, bem-vindos! Que elenco. Que malas. Que falta de juízo. Este é o meu castelo, e agora vocês também são um pouco meus."',
    ],
    look: [
      'Desce um degrau. Só um. "{count} rostos, {count} sorrisos. Decorem esses sorrisos, meus queridos: eles têm prazo de validade."',
      'Desce a escadaria sem pressa, estudando cada rosto. "Contei {count} de vocês. Aproveitem o número. Ele só vai diminuir."',
    ],
    tease: [
      'Para diante de {guest}. "Que rosto honesto. Vamos ver quanto tempo ele aguenta."',
      'Dá uma volta completa em torno de {guest}. "Interessante. Muito interessante. Não, não vou explicar."',
      'Ajeita a gola de {guest} com dois dedos. "Pronto. Se for para cair, que seja com elegância."',
      'Segura a mão de {guest} por tempo demais. "Mão gelada. Ou é medo, ou é talento."',
    ],
    question: [
      [
        '"Digam-me uma coisa, e não me poupem: quem aqui sabe mentir?"',
        '{bold} levanta a mão antes de todo mundo. {shy} encontra algo fascinante no chão.',
        '"Anotado. E quem não levantou a mão... também está anotado."',
      ],
      [
        '"Uma pergunta, antes que o vento leve a coragem de alguém: quem de vocês gostaria de ser Traidor?"',
        'A mão de {bold} sobe na hora. {shy} olha para os lados e não diz nada.',
        '"Que maravilha. Metade de vocês acabou de mentir para mim, e ainda nem abrimos as malas."',
      ],
    ],
    equal: [
      '"Mas calma. Neste exato momento, vocês são todos iguais. Desconhecidos. Inocentes. Quase adoráveis."',
      '"Respirem. Aqui fora, por enquanto, ninguém trai ninguém. Vocês são todos iguais, e é a última vez que eu digo isso."',
    ],
    table: [
      'Aponta para o castelo. "Lá dentro há uma mesa redonda. Quando ela terminar, alguns de vocês serão Traidores. E o resto, pobres almas, será Fiel."',
      '"Daqui a pouco nos sentaremos à mesa redonda. Vocês vão chegar a ela como iguais e sair divididos: de um lado, os Fiéis. Do outro, os Traidores."',
    ],
    rules: [
      '"Os Traidores mentem durante o dia e assassinam durante a noite. Aos Fiéis resta uma tarefa: descobrir quem são e bani-los, antes de virarem retrato na parede."',
      '"Quem for Fiel vai caçar. Quem for Traidor vai sorrir enquanto é caçado... e matar alguém antes do café da manhã."',
    ],
    prize: [
      '"No fim, um prêmio de até {prize}. Se só restarem Fiéis, eles dividem tudo. Mas, se um único Traidor chegar lá... leva cada centavo."',
      '"Em jogo, até {prize}. Os Fiéis dividem, se souberem em quem confiar. Um Traidor não divide. Nem um centavo."',
    ],
    openPrize: [
      '"No fim há um prêmio, e são vocês que vão construí-lo, missão a missão. Se só restarem Fiéis, eles dividem. Se um único Traidor chegar lá... leva tudo."',
    ],
    aside: [
      '"Ser ou não ser Fiel, eis a questão. A resposta, infelizmente, não depende de vocês. Depende da minha mão."',
      'Fareja o ar. "Algo perverso vem vindo por este caminho... Ah, não. São só vocês."',
      '"O mundo inteiro é um palco, disse o poeta, e cada ator tem a sua entrada e a sua saída. A entrada é agora. A saída, quem escolhe é a mesa."',
    ],
    enter: [
      'Dá as costas com um giro de capa. "Entrem, entrem! As camas são macias, os quartos são gelados e as paredes ouvem tudo."',
      'Faz uma reverência exagerada e aponta a porta. "Por aqui, meus queridos. Cuidado com o degrau. Cuidado com tudo, na verdade."',
    ],
  },
  selection: {
    room: [
      'As velas se acendem uma por uma. Em volta da mesa há uma cadeira para cada um, e nenhuma é confortável.',
      'Cortinas fechadas, velas acesas. A mesa redonda ocupa o salão, como se o castelo tivesse sido construído em volta dela.',
    ],
    sit: [
      '"Sentem-se. Esta é a mesa redonda. A partir de amanhã, ela vai exigir um nome por noite. Hoje, ela só quer olhar para vocês."',
      '"Jogadores, os seus lugares. Tratem bem esta mesa. Muita gente boa já se despediu dela."',
    ],
    last: [
      '"Olhem para a direita. Olhem para a esquerda. É a última vez que vocês se olham como iguais."',
      '"Olhem-se bem. Nos olhos, sem pressa. Este é o último minuto em que todos aqui dizem a verdade."',
    ],
    how: [
      '"Vou caminhar em volta desta mesa. Quem sentir a minha mão no ombro será Traidor. Quem não sentir nada continua Fiel... e em perigo."',
      '"Daqui a pouco vocês não vão enxergar nada, e eu vou dar as minhas voltas. Um toque no ombro, e a inocência acabou: Traidor. Nenhum toque, e os meus pêsames: Fiel."',
    ],
    warning: [
      '"Um conselho. Não sorriam, não chorem, não prendam a respiração. Alguém vai passar semanas se lembrando da cara que vocês fizerem."',
      '"E controlem esse rosto, eu imploro. Um Traidor que treme não dura até a sobremesa."',
    ],
    blindfold: [
      'Apaga metade das velas com a ponta dos dedos. "Jogadores... ponham as vendas."',
      'Espera o silêncio. Espera mais um pouco, só para incomodar. "Ponham as vendas."',
    ],
    steps: [
      ['Passos. Lentos de propósito.', 'Uma sola encosta na madeira. Depois outra. Sem pressa nenhuma.'],
      [
        '"Dou uma volta. E outra. E mais outra. Eu poderia fazer isso o dia inteiro."',
        'Uma manga roça no encosto de uma cadeira. O tecido faz barulho demais para ser sem querer.',
      ],
      ['O assoalho range de um lado da mesa. Silêncio. Range do outro.', 'Alguém prende a respiração. Os passos mudam de direção na mesma hora.'],
    ],
    unmask: [
      [
        'Os passos param. "Está feito, meus queridos. Podem tirar as vendas."',
        'Ninguém fala. Cada um estuda o rosto do vizinho. O vizinho faz a mesma coisa.',
      ],
      ['Um suspiro satisfeito, de algum lugar do salão. "Acabou. Tirem as vendas e finjam naturalidade."', 'As vendas caem sobre a mesa. Ninguém quer ser o primeiro a piscar.'],
    ],
    changed: [
      '"Há poucos minutos, esta mesa só tinha desconhecidos. Agora ela tem Fiéis. E tem assassinos."',
      '"Parabéns. Já existe alguém mentindo para vocês, sentado a esta mesa, comendo do meu pão."',
    ],
    farewell: [
      '"Traidores, quando a noite cair, a torre espera por vocês. Fiéis, durmam com um olho aberto. Não vai adiantar nada, mas é pitoresco."',
      '"Fiéis, confiem no instinto. Traidores, confiem no instinto dos Fiéis: ele costuma errar."',
    ],
    close: ['Sopra uma das velas. "O jogo começou. Tentem morrer com classe."', 'Abre os braços para a mesa inteira. "Que comecem as mentiras."'],
  },
  conclave: {
    entrance: ['Lá em cima, alguém já espera junto à janela, de capa e castiçal na mão.', 'A porta da torre range. Uma vela acesa, uma capa e um sorriso.'],
    greeting: [
      '"Meus Traidores. Bem-vindos ao único cômodo deste castelo onde se pode dizer a verdade."',
      '"Baixem os capuzes e olhem bem uns para os outros. É a única gente em quem vocês podem confiar. Mais ou menos."',
    ],
    alone: ['"Só você? Que elegância. Este é o único cômodo do castelo onde se pode dizer a verdade. Pena não haver com quem conversar."'],
    order: [
      '"De dia, encantar. De noite, escolher. Um nome no papel, e amanhã sobra uma cadeira no café."',
      '"As regras são simples: um assassinato por noite e nenhum remorso antes das nove da manhã."',
    ],
  },
  remarks: {
    MURDER: [
      'Tira o retrato de {victim} da parede e o examina contra a luz. "Que pena. Era uma moldura tão boa."',
      'Deixa o retrato de {victim} escorregar dos dedos. "Ops. Que mão a minha. Passem a geleia."',
      '"Uma cadeira vazia! {victim}, {victim}... mal deu tempo de desfazer as malas."',
      'Vira o retrato de {victim} para a parede. "Há algo de podre nas Highlands. E está sentado a esta mesa, passando manteiga no pão."',
      'Leva a mão ao peito por dois segundos exatos. "Pronto, já passou. Adeus, {victim}. Quem quer mais chá?"',
      '"Pobre {victim}. Eu conhecia bem... Mentira, conhecia pouco. Mas gostava do casaco."',
      'Risca um nome da lista com um traço só. "{victim}. Os Traidores, aliás, dormiram como anjos."',
      '"Boa noite, {victim}. A despedida é uma dor tão doce. E tão prática: sobra mais bolo."',
    ],
    NO_MURDER: [
      'Conta as cadeiras. Conta de novo. "Todos vivos? Que decepção... digo, que alívio."',
      '"Ninguém morreu. Não se animem: alguém acordou de péssimo humor por causa disso."',
      '"Casa cheia! Os Traidores devem estar furiosos. Ou com preguiça. Nunca subestimem a preguiça."',
    ],
    COFFINS: [
      'Dá duas batidinhas na tampa pregada. "Madeira de primeira. {victim} merecia o melhor."',
      '"Três caixões abertos, uma só despedida. Boa viagem, {victim}. Os outros dois podem parar de tremer. Ou não."',
    ],
    POISON: [
      '"Bom dia! Reparem que ninguém faltou ao café. Reparem também que eu não disse que está todo mundo bem."',
      'Ergue uma taça e não bebe. "O jantar de ontem estava de matar. Só falta descobrir quem."',
    ],
    FINAL_DAY: [
      '"Restam {count}. A torre está trancada e as adagas, guardadas. De hoje em diante, vocês só podem se destruir conversando."',
      '"{count} à mesa, e mais nenhum assassinato no meu castelo. Banimentos, sim. Eu tenho princípios, mas não exageremos."',
    ],
    MISSION: [
      'Bate palmas duas vezes. "De pé! O prêmio não vai crescer sozinho, e a confiança entre vocês muito menos."',
      '"Por algumas horas, finjam que são um time. Os Traidores já estão acostumados a fingir. Os outros, esforcem-se."',
      '"Hora de trabalhar pelo dinheiro. E lembrem-se: quem corre ao seu lado pode estar escolhendo o seu caixão."',
      '"Olho vivo, mãos firmes e, por favor, nada de heroísmo. Heróis me dão sono."',
      'Abre um mapa, vira o mapa de cabeça para baixo e sorri. "Perfeito. Vocês vão odiar."',
      '"Hoje eu quero suor, lama e, se possível, uma amizade destruída."',
      '"O jogo está em movimento! Corram, antes que eu comece a declamar."',
      '"Dinheiro, meus queridos. O único assunto em que este castelo inteiro concorda."',
    ],
    FINAL_MISSION: [
      '"A última missão. O último dinheiro. A última chance de parecerem amigos."',
      '"Pela última vez, trabalhem juntos. Depois disso, ninguém mais vai precisar fingir."',
    ],
    FUNERAL: [
      'De luto da cabeça aos pés. "Viemos enterrar alguém. O detalhe delicado é que essa pessoa ainda está de pé."',
      '"Amigos, jogadores, desconfiados, emprestem-me os seus ouvidos: vim enterrar alguém daqui, não elogiar."',
    ],
    TABLE: [
      'Passa a mão pela madeira da mesa. "Boa noite. Alguém aqui não vai dormir no castelo. Vamos descobrir quem, com educação."',
      '"Sentem-se. A mesa está com fome, e hoje ela janta um de vocês."',
      '"Falem, acusem, jurem pela mãe. Esta mesa já ouviu coisa pior."',
      'Acende a última vela. "Um nome por noite. É só isso que ela pede."',
      '"Boa noite, jogadores. No lugar de vocês, eu desconfiaria de quem está com a postura ereta demais."',
      '"Traidor com cara de Fiel, Fiel com cara de Traidor. Que mesa linda. Briguem."',
      '"O belo é feio e o feio é belo, já diziam as bruxas. Boa sorte para saber quem é quem."',
      'Olha o relógio, olha a mesa, sorri. "Digam tudo agora. Depois do voto, alguém só vai poder falar com a estrada."',
    ],
    FIRE_CIRCLE: [
      '"Esqueçam a mesa por uma noite. Hoje é o fogo que escolhe quem dorme em paz."',
      'Uma tocha na mão, o pátio às escuras. "Quem receber a chama está a salvo. Quem ficar no escuro... boa noite."',
    ],
    DINNER: [
      'Abre as portas do salão de jantar. "Comam, bebam, sejam gentis uns com os outros. Principalmente gentis."',
      '"Hoje jantamos todos juntos. Provem de tudo. Bom... de quase tudo."',
    ],
    LAST_TABLE: [
      '"Quem sair hoje leva o segredo pela estrada. Eu sei qual é. Vou me divertir imensamente."',
      'Apaga todas as velas, menos uma. "Última mesa. Última mentira. Caprichem."',
    ],
    FIRE: [
      'Joga um punhado de pó nas chamas, que mudam de cor. "O fogo não mente. Já vocês..."',
      '"Encerrar ou banir? Pensem bem. Um Traidor adoraria que vocês parassem agora."',
      '"Confiança total ou mais uma cadeira vazia. O fogo aceita as duas respostas. Ele come de tudo."',
    ],
    VERDICT: [
      '"Basta de máscaras. Um por um, olhem nos olhos de quem sobrou e digam, finalmente, quem vocês são."',
      '"Chegou o que eu espero desde a escadaria: a verdade. Em voz alta, por favor, para o castelo inteiro ouvir."',
    ],
    FAITHFUL_WIN: [
      '"Só Fiéis! Confesso que torci contra. E, mesmo assim... bravo."',
      'Tira um chapéu imaginário. "O castelo perdeu. Os Fiéis venceram. Aproveitem o dinheiro e nunca mais voltem."',
    ],
    TRAITORS_WIN: [
      'Aplaude de pé, bem devagar. "Que mentira magnífica. O castelo aprova."',
      '"E assim caem os Fiéis: um abraço, um sorriso e os bolsos vazios. Que final, meus queridos. Que final."',
    ],
  },
};

const DEADPAN: HostScript = {
  label: 'Humor seco',
  inspiration: 'No espírito de Claudia Winkleman (Reino Unido)',
  description: 'Frases curtas e pausas longas. Pede desculpas por tudo, se apega a todo mundo e, mesmo assim, manda pôr as vendas.',
  arrival: {
    entrance: [
      'Na porta do castelo, de braços cruzados, alguém espera. Não acena. Não sorri. Espera mais um pouco.',
      'A porta do castelo abre só uma fresta. Alguém espia, fecha, respira fundo e abre de novo.',
    ],
    welcome: [
      '"Oi. Bem-vindos. Que bom que vocês vieram. De verdade. Que pena, também."',
      '"Olá. Vocês chegaram. Eu estava quase me preocupando. Quase."',
      '"Bem-vindos ao castelo. É enorme, é gelado e ninguém vai dormir direito. Fiquem à vontade."',
    ],
    look: [
      'Olha para cada um, sem pressa. "{count} pessoas. Todas simpáticas. Isso vai ser horrível."',
      'Conta nos dedos, desiste, recomeça. "{count} de vocês. É bom contar agora, porque depois muda."',
    ],
    tease: [
      'Para na frente de {guest}. Inclina a cabeça. "Gostei de você. Não se apegue."',
      'Aponta para {guest}. "Você. Oi. Não fez nada de errado. Ainda."',
      'Chega perto demais de {guest}. "Está tremendo. É frio? Vamos dizer que é frio."',
      'Encara {guest} por uns bons cinco segundos. "Não. Nada. Esquece."',
    ],
    question: [
      [
        '"Uma coisinha rápida. Façam uma fila. Deste lado, quem acha que vai ganhar. Daquele, quem acha que sai primeiro."',
        '{bold} vai direto para o primeiro lugar. {shy} se arrasta até o último.',
        '"{shy}, que honestidade linda. Não vai servir para nada aqui."',
      ],
      [
        '"Antes de entrar, uma fila. Do mais confiante para o menos confiante. Sem pensar. Pensar estraga."',
        '{bold} nem disfarça e toma a frente. {shy} fica lá no fundo, estudando o cascalho.',
        '"Ótimo. Podem desfazer. Hoje ninguém volta para casa por causa disso. Hoje."',
      ],
    ],
    equal: [
      '"Então. Neste momento, vocês são todos iguais. Ninguém mentiu. Ninguém matou. Que orgulho."',
      '"Olha, agora vocês são todos iguais. Todos legais. Todos inocentes. Aproveitem. Dura pouquíssimo."',
    ],
    table: [
      '"Só que lá dentro tem uma mesa redonda. E, quando a gente levantar dela, alguns de vocês vão ser Traidores. O resto vai ser Fiel."',
      'Aponta para dentro com o polegar. "Daqui a pouco a gente senta à mesa redonda. Vocês sentam iguais. Levantam diferentes: uns Traidores, outros Fiéis."',
    ],
    rules: [
      '"Traidor mata de noite e toma café de manhã, normalmente. Fiel tenta descobrir quem foi. Quase sempre erra. É muito triste e eu adoro."',
      '"Os Traidores escolhem uma pessoa por noite, e ela não desce para o café. Os Fiéis precisam achar os Traidores. É simples. Eu não disse fácil."',
    ],
    prize: [
      '"Tem dinheiro. Até {prize}. Se só sobrar Fiel, vocês dividem. Se sobrar um Traidor no meio, ele leva tudo. Tudo mesmo. É péssimo de assistir."',
      '"O prêmio chega a {prize}. É dos Fiéis, se no fim só tiver Fiel. Se tiver Traidor, é dele. E vocês voltam para casa com a experiência."',
    ],
    openPrize: ['"Tem dinheiro. Quanto? Depende das missões e de ninguém cair no lago. Se só sobrar Fiel, vocês dividem. Se sobrar Traidor, ele leva tudo."'],
    aside: [
      '"Alguma pergunta? Não? Ótimo. Eu também não saberia responder."',
      'Ajeita as mangas. "Um conselho: não confiem em ninguém. Outro conselho: também não confiem em quem dá conselhos."',
      'Olha para o céu, olha para as malas, olha para eles. "Ainda dá tempo de ir embora. Não? Ninguém? Tá."',
    ],
    enter: [
      'Dá dois passos, para, olha para trás. "Entrem. Está frio. E eu gosto muito de vocês. Queria deixar isso registrado antes."',
      '"Entrem, entrem. Tem chá. Tem bolo. Tem um problema enorme vindo aí."',
    ],
  },
  selection: {
    room: ['O salão está escuro demais. Dá para ouvir as velas.', 'Uma mesa redonda, uma cadeira para cada um. Ninguém puxa conversa.'],
    sit: ['"Sentem. Por favor. Essa cadeira não, {guest}. Brincadeira. Pode sentar."', '"Oi de novo. Sentem. Isso. Coluna reta. Não sei por quê, mas ajuda."'],
    last: [
      '"Olhem para quem está do lado de vocês. Gostaram? Que bom. Guardem essa sensação. Ela acaba agora."',
      '"Ainda são todos iguais. Ainda. Olhem um para o outro enquanto dá tempo."',
    ],
    how: [
      '"Vai ser assim. Vocês não enxergam nada. Eu ando em volta da mesa. Se eu encostar no ombro, é Traidor. Se eu não encostar, é Fiel."',
      '"Eu dou umas voltas. Um toque no ombro: Traidor. Nenhum toque: Fiel. Não tem como trocar depois. Já me pediram."',
    ],
    warning: [
      '"Não suspirem. Não riam. Eu fico com o coração na boca nessa parte, e alguém sempre espirra."',
      '"Nenhuma reação, por favor. Nada. Cara de paisagem. Eu vou estar com cara de pânico, mas ninguém vai ver."',
    ],
    blindfold: ['"Coloquem as vendas. Agora. Isso. Que coisa horrível."', 'Respira fundo. Respira de novo. "Tá. Ponham as vendas."'],
    steps: [
      ['Um sapato no assoalho. Dois. Para.', 'Passos rápidos. Passos lentos. Nenhum passo. É quase uma dança.'],
      ['"Desculpem. Por aqui eu já passei."', 'Alguém engole em seco. Alto demais. Os passos voltam.'],
      ['Silêncio. Um silêncio comprido. Depois, um passo perto demais de todo mundo.', '"Quase lá. Ninguém se mexe. Vocês estão indo muito bem. Eu, nem tanto."'],
    ],
    unmask: [
      ['"Pronto. Acabou. Podem tirar as vendas. Devagar. Sem drama."', 'Todo mundo faz drama.'],
      ['"Tá. Foi. Tirem as vendas. Oi."', 'Ninguém responde. Todo mundo olha para todo mundo.'],
    ],
    changed: [
      '"Então é isso. Tem gente mentindo nesta mesa. Eu sei quem é. É uma sensação péssima."',
      '"Agora tem Traidor aqui. Sentado. Com essa carinha de quem não fez nada. Eu não aguento."',
    ],
    farewell: [
      '"Fiéis, boa sorte. Vocês vão precisar de muita. Traidores... oi."',
      '"Traidores, a gente se vê na torre. Fiéis, tranquem a porta do quarto. Não adianta nada. Mas tranquem."',
    ],
    close: ['"Podem ir. Eu amei. Foi horrível."', 'Quase sai do salão, volta, apaga uma vela. "Agora sim. Começou."'],
  },
  conclave: {
    entrance: ['Na torre, alguém já espera, com uma capa grande demais e uma vela na mão.', 'Alguém de capa está sentado no último degrau da torre. Levanta depressa, como se não estivesse.'],
    greeting: ['"Oi, Traidores. Que lugar horroroso. Eu adoro."', '"Então são vocês. Uau. Ninguém vai desconfiar. Ou todo mundo vai. Não sei."'],
    alone: ['"Oi. Só você? Só você. Tudo bem. Sem pressão. Muita pressão."'],
    order: [
      '"Preciso que alguém não desça para o café amanhã. Desculpa falar assim. Um nome só. Sem pressa. Com um pouquinho de pressa."',
      '"É só escolher um nome. Só um. Eu sei. É horrível. Um nome."',
    ],
  },
  remarks: {
    MURDER: [
      'Tira o retrato de {victim} da parede, com muito cuidado. "Eu gostava tanto. Tá. Vamos lá."',
      '"{victim} não vem. Eu sinto muito. Alguém aqui não sente."',
      'Olha para a cadeira vazia. Olha para a mesa. "Os Traidores mataram {victim} e depois desceram para comer torrada. Reparem em quem está com apetite."',
      'Segura o retrato de {victim} contra o peito. "Não quero falar sobre isso. Foi assassinato. Pronto, falei."',
      '"Bom. {victim} morreu. Não de verdade. Mas, para mim, foi de verdade."',
      'Vira o retrato de {victim} de costas. "Assim dói menos. Mentira. Dói igual."',
      '"Tinha uma torrada separada para {victim}. Alguém quer? Cedo demais? Cedo demais."',
      '"{victim}. Que perda. Fiéis, vocês estão indo... como eu digo isso... muito mal."',
    ],
    NO_MURDER: [
      'Conta as cabeças com o dedo. "Está todo mundo aqui. Que estranho. Que ótimo. Que estranho."',
      '"Ninguém morreu. Eu trouxe lenço à toa."',
      '"Todo mundo vivo. Não perguntem como. Comam, antes que mude."',
    ],
    COFFINS: [
      'Fica bem longe dos caixões. "Eu odiei isso. {victim}, desculpa. Quem teve essa ideia precisa conversar com alguém."',
      '"Um caixão fechado. {victim}. E dois abertos, com gente viva dentro, me olhando. Péssima manhã."',
    ],
    POISON: [
      '"Bom dia. Todo mundo desceu. Que bom. Só que tem um porém. Sentem. Já estão sentados. Certo."',
      'Afasta a própria xícara com um dedo. "O jantar de ontem. Então. Tivemos um probleminha."',
    ],
    FINAL_DAY: [
      '"Restam {count}. Acabaram os assassinatos. Agora vocês só se machucam com palavras. O que, sinceramente, é pior."',
      '"Último dia. {count} pessoas. Se ninguém se importar, eu vou chorar ali atrás e já volto."',
    ],
    MISSION: [
      '"Missão. Vocês vão precisar correr. Eu não. Eu vou gritar daqui."',
      '"Preciso que vocês trabalhem em equipe com gente em quem não confiam. É uma péssima ideia e paga bem."',
      '"Dinheiro. Todo mundo gosta. Tentem não cair."',
      'Segura um megafone do lado errado. Desvira. "Oi. Comecem. Por favor."',
      '"Casacos? Botas? Mágoas? Levem tudo. Vamos."',
      '"Eu testei a missão ontem. Mentira. Olhei de longe e pensei: coitados."',
      '"Façam o que eu pedir, rápido, e ninguém se machuca. Quer dizer. Não muito."',
      '"Hoje vale dinheiro. Se der errado, a culpa é de vocês. Se der certo, a ideia foi minha."',
    ],
    FINAL_MISSION: ['"Última missão. Deem tudo. Depois vocês voltam a se odiar, eu prometo."', '"É a última. Eu não vou gritar desta vez. Mentira. Vou gritar muito."'],
    FUNERAL: [
      '"Vistam alguma coisa preta. Eu já estava de preto. Eu sempre estou de preto."',
      'Fala baixo, como quem pede desculpas ao caixão. "Alguém aqui está morrendo e não sabe. Descubram quem. Rápido, por favor."',
    ],
    TABLE: [
      '"Boa noite. Sentem. Alguém vai embora hoje. Eu já escolhi o lenço."',
      '"Mesa redonda. Falem um de cada vez. Vocês não vão falar um de cada vez. Tudo bem."',
      '"Um de vocês sai daqui a pouco. Vou torcer para ser Traidor. Nunca é. Mas eu torço."',
      'Apoia as mãos na mesa. Tira as mãos da mesa. "Podem começar. Eu fico aqui, sofrendo."',
      '"Digam um nome. Digam por quê. E, pelo amor de Deus, não digam que foi a energia."',
      '"Boa noite, jogadores. Alguém está mentindo. Alguém está muito errado. Costumam ser pessoas diferentes."',
      '"Eu queria muito ajudar. Eu sei de tudo. É uma tortura. Comecem."',
      'Puxa a cadeira. Desiste da cadeira. "De pé é melhor. Quem vai primeiro?"',
    ],
    FIRE_CIRCLE: ['"Hoje não tem mesa. Tem fogo. Não sei qual dos dois é pior."', '"Quem recebe a tocha dorme em paz. Quem não recebe... eu não faria planos."'],
    DINNER: ['"Jantar. Todo mundo arrumado. Comam. Bebam. Ou não bebam. Não posso falar mais nada."', '"Se alguém oferecer alguma coisa, aceitem. Ou não. Que noite horrível."'],
    LAST_TABLE: [
      '"Quem sair hoje não vai contar o que era. Eu sei. Eu também acho cruel."',
      '"É a última vez que vocês sentam aqui. Eu tinha um discurso. Não vou conseguir. Falem vocês."',
    ],
    FIRE: [
      '"Se todo mundo confia em todo mundo, acabou. Se uma pessoa não confia, continua. É sempre uma pessoa."',
      'Olha para o fogo. Olha para eles. "Pensem bem. Depois não adianta me ligar."',
      '"Escolham. Eu não consigo olhar. Estou olhando."',
    ],
    VERDICT: [
      '"Tá. Chegou. Digam o que vocês são. Devagar. Não, rápido. Eu não aguento."',
      'Procura uma mão para segurar. Não acha. "Um de cada vez. A verdade. Que vontade de sair correndo."',
    ],
    FAITHFUL_WIN: [
      '"Só Fiéis. Só Fiéis! Vocês conseguiram. Eu vou abraçar todo mundo. Preparem-se."',
      '"Acertaram. No fim, vocês acertaram. Eu tinha zero esperança. Zero. Parabéns."',
    ],
    TRAITORS_WIN: [
      '"Ah, não. Traidor até o fim. Eu sabia. Eu sabia e não podia falar. Que péssimo. Que lindo."',
      '"Levou tudo. Tudo mesmo. E vocês confiavam tanto. Eu preciso sentar."',
    ],
  },
};

export const HOST_SCRIPTS: Readonly<Record<HostPersona, HostScript>> = Object.freeze({ THEATRICAL, DEADPAN });
