"use client";

import { registrarAuditoria } from "../../lib/audit";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
  userId?: string;
};

type Produto = {
  id?: string;
  codigo: string;
  nome: string;
  custo: number;
  venda: number;
  categoria: string;
  estoque: number;
  ativo: boolean;
};

const STORAGE_SESSION = "mhn_session";

type EditandoInline = {
  codigoOriginal: string;
  codigo: string;
  nome: string;
  custo: string;
  venda: string;
  categoria: string;
  estoque: string;
};

function montarDetalhesAlteracaoProduto(
  antes: Produto | null,
  depois: {
    codigo: string;
    nome: string;
    custo: number;
    venda: number;
    categoria: string;
    estoque: number;
    ativo?: boolean;
  }
) {
  const linhas: string[] = [];

  linhas.push(`Produto: ${depois.nome}`);
  linhas.push(`Código: ${depois.codigo}`);

  if (!antes) {
    linhas.push("Tipo: CRIADO");
    linhas.push(`Custo: R$ ${depois.custo.toFixed(2)}`);
    linhas.push(`Venda: R$ ${depois.venda.toFixed(2)}`);
    linhas.push(`Categoria: ${depois.categoria || "Sem categoria"}`);
    linhas.push(`Estoque: ${depois.estoque}`);
    linhas.push(`Ativo: ${depois.ativo ? "Sim" : "Não"}`);
    return linhas.join("\n");
  }

  linhas.push("Tipo: EDITADO");

  if (antes.codigo !== depois.codigo) {
    linhas.push(`Código antigo: ${antes.codigo}`);
    linhas.push(`Código novo: ${depois.codigo}`);
  }

  if (antes.nome !== depois.nome) {
    linhas.push(`Nome antigo: ${antes.nome}`);
    linhas.push(`Nome novo: ${depois.nome}`);
  }

  if (Number(antes.custo || 0) !== Number(depois.custo || 0)) {
    linhas.push(`Custo antigo: R$ ${Number(antes.custo || 0).toFixed(2)}`);
    linhas.push(`Custo novo: R$ ${Number(depois.custo || 0).toFixed(2)}`);
  }

  if (Number(antes.venda || 0) !== Number(depois.venda || 0)) {
    linhas.push(`Venda antiga: R$ ${Number(antes.venda || 0).toFixed(2)}`);
    linhas.push(`Venda nova: R$ ${Number(depois.venda || 0).toFixed(2)}`);
  }

  if ((antes.categoria || "") !== (depois.categoria || "")) {
    linhas.push(`Categoria antiga: ${antes.categoria || "Sem categoria"}`);
    linhas.push(`Categoria nova: ${depois.categoria || "Sem categoria"}`);
  }

  if (Number(antes.estoque || 0) !== Number(depois.estoque || 0)) {
    linhas.push(`Estoque antigo: ${Number(antes.estoque || 0)}`);
    linhas.push(`Estoque novo: ${Number(depois.estoque || 0)}`);
  }

  if (typeof depois.ativo === "boolean" && antes.ativo !== depois.ativo) {
    linhas.push(`Ativo antigo: ${antes.ativo ? "Sim" : "Não"}`);
    linhas.push(`Ativo novo: ${depois.ativo ? "Sim" : "Não"}`);
  }

  return linhas.join("\n");
}

