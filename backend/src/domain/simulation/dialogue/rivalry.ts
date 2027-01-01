import { lines } from './lines';

/**
 * As falas da Rivalidade Mortal, na mesa redonda. Nenhuma diz quem vai votar em quem (só o jogador, se quiser).
 */

// ------------------------------------------------------------------ o embate

/** Quem puxa a briga: {user} = quem ataca, {user1} = o rival. */
export const CLASH_ATTACK = lines(`
{user} se levanta e aponta pro outro lado da mesa: "{user1}, hoje é você ou eu."
{user} corta a conversa: "Chega de rodeio. {user1}, eu tô falando de você."
{user} bate a mão na mesa: "Todo mundo pisando em ovos, e eu cansei. {user1}, levanta."
{user} encara {user1} sem piscar: "Um de nós dois não devia estar sentado aqui."
{user} empurra a cadeira: "Eu e {user1} não cabemos mais no mesmo castelo."
{user} fala alto, e a sala para: "{user1}, olha pra mim e diz que é Fiel. Olha pra mim."
{user} ri sem humor: "Que cara de pau, {user1}. Você ia deixar a noite passar em branco?"
{user} aponta o dedo: "Cada nome que você jogou nesta mesa, {user1}, era pra ninguém falar do seu."
{user} não aguenta mais: "Ou esta mesa enxerga {user1} hoje, ou amanhã tem mais uma cadeira vazia."
{user} levanta a voz: "Vocês querem um nome? Eu tenho um nome. {user1}!"
{user} vira a cadeira pra {user1}: "Agora somos só nós dois. Fala."
{user} junta as mãos, calmo(a) demais: "{user1}, eu esperei a noite inteira por isto."
{user} interrompe todo mundo: "Tem um elefante nesta sala, gente, e ele se chama {user1}."
{user} perde a paciência: "{user1}, você tem resposta pra tudo e explicação pra nada!"
{user} diz devagar, pra todo mundo ouvir: "Se eu sair hoje, olhem pra {user1} amanhã."
{user} cruza os braços: "Eu não saio desta mesa sem ouvir {user1} se explicar."
{user} fala por cima de {user1}: "Não, agora você vai me ouvir."
{user} acusa de pé: "{user1} me apunhalou pelas costas, e eu vou devolver pela frente."
{user} solta: "{user1}, a sua sorte acabou nesta mesa."
{user} sorri de lado: "Vamos, {user1}. Conta pra eles o que você anda dizendo de mim."
{user} desafia {user1}: "Peça os votos. Eu peço os meus. Vamos ver quem fica."
{user} não baixa os olhos: "Eu ponho a minha cabeça a prêmio: é {user1}."
{user} se inclina sobre a mesa: "Você sabe o que fez, {user1}. E agora todos vão saber."
{user} perde a linha: "Para de sorrir, {user1}! Ninguém aqui tá achando graça."
{user} diz, com a voz firme: "Não tem meio-termo. Quem acredita em mim não pode acreditar em {user1}."
{user} aponta pra cadeira de {user1}: "Ali. É ali que senta o problema desta mesa."
{user} respira fundo: "Eu gostava de você, {user1}. É por isso que dói."
{user} joga as cartas na mesa: "Toda noite uma desculpa nova. {user1}, cadê a verdade?"
{user} não disfarça a raiva: "Você me usou, {user1}. Na minha cara."
{user} chama a mesa: "Escolham um lado. O meu ou o de {user1}."
{user} solta o que tava preso na garganta: "{user1}, eu não durmo mais por sua causa."
{user} fecha a cara: "Eu já fui educado(a) demais com {user1}."
{user} se levanta antes de todo mundo: "Eu começo. E eu termino com {user1}."
{user} quase ri: "{user1}, você defende o próprio nome melhor do que defende os Fiéis."
{user} espeta o dedo na mesa: "Ninguém levanta daqui antes de {user1} responder o que eu vou perguntar."
{user} não deixa {user1} terminar a frase: "Mentira. Isso é mentira, e você sabe."
`);

