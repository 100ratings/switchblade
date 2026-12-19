/**
 * @file urban-shaman-watson-notes-global.js
 * @purpose Watson NOTE + peek lines for urban_shaman (50 cells; order matches urban-shaman.js items). Loaded before app modules.
 */
(function (w) {
  var NOTES = [
    { keyword: "Esplendor", sentence: "Um reino de papelão nasce de uma poça." },
    { keyword: "Liminaridade", sentence: "Um rosto desvanece-se na estática." },
    { keyword: "Vigilância", sentence: "Olhos elétricos piscam para os segredos." },
    { keyword: "Primal", sentence: "Carne crua brilha vermelho sob o néon." },
    { keyword: "Potencial", sentence: "Um dente de prata espera para morder uma fechadura." },
    { keyword: "Defiance", sentence: "Os bigodes de tinta tremem com o ritmo." },
    { keyword: "Ritmo", sentence: "Uma palma brilhante dá-lhe cinco vezes o pulso." },
    { keyword: "Alquimia", sentence: "O coração do beco consome o lixo." },
    { keyword: "Caleidoscópio", sentence: "Os pedaços do sol espalham-se." },
    { keyword: "Atar", sentence: "Círculos de ferro aguentam-se." },
    { keyword: "Pulso", sentence: "Rebelião efervescente aparece." },
    { keyword: "Entropia", sentence: "As brasas digitais contam o pulso." },
    { keyword: "Ninho", sentence: "A seda azul encontra um trono espinhoso por um momento." },
    { keyword: "Valor", sentence: "Peso de cobre treme antes da corrida." },
    { keyword: "Sinal", sentence: "Linhas de espaguete tangenciadas murmura com eletricidade." },
    { keyword: "Sobrevivência", sentence: "Asas cinzentas descem para um círculo de prazer pastoso." },
    { keyword: "Repouso", sentence: "Os tronos de veludo deterioram-se no reino da apatia." },
    { keyword: "Portal", sentence: "Os portões sussurram segredos ao espírito." },
    { keyword: "Toxicidade", sentence: "Rust e osso sussurram um aviso." },
    { keyword: "Bilhete", sentence: "Um pássaro de papel prepara-se para voar." },
    { keyword: "Rebelde", sentence: "Os dedos verdes alcançam o céu." },
    { keyword: "Impacto", sentence: "O plástico limpo espera pela tempestade." },
    { keyword: "Carnaval", sentence: "Cartas de giz convidam o mundo para um gole." },
    { keyword: "Persistência", sentence: "A tinta rosa grita contra o silêncio." },
    { keyword: "Limiar", sentence: "As sombras escondem uma festa secreta." },
    { keyword: "Zenith", sentence: "Um foguete humano lança-se para o ozono." },
    { keyword: "Chance", sentence: "Reis de papel encaram as cinzas." },
    { keyword: "Musa", sentence: "Os olhos de papel brilham com o fantasma de mil prazeres." },
    { keyword: "Oxigénio", sentence: "Pulmões com tinta de pulverização inalam os vapores." },
    { keyword: "Beacon", sentence: "Tecido de néon brilha com o calor do valor." },
    { keyword: "Oracle", sentence: "As manchetes molhadas dissolvem-se sob o peso da nostalgia." },
    { keyword: "Cifra", sentence: "O vidro foggy preserva um código secreto." },
    { keyword: "Velocidade", sentence: "Cromo e ferrugem descansam na sombra." },
    { keyword: "Saldo", sentence: "As panelas pesadas inclinam-se para a luz azul." },
    { keyword: "Colmeia", sentence: "Janelas amarelas piscam em um código compartilhado." },
    { keyword: "Destino", sentence: "Um sonho amassado assenta-se no ferro da perda." },
    { keyword: "Alma", sentence: "Pele quente encontra uma alma gentil." },
    { keyword: "Ascensão", sentence: "Laços amarrados à vibração." },
    { keyword: "Totem", sentence: "Um osso sorridente protege a voltagem." },
    { keyword: "Aftermath", sentence: "O vidro verde derrama as borras." },
    { keyword: "Pulso", sentence: "O gás elétrico queima no escuro." },
    { keyword: "Titan", sentence: "Uma girafa de aço morde o céu." },
    { keyword: "Impacto", sentence: "Uma teia congelada capta o frio." },
    { keyword: "Nebulosa", sentence: "Os arco-íris de pavimentação giram num sonho líquido." },
    { keyword: "Levidade", sentence: "Um rosto amarelo salta com o espírito." },
    { keyword: "Finalidade", sentence: "Profecias de jornal repousam na sujeira." },
    { keyword: "Voyage", sentence: "O mundo inteiro espera por um novo tipo de gratidão." },
    { keyword: "Ruína", sentence: "A porcelana dourada quebra para revelar um orgulho oco." },
    { keyword: "Gloss", sentence: "A violência no papel olha para trás." },
    { keyword: "Boilho", sentence: "Uma pena vermelha cai macia numa cama." },
  ];
  w.__urbanShamanWatsonNotes = {
    get: function (itemLabel, themeItems) {
      if (!themeItems || !itemLabel) return null;
      var idx = themeItems.indexOf(itemLabel);
      if (idx === -1) return null;
      return NOTES[idx] || null;
    },
  };
})(typeof window !== "indefinido" ? window : globalThis);
