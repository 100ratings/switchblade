/**
 * @file mode-instructions.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Placeholder “how this mode behaves” copy for Settings → Mode Instructions (per operational mode).
 * @depends None.
 * @sideEffects None.
 */

const FALLBACK_KEY = "full";

/** @type {Record<string, string>} HTML snippets (static, trusted strings only). */
const MODE_INSTRUCTIONS_HTML = {
  full: `
<div class="mode-instructions-prose">
  <p><strong>Modo completo</strong><br /><a href="https://youtu.be/p4y4d9Qt8hc" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Alterne entre descobrir uma escolha livre e forçar um item sem abrir os ajustes</p>
  <p>Você começa na espiada. Faça quantas escolhas livres quiser. Acompanhe o sinal do sistema selecionado ou desenhe um círculo para consultar a última escolha e os pontos do Quinta na tela de bloqueio. Deslize para cima para fechar</p>
  <p>Para ativar a forçagem, toque quatro vezes em Embaralhar em ritmo regular, ou use a quantidade definida em Funções. O item repetido nas duas primeiras fileiras mostra o que será forçado. Para escolher um item específico, toque nele quatro vezes</p>
  <p>Para cancelar, toque quatro vezes bem rápido em Embaralhar. Depois da forçagem, basta embaralhar para voltar à espiada</p>
  <p><strong>Atalhos na grade</strong></p>
  <p>Desenhe Z para alternar com WAVELENGTH, T para TILT ou X para Voxel. Use o T antes de preparar uma forçagem. Em Emojis, desenhe M para alternar com Mnemojic, se disponível</p>
  <p>Nas listas pessoais, desenhe M para seguir a ordem da lista a partir de um ponto aleatório. Embaralhar muda apenas o ponto de partida. Desenhe M novamente para voltar à grade aleatória</p>
</div>`,
  peek_only: `
<div class="mode-instructions-prose">
  <p><strong>Só espiada</strong><br /><a href="https://youtu.be/p4y4d9Qt8hc" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Escolha este modo em Ajustes → Escolher modo para permitir apenas escolhas livres, mesmo depois de vários embaralhamentos</p>
  <p>Em Funções → Sistema de espiada, escolha como identificar a seleção</p>
  <p>Radial destaca o item com cantos mais arredondados. Única, a opção padrão, repete o item nas duas últimas fileiras. Alternada muda o item de um canto inferior para o outro a cada embaralhamento. À prova de erros mantém o item no canto inferior esquerdo</p>
  <p>Só histórico de espiadas deixa a grade sem sinais. Deslize para baixo para consultar as escolhas. Em Duração da espiada, defina quantos embaralhamentos mantêm o sinal na grade ou deixe a duração ilimitada</p>
  <p>Desenhe um círculo para ver a escolha na notificação da tela de bloqueio. Para sair, deslize para cima</p>
</div>`,
  force_only: `
<div class="mode-instructions-prose">
  <p><strong>Só forçagem</strong><br /><a href="https://youtu.be/p4y4d9Qt8hc" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>O primeiro bloco tocado após cada embaralhamento assume o valor preparado. O item repetido nas duas fileiras superiores indica a forçagem atual</p>
  <p>Em Escolher tema, use Definir forçagem ou sequência para selecionar um item ou organizar vários em ordem cíclica</p>
  <p>Segure o celular um pouco abaixo da linha dos olhos. Peça ao participante que olhe para você e toque na tela usando a visão periférica. Assim ele não acompanha a troca do bloco</p>
  <p>Em Funções, ative Forçagem discreta para substituir também as duas cópias no topo assim que a pessoa tocar na grade</p>
</div>`,
  quinta: `
<div class="mode-instructions-prose">
  <p><strong>Modo Quinta</strong><br /><a href="https://youtu.be/Ptc7IvuA_nk" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Alinhe cinco objetos, de A a E. Coloque o objeto que deseja forçar em B, o segundo da esquerda. Peça ao participante que toque em um número na grade, memorize e embaralhe sem mostrar o que escolheu</p>
  <p>Peça que acompanhe a contagem em silêncio e diga “pare” quando você chegar ao número escolhido. Percorra a fileira de um lado para o outro sem repetir o objeto da ponta na mudança de direção</p>
  <p><strong>Onde começar</strong></p>
  <p>Depois de embaralhar, procure o único número 11 na grade. A coluna em que ele aparece indica uma das quatro formas de contar</p>
  <p>1ª coluna • Conte os objetos a partir da esquerda. A vale 1, B vale 2, depois C, D, E, D, C…</p>
  <p>2ª coluna • Encoste o dedo em A e conte os movimentos. B vale 1, depois C, D, E, D, C, B, A…</p>
  <p>3ª coluna • Encoste o dedo em E e conte os movimentos. D vale 1, depois C, B, A, B, C, D, E…</p>
  <p>4ª coluna • Conte os objetos a partir da direita. E vale 1, depois D, C, B, A, B, C…</p>
  <p>Ao ouvir “pare”, você estará apontando para B</p>
  <p><strong>Histórico de espiadas</strong></p>
  <p>Os quatro pontos indicam as mesmas quatro formas de começar, da esquerda para a direita. Para números, vale o número escolhido. Para palavras, conte as letras sem espaços. Para cartas, use o nome em português, por exemplo, valete de espadas</p>
  <p>Para usar dois, três ou quatro objetos, ajuste o tamanho do grupo em Funções. O ajuste vale também para os pontos do histórico</p>
</div>`,
  multi_shuffle_force: `
<div class="mode-instructions-prose">
  <p><strong>Embaralhamento múltiplo</strong><br /><a href="https://youtu.be/4ROAIr2g2jI" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Nesta ideia de Scott Paton, o participante escolhe quantas vezes embaralhar e o item preparado aparece no canto superior esquerdo após o último embaralhamento</p>
  <p>Use o item padrão ou toque quatro vezes no item desejado. Peça um número que caiba na coluna da direita. Pode ser o resultado de um dado, você precisa saber o número</p>
  <p>Toque em Embaralhar e conte de cima para baixo na última coluna. Se o número for quatro, toque no quarto bloco. Nada ficará destacado. Embaralhe mais uma vez para preparar a grade</p>
  <p>Entregue o celular e peça que a pessoa toque em Embaralhar exatamente o número de vezes escolhido. Revele o item do canto superior esquerdo</p>
</div>`,
  pateo_manual: `
<div class="mode-instructions-prose">
  <p><strong>PATEO manual</strong><br /><a href="https://youtu.be/YGmFWp_hSOk" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Na técnica de Roy Baker, uma pessoa escolhe dois itens e a outra elimina um deles. A cada rodada vocês trocam de função até sobrar apenas um</p>
  <p>Defina o item em Escolher tema. Ele continuará na grade mesmo que você embaralhe antes de começar</p>
  <p>No app, o participante começa. Se ele incluir o item desejado na dupla, elimine o outro. Na sua vez, ofereça sempre dois itens que possam ser eliminados</p>
  <p>Com objetos reais, se houver um número ímpar de itens, comece você. Com um número par, deixe a outra pessoa começar</p>
</div>`,
  pateo_auto: `
<div class="mode-instructions-prose">
  <p><strong>PATEO automático</strong><br /><a href="https://youtu.be/zAH2HFG2UE0" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>O participante escolhe dois itens e o app elimina um. Quando o app escolhe a dupla, o participante decide qual eliminar. Repita até restar o item preparado</p>
  <p>Defina a forçagem em Escolher tema. O item permanece na grade mesmo se você embaralhar antes da primeira rodada</p>
</div>`,
  wavelength: `
<div class="mode-instructions-prose">
  <p><strong>WAVELENGTH</strong><br /><a href="https://youtu.be/3rNbkFOfAFM" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Dois participantes usam metades opostas da tela. O primeiro toque seleciona um bloco. O segundo, na metade oposta, substitui o valor do primeiro pelo do segundo</p>
  <p>A faixa horizontal central não responde aos toques. O primeiro participante pode manter o dedo na tela enquanto o segundo toca do outro lado</p>
  <p>Desenhe Z para alternar entre WAVELENGTH e o modo completo</p>
</div>`,
  tilt: `
<div class="mode-instructions-prose">
  <p><strong>TILT</strong><br /><a href="https://youtu.be/WOcFTKVxIJs" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Mostre a grade e peça ao participante que pense em um item. Faça uma primeira tentativa sem mostrar a tela, peça que ele diga o que imaginou e incline o aparelho discretamente para alcançar o bloco correspondente</p>
  <p>Em Escolher modo → Avançado, selecione TILT ou desenhe T no modo completo antes de preparar a forçagem. Desenhe T novamente para voltar</p>
  <p>Antes de embaralhar, os toques apenas destacam itens e registram o histórico. Toque em Embaralhar e depois em um bloco para iniciar. Esse toque define a inclinação de referência</p>
  <p>Em Funções → Ajustes do TILT, escolha Inclinação para mover o cursor com o celular. A sensibilidade vai de 1 a 15, quanto maior o valor, mais rápido o movimento</p>
  <p>O tempo começa a contar depois que o cursor sai do primeiro bloco. Fique dois segundos sobre o bloco desejado até ele piscar e travar. Vire o celular para revelar a escolha. Embaralhe antes de repetir</p>
  <p>Na varredura automática, a grade é percorrida em ordem. Faça um movimento amplo com o celular para travar a seleção</p>
  <p>Câmera, Minhas fotos e JNGL não estão disponíveis no TILT. Ensaie com o brilho e o tema que pretende usar</p>
</div>`,
  fmp: `
<div class="mode-instructions-prose">
  <p><strong>FMP</strong><br /><a href="https://youtu.be/P7fgI6DEWt8" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Uma galeria de fotos serve de cenário para a revelação de um mosaico</p>
  <p>Na primeira grade de 4 × 4, toque em uma foto para ampliá-la. Feche a ampliação para definir essa imagem como alvo</p>
  <p>Deslize pelos álbuns e encontre o título que termina com um ponto central (·). Toque em Selecionar Tudo e depois em Girar Fotos. As peças giram 180° e formam a imagem inicial</p>
  <p>Para recomeçar, volte à primeira tela, toque em Coleções ou embaralhe</p>
  <p>Para usar suas 16 fotos, toque em Editar no bloco FMP e envie o ZIP ou os arquivos .webp. Em Conjunto em uso, alterne entre as imagens padrão e as personalizadas. Remover conjunto personalizado apaga as fotos enviadas deste dispositivo</p>
</div>`,
  voxel: `
<div class="mode-instructions-prose">
  <p><strong>Voxel</strong><br /><a href="https://youtu.be/tbpr6vWr16o" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>O Voxel usa a voz para mudar um bloco. Depois de baixar o pacote de voz, o reconhecimento é feito no próprio celular, inclusive em modo avião</p>
  <p><strong>Antes da apresentação</strong></p>
  <p>Abra Escolher modo → Avançado → Voxel ou desenhe X no modo completo. Desenhe X novamente para voltar</p>
  <p>Em Funções → Ajustes do Voxel, escolha Português (Brasil) e toque em Baixar pacote de voz com internet. Se o app tiver dificuldade para reconhecer sua pronúncia, ative o AFL</p>
  <p>Escolha um tema compatível e consulte Ver palavras do tema atual. Diga o nome completo, como “panda vermelho”, “sete de copas”, “círculo vermelho”, “cavalo branco” ou “vinte e quatro”. O sistema reconhece o vocabulário do tema, sem transcrever conversas livres</p>
  <p>No tema Cartas, ative Usar baralho memorizado e escolha a ordem para mostrar a carta que fica acima da carta dita</p>
  <p><strong>Durante a apresentação</strong></p>
  <p>Toque no bloco e permita o uso do microfone. Enquanto ele pulsar, cada nova palavra reconhecida substitui a anterior</p>
  <p>Gire o celular cerca de 30° em relação à posição inicial para travar o bloco e parar a escuta. A sensibilidade da trava pode ser ajustada</p>
  <p>Toque em outro bloco para mudar o alvo ou no mesmo bloco para cancelar. Embaralhar encerra a sessão e reorganiza a grade</p>
</div>`,
  ultramem: `
<div class="mode-instructions-prose">
  <p><strong>ULTRAMEM</strong><br /><a href="https://youtu.be/sUAYAvkpxyM" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Diga que está treinando a memória fotográfica. Peça ao participante que embaralhe a grade sem mostrar e depois deixe você olhar por apenas um segundo</p>
  <p>De costas para você, ele toca em dois blocos para trocar suas posições. Peça que memorize os dois e mostre a tela novamente</p>
  <p>Os dois blocos trocados têm cantos mais arredondados. Aumente o brilho para treinar esse detalhe, que também é usado no sistema de espiada Radial</p>
</div>`,
  psychic: `
<div class="mode-instructions-prose">
  <p><strong>Psíquico</strong></p>
  <p>Este modo clássico pode usar sinais diferentes nas bordas da tela. Confira quais gestos revelam a informação no seu aparelho e ensaie com o tema escolhido, pois alguns blocos podem mudar de posição ou ficar ocultos. Se o modo não estiver disponível, use o modo completo</p>
</div>`,
  booktest: `
<div class="mode-instructions-prose">
  <p><strong>Teste do livro</strong><br /><a href="https://youtu.be/wbgnSSQAt5A" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Associe cada página de um livro à primeira palavra impressa nela. A pessoa pode escolher uma palavra na grade e depois chegar à página correspondente, ou começar pela página e chegar à palavra</p>
  <p><strong>Preparação</strong></p>
  <p>Em Escolher modo, toque em Editar no bloco Teste do livro. Cadastre até seis livros, cada um com uma linha por página. O app mostra apenas as páginas cadastradas. Você pode pular títulos de capítulos, ilustrações e páginas que comecem com palavras pouco interessantes. Experimente cadastrar de 50 a 60 páginas distribuídas pelo livro</p>
  <p>Para importar um arquivo de texto, separe a página e a palavra por vírgula, uma entrada por linha. Exemplo</p>
  <p>14, banana<br>17, alegoria<br>18, neblina</p>
  <p>Só a primeira palavra após a vírgula é usada. Exporte um backup quando terminar</p>
  <p><strong>Apresentação</strong></p>
  <p>Peça que escolham uma palavra. Deslize para a grade de páginas e embaralhe nela para preparar a forçagem da página correspondente. Inverta a ordem para começar por uma página</p>
  <p>Outra opção é pedir que uma ou mais pessoas escolham páginas. Deslize para baixo e veja a palavra ao lado de cada número no histórico. Peça que consultem o livro, guardem a primeira palavra e fechem o livro antes da revelação</p>
  <p>Também é possível forçar uma página ou uma sequência. Os pontos do Quinta correspondem à quantidade de letras da palavra associada. Se tiver cinco livros, use a contagem para chegar ao exemplar preparado</p>
</div>`,
  jngl: `
<div class="mode-instructions-prose">
  <p><strong>JNGL</strong><br /><a href="https://youtu.be/g4vh3kjPtqY" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Apresente a grade como um jogo de letras. O participante monta uma palavra e pode terminar tocando no visto ou no X. Nos dois casos o app registra a sequência no histórico, mesmo que ela não exista no dicionário</p>
  <p>Peça que ele embaralhe e confirme que a palavra sumiu. Receba o celular e embaralhe mais uma vez. A palavra aparecerá em zigue-zague, começando no segundo bloco da primeira fileira</p>
  <p>Leia a segunda coluna na primeira fileira, a terceira na segunda, a segunda na terceira e assim por diante. Para a palavra CASA, procure C, A, S, A nessas posições</p>
  <p>Com várias pessoas, use a grade para a palavra mais recente e o histórico para as anteriores</p>
  <p>Somente o modo JNGL registra várias letras juntas. Nos demais modos, JNGL funciona como um tema de letras individuais. No modo completo ou Só forçagem, prepare uma sequência de letras para formar uma palavra com escolhas de várias pessoas</p>
</div>`,
  user_photos: `
<div class="mode-instructions-prose">
  <p><strong>Minhas fotos</strong></p>
  <p>Em Escolher tema, toque em Editar no bloco Minhas fotos. Crie até três álbuns com 48 imagens cada. Selecione o álbum em uso antes de se apresentar</p>
  <p>Dê uma legenda a cada imagem. Ela aparece na ampliação e ajuda a identificar a foto no histórico. O Quinta também usa a legenda para calcular o ponto de partida</p>
  <p>No modo completo, desenhe M para manter as fotos na ordem do álbum a partir de uma posição aleatória. Embaralhar muda só o início. Nesse modo, quatro toques não ativam a forçagem. Desenhe M outra vez para voltar à ordem aleatória</p>
</div>`,
  camera: `
<div class="mode-instructions-prose">
  <p><strong>Câmera</strong></p>
  <p>Use uma foto do ambiente para montar sua própria grade. Por exemplo, esconda uma carta em um local do ambiente antes da apresentação e force uma carta igual. Fotografe o ambiente com o esconderijo bem centralizado em um dos blocos</p>
  <p>Dê quatro toques no bloco para preparar a forçagem desse local. As espiadas e forçagens funcionam como nos outros temas. Toque em Nova foto para voltar à câmera</p>
  <p>Experimente fotografar objetos de uma mesa, pessoas, bolsos ou uma grade desenhada em papel. Você também pode pedir aos participantes que preencham os espaços com desenhos ou mensagens antes de tirar a foto</p>
</div>`,
  memdeck: `
<div class="mode-instructions-prose">
  <p><strong>Baralho memorizado</strong><br /><a href="https://youtu.be/zAy8E3zKq74" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Escolha a ordem que corresponde ao seu baralho físico. Faça cortes e embaralhamentos falsos para manter a sequência</p>
  <p>Entregue o celular com o tema Números aberto e peça que a pessoa toque em um número. Passe para Cartas e toque em Embaralhar. Peça que escolha sem olhar diretamente para a tela. Conte no baralho físico até a posição escolhida para revelar a carta</p>
  <p>Também funciona na ordem inversa. Comece com uma carta, mude para Números e embaralhe. A forçagem só fica pronta depois de embaralhar na grade de destino</p>
  <p><strong>Depois de um corte real</strong></p>
  <p>Se você viu a carta de baixo, desenhe V na grade. Se viu a do topo, desenhe um V invertido (∧). Toque uma vez em uma carta com o mesmo valor e depois em outra com o mesmo naipe. O app recalcula as posições conforme o corte</p>
  <p><strong>Baralho personalizado</strong></p>
  <p>Toque em Editar e informe as 52 cartas na ordem do topo até o fim. Use H para copas, D para ouros, S para espadas e C para paus. Exemplos válidos incluem 7H, 4D e 6C</p>
  <p><strong>Ordem completa</strong></p>
  <p>Desenhe M para exibir a sequência a partir de um ponto aleatório. Cada embaralhamento muda só o início. Desenhe M novamente para sair ou dê quatro toques rápidos em Embaralhar para zerar também as pistas e forçagens</p>
  <p>Para uma demonstração de memória, basta identificar a primeira carta e recitar a ordem. Sequências muito evidentes, como 8Kings e Si Stebbins, podem denunciar o método</p>
</div>`,
  daws: `
<div class="mode-instructions-prose">
  <p><strong>Noctarium</strong><br /><a href="https://youtu.be/31iovVUm4UM" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Este modo usa o tema Vivo ou morto. A ideia foi sugerida por Jamie e utiliza, com autorização, o princípio de Visionary, de Stephen E Young</p>
  <p>Separe mentalmente as imagens em dois grupos. Caveira, borboleta, cobra e olho representam algo que tem ou já teve vida. Boneca, bola de cristal, cartas de tarô e vela representam objetos que nunca tiveram vida</p>
  <p>A grade mistura os dois grupos até a primeira escolha. Após o toque e o embaralhamento, o item escolhido permanece e todos os demais pertencem ao grupo oposto. Se a escolha for a bola de cristal, por exemplo, todo o restante já teve vida</p>
  <p>Peça que a pessoa cite itens da tela. O único que não pertence ao grupo dos demais é o escolhido</p>
  <p>Nos próximos embaralhamentos, os grupos se alternam. Se a pessoa memorizar uma imagem e embaralhar, a grade exibida pertencerá ao grupo oposto ao da imagem memorizada</p>
  <p><a href="https://www.mindfx.co.uk/products/visionary-3-0-by-stephen-e-young" target="_blank" rel="noopener noreferrer">Conheça o Visionary de Stephen E Young</a></p>
</div>`,
  demian: `
<div class="mode-instructions-prose">
  <p><strong>Phonocypher</strong><br /><a href="https://youtu.be/doJ5MyKGIj8" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Esta rotina de Demian Max nasceu em português. A versão incluída aqui usa uma combinação sonora em inglês, por isso mantenha as palavras originais na gravação</p>
  <p>Apresente um experimento de sugestão subliminar. Force o seis de copas no baralho, por exemplo com a forçagem por corte cruzado. O app conduz o participante à estrela e à palavra VISCOUS</p>
  <p>Peça que toque em Gravar e repita em inglês “star, viscous, star, viscous”. Toque em Ouvir para conferir e em Inverter para revelar o som de “six of hearts”, seis de copas</p>
  <p><strong>Pronúncia</strong></p>
  <p>VISCOUS significa viscoso, como o mel. Pronuncie “vís-kãs”, com o som de K. Evite “vicious”, que muda o resultado. Ensaie o ritmo antes da apresentação</p>
</div>`,
  watson: `
<div class="mode-instructions-prose">
  <p><strong>Metromancy</strong><br /><a href="https://youtu.be/nVIQj80J590" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>O tema Xamã urbano foi desenvolvido com John Watson. As fotografias usam cenas urbanas como um baralho de tarô contemporâneo. Cada imagem tem uma palavra e uma breve descrição poética</p>
  <p>Toque para ampliar a foto e ler a nota. A palavra funciona como o nome de uma carta e dá ao participante um ponto de concentração</p>
  <p>Em uma apresentação para duas pessoas, peça à primeira que se concentre na imagem e à segunda que escolha outra foto e pense apenas na palavra. Consulte o histórico para recuperar os detalhes de cada uma e variar a revelação entre uma imagem e uma palavra</p>
</div>`,
  mike: `
<div class="mode-instructions-prose">
  <p><strong>Sentinel</strong></p>
  <p>Desenvolvido com Mike Areola, mágico e ex-militar, este modo oferece duas grades, uma com alvos e outra com terrenos. Use-as em uma demonstração de visão remota inspirada no Projeto Stargate ou em uma rotina de investigação</p>
</div>`,
  mnemojic: `
<div class="mode-instructions-prose">
  <p><strong>Mnemojic</strong><br /><a href="https://youtu.be/DdRkpVGTh34" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; margin-top: 8px; background: linear-gradient(135deg, #e74c3c, #c0392b); color: #fff; text-decoration: none; font-weight: 700; letter-spacing: 0.4px; padding: 10px 14px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">▶ ASSISTIR AO VÍDEO</a></p>
  <p>Memorize uma história circular com 24 emojis. Neste modo, Embaralhar muda apenas o ponto de partida. Quando a pessoa mostrar a tela por um instante, observe o primeiro emoji e conte a história a partir dele. Visualize cada ligação</p>
  <p>⏰ O despertador toca e dele sai uma língua enorme</p>
  <p><strong>👅 A língua tenta lamber um cacto</strong></p>
  <p>🌵 Você tira um espinho do cacto para limpar um trompete</p>
  <p><strong>🎺 O trompete dispara uma banana</strong></p>
  <p>🍌 Dentro da casca da banana há um pinguim tremendo</p>
  <p><strong>🐧 O pinguim veste um smoking</strong></p>
  <p><strong>🤵 Na gravata do smoking há um ímã</strong></p>
  <p><strong>🧲 O ímã puxa uma bicicleta da rua</strong></p>
  <p>🚲 Os pneus da bicicleta derretem e viram rosquinhas</p>
  <p>🍩 Você morde uma rosquinha e quebra o dente num diamante</p>
  <p>💎 O diamante corta o vidro de um disco voador</p>
  <p>🛸 O disco voador tenta abduzir um pão</p>
  <p>🍞 O pão queima e da casca sai um fantasma</p>
  <p>👻 O fantasma usa um chapéu de caubói roubado</p>
  <p>🤠 De dentro do chapéu cai um camarão frito</p>
  <p><strong>🍤 A cauda do camarão vira uma chave</strong></p>
  <p>🔑 A chave abre uma porta na base de um vulcão</p>
  <p>🌋 O vulcão entra em erupção e solta pipoca</p>
  <p>🍿 Uma pipoca cresce até virar um cérebro</p>
  <p><strong>🧠 O cérebro começa a levantar pesos</strong></p>
  <p>🏋️ Nas pontas da barra há dois abacaxis</p>
  <p>🍍 Você corta um abacaxi e dele sai um foguete</p>
  <p>🚀 O foguete estilhaça um globo de espelhos</p>
  <p>🪩 O reflexo do globo aciona o despertador solar e a história recomeça</p>
  <p>Ao completar a volta, diga “E esses são os 24 emojis da história mais estranha que você vai ouvir hoje”. Isso reforça a impressão de que também contou os itens</p>
  <p>No tema Emojis do modo completo, desenhe M para entrar e sair do Mnemojic. Assim você pode começar com uma mistura realmente aleatória</p>
</div>`,
};

/**
 * @param {string} modeVal operational mode id (e.g. full, quinta, memdeck_aronson)
 * @returns {string} HTML
 */
export function getModeInstructionsHtml(modeVal) {
  const k = String(modeVal || "");
  if (k.startsWith("memdeck_")) return MODE_INSTRUCTIONS_HTML.memdeck;
  return MODE_INSTRUCTIONS_HTML[k] || MODE_INSTRUCTIONS_HTML[FALLBACK_KEY];
}
