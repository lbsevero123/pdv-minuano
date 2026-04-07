"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
  loggedAt?: string;
};

type Compra = {
  id?: string;
  produto_codigo?: string | null;
  produto_nome: string;
  quantidade: number;
  valor: number;
  comprador: string;
  descricao?: string | null;
  created_at?: string;
};

const STORAGE_SESSION = "mhn_session";

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function ComprasPage() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [produtoNome, setProdutoNome] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_SESSION);
    if (raw) {
      try {
        setSession(JSON.parse(raw));
      } catch {
        setSession(null);
      }
    }

    carregarCompras();
  }, []);

  async function carregarCompras() {
    setCarregandoLista(true);

    const { data, error } = await supabase
      .from("compras")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar compras:", error);
      alert("Erro ao carregar compras: " + error.message);
      setCompras([]);
      setCarregandoLista(false);
      return;
    }

    const lista: Compra[] = (data || []).map((c: any) => ({
      id: c.id,
      produto_codigo: c.produto_codigo ?? null,
      produto_nome: c.produto_nome ?? "",
      quantidade: Number(c.quantidade || 0),
      valor: Number(c.valor || 0),
      comprador: c.comprador ?? "Desconhecido",
      descricao: c.descricao ?? "",
      created_at: c.created_at ?? "",
    }));

    setCompras(lista);
    setCarregandoLista(false);
  }

  async function salvarCompra() {
    const qtd = Number(quantidade);
    const val = Number(valor);

    if (!produtoNome.trim()) {
      alert("Informe o nome do produto.");
      return;
    }

    if (!qtd || qtd <= 0) {
      alert("Informe uma quantidade válida.");
      return;
    }

    if (!val || val <= 0) {
      alert("Informe um valor válido.");
      return;
    }

    setSalvando(true);

    const { error } = await supabase.from("compras").insert([
      {
        produto_nome: produtoNome.trim(),
        quantidade: qtd,
        valor: val,
        comprador: session?.nome || "Desconhecido",
        descricao: descricao.trim() || null,
      },
    ]);

    setSalvando(false);

    if (error) {
      console.error("Erro ao salvar compra:", error);
      alert("Erro ao salvar compra: " + error.message);
      return;
    }

    setProdutoNome("");
    setQuantidade("");
    setValor("");
    setDescricao("");

    await carregarCompras();
    alert("Compra salva com sucesso");
  }

  const comprasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    if (!termo) return compras;

    return compras.filter((c) => {
      return (
        c.produto_nome.toLowerCase().includes(termo) ||
        (c.comprador || "").toLowerCase().includes(termo) ||
        (c.descricao || "").toLowerCase().includes(termo)
      );
    });
  }, [compras, busca]);

  const totalCompras = compras.length;
  const totalFiltrado = comprasFiltradas.length;
  const valorTotal = comprasFiltradas.reduce((acc, c) => acc + Number(c.valor || 0), 0);
  const totalItens = comprasFiltradas.reduce((acc, c) => acc + Number(c.quantidade || 0), 0);

  return (
    <main className="min-h-screen bg-black text-white p-5">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/dashboard")}>←</button>
          <h1 className="text-xl font-semibold">Compras</h1>
        </div>

        <button
          onClick={carregarCompras}
          className="text-zinc-400 hover:text-white"
        >
          ↻
        </button>
      </div>

      <div className="mt-5 rounded-3xl border border-zinc-800 bg-gradient-to-r from-zinc-950 to-zinc-900 p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-3xl font-bold">Lançar compra</p>
            <p className="mt-1 text-sm text-zinc-400">
              Registre entradas de compra da loja com visual mais limpo e profissional
            </p>
          </div>

          <div className="rounded-full border border-red-900 bg-red-950/30 px-4 py-2 text-sm text-red-300">
            Comprador atual: {session?.nome || "Não identificado"}
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="xl:col-span-2">
            <input
              placeholder="Nome do produto"
              value={produtoNome}
              onChange={(e) => setProdutoNome(e.target.value)}
              className="w-full rounded-2xl bg-zinc-900 p-4 outline-none ring-1 ring-zinc-800 transition focus:ring-red-600"
            />
          </div>

          <input
            type="number"
            min="1"
            placeholder="Quantidade"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            className="w-full rounded-2xl bg-zinc-900 p-4 outline-none ring-1 ring-zinc-800 transition focus:ring-red-600"
          />

          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Valor total"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="w-full rounded-2xl bg-zinc-900 p-4 outline-none ring-1 ring-zinc-800 transition focus:ring-red-600"
          />

          <div className="md:col-span-2 xl:col-span-4">
            <textarea
              placeholder="Descrição / observações da compra"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="min-h-[110px] w-full rounded-2xl bg-zinc-900 p-4 outline-none ring-1 ring-zinc-800 transition focus:ring-red-600"
            />
          </div>
        </div>

        <div className="mt-4">
          <button
            onClick={salvarCompra}
            disabled={salvando}
            className="w-full rounded-2xl bg-red-600 p-4 text-base font-semibold transition hover:bg-red-500 disabled:opacity-50"
          >
            {salvando ? "Salvando compra..." : "Salvar compra"}
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <ResumoCard titulo="Compras lançadas" valor={String(totalCompras)} />
        <ResumoCard titulo="Resultados na busca" valor={String(totalFiltrado)} />
        <ResumoCard titulo="Itens comprados" valor={String(totalItens)} />
        <ResumoCard titulo="Valor total" valor={formatarMoeda(valorTotal)} destaque />
      </div>

      <div className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
        <input
          placeholder="Buscar por produto, comprador ou descrição"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full rounded-2xl bg-zinc-900 p-4 outline-none"
        />
      </div>

      <div className="mt-5 space-y-3">
        {carregandoLista ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-500">
            Carregando compras...
          </div>
        ) : comprasFiltradas.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-500">
            Nenhuma compra encontrada.
          </div>
        ) : (
          comprasFiltradas.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 transition hover:border-zinc-700"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-semibold">{c.produto_nome}</p>
                    <span className="rounded-full border border-red-900 bg-red-950/30 px-2 py-1 text-xs text-red-300">
                      Compra
                    </span>
                  </div>

                  <div className="mt-2 grid gap-2 text-sm text-zinc-400 md:grid-cols-2 xl:grid-cols-3">
                    <p>Quantidade: {c.quantidade}</p>
                    <p>Comprador: {c.comprador}</p>
                    <p>
                      Data:{" "}
                      {c.created_at
                        ? new Date(c.created_at).toLocaleString("pt-BR")
                        : "-"}
                    </p>
                  </div>

                  {c.descricao && (
                    <p className="mt-3 text-sm text-zinc-300">{c.descricao}</p>
                  )}
                </div>

                <div className="text-right">
                  <p className="text-sm text-zinc-500">Valor da compra</p>
                  <p className="text-2xl font-bold text-red-400">
                    {formatarMoeda(Number(c.valor || 0))}
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}

function ResumoCard({
  titulo,
  valor,
  destaque = false,
}: {
  titulo: string;
  valor: string;
  destaque?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p className={`mt-1 text-2xl font-bold ${destaque ? "text-red-400" : "text-white"}`}>
        {valor}
      </p>
    </div>
  );
}