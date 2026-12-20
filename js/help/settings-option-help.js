const topics = {
  "select_theme": {
    "title": "Escolher tema",
    "body": "Escolha o que aparece na grade, como cartas, números ou fotos. Para alternar entre temas durante a apresentação, deslize para os lados"
  },
  "select_mode": {
    "title": "Escolher modo",
    "body": "O modo define como a grade reage aos toques e aos gestos. Depois de escolher, abra Instruções do modo para conhecer os controles"
  },
  "utilities_check_for_update": {
    "title": "Verificar atualizações",
    "body": "Com internet, toque para comparar a versão instalada com a publicada. Se houver uma atualização, mantenha o app aberto enquanto ele recarrega"
  },
  "utilities_backup_restore": {
    "title": "Backup e restauração",
    "body": "Exporte suas listas e configurações antes de desinstalar o app. Importar um backup substitui os ajustes atuais"
  },
  "utilities_credits": {
    "title": "Créditos e direitos autorais",
    "body": "Consulte a autoria do Switchblade, os agradecimentos e as informações sobre o uso de materiais de terceiros"
  },
  "utilities_diagnostics": {
    "title": "Diagnóstico",
    "body": "Confira as versões do app e do serviço offline, os pacotes ativos, a conexão e o espaço disponível"
  },
  "utilities_offline_ready_status": {
    "title": "Disponibilidade offline",
    "body": "Abra o app com internet e aguarde a confirmação. Antes de uma apresentação, teste os temas e o pacote de voz em modo avião"
  },
  "utilities_repair_installation": {
    "title": "Reparar instalação",
    "body": "Com internet, use esta opção para limpar o cache e baixar os arquivos do app novamente caso ele não abra ou a atualização falhe"
  },
  "utilities_factory_reset": {
    "title": "Restaurar padrões",
    "body": "Apaga suas listas personalizadas e configurações. Exporte um backup antes de continuar"
  },
  "radial_intensity": {
    "title": "Intensidade do Radial",
    "body": "Ajuste de 1 a 9 o arredondamento dos cantos do bloco da espiada. O nível 5 mantém o comportamento original, os níveis menores são mais discretos e os maiores mais visíveis. Veja a diferença na prévia, o ajuste é salvo imediatamente. A velocidade da animação e os cantos da forçagem não mudam"
  },
  "peek_system": {
    "title": "Sistema de espiada",
    "body": "Escolha o sinal que indica o último item tocado. Para manter a grade sem pistas, selecione Só histórico de espiadas e deslize para baixo para consultar"
  },
  "peek_shuffle_limit": {
    "title": "Duração da espiada",
    "body": "Escolha por quantos embaralhamentos a pista fica visível. Na opção ilimitada, a próxima escolha substitui a anterior"
  },
  "arm_trigger_count": {
    "title": "Toques para ativar a forçagem",
    "body": "No modo completo, toque em Embaralhar o número de vezes definido sem selecionar blocos entre os toques. O padrão é quatro"
  },
  "stealth_force": {
    "title": "Forçagem discreta",
    "body": "Ao selecionar o bloco, as duas cópias do item forçado também mudam nas primeiras fileiras"
  },
  "haptic_feedback": {
    "title": "Resposta tátil",
    "body": "Ative a vibração de confirmação nos aparelhos e navegadores compatíveis"
  },
  "ps_mode": {
    "title": "Modo PS",
    "body": "Desenhe a letra P na grade para consultar o histórico de espiadas ou a letra S para abrir os ajustes"
  },
  "shake_shuffle": {
    "title": "Agitar para embaralhar",
    "body": "Agite o celular para misturar a grade nos temas compatíveis. Se o navegador pedir acesso aos sensores de movimento, permita para usar o gesto"
  },
  "quinta_set_size": {
    "title": "Tamanho do grupo no Quinta",
    "body": "Selecione a quantidade de objetos que você vai usar na contagem do Quinta"
  },
  "resequence_themes": {
    "title": "Reordenar temas",
    "body": "Arraste os temas ou use as setas para definir a ordem de navegação. Oculte os que não usa e deixe ao menos um visível"
  },
  "tilt_settings": {
    "title": "Ajustes do TILT",
    "body": "Escolha entre apontar com o celular ou deixar a seleção percorrer a grade automaticamente. Ajuste a sensibilidade antes de se apresentar"
  },
  "fullscreen": {
    "title": "Tela cheia",
    "body": "Oculta os controles do navegador quando há suporte. No iPhone, abra o app pelo ícone da Tela de Início"
  },
  "configure_shuffle_button": {
    "title": "Configurar botão Embaralhar",
    "body": "Personalize o texto, o símbolo e a cor do botão sem mudar sua função"
  },
  "animations": {
    "title": "Animações",
    "body": "Ative ou desative a animação ao embaralhar a grade"
  },
  "text_theme_size": {
    "title": "Tamanho do texto",
    "body": "Ajuste o tamanho das palavras nos temas de texto"
  },
  "icon_size": {
    "title": "Tamanho dos ícones",
    "body": "Ajuste o tamanho dos símbolos dentro dos blocos"
  },
  "grid_tiles": {
    "title": "Blocos da grade",
    "body": "Escolha se quer ver mais ou menos blocos nos temas compatíveis"
  },
  "button_appearance_type": {
    "title": "Tipo de botão",
    "body": "Exiba a palavra Embaralhar, um ícone ou um texto de sua escolha"
  },
  "button_custom_text": {
    "title": "Texto personalizado",
    "body": "Escolha Texto personalizado e digite uma legenda curta para caber no botão"
  },
  "button_visual_style": {
    "title": "Estilo do botão",
    "body": "Selecione a cor do botão ou volte ao estilo padrão"
  }
};

export function getSettingsOptionHelp(id) {
  return topics[id] || null;
}
