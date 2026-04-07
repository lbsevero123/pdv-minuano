"use client";

import { registrarAuditoria } from "../../lib/audit";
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
    precoOriginal?: number;
    descontoUnitario?: number;
    descontoTotal?: number;
    quantidade: number;
    produtoId?: string | null;
    custo?: number;
  }>;
};

type Conta = {
  id: string;
  tipo: "pagar" | "receber";
  nome: string;
  descricao?: string;
  valor: number;
  vencimento?: string;
  observacao?: string;
  status: "pendente" | "pago";
  pagoEm?: string;
  criadoPor?: string;
  created_at?: string;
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
  valor: number;
  fornecedor?: string | null;
  observacao?: string | null;
  criadoPor?: string | null;
  pagoEm?: string | null;
  created_at?: string;
};

type Aba =
  | "dashboard"
  | "financeiro"
  | "caixa"
  | "analise"
  | "vendas"
  | "explodir";

type ItemDetalhado = {
  codigo: string;
  nome: string;
  quantidade: number;
  precoUnitario: number;
  precoOriginalUnitario: number;
  custoUnitario: number;
  vendaTotal: number;
  custoTotal: number;

  descontoAlteracaoPreco: number;
  descontoVendaRateado: number;
  descontoTotalItem: number;

  lucroSemDesconto: number;
  percentualDesconto: number;
  lucroFinal: number;
};

type VendaMetricas = {
  subtotal: number;
  desconto: number;
  total: number;
  pagoLiquido: number;
  custoTotal: number;
  lucroSemDesconto: number;
  lucroFinal: number;
  impactoDesconto: number;
  itensDetalhados: ItemDetalhado[];
};

type CaixaPeriodo = {
  label: string;
  inicio: Date;
  fim: Date;
  vendasRecebidas: number;
  contasRecebidas: number;
  entradas: number;
  contasPagas: number;
  compras: number;
  teleMoto: number;
  saidas: number;
  saldo: number;
};

function parseAnyDate(value?: string): Date | null {
  if (!value) return null;

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return null;

  return d;
}

function isSameMonth(date: Date, ref = new Date()) {
  return (
    date.getMonth() === ref.getMonth() &&
    date.getFullYear() === ref.getFullYear()
  );
}

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function inRange(date: Date, start: Date, end: Date) {
  return date >= start && date < end;
}

function formatarMoeda(valor: number) {
  const texto = valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  return texto.replace("-", "- ");
}

function formatarDataHora(value?: string) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("pt-BR");
}

function formatarDataCurta(date: Date) {
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
}