/** Quem foi atacado devolve: {user} = quem responde, {user1} = quem atacou. */
export const CLASH_REPLY = lines(`
{user} se levanta também: "Então é guerra, {user1}. Que seja."
{user} devolve na hora: "Engraçado, {user1}. Eu ia dizer a mesma coisa de você."
{user} não recua: "Quem grita primeiro é quem tem medo, {user1}."
{user} bate palmas, devagar: "Bonito discurso, {user1}. Ensaiou na torre?"
{user} aponta de volta: "Olhem quem tá com pressa de me calar."
{user} ri: "Você quer falar de mentira, {user1}? Você?"
{user} fica vermelho(a): "Repete isso. Repete na minha frente, {user1}."
{user} responde sem levantar a voz: "Se é você ou eu, eu escolho eu."
{user} olha pra mesa, e não pra {user1}: "Quem acusa assim tá escondendo alguma coisa."
{user} encara de volta: "Pode pedir os votos que quiser. A verdade tá comigo."
{user} dá um passo à frente: "Eu sou Fiel, {user1}. E você acabou de se entregar."
{user} fala baixo, e a sala se inclina pra ouvir: "Você vai se arrepender disto, {user1}."
{user} se vira pra mesa: "Viram? É assim que {user1} joga: quem enfrenta vira alvo."
{user} cruza os braços: "Prova. Uma só. Eu espero."
{user} solta uma gargalhada: "Era isso, {user1}? Só isso?"
{user} se defende de pé: "Se eu fosse Traidor(a), você já não estaria aqui pra me acusar."
{user} não pisca: "Você precisa do meu nome, {user1}, porque o próximo é o seu."
{user} levanta as mãos: "Vocês estão vendo? Estão vendo o desespero?"
{user} rebate: "Eu falo o que penso. Você, {user1}, fala o que convém."
{user} engole seco e responde: "Se o castelo errar hoje, {user1} vai ter que explicar amanhã."
{user} bate na mesa de volta: "Eu não vou sair daqui no grito de {user1}!"
{user} sorri com os dentes: "Que bom que você puxou o assunto, {user1}. Eu trouxe uma lista."
{user} responde pra sala inteira: "Ou sou eu, ou é {user1}. Façam a conta."
{user} perde o sorriso: "Agora você passou do limite, {user1}."
{user} não deixa barato: "Fala de mim pra ninguém falar de você. Clássico, {user1}."
{user} ajeita a roupa, com calma: "Terminou? Ótimo. Agora é a minha vez."
{user} devolve a acusação inteira: "Troquem o meu nome pelo de {user1} e ouçam tudo de novo."
{user} chega perto de {user1}: "Amanhã só um de nós dois vai estar nesta mesa. E não vai ser você."
{user} ergue o queixo: "Eu não tenho medo do seu voto, {user1}. Você é que devia ter do meu."
{user} balança a cabeça: "De todo mundo nesta sala, {user1}, você era a última pessoa que podia abrir a boca."
`);

/** O ataque caiu no jogador: a resposta é dele ({user}). */
export const CLASH_STARE = lines(`
As cabeças se viram, uma a uma. Todos esperam a resposta de {user}.
O salão inteiro olha para {user}. Ninguém se mexe.
{user} sente cada par de olhos da mesa. É hora de responder.
Silêncio. A palavra agora é de {user}.
Alguém pousa a pena. Todos querem ouvir {user}.
As velas estalam. {user} tem a mesa inteira à sua frente, esperando.
`);

// ------------------------------------------------------------------ os dois nomes

/** Os dois nomes da noite, ditos em voz alta (a ordem não quer dizer nada). */
export const RIVALRY_CALL = lines(`
Rivalidade mortal: {user} contra {user1}. Os votos desta noite vão cair em um dos dois.
Está declarado: ou {user}, ou {user1}. Esta noite não há outro nome nos quadros.
Dois nomes, e só dois: {user} e {user1}. De que lado cada um está, ninguém conta.
Ninguém mais olha para as outras cadeiras. Os votos desta noite são entre {user} e {user1}.
O embate engole a mesa redonda. Os votos ficam entre {user} e {user1}, e cada um guarda o seu.
A sala se fecha em volta de {user} e {user1}. É um dos dois que a mesa vai escrever hoje.
`);

/** Um nome saiu e outro entrou: {user} = quem entrou, {user1} = quem continua. */
export const RIVALRY_SWITCH = lines(`
Os nomes mudaram: agora é {user} contra {user1}. Os votos vão cair em um dos dois.
A mira da mesa se move. {user} entra no embate, e os votos ficam entre {user} e {user1}.
Troca feita: {user} e {user1} são os nomes desta noite.
Ninguém esperava por esta. {user} está no centro da sala agora, e do outro lado continua {user1}.
`);