export default function ProdutosPage() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [codigo, setCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [custo, setCusto] = useState("");
  const [venda, setVenda] = useState("");
  const [categoria, setCategoria] = useState("");
  const [estoque, setEstoque] = useState("");

  const [editando, setEditando] = useState<string | null>(null);
  const [editandoInline, setEditandoInline] = useState<EditandoInline | null>(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const sess = localStorage.getItem(STORAGE_SESSION);
    if (sess) setSession(JSON.parse(sess));
    carregarProdutos();
  }, []);

  const isAdmin = session?.role === "admin" || session?.role === "dev";

  async function carregarProdutos() {
    setCarregando(true);

    const { data, error } = await supabase
      .from("produtos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar produtos:", error);
      alert("Erro ao carregar produtos: " + error.message);
      setProdutos([]);
      setCarregando(false);
      return;
    }

    setProdutos((data || []) as Produto[]);
    setCarregando(false);
  }

  async function salvarProduto() {
    if (!nome.trim() || !codigo.trim()) {
      alert("Preenche código e nome");
      return;
    }

    setSalvando(true);

    const payload = {
      codigo: codigo.trim(),
      nome: nome.trim(),
      custo: Number(custo || 0),
      venda: Number(venda || 0),
      categoria: categoria.trim(),
      estoque: Number(estoque || 0),
      ativo: editando
        ? produtos.find((x) => x.codigo === editando)?.ativo ?? true
        : true,
    };

const usuarioLogado = session?.nome || "Sistema";
const usuarioId = session?.userId || null;
const produtoAntes = editando
  ? produtos.find((x) => x.codigo === editando) || null
  : null;

await registrarAuditoria({
  acao: "PRODUTO_EDITADO",
  detalhes: montarDetalhesAlteracaoProduto(produtoAntes, {
    ...payload,
    ativo: produtoAntes?.ativo ?? true,
  }),
  usuario_id: usuarioId,
  usuario_nome: usuarioLogado,
  referencia_tabela: "produtos",
  referencia_id: produtoAntes?.id ? String(produtoAntes.id) : null,
});

    if (editando) {
      const { error } = await supabase
        .from("produtos")
        .update(payload)
        .eq("codigo", editando);

      if (error) {
        alert("Erro ao editar produto: " + error.message);
        setSalvando(false);
        return;
      }
    } else {
      const { data: existente, error: erroBusca } = await supabase
        .from("produtos")
        .select("codigo")
        .eq("codigo", payload.codigo)
        .maybeSingle();

      if (erroBusca) {
        alert("Erro ao validar produto existente: " + erroBusca.message);
        setSalvando(false);
        return;
      }

      if (existente) {
        alert("Já existe um produto com esse código");
        setSalvando(false);
        return;
      }

      const { data: produtoCriado, error } = await supabase
  .from("produtos")
  .insert(payload)
  .select("id")
  .single();

await registrarAuditoria({
  acao: "PRODUTO_CRIADO",
  detalhes: montarDetalhesAlteracaoProduto(null, {
    ...payload,
    ativo: payload.ativo,
  }),
  usuario_id: usuarioId,
  usuario_nome: usuarioLogado,
  referencia_tabela: "produtos",
  referencia_id: produtoCriado?.id ? String(produtoCriado.id) : null,
});

      if (error) {
        alert("Erro ao criar produto: " + error.message);
        setSalvando(false);
        return;
      }
    }

    limpar();
    await carregarProdutos();
    setSalvando(false);
  }


  
  function editarProdutoNoTopo(p: Produto) {
    setCodigo(p.codigo);
    setNome(p.nome);
    setCusto(String(p.custo));
    setVenda(String(p.venda));
    setCategoria(p.categoria);
    setEstoque(String(p.estoque));
    setEditando(p.codigo);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function iniciarEdicaoInline(p: Produto) {
    setEditandoInline({
      codigoOriginal: p.codigo,
      codigo: p.codigo,
      nome: p.nome,
      custo: String(p.custo ?? 0),
      venda: String(p.venda ?? 0),
      categoria: p.categoria ?? "",
      estoque: String(p.estoque ?? 0),
    });
  }

  function cancelarEdicaoInline() {
    setEditandoInline(null);
  }

  async function salvarEdicaoInline() {
    if (!editandoInline) return;

    if (!editandoInline.codigo.trim() || !editandoInline.nome.trim()) {
      alert("Preenche código e nome");
      return;
    }

const usuarioLogado = session?.nome || "Sistema";
const usuarioId = session?.userId || null;

const produtoAntes =
  produtos.find((p) => p.codigo === editandoInline.codigoOriginal) || null;

    const payload = {
      codigo: editandoInline.codigo.trim(),
      nome: editandoInline.nome.trim(),
      custo: Number(editandoInline.custo || 0),
      venda: Number(editandoInline.venda || 0),
      categoria: editandoInline.categoria.trim(),
      estoque: Number(editandoInline.estoque || 0),
    };

    if (payload.codigo !== editandoInline.codigoOriginal) {
      const { data: existente, error: erroBusca } = await supabase
        .from("produtos")
        .select("codigo")
        .eq("codigo", payload.codigo)
        .maybeSingle();

      if (erroBusca) {
        alert("Erro ao validar código: " + erroBusca.message);
        return;
      }

      if (existente) {
        alert("Já existe um produto com esse código");
        return;
      }
    }

    const { error } = await supabase
      .from("produtos")
      .update(payload)
      .eq("codigo", editandoInline.codigoOriginal);

    if (error) {
      alert("Erro ao editar produto: " + error.message);
      return;
    }

    setEditandoInline(null);
    await carregarProdutos();
  }

  async function excluirProduto(codigoExcluir: string) {
    if (!isAdmin) return;

    if (!confirm("Excluir produto?")) return;

    const { error } = await supabase
      .from("produtos")
      .delete()
      .eq("codigo", codigoExcluir);

    if (error) {
      alert("Erro ao excluir produto: " + error.message);
      return;
    }

    await carregarProdutos();
  }
 
  
  async function toggleAtivo(codigoToggle: string) {
    const produto = produtos.find((p) => p.codigo === codigoToggle);
    if (!produto) return;

    const { error } = await supabase
      .from("produtos")
      .update({ ativo: !produto.ativo })
      .eq("codigo", codigoToggle);

    if (error) {
      alert("Erro ao alterar status: " + error.message);
      return;
    }

    await carregarProdutos();
  }


  
  function limpar() {
    setCodigo("");
    setNome("");
    setCusto("");
    setVenda("");
    setCategoria("");
    setEstoque("");
    setEditando(null);
  }

  const categorias = useMemo(
    () => [...new Set(produtos.map((p) => p.categoria).filter(Boolean))],
    [produtos]
  );

  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return produtos;

    return produtos.filter((p) =>
      [p.codigo, p.nome, p.categoria]
        .join(" ")
        .toLowerCase()
        .includes(termo)
    );
  }, [produtos, busca]);


  const totais = useMemo(() => {
    const ativos = produtos.filter((p) => p.ativo);
    const inativos = produtos.filter((p) => !p.ativo);
    const semCusto = produtos.filter((p) => Number(p.custo || 0) <= 0);
    return {
      total: produtos.length,
      ativos: ativos.length,
      inativos: inativos.length,
      semCusto: semCusto.length,
    };
  }, [produtos]);

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-6 lg:px-8">
        <header className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-950 to-zinc-900 p-5 shadow-2xl shadow-black/30">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <button
                onClick={() => router.push("/dashboard")}
                className="mt-1 flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900/70 text-lg text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
              >
                ←
              </button>

              <div>
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  Cadastro
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
                  Produtos
                </h1>
                <p className="mt-2 text-sm text-zinc-400">
                  Cadastre, pesquise, edite e organize os produtos sem perder o
                  contexto da página.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <TopInfoCard label="Total" value={String(totais.total)} />
              <TopInfoCard label="Ativos" value={String(totais.ativos)} />
              <TopInfoCard label="Inativos" value={String(totais.inativos)} />
              <TopInfoCard label="Sem custo" value={String(totais.semCusto)} />
            </div>
          </div>
        </header>

        <section className="mt-6 rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Formulário
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                {editando ? "Editar produto pelo formulário" : "Novo produto"}
              </h2>
            </div>

            <div className="w-full lg:max-w-md">
              <input
                placeholder="Pesquisar por nome, código ou categoria"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm outline-none placeholder:text-zinc-500"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              placeholder="Código"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="input"
            />
            <input
              placeholder="Nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="input"
            />

            <input
              placeholder="Custo"
              type="number"
              value={custo}
              onChange={(e) => setCusto(e.target.value)}
              className="input"
            />
            <input
              placeholder="Venda"
              type="number"
              value={venda}
              onChange={(e) => setVenda(e.target.value)}
              className="input"
            />

            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="input"
            >
              <option value="">Categoria</option>
              {categorias.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>

            <input
              placeholder="Estoque"
              type="number"
              value={estoque}
              onChange={(e) => setEstoque(e.target.value)}
              className="input"
            />
          </div>

          <div className="mt-4">
            <input
              placeholder="Ou digite nova categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="input w-full"
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={salvarProduto}
              disabled={salvando}
              className="rounded-2xl bg-red-600 px-5 py-3 font-semibold transition hover:bg-red-500 disabled:opacity-50"
            >
              {salvando ? "Salvando..." : editando ? "Salvar edição" : "Salvar"}
            </button>

            {editando && (
              <button
                onClick={limpar}
                className="rounded-2xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-zinc-300 transition hover:bg-zinc-800"
              >
                Cancelar
              </button>
            )}
          </div>
        </section>

        <section className="mt-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Lista
              </p>
              <h2 className="mt-1 text-lg font-semibold">Produtos cadastrados</h2>
            </div>

            <div className="text-sm text-zinc-500">
              {carregando
                ? "Carregando..."
                : `${produtosFiltrados.length} item(ns) encontrado(s)`}
            </div>
          </div>

          <div className="space-y-4">
            {carregando ? (
              <EmptyState texto="Carregando produtos..." />
            ) : produtosFiltrados.length === 0 ? (
              <EmptyState texto="Nenhum produto encontrado." />
            ) : (
              produtosFiltrados.map((p) => {
                const emEdicao = editandoInline?.codigoOriginal === p.codigo;

                return (
                  <div
                    key={p.codigo}
                    className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl shadow-black/20"
                  >
                    {emEdicao ? (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            texto="Editando inline"
                            variant="info"
                          />
                          <StatusBadge
                            texto={p.ativo ? "Ativo" : "Inativo"}
                            variant={p.ativo ? "success" : "danger"}
                          />
                        </div>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                          <InlineField
                            label="Código"
                            value={editandoInline.codigo}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, codigo: v } : prev
                              )
                            }
                          />
                          <InlineField
                            label="Nome"
                            value={editandoInline.nome}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, nome: v } : prev
                              )
                            }
                          />
                          <InlineField
                            label="Categoria"
                            value={editandoInline.categoria}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, categoria: v } : prev
                              )
                            }
                          />
                          <InlineField
                            label="Custo"
                            type="number"
                            value={editandoInline.custo}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, custo: v } : prev
                              )
                            }
                          />
                          <InlineField
                            label="Venda"
                            type="number"
                            value={editandoInline.venda}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, venda: v } : prev
                              )
                            }
                          />
                          <InlineField
                            label="Estoque"
                            type="number"
                            value={editandoInline.estoque}
                            onChange={(v) =>
                              setEditandoInline((prev) =>
                                prev ? { ...prev, estoque: v } : prev
                              )
                            }
                          />
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <button
                            onClick={salvarEdicaoInline}
                            className="rounded-2xl bg-blue-600 px-4 py-2 font-medium transition hover:bg-blue-500"
                          >
                            Salvar item
                          </button>
                          <button
                            onClick={cancelarEdicaoInline}
                            className="rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-zinc-300 transition hover:bg-zinc-800"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xl font-semibold text-white">
                              {p.nome}
                            </p>

                            <StatusBadge
                              texto={p.ativo ? "Ativo" : "Inativo"}
                              variant={p.ativo ? "success" : "danger"}
                            />

                            {Number(p.custo || 0) <= 0 && (
                              <StatusBadge texto="Sem custo" variant="warning" />
                            )}

                            {Number(p.estoque || 0) <= 0 && (
                              <StatusBadge texto="Sem estoque" variant="danger" />
                            )}
                          </div>

                          <div className="mt-3 grid gap-2 text-sm text-zinc-400 md:grid-cols-2 xl:grid-cols-4">
                            <p>
                              <span className="text-zinc-500">Código:</span> {p.codigo}
                            </p>
                            <p>
                              <span className="text-zinc-500">Categoria:</span>{" "}
                              {p.categoria || "Sem categoria"}
                            </p>
                            <p>
                              <span className="text-zinc-500">Custo:</span>{" "}
                              R$ {Number(p.custo || 0).toFixed(2)}
                            </p>
                            <p>
                              <span className="text-zinc-500">Venda:</span>{" "}
                              R$ {Number(p.venda || 0).toFixed(2)}
                            </p>
                            <p>
                              <span className="text-zinc-500">Estoque:</span>{" "}
                              {Number(p.estoque || 0)}
                            </p>
                          </div>
                        </div>

                        <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 xl:w-80">
                          <div className="space-y-2">
                            <LinhaResumo label="Venda" valor={`R$ ${Number(p.venda || 0).toFixed(2)}`} />
                            <LinhaResumo label="Custo" valor={`R$ ${Number(p.custo || 0).toFixed(2)}`} />
                            <LinhaResumo label="Estoque" valor={String(Number(p.estoque || 0))} />
                          </div>

                          <div className="mt-4 flex flex-wrap gap-2">
                            <button
                              onClick={() => iniciarEdicaoInline(p)}
                              className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-medium transition hover:bg-blue-500"
                            >
                              Editar item
                            </button>

                            <button
                              onClick={() => editarProdutoNoTopo(p)}
                              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
                            >
                              Editar no topo
                            </button>

                            <button
                              onClick={() => toggleAtivo(p.codigo)}
                              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                                p.ativo
                                  ? "bg-yellow-600 hover:bg-yellow-500"
                                  : "bg-emerald-600 hover:bg-emerald-500"
                              }`}
                            >
                              {p.ativo ? "Off" : "On"}
                            </button>

                            {isAdmin && (
                              <button
                                onClick={() => excluirProduto(p.codigo)}
                                className="rounded-xl bg-red-600 px-3 py-2 text-sm font-medium transition hover:bg-red-500"
                              >
                                Excluir
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <style jsx>{`
        .input {
          background: #18181b;
          border: 1px solid #27272a;
          padding: 14px 16px;
          border-radius: 16px;
          outline: none;
          width: 100%;
          color: white;
        }

        .input:focus {
          border-color: #52525b;
        }
      `}</style>
    </main>
  );
}

function TopInfoCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-right">
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-white">{value}</p>
    </div>
  );
}

function InlineField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm text-zinc-400">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm outline-none"
      />
    </div>
  );
}

function LinhaResumo({
  label,
  valor,
}: {
  label: string;
  valor: string;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-zinc-500">{label}</span>
      <span className="font-medium text-white">{valor}</span>
    </div>
  );
}

function StatusBadge({
  texto,
  variant,
}: {
  texto: string;
  variant: "success" | "danger" | "warning" | "info";
}) {
  const styles =
    variant === "success"
      ? "border-green-500/20 bg-green-500/10 text-green-300"
      : variant === "danger"
      ? "border-red-500/20 bg-red-500/10 text-red-300"
      : variant === "warning"
      ? "border-yellow-500/20 bg-yellow-500/10 text-yellow-300"
      : "border-blue-500/20 bg-blue-500/10 text-blue-300";

  return (
    <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${styles}`}>
      {texto}
    </span>
  );
}

function EmptyState({ texto }: { texto: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-5 text-sm text-zinc-500">
      {texto}
    </div>
  );
}