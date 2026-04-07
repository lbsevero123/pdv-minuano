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
  created_at?: string;
};

type FiltroStatus = "todos" | "ativos" | "inativos" | "baixo";

const STORAGE_SESSION = "mhn_session";

export default function EstoquePage() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [statusFiltro, setStatusFiltro] = useState<FiltroStatus>("todos");
  const [valorMin, setValorMin] = useState("");
  const [valorMax, setValorMax] = useState("");

  const [modalReposicao, setModalReposicao] = useState(false);
  const [produtoReposicao, setProdutoReposicao] = useState<Produto | null>(null);
  const [quantidadeReposicao, setQuantidadeReposicao] = useState("");
  const [salvandoReposicao, setSalvandoReposicao] = useState(false);

  useEffect(() => {
    const rawSession = localStorage.getItem(STORAGE_SESSION);
    if (rawSession) {
      try {
        setSession(JSON.parse(rawSession));
      } catch {
        setSession(null);
      }
    }

    carregarProdutos();
  }, []);

  const isPrivileged =
    session?.role === "dev" || session?.role === "admin";

  const canRepor = isPrivileged || session?.role === "caixa";

  async function carregarProdutos() {
    setCarregando(true);

    const { data, error } = await supabase
      .from("produtos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar estoque:", error);
      alert("Erro ao carregar estoque: " + error.message);
      setProdutos([]);
      setCarregando(false);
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
      created_at: p.created_at,
    }));

    setProdutos(lista);
    setCarregando(false);
  }

  const categorias = useMemo(() => {
    const lista = Array.from(
      new Set(
        produtos
          .map((p) => (p.categoria || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));

    return ["todas", ...lista];
  }, [produtos]);

  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const min = valorMin.trim() === "" ? null : Number(valorMin);
    const max = valorMax.trim() === "" ? null : Number(valorMax);

    return produtos.filter((p) => {
      const nome = (p.nome || "").toLowerCase();
      const codigo = String(p.codigo || "").toLowerCase();
      const cat = (p.categoria || "").toLowerCase();
      const ativo = p.ativo !== false;
      const estoque = Number(p.estoque || 0);
      const valorVenda =
        typeof p.venda === "number"
          ? p.venda
          : typeof p.preco === "number"
            ? p.preco
            : 0;

      const bateBusca =
        !termo ||
        nome.includes(termo) ||
        codigo.includes(termo) ||
        cat.includes(termo);

      const bateCategoria =
        categoria === "todas" ||
        (p.categoria || "").trim().toLowerCase() === categoria.toLowerCase();

      const bateStatus =
        statusFiltro === "todos"
          ? true
          : statusFiltro === "ativos"
            ? ativo
            : statusFiltro === "inativos"
              ? !ativo
              : estoque <= 3;

      const bateMin = min === null ? true : valorVenda >= min;
      const bateMax = max === null ? true : valorVenda <= max;

      return (
        bateBusca &&
        bateCategoria &&
        bateStatus &&
        bateMin &&
        bateMax
      );
    });
  }, [produtos, busca, categoria, statusFiltro, valorMin, valorMax]);

  const totalItens = produtosFiltrados.length;
  const totalAtivos = produtos.filter((p) => p.ativo !== false).length;
  const totalInativos = produtos.filter((p) => p.ativo === false).length;
  const totalEstoqueBaixo = produtos.filter(
    (p) => Number(p.estoque || 0) <= 3 && p.ativo !== false
  ).length;

  function abrirReposicao(produto: Produto) {
    setProdutoReposicao(produto);
    setQuantidadeReposicao("");
    setModalReposicao(true);
  }

  async function salvarReposicao() {
    if (!produtoReposicao) return;

    const qtd = Number(quantidadeReposicao);
    if (!qtd || qtd <= 0) {
      alert("Informe uma quantidade válida.");
      return;
    }

    const estoqueAnterior = Number(produtoReposicao.estoque || 0);
    const estoqueAtual = estoqueAnterior + qtd;

    setSalvandoReposicao(true);

    const { error } = await supabase
      .from("produtos")
      .update({ estoque: estoqueAtual })
      .eq("codigo", produtoReposicao.codigo);

    setSalvandoReposicao(false);

    if (error) {
      console.error("Erro ao repor estoque:", error);
      alert("Erro ao repor estoque: " + error.message);
      return;
    }

    setModalReposicao(false);
    setProdutoReposicao(null);
    setQuantidadeReposicao("");
    await carregarProdutos();
    alert("Estoque atualizado");
  }

  function badgeEstoque(estoque: number) {
    if (estoque <= 0) return "text-red-400";
    if (estoque <= 3) return "text-yellow-400";
    return "text-green-400";
  }

  if (carregando) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Carregando estoque...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white p-5">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/dashboard")}>←</button>
          <h1 className="text-xl">Estoque</h1>
        </div>

        <button
          onClick={carregarProdutos}
          className="text-zinc-400 hover:text-white"
        >
          ↻
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <ResumoCard titulo="Itens visíveis" valor={String(totalItens)} />
        <ResumoCard titulo="Ativos" valor={String(totalAtivos)} />
        <ResumoCard titulo="Inativos" valor={String(totalInativos)} />
        <ResumoCard titulo="Estoque baixo" valor={String(totalEstoqueBaixo)} />
      </div>

      <div className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <input
            placeholder="Buscar por nome, código ou categoria"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
          />

          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
          >
            {categorias.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "todas" ? "Todas as categorias" : cat}
              </option>
            ))}
          </select>

          <select
            value={statusFiltro}
            onChange={(e) => setStatusFiltro(e.target.value as FiltroStatus)}
            className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
          >
            <option value="todos">Todos</option>
            <option value="ativos">Só ativos</option>
            <option value="inativos">Só inativos</option>
            <option value="baixo">Estoque baixo</option>
          </select>

          <input
            type="number"
            placeholder="Valor mínimo"
            value={valorMin}
            onChange={(e) => setValorMin(e.target.value)}
            className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
          />

          <input
            type="number"
            placeholder="Valor máximo"
            value={valorMax}
            onChange={(e) => setValorMax(e.target.value)}
            className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
          />
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {produtosFiltrados.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-500">
            Nenhum item encontrado.
          </div>
        ) : (
          produtosFiltrados.map((p) => {
            const valorVenda =
              typeof p.venda === "number"
                ? p.venda
                : typeof p.preco === "number"
                  ? p.preco
                  : 0;

            const estoque = Number(p.estoque || 0);
            const ativo = p.ativo !== false;

            return (
              <div
                key={p.codigo}
                className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-semibold">{p.nome}</p>

                      <span
                        className={`rounded-full border px-2 py-1 text-xs ${
                          ativo
                            ? "border-green-800 bg-green-950/30 text-green-300"
                            : "border-red-800 bg-red-950/30 text-red-300"
                        }`}
                      >
                        {ativo ? "Ativo" : "Inativo"}
                      </span>

                      {estoque <= 3 && (
                        <span className="rounded-full border border-yellow-800 bg-yellow-950/30 px-2 py-1 text-xs text-yellow-300">
                          Estoque baixo
                        </span>
                      )}
                    </div>

                    <div className="mt-2 grid gap-2 text-sm text-zinc-400 md:grid-cols-2 xl:grid-cols-4">
                      <p>Código: {p.codigo}</p>
                      <p>Categoria: {p.categoria || "Sem categoria"}</p>
                      <p>Custo: R$ {Number(p.custo || 0).toFixed(2)}</p>
                      <p>Venda: R$ {valorVenda.toFixed(2)}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-3 xl:items-end">
                    <div className="text-right">
                      <p className="text-sm text-zinc-500">Estoque atual</p>
                      <p className={`text-2xl font-bold ${badgeEstoque(estoque)}`}>
                        {estoque}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {canRepor && (
                        <button
                          onClick={() => abrirReposicao(p)}
                          className="rounded-xl bg-purple-600 px-4 py-2 text-sm hover:bg-purple-500"
                        >
                          Repor estoque
                        </button>
                      )}

                      <button
                        onClick={() => router.push("/produtos")}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-sm hover:bg-blue-500"
                      >
                        Editar produto
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {modalReposicao && produtoReposicao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-950 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Repor estoque</h2>

            <div className="rounded-xl bg-zinc-900 p-4">
              <p className="font-medium">{produtoReposicao.nome}</p>
              <p className="text-sm text-zinc-400">
                Código: {produtoReposicao.codigo}
              </p>
              <p className="text-sm text-zinc-400">
                Estoque atual: {Number(produtoReposicao.estoque || 0)}
              </p>
            </div>

            <input
              type="number"
              min="1"
              placeholder="Quantidade a repor"
              value={quantidadeReposicao}
              onChange={(e) => setQuantidadeReposicao(e.target.value)}
              className="w-full rounded-xl bg-zinc-900 p-3 outline-none"
            />

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setModalReposicao(false)}
                className="rounded-xl bg-zinc-800 p-3 hover:bg-zinc-700"
              >
                Cancelar
              </button>

              <button
                onClick={salvarReposicao}
                disabled={salvandoReposicao}
                className="rounded-xl bg-purple-600 p-3 hover:bg-purple-500 disabled:opacity-50"
              >
                {salvandoReposicao ? "Salvando..." : "Salvar reposição"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ResumoCard({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
      <p className="text-sm text-zinc-400">{titulo}</p>
      <p className="mt-1 text-2xl font-bold text-white">{valor}</p>
    </div>
  );
}