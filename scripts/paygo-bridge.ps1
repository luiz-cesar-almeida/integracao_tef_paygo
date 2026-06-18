param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("sale", "confirm", "undo", "commtest", "install", "admin", "host")]
  [string] $Action,

  [string] $DllPath = "C:\Program Files (x86)\PayGo\PGWebLib\x64\PGWebLib.dll",
  [string] $WorkingDir = "C:\Program Files (x86)\PayGo\PGWebLib\x64",
  [string] $SaleId = "",
  [int] $AmountInCents = 0,
  [string] $Method = "DEBITO",
  [int] $Installments = 1,
  [string] $PaygoMenuChoice = "",
  [string] $CaptureValuesBase64 = "",
  [string] $ConfirmationJsonBase64 = "",
  [string] $UndoReason = "",
  [string] $CpfCnpj = "",
  [string] $PontoDeCaptura = "",
  [string] $Ambiente = "",
  [string] $SenhaTecnica = "",
  [string] $UsePinpad = "1",
  [string] $PinpadPort = ""
)

$ErrorActionPreference = "Stop"

$source = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;

public static class PayGoBridge
{
    private static IntPtr _dll = IntPtr.Zero;
    private static bool _initialized = false;

    private const short PWRET_OK = 0;
    private const short PWRET_FROMHOSTPENDTRN = -2599;
    private const short PWRET_MOREDATA = -2497;
    private const short PWRET_NODATA = -2496;
    private const short PWRET_DISPLAY = -2495;
    private const short PWRET_NOTHING = -2493;
    private const short PWRET_CANCEL = -2491;
    private const short PWRET_TIMEOUT = -2490;
    private const short PWRET_PPNOTFOUND = -2489;
    private const short PWRET_FALLBACK = -2486;
    private const short BRIDGE_AUTHORIZED_AFTER_REMOVE_TIMEOUT = 1;
    private const short BRIDGE_ADMIN_OPERATION_SELECTED = 2;
    private const short BRIDGE_ADMIN_OPERATION_FINISHED = 3;

    private const byte PWOPER_SALE = 0x21;
    private const byte PWOPER_INSTALL = 0x01;
    private const byte PWOPER_ADMIN = 0x20;

    private const ushort PWINFO_AUTNAME = 0x15;
    private const ushort PWINFO_AUTVER = 0x16;
    private const ushort PWINFO_AUTDEV = 0x17;
    private const ushort PWINFO_AUTIP = 0x05;
    private const ushort PWINFO_AUTPORT = 0x07;
    private const ushort PWINFO_POSID = 0x11;
    private const ushort PWINFO_DESTTCPIP = 0x1B;
    private const ushort PWINFO_MERCHCNPJCPF = 0x1C;
    private const ushort PWINFO_AUTCAP = 0x24;
    private const ushort PWINFO_TOTAMNT = 0x25;
    private const ushort PWINFO_CURRENCY = 0x26;
    private const ushort PWINFO_CURREXP = 0x27;
    private const ushort PWINFO_FISCALREF = 0x28;
    private const ushort PWINFO_CARDTYPE = 0x29;
    private const ushort PWINFO_FINTYPE = 0x3B;
    private const ushort PWINFO_INSTALLMENTS = 0x3C;
    private const ushort PWINFO_RESULTMSG = 0x42;
    private const ushort PWINFO_CNFREQ = 0x43;
    private const ushort PWINFO_AUTHCODE = 0x46;
    private const ushort PWINFO_RCPTFULL = 0x52;
    private const ushort PWINFO_RCPTMERCH = 0x53;
    private const ushort PWINFO_RCPTCHOLDER = 0x54;
    private const ushort PWINFO_RCPTCHSHORT = 0x55;
    private const ushort PWINFO_TRNORIGDATE = 0x57;
    private const ushort PWINFO_TRNORIGNSU = 0x58;
    private const ushort PWINFO_TRNORIGAMNT = 0x60;
    private const ushort PWINFO_TRNORIGAUTH = 0x62;
    private const ushort PWINFO_TRNORIGREQNUM = 0x72;
    private const ushort PWINFO_TRNORIGTIME = 0x73;
    private const ushort PWINFO_TRNORIGLOCREF = 0x78;
    private const ushort PWINFO_CARDNAME = 0x4B;
    private const ushort PWINFO_AUTHSYST = 0x35;
    private const ushort PWINFO_VIRTMERCH = 0x36;
    private const ushort PWINFO_REQNUM = 0x32;
    private const ushort PWINFO_AUTLOCREF = 0x44;
    private const ushort PWINFO_AUTEXTREF = 0x45;
    private const ushort PWINFO_AUTHMNGTUSER = 0xF5;
    private const ushort PWINFO_AUTHTECHUSER = 0xF6;
    private const ushort PWINFO_AUTHPOSQRCODE = 0x1F77;
    private const ushort PWINFO_DSPQRPREF = 0x7F50;
    private const ushort PWINFO_PAYMNTTYPE = 0x1F21;
    private const ushort PWINFO_TRNORIGAUTHCODE = 0xFE;
    private const ushort PWINFO_USINGPINPAD = 0x7F01;
    private const ushort PWINFO_PPCOMMPORT = 0x7F02;
    private const ushort PWINFO_PNDAUTHSYST = 0x7F05;
    private const ushort PWINFO_PNDVIRTMERCH = 0x7F06;
    private const ushort PWINFO_PNDREQNUM = 0x7F07;
    private const ushort PWINFO_PNDAUTLOCREF = 0x7F08;
    private const ushort PWINFO_PNDAUTEXTREF = 0x7F09;

    private const uint PWCNF_CNF_AUTO = 0x00000121;
    private const uint PWCNF_CNF_MANU_AUT = 0x00003221;
    private const uint PWCNF_REV_MANU_AUT = 0x00003231;
    private const uint PWCNF_REV_DISP_AUT = 0x00023131;

    private const byte PWDAT_CARDINF = 3;
    private const byte PWDAT_MENU = 1;
    private const byte PWDAT_TYPED = 2;
    private const byte PWDAT_PPENTRY = 5;
    private const byte PWDAT_PPENCPIN = 6;
    private const byte PWDAT_CARDOFF = 9;
    private const byte PWDAT_CARDONL = 10;
    private const byte PWDAT_PPCONF = 11;
    private const byte PWDAT_BARCODE = 12;
    private const byte PWDAT_PPREMCRD = 13;
    private const byte PWDAT_PPGENCMD = 14;
    private const byte PWDAT_PPDATAPOSCNF = 16;
    private const byte PWDAT_USERAUTH = 17;
    private const byte PWDAT_DSPCHECKOUT = 18;
    private const byte PWDAT_TSTKEY = 19;
    private const byte PWDAT_DSPQRCODE = 20;