/** O combinado de voto feito antes da mesa caiu: {user} = quem combinou, {user1} = o jogador, {user2} = o antigo alvo. */
export const PLEDGE_RELEASED = lines(`
{user} se inclina e cochicha pra {user1}: "Esquece {user2}. Hoje é um dos dois."
{user} faz que não com a cabeça pra {user1}: "{user2} fica pra outra noite."
{user} cutuca {user1} por baixo da mesa: "O combinado sobre {user2} já era. Agora é cada um por si."
`);

// ------------------------------------------------------------------ o que o jogador diz

/** Declarar o voto: {user} = jogador, {user1} = em quem vai votar. */
export const SAY_DECLARE = lines(`
{user} se levanta: "Não vou fazer mistério. O meu voto é {user1}."
{user} vira o quadro pra mesa inteira ver. Está escrito: {user1}.
{user} diz, alto e claro: "Podem anotar. Eu voto em {user1}."
{user} olha {user1} nos olhos: "Hoje eu escrevo o seu nome. Achei justo você saber por mim."
{user} não espera a hora: "{user1}. E não tem conversa que mude."
{user} põe a mão na mesa: "Eu já decidi. É {user1}. Quem vem comigo?"
{user} declara: "Entre os dois, eu não tenho dúvida. {user1}."
{user} respira fundo: "Eu queria estar errado(a). Mas o meu voto é {user1}."
{user} corta o silêncio: "Alguém precisa falar primeiro. Eu voto em {user1}."
{user} mostra o nome antes de todo mundo: "{user1}. Pronto. Agora vocês."
{user} diz, sem gaguejar: "O meu voto tá dado, e é de {user1}."
{user} encara a mesa: "Se eu errar, cobrem de mim amanhã. Hoje é {user1}."
{user} ergue a pena: "Vou escrever um nome só, e vocês já sabem qual. {user1}."
{user} fala direto com {user1}: "Não é pessoal. É o meu voto."
{user} abre o jogo: "{user1} leva o meu voto, e eu explico pra quem quiser."
{user} bate o martelo: "Voto em {user1}. Podem me odiar."
{user} não se esconde: "Eu prefiro dizer na cara. {user1}, é você que eu vou escrever."
{user} aponta a pena pra {user1}: "Este nome. Hoje. Sem volta."
`);

/** Defender um dos dois: {user} = jogador, {user1} = quem ele defende, {user2} = o outro nome. */
export const SAY_DEFEND_NAME = lines(`
{user} se põe entre os dois: "Vocês estão errando o alvo. {user1} é Fiel."
{user} levanta a mão: "Antes de escreverem o nome de {user1}, me escutem."
{user} defende {user1} de pé: "Eu ponho a minha mão no fogo."
{user} bate na mesa: "Se {user1} sair hoje, os Traidores vão rir a noite inteira!"
{user} não deixa {user1} sozinho(a): "Quem quiser {user1} vai ter que passar por mim."
{user} pede a palavra: "Fiel nenhum merece sair no grito. Muito menos {user1}."
{user} encara {user2}: "Chega. {user1} não é o problema desta mesa."
{user} diz, sem gaguejar: "{user1} joga limpo. Eu vi."
{user} se vira pra {user2}: "Você tem barulho. Prova contra {user1} você não tem."
{user} olha um por um: "Perguntem a si mesmos o que {user1} ganhou até hoje. Nada. Traidor ganha."
{user} segura o ombro de {user1}: "Eu confio. E quem me conhece sabe que eu não confio à toa."
{user} ergue a voz: "Vocês vão banir a pessoa errada, e eu não vou ficar calado(a) vendo."
{user} lembra a mesa: "{user1} nunca fugiu de uma pergunta aqui. Nunca."
{user} desmonta a acusação: "Tudo o que disseram de {user1} serve pra qualquer um desta mesa."
{user} faz um pedido: "Olhem pra {user1} antes de escrever. Só isso. Olhem."
{user} responde no lugar de {user1}: "Ser calado(a) não é crime. Ser fácil de acusar também não."
{user} se levanta por {user1}: "Se eu tiver errado(a), amanhã o nome nos quadros é o meu."
{user} não aceita: "{user1}? Sério? É exatamente o que a torre quer."
`);

