"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
  loggedAt?: string;
  userId?: string;
};

type Conta = {
  id: string;
  tipo: "pagar" | "receber";
  nome: string;
  descricao: string;
  valor: number;
  vencimento?: string;
  observacao: string;
  status: "pendente" | "pago";
  pagoEm?: string;
  criadoPor?: string;
  created_at?: string;
  categoria?: string;
  parcelado?: boolean;
  qtdParcelas?: number;
  parcelaAtual?: number;
  grupoParcelas?: string;
  numeroParcela?: number;
};

type Compra = {
  id: string;
  nome: string;
  valor: number;
  quemComprou: string;
  ondeComprou: string;
  descricao?: string;
  data: string;
};

type Venda = {
  id: string;
  numero?: string;
  cliente: string;
  observacao: string;
  subtotal: number;
  desconto: number;
  total: number;
  valorPago: number;
  troco: number;
  faltaPagar: number;
  data: string;
  usuario?: string;
  itens: Array<{
    codigo: string;
    nome: string;
    preco: number;
    quantidade: number;
    custo?: number;
  }>;
};

type Produto = {
  id: string;
  codigo: string;
  nome: string;
  custo?: number;
  venda?: number;
  preco?: number;
  estoque?: number;
  ativo?: boolean;
};

type TeleMoto = {
  id: string;
  compraId?: string | null;
  compraNome?: string | null;
  fornecedor?: string | null;
  valor: number;
  observacao?: string | null;
  criadoPor?: string | null;
  pagoEm?: string | null;
  created_at?: string;
};

type Aba = "receber" | "pagar" | "pagos" | "telemoto" | "resumo";