    private static string _cpfCnpj = "";
    private static string _pontoDeCaptura = "";
    private static string _ambiente = "";
    private static string _senhaTecnica = "";
    private static string _usePinpad = "1";
    private static string _pinpadPort = "";
    private static string _paygoMenuChoice = "";
    private static string _eventId = "";
    private static byte _currentOperation = 0;
    private static byte _selectedAdminOperation = 0;
    private static int _interactionSeq = 0;
    private static bool _qrCodeInteractionShown = false;
    private static Dictionary<string, string> _captureValues = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public struct PW_GetData
    {
        public ushort wIdentificador;
        public byte bTipoDeDado;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szPrompt;
        public byte bNumOpcoesMenu;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 40)]
        public TextoMenu[] vszTextoMenu;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 40)]
        public ValorMenu[] vszValorMenu;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 41)]
        public string szMascaraDeCaptura;
        public byte bTiposEntradaPermitidos;
        public byte bTamanhoMinimo;
        public byte bTamanhoMaximo;
        public int ulValorMinimo;
        public int ulValorMaximo;
        public byte bOcultarDadosDigitados;
        public byte bValidacaoDado;
        public byte bAceitaNulo;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 41)]
        public string szValorInicial;
        public byte bTeclasDeAtalho;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szMsgValidacao;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szMsgConfirmacao;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szMsgDadoMaior;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szMsgDadoMenor;
        public byte bCapturarDataVencCartao;
        public int ulTipoEntradaCartao;
        public byte bItemInicial;
        public byte bNumeroCapturas;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 84)]
        public string szMsgPrevia;
        public byte bTipoEntradaCodigoBarras;
        public byte bOmiteMsgAlerta;
        public byte bStartFromLeft;
        public byte bNotificarCancelamento;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public struct TextoMenu
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 41)]
        public string szTextoMenu;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public struct ValorMenu
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
        public string szValorMenu;
    }

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iInit_(string pszWorkingDir);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iNewTransac_(byte bOper);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iAddParam_(ushort wParam, string pszValue);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iExecTransac_([Out] PW_GetData[] vstParam, ref short piNumParam);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iGetResult_(short iInfo, [Out] StringBuilder pszData, uint ulDataSize);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iConfirmation_(uint ulResult, string pszReqNum, string pszLocRef, string pszExtRef, string pszVirtMerch, string pszAuthSyst);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPEventLoop_([Out] StringBuilder pszDisplay, uint ulDisplaySize);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPAbort_();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPGetCard_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPGetPIN_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPGetData_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPGoOnChip_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPFinishChip_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPConfirmData_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPRemoveCard_();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPGenericCMD_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPPositiveConfirmation_(ushort uiIndex);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate short PW_iPPTestKey_(ushort uiIndex);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr LoadLibrary(string lpFileName);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GetProcAddress(IntPtr hModule, string procName);

    public static string Sale(string dllPath, string workingDir, string saleId, int amountInCents, string method, int installments, string paygoMenuChoice, string captureValuesBase64)
    {
        try
        {
            _paygoMenuChoice = paygoMenuChoice ?? "";
            _captureValues = ParseCaptureValues(captureValuesBase64);
            _currentOperation = PWOPER_SALE;
            _selectedAdminOperation = 0;
            _qrCodeInteractionShown = false;
            EmitEvent("INFO", "Iniciando venda PayGo TEF");

            Load(dllPath);
            short ret = Init(workingDir);
            if (ret != PWRET_OK) return Error("PW_iInit", ret);

            ret = Fn<PW_iNewTransac_>("PW_iNewTransac")(PWOPER_SALE);
            if (ret != PWRET_OK) return Error("PW_iNewTransac", ret);

            Add(PWINFO_AUTNAME, "PDV");
            Add(PWINFO_AUTVER, "1.0.0");
            Add(PWINFO_AUTDEV, "PayGo");
            Add(PWINFO_AUTCAP, method == "PIX_TEF" ? "399" : "452"); // valor fixo + vias diferenciadas + remocao cartao + display/QR checkout
            Add(PWINFO_TOTAMNT, amountInCents.ToString());
            Add(PWINFO_CURRENCY, "986");
            Add(PWINFO_CURREXP, "2");
            Add(PWINFO_FISCALREF, saleId);

            if (method == "CREDITO")
            {
                Add(PWINFO_DSPQRPREF, "2");
                Add(PWINFO_CARDTYPE, "1");
                Add(PWINFO_FINTYPE, installments > 1 ? "4" : "1");
                Add(PWINFO_INSTALLMENTS, Math.Max(1, installments).ToString());
                Add(PWINFO_PAYMNTTYPE, "1");
            }
            else if (method == "DEBITO")
            {
                Add(PWINFO_DSPQRPREF, "2");
                Add(PWINFO_CARDTYPE, "2");
                Add(PWINFO_FINTYPE, "1");
                Add(PWINFO_PAYMNTTYPE, "1");
            }
            else if (method == "PIX_TEF")
            {
                Add(PWINFO_DSPQRPREF, "1");
                Add(PWINFO_PAYMNTTYPE, "8");
            }
            else
            {
                Add(PWINFO_DSPQRPREF, "2");
            }

            ret = ExecLoop();
            if (ret == BRIDGE_AUTHORIZED_AFTER_REMOVE_TIMEOUT)
            {
                EmitEvent("APPROVED", "Transacao autorizada. Finalizando fluxo do pinpad.");
                return Json("approved", true, First(Result(PWINFO_RESULTMSG), "Transacao autorizada"), PWRET_OK, ResultsJson(true));
            }

            if (ret == PWRET_FROMHOSTPENDTRN)
            {
                return Json("pendingConfirmation", false, "Existe transacao pendente de confirmacao no PayGo", ret, PendingResultsJson());
            }

            if (ret != PWRET_OK)
            {
                string resultMessage = Result(PWINFO_RESULTMSG);
                if (ret == -2582)
                {
                    EmitEvent("ERROR", "Queda de conexao com o host PayGo. Transacao sem autorizacao.");
                }

                if (ret == PWRET_CANCEL)
                {
                    EmitEvent("DENIED", "PayGo confirmou o cancelamento da operacao");
                    return Json("denied", false, First(resultMessage, "Operacao cancelada na PayGo"), ret, ResultsJson(false));
                }

                if (ret == PWRET_TIMEOUT && IsAuthorizedMessage(resultMessage))
                {
                    AbortPinpad();
                    EmitEvent("APPROVED", "Transacao autorizada. Timeout apenas na finalizacao do pinpad.");
                    return Json("approved", true, resultMessage, ret, ResultsJson(true));
                }

                EmitEvent("DENIED", First(resultMessage, "Transacao nao aprovada pelo PayGo"));
                return Json("denied", false, resultMessage, ret, ResultsJson(false));
            }

            EmitEvent("APPROVED", "Transacao autorizada pelo PayGo");
            return Json("approved", true, Result(PWINFO_RESULTMSG), ret, ResultsJson(true));
        }
        catch (Exception ex)
        {
            return "{\"ok\":false,\"status\":\"error\",\"message\":\"" + Esc(ex.Message) + "\"}";
        }
    }

    public static string Operation(string dllPath, string workingDir, byte operation, string cpfCnpj, string pontoDeCaptura, string ambiente, string senhaTecnica, string usePinpad, string pinpadPort)
    {
        try
        {
            _cpfCnpj = Digits(cpfCnpj);
            _pontoDeCaptura = pontoDeCaptura ?? "";
            _ambiente = ambiente ?? "";
            _senhaTecnica = senhaTecnica ?? "";
            _usePinpad = operation == PWOPER_INSTALL ? (String.IsNullOrWhiteSpace(usePinpad) ? "1" : usePinpad) : "";
            _pinpadPort = operation == PWOPER_INSTALL ? NormalizePinpadPort(pinpadPort) : "";
            _selectedAdminOperation = 0;

            Load(dllPath);
            short ret = Init(workingDir);
            if (ret != PWRET_OK) return Error("PW_iInit", ret);

            ret = ExecuteOperation(operation);
            if (ret == BRIDGE_ADMIN_OPERATION_SELECTED)
            {
                byte selectedOperation = _selectedAdminOperation;
                EmitEvent("INFO", "Executando operacao PayGo selecionada no menu administrativo: " + OperationName(selectedOperation));
                ret = ExecuteOperation(selectedOperation);
            }

            if (ret == BRIDGE_ADMIN_OPERATION_FINISHED)
            {
                EmitEvent("INFO", "Operacao administrativa finalizada pela PayGo");
                return SetupJson("ok", "Operacao PayGo concluida", PWRET_OK, _currentOperation);
            }

            if (ret != PWRET_OK) return Error("PW_iExecTransac", ret);

            if (RequiresConfirmation())
            {
                string confirmationChoice = RequestTransactionConfirmation(_currentOperation);
                uint confirmationStatus = confirmationChoice == "confirm" ? PWCNF_CNF_MANU_AUT : PWCNF_REV_MANU_AUT;
                ret = ConfirmCurrent(confirmationStatus);
                if (ret != PWRET_OK) return Error("PW_iConfirmation", ret);
                EmitEvent("CONFIRMED", confirmationChoice == "confirm" ? "Confirmacao enviada ao PayGo" : "Desfazimento enviado ao PayGo");
            }

            return SetupJson("ok", "Operacao PayGo concluida", ret, _currentOperation);
        }
        catch (Exception ex)
        {
            return "{\"ok\":false,\"status\":\"error\",\"message\":\"" + Esc(ex.Message) + "\"}";
        }
    }

    private static short ExecuteOperation(byte operation)
    {
        _currentOperation = operation;
        short ret = Fn<PW_iNewTransac_>("PW_iNewTransac")(operation);
        if (ret != PWRET_OK) return ret;

        Add(PWINFO_AUTNAME, "PDV");
        Add(PWINFO_AUTVER, "1.0.0");
        Add(PWINFO_AUTDEV, "PayGo");
        Add(PWINFO_AUTCAP, "452");
        Add(PWINFO_DSPQRPREF, "2");

        if (operation == PWOPER_INSTALL)
        {
            AddActivationParams();
        }

        return ExecLoop();
    }

    public static string CommTest(string dllPath, string workingDir)
    {
        try
        {
            Load(dllPath);
            short ret = Init(workingDir);
            if (ret != PWRET_OK) return Error("PW_iInit", ret);
            return "{\"ok\":true,\"status\":\"initialized\",\"message\":\"PGWebLib inicializada\"}";
        }
        catch (Exception ex)
        {
            return "{\"ok\":false,\"status\":\"error\",\"message\":\"" + Esc(ex.Message) + "\"}";
        }
    }

    public static string Confirm(string dllPath, string workingDir, string reqNum, string locRef, string extRef, string virtMerch, string authSyst)
    {
        return Confirmation(dllPath, workingDir, PWCNF_CNF_MANU_AUT, reqNum, locRef, extRef, virtMerch, authSyst);
    }

    public static string Undo(string dllPath, string workingDir, string reqNum, string locRef, string extRef, string virtMerch, string authSyst, string undoReason)
    {
        uint confirmation = String.Equals(undoReason, "dispensingFailure", StringComparison.OrdinalIgnoreCase)
            ? PWCNF_REV_DISP_AUT
            : PWCNF_REV_MANU_AUT;
        return Confirmation(dllPath, workingDir, confirmation, reqNum, locRef, extRef, virtMerch, authSyst);
    }

    private static string Confirmation(string dllPath, string workingDir, uint confirmation, string reqNum, string locRef, string extRef, string virtMerch, string authSyst)
    {
        try
        {
            Load(dllPath);
            short ret = Init(workingDir);
            if (ret != PWRET_OK) return Error("PW_iInit", ret);

            ret = Fn<PW_iConfirmation_>("PW_iConfirmation")(confirmation, reqNum ?? "", locRef ?? "", extRef ?? "", virtMerch ?? "", authSyst ?? "");
            if (ret != PWRET_OK) return Error("PW_iConfirmation", ret);
            EmitEvent("CONFIRMED", confirmation == PWCNF_REV_MANU_AUT ? "Desfazimento enviado ao PayGo" : "Confirmacao enviada ao PayGo");
            return "{\"ok\":true,\"status\":\"confirmed\",\"message\":\"PW_iConfirmation OK\"}";
        }
        catch (Exception ex)
        {
            return "{\"ok\":false,\"status\":\"error\",\"message\":\"" + Esc(ex.Message) + "\"}";
        }
    }

    private static short ExecLoop()
    {
        short count = 0;
        PW_GetData[] data = null;
        DateTime deadline = DateTime.UtcNow.AddMilliseconds(EnvInt("PAYGO_TRANSACTION_TIMEOUT_MS", 600000));

        while (true)
        {
            if (DateTime.UtcNow > deadline) return PWRET_TIMEOUT;

            for (int i = 0; i < count; i++)
            {
                if (DateTime.UtcNow > deadline) return PWRET_TIMEOUT;
                short ret = HandleData(data[i], (ushort)i);
                if (ret != PWRET_OK) return ret;
            }

            count = 9;
            data = NewDataArray(count);
            EmitEvent("INFO", "Processando transacao no PayGo");
            short execRet = Fn<PW_iExecTransac_>("PW_iExecTransac")(data, ref count);

            if (execRet == PWRET_MOREDATA || execRet == PWRET_NOTHING) continue;
            return execRet;
        }
    }

    private static short HandleData(PW_GetData data, ushort index)
    {
        short ret;
        if (data.bTipoDeDado == 0 && data.wIdentificador == 0)
        {
            return PWRET_OK;
        }

            switch (data.bTipoDeDado)
            {
            case PWDAT_MENU:
                return AddMenuChoice(data);
            case PWDAT_TYPED:
                EmitEvent("INFO", "PayGo solicitou captura digitada: " + CaptureDescription(data));
                return AddTypedValue(data, "TYPED");
            case PWDAT_BARCODE:
                EmitEvent("INFO", "PayGo solicitou codigo de barras: " + CaptureDescription(data));
                return AddTypedValue(data, "BARCODE");
            case PWDAT_CARDINF:
                if (data.ulTipoEntradaCartao == 1)
                {
                    EmitEvent("INFO", "PayGo solicitou dados do cartao digitados");
                    return AddTypedValue(data, "CARDINF");
                }
                if (data.ulTipoEntradaCartao == 2 || data.ulTipoEntradaCartao == 3)
                {
                    EmitEvent("PINPAD", "Aguardando cartao no pinpad");
                    ret = Fn<PW_iPPGetCard_>("PW_iPPGetCard")(index);
                    if (ret != PWRET_OK) return ret;
                    ret = PinpadLoop("card");
                    if (ret == PWRET_FALLBACK && data.ulTipoEntradaCartao == 3)
                    {
                        EmitEvent("INFO", "Pinpad solicitou fallback para digitacao do cartao");
                        return AddTypedValue(data, "CARDINF");
                    }
                    return ret;
                }
                return -2499;
            case PWDAT_DSPCHECKOUT:
                string checkoutMessage = First(data.szPrompt, First(data.szValorInicial, "PayGo solicitou exibicao no checkout"));
                EmitEvent("INFO", checkoutMessage);
                if (IsPixQrCheckout(data, checkoutMessage) && !_qrCodeInteractionShown)
                {
                    _qrCodeInteractionShown = true;
                    string checkoutQrCode = First(Result(PWINFO_AUTHPOSQRCODE), data.szValorInicial);
                    EmitEvent("QRCODE", String.IsNullOrWhiteSpace(checkoutQrCode) ? checkoutMessage : checkoutQrCode);
                    ret = Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, "");
                    if (ret != PWRET_OK) return ret;
                    return RequestQrCodeAction(checkoutQrCode) == "__CANCEL__" ? PWRET_CANCEL : PWRET_OK;
                }
                return Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, "");
            case PWDAT_DSPQRCODE:
                string qrCode = First(Result(PWINFO_AUTHPOSQRCODE), data.szValorInicial);
                EmitEvent("QRCODE", String.IsNullOrWhiteSpace(qrCode) ? "PayGo solicitou exibicao de QR Code" : qrCode);
                ret = Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, "");
                if (ret != PWRET_OK) return ret;
                return RequestQrCodeAction(qrCode) == "__CANCEL__" ? PWRET_CANCEL : PWRET_OK;
            case PWDAT_PPENTRY:
                EmitEvent("PINPAD", "Aguardando entrada de dados no pinpad");
                ret = Fn<PW_iPPGetData_>("PW_iPPGetData")(index);
                return ret == PWRET_OK ? PinpadLoop("entry") : ret;
            case PWDAT_PPENCPIN:
                EmitEvent("PINPAD", "Aguardando senha no pinpad");
                ret = Fn<PW_iPPGetPIN_>("PW_iPPGetPIN")(index);
                return ret == PWRET_OK ? PinpadLoop("pin") : ret;
            case PWDAT_CARDOFF:
                EmitEvent("PINPAD", "Processando chip offline");
                ret = Fn<PW_iPPGoOnChip_>("PW_iPPGoOnChip")(index);
                return ret == PWRET_OK ? PinpadLoop("offlineChip") : ret;
            case PWDAT_CARDONL:
                EmitEvent("PINPAD", "Processando chip online");
                ret = Fn<PW_iPPFinishChip_>("PW_iPPFinishChip")(index);
                return ret == PWRET_OK ? PinpadLoop("onlineChip") : ret;
            case PWDAT_PPCONF:
                EmitEvent("PINPAD", "Confirmando dados no pinpad");
                ret = Fn<PW_iPPConfirmData_>("PW_iPPConfirmData")(index);
                return ret == PWRET_OK ? PinpadLoop("confirmData") : ret;
            case PWDAT_PPREMCRD:
                EmitEvent("PINPAD", IsNoCardAdministrativeOperation(_currentOperation) ? "Finalizando operacao administrativa no pinpad" : "Remova o cartao do pinpad");
                ret = Fn<PW_iPPRemoveCard_>("PW_iPPRemoveCard")();
                if (ret != PWRET_OK) return ret;

                if (IsNoCardAdministrativeOperation(_currentOperation))
                {
                    EmitEvent("INFO", "PayGo solicitou remocao/finalizacao de pinpad em operacao sem cartao; encerrando fluxo administrativo");
                    return BRIDGE_ADMIN_OPERATION_FINISHED;
                }

                ret = PinpadLoop("removeCard");
                if (ret == PWRET_TIMEOUT && _currentOperation != PWOPER_SALE)
                {
                    AbortPinpad();
                    EmitEvent("INFO", "Timeout apenas na finalizacao do pinpad; encerrando operacao administrativa");
                    return BRIDGE_ADMIN_OPERATION_FINISHED;
                }
                if (ret == PWRET_TIMEOUT && IsAuthorizedMessage(Result(PWINFO_RESULTMSG)))
                {
                    AbortPinpad();
                    return BRIDGE_AUTHORIZED_AFTER_REMOVE_TIMEOUT;
                }
                return ret;
            case PWDAT_PPGENCMD:
                EmitEvent("PINPAD", "Executando comando no pinpad");
                ret = Fn<PW_iPPGenericCMD_>("PW_iPPGenericCMD")(index);
                return ret == PWRET_OK ? PinpadLoop("genericCommand") : ret;
            case PWDAT_PPDATAPOSCNF:
                EmitEvent("PINPAD", "Enviando confirmacao positiva ao pinpad");
                ret = Fn<PW_iPPPositiveConfirmation_>("PW_iPPPositiveConfirmation")(index);
                return ret == PWRET_OK ? PinpadLoop("positiveConfirmation") : ret;
            case PWDAT_USERAUTH:
                EmitEvent("INFO", "PayGo solicitou autenticacao tecnica");
                return AddUserAuthValue(data);
            case PWDAT_TSTKEY:
                EmitEvent("PINPAD", "Testando chave do pinpad");
                ret = Fn<PW_iPPTestKey_>("PW_iPPTestKey")(index);
                return ret == PWRET_OK ? PinpadLoop("testKey") : ret;
            default:
                throw new Exception("Tipo de captura PayGo nao tratado. Tipo=" + data.bTipoDeDado + " Identificador=" + FormatIdentifier(data.wIdentificador) + " Prompt=" + data.szPrompt);
        }
    }

    private static short AddMenuChoice(PW_GetData data)
    {
        if (data.bNumOpcoesMenu < 1 || data.vszValorMenu == null || data.vszValorMenu.Length == 0)
        {
            return -2499;
        }

        EmitEvent("INFO", "PayGo solicitou selecao de menu: " + MenuOptions(data));
        string requestedChoice = String.IsNullOrWhiteSpace(_paygoMenuChoice) ? RequestMenuChoice(data) : _paygoMenuChoice;
        if (requestedChoice == "__CANCEL__")
        {
            AbortPinpad();
            EmitEvent("DENIED", "Operador solicitou cancelamento da operacao PayGo");
            return PWRET_CANCEL;
        }

        string normalizedChoice = NormalizeChoice(requestedChoice);
        string value = "";

        for (int i = 0; i < data.bNumOpcoesMenu; i++)
        {
            string text = data.vszTextoMenu != null && i < data.vszTextoMenu.Length ? data.vszTextoMenu[i].szTextoMenu : "";
            string optionValue = data.vszValorMenu != null && i < data.vszValorMenu.Length ? data.vszValorMenu[i].szValorMenu : "";

            if (NormalizeChoice(text) == normalizedChoice || NormalizeChoice(optionValue) == normalizedChoice)
            {
                value = optionValue;
                if (String.IsNullOrWhiteSpace(value)) value = text;
                if (NormalizeChoice(text).Contains("PIX"))
                {
                    Add(PWINFO_AUTCAP, "399");
                    Add(PWINFO_DSPQRPREF, "1");
                    Add(PWINFO_PAYMNTTYPE, "8");
                    EmitEvent("INFO", "Fluxo PIX selecionado; QR Code preferencialmente no pinpad");
                }
                break;
            }
        }

        if (String.IsNullOrWhiteSpace(value))
        {
            throw new Exception("Opcao de menu PayGo nao encontrada: " + requestedChoice + ". Opcoes: " + MenuOptions(data));
        }

        if (_currentOperation == PWOPER_ADMIN)
        {
            byte selectedOperation;
            if (!TryParseOperationCode(value, out selectedOperation) || !IsSupportedOperation(selectedOperation))
            {
                throw new Exception("Opcao administrativa PayGo sem codigo PWOPER documentado: " + value);
            }

            _selectedAdminOperation = selectedOperation;
            EmitEvent("INFO", "Operacao administrativa selecionada: " + OperationName(selectedOperation));
            return BRIDGE_ADMIN_OPERATION_SELECTED;
        }

        EmitEvent("INFO", "Opcao PayGo selecionada: " + requestedChoice);
        short ret = Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, value ?? "");
        return ret;
    }

    private static bool IsNoCardAdministrativeOperation(byte operation)
    {
        switch (operation)
        {
            case 0x00: // PWOPER_NULL
            case 0x02: // PWOPER_PARAMUPD
            case 0x10: // PWOPER_REPRINT
            case 0x11: // PWOPER_RPTTRUNC
            case 0x12: // PWOPER_RPTDETAIL
            case 0x13: // PWOPER_REPRNTNTRANSACTION
            case 0x14: // PWOPER_COMMTEST
            case 0x15: // PWOPER_RPTSUMMARY
            case 0x16: // PWOPER_TRANSACINQ
            case 0x17: // PWOPER_ROUTINGINQ
            case 0x20: // PWOPER_ADMIN
            case 0x40: // PWOPER_STATISTICS
            case 0x49: // PWOPER_RPTPROMOTIONAL
            case 0x4A: // PWOPER_SALESUMMARY
            case 0x4B: // PWOPER_STATISTICSAUTHORIZER
            case 0xFA: // PWOPER_COMMONDATA
            case 0xFB: // PWOPER_SHOWPDC
            case 0xFC: // PWOPER_VERSION
            case 0xFD: // PWOPER_CONFIG
            case 0xFE: // PWOPER_MAINTENANCE
                return true;
            default:
                return false;
        }
    }

    private static string RequestMenuChoice(PW_GetData data)
    {
        string interactionId = NextInteractionId();
        EmitInteraction(
            interactionId,
            "menu",
            "Selecione uma opcao PayGo",
            First(data.szPrompt, "PayGo solicitou uma selecao"),
            FormatIdentifier(data.wIdentificador),
            "MENU",
            MenuOptionsJson(data),
            "text",
            0,
            0,
            true,
            ""
        );

        return WaitInteractionValue(interactionId);
    }

    private static string RequestTransactionConfirmation(byte operation)
    {
        string interactionId = NextInteractionId();
        EmitInteraction(
            interactionId,
            "menu",
            "Confirmacao PayGo",
            "A operacao " + OperationName(operation) + " exige confirmacao. Confirme para efetivar ou desfaça para cancelar na PayGo.",
            FormatIdentifier(PWINFO_CNFREQ),
            "CONFIRMATION",
            "[{\"label\":\"Confirmar operacao\",\"value\":\"confirm\"},{\"label\":\"Desfazer operacao\",\"value\":\"undo\"}]",
            "text",
            0,
            0,
            true,
            "confirm"
        );

        string value = WaitInteractionValue(interactionId);
        if (value == "__CANCEL__") return "undo";
        return NormalizeChoice(value) == "UNDO" ? "undo" : "confirm";
    }

    private static string RequestTypedValue(PW_GetData data, string captureAlias, string initialValue)
    {
        string interactionId = NextInteractionId();
        string prompt = First(data.szPrompt, "PayGo solicitou um valor");
        string inputType = data.bOcultarDadosDigitados == 1 ? "password" : "text";

        EmitInteraction(
            interactionId,
            "input",
            InteractionTitle(data, captureAlias),
            prompt,
            FormatIdentifier(data.wIdentificador),
            captureAlias,
            "[]",
            inputType,
            data.bTamanhoMinimo,
            data.bTamanhoMaximo,
            data.bAceitaNulo != 1,
            initialValue
        );

        return WaitInteractionValue(interactionId);
    }

    private static string RequestQrCodeAction(string qrCode)
    {
        string interactionId = NextInteractionId();
        EmitInteraction(
            interactionId,
            "menu",
            "PIX via QR Code",
            "QR Code PIX apresentado. Cancele antes da leitura se desejar interromper a operacao.",
            FormatIdentifier(PWINFO_AUTHPOSQRCODE),
            "QRCODE",
            "[{\"label\":\"Aguardar leitura\",\"value\":\"continue\"},{\"label\":\"Cancelar operacao\",\"value\":\"__CANCEL__\"}]",
            "text",
            0,
            0,
            true,
            "continue"
        );

        string value = WaitInteractionValue(interactionId);
        if (value == "__CANCEL__")
        {
            AbortPinpad();
            EmitEvent("DENIED", "Operador cancelou a operacao PIX antes da leitura do QR Code");
            return "__CANCEL__";
        }

        return "continue";
    }

    private static bool IsPixQrCheckout(PW_GetData data, string checkoutMessage)
    {
        string qrCode = Result(PWINFO_AUTHPOSQRCODE);
        if (!String.IsNullOrWhiteSpace(qrCode)) return true;
        if (String.Equals(Result(PWINFO_PAYMNTTYPE), "8", StringComparison.OrdinalIgnoreCase)) return true;

        string display = NormalizeDisplay(First(checkoutMessage, data.szValorInicial)).ToUpperInvariant();
        return display.Contains("QR CODE") || display.Contains("QRCODE");
    }

    private static string InteractionTitle(PW_GetData data, string captureAlias)
    {
        if (data.wIdentificador == PWINFO_TOTAMNT) return "Valor da transacao";
        if (data.wIdentificador == PWINFO_TRNORIGAMNT) return "Valor original da venda";
        if (data.wIdentificador == PWINFO_TRNORIGDATE) return "Data da venda original";
        if (data.wIdentificador == PWINFO_TRNORIGTIME) return "Hora da venda original";
        if (data.wIdentificador == PWINFO_TRNORIGNSU) return "Referencia externa/NSU original";
        if (data.wIdentificador == PWINFO_TRNORIGREQNUM) return "Numero da requisicao original";
        if (data.wIdentificador == PWINFO_TRNORIGLOCREF) return "Referencia local original";
        if (data.wIdentificador == PWINFO_TRNORIGAUTH) return "Autorizadora original";
        if (data.wIdentificador == PWINFO_TRNORIGAUTHCODE) return "Codigo de autorizacao original";
        if (data.wIdentificador == PWINFO_FISCALREF) return "Referencia fiscal";
        if (data.wIdentificador == PWINFO_REQNUM) return "Numero da requisicao";
        if (data.wIdentificador == PWINFO_AUTLOCREF) return "Referencia local";
        if (data.wIdentificador == PWINFO_AUTEXTREF) return "Referencia externa";
        if (data.wIdentificador == PWINFO_AUTHSYST) return "Autorizadora";
        if (data.wIdentificador == PWINFO_VIRTMERCH) return "Estabelecimento virtual";
        if (data.wIdentificador == PWINFO_AUTHCODE) return "Codigo de autorizacao";
        if (data.wIdentificador == PWINFO_AUTHMNGTUSER || data.wIdentificador == PWINFO_AUTHTECHUSER) return "Autenticacao PayGo";
        if (data.wIdentificador == PWINFO_CARDTYPE) return "Tipo de cartao";
        if (data.wIdentificador == PWINFO_FINTYPE) return "Tipo de financiamento";
        if (data.wIdentificador == PWINFO_INSTALLMENTS) return "Quantidade de parcelas";
        if (data.wIdentificador == PWINFO_DESTTCPIP || data.wIdentificador == PWINFO_AUTIP || data.wIdentificador == PWINFO_AUTPORT) return "Parametros de rede";
        if (captureAlias == "BARCODE") return "Codigo de barras";
        if (captureAlias == "CARDINF") return "Dados do cartao";
        return "Informacao solicitada pela PayGo";
    }

    private static bool ShouldAskOperator(PW_GetData data, string captureAlias)
    {
        if (data.wIdentificador == PWINFO_CARDTYPE) return true;
        if (data.wIdentificador == PWINFO_FINTYPE) return true;
        if (data.wIdentificador == PWINFO_INSTALLMENTS) return true;
        if (data.wIdentificador == PWINFO_DESTTCPIP) return true;
        if (data.wIdentificador == PWINFO_AUTIP) return true;
        if (data.wIdentificador == PWINFO_AUTPORT) return true;
        if (_currentOperation != PWOPER_SALE && String.IsNullOrWhiteSpace(ResolveTypedValue(data, captureAlias))) return true;
        return String.IsNullOrWhiteSpace(ResolveTypedValue(data, captureAlias)) && data.bAceitaNulo != 1;
    }

    private static string MenuOptionsJson(PW_GetData data)
    {
        var sb = new StringBuilder();
        sb.Append("[");
        for (int i = 0; i < data.bNumOpcoesMenu; i++)
        {
            if (i > 0) sb.Append(",");
            string text = data.vszTextoMenu != null && i < data.vszTextoMenu.Length ? data.vszTextoMenu[i].szTextoMenu : "";
            string value = data.vszValorMenu != null && i < data.vszValorMenu.Length ? data.vszValorMenu[i].szValorMenu : "";
            if (String.IsNullOrWhiteSpace(value)) value = text;
            sb.Append("{\"label\":\"").Append(Esc(String.IsNullOrWhiteSpace(text) ? value : text.Trim())).Append("\",\"value\":\"").Append(Esc(value.Trim())).Append("\"}");
        }
        sb.Append("]");
        return sb.ToString();
    }

    private static string MenuOptions(PW_GetData data)
    {
        var sb = new StringBuilder();
        for (int i = 0; i < data.bNumOpcoesMenu; i++)
        {
            if (i > 0) sb.Append(", ");
            string text = data.vszTextoMenu != null && i < data.vszTextoMenu.Length ? data.vszTextoMenu[i].szTextoMenu : "";
            string value = data.vszValorMenu != null && i < data.vszValorMenu.Length ? data.vszValorMenu[i].szValorMenu : "";
            sb.Append(String.IsNullOrWhiteSpace(text) ? "(sem texto)" : text.Trim());
            if (!String.IsNullOrWhiteSpace(value)) sb.Append("=").Append(value.Trim());
        }
        return sb.ToString();
    }

    private static string NormalizeChoice(string value)
    {
        return (value ?? "").Trim().ToUpperInvariant();
    }

    private static bool RequiresConfirmation()
    {
        return Result(PWINFO_CNFREQ).Trim() == "1";
    }

    private static short ConfirmCurrent(uint confirmation)
    {
        return Fn<PW_iConfirmation_>("PW_iConfirmation")(
            confirmation,
            Result(PWINFO_REQNUM),
            Result(PWINFO_AUTLOCREF),
            Result(PWINFO_AUTEXTREF),
            Result(PWINFO_VIRTMERCH),
            Result(PWINFO_AUTHSYST)
        );
    }

    private static short ConfirmPendingCurrent(uint confirmation)
    {
        return Fn<PW_iConfirmation_>("PW_iConfirmation")(
            confirmation,
            Result(PWINFO_PNDREQNUM),
            Result(PWINFO_PNDAUTLOCREF),
            Result(PWINFO_PNDAUTEXTREF),
            Result(PWINFO_PNDVIRTMERCH),
            Result(PWINFO_PNDAUTHSYST)
        );
    }

    private static bool TryParseOperationCode(string value, out byte operation)
    {
        operation = 0;
        if (String.IsNullOrWhiteSpace(value)) return false;

        string normalized = value.Trim();
        if (normalized.StartsWith("0x", StringComparison.OrdinalIgnoreCase))
        {
            return Byte.TryParse(normalized.Substring(2), System.Globalization.NumberStyles.HexNumber, System.Globalization.CultureInfo.InvariantCulture, out operation);
        }

        if (normalized.EndsWith("h", StringComparison.OrdinalIgnoreCase))
        {
            return Byte.TryParse(normalized.Substring(0, normalized.Length - 1), System.Globalization.NumberStyles.HexNumber, System.Globalization.CultureInfo.InvariantCulture, out operation);
        }

        return Byte.TryParse(normalized, out operation);
    }

    private static bool IsSupportedOperation(byte operation)
    {
        switch (operation)
        {
            case 0x00:
            case 0x01:
            case 0x02:
            case 0x10:
            case 0x11:
            case 0x12:
            case 0x13:
            case 0x14:
            case 0x15:
            case 0x16:
            case 0x17:
            case 0x20:
            case 0x21:
            case 0x22:
            case 0x23:
            case 0x24:
            case 0x25:
            case 0x26:
            case 0x27:
            case 0x28:
            case 0x29:
            case 0x2A:
            case 0x2B:
            case 0x2C:
            case 0x2D:
            case 0x2E:
            case 0x2F:
            case 0x30:
            case 0x31:
            case 0x32:
            case 0x33:
            case 0x34:
            case 0x35:
            case 0x36:
            case 0x37:
            case 0x38:
            case 0x39:
            case 0x40:
            case 0x41:
            case 0x44:
            case 0x45:
            case 0x46:
            case 0x48:
            case 0x49:
            case 0x4A:
            case 0x4B:
            case 0x4C:
            case 0x4E:
            case 0xF0:
            case 0xFA:
            case 0xFB:
            case 0xFC:
            case 0xFD:
            case 0xFE:
                return true;
            default:
                return false;
        }
    }

    private static string OperationName(byte operation)
    {
        switch (operation)
        {
            case 0x00: return "PWOPER_NULL (00h)";
            case 0x01: return "PWOPER_INSTALL (01h)";
            case 0x02: return "PWOPER_PARAMUPD (02h)";
            case 0x10: return "PWOPER_REPRINT (10h)";
            case 0x11: return "PWOPER_RPTTRUNC (11h)";
            case 0x12: return "PWOPER_RPTDETAIL (12h)";
            case 0x13: return "PWOPER_REPRNTNTRANSACTION (13h)";
            case 0x14: return "PWOPER_COMMTEST (14h)";
            case 0x15: return "PWOPER_RPTSUMMARY (15h)";
            case 0x16: return "PWOPER_TRANSACINQ (16h)";
            case 0x17: return "PWOPER_ROUTINGINQ (17h)";
            case 0x20: return "PWOPER_ADMIN (20h)";
            case 0x21: return "PWOPER_SALE (21h)";
            case 0x22: return "PWOPER_SALEVOID (22h)";
            case 0x23: return "PWOPER_PREPAID (23h)";
            case 0x24: return "PWOPER_CHECKINQ (24h)";
            case 0x25: return "PWOPER_RETBALINQ (25h)";
            case 0x26: return "PWOPER_CRDBALINQ (26h)";
            case 0x27: return "PWOPER_INITIALIZ (27h)";
            case 0x28: return "PWOPER_SETTLEMNT (28h)";
            case 0x29: return "PWOPER_PREAUTH (29h)";
            case 0x2A: return "PWOPER_PREAUTVOID (2Ah)";
            case 0x2B: return "PWOPER_CASHWDRWL (2Bh)";
            case 0x2C: return "PWOPER_LOCALMAINT (2Ch)";
            case 0x2D: return "PWOPER_FINANCINQ (2Dh)";
            case 0x2E: return "PWOPER_ADDRVERIF (2Eh)";
            case 0x2F: return "PWOPER_SALEPRE (2Fh)";
            case 0x30: return "PWOPER_LOYCREDIT (30h)";
            case 0x31: return "PWOPER_LOYCREDVOID (31h)";
            case 0x32: return "PWOPER_LOYDEBIT (32h)";
            case 0x33: return "PWOPER_LOYDEBVOID (33h)";
            case 0x34: return "PWOPER_BILLPAYMENT (34h)";
            case 0x35: return "PWOPER_DOCPAYMENTQ (35h)";
            case 0x36: return "PWOPER_LOGON (36h)";
            case 0x37: return "PWOPER_SRCHPREAUTH (37h)";
            case 0x38: return "PWOPER_ADDPREAUTH (38h)";
            case 0x39: return "PWOPER_VOID (39h)";
            case 0x40: return "PWOPER_STATISTICS (40h)";
            case 0x41: return "PWOPER_CARDPAYMENT (41h)";
            case 0x44: return "PWOPER_CARDPAYMENTVOID (44h)";
            case 0x45: return "PWOPER_CASHWDRWLVOID (45h)";
            case 0x46: return "PWOPER_CARDUNLOCK (46h)";
            case 0x48: return "PWOPER_UPDATEDCHIP (48h)";
            case 0x49: return "PWOPER_RPTPROMOTIONAL (49h)";
            case 0x4A: return "PWOPER_SALESUMMARY (4Ah)";
            case 0x4B: return "PWOPER_STATISTICSAUTHORIZER (4Bh)";
            case 0x4C: return "PWOPER_OTHERADMIN (4Ch)";
            case 0x4E: return "PWOPER_BILLPAYMENTVOID (4Eh)";
            case 0xF0: return "PWOPER_TSTKEY (F0h)";
            case 0xFA: return "PWOPER_COMMONDATA (FAh)";
            case 0xFB: return "PWOPER_SHOWPDC (FBh)";
            case 0xFC: return "PWOPER_VERSION (FCh)";
            case 0xFD: return "PWOPER_CONFIG (FDh)";
            case 0xFE: return "PWOPER_MAINTENANCE (FEh)";
            default: return "PWOPER_" + operation.ToString("X2") + "h";
        }
    }

    private static short AddTypedValue(PW_GetData data, string captureAlias)
    {
        string value = ResolveTypedValue(data, captureAlias);
        if (ShouldAskOperator(data, captureAlias))
        {
            value = RequestTypedValue(data, captureAlias, value);
            if (value == "__CANCEL__")
            {
                AbortPinpad();
                EmitEvent("DENIED", "Operador solicitou cancelamento da operacao PayGo");
                return PWRET_CANCEL;
            }
        }

        if (String.IsNullOrWhiteSpace(value) && data.bAceitaNulo != 1)
        {
            throw new Exception("PayGo solicitou captura sem valor informado. " + CaptureDescription(data));
        }

        EmitEvent("INFO", "Captura informada para " + FormatIdentifier(data.wIdentificador));
        short ret = Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, value ?? "");
        return ret;
    }

    private static short AddUserAuthValue(PW_GetData data)
    {
        string value = "";
        if (data.wIdentificador == PWINFO_AUTHTECHUSER || data.wIdentificador == PWINFO_AUTHMNGTUSER)
        {
            value = _senhaTecnica;
        }

        if (String.IsNullOrWhiteSpace(value))
        {
            value = CaptureValue(data, "USERAUTH");
        }

        if (String.IsNullOrWhiteSpace(value))
        {
            value = RequestTypedValue(data, "USERAUTH", value);
            if (value == "__CANCEL__")
            {
                AbortPinpad();
                EmitEvent("DENIED", "Operador solicitou cancelamento da operacao PayGo");
                return PWRET_CANCEL;
            }
        }

        if (String.IsNullOrWhiteSpace(value) && data.bAceitaNulo != 1)
        {
            throw new Exception("PayGo solicitou senha/autenticacao sem valor informado. " + CaptureDescription(data));
        }

        return Fn<PW_iAddParam_>("PW_iAddParam")(data.wIdentificador, value ?? "");
    }

    private static string ResolveTypedValue(PW_GetData data, string captureAlias)
    {
        if (data.wIdentificador == PWINFO_MERCHCNPJCPF) return _cpfCnpj;
        if (data.wIdentificador == PWINFO_POSID) return _pontoDeCaptura;
        if (data.wIdentificador == PWINFO_DESTTCPIP) return _ambiente;
        if (data.wIdentificador == PWINFO_AUTIP) return AmbienteHost();
        if (data.wIdentificador == PWINFO_AUTPORT) return AmbientePort();
        if (data.wIdentificador == PWINFO_USINGPINPAD) return _usePinpad;
        if (data.wIdentificador == PWINFO_PPCOMMPORT) return _pinpadPort;

        string prompt = (data.szPrompt ?? "").ToUpperInvariant();
        if (prompt.Contains("SENHA") && (prompt.Contains("TECNICA") || prompt.Contains("TÉCNICA"))) return _senhaTecnica;
        if (prompt.Contains("CNPJ") || prompt.Contains("CPF")) return _cpfCnpj;
        if (prompt.Contains("PONTO") || prompt.Contains("CAPTURA") || prompt.Contains("PDC") || prompt.Contains("TERMINAL")) return _pontoDeCaptura;
        if (prompt.Contains("AMBIENTE")) return _ambiente;
        if (prompt.Contains("ENDERECO") || prompt.Contains("ENDEREÇO") || prompt.Contains("HOST")) return AmbienteHost();
        if (prompt.Contains("PORTA")) return AmbientePort();

        string mapped = CaptureValue(data, captureAlias);
        if (!String.IsNullOrWhiteSpace(mapped)) return mapped;

        return data.szValorInicial ?? "";
    }

    private static string CaptureValue(PW_GetData data, string captureAlias)
    {
        string value;
        foreach (string key in CaptureKeyList(data, captureAlias))
        {
            if (_captureValues.TryGetValue(key, out value)) return value;
        }
        return "";
    }

    private static string CaptureKeys(PW_GetData data, string captureAlias)
    {
        return String.Join(", ", CaptureKeyList(data, captureAlias));
    }

    private static IEnumerable<string> CaptureKeyList(PW_GetData data, string captureAlias)
    {
        if (!String.IsNullOrWhiteSpace(captureAlias)) yield return captureAlias;
        yield return data.wIdentificador.ToString();
        yield return FormatIdentifier(data.wIdentificador);
        if (!String.IsNullOrWhiteSpace(data.szPrompt)) yield return NormalizeChoice(data.szPrompt);
    }

    private static string CaptureDescription(PW_GetData data)
    {
        return "Identificador=" + FormatIdentifier(data.wIdentificador) +
               " Prompt=" + (data.szPrompt ?? "") +
               " Mascara=" + (data.szMascaraDeCaptura ?? "") +
               " Min=" + data.bTamanhoMinimo +
               " Max=" + data.bTamanhoMaximo +
               " AceitaNulo=" + data.bAceitaNulo;
    }

    private static string FormatIdentifier(ushort identifier)
    {
        return "0x" + identifier.ToString("X");
    }

    private static Dictionary<string, string> ParseCaptureValues(string captureValuesBase64)
    {
        var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (String.IsNullOrWhiteSpace(captureValuesBase64)) return values;

        string text = Encoding.UTF8.GetString(Convert.FromBase64String(captureValuesBase64));
        string[] lines = text.Replace("\r", "").Split('\n');
        foreach (string rawLine in lines)
        {
            string line = rawLine.Trim();
            if (String.IsNullOrWhiteSpace(line) || line.StartsWith("#")) continue;
            int index = line.IndexOf('=');
            if (index <= 0) continue;
            string key = line.Substring(0, index).Trim();
            string value = line.Substring(index + 1).Trim();
            if (!String.IsNullOrWhiteSpace(key)) values[key] = value;
        }

        return values;
    }

    private static void AddActivationParams()
    {
        if (!String.IsNullOrWhiteSpace(_cpfCnpj)) Add(PWINFO_MERCHCNPJCPF, _cpfCnpj);
        if (!String.IsNullOrWhiteSpace(_pontoDeCaptura)) Add(PWINFO_POSID, _pontoDeCaptura);
        if (!String.IsNullOrWhiteSpace(_usePinpad)) Add(PWINFO_USINGPINPAD, _usePinpad);
        if (!String.IsNullOrWhiteSpace(_pinpadPort)) Add(PWINFO_PPCOMMPORT, _pinpadPort);
        if (!String.IsNullOrWhiteSpace(_ambiente))
        {
            Add(PWINFO_DESTTCPIP, _ambiente);
            string host = AmbienteHost();
            string port = AmbientePort();
            if (!String.IsNullOrWhiteSpace(host)) Add(PWINFO_AUTIP, host);
            if (!String.IsNullOrWhiteSpace(port)) Add(PWINFO_AUTPORT, port);
        }
    }

    private static string AmbienteHost()
    {
        if (String.IsNullOrWhiteSpace(_ambiente)) return "";
        int idx = _ambiente.LastIndexOf(':');
        return idx > 0 ? _ambiente.Substring(0, idx) : _ambiente;
    }

    private static string AmbientePort()
    {
        if (String.IsNullOrWhiteSpace(_ambiente)) return "";
        int idx = _ambiente.LastIndexOf(':');
        return idx > 0 && idx < _ambiente.Length - 1 ? _ambiente.Substring(idx + 1) : "";
    }

    private static string NormalizePinpadPort(string pinpadPort)
    {
        if (String.IsNullOrWhiteSpace(pinpadPort)) return "";
        string digits = Digits(pinpadPort);
        if (String.IsNullOrWhiteSpace(digits)) return "";
        int port = Int32.Parse(digits);
        return port.ToString("00");
    }

    private static short PinpadLoop(string context)
    {
        int timeoutMs = context == "removeCard"
            ? EnvInt("PAYGO_REMOVE_CARD_TIMEOUT_MS", 30000)
            : EnvInt("PAYGO_PINPAD_TIMEOUT_MS", 270000);
        DateTime deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        int nothingCount = 0;
        string lastDisplay = "";

        while (true)
        {
            if (DateTime.UtcNow > deadline)
            {
                AbortPinpad();
                return PWRET_TIMEOUT;
            }

            var display = new StringBuilder(256);
            short ret = Fn<PW_iPPEventLoop_>("PW_iPPEventLoop")(display, 256);
            if (ret == PWRET_OK) return PWRET_OK;
            if (ret == PWRET_DISPLAY || ret == PWRET_NOTHING) 
            {
                string message = NormalizeDisplay(display.ToString());
                if (ret == PWRET_DISPLAY && !String.IsNullOrWhiteSpace(message) && message != lastDisplay)
                {
                    lastDisplay = message;
                    EmitEvent("PINPAD", message);
                }
                nothingCount = ret == PWRET_NOTHING ? nothingCount + 1 : 0;
                System.Threading.Thread.Sleep(nothingCount > 20 ? 500 : 150);
                continue;
            }
            return ret;
        }
    }

    private static void AbortPinpad()
    {
        try
        {
            Fn<PW_iPPAbort_>("PW_iPPAbort")();
        }
        catch
        {
        }
    }

    private static int EnvInt(string name, int fallback)
    {
        string value = Environment.GetEnvironmentVariable(name);
        int parsed;
        if (Int32.TryParse(value, out parsed) && parsed > 0) return parsed;
        return fallback;
    }

    private static bool IsAuthorizedMessage(string message)
    {
        return (message ?? "").ToUpperInvariant().Contains("AUTORIZ");
    }

    public static void SetEventId(string eventId)
    {
        _eventId = eventId ?? "";
    }

    private static string NextInteractionId()
    {
        _interactionSeq++;
        return _eventId + "-input-" + _interactionSeq.ToString();
    }

    private static void EmitEvent(string type, string message)
    {
        if (String.IsNullOrWhiteSpace(_eventId) || String.IsNullOrWhiteSpace(message)) return;
        Console.Out.WriteLine("{\"id\":\"" + Esc(_eventId) + "\",\"event\":{\"type\":\"" + Esc(type) + "\",\"message\":\"" + Esc(NormalizeDisplay(message)) + "\"}}");
        Console.Out.Flush();
    }

    private static void EmitInteraction(string interactionId, string kind, string title, string prompt, string identifier, string alias, string optionsJson, string inputType, int minLength, int maxLength, bool required, string initialValue)
    {
        if (String.IsNullOrWhiteSpace(_eventId)) return;
        Console.Out.WriteLine(
            "{\"id\":\"" + Esc(_eventId) + "\",\"event\":{\"type\":\"INPUT\",\"message\":\"" + Esc(title) + "\",\"interaction\":{" +
            "\"id\":\"" + Esc(interactionId) + "\"," +
            "\"kind\":\"" + Esc(kind) + "\"," +
            "\"title\":\"" + Esc(title) + "\"," +
            "\"prompt\":\"" + Esc(prompt) + "\"," +
            "\"identifier\":\"" + Esc(identifier) + "\"," +
            "\"alias\":\"" + Esc(alias) + "\"," +
            "\"options\":" + optionsJson + "," +
            "\"inputType\":\"" + Esc(inputType) + "\"," +
            "\"minLength\":" + minLength + "," +
            "\"maxLength\":" + maxLength + "," +
            "\"required\":" + (required ? "true" : "false") + "," +
            "\"initialValue\":\"" + Esc(initialValue) + "\"" +
            "}}}"
        );
        Console.Out.Flush();
    }

    private static string WaitInteractionValue(string interactionId)
    {
        DateTime deadline = DateTime.UtcNow.AddMilliseconds(EnvInt("PAYGO_OPERATOR_INPUT_TIMEOUT_MS", 300000));
        while (DateTime.UtcNow <= deadline)
        {
            string line = Console.In.ReadLine();
            if (line == null) break;
            if (JsonValue(line, "action") != "interaction-response") continue;
            if (JsonValue(line, "interactionId") != interactionId) continue;
            return JsonValue(line, "value");
        }

        throw new Exception("Tempo esgotado aguardando resposta do operador");
    }

    private static string JsonValue(string json, string name)
    {
        if (String.IsNullOrWhiteSpace(json)) return "";
        var match = Regex.Match(json, "\\\"" + Regex.Escape(name) + "\\\"\\s*:\\s*\\\"((?:\\\\.|[^\\\"])*)\\\"");
        if (!match.Success) return "";
        return UnescapeJson(match.Groups[1].Value);
    }

    private static string UnescapeJson(string value)
    {
        if (value == null) return "";
        return value
            .Replace("\\\"", "\"")
            .Replace("\\\\", "\\")
            .Replace("\\/", "/")
            .Replace("\\n", "\n")
            .Replace("\\r", "\r")
            .Replace("\\t", "\t");
    }

    private static string NormalizeDisplay(string value)
    {
        if (value == null) return "";
        return value.Replace("\r", "\n").Trim();
    }

    private static PW_GetData[] NewDataArray(short count)
    {
        var arr = new PW_GetData[count];
        for (int i = 0; i < count; i++)
        {
            arr[i].vszTextoMenu = new TextoMenu[40];
            arr[i].vszValorMenu = new ValorMenu[40];
        }
        return arr;
    }

    private static short Init(string workingDir)
    {
        if (_initialized) return PWRET_OK;
        if (String.IsNullOrWhiteSpace(workingDir)) workingDir = Path.GetDirectoryName(Environment.GetEnvironmentVariable("PAYGO_DLL_PATH") ?? "");
        short ret = Fn<PW_iInit_>("PW_iInit")(workingDir);
        if (ret == PWRET_OK) _initialized = true;
        return ret;
    }

    private static void Add(ushort info, string value)
    {
        short ret = Fn<PW_iAddParam_>("PW_iAddParam")(info, value ?? "");
        if (ret != PWRET_OK) throw new Exception("PW_iAddParam " + info + " falhou: " + ret);
    }

    private static string Result(ushort info)
    {
        var sb = new StringBuilder(4096);
        short ret = Fn<PW_iGetResult_>("PW_iGetResult")((short)info, sb, 4096);
        return ret == PWRET_OK ? sb.ToString() : "";
    }

    private static string ResultsJson(bool includeConfirmation)
    {
        var sb = new StringBuilder();
        sb.Append("{");
        Field(sb, "authCode", Result(PWINFO_AUTHCODE), false);
        Field(sb, "brand", Result(PWINFO_CARDNAME), true);
        Field(sb, "acquirer", Result(PWINFO_AUTHSYST), true);
        Field(sb, "customerReceipt", First(Result(PWINFO_RCPTCHSHORT), First(Result(PWINFO_RCPTCHOLDER), Result(PWINFO_RCPTFULL))), true);
        Field(sb, "merchantReceipt", First(Result(PWINFO_RCPTMERCH), Result(PWINFO_RCPTFULL)), true);
        Field(sb, "cnfReq", includeConfirmation ? Result(PWINFO_CNFREQ) : "", true);
        Field(sb, "reqNum", includeConfirmation ? Result(PWINFO_REQNUM) : "", true);
        Field(sb, "locRef", includeConfirmation ? Result(PWINFO_AUTLOCREF) : "", true);
        Field(sb, "extRef", includeConfirmation ? Result(PWINFO_AUTEXTREF) : "", true);
        Field(sb, "virtMerch", includeConfirmation ? Result(PWINFO_VIRTMERCH) : "", true);
        Field(sb, "authSyst", includeConfirmation ? Result(PWINFO_AUTHSYST) : "", true);
        sb.Append("}");
        return sb.ToString();
    }

    private static string PendingResultsJson()
    {
        var sb = new StringBuilder();
        sb.Append("{");
        Field(sb, "authCode", Result(PWINFO_AUTHCODE), false);
        Field(sb, "brand", Result(PWINFO_CARDNAME), true);
        Field(sb, "acquirer", First(Result(PWINFO_PNDAUTHSYST), Result(PWINFO_AUTHSYST)), true);
        Field(sb, "customerReceipt", First(Result(PWINFO_RCPTCHSHORT), First(Result(PWINFO_RCPTCHOLDER), Result(PWINFO_RCPTFULL))), true);
        Field(sb, "merchantReceipt", First(Result(PWINFO_RCPTMERCH), Result(PWINFO_RCPTFULL)), true);
        Field(sb, "reqNum", Result(PWINFO_PNDREQNUM), true);
        Field(sb, "locRef", Result(PWINFO_PNDAUTLOCREF), true);
        Field(sb, "extRef", Result(PWINFO_PNDAUTEXTREF), true);
        Field(sb, "virtMerch", Result(PWINFO_PNDVIRTMERCH), true);
        Field(sb, "authSyst", Result(PWINFO_PNDAUTHSYST), true);
        Field(sb, "pendingDetails", PendingDetails(), true);
        sb.Append("}");
        return sb.ToString();
    }

    private static string PendingDetails()
    {
        var lines = new List<string>();
        AddLine(lines, "Mensagem", Result(PWINFO_RESULTMSG));
        AddLine(lines, "Numero requisicao pendente", Result(PWINFO_PNDREQNUM));
        AddLine(lines, "Referencia local pendente", Result(PWINFO_PNDAUTLOCREF));
        AddLine(lines, "Referencia externa pendente", Result(PWINFO_PNDAUTEXTREF));
        AddLine(lines, "Estabelecimento virtual pendente", Result(PWINFO_PNDVIRTMERCH));
        AddLine(lines, "Autorizadora pendente", Result(PWINFO_PNDAUTHSYST));
        AddLine(lines, "Codigo de autorizacao", Result(PWINFO_AUTHCODE));
        AddLine(lines, "Bandeira", Result(PWINFO_CARDNAME));
        AddLine(lines, "Comprovante completo", Result(PWINFO_RCPTFULL));
        AddLine(lines, "Via estabelecimento", Result(PWINFO_RCPTMERCH));
        AddLine(lines, "Via cliente", First(Result(PWINFO_RCPTCHSHORT), Result(PWINFO_RCPTCHOLDER)));

        if (lines.Count == 0)
        {
            lines.Add("PayGo informou pendencia, mas nao retornou detalhes adicionais.");
        }

        return String.Join("\n\n", lines.ToArray());
    }

    private static string FormatAmount(string value)
    {
        if (String.IsNullOrWhiteSpace(value)) return "";
        string digits = Digits(value);
        if (String.IsNullOrWhiteSpace(digits)) return value;

        long cents;
        if (!Int64.TryParse(digits, out cents)) return value;

        return (cents / 100.0).ToString("N2", System.Globalization.CultureInfo.GetCultureInfo("pt-BR"));
    }

    private static string First(string a, string b)
    {
        return String.IsNullOrWhiteSpace(a) ? b : a;
    }

    private static void Field(StringBuilder sb, string name, string value, bool comma)
    {
        if (comma) sb.Append(",");
        sb.Append("\"").Append(name).Append("\":\"").Append(Esc(value)).Append("\"");
    }

    private static string Json(string status, bool approved, string message, short ret, string dataJson)
    {
        return "{\"ok\":" + (approved ? "true" : "false") +
               ",\"status\":\"" + Esc(status) + "\"" +
               ",\"ret\":" + ret +
               ",\"message\":\"" + Esc(message) + "\"" +
               ",\"data\":" + dataJson + "}";
    }

    private static string SetupJson(string status, string message, short ret, byte operation)
    {
        return "{\"ok\":true" +
               ",\"status\":\"" + Esc(status) + "\"" +
               ",\"ret\":" + ret +
               ",\"message\":\"" + Esc(First(Result(PWINFO_RESULTMSG), message)) + "\"" +
               ",\"details\":\"" + Esc(SetupDetails(operation)) + "\"}";
    }

    private static string SetupDetails(byte operation)
    {
        var lines = new List<string>();
        AddLine(lines, "Operacao", OperationName(operation));
        AddLine(lines, "Mensagem", Result(PWINFO_RESULTMSG));
        AddLine(lines, "Comprovante completo", Result(PWINFO_RCPTFULL));
        AddLine(lines, "Via estabelecimento", Result(PWINFO_RCPTMERCH));
        AddLine(lines, "Via cliente", First(Result(PWINFO_RCPTCHSHORT), Result(PWINFO_RCPTCHOLDER)));
        AddLine(lines, "Numero requisicao", Result(PWINFO_REQNUM));
        AddLine(lines, "Requer confirmacao", Result(PWINFO_CNFREQ));
        AddLine(lines, "Referencia local", Result(PWINFO_AUTLOCREF));
        AddLine(lines, "Referencia externa", Result(PWINFO_AUTEXTREF));
        AddLine(lines, "Autorizadora", Result(PWINFO_AUTHSYST));

        if (lines.Count == 0)
        {
            lines.Add("PayGo nao retornou detalhes adicionais para esta operacao.");
        }

        return String.Join("\n\n", lines.ToArray());
    }

    private static void AddLine(List<string> lines, string label, string value)
    {
        if (String.IsNullOrWhiteSpace(value)) return;
        lines.Add(label + ":\n" + NormalizeDisplay(value));
    }

    private static string Error(string fn, short ret)
    {
        return "{\"ok\":false,\"status\":\"error\",\"function\":\"" + Esc(fn) + "\",\"ret\":" + ret + ",\"message\":\"" + Esc(Result(PWINFO_RESULTMSG)) + "\"}";
    }

    private static void Load(string dllPath)
    {
        if (_dll != IntPtr.Zero) return;
        if (!File.Exists(dllPath)) throw new FileNotFoundException("PGWebLib.dll nao encontrada", dllPath);
        _dll = LoadLibrary(dllPath);
        if (_dll == IntPtr.Zero) throw new Exception("Falha ao carregar PGWebLib.dll: " + dllPath);
    }

    private static T Fn<T>(string name)
    {
        IntPtr ptr = GetProcAddress(_dll, name);
        if (ptr == IntPtr.Zero) throw new MissingMethodException("Funcao nao encontrada na PGWebLib: " + name);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(ptr, typeof(T));
    }

    private static string Esc(string value)
    {
        if (value == null) return "";
        return value.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "\\r").Replace("\n", "\\n");
    }

    private static string Digits(string value)
    {
        if (value == null) return "";
        var sb = new StringBuilder();
        foreach (char c in value)
        {
            if (Char.IsDigit(c)) sb.Append(c);
        }
        return sb.ToString();
    }
}
"@