/** Um dos dois nomes é o do jogador, e ele se defende: {user} = jogador, {user1} = o rival. */
export const SAY_DEFEND_SELF = lines(`
{user} se levanta: "Olhem pra mim. Eu sou Fiel, e amanhã vocês vão se lembrar disto."
{user} abre as mãos: "Perguntem o que quiserem. Eu respondo tudo."
{user} não grita: "Eu não preciso levantar a voz pra dizer a verdade. {user1} precisa."
{user} fala com a mesa, e não com {user1}: "Me digam uma coisa que eu fiz contra vocês. Uma."
{user} põe a mão no peito: "Se vocês me tirarem hoje, vão tirar um voto que sempre foi de vocês."
{user} engole a raiva: "Eu podia devolver cada palavra de {user1}. Prefiro explicar cada passo meu."
{user} encara um por um: "Vocês me conhecem. Não deixem {user1} contar a minha história por mim."
{user} respira fundo: "Errar eu errei. Trair, nunca."
{user} pede silêncio: "Dez segundos. É o que eu preciso pra vocês verem quem tá com medo aqui."
{user} responde ponto por ponto, sem baixar os olhos. Do outro lado, {user1} já não sorri.
{user} solta: "Quem me quer fora hoje é quem dorme melhor sem mim."
{user} vira o próprio quadro em branco: "Eu não tenho nada escondido. Nem isto."
{user} fala com a voz embargada: "Eu dei tudo por este grupo. Tudo."
{user} se inclina pra frente: "A conta é simples: se eu sair, {user1} fica. Vocês querem isso?"
`);

/** Virar a mesa contra um dos nomes: {user} = jogador, {user1} = o alvo. */
export const SAY_PRESSURE = lines(`
{user} chama a mesa: "Juntem as peças. Todas elas levam a {user1}."
{user} conta nos dedos: "Um: mentiu. Dois: fugiu. Três: tá rindo agora. {user1}, gente!"
{user} anda em volta da mesa e para atrás de {user1}: "É esta cadeira. Sempre foi esta cadeira."
{user} aperta {user1}: "Responde sim ou não. Você já subiu aquela torre?"
{user} levanta a voz: "Se a gente errar hoje, que não seja por medo de {user1}!"
{user} desafia a mesa: "Alguém aqui confia em {user1} de verdade? Levanta a mão. Ninguém?"
{user} não dá trégua: "Cada vez que alguém chega perto da verdade, {user1} muda de assunto."
{user} olha em volta: "Vocês sentem isso também, não sentem? É {user1}."
{user} ataca: "{user1} já escolheu o próximo de vocês. Querem esperar pra ver quem é?"
{user} fala com calma, e isso assusta mais: "Não votem comigo. Votem com o que vocês viram {user1} fazer."
{user} se levanta e puxa o coro: "Chega de desculpa! {user1}!"
{user} espreme cada resposta de {user1} até sobrar só silêncio.
{user} vira o jogo: "{user1} fala em verdade a noite inteira e não disse uma até agora."
{user} sussurra, e todos se calam pra ouvir: "Quem de vocês vai dormir em paz com {user1} no corredor?"
{user} ergue o dedo: "Lembrem quem {user1} protegeu. E lembrem quem já não tá aqui."
{user} empurra a mesa contra {user1}: "Eu não quero o voto de vocês. Eu quero a coragem de vocês."
{user} não pisca: "{user1}, conta pra eles. Ou eu conto."
`);

/** Trocar um nome: {user} = jogador, {user1} = quem sai da mira, {user2} = quem entra. */
export const SAY_SWAP = lines(`
{user} levanta a mão: "Parem tudo. Vocês estão olhando pra {user1}, e quem devia suar é {user2}."
{user} risca um nome no ar: "{user1}, não. Escrevam {user2} no lugar e tudo faz sentido."
{user} interrompe o embate: "E {user2}? Por que ninguém fala de {user2}? Deixem {user1} em paz."
{user} aponta pro outro lado da sala: "Enquanto vocês brigam com {user1}, {user2} assiste de camarote."
{user} joga outro nome na mesa: "Tirem {user1} dessa. O nome que falta aqui é {user2}."
{user} balança a cabeça: "{user1} é cortina de fumaça. Atrás dela tá {user2}."
{user} faz a pergunta que ninguém fez: "Quem ganha se {user1} sair hoje? {user2}."
{user} se levanta: "Eu não vou votar num espantalho. Esqueçam {user1}. Olhem {user2}."
{user} muda o rumo da noite: "Vocês escolheram o alvo fácil. O certo é {user2}, e não {user1}."
{user} bate na mesa: "{user1} tá aqui por azar. {user2} devia estar por mérito."
{user} provoca: "{user2}, que silêncio é esse? Ficou aliviado(a) quando sobrou pra {user1}?"
{user} pede uma troca: "Me deem {user2} nesse lugar. {user1} eu garanto."
`);

