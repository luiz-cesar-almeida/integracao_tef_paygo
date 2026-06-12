# PayGo TEF PinPad Demo

Este scaffold substitui o fluxo de checkout online por um fluxo de PDV para PayGo TEF presencial com pinpad Gertec PPC 930.

## Como executar

```bash
npm install
npm run dev
```

Acesse `http://localhost:5177`.

## Fluxo implementado

1. O PDV cria o pagamento com valor, forma e parcelas.
2. O servidor local serializa o acesso ao pinpad com um lock.
3. O pagamento muda para `ENVIADA_AO_TEF` e `AGUARDANDO_PINPAD`.
4. O adapter PayGo retorna aprovado, negado, timeout ou erro.
5. Se aprovado, o sistema salva a venda antes de confirmar a transacao.
6. Se a persistencia falhar, o sistema chama desfazimento no PayGo.
7. Se a persistencia funcionar, o sistema confirma a transacao.

## Onde conectar o SDK real

Use `RealPayGoTefAdapter` em `src/server/index.ts`.

O adapter real chama `scripts/paygo-bridge.ps1`, que compila um pequeno bridge C# em memoria via PowerShell e acessa `PGWebLib.dll`.

Antes de vender, teste apenas a inicializacao da DLL:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\paygo-bridge.ps1 -Action commtest
```

Retorno esperado:

```json
{"ok":true,"status":"initialized","message":"PGWebLib inicializada"}
```

Se a DLL estiver em outro local, defina:

```powershell
$env:PAYGO_DLL_PATH="C:\Program Files (x86)\PayGo\PGWebLib\x64\PGWebLib.dll"
```

A ativacao/configuracao do Ponto de Captura deve ser feita fora desta aplicacao, pelo PayGo/instalador/configurador fornecido pela PayGo.

## Testes manuais uteis

- Valor normal, por exemplo `129,90`: aprova.
- Valor `9,99`: simula transacao negada.
- ID da venda `FALHA_BANCO`: aprova no TEF e depois desfaz por falha simulada ao salvar.

## Observacoes para producao

- Substitua `PaymentRepository` por banco real.
- Faça a gravacao da venda e do pagamento aprovado em uma transacao atomica.
- Nunca confirme no PayGo antes do commit do banco.
- Implemente logs de auditoria para todos os eventos TEF.
- Trate desconexao do PPC 930, timeout, cancelamento do operador e queda de energia.
- O navegador nao deve falar diretamente com a DLL ou porta COM; mantenha um servico local/desktop.