Add-Type -TypeDefinition $source

function Invoke-PayGoCommand {
  param($Command)

  $cmdAction = [string]$Command.action
  [PayGoBridge]::SetEventId([string]$Command.id)

  try {
    if ($cmdAction -eq "sale") {
      return [PayGoBridge]::Sale($DllPath, $WorkingDir, [string]$Command.saleId, [int]$Command.amountInCents, [string]$Command.method, [int]$Command.installments, [string]$Command.paygoMenuChoice, [string]$Command.captureValuesBase64)
    }

    if ($cmdAction -eq "commtest") {
      return [PayGoBridge]::CommTest($DllPath, $WorkingDir)
    }

    if ($cmdAction -eq "install") {
      return [PayGoBridge]::Operation(
        $DllPath,
        $WorkingDir,
        0x01,
        [string]$Command.cpfCnpj,
        [string]$Command.pontoDeCaptura,
        [string]$Command.ambiente,
        [string]$Command.senhaTecnica,
        [string]$Command.usePinpad,
        [string]$Command.pinpadPort
      )
    }

    if ($cmdAction -eq "admin") {
      return [PayGoBridge]::Operation(
        $DllPath,
        $WorkingDir,
        0x20,
        [string]$Command.cpfCnpj,
        [string]$Command.pontoDeCaptura,
        [string]$Command.ambiente,
        [string]$Command.senhaTecnica,
        [string]$Command.usePinpad,
        [string]$Command.pinpadPort
      )
    }

    if ($cmdAction -eq "confirm" -or $cmdAction -eq "undo") {
      if ([string]::IsNullOrWhiteSpace([string]$Command.confirmationJsonBase64)) {
        throw "confirmationJsonBase64 e obrigatorio para $cmdAction"
      }

      $confirmation = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$Command.confirmationJsonBase64)) | ConvertFrom-Json
      if ($cmdAction -eq "confirm") {
        return [PayGoBridge]::Confirm($DllPath, $WorkingDir, $confirmation.reqNum, $confirmation.locRef, $confirmation.extRef, $confirmation.virtMerch, $confirmation.authSyst)
      }

      return [PayGoBridge]::Undo($DllPath, $WorkingDir, $confirmation.reqNum, $confirmation.locRef, $confirmation.extRef, $confirmation.virtMerch, $confirmation.authSyst, [string]$Command.undoReason)
    }

    throw "Action invalida no host PayGo: $cmdAction"
  } finally {
    [PayGoBridge]::SetEventId("")
  }
}