/** O jogador tenta tirar o próprio nome: {user} = jogador, {user1} = quem ele quer no lugar. */
export const SAY_SWAP_SELF = lines(`
{user} se levanta: "Eu aceito ser acusado(a). Não aceito que {user1} passe a noite sem uma pergunta."
{user} aponta pro outro lado da sala: "O meu nome tá nesta mesa pra ninguém olhar pra {user1}."
{user} solta: "Tirem o meu nome e escrevam {user1}. Amanhã vocês me agradecem."
{user} não se defende, ataca: "Alguém reparou que {user1} não abriu a boca desde que isto começou?"
{user} ri, nervoso(a): "Eu? E {user1} ali, quietinho(a), vendo a banda passar?"
{user} vira a mesa: "Vocês querem um nome hoje? Eu dou um melhor que o meu. {user1}."
{user} olha em volta: "Façam as mesmas perguntas pra {user1}. Quero ver quem sobra."
{user} joga a última carta: "Eu sei uma coisa de {user1} que vocês não sabem."
`);

/** Pedir calma: {user} = jogador. */
export const SAY_CALM = lines(`
{user} se levanta com as mãos abertas: "Gente, respira. Ninguém é obrigado a escolher um lado."
{user} pede calma: "Isto aqui virou briga, não é mais votação. Cada um vota em quem quiser."
{user} bate na taça até a sala se calar: "Tem mais gente nesta mesa. Pensem em todos."
{user} se mete no meio: "Chega! Dois gritando não fazem uma prova."
{user} fala baixo: "É isto que eles querem. A gente se rasgando entre dois nomes."
{user} abre os braços: "Fecha os olhos, todo mundo. Agora pensa num nome que seja seu. Só seu."
{user} ri pra quebrar o gelo: "Bom, já que ninguém vai se beijar, vamos votar como gente grande?"
{user} pede a palavra e espera o silêncio: "Nenhum de nós entrou aqui pra ser plateia de dois."
{user} recolhe os dois olhares: "Sentem. Os dois. A mesa é de todos."
`);

/** Ficar em silêncio: {user} = jogador. */
export const SAY_SILENCE = lines(`
{user} ouve tudo e não diz nada. À mesa, silêncio também é resposta.
{user} abaixa os olhos para o quadro e guarda o que pensa.
{user} deixa os outros gritarem. O que pensa fica para a hora de escrever.
{user} recosta na cadeira, calado(a). Alguém repara.
`);

// ------------------------------------------------------------------ as respostas

/** O alvo de um voto declarado ou de um ataque: {user} = o alvo, {user1} = o jogador. */
export const REPLY_TARGETED = lines(`
{user} ri, mas a mão treme: "Tá anotado, {user1}. Tudo anotado."
{user} devolve: "Ótimo. Agora eu sei de onde vem a faca, {user1}."
{user} não acredita: "Você, {user1}? Logo você?"
{user} se levanta: "Anotem também quem falou primeiro. Foi {user1}."
{user} fecha a cara: "Você acabou de escolher a sua próxima noite, {user1}."
{user} engole seco: "Pelo menos foi na minha frente."
{user} bate palmas: "Bravo, {user1}. Alguém te pagou por isso?"
{user} olha pra mesa: "Vão mesmo seguir {user1}? Pensem bem em quem tá puxando a fila."
{user} responde entre os dentes: "Se eu ficar, {user1}, a gente conversa."
{user} balança a cabeça: "Você tá com medo, {user1}. Dá pra ver daqui."
{user} solta o ar devagar: "Tudo bem. Só não finge que dói em você."
{user} aponta de volta: "E quem é que tem pressa de me ver fora? {user1}. Interessante."
{user} encara {user1}: "Você vai descobrir que errou no pior momento."
{user} se recosta: "Um a menos pra eu me perguntar. Obrigado(a), {user1}."
`);

