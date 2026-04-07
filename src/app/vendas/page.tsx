"use client";

import { registrarAuditoria } from "../../lib/audit";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
  loggedAt?: string;
};

type Item = {
  codigo: string;
  nome: string;
  preco: number;
  quantidade: number;
};

type Produto = {
  id?: string;
  codigo: string;
  nome: string;
  preco?: number;
  venda?: number;
  custo?: number;
  categoria?: string;
  estoque?: number;
  ativo?: boolean;
};

type PaymentMethod = "dinheiro" | "pix" | "cartao" | "fiado";

type VendaLocal = {
  id: string;
  cliente: string;
  observacao: string;
  formasPagamento: {
    forma1: PaymentMethod;
    valor1: number;
    forma2?: PaymentMethod | "";
    valor2?: number;
  };
  subtotal: number;
  desconto: number;
  total: number;
  valorPago: number;
  troco: number;
  faltaPagar: number;
  data: string;
  usuario?: string;
  itens: Item[];
};

const STORAGE_ULTIMA_VENDA = "ultima_venda";
const STORAGE_SESSION = "mhn_session";

export default function VendasPage() {
  const router = useRouter();

  const [codigo, setCodigo] = useState("");
  const [buscaProduto, setBuscaProduto] = useState("");
  const [cliente, setCliente] = useState("");
  const [observacao, setObservacao] = useState("");
  const [desconto, setDesconto] = useState("");

  const [itens, setItens] = useState<Item[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregandoProdutos, setCarregandoProdutos] = useState(true);
  const [ultimaVenda, setUltimaVenda] = useState<VendaLocal | null>(null);

  const [modalPagamentoAberto, setModalPagamentoAberto] = useState(false);
  const [forma1, setForma1] = useState<PaymentMethod>("dinheiro");
  const [valorForma1, setValorForma1] = useState("");
  const [usarSegundaForma, setUsarSegundaForma] = useState(false);
  const [forma2, setForma2] = useState<PaymentMethod>("pix");
  const [valorForma2, setValorForma2] = useState("");

  const [finalizando, setFinalizando] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    carregarProdutos();

    try {
      const ultima = localStorage.getItem(STORAGE_ULTIMA_VENDA);
      if (ultima) {
        setUltimaVenda(JSON.parse(ultima));
      }
    } catch {
      setUltimaVenda(null);
    }
  }, []);

  async function carregarProdutos() {
    setCarregandoProdutos(true);

    const { data, error } = await supabase
      .from("produtos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar produtos:", error);
      alert("Erro ao carregar produtos: " + error.message);
      setProdutos([]);
      setCarregandoProdutos(false);
      return;
    }

    const lista: Produto[] = (data || []).map((p: any) => ({
      id: p.id,
      codigo: p.codigo ?? "",
      nome: p.nome ?? "",
      preco: p.preco != null ? Number(p.preco) : undefined,
      venda: p.venda != null ? Number(p.venda) : undefined,
      custo: p.custo != null ? Number(p.custo) : undefined,
      categoria: p.categoria ?? "",
      estoque: p.estoque != null ? Number(p.estoque) : 0,
      ativo: p.ativo ?? true,
    }));

    setProdutos(lista.filter((p) => p.ativo !== false));
    setCarregandoProdutos(false);
  }

  function focarCodigo() {
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  function getUsuarioLogado() {
    try {
      const raw = localStorage.getItem(STORAGE_SESSION);
      if (!raw) return "Usuário";
      const parsed = JSON.parse(raw) as SessionData;
      return parsed?.nome || "Usuário";
    } catch {
      return "Usuário";
    }
  }

  function adicionarProduto(cod: string) {
    const codigoLimpo = cod.trim();
    if (!codigoLimpo) return;

    const produto = produtos.find((p) => String(p.codigo) === codigoLimpo);

    if (!produto) {
      alert("Produto não encontrado.");
      focarCodigo();
      return;
    }

    if (produto.ativo === false) {
      alert("Produto inativo.");
      focarCodigo();
      return;
    }

    const estoqueDisponivel =
      typeof produto.estoque === "number" ? produto.estoque : undefined;

    const itemExistente = itens.find((i) => i.codigo === codigoLimpo);
    const qtdAtual = itemExistente?.quantidade || 0;

    if (
      typeof estoqueDisponivel === "number" &&
      qtdAtual >= estoqueDisponivel
    ) {
      alert("Sem estoque disponível para esse produto.");
      focarCodigo();
      return;
    }

    const precoProduto =
      typeof produto.venda === "number"
        ? produto.venda
        : typeof produto.preco === "number"
          ? produto.preco
          : 0;

    setItens((prev) => {
      const existe = prev.find((i) => i.codigo === codigoLimpo);

      if (existe) {
        return prev.map((i) =>
          i.codigo === codigoLimpo
            ? { ...i, quantidade: i.quantidade + 1 }
            : i
        );
      }

      return [
        ...prev,
        {
          codigo: codigoLimpo,
          nome: produto.nome,
          preco: precoProduto,
          quantidade: 1,
        },
      ];
    });

    setCodigo("");
    focarCodigo();
  }

  function remover(cod: string) {
    setItens((prev) => prev.filter((i) => i.codigo !== cod));
    focarCodigo();
  }

  function alterarQtd(cod: string, delta: number) {
    setItens((prev) =>
      prev
        .map((i) => {
          if (i.codigo !== cod) return i;

          const produto = produtos.find((p) => String(p.codigo) === cod);
          const estoqueDisponivel =
            typeof produto?.estoque === "number" ? produto.estoque : undefined;

          const novaQtd = i.quantidade + delta;

          if (novaQtd <= 0) return { ...i, quantidade: 0 };

          if (
            delta > 0 &&
            typeof estoqueDisponivel === "number" &&
            novaQtd > estoqueDisponivel
          ) {
            alert("Sem estoque suficiente.");
            return i;
          }

          return { ...i, quantidade: novaQtd };
        })
        .filter((i) => i.quantidade > 0)
    );

    focarCodigo();
  }

function alterarQtdDireta(cod: string, valor: string) {
  const quantidadeDigitada = Number(valor.replace(/\D/g, ""));

  setItens((prev) =>
    prev
      .map((i) => {
        if (i.codigo !== cod) return i;

        const produto = produtos.find((p) => String(p.codigo) === cod);
        const estoqueDisponivel =
          typeof produto?.estoque === "number" ? produto.estoque : undefined;

        if (!quantidadeDigitada || quantidadeDigitada <= 0) {
          return { ...i, quantidade: 0 };
        }

        if (
          typeof estoqueDisponivel === "number" &&
          quantidadeDigitada > estoqueDisponivel
        ) {
          alert("Sem estoque suficiente.");
          return i;
        }

        return { ...i, quantidade: quantidadeDigitada };
      })
      .filter((i) => i.quantidade > 0)
  );
}

  function alterarPrecoItem(cod: string) {
    const item = itens.find((i) => i.codigo === cod);
    if (!item) return;

    const novo = window.prompt("Novo preço do item:", item.preco.toFixed(2));
    if (!novo) return;

    const preco = Number(novo.replace(",", "."));
    if (Number.isNaN(preco) || preco < 0) {
      alert("Preço inválido.");
      return;
    }

    setItens((prev) =>
      prev.map((i) => (i.codigo === cod ? { ...i, preco } : i))
    );
  }

  function limparVenda() {
    if (
      itens.length === 0 &&
      !cliente &&
      !observacao &&
      !desconto &&
      !valorForma1 &&
      !valorForma2
    ) {
      return;
    }

    if (!confirm("Limpar venda atual?")) return;

    setItens([]);
    setCliente("");
    setObservacao("");
    setDesconto("");
    resetPagamento();
    setCodigo("");
    focarCodigo();
  }

  function resetPagamento() {
    setForma1("dinheiro");
    setValorForma1("");
    setUsarSegundaForma(false);
    setForma2("pix");
    setValorForma2("");
    setModalPagamentoAberto(false);
  }

  const produtosFiltrados = useMemo(() => {
    const termo = buscaProduto.trim().toLowerCase();

    if (!termo) return produtos;

    return produtos.filter(
      (p) =>
        p.nome.toLowerCase().includes(termo) ||
        String(p.codigo).toLowerCase().includes(termo) ||
        String(p.categoria || "")
          .toLowerCase()
          .includes(termo)
    );
  }, [produtos, buscaProduto]);

  const subtotal = itens.reduce((acc, i) => acc + i.preco * i.quantidade, 0);
  const descontoNum = Number(desconto || 0);
  const total = Math.max(subtotal - descontoNum, 0);

  const valor1Num = Number(valorForma1 || 0);
  const valor2Num = usarSegundaForma ? Number(valorForma2 || 0) : 0;
  const valorPago = valor1Num + valor2Num;

  const valorEmDinheiro =
    (forma1 === "dinheiro" ? valor1Num : 0) +
    (usarSegundaForma && forma2 === "dinheiro" ? valor2Num : 0);

  const troco =
    valorPago > total ? Math.min(valorEmDinheiro, valorPago - total) : 0;
  const faltaPagar = Math.max(total - valorPago, 0);

  function formasPagamentoTexto(venda: VendaLocal) {
    const partes = [
      `${venda.formasPagamento.forma1}: R$ ${venda.formasPagamento.valor1.toFixed(2)}`,
    ];

    if (venda.formasPagamento.forma2 && venda.formasPagamento.valor2) {
      partes.push(
        `${venda.formasPagamento.forma2}: R$ ${venda.formasPagamento.valor2.toFixed(2)}`
      );
    }

    return partes.join(" | ");
  }

  function montarHtmlNotinha(venda: VendaLocal) {
    const linhas = venda.itens
      .map((item) => {
        const subtotalItem = item.quantidade * item.preco;

        return `
          <div style="margin-bottom:6px;">
            <div style="font-weight:700;">${item.nome}</div>
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span>${item.quantidade} x R$ ${item.preco.toFixed(2)}</span>
              <span>R$ ${subtotalItem.toFixed(2)}</span>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <html>
        <head>
          <title>Comprovante</title>
          <style>
  @page {
    size: 80mm auto;
    margin: 0;
  }

  body {
    font-family: Arial, sans-serif;
    width: 80mm;
    margin: 0;
    padding: 3mm;
    color: #000;
    font-size: 14px;
    line-height: 1.45;
  }

  .center { text-align: center; }
  .line { border-top: 1px dashed #000; margin: 8px 0; }
  .row { display: flex; justify-content: space-between; }
  .strong { font-weight: 700; }
  .assinatura { margin-top: 24px; }
</style>
        </head>
        <body>
          <div class="center">
            <div class="strong" style="font-size:15px;">MHN Corte Laser</div>
            <div>Comprovante de venda</div>
          </div>

          <div class="line"></div>

          <div><span class="strong">Venda:</span> ${venda.id}</div>
          <div><span class="strong">Data:</span> ${venda.data}</div>
          <div><span class="strong">Cliente:</span> ${venda.cliente || "Não informado"}</div>
          <div><span class="strong">Pagamento:</span> ${formasPagamentoTexto(venda)}</div>
          ${
            venda.observacao
              ? `<div><span class="strong">Obs:</span> ${venda.observacao}</div>`
              : ""
          }

          <div class="line"></div>

          ${linhas}

          <div class="line"></div>

          <div class="row"><span>Subtotal</span><span>R$ ${venda.subtotal.toFixed(2)}</span></div>
          <div class="row"><span>Desconto</span><span>R$ ${venda.desconto.toFixed(2)}</span></div>
          <div class="row strong" style="font-size:14px;"><span>Total</span><span>R$ ${venda.total.toFixed(2)}</span></div>
          <div class="row"><span>Pago</span><span>R$ ${venda.valorPago.toFixed(2)}</span></div>
          <div class="row"><span>Troco</span><span>R$ ${venda.troco.toFixed(2)}</span></div>
          <div class="row"><span>Falta</span><span>R$ ${venda.faltaPagar.toFixed(2)}</span></div>

          <div class="assinatura">
            <div>Assinatura:</div>
            <div style="margin-top:20px;border-top:1px solid #000;"></div>
          </div>
        </body>
      </html>
    `;
  }

  function imprimirVenda(venda: VendaLocal) {
    const win = window.open("", "_blank", "width=420,height=700");
    if (!win) {
      alert("Permita pop-up para imprimir a notinha.");
      return;
    }

    win.document.write(montarHtmlNotinha(venda));
    win.document.close();

    setTimeout(() => {
      win.focus();
      win.print();
    }, 300);
  }

  function abrirModalPagamento() {
    if (itens.length === 0) {
      alert("Adicione itens.");
      return;
    }

    setValorForma1(total > 0 ? total.toFixed(2) : "");
    setValorForma2("");
    setUsarSegundaForma(false);
    setForma1("dinheiro");
    setForma2("pix");
    setModalPagamentoAberto(true);
  }

  async function confirmarFinalizacao(imprimir: boolean) {
    if (itens.length === 0) {
      alert("Adicione itens.");
      return;
    }

    if (!valorForma1 && !usarSegundaForma) {
      alert("Informe ao menos uma forma de pagamento.");
      return;
    }

    if (usarSegundaForma && forma1 === forma2) {
      alert("Escolha duas formas de pagamento diferentes.");
      return;
    }
const usuarioLogado = getUsuarioLogado();
    // Validação final de estoque antes de salvar
    for (const item of itens) {
      const produto = produtos.find((p) => p.codigo === item.codigo);

      if (!produto?.id) {
        alert(`Produto ${item.nome} não encontrado no banco.`);
        return;
      }

      const estoqueAtual = Number(produto.estoque || 0);
      if (item.quantidade > estoqueAtual) {
        alert(`Estoque insuficiente para ${item.nome}.`);
        return;
      }
    }

    setFinalizando(true);

    const payloadVenda = {
  cliente: cliente || null,
  observacao: observacao || null,
  subtotal,
  desconto: descontoNum,
  total,
  valor_pago: valorPago,
  troco,
  falta_pagar: faltaPagar,
  forma1,
  valor1: valor1Num,
  forma2: usarSegundaForma ? forma2 : null,
  valor2: usarSegundaForma ? valor2Num : null,
  usuario: usuarioLogado,
};

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert(payloadVenda)
      .select("id, numero, created_at")
      .single();

    if (erroVenda || !vendaCriada) {
      console.error("Erro ao criar venda:", erroVenda);
      alert("Erro ao criar venda: " + (erroVenda?.message || "Erro desconhecido"));
      setFinalizando(false);
      return;
    }

    const itensPayload = itens.map((item) => {
  const produto = produtos.find((p) => p.codigo === item.codigo);

  const precoOriginal =
    typeof produto?.venda === "number"
      ? produto.venda
      : typeof produto?.preco === "number"
      ? produto.preco
      : item.preco;

  const descontoUnitario = Math.max(precoOriginal - item.preco, 0);
  const descontoTotal = descontoUnitario * item.quantidade;

  return {
    venda_id: vendaCriada.id,
    produto_id: produto?.id || null,
    codigo: item.codigo,
    nome: item.nome,

    preco: item.preco,
    preco_original: precoOriginal,

    quantidade: item.quantidade,
    subtotal: item.preco * item.quantidade,

    desconto_unitario: descontoUnitario,
    desconto_total: descontoTotal,
  };
});

    const { error: erroItens } = await supabase
  .from("venda_itens")
  .insert(itensPayload);

if (erroItens) {
  console.error("Erro ao salvar itens da venda:", erroItens);

  await supabase.from("vendas").delete().eq("id", vendaCriada.id);

  alert("Erro ao salvar itens da venda: " + erroItens.message);
  setFinalizando(false);
  return;
}

const detalhesItensAuditoria = itens
  .map((item) => {
    const produto = produtos.find((p) => p.codigo === item.codigo);

    const precoOriginal =
      typeof produto?.venda === "number"
        ? produto.venda
        : typeof produto?.preco === "number"
        ? produto.preco
        : item.preco;

    const custoUnitario =
      typeof produto?.custo === "number" ? produto.custo : 0;

    const descontoUnitario = Math.max(precoOriginal - item.preco, 0);
    const descontoTotal = descontoUnitario * item.quantidade;
    const subtotalItem = item.preco * item.quantidade;
    const custoTotal = custoUnitario * item.quantidade;
    const lucroItem = subtotalItem - custoTotal;

    return [
      `Item: ${item.nome}`,
      `Código: ${item.codigo}`,
      `Qtd: ${item.quantidade}`,
      `Preço original: R$ ${precoOriginal.toFixed(2)}`,
      `Preço vendido: R$ ${item.preco.toFixed(2)}`,
      `Desconto unitário: R$ ${descontoUnitario.toFixed(2)}`,
      `Desconto total: R$ ${descontoTotal.toFixed(2)}`,
      `Custo unitário: R$ ${custoUnitario.toFixed(2)}`,
      `Custo total: R$ ${custoTotal.toFixed(2)}`,
      `Lucro do item: R$ ${lucroItem.toFixed(2)}`,
    ].join("\n");
  })
  .join("\n\n---\n\n");

// ✅ AUDITORIA CORRETA (APENAS QUANDO DER CERTO)
await registrarAuditoria({
  acao: "VENDA_FINALIZADA",
  detalhes: [
    `Venda: ${vendaCriada.numero || vendaCriada.id}`,
    `Cliente: ${cliente || "Não informado"}`,
    `Total: R$ ${total.toFixed(2)}`,
    `Pago: R$ ${valorPago.toFixed(2)}`,
    `Troco: R$ ${troco.toFixed(2)}`,
    `Falta pagar: R$ ${faltaPagar.toFixed(2)}`,
    `Pagamento 1: ${forma1} - R$ ${valor1Num.toFixed(2)}`,
    usarSegundaForma
      ? `Pagamento 2: ${forma2} - R$ ${valor2Num.toFixed(2)}`
      : null,
    observacao ? `Obs: ${observacao}` : null,
    "",
    "DETALHAMENTO DOS ITENS",
    detalhesItensAuditoria,
  ]
    .filter(Boolean)
    .join("\n"),
  usuario_id: null,
  usuario_nome: usuarioLogado,
  referencia_tabela: "vendas",
  referencia_id: String(vendaCriada.id),
});


// ✅ LOG DE ESTOQUE COM USUÁRIO (SUBSTITUI O "SISTEMA")
for (const item of itens) {
  const produto = produtos.find((p) => p.codigo === item.codigo);

  await registrarAuditoria({
    acao: "ESTOQUE_BAIXADO",
    detalhes: `Baixa de ${item.quantidade} unidade(s) do item "${item.nome}" por venda ${vendaCriada.numero || vendaCriada.id}`,
    usuario_nome: usuarioLogado,
    referencia_tabela: "produtos",
    referencia_id: String(produto?.id || ""),
  });
}


const dataCorrigida = new Date(vendaCriada.created_at);
dataCorrigida.setHours(dataCorrigida.getHours() - 3); 

    const vendaLocal: VendaLocal = {
      id: vendaCriada.numero || vendaCriada.id,
      cliente,
      observacao,
      formasPagamento: {
        forma1,
        valor1: valor1Num,
        forma2: usarSegundaForma ? forma2 : "",
        valor2: usarSegundaForma ? valor2Num : 0,
      },
      subtotal,
      desconto: descontoNum,
      total,
      valorPago,
      troco,
      faltaPagar,
      data: new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
}).format(dataCorrigida),
      usuario: getUsuarioLogado(),
      itens,
    };

    localStorage.setItem(STORAGE_ULTIMA_VENDA, JSON.stringify(vendaLocal));
    setUltimaVenda(vendaLocal);

    if (imprimir) {
      imprimirVenda(vendaLocal);
    }

    setItens([]);
    setCliente("");
    setObservacao("");
    setDesconto("");
    resetPagamento();
    setCodigo("");
    await carregarProdutos();
    focarCodigo();
    setFinalizando(false);
    alert("Venda finalizada com sucesso");
  }

function formatarDataComprovante(value?: string) {
  if (!value) return "-";

  return new Intl.DateTimeFormat("pt-BR", {

    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

  function reimprimirUltimaVenda() {
    if (!ultimaVenda) {
      alert("Nenhuma venda finalizada ainda.");
      return;
    }

    imprimirVenda(ultimaVenda);
  }

  return (
    <main className="min-h-screen bg-black text-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => router.push("/dashboard")}
          className="rounded-xl bg-zinc-900 px-4 py-2 hover:bg-zinc-800"
        >
          ← Voltar
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={limparVenda}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 hover:bg-zinc-800"
          >
            Limpar venda
          </button>

          <button
            onClick={reimprimirUltimaVenda}
            className="rounded-xl border border-blue-700 bg-blue-950/30 px-4 py-2 text-blue-300 hover:bg-blue-950/50"
          >
            Reimprimir última venda
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr] xl:items-start">
        <div className="flex flex-col rounded-2xl bg-zinc-900 p-4 xl:h-[calc(100vh-120px)]">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold">Produtos</h2>
              <p className="text-sm text-zinc-400">
                Clique ou bipar código para adicionar
              </p>
            </div>

            <input
              placeholder="Pesquisar produto por nome, código ou categoria"
              value={buscaProduto}
              onChange={(e) => setBuscaProduto(e.target.value)}
              className="w-full rounded-xl bg-zinc-800 p-3 outline-none md:max-w-md"
            />
          </div>

          <div className="flex-1 overflow-y-auto pr-1 xl:min-h-0">
            {carregandoProdutos ? (
              <p className="text-zinc-500">Carregando produtos...</p>
            ) : produtos.length === 0 ? (
              <p className="text-zinc-400">Nenhum produto no estoque</p>
            ) : produtosFiltrados.length === 0 ? (
              <p className="text-zinc-400">Nenhum produto encontrado na pesquisa</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4">
                {produtosFiltrados.map((p) => {
                  const preco =
                    typeof p.venda === "number"
                      ? p.venda
                      : typeof p.preco === "number"
                        ? p.preco
                        : 0;

                  const semEstoque =
                    typeof p.estoque === "number" && p.estoque <= 0;

                  return (
                    <button
                      key={String(p.codigo)}
                      onClick={() => adicionarProduto(String(p.codigo))}
                      disabled={semEstoque || p.ativo === false || finalizando}
                      className={`rounded-2xl p-4 text-left transition ${
                        semEstoque || p.ativo === false
                          ? "cursor-not-allowed bg-zinc-800/50 opacity-50"
                          : "bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98]"
                      }`}
                    >
                      <p className="text-lg font-semibold">{p.nome}</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Código: {p.codigo}
                      </p>
                      {p.categoria && (
                        <p className="text-xs text-zinc-500">
                          Categoria: {p.categoria}
                        </p>
                      )}
                      {typeof p.estoque === "number" && (
                        <p
                          className={`text-xs ${
                            p.estoque <= 3 ? "text-yellow-400" : "text-zinc-500"
                          }`}
                        >
                          Estoque: {p.estoque}
                        </p>
                      )}
                      <p className="mt-2 text-base text-zinc-300">
                        R$ {preco.toFixed(2)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col rounded-2xl bg-zinc-900 p-4 xl:h-[calc(100vh-120px)]">
          <h2 className="mb-4 shrink-0 text-2xl font-bold">Caixa</h2>

          <div className="flex flex-1 flex-col xl:min-h-0">
            <div className="shrink-0 space-y-3">
              <input
                placeholder="Cliente"
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                className="w-full rounded-xl bg-zinc-800 p-3 outline-none"
              />

              <input
                ref={inputRef}
                placeholder="Código do produto"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") adicionarProduto(codigo);
                }}
                className="w-full rounded-xl bg-zinc-800 p-3 outline-none"
              />

              <textarea
                placeholder="Observação da venda"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="min-h-[82px] w-full rounded-xl bg-zinc-800 p-3 outline-none"
              />

              <input
                placeholder="Desconto no total"
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
                className="w-full rounded-xl bg-zinc-800 p-3 outline-none"
              />
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 xl:min-h-0">
              {itens.length === 0 ? (
                <div className="rounded-xl bg-zinc-800 p-4 text-sm text-zinc-400">
                  Nenhum item no caixa
                </div>
              ) : (
                itens.map((i) => {
                  const subtotalItem = i.preco * i.quantidade;

                  return (
                    <div key={i.codigo} className="rounded-xl bg-zinc-800 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{i.nome}</p>
                          <p className="text-xs text-zinc-500">Código: {i.codigo}</p>
                          <p className="text-xs text-zinc-400">
                            Unitário: R$ {i.preco.toFixed(2)}
                          </p>
                          <p className="text-sm text-zinc-300">
                            Subtotal: R$ {subtotalItem.toFixed(2)}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => alterarQtd(i.codigo, -1)}
                              className="rounded-lg bg-zinc-700 px-2 py-1 hover:bg-zinc-600"
                            >
                              -
                            </button>
                            <input
  type="number"
  min={1}
  value={i.quantidade}
  onChange={(e) => alterarQtdDireta(i.codigo, e.target.value)}
  className="w-14 rounded-lg bg-zinc-900 px-2 py-1 text-center outline-none border border-zinc-700"
/>
                            <button
                              onClick={() => alterarQtd(i.codigo, 1)}
                              className="rounded-lg bg-zinc-700 px-2 py-1 hover:bg-zinc-600"
                            >
                              +
                            </button>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => alterarPrecoItem(i.codigo)}
                              className="rounded-lg border border-zinc-600 px-2 py-1 text-xs hover:bg-zinc-700"
                            >
                              Preço
                            </button>
                            <button
                              onClick={() => remover(i.codigo)}
                              className="rounded-lg bg-red-700 px-2 py-1 text-xs hover:bg-red-600"
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-5 shrink-0 space-y-2 rounded-2xl bg-zinc-950 p-4">
              <div className="flex justify-between text-sm text-zinc-400">
                <span>Subtotal</span>
                <span>R$ {subtotal.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-sm text-zinc-400">
                <span>Desconto</span>
                <span>R$ {descontoNum.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-2xl font-bold">
                <span>Total</span>
                <span className="text-green-400">R$ {total.toFixed(2)}</span>
              </div>
            </div>

            <div className="mt-4 shrink-0">
              <button
                onClick={abrirModalPagamento}
                disabled={finalizando}
                className="w-full rounded-xl bg-green-600 p-3 font-bold hover:bg-green-500 disabled:opacity-50"
              >
                {finalizando ? "Finalizando..." : "Finalizar venda"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {modalPagamentoAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-3xl bg-zinc-950 p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-bold">Fechar venda</h3>
                <p className="text-sm text-zinc-400">
                  Escolha a forma de pagamento e finalize
                </p>
              </div>

              <button
                onClick={() => setModalPagamentoAberto(false)}
                className="rounded-xl bg-zinc-800 px-3 py-2 hover:bg-zinc-700"
              >
                ✕
              </button>
            </div>

            <div className="mb-4 rounded-2xl bg-zinc-900 p-4">
              <div className="flex justify-between text-sm text-zinc-400">
                <span>Subtotal</span>
                <span>R$ {subtotal.toFixed(2)}</span>
              </div>
              <div className="mt-1 flex justify-between text-sm text-zinc-400">
                <span>Desconto</span>
                <span>R$ {descontoNum.toFixed(2)}</span>
              </div>
              <div className="mt-2 flex justify-between text-2xl font-bold">
                <span>Total</span>
                <span className="text-green-400">R$ {total.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl bg-zinc-900 p-4">
                <p className="mb-3 text-sm font-semibold text-zinc-300">
                  Forma de pagamento 1
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {(["dinheiro", "pix", "cartao", "fiado"] as PaymentMethod[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => setForma1(f)}
                      className={`rounded-xl px-3 py-3 ${
                        forma1 === f
                          ? "bg-green-700 text-white"
                          : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      {f === "dinheiro"
                        ? "Dinheiro"
                        : f === "pix"
                          ? "PIX"
                          : f === "cartao"
                            ? "Cartão"
                            : "Fiado"}
                    </button>
                  ))}
                </div>

                <input
                  placeholder="Valor da forma 1"
                  value={valorForma1}
                  onChange={(e) => setValorForma1(e.target.value)}
                  className="mt-3 w-full rounded-xl bg-zinc-800 p-3 outline-none"
                />
              </div>

              <div className="rounded-2xl bg-zinc-900 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-zinc-300">
                    Segunda forma de pagamento
                  </p>

                  <button
                    onClick={() => {
                      const next = !usarSegundaForma;
                      setUsarSegundaForma(next);
                      if (!next) setValorForma2("");
                    }}
                    className={`rounded-xl px-3 py-2 text-sm ${
                      usarSegundaForma
                        ? "bg-yellow-700 text-white"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {usarSegundaForma ? "Remover" : "Adicionar"}
                  </button>
                </div>

                {usarSegundaForma && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {(["dinheiro", "pix", "cartao", "fiado"] as PaymentMethod[]).map((f) => (
                        <button
                          key={f}
                          onClick={() => setForma2(f)}
                          className={`rounded-xl px-3 py-3 ${
                            forma2 === f
                              ? "bg-blue-700 text-white"
                              : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {f === "dinheiro"
                            ? "Dinheiro"
                            : f === "pix"
                              ? "PIX"
                              : f === "cartao"
                                ? "Cartão"
                                : "Fiado"}
                        </button>
                      ))}
                    </div>

                    <input
                      placeholder="Valor da forma 2"
                      value={valorForma2}
                      onChange={(e) => setValorForma2(e.target.value)}
                      className="mt-3 w-full rounded-xl bg-zinc-800 p-3 outline-none"
                    />
                  </>
                )}
              </div>

              <div className="rounded-2xl bg-zinc-900 p-4">
                <div className="flex justify-between text-sm text-zinc-400">
                  <span>Pago</span>
                  <span>R$ {valorPago.toFixed(2)}</span>
                </div>

                <div className="mt-2 flex justify-between text-lg font-semibold">
                  <span>Troco</span>
                  <span className="text-sky-400">R$ {troco.toFixed(2)}</span>
                </div>

                {faltaPagar > 0 && (
                  <div className="mt-2 flex justify-between text-lg font-semibold">
                    <span>Falta pagar</span>
                    <span className="text-yellow-400">R$ {faltaPagar.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  onClick={() => confirmarFinalizacao(false)}
                  disabled={finalizando}
                  className="rounded-xl bg-zinc-700 p-3 font-bold hover:bg-zinc-600 disabled:opacity-50"
                >
                  Finalizar sem imprimir
                </button>

                <button
                  onClick={() => confirmarFinalizacao(true)}
                  disabled={finalizando}
                  className="rounded-xl bg-green-600 p-3 font-bold hover:bg-green-500 disabled:opacity-50"
                >
                  Finalizar e imprimir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}