function Write-HostResponse {
  param($Response)
  [Console]::Out.WriteLine(($Response | ConvertTo-Json -Compress -Depth 8))
  [Console]::Out.Flush()
}

if ($Action -eq "host") {
  try {
    $readyPayload = [PayGoBridge]::CommTest($DllPath, $WorkingDir) | ConvertFrom-Json
    if (-not $readyPayload.ok) {
      Write-HostResponse @{ id = "__ready"; error = $readyPayload.message; payload = $readyPayload }
      exit 1
    }

    Write-HostResponse @{ id = "__ready"; payload = @{ ok = $true; status = "ready"; message = "PayGo host inicializado" } }

    while (($line = [Console]::In.ReadLine()) -ne $null) {
      if ([string]::IsNullOrWhiteSpace($line)) {
        continue
      }

      $command = $null
      try {
        $command = $line | ConvertFrom-Json
        $resultJson = Invoke-PayGoCommand $command
        $payload = $resultJson | ConvertFrom-Json
        Write-HostResponse @{ id = $command.id; payload = $payload }
      } catch {
        $message = $_.Exception.Message
        $id = if ($command -and $command.id) { $command.id } else { $null }
        Write-HostResponse @{ id = $id; error = $message; payload = @{ ok = $false; status = "error"; message = $message } }
      }
    }
  } catch {
    Write-HostResponse @{ id = "__ready"; error = $_.Exception.Message; payload = @{ ok = $false; status = "error"; message = $_.Exception.Message } }
    exit 1
  }

  exit
}