/** Quem foi defendido: {user} = o defendido, {user1} = o jogador. */
export const REPLY_DEFENDED = lines(`
{user} segura o braço de {user1}: "Eu não vou esquecer disto."
{user} solta o ar: "Obrigado(a), {user1}. Eu já tava achando que era só eu."
{user} levanta o rosto: "Viram? Nem todo mundo aqui perdeu o juízo."
{user} só consegue fazer que sim com a cabeça pra {user1}.
{user} aperta a mão de {user1} por cima da mesa.
{user} olha pra {user1}, surpreso(a): "Você não precisava. Mas obrigado(a)."
{user} ganha coragem: "Escutem {user1}. Por favor."
{user} enxuga os olhos: "Se eu sair, {user1}, pelo menos alguém me viu de verdade."
{user} respira pela primeira vez na noite.
{user} ergue o queixo de novo: "É isso. Obrigado(a), {user1}."
`);

/** O rival de quem foi defendido: {user} = o rival, {user1} = o jogador. */
export const REPLY_RIVAL = lines(`
{user} vira o rosto pra {user1}: "Claro. Os dois juntinhos. Anotem aí."
{user} provoca: "E você, {user1}, ganha o que com isso?"
{user} ri alto: "Que lindo. Quase chorei, {user1}."
{user} não engole: "Quem defende demais tá pagando alguma dívida, {user1}."
{user} bate na mesa: "Isto não é defesa, {user1}. É desespero."
{user} revira os olhos: "Lá vem {user1} com discurso."
{user} fecha a cara pra {user1}: "Bom saber de que lado você joga."
{user} dispara: "Se eu cair hoje, {user1}, você é o próximo nome. Guarda isso."
{user} aponta pros dois: "Um cobre o outro. Será que só eu tô vendo?"
{user} cruza os braços: "Fala mais, {user1}. Cada palavra sua me ajuda."
`);

/** Quem entrou na mira por causa do jogador: {user} = o novo nome, {user1} = o jogador. */
export const REPLY_SWAPPED_IN = lines(`
{user} quase cai da cadeira: "Eu? Eu nem abri a boca!"
{user} se levanta num pulo: "Você enlouqueceu, {user1}?"
{user} perde a cor: "Isto é sério? {user1}, isto é sério?"
{user} olha em volta procurando apoio: "Vocês não vão cair nessa. Vão?"
{user} bate na mesa: "Cinco minutos atrás ninguém falava de mim!"
{user} encara {user1}: "Você vai pagar por isso. Com juros."
{user} ri de nervoso: "Genial, {user1}. Genial. Jogar o meu nome pra salvar o outro."
{user} aponta pra {user1}: "Anotem quem pôs o meu nome nesta mesa!"
{user} demora a entender: "Eu? Por quê? Alguém me explica o porquê?"
`);

/** Quem saiu da mira por causa do jogador: {user} = quem saiu, {user1} = o jogador. */
export const REPLY_SWAPPED_OUT = lines(`
{user} se senta devagar, sem tirar os olhos de {user1}: "Te devo uma."
{user} solta o ar que prendia: "Obrigado(a), {user1}."
{user} faz um sinal discreto pra {user1}. Dívida anotada.
{user} enxuga a testa: "Eu já tava escrevendo a minha despedida, {user1}."
{user} encosta na cadeira, de pernas bambas. {user1} acaba de mudar a noite.
`);

/** A mesa não compra a troca: {user} = quem quase entrou, {user1} = o jogador. */
export const SWAP_REFUSED = lines(`
{user} nem se levanta: "Boa tentativa, {user1}." A mesa volta para os mesmos dois nomes.
{user} dá risada, e ri quase todo mundo junto. Os nomes continuam os mesmos, {user1}.
{user} abre as mãos: "Com base em quê, {user1}?" Ninguém responde, e os nomes ficam como estão.
{user} olha pra {user1} com pena: "Tá difícil, né?" A mesa não muda os nomes.
{user} só levanta uma sobrancelha. Ninguém segue {user1}, e os dois nomes continuam lá.
{user} devolve: "Guardei essa, {user1}." O resto da mesa finge que não ouviu.
`);

