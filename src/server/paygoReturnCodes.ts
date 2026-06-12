export type PayGoReturnCategory = "success" | "pending" | "host" | "library" | "pinpad" | "offline" | "protection" | "unknown";

export interface PayGoReturnCodeInfo {
  code: number;
  constant: string;
  description: string;
  category: PayGoReturnCategory;
  action: string;
}

const returnCodes = new Map<number, PayGoReturnCodeInfo>(
  [
    [0, "PWRET_OK", "Operacao bem-sucedida.", "success", "Seguir o fluxo normal."],
    [-2599, "PWRET_FROMHOSTPENDTRN", "Existe uma transacao pendente; confirmar ou desfazer atraves de PW_iConfirmation.", "pending", "Resolver a pendencia antes de iniciar nova venda."],
    [-2598, "PWRET_FROMHOSTPOSAUTHERR", "Falha de autenticacao do ponto de captura com a infraestrutura do PayGo.", "host", "Validar habilitacao do PDC, CNPJ e credenciais com a PayGo."],
    [-2597, "PWRET_FROMHOSTUSRAUTHERR", "Falha de autenticacao do usuario.", "host", "Validar usuario/senha tecnica ou lojista."],
    [-2596, "PWRET_FROMHOST", "Erro retornado pela infraestrutura do PayGo.", "host", "Verificar PWINFO_RESULTMSG e logs da PGWebLib."],
    [-2595, "PWRET_TLVERR", "Falha de comunicacao com a infraestrutura do PayGo (codificacao da mensagem).", "host", "Verificar parametros enviados e versao/configuracao da biblioteca."],
    [-2594, "PWRET_SRVINVPARAM", "Falha de comunicacao com a infraestrutura do PayGo (parametro invalido).", "host", "Revisar parametros obrigatorios e valores enviados."],
    [-2593, "PWRET_REQPARAM", "Falha de comunicacao com a infraestrutura do PayGo (falta parametro obrigatorio).", "host", "Adicionar os parametros solicitados pelo fluxo operacional."],
    [-2592, "PWRET_HOSTCONNUNK", "Erro interno da biblioteca (conexao ao host).", "host", "Reiniciar o host PayGo e verificar conectividade."],
    [-2591, "PWRET_INTERNALERR", "Erro interno da biblioteca.", "library", "Consultar logs e validar instalacao/versao da PGWebLib."],
    [-2590, "PWRET_BLOCKED", "O ponto de captura foi bloqueado para uso.", "host", "Contatar a PayGo para desbloqueio do PDC."],
    [-2589, "PWRET_FROMHOSTTRNNFOUND", "A transacao referenciada nao foi encontrada.", "host", "Validar referencias usadas em cancelamento/confirmacao."],
    [-2588, "PWRET_PARAMSFILEERR", "Inconsistencia dos parametros de operacao recebidos da infraestrutura do PayGo.", "host", "Executar configuracao/atualizacao do PDC."],
    [-2587, "PWRET_NOCARDENTMODE", "O PDC nao tem capacidade para os tipos de entrada de cartao especificados.", "host", "Validar habilitacao de pinpad/AppPGWebLib e capacidades do PDC."],
    [-2586, "PWRET_INVALIDVIRTMERCH", "Codigo de afiliacao invalido.", "host", "Validar estabelecimento/adquirente no cadastro PayGo."],
    [-2585, "PWRET_HOSTTIMEOUT", "Tempo de resposta da infraestrutura do PayGo esgotado.", "host", "Tentar novamente e verificar rede/firewall/Warsaw."],
    [-2584, "PWRET_CONFIGREQUIRED", "Erro de configuracao; e necessario acionar a funcao de configuracao.", "host", "Executar configuracao/instalacao do ponto de captura."],
    [-2583, "PWRET_HOSTCONNERR", "Falha de conexao a infraestrutura do PayGo.", "host", "Verificar internet, DNS, firewall e endpoint PayGo."],
    [-2582, "PWRET_HOSTCONNLOST", "A conexao com a infraestrutura do PayGo foi interrompida.", "host", "Tentar novamente; se repetir, verificar rede/firewall/Warsaw/TLS."],
    [-2581, "PWRET_FILEERR", "Falha no acesso aos arquivos da biblioteca de integracao.", "library", "Verificar permissoes no diretorio de trabalho da PGWebLib."],
    [-2580, "PWRET_PINPADERR", "Falha de comunicacao com o pinpad (aplicacao).", "pinpad", "Verificar pinpad, porta COM/USB e drivers."],
    [-2579, "PWRET_MAGSTRIPEERR", "Formato de tarja magnetica nao reconhecido.", "pinpad", "Tentar outra leitura ou outro meio de captura."],
    [-2578, "PWRET_PPCRYPTERR", "Falha de comunicacao segura com o pinpad.", "pinpad", "Reiniciar pinpad e validar carga/chaves."],
    [-2577, "PWRET_SSLCERTERR", "Falha no certificado SSL.", "host", "Validar certificados e instalacao da PGWebLib."],
    [-2576, "PWRET_SSLNCONN", "Falha ao tentar estabelecer conexao SSL.", "host", "Verificar TLS, rede, firewall e Warsaw."],
    [-2574, "PWRET_EMVDENIEDCARD", "Transacao EMV negada pelo cartao.", "offline", "Orientar cliente a usar outro cartao ou forma de pagamento."],
    [-2573, "PWRET_EMVDENIEDHOST", "Transacao EMV negada pelo host.", "host", "Exibir mensagem da PayGo e orientar outra forma de pagamento."],
    [-2559, "PWRET_INVALIDCPFCNPJ", "CPF ou CNPJ invalido.", "host", "Corrigir CPF/CNPJ enviado."],
    [-2556, "PWRET_QRCODEERR", "Erro no processamento do QR Code.", "host", "Tentar novamente ou usar outra forma de pagamento."],
    [-2555, "PWRET_QRCODENOTSUPPORTED", "QR Code nao suportado pelo terminal.", "host", "Validar suporte do terminal/PDC ao QR Code."],
    [-2554, "PWRET_QRCODENOTFOUND", "QR Code nao encontrado.", "host", "Repetir a transacao ou usar outra forma de pagamento."],
    [-2553, "PWRET_DEFAULT_COMM_ERROR", "Erro generico de comunicacao.", "host", "Verificar rede e logs da PGWebLib."],
    [-2552, "PWRET_CTLSMAGSTRIPENOTALLOW", "Aplicacao nao permite fallback contactless.", "offline", "Usar chip/tarja conforme orientacao do terminal."],
    [-2551, "PWRET_PARAMSFILEERRSIZE", "Erro de tamanho do arquivo de parametros.", "library", "Atualizar/configurar parametros da PGWebLib."],
    [-2499, "PWRET_INVPARAM", "Parametro invalido passado a funcao.", "library", "Revisar assinatura e parametros da chamada."],
    [-2498, "PWRET_NOTINST", "Ponto de Captura nao instalado.", "library", "Executar instalacao/configuracao do PDC."],
    [-2497, "PWRET_MOREDATA", "Ainda existem dados a capturar.", "library", "Continuar o loop de captura."],
    [-2496, "PWRET_NODATA", "A informacao solicitada nao esta disponivel.", "library", "Validar se o dado e aplicavel ao fluxo."],
    [-2495, "PWRET_DISPLAY", "A automacao deve apresentar uma mensagem ao operador.", "library", "Exibir mensagem e continuar o loop."],
    [-2494, "PWRET_INVCALL", "Funcao chamada no momento incorreto.", "library", "Revisar ordem do fluxo operacional."],
    [-2493, "PWRET_NOTHING", "Nada a fazer, continuar o processamento.", "library", "Continuar o loop."],
    [-2492, "PWRET_BUFOVFLW", "Area de memoria insuficiente.", "library", "Aumentar buffer usado na chamada."],
    [-2491, "PWRET_CANCEL", "Operacao cancelada pelo operador.", "pinpad", "Marcar transacao como cancelada."],
    [-2490, "PWRET_TIMEOUT", "Tempo limite excedido para acao do operador.", "pinpad", "Orientar nova tentativa."],
    [-2489, "PWRET_PPNOTFOUND", "Pinpad nao encontrado na busca efetuada.", "pinpad", "Verificar conexao USB/COM e driver do pinpad."],
    [-2488, "PWRET_TRNNOTINIT", "Nao foi chamada a funcao PW_iNewTransac.", "library", "Revisar ciclo de transacao e estado da DLL."],
    [-2487, "PWRET_DLLNOTINIT", "Nao foi chamada a funcao PW_iInit.", "library", "Inicializar a PGWebLib antes da operacao."],
    [-2486, "PWRET_FALLBACK", "Erro no cartao magnetico; aceitar cartao digitado se habilitado.", "pinpad", "Acionar captura digitada quando permitida."],
    [-2485, "PWRET_WRITERR", "Falha de gravacao no diretorio de trabalho.", "library", "Verificar permissoes do diretorio da PGWebLib."],
    [-2484, "PWRET_PPCOMERR", "Falha na comunicacao com o pinpad (protocolo).", "pinpad", "Reiniciar pinpad e validar porta COM/USB."],
    [-2483, "PWRET_NOMANDATORY", "Parametro obrigatorio nao foi adicionado.", "library", "Adicionar todos os parametros solicitados por PW_iExecTransac."],
    [-2480, "PWRET_OFFNOCARDENTMODE", "Nenhum meio de captura habilitado.", "offline", "Habilitar pinpad/digitado conforme o PDC."],
    [-2479, "PWRET_OFFINVCARDENTMODE", "Meio de captura utilizado nao esta habilitado.", "offline", "Validar capacidades e tipos de entrada do PDC."],
    [-2478, "PWRET_OFFNOTABLECARDRANGE", "Nao existe tabela de cartao para o range inserido.", "offline", "Atualizar tabelas/configuracao do PayGo."],
    [-2477, "PWRET_OFFNOTABLEPRODUCT", "Nao existe tabela de produto para a transacao.", "offline", "Atualizar parametros/produtos do PDC."],
    [-2475, "PWRET_OFFNOCARDFULLPAN", "Falha obtendo o numero do cartao.", "offline", "Repetir captura ou usar outro cartao."],
    [-2474, "PWRET_OFFINVCARDEXPDT", "Data de validade do cartao invalida.", "offline", "Repetir captura ou usar outro cartao."],
    [-2473, "PWRET_OFFCARDEXP", "Cartao expirado.", "offline", "Usar outro cartao."],
    [-2470, "PWRET_OFFCHIPMANDATORY", "Transacao com chip e mandatoria.", "offline", "Inserir chip em vez de tarja/contactless."],
    [-2469, "PWRET_OFFINVCARD", "Cartao invalido.", "offline", "Usar outro cartao."],
    [-2467, "PWRET_OFFINVAMOUNT", "Valor invalido.", "offline", "Corrigir valor da transacao."],
    [-2466, "PWRET_OFFGREATERAMNT", "Valor excede o maximo permitido.", "offline", "Reduzir valor ou usar outra forma de pagamento."],
    [-2465, "PWRET_OFFLOWERAMNT", "Valor nao atinge o minimo permitido.", "offline", "Corrigir valor ou usar outra forma de pagamento."],
    [-2462, "PWRET_OFFINVCARDTYPE", "Tipo de cartao invalido.", "offline", "Validar debito/credito e cartao usado."],
    [-2461, "PWRET_OFFINVFINTYPE", "Tipo de financiamento invalido.", "offline", "Validar forma de parcelamento."],
    [-2460, "PWRET_OFFINVINST", "Numero de parcelas invalido.", "offline", "Corrigir parcelas."],
    [-2457, "PWRET_OFFMANDATORYCVV", "Codigo de seguranca do cartao obrigatorio.", "offline", "Capturar CVV quando permitido."],
    [-2454, "PWRET_OFFNOFALLBACK", "Fallback nao permitido.", "offline", "Usar meio de captura permitido."],
    [-2453, "PWRET_OFFNOPINPAD", "PIN-Pad nao encontrado.", "pinpad", "Verificar conexao e configuracao do pinpad."],
    [-2451, "PWRET_OFFTRNNEEDPP", "Transacao necessita de pinpad.", "pinpad", "Habilitar/conectar pinpad."],
    [-2450, "PWRET_OFFCARDNACCEPT", "Cartao nao aceito.", "offline", "Usar outro cartao ou forma de pagamento."],
    [-2432, "PWRET_NOPINPAD", "PIN-Pad nao encontrado.", "pinpad", "Verificar porta USB/COM e driver."],
    [-2429, "PWRET_ABECSERRCOM", "PIN-Pad incompatível.", "pinpad", "Validar modelo/firmware suportado."],
    [-2423, "PWRET_PPABORT", "Falha ao abortar comando PIN-Pad.", "pinpad", "Reiniciar pinpad/aplicacao se persistir."],
    [-2421, "PWRET_PPERRTREATMENT", "Erro de tratamento PIN-Pad.", "pinpad", "Verificar firmware/carga do pinpad."],
    [-2420, "PWRET_INVPAYMENTMODE", "Modalidade de pagamento invalida.", "offline", "Corrigir forma de pagamento."],
    [-2419, "PWRET_OFFINVALIDOPER", "Operacao selecionada nao esta disponivel.", "offline", "Selecionar operacao habilitada no PDC."],
    [-2415, "PWRET_PROTECTOFF", "Erro de protecao nao ativa.", "protection", "Verificar Warsaw/protecao PayGo."],
    [-2414, "PWRET_INVLIBPATH", "Lib nao carregada a partir da variavel de ambiente.", "library", "Validar caminho e variaveis da PGWebLib."]
  ].map(([code, constant, description, category, action]) => [
    code as number,
    { code: code as number, constant: constant as string, description: description as string, category: category as PayGoReturnCategory, action: action as string }
  ])
);

export function lookupPayGoReturnCode(code: number | undefined): PayGoReturnCodeInfo | undefined {
  if (typeof code !== "number") return undefined;
  const exact = returnCodes.get(code);
  if (exact) return exact;

  if (code <= -2200 && code >= -2299) {
    return {
      code,
      constant: "PWRET_PPS_XXX",
      description: "Erro retornado pela biblioteca de pinpad.",
      category: "pinpad",
      action: "Consultar logs do pinpad e validar comunicacao/modelo/firmware."
    };
  }

  return undefined;
}

export function formatPayGoReturnCode(code: number | undefined): string {
  const info = lookupPayGoReturnCode(code);
  if (!info) return typeof code === "number" ? `ret=${code}` : "";
  return `${info.constant} ret=${info.code}: ${info.description} Acao: ${info.action}`;
}