if ($Action -eq "sale") {
  [PayGoBridge]::Sale($DllPath, $WorkingDir, $SaleId, $AmountInCents, $Method, $Installments, $PaygoMenuChoice, $CaptureValuesBase64)
  exit
}

if ($Action -eq "commtest") {
  [PayGoBridge]::CommTest($DllPath, $WorkingDir)
  exit
}

if (-not [string]::IsNullOrWhiteSpace($CpfCnpj)) {
  [Environment]::SetEnvironmentVariable("CPFCNPJ", $CpfCnpj, "Process")
}
if (-not [string]::IsNullOrWhiteSpace($PontoDeCaptura)) {
  [Environment]::SetEnvironmentVariable("PontoDeCaptura", $PontoDeCaptura, "Process")
}
if (-not [string]::IsNullOrWhiteSpace($Ambiente)) {
  [Environment]::SetEnvironmentVariable("AmbienteCPAY", $Ambiente, "Process")
}

if ($Action -eq "install") {
  [PayGoBridge]::Operation($DllPath, $WorkingDir, 0x01, $CpfCnpj, $PontoDeCaptura, $Ambiente, $SenhaTecnica, $UsePinpad, $PinpadPort)
  exit
}

if ($Action -eq "admin") {
  [PayGoBridge]::Operation($DllPath, $WorkingDir, 0x20, $CpfCnpj, $PontoDeCaptura, $Ambiente, $SenhaTecnica, $UsePinpad, $PinpadPort)
  exit
}

if ([string]::IsNullOrWhiteSpace($ConfirmationJsonBase64)) {
  throw "ConfirmationJsonBase64 e obrigatorio para $Action"
}

$json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ConfirmationJsonBase64)) | ConvertFrom-Json

if ($Action -eq "confirm") {
  [PayGoBridge]::Confirm($DllPath, $WorkingDir, $json.reqNum, $json.locRef, $json.extRef, $json.virtMerch, $json.authSyst)
  exit
}

if ($Action -eq "undo") {
  [PayGoBridge]::Undo($DllPath, $WorkingDir, $json.reqNum, $json.locRef, $json.extRef, $json.virtMerch, $json.authSyst, $UndoReason)
  exit
}