/** A troca sai pela culatra, e o nome que entra é o do jogador ({user}); {user1} = quem saiu da mira. */
export const SWAP_TURNED = lines(`
Alguém pergunta, do fundo: "E por que não {user}?" A sala inteira gosta da ideia. {user1} sai da mira.
"Quem tem tanta pressa de trocar um nome devia estar na lista", diz uma voz. Todos olham para {user}, e {user1} respira.
O tiro sai pela culatra: a mesa esquece {user1} e se vira para {user}.
`);

/** O embate continua: {user} e {user1} = os dois nomes. */
export const CALM_REFUSED = lines(`
{user} e {user1} nem escutam. Os dois continuam de pé, e a mesa com eles.
Por um segundo, parece que funciona. Aí {user} abre a boca de novo, e {user1} responde.
"Calma?", diz {user}. "Calma é o que {user1} quer." E recomeça tudo.
Ninguém se senta. O assunto desta noite é {user} e {user1}, e não tem conversa.
`);

/** O embate acaba ali: os votos voltam a ser livres. */
export const CALM_ACCEPTED = lines(`
A mesa respira. A briga não acabou, mas cada um vai votar em quem quiser.
Um a um, todos se sentam. Os dois nomes continuam no ar, mas já não são os únicos.
O barulho morre aos poucos. Esta noite, qualquer nome pode aparecer nos quadros.
`);

// ------------------------------------------------------------------ como a mesa reage ({user} = jogador)

/** Muita gente mudou de ideia. */
export const EFFECT_TURNED = lines(`
A mesa muda de ar. Mais de uma pena parou no meio do nome.
Cadeiras rangem, olhares se cruzam. {user} acaba de mexer com a votação.
O silêncio depois de {user} diz tudo: tem muita gente pensando de novo.
Vários quadros são apagados ao mesmo tempo. Ninguém comenta.
`);

/** Uma ou duas pessoas mudaram de ideia. */
export const EFFECT_SOME = lines(`
Alguém à mesa muda de ideia. Quem, ninguém entrega.
Uma pena risca um nome e começa outro. Não dá para ver de quem é a mão.
Alguém olha para o próprio quadro como se fosse a primeira vez.
Entre os que ouviram {user}, ao menos uma pessoa já não tem a mesma certeza.
`);

/** A fala pesou, mas ninguém mudou de lado. */
export const EFFECT_HEARD = lines(`
A mesa escuta {user} até o fim. Se alguém mudou de ideia, não deixou transparecer.
Algumas cabeças se mexem, mas as penas continuam onde estavam.
{user} plantou uma dúvida. Se ela vai crescer até a hora do voto, ninguém sabe.
As palavras de {user} ficam no ar. Por enquanto, só no ar.
`);

/** A fala virou a mesa contra quem falou. */
export const EFFECT_WORSE = lines(`
As palavras de {user} caem mal. Tem gente olhando torto, e a mesa endurece.
Alguém ri baixo enquanto {user} fala. Saiu pior do que não ter dito nada.
Quanto mais {user} fala, mais a mesa se fecha.
Quem já não acreditava em {user} agora tem certeza do contrário.
`);

// ------------------------------------------------------------------ depois dos votos

/** Quem saiu era Traidor(a): {user} = quem ficou, {user1} = quem saiu. */
export const DUEL_RIGHT = lines(`
{user} vence o duelo: {user1} era Traidor(a), e a mesa inteira viu quem tinha razão.
O embate tinha um lado certo, e {user} estava nele. {user1} era da torre.
{user} fecha os olhos e respira. Não era teimosia: {user1} era Traidor(a) mesmo.
`);

/** Quem saiu era Fiel: {user} = quem ficou, {user1} = quem saiu. */
export const DUEL_WRONG = lines(`
{user} vence o duelo, mas {user1} era Fiel. Agora os olhares são todos de {user}.
{user} fica, e o silêncio pesa. {user1} dizia a verdade o tempo todo.
Ninguém dá os parabéns a {user}. Do outro lado da mesa sobrou a cadeira vazia de {user1}, que era Fiel.
`);

/** O Poder do Perdão salvou um dos dois: amanhã eles se encontram de novo. */
export const DUEL_UNFINISHED = lines(`
O perdão não apaga o embate: amanhã, {user} e {user1} se sentam à mesma mesa.
{user} e {user1} se levantam ao mesmo tempo e não se olham. Isto não acabou.
`);
