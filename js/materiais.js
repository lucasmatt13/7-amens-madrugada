
const MATERIAIS = {
  'guia-rapido': {
    kicker: '7 Améns da Madrugada · Material Complementar',
    titulo: 'Guia Rápido',
    subtitulo: 'As regras da jornada, antes de começar',
    descricao: 'O mesmo guia da Introdução: regras da jornada, preparação e os 7 Améns, para consultar sempre que precisar.',
    materialPdf: 'assets/pdfs/7-amens-comece-aqui-premium-revisado.pdf',
    materialLabel: 'Baixar PDF do guia',
    // Conteúdo completo puxado da Introdução (DIAS[0].guiaPage) abaixo
    guiaPage: null,
  },

  'pai-nosso': {
    kicker: '7 Améns da Madrugada · Material Complementar',
    titulo: 'Pai Nosso Completo',
    subtitulo: 'A oração completa, pra acessar quando quiser',
    temVideo: true,
    videoId: '',
    videoEmbed: {
      html: '<div class="svp" data-src="assets/video/dia-1.mp4" data-poster="assets/video/dia-1.jpg"><video class="svp-v" preload="metadata" playsinline webkit-playsinline muted></video><button class="svp-cover" type="button" aria-label="Ouvir do início"><span class="svp-peace">Que a paz do Senhor esteja com você</span><span class="svp-hint">Toque para ouvir com áudio</span><span class="svp-cta"><span class="svp-tri"></span>Ouvir do início</span></button><button class="svp-tap" type="button" aria-label="Pausar ou continuar"></button><div class="svp-bar"><i></i></div><div class="svp-car" aria-hidden="true"></div></div>',
      scriptSrc: ''
    },
    materialPdf: 'assets/pdfs/pai-nosso-completo-premium.pdf',
    materialLabel: 'Acessar Material de Apoio',
    audioUrl: 'assets/audio/dia-01-oracao.mp3',
    materialExtraPdf: 'assets/pdfs/traducao-lado-a-lado.pdf',
    materialExtraLabel: 'Manuscrito Digital em Aramaico',
    oracao: {
      abertura: 'Em nome do Pai, do Filho e do Espírito Santo. Amém.',
      blocos: [
        'Pai Nosso, que estais no Céu,\nsantificado seja o vosso nome;',
        'venha a nós o vosso Reino;\nseja feita a vossa vontade,\nassim na Terra como no Céu.',
        'O pão nosso de cada dia nos dai hoje;\nperdoai as nossas ofensas,',
        'assim como nós perdoamos\na quem nos tem ofendido;',
        'e não nos deixeis cair em tentação,\nmas livrai-nos do mal.',
        'Porque vosso é o Reino, o poder e a glória, agora e sempre.',
        'Eu recebo, Senhor, as bênçãos que já preparastes para mim.\nAbro o meu coração para tudo aquilo que vem do Teu amor.\nHoje eu não peço mais pela metade — eu recebo por inteiro.',
        'Que a Tua paz habite em mim, hoje e todos os dias da minha vida.\nEu me entrego. Eu confio. Eu recebo.'
      ],
      fechamento: 'Amém.'
    },
  },
};

// Reusa o guia completo da Introdução (origem do conteúdo)
if (typeof DIAS !== 'undefined' && DIAS[0] && DIAS[0].guiaPage) {
  MATERIAIS['guia-rapido'].guiaPage = DIAS[0].guiaPage;
}