function parseAnyDate(value?: string): Date | null {
  if (!value) return null;

  const d = new Date(value);
  if (!Number.isNaN(d.getTime())) return d;

  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;

  const [, dd, mm, yyyy] = match;
  const parsed = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isSameMonth(date: Date, ref = new Date()) {
  return (
    date.getMonth() === ref.getMonth() &&
    date.getFullYear() === ref.getFullYear()
  );
}

function addMonthsToDate(dateString: string, months: number) {
  const base = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(base.getTime())) return dateString;

  const originalDay = base.getDate();
  base.setMonth(base.getMonth() + months);

  if (base.getDate() !== originalDay) {
    base.setDate(0);
  }

  return base.toISOString().slice(0, 10);
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatarEntradaMoeda(valor: string) {
  const numeros = valor.replace(/\D/g, "");

  if (!numeros) return "";

  const numero = Number(numeros) / 100;

  return numero.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function moedaParaNumero(valor: string) {
  if (!valor.trim()) return 0;

  return Number(valor.replace(/\./g, "").replace(",", "."));
}

function formatarDataHora(value?: string) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("pt-BR");
}

function formatarData(value?: string) {
  if (!value) return "-";
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("pt-BR");
}

function baixarCsv(nomeArquivo: string, linhas: string[][]) {
  const csv = linhas
    .map((linha) =>
      linha
        .map((coluna) => `"${String(coluna ?? "").replace(/"/g, '""')}"`)
        .join(";")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Page() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);

  const [contas, setContas] = useState<Conta[]>([]);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [teleMotos, setTeleMotos] = useState<TeleMoto[]>([]);

  const [aba, setAba] = useState<Aba>("receber");
  const [busca, setBusca] = useState("");

  const [modal, setModal] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvandoTele, setSalvandoTele] = useState(false);

  const [tipo, setTipo] = useState<"pagar" | "receber">("receber");
  const [status, setStatus] = useState<"pendente" | "pago">("pendente");
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [parcelado, setParcelado] = useState(false);
  const [qtdParcelas, setQtdParcelas] = useState("1");
  const [categoria, setCategoria] = useState("geral");

  const [compraTeleId, setCompraTeleId] = useState("");
  const [fornecedorTele, setFornecedorTele] = useState("");
  const [valorTele, setValorTele] = useState("");
  const [observacaoTele, setObservacaoTele] = useState("");

  const [vendaExpandidaId, setVendaExpandidaId] = useState<string | null>(null);
  const [grupoParcelaExpandido, setGrupoParcelaExpandido] = useState<string | null>(null);

  useEffect(() => {
    const rawSession = localStorage.getItem("mhn_session");
    if (rawSession) {
      try {
        setSession(JSON.parse(rawSession));
      } catch {
        setSession(null);
      }
    }
    void carregarTudo();
  }, []);

  async function carregarTudo() {
    setCarregando(true);
    await Promise.all([
      carregarContas(),
      carregarVendas(),
      carregarCompras(),
      carregarProdutos(),
    ]);
    await carregarTeleMoto();
    setCarregando(false);
  }

  async function carregarContas() {
    const { data, error } = await supabase
      .from("contas")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar contas:", error);
      alert("Erro ao carregar contas: " + error.message);
      setContas([]);
      return;
    }

    const lista: Conta[] = (data || []).map((c: any) => ({
      id: String(c.id),
      tipo: c.tipo ?? "receber",
      nome: c.nome ?? "",
      descricao: c.descricao ?? "",
      valor: Number(c.valor || 0),
      vencimento: c.vencimento ?? undefined,
      observacao: c.observacao ?? "",
      status: c.status ?? "pendente",
      pagoEm: c.pago_em ?? c.pagoEm ?? undefined,
      criadoPor: c.criado_por ?? c.criadoPor ?? undefined,
      created_at: c.created_at ?? undefined,
      categoria: c.categoria ?? "geral",
      parcelado: Boolean(c.parcelado),
      qtdParcelas: Number(c.qtd_parcelas || 1),
      parcelaAtual: Number(c.parcela_atual || 1),
      grupoParcelas: c.grupo_parcelas ?? undefined,
      numeroParcela: Number(c.numero_parcela || 1),
    }));

    setContas(lista);
  }

  async function carregarVendas() {
    const { data, error } = await supabase
      .from("vendas")
      .select(`
        *,
        venda_itens (
          codigo,
          nome,
          preco,
          quantidade,
          custo
        )
      `)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar vendas:", error);
      alert("Erro ao carregar vendas: " + error.message);
      setVendas([]);
      return;
    }

    const lista: Venda[] = (data || []).map((v: any) => ({
      id: String(v.id),
      numero: v.numero ?? undefined,
      cliente: v.cliente ?? "",
      observacao: v.observacao ?? "",
      subtotal: Number(v.subtotal || 0),
      desconto: Number(v.desconto || 0),
      total: Number(v.total || 0),
      valorPago: Number(v.valor_pago || 0),
      troco: Number(v.troco || 0),
      faltaPagar: Number(v.falta_pagar || 0),
      data: v.created_at ?? "",
      usuario: v.usuario_nome ?? v.usuario ?? undefined,
      itens: Array.isArray(v.venda_itens)
        ? v.venda_itens.map((item: any) => ({
            codigo: item.codigo ?? "",
            nome: item.nome ?? "",
            preco: Number(item.preco || 0),
            quantidade: Number(item.quantidade || 0),
            custo: item.custo != null ? Number(item.custo) : 0,
          }))
        : [],
    }));

    setVendas(lista);
  }

  async function carregarCompras() {
    const { data, error } = await supabase
      .from("compras")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar compras:", error);
      alert("Erro ao carregar compras: " + error.message);
      setCompras([]);
      return;
    }

    const lista: Compra[] = (data || []).map((c: any) => ({
      id: String(c.id),
      nome: c.nome ?? c.produto_nome ?? "",
      valor: Number(c.valor || 0),
      quemComprou: c.quem_comprou ?? c.quemComprou ?? c.comprador ?? "",
      ondeComprou: c.onde_comprou ?? c.ondeComprou ?? "",
      descricao: c.descricao ?? "",
      data: c.created_at ?? c.data ?? c.data_compra ?? "",
    }));

    setCompras(lista);
  }

  async function carregarProdutos() {
    const { data, error } = await supabase.from("produtos").select("*");

    if (error) {
      console.error("Erro ao carregar produtos:", error);
      alert("Erro ao carregar produtos: " + error.message);
      setProdutos([]);
      return;
    }

    const lista: Produto[] = (data || []).map((p: any) => ({
      id: String(p.id),
      codigo: p.codigo ?? "",
      nome: p.nome ?? "",
      custo: p.custo != null ? Number(p.custo) : undefined,
      venda: p.venda != null ? Number(p.venda) : undefined,
      preco: p.preco != null ? Number(p.preco) : undefined,
      estoque: p.estoque != null ? Number(p.estoque) : undefined,
      ativo: p.ativo ?? true,
    }));

    setProdutos(lista);
  }

  async function carregarTeleMoto() {
    const { data, error } = await supabase
      .from("tele_moto")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar tele moto:", error);
      alert("Erro ao carregar tele moto: " + error.message);
      setTeleMotos([]);
      return;
    }

    const lista: TeleMoto[] = (data || []).map((t: any) => {
      const compraRelacionada = compras.find((c) => c.id === String(t.compra_id));

      return {
        id: String(t.id),
        compraId: t.compra_id ?? null,
        compraNome: compraRelacionada?.nome ?? null,
        fornecedor: t.fornecedor ?? null,
        valor: Number(t.valor || 0),
        observacao: t.observacao ?? "",
        criadoPor: t.criado_por ?? "",
        pagoEm: t.pago_em ?? null,
        created_at: t.created_at ?? "",
      };
    });

    setTeleMotos(lista);
  }

  const isPrivileged = session?.role === "dev" || session?.role === "admin";
  const isCaixa = session?.role === "caixa";
  const canSeeResumo = isPrivileged || isCaixa;

  function limpar() {
    setEditandoId(null);
    setTipo("receber");
    setStatus("pendente");
    setNome("");
    setDescricao("");
    setValor("");
    setVencimento("");
    setObservacao("");
    setParcelado(false);
    setQtdParcelas("1");
    setCategoria("geral");
  }

  function limparTeleMoto() {
    setCompraTeleId("");
    setFornecedorTele("");
    setValorTele("");
    setObservacaoTele("");
  }

  async function salvar() {
    if (!descricao.trim() || !valor.trim()) {
      alert("Preenche descrição e valor.");
      return;
    }

    const valorNumerico = moedaParaNumero(valor);
    const parcelasNumericas = Math.max(1, Number(qtdParcelas || 1));

    if (!valorNumerico || valorNumerico <= 0) {
      alert("Informe um valor válido.");
      return;
    }

    setSalvando(true);

    const payloadBase: any = {
      tipo,
      status,
      nome,
      descricao,
      valor: valorNumerico,
      vencimento: vencimento || null,
      observacao,
      criado_por: session?.nome || "Usuário",
      categoria,
      parcelado: parcelado && parcelasNumericas > 1,
      qtd_parcelas: parcelasNumericas,
      parcela_atual: 1,
      numero_parcela: 1,
      pago_em: status === "pago" ? new Date().toISOString() : null,
    };

    if (editandoId) {
      const contaAtual = contas.find((c) => c.id === editandoId);

      const { error } = await supabase
        .from("contas")
        .update({
          ...payloadBase,
          parcela_atual:
            payloadBase.parcelado && contaAtual?.parcelaAtual
              ? contaAtual.parcelaAtual
              : 1,
          numero_parcela:
            payloadBase.parcelado && contaAtual?.numeroParcela
              ? contaAtual.numeroParcela
              : 1,
        })
        .eq("id", editandoId);

      if (error) {
        console.error("Erro ao editar conta:", error);
        alert("Erro ao editar conta: " + error.message);
        setSalvando(false);
        return;
      }
    } else {
      if (parcelado && parcelasNumericas > 1) {
        const grupoParcelas = crypto.randomUUID();
        const valorParcela = Number((valorNumerico / parcelasNumericas).toFixed(2));

        const parcelas = Array.from({ length: parcelasNumericas }, (_, index) => ({
          ...payloadBase,
          valor: valorParcela,
          vencimento: vencimento ? addMonthsToDate(vencimento, index) : null,
          grupo_parcelas: grupoParcelas,
          parcela_atual: index + 1,
          numero_parcela: index + 1,
          status: index === 0 ? status : "pendente",
          pago_em: index === 0 && status === "pago" ? new Date().toISOString() : null,
        }));

        const { error } = await supabase.from("contas").insert(parcelas);

        if (error) {
          console.error("Erro ao criar parcelas:", error);
          alert("Erro ao criar parcelas: " + error.message);
          setSalvando(false);
          return;
        }
      } else {
        const { error } = await supabase.from("contas").insert({
          ...payloadBase,
          grupo_parcelas: crypto.randomUUID(),
        });

        if (error) {
          console.error("Erro ao criar conta:", error);
          alert("Erro ao criar conta: " + error.message);
          setSalvando(false);
          return;
        }
      }
    }

    setSalvando(false);
    setModal(false);
    limpar();
    await carregarContas();
  }

  function editar(c: Conta) {
    setEditandoId(c.id);
    setTipo(c.tipo);
    setStatus(c.status);
    setNome(c.nome);
    setDescricao(c.descricao);
    setValor(String(c.valor));
    setVencimento(c.vencimento || "");
    setObservacao(c.observacao);
    setParcelado(Boolean(c.parcelado));
    setQtdParcelas(String(c.qtdParcelas || 1));
    setCategoria(c.categoria || "geral");
    setModal(true);
  }

  async function pagarConta(id: string) {
    const { error } = await supabase
      .from("contas")
      .update({
        status: "pago",
        pago_em: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      console.error("Erro ao marcar pago:", error);
      alert("Erro ao marcar como pago: " + error.message);
      return;
    }

    await carregarContas();
  }

  async function desfazerConta(id: string) {
    const { error } = await supabase
      .from("contas")
      .update({
        status: "pendente",
        pago_em: null,
      })
      .eq("id", id);

    if (error) {
      console.error("Erro ao desfazer pagamento:", error);
      alert("Erro ao desfazer pagamento: " + error.message);
      return;
    }

    await carregarContas();
  }

  async function excluirConta(id: string) {
    const ok = window.confirm("Excluir esse lançamento?");
    if (!ok) return;

    const { error } = await supabase.from("contas").delete().eq("id", id);

    if (error) {
      console.error("Erro ao excluir conta:", error);
      alert("Erro ao excluir conta: " + error.message);
      return;
    }

    await carregarContas();
  }

  async function salvarTeleMoto() {
    const valorNumerico = moedaParaNumero(valorTele);
    const compra = compras.find((c) => c.id === compraTeleId);

    if (!compraTeleId) {
      alert("Selecione uma compra.");
      return;
    }

    if (!fornecedorTele.trim()) {
      alert("Informe o motoboy / fornecedor.");
      return;
    }

    if (!valorNumerico || valorNumerico <= 0) {
      alert("Informe um valor válido para a tele moto.");
      return;
    }

    setSalvandoTele(true);

    const { error } = await supabase.from("tele_moto").insert({
      compra_id: compraTeleId,
      fornecedor: fornecedorTele.trim(),
      valor: valorNumerico,
      observacao: observacaoTele.trim() || null,
      criado_por: session?.nome || "Usuário",
      status: "pago",
      pago_em: new Date().toISOString(),
    });

    setSalvandoTele(false);

    if (error) {
      console.error("Erro ao salvar tele moto:", error);
      alert("Erro ao salvar tele moto: " + error.message);
      return;
    }

    limparTeleMoto();
    await carregarTeleMoto();
    alert(`Tele moto lançada com sucesso para a compra "${compra?.nome || "-"}".`);
  }

  async function excluirTeleMoto(id: string) {
    const ok = window.confirm("Excluir esse lançamento de tele moto?");
    if (!ok) return;

    const { error } = await supabase.from("tele_moto").delete().eq("id", id);

    if (error) {
      console.error("Erro ao excluir tele moto:", error);
      alert("Erro ao excluir tele moto: " + error.message);
      return;
    }

    await carregarTeleMoto();
  }

  function vencido(c: Conta) {
    if (!c.vencimento || c.status === "pago") return false;
    const dataVenc = new Date(c.vencimento + "T23:59:59");
    return dataVenc < new Date();
  }

  function montarHtmlNotinhaVenda(venda: Venda) {
    const linhas = (venda.itens || [])
      .map((item) => {
        const subtotalItem = Number(item.quantidade || 0) * Number(item.preco || 0);

        return `
          <div style="margin-bottom:6px;">
            <div style="font-weight:700;">${item.nome}</div>
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span>${item.quantidade} x R$ ${formatarMoeda(Number(item.preco || 0))}</span>
              <span>${formatarMoeda(subtotalItem)}</span>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <html>
        <head>
          <style>
            @page { size: 80mm auto; margin: 0; }
            body { font-family: Arial; width: 80mm; padding: 4mm; }
            .line { border-top: 1px dashed #000; margin: 6px 0; }
            .row { display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <div style="text-align:center;font-weight:bold;">MHN Corte Laser</div>
          <div style="text-align:center;">Comprovante</div>

          <div class="line"></div>

          <div>Cliente: ${venda.cliente || "-"}</div>
          <div>Data: ${formatarDataHora(venda.data)}</div>
          <div>Vendedor: ${venda.usuario || "-"}</div>

          <div class="line"></div>

          ${linhas}

          <div class="line"></div>

          <div class="row"><span>Total</span><span>R$ ${Number(venda.total || 0).toFixed(2)}</span></div>
        </body>
      </html>
    `;
  }

  function reimprimirVendaResumo(venda: Venda) {
    const win = window.open("", "_blank");
    if (!win) {
      alert("Permita pop-up");
      return;
    }

    win.document.write(montarHtmlNotinhaVenda(venda));
    win.document.close();

    win.onload = () => {
      win.focus();
      win.print();
      win.onafterprint = () => {
        win.close();
      };
    };
  }

  const lista = useMemo(() => {
    const base = contas.filter((c) => {
      if (aba === "receber") return c.tipo === "receber" && c.status === "pendente";
      if (aba === "pagar") return c.tipo === "pagar" && c.status === "pendente";
      if (aba === "pagos") return c.status === "pago";
      return false;
    });

    const termo = busca.trim().toLowerCase();
    if (!termo) return base;

    return base.filter((c) =>
      [
        c.nome,
        c.descricao,
        c.observacao,
        c.criadoPor,
        c.categoria,
        c.parcelado ? "parcelado" : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(termo)
    );
  }, [contas, aba, busca]);

const listaAgrupada = useMemo(() => {
  const grupos = new Map<
    string,
    {
      id: string;
      nome: string;
      descricao: string;
      tipo: "pagar" | "receber";
      categoria?: string;
      criadoPor?: string;
      observacao?: string;
      parcelas: Conta[];
      valorTotal: number;
      qtdParcelas: number;
      qtdPagas: number;
      qtdPendentes: number;
      proximaParcela?: Conta;
      vencimentoMaisProximo?: string;
      ehParcelado: boolean;
    }
  >();

  for (const conta of lista) {
    const ehParcelado =
      Boolean(conta.parcelado) && Number(conta.qtdParcelas || 1) > 1;

    const chaveGrupo = ehParcelado
      ? conta.grupoParcelas || `grupo-${conta.nome}-${conta.descricao}`
      : `unico-${conta.id}`;

    if (!grupos.has(chaveGrupo)) {
      grupos.set(chaveGrupo, {
        id: chaveGrupo,
        nome: conta.nome || conta.descricao,
        descricao: conta.descricao,
        tipo: conta.tipo,
        categoria: conta.categoria,
        criadoPor: conta.criadoPor,
        observacao: conta.observacao,
        parcelas: [],
        valorTotal: 0,
        qtdParcelas: Number(conta.qtdParcelas || 1),
        qtdPagas: 0,
        qtdPendentes: 0,
        proximaParcela: undefined,
        vencimentoMaisProximo: undefined,
        ehParcelado,
      });
    }

    const grupo = grupos.get(chaveGrupo)!;
    grupo.parcelas.push(conta);
    grupo.valorTotal += Number(conta.valor || 0);
    grupo.qtdParcelas = Math.max(grupo.qtdParcelas, Number(conta.qtdParcelas || 1));

    if (conta.status === "pago") {
      grupo.qtdPagas += 1;
    } else {
      grupo.qtdPendentes += 1;
    }
  }

  return Array.from(grupos.values())
    .map((grupo) => {
      const parcelasOrdenadas = [...grupo.parcelas].sort((a, b) => {
        const na = Number(a.numeroParcela || a.parcelaAtual || 0);
        const nb = Number(b.numeroParcela || b.parcelaAtual || 0);
        return na - nb;
      });

      const proximaParcela = parcelasOrdenadas.find((p) => p.status === "pendente");

      return {
        ...grupo,
        parcelas: parcelasOrdenadas,
        proximaParcela,
        vencimentoMaisProximo: proximaParcela?.vencimento,
      };
    })
    .sort((a, b) => {
      const da = a.proximaParcela?.vencimento || a.parcelas[0]?.created_at || "";
      const db = b.proximaParcela?.vencimento || b.parcelas[0]?.created_at || "";
      return da.localeCompare(db);
    });
}, [lista]);

  const vendasMes = useMemo(() => {
    return vendas.filter((v) => {
      const d = parseAnyDate(v.data);
      return d ? isSameMonth(d) : false;
    });
  }, [vendas]);

  const comprasMes = useMemo(() => {
    return compras.filter((c) => {
      const d = parseAnyDate(c.data);
      return d ? isSameMonth(d) : false;
    });
  }, [compras]);

  const contasPagasMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "pagar") return false;
      if (c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasRecebidasMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "receber") return false;
      if (c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasPagarPendentesMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "pagar") return false;
      if (c.status !== "pendente") return false;
      const d = parseAnyDate(c.vencimento || c.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasReceberPendentesMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "receber") return false;
      if (c.status !== "pendente") return false;
      const d = parseAnyDate(c.vencimento || c.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const teleMotoMes = useMemo(() => {
    return teleMotos.filter((t) => {
      const d = parseAnyDate(t.pagoEm || t.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [teleMotos]);

  const totalVendidoMes = vendasMes.reduce((acc, v) => acc + Number(v.total || 0), 0);

  const totalRecebidoVendasMes = vendasMes.reduce(
    (acc, v) => acc + Number((v.valorPago || 0) - (v.troco || 0)),
    0
  );

  const totalRecebidoContasMes = contasRecebidasMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalRecebidoMes = totalRecebidoVendasMes + totalRecebidoContasMes;

  const totalAReceberMes = vendasMes.reduce(
    (acc, v) => acc + Number(v.faltaPagar || 0),
    0
  );

  const totalContasAReceberMes = contasReceberPendentesMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalContasAPagarMes = contasPagarPendentesMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalDespesasMes = contasPagasMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalComprasMes = comprasMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

const produtoPorCodigo = useMemo(() => {
  const mapa = new Map<string, Produto>();
  produtos.forEach((p) => {
    mapa.set(p.codigo, p);
  });
  return mapa;
}, [produtos]);

  const totalTeleMotoMes = teleMotoMes.reduce(
    (acc, t) => acc + Number(t.valor || 0),
    0
  );

  const lucroBrutoMes = vendasMes.reduce((acc, venda) => {
  const lucroDaVenda = (venda.itens || []).reduce((totalItens, item) => {
    const qtd = Number(item.quantidade || 0);
    const preco = Number(item.preco || 0);

    const produto = produtoPorCodigo.get(item.codigo);

    const custo =
      Number(item.custo || 0) > 0
        ? Number(item.custo || 0)
        : Number(produto?.custo || 0);

    return totalItens + (preco - custo) * qtd;
  }, 0);

  return acc + lucroDaVenda;
}, 0);

  const lucroLiquidoMes =
    lucroBrutoMes - totalDespesasMes - totalComprasMes - totalTeleMotoMes;

  const resultadoMes =
    totalRecebidoMes - totalDespesasMes - totalComprasMes - totalTeleMotoMes;

  const vendasRecentesMes = [...vendasMes]
    .sort((a, b) => {
      const da = parseAnyDate(a.data)?.getTime() || 0;
      const db = parseAnyDate(b.data)?.getTime() || 0;
      return db - da;
    })
    .slice(0, 6);

  const alertasProdutos = useMemo(() => {
    const semCusto = produtos.filter(
      (p) => p.ativo !== false && (!p.custo || Number(p.custo) <= 0)
    );

    const semPrecoVenda = produtos.filter((p) => {
      const precoVenda =
        p.venda != null ? Number(p.venda) : p.preco != null ? Number(p.preco) : 0;
      return p.ativo !== false && precoVenda <= 0;
    });

    const semEstoque = produtos.filter(
      (p) => p.ativo !== false && Number(p.estoque || 0) <= 0
    );

    return {
      semCusto,
      semPrecoVenda,
      semEstoque,
    };
  }, [produtos]);

  function exportarResumoCsv() {
    const linhas: string[][] = [
      ["Indicador", "Valor"],
      ["Vendas do mês", totalVendidoMes.toFixed(2)],
      ["Recebido no mês", totalRecebidoMes.toFixed(2)],
      ["A receber das vendas", totalAReceberMes.toFixed(2)],
      ["Contas a receber", totalContasAReceberMes.toFixed(2)],
      ["Contas a pagar", totalContasAPagarMes.toFixed(2)],
      ["Despesas pagas", totalDespesasMes.toFixed(2)],
      ["Compras do mês", totalComprasMes.toFixed(2)],
      ["Tele Moto do mês", totalTeleMotoMes.toFixed(2)],
      ["Lucro bruto do mês", lucroBrutoMes.toFixed(2)],
      ["Lucro líquido do mês", lucroLiquidoMes.toFixed(2)],
      ["Resultado do mês", resultadoMes.toFixed(2)],
      [],
      ["Alertas", "Quantidade"],
      ["Produtos sem custo", String(alertasProdutos.semCusto.length)],
      ["Produtos sem preço de venda", String(alertasProdutos.semPrecoVenda.length)],
      ["Produtos sem estoque", String(alertasProdutos.semEstoque.length)],
    ];

    baixarCsv("resumo-financeiro.csv", linhas);
  }

  if (carregando) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Carregando...</p>
      </main>
    );
  }

  const maxAlertas = Math.max(
    alertasProdutos.semCusto.length,
    alertasProdutos.semPrecoVenda.length,
    alertasProdutos.semEstoque.length,
    1
  );

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-6 lg:px-8">
        <header className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-950 to-zinc-900 p-5 shadow-2xl shadow-black/30">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(168,85,247,0.14),transparent_28%),radial-gradient(circle_at_left,rgba(34,197,94,0.10),transparent_24%)]" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <button
                onClick={() => router.push("/dashboard")}
                className="mt-1 flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900/70 text-lg text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
              >
                ←
              </button>

              <div>
                <div className="inline-flex items-center rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-300">
                  Gestão financeira
                </div>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
                  Financeiro
                </h1>
                <p className="mt-2 max-w-3xl text-sm text-zinc-400">
                  Controle de contas a pagar, contas a receber, parcelas, tele moto
                  e visão consolidada do mês com alertas operacionais.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  Caixa do mês
                </p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    resultadoMes >= 0 ? "text-green-400" : "text-red-400"
                  }`}
                >
                  {formatarMoeda(resultadoMes)}
                </p>
              </div>

              <button
                onClick={carregarTudo}
                className="rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
              >
                Atualizar ↻
              </button>

              {aba === "resumo" && (
                <button
                  onClick={exportarResumoCsv}
                  className="rounded-2xl border border-emerald-700/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  Exportar CSV
                </button>
              )}
            </div>
          </div>
        </header>

        <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <TopCard
            titulo="A receber"
            valor={formatarMoeda(totalContasAReceberMes)}
            destaque="receber"
          />
          <TopCard
            titulo="A pagar"
            valor={formatarMoeda(totalContasAPagarMes)}
            destaque="pagar"
          />
          <TopCard
            titulo="Pagos"
            valor={formatarMoeda(totalDespesasMes)}
            destaque="neutro"
          />
          <TopCard
            titulo="Compras do mês"
            valor={formatarMoeda(totalComprasMes)}
            destaque="pagar"
          />
          <TopCard
            titulo="Tele Moto do mês"
            valor={formatarMoeda(totalTeleMotoMes)}
            destaque="pagar"
          />
          <TopCard
            titulo="Recebido no mês"
            valor={formatarMoeda(totalRecebidoMes)}
            destaque="receber"
          />
        </section>

        <div
          className={`mt-6 grid rounded-2xl border border-zinc-800 bg-zinc-950 p-1.5 ${
            canSeeResumo ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          {[
            { key: "receber", label: "A receber" },
            { key: "pagar", label: "A pagar" },
            { key: "pagos", label: "Pagos" },
            { key: "telemoto", label: "Tele Moto" },
            ...(canSeeResumo ? [{ key: "resumo", label: "Resumo do mês" }] : []),
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setAba(t.key as Aba)}
              className={`rounded-xl px-4 py-3 text-sm font-medium transition ${
                aba === t.key
                  ? "bg-white text-black shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {aba !== "resumo" && aba !== "telemoto" && (
          <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
            <input
              placeholder="Buscar por nome, descrição, observação, categoria..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-500"
            />
          </div>
        )}

        {aba === "telemoto" ? (
          <div className="mt-6 grid gap-4 xl:grid-cols-[1.05fr_1.2fr]">
            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
              <div className="mb-5">
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  Lançamento
                </p>
                <h2 className="mt-1 text-lg font-semibold">Nova Tele Moto</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Vincule a tele moto a uma compra da loja. Ela entra direto como
                  custo pago.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm text-zinc-400">
                    Compra vinculada
                  </label>
                  <select
                    value={compraTeleId}
                    onChange={(e) => setCompraTeleId(e.target.value)}
                    className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none"
                  >
                    <option value="">Selecione uma compra</option>
                    {compras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {`${c.nome || "Compra sem nome"} • ${formatarMoeda(
                          Number(c.valor || 0)
                        )} • ${formatarDataHora(c.data)}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Nome da compra"
                    value={compras.find((c) => c.id === compraTeleId)?.nome || "-"}
                    readOnly
                  />
                  <Field
                    label="Fornecedor / Motoboy"
                    value={fornecedorTele}
                    onChange={setFornecedorTele}
                    placeholder="Ex.: Motoboy João"
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Valor da tele moto"
                    value={valorTele}
                    onChange={(v) => setValorTele(formatarEntradaMoeda(v))}
                    placeholder="0.00"
                    inputMode="numeric"
                  />
                  <Field
                    label="Lançado por"
                    value={session?.nome || "Usuário"}
                    readOnly
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-zinc-400">
                    Observação
                  </label>
                  <textarea
                    value={observacaoTele}
                    onChange={(e) => setObservacaoTele(e.target.value)}
                    placeholder="Observações do frete / tele moto"
                    className="min-h-[110px] w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none"
                  />
                </div>

                <button
                  onClick={salvarTeleMoto}
                  disabled={salvandoTele}
                  className="w-full rounded-2xl bg-purple-600 p-3 font-semibold transition hover:bg-purple-500 disabled:opacity-50"
                >
                  {salvandoTele ? "Salvando..." : "Salvar Tele Moto"}
                </button>
              </div>
            </section>

            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Histórico
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    Tele motos lançadas
                  </h2>
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-right">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">
                    Mês atual
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {formatarMoeda(totalTeleMotoMes)}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {teleMotos.length === 0 ? (
                  <EmptyState texto="Nenhum lançamento de tele moto encontrado." />
                ) : (
                  teleMotos.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition hover:border-zinc-700"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-white">
                              {t.compraNome || "Compra não informada"}
                            </p>
                            <StatusBadge texto="Pago no ato" variant="success" />
                            <StatusBadge texto="Tele Moto" variant="info" />
                          </div>

                          <div className="mt-2 grid gap-2 text-sm text-zinc-400 md:grid-cols-2">
                            <p>Fornecedor / Motoboy: {t.fornecedor || "-"}</p>
                            <p>Criado por: {t.criadoPor || "-"}</p>
                            <p>Compra vinculada: {t.compraId || "-"}</p>
                            <p>Data: {formatarDataHora(t.pagoEm || t.created_at)}</p>
                          </div>

                          {t.observacao && (
                            <p className="mt-2 text-sm text-zinc-500">
                              Obs: {t.observacao}
                            </p>
                          )}
                        </div>

                        <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 lg:w-72">
                          <div className="space-y-2">
                            <ResumoLinhaVenda
                              label="Valor"
                              valor={formatarMoeda(t.valor)}
                              valorClass="text-red-400"
                            />
                            <ResumoLinhaVenda
                              label="Pago em"
                              valor={formatarDataHora(t.pagoEm || t.created_at)}
                            />
                          </div>

                          <div className="mt-4 flex gap-2">
                            <ActionButton
                              texto="Excluir"
                              onClick={() => excluirTeleMoto(t.id)}
                              variant="ghostDanger"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        ) : aba !== "resumo" ? (
  <div className="mt-6 space-y-4">
    {listaAgrupada.length === 0 ? (
      <EmptyState texto="Nenhum lançamento encontrado." />
    ) : (
      listaAgrupada.map((grupo) => {
        const expandido = grupoParcelaExpandido === grupo.id;
        const contaUnica = grupo.parcelas[0];
        const statusGeral = grupo.qtdPendentes > 0 ? "pendente" : "pago";

        return (
          <div
            key={grupo.id}
            className={`rounded-3xl border bg-zinc-950 p-5 shadow-xl shadow-black/20 ${
              grupo.proximaParcela && vencido(grupo.proximaParcela)
                ? "border-red-700/70"
                : "border-zinc-800"
            }`}
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-lg font-semibold text-white">
                    {grupo.nome}
                  </p>

                  <StatusBadge
                    texto={grupo.tipo === "receber" ? "Receber" : "Pagar"}
                    variant={grupo.tipo === "receber" ? "success" : "danger"}
                  />

                  <StatusBadge
                    texto={statusGeral === "pago" ? "Pago" : "Pendente"}
                    variant={statusGeral === "pago" ? "neutral" : "warning"}
                  />

                  {grupo.ehParcelado && (
                    <StatusBadge
                      texto={`${grupo.parcelas.length}/${grupo.qtdParcelas} nesta aba`}
                      variant="info"
                    />
                  )}

                  {contaUnica?.categoria === "telemoto" && (
                    <StatusBadge texto="Tele Moto" variant="info" />
                  )}

                  {grupo.ehParcelado && (
                    <button
                      onClick={() =>
                        setGrupoParcelaExpandido((prev) =>
                          prev === grupo.id ? null : grupo.id
                        )
                      }
                      className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-sm text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-800"
                      title={expandido ? "Ocultar parcelas" : "Mostrar parcelas"}
                    >
                      {expandido ? "−" : "+"}
                    </button>
                  )}
                </div>

                <p className="mt-2 text-sm text-zinc-400">{grupo.descricao}</p>

                <div className="mt-3 grid gap-2 text-sm text-zinc-500 md:grid-cols-2 xl:grid-cols-4">
                  <p>Nome referência: {grupo.nome || "-"}</p>
                  <p>Categoria: {grupo.categoria || "geral"}</p>
                  <p>Criado por: {grupo.criadoPor || "-"}</p>
                  <p>
                    Próximo vencimento:{" "}
                    {grupo.vencimentoMaisProximo
                      ? formatarData(grupo.vencimentoMaisProximo)
                      : contaUnica?.vencimento
                      ? formatarData(contaUnica.vencimento)
                      : "-"}
                  </p>
                </div>

                {grupo.proximaParcela && vencido(grupo.proximaParcela) && (
                  <p className="mt-3 text-sm font-medium text-red-400">
                    ⚠ Conta vencida e ainda pendente.
                  </p>
                )}

                {grupo.observacao && (
                  <p className="mt-3 text-sm text-zinc-500">
                    Obs: {grupo.observacao}
                  </p>
                )}

                {grupo.ehParcelado && expandido && (
                  <div className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
                    {grupo.parcelas.map((parcela) => (
                      <div
                        key={parcela.id}
                        className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium text-white">
                                Parcela {parcela.numeroParcela || parcela.parcelaAtual || 1}/{parcela.qtdParcelas || 1}
                              </p>

                              <StatusBadge
                                texto={parcela.status === "pago" ? "Pago" : "Pendente"}
                                variant={parcela.status === "pago" ? "neutral" : "warning"}
                              />
                            </div>

                            <div className="mt-2 grid gap-2 text-sm text-zinc-500 md:grid-cols-3">
                              <p>Valor: {formatarMoeda(parcela.valor)}</p>
                              <p>
                                Vencimento:{" "}
                                {parcela.vencimento ? formatarData(parcela.vencimento) : "-"}
                              </p>
                              <p>
                                Pago em:{" "}
                                {parcela.pagoEm ? formatarDataHora(parcela.pagoEm) : "-"}
                              </p>
                            </div>

                            {parcela.observacao && (
                              <p className="mt-2 text-sm text-zinc-500">
                                Obs: {parcela.observacao}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <ActionButton
                              texto="Editar"
                              onClick={() => editar(parcela)}
                              variant="neutral"
                            />

                            {parcela.status === "pendente" ? (
                              <ActionButton
                                texto={parcela.tipo === "receber" ? "Receber agora" : "Pagar agora"}
                                onClick={() => pagarConta(parcela.id)}
                                variant={parcela.tipo === "receber" ? "success" : "danger"}
                              />
                            ) : (
                              <ActionButton
                                texto="Desfazer"
                                onClick={() => desfazerConta(parcela.id)}
                                variant="neutral"
                              />
                            )}

                            <ActionButton
                              texto="Excluir"
                              onClick={() => excluirConta(parcela.id)}
                              variant="ghostDanger"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 lg:w-80">
                <div className="space-y-2">
                  <ResumoLinhaVenda
                    label={grupo.ehParcelado ? "Valor das parcelas desta aba" : "Valor"}
                    valor={formatarMoeda(grupo.valorTotal)}
                    valorClass={grupo.tipo === "receber" ? "text-green-400" : "text-red-400"}
                  />
                  <ResumoLinhaVenda label="Status" valor={statusGeral} />
                  {grupo.ehParcelado && (
                    <ResumoLinhaVenda
                      label="Parcelamento"
                      valor={`${grupo.parcelas.length}/${grupo.qtdParcelas} nesta aba`}
                    />
                  )}
                </div>

                {!grupo.ehParcelado && contaUnica && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <ActionButton
                      texto="Editar"
                      onClick={() => editar(contaUnica)}
                      variant="neutral"
                    />

                    {contaUnica.status === "pendente" ? (
                      <ActionButton
                        texto={contaUnica.tipo === "receber" ? "Receber agora" : "Pagar agora"}
                        onClick={() => pagarConta(contaUnica.id)}
                        variant={contaUnica.tipo === "receber" ? "success" : "danger"}
                      />
                    ) : (
                      <ActionButton
                        texto="Desfazer"
                        onClick={() => desfazerConta(contaUnica.id)}
                        variant="neutral"
                      />
                    )}

                    <ActionButton
                      texto="Excluir"
                      onClick={() => excluirConta(contaUnica.id)}
                      variant="ghostDanger"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })
    )}
  </div>
)
         : (
          <div className="mt-6 space-y-4">
            <div className="grid gap-4 xl:grid-cols-[1.25fr_0.95fr]">
              <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-zinc-500">
                      Resumo do mês
                    </p>
                    <h2 className="mt-1 text-lg font-semibold">
                      Resultado e movimentações
                    </h2>
                  </div>

                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <p className="text-xs text-zinc-500">Entradas</p>
                    <p className="text-xl font-semibold text-green-400">
                      {formatarMoeda(totalRecebidoMes)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <p className="text-xs text-zinc-500">Saídas</p>
                    <p className="text-xl font-semibold text-red-400">
                      {formatarMoeda(
                        totalDespesasMes + totalComprasMes + totalTeleMotoMes
                      )}
                    </p>
                  </div>

                  <div className="md:col-span-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
                    <p className="text-sm text-zinc-400 mb-1">Saldo de caixa do mês</p>
                    <p
                      className={`text-xl font-medium text-green-400 ${
                        resultadoMes >= 0 ? "text-green-400" : "text-red-400"
                      }`}
                    >
                      {formatarMoeda(resultadoMes)}
                    </p>

                    <div className="mt-4 border-t border-zinc-800 pt-4">
                      <p className="text-sm text-zinc-400 mb-1">Lucro líquido do mês</p>
<p
  className={`text-3xl font-bold ${
    lucroLiquidoMes >= 0 ? "text-emerald-400" : "text-red-400"
  }`}
>
  {formatarMoeda(lucroLiquidoMes)}
</p>

                      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-400 space-y-2">
  <p>
    <span className="text-zinc-300 font-medium">Entradas:</span> dinheiro que entrou no caixa (vendas e recebimentos).
  </p>

  <p>
    <span className="text-zinc-300 font-medium">Saídas:</span> despesas, compras e tele moto pagas no mês.
  </p>

  <p>
    <span className="text-zinc-300 font-medium">Resultado do mês:</span>{" "}
    saldo de caixa (entradas - saídas). Não representa lucro real.
  </p>

  <p>
    <span className="text-zinc-300 font-medium">Lucro líquido:</span>{" "}
    lucro real considerando custo dos produtos vendidos e todas as despesas.
  </p>
</div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                <div className="mb-4">
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Alertas operacionais
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    O que falta informação
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Itens que precisam ser ajustados para o financeiro ficar mais
                    confiável.
                  </p>
                </div>

                <div className="space-y-4">
                  <AlertBar
                    titulo="Produtos sem custo"
                    valor={alertasProdutos.semCusto.length}
                    max={maxAlertas}
                    variant="warning"
                  />
                  <AlertBar
                    titulo="Produtos sem preço de venda"
                    valor={alertasProdutos.semPrecoVenda.length}
                    max={maxAlertas}
                    variant="danger"
                  />
                  <AlertBar
                    titulo="Produtos sem estoque"
                    valor={alertasProdutos.semEstoque.length}
                    max={maxAlertas}
                    variant="neutral"
                  />

                  <div className="grid gap-3 pt-2 md:grid-cols-3">
                    <MiniResumo
                      label="Sem custo"
                      value={String(alertasProdutos.semCusto.length)}
                    />
                    <MiniResumo
                      label="Sem preço"
                      value={String(alertasProdutos.semPrecoVenda.length)}
                    />
                    <MiniResumo
                      label="Sem estoque"
                      value={String(alertasProdutos.semEstoque.length)}
                    />
                  </div>
                </div>
              </section>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                <div className="mb-4">
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Itens recentes
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    Últimas vendas do mês
                  </h2>
                </div>

                {vendasRecentesMes.length === 0 ? (
                  <EmptyState texto="Nenhuma venda no mês." />
                ) : (
                  <div className="space-y-3">
                    {vendasRecentesMes.map((v) => {
                      const expandida = vendaExpandidaId === v.id;

                      const custoTotalVenda = (v.itens || []).reduce((acc, item) => {
  const produto = produtoPorCodigo.get(item.codigo);
  const custoUnitario =
    Number(item.custo || 0) > 0
      ? Number(item.custo || 0)
      : Number(produto?.custo || 0);

  return acc + custoUnitario * Number(item.quantidade || 0);
}, 0);

const valorVendaTotal = Number(v.total || 0);
const lucroVenda = valorVendaTotal - custoTotalVenda;

                      return (
                        <div
                          key={v.id}
                          className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-white">
                                  {v.cliente || "Cliente não informado"}
                                </p>

                                <button
                                  onClick={() =>
                                    setVendaExpandidaId((prev) =>
                                      prev === v.id ? null : v.id
                                    )
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-sm text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-800"
                                  title={expandida ? "Ocultar itens" : "Mostrar itens"}
                                >
                                  {expandida ? "−" : "+"}
                                </button>
                              </div>

                              <p className="mt-1 text-xs text-zinc-500">
                                {v.numero ? `${v.numero} • ` : ""}
                                {formatarDataHora(v.data)}
                              </p>

                              {v.usuario && (
                                <p className="mt-1 text-xs text-zinc-600">
                                  Venda por: {v.usuario}
                                </p>
                              )}
                            </div>

                            <div className="text-right">
                              <p className="font-semibold text-green-400">
                                {formatarMoeda(valorVendaTotal)}
                              </p>

                              <p className="text-xs text-zinc-500">
                                Pago:{" "}
                                {formatarMoeda(
                                  Number((v.valorPago || 0) - (v.troco || 0))
                                )}
                              </p>

                              <button
                                onClick={() => reimprimirVendaResumo(v)}
                                className="mt-2 rounded-lg border border-blue-700 bg-blue-950/30 px-3 py-1 text-xs text-blue-300 hover:bg-blue-900/40"
                              >
                                Reimprimir
                              </button>
                            </div>
                          </div>

                          {expandida && (
                            <div className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
                              {v.itens.length === 0 ? (
                                <p className="text-sm text-zinc-500">
                                  Nenhum item detalhado encontrado.
                                </p>
                              ) : (
                                <>
                                  {v.itens.map((item, index) => {
                                    const qtd = Number(item.quantidade || 0);
const preco = Number(item.preco || 0);

const produto = produtoPorCodigo.get(item.codigo);
const custo =
  Number(item.custo || 0) > 0
    ? Number(item.custo || 0)
    : Number(produto?.custo || 0);

const valorVendaItem = qtd * preco;
const custoItem = qtd * custo;
const lucroItem = valorVendaItem - custoItem;

                                    return (
                                      <div
                                        key={`${v.id}-${index}`}
                                        className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-3 text-sm"
                                      >
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <p className="truncate font-medium text-white">
                                              {item.nome}
                                            </p>
                                            <p className="text-xs text-zinc-500">
                                              Código: {item.codigo || "-"} • {qtd}x
                                            </p>
                                          </div>

                                          <div className="text-right text-xs space-y-1">
                                            <p className="text-zinc-400">
                                              Venda:{" "}
                                              <span className="text-white">
                                                {formatarMoeda(valorVendaItem)}
                                              </span>
                                            </p>
                                            <p className="text-zinc-400">
                                              Custo:{" "}
                                              <span className="text-yellow-300">
                                                {formatarMoeda(custoItem)}
                                              </span>
                                            </p>
                                            <p
                                              className={
                                                lucroItem >= 0
                                                  ? "text-emerald-400 font-semibold"
                                                  : "text-red-400 font-semibold"
                                              }
                                            >
                                              Lucro: {formatarMoeda(lucroItem)}
                                            </p>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}

                                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-3">
                                    <div className="flex items-center justify-between text-sm">
                                      <span className="text-zinc-400">Custo total da venda</span>
                                      <span className="text-yellow-300 font-medium">
                                        {formatarMoeda(custoTotalVenda)}
                                      </span>
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-sm">
                                      <span className="text-zinc-400">Valor de venda</span>
                                      <span className="text-white font-medium">
                                        {formatarMoeda(valorVendaTotal)}
                                      </span>
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-sm">
                                      <span className="text-zinc-400">Lucro da venda</span>
                                      <span
                                        className={`font-semibold ${
                                          lucroVenda >= 0 ? "text-emerald-400" : "text-red-400"
                                        }`}
                                      >
                                        {formatarMoeda(lucroVenda)}
                                      </span>
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                <div className="mb-4">
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Produtos
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    Pendências de cadastro
                  </h2>
                </div>

                <div className="space-y-4">
                  <WarningList
                    titulo="Produtos sem custo"
                    itens={alertasProdutos.semCusto.map(
                      (p) => `${p.nome} • ${p.codigo}`
                    )}
                    emptyText="Nenhum produto sem custo."
                  />

                  <WarningList
                    titulo="Produtos sem preço de venda"
                    itens={alertasProdutos.semPrecoVenda.map(
                      (p) => `${p.nome} • ${p.codigo}`
                    )}
                    emptyText="Nenhum produto sem preço."
                  />

                  <WarningList
                    titulo="Produtos sem estoque"
                    itens={alertasProdutos.semEstoque.map(
                      (p) => `${p.nome} • ${p.codigo}`
                    )}
                    emptyText="Nenhum produto sem estoque."
                  />
                </div>
              </section>
            </div>
          </div>
        )}

        {aba !== "resumo" && aba !== "telemoto" && (
          <button
            onClick={() => {
              limpar();
              setModal(true);
            }}
            className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-600 text-2xl shadow-lg shadow-purple-900/40 transition hover:bg-purple-500"
          >
            +
          </button>
        )}

        {modal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-2xl rounded-3xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Lançamento
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    {editandoId ? "Editar conta" : "Novo lançamento"}
                  </h2>
                </div>

                <button
                  onClick={() => setModal(false)}
                  className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-300 transition hover:bg-zinc-700"
                >
                  ✕
                </button>
              </div>

              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <ToggleButton
                    active={tipo === "receber"}
                    onClick={() => setTipo("receber")}
                    activeClass="bg-green-600 text-white"
                    inactiveClass="bg-zinc-900 text-zinc-400"
                  >
                    Receber
                  </ToggleButton>

                  <ToggleButton
                    active={tipo === "pagar"}
                    onClick={() => setTipo("pagar")}
                    activeClass="bg-red-600 text-white"
                    inactiveClass="bg-zinc-900 text-zinc-400"
                  >
                    Pagar
                  </ToggleButton>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <ToggleButton
                    active={status === "pendente"}
                    onClick={() => setStatus("pendente")}
                    activeClass="bg-yellow-500 text-black"
                    inactiveClass="bg-zinc-900 text-zinc-400"
                  >
                    Pendente
                  </ToggleButton>

                  <ToggleButton
                    active={status === "pago"}
                    onClick={() => setStatus("pago")}
                    activeClass="bg-zinc-200 text-black"
                    inactiveClass="bg-zinc-900 text-zinc-400"
                  >
                    Pago
                  </ToggleButton>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Nome"
                    value={nome}
                    onChange={setNome}
                    placeholder="Ex.: Boleto energia"
                  />
                  <Field
                    label="Valor"
                    value={valor}
                    onChange={(v) => setValor(formatarEntradaMoeda(v))}
                    placeholder="0.00"
                    inputMode="numeric"
                  />
                </div>

                <Field
                  label="Descrição"
                  value={descricao}
                  onChange={setDescricao}
                  placeholder="Descrição do lançamento"
                />

                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Vencimento"
                    value={vencimento}
                    onChange={setVencimento}
                    type="date"
                  />
                  <Field
                    label="Categoria"
                    value={categoria}
                    onChange={setCategoria}
                    placeholder="geral"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-zinc-400">Observação</label>
                  <textarea
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    className="min-h-[100px] w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none"
                  />
                </div>

                {!editandoId && (
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                    <label className="flex items-center gap-3 text-sm text-zinc-300">
                      <input
                        type="checkbox"
                        checked={parcelado}
                        onChange={(e) => setParcelado(e.target.checked)}
                        className="h-4 w-4"
                      />
                      Lançamento parcelado
                    </label>

                    {parcelado && (
                      <div className="mt-4">
                        <Field
                          label="Quantidade de parcelas"
                          value={qtdParcelas}
                          onChange={setQtdParcelas}
                          type="number"
                        />
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={salvar}
                  disabled={salvando}
                  className="w-full rounded-2xl bg-purple-600 p-3 font-semibold transition hover:bg-purple-500 disabled:opacity-50"
                >
                  {salvando ? "Salvando..." : editandoId ? "Salvar alterações" : "Salvar lançamento"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function TopCard({
  titulo,
  valor,
  destaque,
}: {
  titulo: string;
  valor: string;
  destaque: "receber" | "pagar" | "neutro";
}) {
  const color =
    destaque === "receber"
      ? "text-green-400"
      : destaque === "pagar"
      ? "text-red-400"
      : "text-white";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{titulo}</p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{valor}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  readOnly = false,
  type = "text",
  inputMode,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <div>
      <label className="mb-2 block text-sm text-zinc-400">{label}</label>
      <input
  type={type}
  inputMode={inputMode}
  value={value}
  readOnly={readOnly}
  onChange={(e) => onChange?.(e.target.value)}
  placeholder={placeholder}
  className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none placeholder:text-zinc-500 read-only:text-zinc-400"
/>
    </div>
  );
}

function EmptyState({ texto }: { texto: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-6 text-sm text-zinc-500">
      {texto}
    </div>
  );
}

function ResumoLinhaVenda({
  label,
  valor,
  valorClass = "text-white",
}: {
  label: string;
  valor: string;
  valorClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-zinc-500">{label}</span>
      <span className={`font-medium ${valorClass}`}>{valor}</span>
    </div>
  );
}

function StatusBadge({
  texto,
  variant,
}: {
  texto: string;
  variant: "success" | "danger" | "warning" | "neutral" | "info";
}) {
  const map: Record<string, string> = {
    success: "border-green-500/30 bg-green-500/10 text-green-300",
    danger: "border-red-500/30 bg-red-500/10 text-red-300",
    warning: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
    neutral: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  };

  return (
    <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${map[variant]}`}>
      {texto}
    </span>
  );
}

function ActionButton({
  texto,
  onClick,
  variant,
}: {
  texto: string;
  onClick: () => void;
  variant: "success" | "danger" | "neutral" | "ghostDanger";
}) {
  const map: Record<string, string> = {
    success: "bg-green-600 hover:bg-green-500 text-white",
    danger: "bg-red-600 hover:bg-red-500 text-white",
    neutral: "bg-zinc-800 hover:bg-zinc-700 text-zinc-200",
    ghostDanger: "border border-red-700 bg-red-950/30 text-red-300 hover:bg-red-950/50",
  };

  return (
    <button
      onClick={onClick}
      className={`rounded-xl px-3 py-2 text-sm font-medium transition ${map[variant]}`}
    >
      {texto}
    </button>
  );
}

function ToggleButton({
  active,
  onClick,
  children,
  activeClass,
  inactiveClass,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  activeClass: string;
  inactiveClass: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl px-4 py-3 text-sm font-medium transition ${
        active ? activeClass : inactiveClass
      }`}
    >
      {children}
    </button>
  );
}

function AlertBar({
  titulo,
  valor,
  max,
  variant,
}: {
  titulo: string;
  valor: number;
  max: number;
  variant: "warning" | "danger" | "neutral";
}) {
  const largura = `${Math.max(8, (valor / Math.max(max, 1)) * 100)}%`;

  const cor =
    variant === "warning"
      ? "bg-yellow-400"
      : variant === "danger"
      ? "bg-red-400"
      : "bg-zinc-400";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-300">{titulo}</p>
        <p className="text-sm font-semibold text-white">{valor}</p>
      </div>

      <div className="h-2 rounded-full bg-zinc-800">
        <div className={`h-2 rounded-full ${cor}`} style={{ width: largura }} />
      </div>
    </div>
  );
}

function MiniResumo({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

function WarningList({
  titulo,
  itens,
  emptyText,
}: {
  titulo: string;
  itens: string[];
  emptyText: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <p className="mb-3 text-sm font-medium text-white">{titulo}</p>

      {itens.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {itens.slice(0, 6).map((item) => (
            <div
              key={item}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-300"
            >
              {item}
            </div>
          ))}
          {itens.length > 6 && (
            <p className="text-xs text-zinc-500">+ {itens.length - 6} item(ns) adicionais</p>
          )}
        </div>
      )}
    </div>
  );
}