export default function ResumoFinanceiroPage() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [aba, setAba] = useState<Aba>("dashboard");

  const [vendas, setVendas] = useState<Venda[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [teleMotos, setTeleMotos] = useState<TeleMoto[]>([]);

  const [deletandoVendaId, setDeletandoVendaId] = useState<string | null>(null);
  const [vendaSelecionadaId, setVendaSelecionadaId] = useState<string | null>(null);
  const [filtroCaixa, setFiltroCaixa] = useState<"7" | "15" | "mes">("mes");
  const [diaCaixaSelecionado, setDiaCaixaSelecionado] = useState<string>("");

  useEffect(() => {
    const rawSession = localStorage.getItem("mhn_session");

    if (!rawSession) {
      router.push("/");
      return;
    }

    try {
      const parsed = JSON.parse(rawSession) as SessionData;
      setSession(parsed);
    } catch {
      localStorage.removeItem("mhn_session");
      router.push("/");
      return;
    }

    void carregarTudo();
  }, [router]);

  async function carregarTudo() {
    setLoaded(false);
    await Promise.all([
      carregarVendas(),
      carregarContas(),
      carregarCompras(),
      carregarProdutos(),
      carregarTeleMoto(),
    ]);
    setLoaded(true);
  }

  async function carregarVendas() {
    const { data, error } = await supabase
      .from("vendas")
      .select(`
        id,
        numero,
        cliente,
        observacao,
        subtotal,
        desconto,
        total,
        valor_pago,
        troco,
        falta_pagar,
        created_at,
        usuario,
        venda_itens (
          produto_id,
          codigo,
          nome,
          preco,
          preco_original,
          desconto_unitario,
          desconto_total,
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
      usuario: v.usuario ?? "",
      observacao: v.observacao ?? "",
      subtotal: Number(v.subtotal || 0),
      desconto: Number(v.desconto || 0),
      total: Number(v.total || 0),
      valorPago: Number(v.valor_pago || 0),
      troco: Number(v.troco || 0),
      faltaPagar: Number(v.falta_pagar || 0),
      data: v.created_at ?? "",
      itens: Array.isArray(v.venda_itens)
        ? v.venda_itens.map((i: any) => ({
            codigo: i.codigo ?? "",
            nome: i.nome ?? "",
            preco: Number(i.preco || 0),
            precoOriginal: Number(i.preco_original || i.preco || 0),
            descontoUnitario: Number(i.desconto_unitario || 0),
            descontoTotal: Number(i.desconto_total || 0),
            quantidade: Number(i.quantidade || 0),
            produtoId: i.produto_id ?? null,
            custo: i.custo != null ? Number(i.custo) : 0,
          }))
        : [],
    }));

    setVendas(lista);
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
      pagoEm: c.pago_em ?? undefined,
      criadoPor: c.criado_por ?? undefined,
      created_at: c.created_at ?? undefined,
    }));

    setContas(lista);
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
      nome: c.nome ?? "",
      valor: Number(c.valor || 0),
      quemComprou: c.quem_comprou ?? c.quemComprou ?? "",
      ondeComprou: c.onde_comprou ?? c.ondeComprou ?? "",
      descricao: c.descricao ?? "",
      data: c.created_at ?? c.data_compra ?? "",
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
      custo: Number(p.custo || 0),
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
      setTeleMotos([]);
      return;
    }

    const lista: TeleMoto[] = (data || []).map((t: any) => ({
      id: String(t.id),
      valor: Number(t.valor || 0),
      fornecedor: t.fornecedor ?? null,
      observacao: t.observacao ?? null,
      criadoPor: t.criado_por ?? null,
      pagoEm: t.pago_em ?? null,
      created_at: t.created_at ?? "",
    }));

    setTeleMotos(lista);
  }

  const isPrivileged = session?.role === "dev" || session?.role === "admin";
  const isDev = session?.role === "dev";

  const produtoPorCodigo = useMemo(() => {
    const map = new Map<string, Produto>();
    produtos.forEach((p) => map.set(p.codigo, p));
    return map;
  }, [produtos]);

  const vendaMetricasMap = useMemo(() => {
    const map = new Map<string, VendaMetricas>();

    vendas.forEach((venda) => {
      const subtotal = Number(venda.subtotal || 0);
      const desconto = Number(venda.desconto || 0);
      const total = Number(venda.total || 0);

      const itensDetalhados: ItemDetalhado[] = (venda.itens || []).map((item) => {
  const quantidade = Number(item.quantidade || 0);

  const precoUnitario = Number(item.preco || 0); // preço vendido
  const precoOriginalUnitario = Number(item.precoOriginal || item.preco || 0);

  const produto = produtoPorCodigo.get(item.codigo);

  const custoUnitario =
    Number(item.custo || 0) > 0
      ? Number(item.custo || 0)
      : Number(produto?.custo || 0);

  const vendaTotal = precoUnitario * quantidade;
  const custoTotal = custoUnitario * quantidade;

  // 🔥 DESCONTO POR ALTERAÇÃO DE PREÇO (manual na venda)
  const descontoAlteracaoPreco = Math.max(
    (precoOriginalUnitario - precoUnitario) * quantidade,
    0
  );

  // 🔥 DESCONTO DA VENDA TOTAL (rateado por item)
  const descontoVendaRateado =
    subtotal > 0 ? (vendaTotal / subtotal) * desconto : 0;

  // 🔥 DESCONTO TOTAL REAL DO ITEM
  const descontoTotalItem = descontoAlteracaoPreco + descontoVendaRateado;

  // lucro sem desconto geral
  const lucroSemDesconto = vendaTotal - custoTotal;

  // lucro final real
  const lucroFinal = vendaTotal - descontoVendaRateado - custoTotal;

  const baseOriginal = precoOriginalUnitario * quantidade;

  const percentualDesconto =
    baseOriginal > 0 ? (descontoTotalItem / baseOriginal) * 100 : 0;

  return {
    codigo: item.codigo,
    nome: item.nome,
    quantidade,
    precoUnitario,
    precoOriginalUnitario,
    custoUnitario,
    vendaTotal,
    custoTotal,

    descontoAlteracaoPreco,
    descontoVendaRateado,
    descontoTotalItem,

    lucroSemDesconto,
    percentualDesconto,
    lucroFinal,
  };
});

      const custoTotal = itensDetalhados.reduce((acc, item) => acc + item.custoTotal, 0);

const lucroSemDesconto = itensDetalhados.reduce(
  (acc, item) => acc + item.lucroSemDesconto,
  0
);

const lucroFinal = itensDetalhados.reduce(
  (acc, item) => acc + item.lucroFinal,
  0
);

const impactoDesconto = itensDetalhados.reduce(
  (acc, item) => acc + item.descontoTotalItem,
  0
);

      map.set(venda.id, {
        subtotal,
        desconto,
        total,
        pagoLiquido: Number(venda.valorPago || 0) - Number(venda.troco || 0),
        custoTotal,
        lucroSemDesconto,
        lucroFinal,
        impactoDesconto,
        itensDetalhados,
      });
    });

    return map;
  }, [vendas, produtoPorCodigo]);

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

  const contasReceberPendentesMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "receber" || c.status !== "pendente") return false;
      const d = parseAnyDate(c.vencimento || c.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasPagarPendentesMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "pagar" || c.status !== "pendente") return false;
      const d = parseAnyDate(c.vencimento || c.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasPagarPagasMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "pagar" || c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const contasReceberPagasMes = useMemo(() => {
    return contas.filter((c) => {
      if (c.tipo !== "receber" || c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? isSameMonth(d) : false;
    });
  }, [contas]);

  const teleMotoMes = useMemo(() => {
    return teleMotos.filter((t) => {
      const d = parseAnyDate(t.pagoEm || t.created_at);
      return d ? isSameMonth(d) : false;
    });
  }, [teleMotos]);

  const custoProdutosVendidosMes = useMemo(() => {
    return vendasMes.reduce((acc, venda) => {
      const metricas = vendaMetricasMap.get(venda.id);
      return acc + Number(metricas?.custoTotal || 0);
    }, 0);
  }, [vendasMes, vendaMetricasMap]);

  const totalVendidoMes = vendasMes.reduce((acc, v) => acc + Number(v.total || 0), 0);

  const totalRecebidoVendasMes = vendasMes.reduce(
    (acc, v) => acc + Number((v.valorPago || 0) - Number(v.troco || 0)),
    0
  );

  const totalRecebidoContasMes = contasReceberPagasMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalRecebidoMes = totalRecebidoVendasMes + totalRecebidoContasMes;

  const totalAReceberMes = vendasMes.reduce(
    (acc, v) => acc + Number(v.faltaPagar || 0),
    0
  );

  const totalContasReceberMes = contasReceberPendentesMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalContasPagarMes = contasPagarPendentesMes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalDespesasMes = contasPagarPagasMes.reduce(
  (acc, c) => acc + Number(c.valor || 0),
  0
);

const totalComprasMes = comprasMes.reduce(
  (acc, c) => acc + Number(c.valor || 0),
  0
);

const totalTeleMotoMes = teleMotoMes.reduce(
  (acc, t) => acc + Number(t.valor || 0),
  0
);

const lucroBrutoMes = vendasMes.reduce((acc, venda) => {
  const metricas = vendaMetricasMap.get(venda.id);
  return acc + Number(metricas?.lucroSemDesconto || 0);
}, 0);

const resultadoCaixaMes =
  lucroBrutoMes -
  totalDespesasMes -
  totalTeleMotoMes -
  totalComprasMes;

  const vendasRecentes = [...vendas]
    .sort((a, b) => {
      const da = parseAnyDate(a.data)?.getTime() || 0;
      const db = parseAnyDate(b.data)?.getTime() || 0;
      return db - da;
    })
    .slice(0, 20);

  useEffect(() => {
    if (!vendaSelecionadaId && vendasRecentes.length > 0) {
      setVendaSelecionadaId(vendasRecentes[0].id);
    }
  }, [vendaSelecionadaId, vendasRecentes]);

  const vendaSelecionada = useMemo(() => {
    return vendas.find((v) => v.id === vendaSelecionadaId) || null;
  }, [vendas, vendaSelecionadaId]);

  const metricasVendaSelecionada = useMemo(() => {
    if (!vendaSelecionada) return null;
    return vendaMetricasMap.get(vendaSelecionada.id) || null;
  }, [vendaSelecionada, vendaMetricasMap]);

  const alertasDesconto = useMemo(() => {
    return vendasMes
      .filter((v) => {
        const metricas = vendaMetricasMap.get(v.id);
        return Number(metricas?.impactoDesconto || 0) > 0;
      })
      .map((v) => {
        const metricas = vendaMetricasMap.get(v.id);

        return {
          venda: v,
          desconto: Number(metricas?.impactoDesconto || 0),
          lucroSemDesconto: Number(metricas?.lucroSemDesconto || 0),
          lucroFinal: Number(metricas?.lucroFinal || 0),
          impactoNoLucro: Number(metricas?.impactoDesconto || 0),
        };
      })
      .sort((a, b) => {
        const da = parseAnyDate(a.venda.data)?.getTime() || 0;
        const db = parseAnyDate(b.venda.data)?.getTime() || 0;
        return db - da;
      });
  }, [vendasMes, vendaMetricasMap]);

  const hoje = startOfDay(new Date());
  const amanha = addDays(hoje, 1);
  const inicio7 = addDays(hoje, -6);
  const inicio15 = addDays(hoje, -14);
  const inicioMes = startOfDay(new Date(hoje.getFullYear(), hoje.getMonth(), 1));

  const calcularCaixaPeriodo = (
    inicio: Date,
    fim: Date,
    label: string
  ): CaixaPeriodo => {


const vendasPeriodo = vendas.filter((v) => {
  const d = parseAnyDate(v.data);
  return d ? inRange(d, inicio, fim) : false;
});

    const contasRecebidasPeriodo = contas.filter((c) => {
      if (c.tipo !== "receber" || c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? inRange(d, inicio, fim) : false;
    });

    const contasPagasPeriodo = contas.filter((c) => {
      if (c.tipo !== "pagar" || c.status !== "pago") return false;
      const d = parseAnyDate(c.pagoEm);
      return d ? inRange(d, inicio, fim) : false;
    });

    const comprasPeriodo = compras.filter((c) => {
      const d = parseAnyDate(c.data);
      return d ? inRange(d, inicio, fim) : false;
    });

    const teleMotoPeriodo = teleMotos.filter((t) => {
      const d = parseAnyDate(t.pagoEm || t.created_at);
      return d ? inRange(d, inicio, fim) : false;
    });

    const vendasRecebidas = vendasPeriodo.reduce(
      (acc, v) => acc + Number(v.valorPago || 0) - Number(v.troco || 0),
      0
    );

    const contasRecebidas = contasRecebidasPeriodo.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0
    );

    const contasPagas = contasPagasPeriodo.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0
    );

    const comprasTotal = comprasPeriodo.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0
    );

    const teleMotoTotal = teleMotoPeriodo.reduce(
      (acc, t) => acc + Number(t.valor || 0),
      0
    );

    const entradas = vendasRecebidas + contasRecebidas;
    const saidas = contasPagas + comprasTotal + teleMotoTotal;
    const saldo = entradas - saidas;

    return {
      label,
      inicio,
      fim,
      vendasRecebidas,
      contasRecebidas,
      entradas,
      contasPagas,
      compras: comprasTotal,
      teleMoto: teleMotoTotal,
      saidas,
      saldo,
    };
  };

  const caixa7Dias = useMemo(
    () => calcularCaixaPeriodo(inicio7, amanha, "Últimos 7 dias"),
    [inicio7, amanha, vendas, contas, compras, teleMotos]
  );

  const caixa15Dias = useMemo(
    () => calcularCaixaPeriodo(inicio15, amanha, "Últimos 15 dias"),
    [inicio15, amanha, vendas, contas, compras, teleMotos]
  );

  const caixaMes = useMemo(
    () => calcularCaixaPeriodo(inicioMes, amanha, "Mês atual"),
    [inicioMes, amanha, vendas, contas, compras, teleMotos]
  );

  const caixaDiario7Dias = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const data = addDays(inicio7, index);
      const proximoDia = addDays(data, 1);
      return calcularCaixaPeriodo(data, proximoDia, formatarDataCurta(data));
    });
  }, [inicio7, vendas, contas, compras, teleMotos]);

  const caixaDiario15Dias = useMemo(() => {
    return Array.from({ length: 15 }, (_, index) => {
      const data = addDays(inicio15, index);
      const proximoDia = addDays(data, 1);
      return calcularCaixaPeriodo(data, proximoDia, formatarDataCurta(data));
    });
  }, [inicio15, vendas, contas, compras, teleMotos]);

  const listaDiasCaixa =
  filtroCaixa === "7"
    ? caixaDiario7Dias
    : filtroCaixa === "15"
    ? caixaDiario15Dias
    : Array.from({ length: hoje.getDate() }, (_, index) => {
        const data = addDays(inicioMes, index);
        const proximoDia = addDays(data, 1);
        return calcularCaixaPeriodo(data, proximoDia, formatarDataCurta(data));
      });

  useEffect(() => {
    if (listaDiasCaixa.length === 0) {
      setDiaCaixaSelecionado("");
      return;
    }

    const existe = listaDiasCaixa.some(
      (dia) => dia.inicio.toISOString() === diaCaixaSelecionado
    );

    if (!existe) {
      setDiaCaixaSelecionado(
        listaDiasCaixa[listaDiasCaixa.length - 1].inicio.toISOString()
      );
    }
  }, [listaDiasCaixa, diaCaixaSelecionado]);

  const diaCaixaDetalhado = useMemo(() => {
    return (
      listaDiasCaixa.find((dia) => dia.inicio.toISOString() === diaCaixaSelecionado) ||
      null
    );
  }, [listaDiasCaixa, diaCaixaSelecionado]);

  const resumoCaixaSelecionado =
  filtroCaixa === "7"
    ? caixa7Dias
    : filtroCaixa === "15"
    ? caixa15Dias
    : caixaMes;

  const produtosMaisVendidos = useMemo(() => {
    const mapa: Record<
      string,
      {
        codigo: string;
        nome: string;
        qtd: number;
        total: number;
        custoTotal: number;
        lucro: number;
      }
    > = {};

    vendasMes.forEach((venda) => {
      const metricas = vendaMetricasMap.get(venda.id);

      (metricas?.itensDetalhados || []).forEach((item) => {
        if (!mapa[item.codigo]) {
          mapa[item.codigo] = {
            codigo: item.codigo,
            nome: item.nome,
            qtd: 0,
            total: 0,
            custoTotal: 0,
            lucro: 0,
          };
        }

        mapa[item.codigo].qtd += item.quantidade;
        mapa[item.codigo].total += item.vendaTotal;
        mapa[item.codigo].custoTotal += item.custoTotal;
        mapa[item.codigo].lucro += item.lucroFinal;
      });
    });

    return Object.values(mapa)
      .sort((a, b) => b.qtd - a.qtd)
      .slice(0, 8);
  }, [vendasMes, vendaMetricasMap]);

  const produtoMaiorLucro = useMemo(() => {
    if (produtosMaisVendidos.length === 0) return null;
    return [...produtosMaisVendidos].sort((a, b) => b.lucro - a.lucro)[0];
  }, [produtosMaisVendidos]);

  const comparativoSemanal = useMemo(() => {
    const inicioSemanaAtual = addDays(hoje, -6);
    const fimSemanaAtual = addDays(hoje, 1);

    const inicioSemanaAnterior = addDays(inicioSemanaAtual, -7);
    const fimSemanaAnterior = inicioSemanaAtual;

    return {
      vendasAtual: vendas
        .filter((v) => {
          const d = parseAnyDate(v.data);
          return d ? inRange(d, inicioSemanaAtual, fimSemanaAtual) : false;
        })
        .reduce((acc, v) => acc + Number(v.total || 0), 0),

      vendasAnterior: vendas
        .filter((v) => {
          const d = parseAnyDate(v.data);
          return d ? inRange(d, inicioSemanaAnterior, fimSemanaAnterior) : false;
        })
        .reduce((acc, v) => acc + Number(v.total || 0), 0),

      lucroAtual: vendas
        .filter((v) => {
          const d = parseAnyDate(v.data);
          return d ? inRange(d, inicioSemanaAtual, fimSemanaAtual) : false;
        })
        .reduce((acc, v) => {
          const metricas = vendaMetricasMap.get(v.id);
          return acc + Number(metricas?.lucroFinal || 0);
        }, 0),

      lucroAnterior: vendas
        .filter((v) => {
          const d = parseAnyDate(v.data);
          return d ? inRange(d, inicioSemanaAnterior, fimSemanaAnterior) : false;
        })
        .reduce((acc, v) => {
          const metricas = vendaMetricasMap.get(v.id);
          return acc + Number(metricas?.lucroFinal || 0);
        }, 0),
    };
  }, [hoje, vendas, vendaMetricasMap]);

  async function excluirVenda(venda: Venda) {
    if (!isDev) return;

    const usuarioLogado = session?.nome || "Usuário";

    const confirmar = window.confirm(
      `Excluir a venda ${venda.numero || venda.id}? Isso também vai restaurar o estoque.`
    );
    if (!confirmar) return;

    setDeletandoVendaId(venda.id);

    try {
      const { error: erroItens } = await supabase
        .from("venda_itens")
        .delete()
        .eq("venda_id", venda.id);

      if (erroItens) throw erroItens;

      const { error: erroVenda } = await supabase
        .from("vendas")
        .delete()
        .eq("id", venda.id);

      if (erroVenda) throw erroVenda;

      const detalhesItensExclusao = venda.itens
  .map((item) => {
    return [
      `Item: ${item.nome}`,
      `Código: ${item.codigo}`,
      `Qtd: ${item.quantidade}`,
      `Preço vendido: R$ ${Number(item.preco || 0).toFixed(2)}`,
      `Preço original: R$ ${Number(item.precoOriginal || item.preco || 0).toFixed(2)}`,
      `Desconto unitário: R$ ${Number(item.descontoUnitario || 0).toFixed(2)}`,
      `Desconto total: R$ ${Number(item.descontoTotal || 0).toFixed(2)}`,
      `Custo unitário: R$ ${Number(item.custo || 0).toFixed(2)}`,
    ].join("\n");
  })
  .join("\n\n---\n\n");

await registrarAuditoria({
  acao: "VENDA_EXCLUIDA",
  detalhes: [
    `Venda: ${venda.numero || venda.id}`,
    `Cliente: ${venda.cliente || "Não informado"}`,
    `Total: R$ ${Number(venda.total || 0).toFixed(2)}`,
    `Pago: R$ ${Number(venda.valorPago || 0).toFixed(2)}`,
    `Troco: R$ ${Number(venda.troco || 0).toFixed(2)}`,
    `Falta pagar: R$ ${Number(venda.faltaPagar || 0).toFixed(2)}`,
    "",
    "DETALHAMENTO DOS ITENS",
    detalhesItensExclusao,
    "",
    "Estoque restaurado automaticamente pela exclusão da venda",
  ].join("\n"),
  usuario_id: null,
  usuario_nome: usuarioLogado,
  referencia_tabela: "vendas",
  referencia_id: String(venda.id),
});

      setVendas((prev) => prev.filter((v) => v.id !== venda.id));
      await carregarProdutos();

      if (vendaSelecionadaId === venda.id) {
        setVendaSelecionadaId(null);
      }

      alert("Venda excluída com sucesso");
    } catch (error: any) {
      console.error("Erro ao excluir venda:", error);
      alert("Erro ao excluir venda: " + (error?.message || "Erro desconhecido"));
    } finally {
      setDeletandoVendaId(null);
    }
  }

  function abrirVendaExplodida(vendaId: string) {
    setVendaSelecionadaId(vendaId);
    setAba("explodir");
  }

  if (!loaded) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Carregando...</p>
      </main>
    );
  }

  if (!isPrivileged) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-2xl font-semibold">Acesso negado</p>
          <p className="mt-2 text-zinc-400">Essa página é só para admin e dev.</p>
          <button
            onClick={() => router.push("/dashboard")}
            className="mt-5 rounded-xl bg-zinc-800 px-4 py-2 hover:bg-zinc-700"
          >
            Voltar
          </button>
        </div>
      </main>
    );
  }


  
  const maxGrafico = Math.max(
    comparativoSemanal.vendasAtual,
    comparativoSemanal.vendasAnterior,
    comparativoSemanal.lucroAtual,
    comparativoSemanal.lucroAnterior,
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
                  Painel financeiro
                </div>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
                  Resumo financeiro
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-zinc-400">
                  Visão consolidada de vendas, descontos, caixa real e lucro com foco no que importa.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-zinc-500">
  {aba === "caixa"
    ? filtroCaixa === "7"
      ? "Caixa real - 7 dias"
      : filtroCaixa === "15"
      ? "Caixa real - 15 dias"
      : "Caixa real do mês"
    : "Caixa real do mês"}
</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    caixaMes.saldo >= 0 ? "text-green-400" : "text-red-400"
                  }`}
                >
                  {formatarMoeda(aba === "caixa" ? resumoCaixaSelecionado.saldo : caixaMes.saldo)}
                </p>
              </div>

              <button
                onClick={carregarTudo}
                className="rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
              >
                Atualizar ↻
              </button>
            </div>
          </div>
        </header>

       

        <div className="mt-6 flex w-full flex-wrap rounded-2xl border border-zinc-800 bg-zinc-950 p-1.5 md:w-fit">
          <TabButton active={aba === "dashboard"} onClick={() => setAba("dashboard")}>
  Dashboard
</TabButton>
          <TabButton active={aba === "vendas"} onClick={() => setAba("vendas")}>
            Últimas vendas
          </TabButton>
          <TabButton active={aba === "explodir"} onClick={() => setAba("explodir")}>
            Explodir venda
          </TabButton>
          <TabButton active={aba === "caixa"} onClick={() => setAba("caixa")}>
            Caixa real
          </TabButton>
<TabButton active={aba === "financeiro"} onClick={() => setAba("financeiro")}>
  Financeiro
</TabButton>

<TabButton active={aba === "analise"} onClick={() => setAba("analise")}>
  Análise
</TabButton>
  </div>

{aba === "analise" && (
  <>
    <section className="mt-6 grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">
              Análise do mês
            </p>
            <h2 className="mt-1 text-lg font-semibold">Lucro e resultado</h2>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-right">
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">
              Resultado
            </p>
            <p
              className={`text-sm font-semibold ${
                resultadoCaixaMes >= 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {formatarMoeda(resultadoCaixaMes)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <ResultadoCard
            titulo="Lucro bruto do mês"
            valor={lucroBrutoMes}
            descricao="Subtotal das vendas - custo dos itens"
          />
          <ResultadoCard
  titulo="Resultado de caixa do mês"
  valor={resultadoCaixaMes}
  descricao="Lucro bruto - contas pagas - compras - tele moto"
/>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
          <div className="mb-4">
            <p className="text-xs uppercase tracking-wide text-zinc-500">
              Alertas de desconto
            </p>
            <h2 className="mt-1 text-lg font-semibold">Impacto no lucro</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Só vendas com desconto real nos itens.
            </p>
          </div>

          <div className="space-y-3">
            {alertasDesconto.length === 0 ? (
              <EmptyState texto="Nenhuma venda com desconto neste mês." />
            ) : (
              alertasDesconto.slice(0, 4).map((alerta) => (
                <div
                  key={alerta.venda.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <p className="font-semibold text-white">
                        {alerta.venda.cliente || "Cliente não informado"}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {formatarDataHora(alerta.venda.data)}
                      </p>

                      <div className="mt-3 grid gap-2 text-sm text-zinc-400 md:grid-cols-2">
                        <p>
                          Desconto real:{" "}
                          <span className="text-amber-300">
                            {formatarMoeda(alerta.desconto)}
                          </span>
                        </p>
                        <p>
                          Lucro sem desconto:{" "}
                          <span className="text-white">
                            {formatarMoeda(alerta.lucroSemDesconto)}
                          </span>
                        </p>
                        <p>
                          Lucro final:{" "}
                          <span
                            className={
                              alerta.lucroFinal >= 0 ? "text-green-400" : "text-red-400"
                            }
                          >
                            {formatarMoeda(alerta.lucroFinal)}
                          </span>
                        </p>
                        <p>
                          Impacto no lucro:{" "}
                          <span className="text-red-400">
  {formatarMoeda(-Math.abs(alerta.impactoNoLucro))}
</span>
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => abrirVendaExplodida(alerta.venda.id)}
                      className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900"
                    >
                      Explodir venda
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>

    <section className="mt-4 grid gap-4 xl:grid-cols-2">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
        <div className="mb-4">
          <p className="text-xs uppercase tracking-wide text-zinc-500">Ranking</p>
          <h2 className="mt-1 text-lg font-semibold">Produtos mais vendidos</h2>
        </div>

        <div className="space-y-3">
          {produtosMaisVendidos.length === 0 ? (
            <EmptyState texto="Nenhum produto vendido neste mês." />
          ) : (
            produtosMaisVendidos.map((p, index) => (
              <div
                key={p.codigo}
                className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition hover:border-zinc-700"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-zinc-800 text-sm font-semibold text-zinc-300">
                    #{index + 1}
                  </div>

                  <div>
                    <p className="font-medium text-white">{p.nome}</p>
                    <p className="text-xs text-zinc-500">Código: {p.codigo}</p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-semibold text-white">{p.qtd} un.</p>
                  <p className="text-xs text-zinc-500">{formatarMoeda(p.total)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Evolução</p>
            <h2 className="mt-1 text-lg font-semibold">Comparativo semanal</h2>
            <p className="mt-1 text-sm text-zinc-500">Semana atual vs semana anterior</p>
          </div>

          <div className="mt-6 space-y-6">
            <GraficoComparativo
              titulo="Vendas"
              atual={comparativoSemanal.vendasAtual}
              anterior={comparativoSemanal.vendasAnterior}
              max={maxGrafico}
              corAtual="bg-green-500"
              corAnterior="bg-zinc-500"
            />
            <GraficoComparativo
              titulo="Lucro"
              atual={comparativoSemanal.lucroAtual}
              anterior={comparativoSemanal.lucroAnterior}
              max={maxGrafico}
              corAtual="bg-blue-500"
              corAnterior="bg-zinc-500"
            />
          </div>
        </div>
      </div>
    </section>
  </>
)}

{aba === "dashboard" && (
  <>
    <section className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <TopMetricCard
        titulo="Recebido no mês"
        valor={totalRecebidoMes}
        cor="green"
      />
      <TopMetricCard
  titulo="Custos dos produtos vendidos"
  valor={custoProdutosVendidosMes}
  cor="yellow"
/>
      <TopMetricCard
        titulo="Lucro bruto"
        valor={lucroBrutoMes}
        cor={lucroBrutoMes >= 0 ? "green" : "red"}
      />
      <TopMetricCard
  titulo="Resultado de caixa"
  valor={resultadoCaixaMes}
  cor={resultadoCaixaMes >= 0 ? "green" : "red"}
/>
    </section>

    <section className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
        <div className="mb-5">
  <p className="text-xs uppercase tracking-wide text-zinc-500">
    Caixa do mês
  </p>
  <h2 className="mt-1 text-lg font-semibold">Resumo rápido</h2>
  <p className="mt-1 text-sm text-zinc-500">
    Visão resumida do que entrou, saiu e do saldo real.
  </p>
</div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  <CaixaCardResumo
    titulo="Entradas reais"
    valor={caixaMes.entradas}
    cor="green"
    destaque={false}
  />

  <CaixaCardResumo
    titulo="Contas pagas"
    valor={caixaMes.contasPagas}
    cor="red"
    destaque={false}
  />

  <CaixaCardResumo
    titulo="Compras"
    valor={caixaMes.compras}
    cor="red"
    destaque={false}
  />

  {caixaMes.teleMoto > 0 && (
    <CaixaCardResumo
  titulo="Tele moto"
  valor={caixaMes.teleMoto}
  cor="red"
  destaque={false}
/>
  )}

  <div className={caixaMes.teleMoto > 0 ? "md:col-span-2 xl:col-span-2" : "md:col-span-2"}>
    <CaixaCardResumo
      titulo="Saldo real"
      valor={caixaMes.saldo}
      cor={caixaMes.saldo >= 0 ? "green" : "red"}
      destaque
    />
  </div>
</div>
</div>

      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
        <div className="mb-4">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Pendências
          </p>
          <h2 className="mt-1 text-lg font-semibold">Resumo financeiro</h2>
        </div>

        <div className="space-y-3">
          <LinhaResumo
            label="Contas a receber"
            value={formatarMoeda(totalContasReceberMes)}
          />
          <LinhaResumo
            label="Falta receber das vendas"
            value={formatarMoeda(totalAReceberMes)}
          />
          <LinhaResumo
            label="Contas a pagar"
            value={formatarMoeda(totalContasPagarMes)}
          />
          <LinhaResumo
            label="Compras + tele moto"
            value={formatarMoeda(totalComprasMes + totalTeleMotoMes)}
          />
        </div>
      </div>
    </section>
  </>
)}

{aba === "financeiro" && (
  <section className="mt-6 rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
    <div className="mb-5">
      <p className="text-xs uppercase tracking-wide text-zinc-500">Financeiro</p>
      <h2 className="mt-1 text-lg font-semibold">Contas e movimentações do mês</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Aqui ficam contas, compras e pendências do período.
      </p>
    </div>

    <div className="grid gap-3 md:grid-cols-2">
      <LinhaResumo label="Total vendido no mês" value={formatarMoeda(totalVendidoMes)} />
      <LinhaResumo label="Total recebido no mês" value={formatarMoeda(totalRecebidoMes)} />
      <LinhaResumo label="Custos dos produtos vendidos" value={formatarMoeda(custoProdutosVendidosMes)} />
      <LinhaResumo label="Contas a receber" value={formatarMoeda(totalContasReceberMes)} />
      <LinhaResumo label="Falta receber das vendas" value={formatarMoeda(totalAReceberMes)} />
      <LinhaResumo label="Contas a pagar" value={formatarMoeda(totalContasPagarMes)} />
      <LinhaResumo label="Contas pagas no mês" value={formatarMoeda(totalDespesasMes)} />
      <LinhaResumo label="Compras + tele moto" value={formatarMoeda(totalComprasMes + totalTeleMotoMes)} />
    </div>
  </section>
)}

        {aba === "vendas" && (
          <section className="mt-6 rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
            <div className="mb-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Histórico</p>
              <h2 className="mt-1 text-lg font-semibold">Últimas vendas</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Lista limpa. Aqui é só para escolher e abrir a venda detalhada.
              </p>
            </div>

            <div className="space-y-3">
              {vendasRecentes.length === 0 ? (
                <EmptyState texto="Nenhuma venda encontrada." />
              ) : (
                vendasRecentes.map((v) => {
                  const metricas = vendaMetricasMap.get(v.id);

                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition hover:border-zinc-700"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-white">{v.numero || v.id}</p>
                            <span className="text-zinc-600">•</span>
                            <p className="text-zinc-300">
                              {v.cliente || "Cliente não informado"}
                            </p>

                            {Number(metricas?.impactoDesconto || 0) > 0 && (
                              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                                Desconto {formatarMoeda(Number(metricas?.impactoDesconto || 0))}
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-zinc-500">
                            {formatarDataHora(v.data)} • Venda por {v.usuario || "Não identificado"}
                          </p>

                          <div className="mt-3 grid gap-2 text-sm text-zinc-400 md:grid-cols-4">
                            <p>
                              Total:{" "}
                              <span className="text-white">
                                {formatarMoeda(Number(v.total || 0))}
                              </span>
                            </p>
                            <p>
                              Custo:{" "}
                              <span className="text-yellow-400">
                                {formatarMoeda(Number(metricas?.custoTotal || 0))}
                              </span>
                            </p>
                            <p>
                              Lucro:{" "}
                              <span
                                className={
                                  Number(metricas?.lucroFinal || 0) >= 0
                                    ? "text-green-400"
                                    : "text-red-400"
                                }
                              >
                                {formatarMoeda(Number(metricas?.lucroFinal || 0))}
                              </span>
                            </p>
                            <p>
                              Itens: <span className="text-white">{v.itens.length}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => abrirVendaExplodida(v.id)}
                            className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900"
                          >
                            Explodir venda
                          </button>

                          {isDev && (
                            <button
                              onClick={() => excluirVenda(v)}
                              disabled={deletandoVendaId === v.id}
                              className="rounded-xl bg-red-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-600 disabled:opacity-50"
                            >
                              {deletandoVendaId === v.id ? "Excluindo..." : "Excluir"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {aba === "explodir" && (
          <section className="mt-6 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
              <div className="mb-5">
                <p className="text-xs uppercase tracking-wide text-zinc-500">Selecionar venda</p>
                <h2 className="mt-1 text-lg font-semibold">Escolha a venda</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  A aba fica dedicada só para análise detalhada.
                </p>
              </div>

              <div className="space-y-3">
                {vendasRecentes.map((v) => {
                  const selecionada = vendaSelecionadaId === v.id;
                  const metricas = vendaMetricasMap.get(v.id);

                  return (
                    <button
                      key={v.id}
                      onClick={() => setVendaSelecionadaId(v.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        selecionada
                          ? "border-blue-600 bg-blue-950/20"
                          : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-white">{v.numero || v.id}</p>
                        <span className="text-zinc-600">•</span>
                        <p className="text-zinc-300">{v.cliente || "Cliente não informado"}</p>
                      </div>

                      <p className="mt-1 text-xs text-zinc-500">{formatarDataHora(v.data)}</p>

                      <div className="mt-3 grid gap-2 text-sm text-zinc-400 md:grid-cols-3">
                        <p>
                          Total:{" "}
                          <span className="text-white">
                            {formatarMoeda(Number(v.total || 0))}
                          </span>
                        </p>
                        <p>
                          Custo:{" "}
                          <span className="text-yellow-400">
                            {formatarMoeda(Number(metricas?.custoTotal || 0))}
                          </span>
                        </p>
                        <p>
                          Lucro:{" "}
                          <span
                            className={
                              Number(metricas?.lucroFinal || 0) >= 0
                                ? "text-green-400"
                                : "text-red-400"
                            }
                          >
                            {formatarMoeda(Number(metricas?.lucroFinal || 0))}
                          </span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
              {!vendaSelecionada || !metricasVendaSelecionada ? (
                <EmptyState texto="Selecione uma venda para ver a explosão completa." />
              ) : (
                <>
                  <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-zinc-500">
                        Venda explodida
                      </p>
                      <h2 className="mt-1 text-lg font-semibold">
                        {vendaSelecionada.cliente || "Cliente não informado"}
                      </h2>
                      <p className="mt-1 text-sm text-zinc-500">
                        {formatarDataHora(vendaSelecionada.data)} • Venda por{" "}
                        {vendaSelecionada.usuario || "Não identificado"}
                      </p>
                      {vendaSelecionada.observacao && (
                        <p className="mt-2 text-sm text-zinc-500">
                          Obs: {vendaSelecionada.observacao}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {Number(metricasVendaSelecionada.impactoDesconto || 0) > 0 && (
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                          Desconto real {formatarMoeda(Number(metricasVendaSelecionada.impactoDesconto || 0))}
                        </span>
                      )}

                      {isDev && (
                        <button
                          onClick={() => excluirVenda(vendaSelecionada)}
                          disabled={deletandoVendaId === vendaSelecionada.id}
                          className="rounded-xl bg-red-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-600 disabled:opacity-50"
                        >
                          {deletandoVendaId === vendaSelecionada.id
                            ? "Excluindo..."
                            : "Excluir venda"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
  <MiniResumo
    label="Total final"
    value={formatarMoeda(metricasVendaSelecionada.total)}
  />
  <MiniResumo
    label="Pago líquido"
    value={formatarMoeda(metricasVendaSelecionada.pagoLiquido)}
  />
  <MiniResumo
    label="Custo total"
    value={formatarMoeda(metricasVendaSelecionada.custoTotal)}
  />
  <MiniResumo
    label="Lucro final"
    value={formatarMoeda(metricasVendaSelecionada.lucroFinal)}
  />
  <MiniResumo
    label="Subtotal vendido"
    value={formatarMoeda(metricasVendaSelecionada.subtotal)}
  />
  <MiniResumo
    label="Desconto geral da venda"
    value={formatarMoeda(metricasVendaSelecionada.desconto)}
  />
  <MiniResumo
    label="Lucro antes do desconto geral"
    value={formatarMoeda(metricasVendaSelecionada.lucroSemDesconto)}
  />
  <MiniResumo
    label="Impacto total dos descontos"
    value={formatarMoeda(metricasVendaSelecionada.impactoDesconto)}
  />
</div>

                  <div className="mt-5 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <div className="mb-4">
                      <p className="text-sm font-medium text-white">Itens detalhados</p>
                      <p className="text-xs text-zinc-500">
                        Venda, preço original, custo, desconto real e lucro real por item.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {metricasVendaSelecionada.itensDetalhados.map((item, index) => (
                        <div
  key={`${item.codigo}-${index}`}
  className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
>
  <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div>
        <p className="font-semibold text-white">{item.nome}</p>
        <p className="mt-1 text-xs text-zinc-500">
          Código: {item.codigo} • {item.quantidade}x
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-300">
          Vendido unit.: {formatarMoeda(item.precoUnitario)}
        </span>

        <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-300">
          Original unit.: {formatarMoeda(item.precoOriginalUnitario)}
        </span>

        <span
          className={`rounded-full border px-3 py-1 text-xs ${
            item.lucroFinal >= 0
              ? "border-green-500/30 bg-green-500/10 text-green-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {item.lucroFinal >= 0 ? "Lucro" : "Prejuízo"}
        </span>
      </div>
    </div>

    <div className="grid gap-3 xl:grid-cols-3">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <p className="text-[11px] uppercase tracking-wide text-zinc-500">
          Venda
        </p>
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Preço original</span>
            <span className="text-zinc-200">
              {formatarMoeda(item.precoOriginalUnitario)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Preço vendido</span>
            <span className="font-medium text-white">
              {formatarMoeda(item.precoUnitario)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Venda total do item</span>
            <span className="font-medium text-white">
              {formatarMoeda(item.vendaTotal)}
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <p className="text-[11px] uppercase tracking-wide text-zinc-500">
          Descontos
        </p>
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Alteração de preço</span>
            <span className="text-amber-300">
              {formatarMoeda(item.descontoAlteracaoPreco)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Desconto geral rateado</span>
            <span className="text-orange-300">
              {formatarMoeda(item.descontoVendaRateado)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-2">
            <span className="text-zinc-300">Desconto total no item</span>
            <span className="font-medium text-red-400">
              {formatarMoeda(item.descontoTotalItem)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">% de desconto</span>
            <span className="text-zinc-200">
              {item.percentualDesconto.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <p className="text-[11px] uppercase tracking-wide text-zinc-500">
          Resultado
        </p>
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Custo total</span>
            <span className="text-yellow-400">
              {formatarMoeda(item.custoTotal)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Lucro antes do desconto geral</span>
            <span className="text-blue-300">
              {formatarMoeda(item.lucroSemDesconto)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-2">
            <span className="text-zinc-300">Lucro final</span>
            <span
              className={
                item.lucroFinal >= 0
                  ? "font-medium text-green-400"
                  : "font-medium text-red-400"
              }
            >
              {formatarMoeda(item.lucroFinal)}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {aba === "caixa" && (
          <section className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setFiltroCaixa("7")}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  filtroCaixa === "7"
                    ? "bg-white text-black"
                    : "border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                Últimos 7 dias
              </button>

              <button
                onClick={() => setFiltroCaixa("15")}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  filtroCaixa === "15"
                    ? "bg-white text-black"
                    : "border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                Últimos 15 dias
              </button>
            </div>

<button
  onClick={() => setFiltroCaixa("mes")}
  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
    filtroCaixa === "mes"
      ? "bg-white text-black"
      : "border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
  }`}
>
  Mês atual
</button>

            <div className="grid gap-4 md:grid-cols-3">
              <CaixaCardResumo
                titulo="Entradas reais"
                valor={resumoCaixaSelecionado.entradas}
                cor="green"
              />
              <CaixaCardResumo
                titulo="Saídas reais"
                valor={resumoCaixaSelecionado.saidas}
                cor="red"
              />
              <CaixaCardResumo
                titulo="Saldo real do caixa"
                valor={resumoCaixaSelecionado.saldo}
                cor={resumoCaixaSelecionado.saldo >= 0 ? "green" : "red"}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                <div className="mb-4">
                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Caixa diário
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    {filtroCaixa === "7" ? "Últimos 7 dias" : "Últimos 15 dias"}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Clique em um dia para ver de onde entrou e saiu o dinheiro.
                  </p>
                </div>

                <div className="space-y-3">
                  {listaDiasCaixa.map((dia) => {
                    const selecionado = dia.inicio.toISOString() === diaCaixaSelecionado;

                    return (
                      <button
                        key={dia.inicio.toISOString()}
                        onClick={() => setDiaCaixaSelecionado(dia.inicio.toISOString())}
                        className={`w-full rounded-2xl border p-4 text-left transition ${
                          selecionado
                            ? "border-blue-600 bg-blue-950/20"
                            : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700"
                        }`}
                      >
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="font-medium text-white">{dia.label}</p>
                          <p
                            className={`font-semibold ${
                              dia.saldo >= 0 ? "text-green-400" : "text-red-400"
                            }`}
                          >
                            {formatarMoeda(dia.saldo)}
                          </p>
                        </div>

                        <div className="grid gap-2 text-sm text-zinc-400 md:grid-cols-3">
                          <p>Entradas: {formatarMoeda(dia.entradas)}</p>
                          <p>Saídas: {formatarMoeda(dia.saidas)}</p>
                          <p>Saldo: {formatarMoeda(dia.saldo)}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                  <div className="mb-4">
                    <p className="text-xs uppercase tracking-wide text-zinc-500">
                      Resumo do caixa
                    </p>
                    <h2 className="mt-1 text-lg font-semibold">
                      {diaCaixaDetalhado ? `Detalhe de ${diaCaixaDetalhado.label}` : "Selecione um dia"}
                    </h2>
                  </div>

                  {!diaCaixaDetalhado ? (
                    <EmptyState texto="Selecione um dia para ver o detalhe do caixa real." />
                  ) : (
                    <div className="space-y-3">
                      <LinhaResumo
                        label="Vendas recebidas"
                        value={formatarMoeda(diaCaixaDetalhado.vendasRecebidas)}
                      />
                      <LinhaResumo
                        label="Contas recebidas"
                        value={formatarMoeda(diaCaixaDetalhado.contasRecebidas)}
                      />
                      <LinhaResumo
                        label="Entradas totais"
                        value={formatarMoeda(diaCaixaDetalhado.entradas)}
                      />
                      <LinhaResumo
                        label="Contas pagas"
                        value={formatarMoeda(diaCaixaDetalhado.contasPagas)}
                      />
                      <LinhaResumo
                        label="Compras"
                        value={formatarMoeda(diaCaixaDetalhado.compras)}
                      />
                      <LinhaResumo
                        label="Tele moto"
                        value={formatarMoeda(diaCaixaDetalhado.teleMoto)}
                      />
                      <LinhaResumo
                        label="Saídas totais"
                        value={formatarMoeda(diaCaixaDetalhado.saidas)}
                      />
                      <LinhaResumo
                        label="Saldo final do dia"
                        value={formatarMoeda(diaCaixaDetalhado.saldo)}
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
                  <div className="mb-4">
                    <p className="text-xs uppercase tracking-wide text-zinc-500">
                      Composição do período
                    </p>
                    <h2 className="mt-1 text-lg font-semibold">
                      {resumoCaixaSelecionado.label}
                    </h2>
                  </div>

                  <div className="space-y-3">
                    <LinhaResumo
                      label="Vendas recebidas"
                      value={formatarMoeda(resumoCaixaSelecionado.vendasRecebidas)}
                    />
                    <LinhaResumo
                      label="Contas recebidas"
                      value={formatarMoeda(resumoCaixaSelecionado.contasRecebidas)}
                    />
                    <LinhaResumo
                      label="Entradas totais"
                      value={formatarMoeda(resumoCaixaSelecionado.entradas)}
                    />
                    <LinhaResumo
                      label="Contas pagas"
                      value={formatarMoeda(resumoCaixaSelecionado.contasPagas)}
                    />
                    <LinhaResumo
                      label="Compras"
                      value={formatarMoeda(resumoCaixaSelecionado.compras)}
                    />
                    <LinhaResumo
                      label="Tele moto"
                      value={formatarMoeda(resumoCaixaSelecionado.teleMoto)}
                    />
                    <LinhaResumo
                      label="Saídas totais"
                      value={formatarMoeda(resumoCaixaSelecionado.saidas)}
                    />
                    <LinhaResumo
                      label="Saldo real"
                      value={formatarMoeda(resumoCaixaSelecionado.saldo)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
        active ? "bg-white text-black shadow" : "text-zinc-400 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function TopMetricCard({
  titulo,
  valor,
  cor,
}: {
  titulo: string;
  valor: number;
  cor: "green" | "red" | "yellow";
}) {
  const className =
    cor === "green"
      ? "text-green-400"
      : cor === "red"
      ? "text-red-400"
      : "text-yellow-400";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 shadow-xl shadow-black/20">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{titulo}</p>
      <p className={`mt-2 text-2xl font-bold ${className}`}>
        {formatarMoeda(valor)}
      </p>
    </div>
  );
}

function FluxoFinanceiroCard({
  recebido,
  pago,
  aReceber,
  aPagar,
}: {
  recebido: number;
  pago: number;
  aReceber: number;
  aPagar: number;
}) {
  const saldoFluxo = recebido - pago;

  return (
    <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Fluxo financeiro
          </p>
          <h2 className="mt-1 text-lg font-semibold">Entradas, saídas e pendências</h2>
          <p className="mt-1 text-sm text-zinc-500">
            O que entrou e saiu de verdade e o que ainda está em aberto.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-right">
          <p className="text-[11px] uppercase tracking-wide text-zinc-500">
            Saldo do fluxo
          </p>
          <p
            className={`text-sm font-semibold ${
              saldoFluxo >= 0 ? "text-green-400" : "text-red-400"
            }`}
          >
            {formatarMoeda(saldoFluxo)}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <FluxoMiniCard
          titulo="Recebido"
          valor={recebido}
          destaque="positivo"
          descricao="Entradas confirmadas"
        />
        <FluxoMiniCard
          titulo="Pago"
          valor={pago}
          destaque="negativo"
          descricao="Saídas confirmadas"
        />
        <FluxoMiniCard
          titulo="A receber"
          valor={aReceber}
          destaque="neutro"
          descricao="Pendências de entrada"
        />
        <FluxoMiniCard
          titulo="A pagar"
          valor={aPagar}
          destaque="neutro"
          descricao="Pendências de saída"
        />
      </div>
    </div>
  );
}

function FluxoMiniCard({
  titulo,
  valor,
  destaque,
  descricao,
}: {
  titulo: string;
  valor: number;
  destaque: "positivo" | "negativo" | "neutro";
  descricao: string;
}) {
  const corValor =
    destaque === "positivo"
      ? "text-green-400"
      : destaque === "negativo"
      ? "text-red-400"
      : "text-white";

  const corBarra =
    destaque === "positivo"
      ? "bg-green-500"
      : destaque === "negativo"
      ? "bg-red-500"
      : "bg-zinc-500";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">{titulo}</p>
        <span className="text-[11px] uppercase tracking-wide text-zinc-600">
          {descricao}
        </span>
      </div>

      <p className={`mt-2 text-2xl font-bold ${corValor}`}>{formatarMoeda(valor)}</p>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full ${corBarra}`}
          style={{ width: `${Math.max(14, Math.min(100, valor > 0 ? 68 : 14))}%` }}
        />
      </div>
    </div>
  );
}

function LinhaResumo({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3">
      <span className="text-sm text-zinc-400">{label}</span>
      <span className="font-semibold text-white">{value}</span>
    </div>
  );
}

function ResultadoCard({
  titulo,
  valor,
  descricao,
}: {
  titulo: string;
  valor: number;
  descricao: string;
}) {
  const positivo = valor >= 0;

  return (
    <div className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 p-5">
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p
        className={`mt-2 text-3xl font-bold ${
          positivo ? "text-green-400" : "text-red-400"
        }`}
      >
        {formatarMoeda(valor)}
      </p>
      <p className="mt-2 text-xs text-zinc-500">{descricao}</p>
    </div>
  );
}

function MiniResumo({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-2 font-semibold text-white">{value}</p>
    </div>
  );
}

function GraficoComparativo({
  titulo,
  atual,
  anterior,
  max,
  corAtual,
  corAnterior,
}: {
  titulo: string;
  atual: number;
  anterior: number;
  max: number;
  corAtual: string;
  corAnterior: string;
}) {
  const pctAtual = Math.max(8, (atual / max) * 100);
  const pctAnterior = Math.max(8, (anterior / max) * 100);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="mb-4 font-medium text-white">{titulo}</p>

      <div className="space-y-4">
        <div>
          <div className="mb-2 flex justify-between text-xs text-zinc-500">
            <span>Semana atual</span>
            <span>{formatarMoeda(atual)}</span>
          </div>
          <div className="h-3 rounded-full bg-zinc-800">
            <div
              className={`h-3 rounded-full ${corAtual}`}
              style={{ width: `${pctAtual}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-xs text-zinc-500">
            <span>Semana anterior</span>
            <span>{formatarMoeda(anterior)}</span>
          </div>
          <div className="h-3 rounded-full bg-zinc-800">
            <div
              className={`h-3 rounded-full ${corAnterior}`}
              style={{ width: `${pctAnterior}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function CaixaCardResumo({
  titulo,
  valor,
  cor,
  destaque = false,
}: {
  titulo: string;
  valor: number;
  cor: "green" | "red" | "yellow";
  destaque?: boolean;
}) {
  const corTexto =
    cor === "green"
      ? "text-green-400"
      : cor === "yellow"
      ? "text-yellow-400"
      : "text-red-400";

  const bordaClasse =
  cor === "green"
    ? "border-green-500/30 shadow-[0_0_28px_rgba(34,197,94,0.18)]"
    : cor === "red"
    ? "border-red-500/30 shadow-[0_0_28px_rgba(239,68,68,0.16)]"
    : "border-zinc-800";

  return (
    <div
      className={`rounded-3xl border bg-zinc-950/90 p-5 ${bordaClasse} ${
        destaque ? "min-h-[140px]" : "min-h-[112px]"
      }`}
    >
      <div className="flex h-full flex-col justify-between">
        <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
          {titulo}
        </p>

        <div className={destaque ? "mt-4" : "flex flex-1 items-center"}>
          <p
            className={`font-bold leading-none tracking-tight ${corTexto} ${
              destaque
  ? "text-[2.2rem] md:text-[2.5rem]"
  : "text-[1.55rem] md:text-[1.75rem] xl:text-[1.65rem]"
            }`}
          >
            {formatarMoeda(valor)}
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ texto }: { texto: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-500">
      {texto}
    </p>
  );
}