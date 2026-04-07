"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { formatarMoeda } from "../../lib/format";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
  loggedAt: string;
};

type Produto = {
  codigo: string;
  nome: string;
  preco?: number;
  venda?: number;
  custo?: number;
  categoria?: string;
  estoque?: number;
  ativo?: boolean;
};

type Conta = {
  id: string | number;
  tipo: "pagar" | "receber";
  nome: string;
  descricao?: string;
  valor: number;
  vencimento?: string;
  observacao?: string;
  status: "pendente" | "pago";
  pagoEm?: string;
  created_at?: string;
};

const STORAGE_SESSION = "mhn_session";

function parseDateOnly(value?: string): Date | null {
  if (!value) return null;

  const direct = new Date(value);
  if (!Number.isNaN(direct.getTime())) return direct;

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const [, yyyy, mm, dd] = match;
  const parsed = new Date(Number(yyyy), Number(mm) - 1, Number(dd), 12, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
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

export default function DashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<SessionData | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [contas, setContas] = useState<Conta[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_SESSION);

    if (!raw) {
      router.push("/");
      return;
    }

    try {
      const parsed = JSON.parse(raw) as SessionData;
      setSession(parsed);
    } catch {
      localStorage.removeItem(STORAGE_SESSION);
      router.push("/");
      return;
    }

    carregarDados();
  }, [router]);

  async function carregarDados() {
    try {
      const [contasRes, produtosRes] = await Promise.all([
        supabase.from("contas").select("*").order("created_at", { ascending: false }),
        supabase.from("produtos").select("*"),
      ]);

      if (contasRes.error) {
        console.error("Erro ao carregar contas:", contasRes.error);
        setContas([]);
      } else {
        const contasFormatadas: Conta[] = (contasRes.data || []).map((c: any) => ({
          id: c.id,
          tipo: c.tipo ?? "receber",
          nome: c.nome ?? "",
          descricao: c.descricao ?? "",
          valor: Number(c.valor || 0),
          vencimento: c.vencimento ?? undefined,
          observacao: c.observacao ?? "",
          status: c.status ?? "pendente",
          pagoEm: c.pago_em ?? c.pagoEm ?? undefined,
          created_at: c.created_at ?? undefined,
        }));
        setContas(contasFormatadas);
      }

      if (produtosRes.error) {
        console.error("Erro ao carregar produtos:", produtosRes.error);
        setProdutos([]);
      } else {
        const produtosFormatados: Produto[] = (produtosRes.data || []).map((p: any) => ({
          codigo: p.codigo ?? "",
          nome: p.nome ?? "",
          preco: p.preco != null ? Number(p.preco) : undefined,
          venda: p.venda != null ? Number(p.venda) : undefined,
          custo: p.custo != null ? Number(p.custo) : undefined,
          categoria: p.categoria ?? "",
          estoque: p.estoque != null ? Number(p.estoque) : undefined,
          ativo: p.ativo ?? true,
        }));
        setProdutos(produtosFormatados);
      }
    } finally {
      setLoaded(true);
    }
  }

  function logout() {
    localStorage.removeItem(STORAGE_SESSION);
    router.push("/");
  }

  const isPrivileged = useMemo(
    () => session?.role === "dev" || session?.role === "admin",
    [session]
  );

  const isCaixa = useMemo(() => session?.role === "caixa", [session]);

  const canViewAdminArea = useMemo(
    () => session?.role === "dev" || session?.role === "admin",
    [session]
  );

  const nomeNormalizado = useMemo(
    () => (session?.nome || "").trim().toLowerCase(),
    [session]
  );

  const esconderFinanceiro = useMemo(() => {
  return session?.role === "vendedor";
}, [session]);

  const podeVerAvisosFinanceiros = useMemo(() => {
  return session?.role === "dev" || session?.role === "admin" || session?.role === "caixa";
}, [session]);

  const accentClass = isPrivileged
    ? {
        border: "border-red-900/30",
        borderSoft: "border-red-900/20",
        borderHover: "hover:border-red-700/40",
        icon: "bg-red-950/40 text-red-300",
        badge: "border-red-900/40 bg-red-950/30 text-red-300",
        button:
          "border-red-900/40 bg-red-950/20 text-red-200 hover:bg-red-900/30",
        glow: "shadow-[0_0_30px_rgba(255,0,0,0.08)]",
        alert: "border-red-900/30 bg-red-950/20 text-red-200",
      }
    : {
        border: "border-sky-900/30",
        borderSoft: "border-sky-900/20",
        borderHover: "hover:border-sky-700/40",
        icon: "bg-sky-950/40 text-sky-300",
        badge: "border-sky-900/40 bg-sky-950/30 text-sky-300",
        button:
          "border-sky-900/40 bg-sky-950/20 text-sky-200 hover:bg-sky-900/30",
        glow: "shadow-[0_0_30px_rgba(0,140,255,0.08)]",
        alert: "border-sky-900/30 bg-sky-950/20 text-sky-200",
      };

  const contasPagarPendentes = useMemo(
    () => contas.filter((c) => c.tipo === "pagar" && c.status === "pendente"),
    [contas]
  );

  const contasReceberPendentes = useMemo(
    () => contas.filter((c) => c.tipo === "receber" && c.status === "pendente"),
    [contas]
  );

  const estoqueBaixo = useMemo(
    () =>
      produtos.filter(
        (p) => p.ativo !== false && typeof p.estoque === "number" && p.estoque <= 3
      ),
    [produtos]
  );

  const produtosSemCusto = useMemo(
    () =>
      produtos.filter(
        (p) => p.ativo !== false && (!p.custo || Number(p.custo) <= 0)
      ),
    [produtos]
  );

  const totalDespesasPendentes = contasPagarPendentes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const totalReceberPendentes = contasReceberPendentes.reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0
  );

  const hoje = startOfDay(new Date());
  const limiteVencimento = addDays(hoje, 3);

  const boletosAtrasados = useMemo(() => {
    return contasPagarPendentes.filter((c) => {
      const data = parseDateOnly(c.vencimento);
      if (!data) return false;
      return startOfDay(data) < hoje;
    });
  }, [contasPagarPendentes, hoje]);

  const boletosPorVencer = useMemo(() => {
    return contasPagarPendentes.filter((c) => {
      const data = parseDateOnly(c.vencimento);
      if (!data) return false;

      const normalizada = startOfDay(data);
      return normalizada >= hoje && normalizada <= limiteVencimento;
    });
  }, [contasPagarPendentes, hoje, limiteVencimento]);

  const alertasFinanceiros = useMemo(() => {
  const items: Array<{ titulo: string; valor: string }> = [];

  if (!podeVerAvisosFinanceiros) return items;

  if (contasPagarPendentes.length > 0) {
    items.push({
      titulo: "Contas pendentes",
      valor: formatarMoeda(totalDespesasPendentes),
    });
  }

  if (contasReceberPendentes.length > 0) {
    items.push({
      titulo: "A receber",
      valor: formatarMoeda(totalReceberPendentes),
    });
  }

  return items;
}, [
  podeVerAvisosFinanceiros,
  contasPagarPendentes.length,
  contasReceberPendentes.length,
  totalDespesasPendentes,
  totalReceberPendentes,
]);

const alertasOperacionais = useMemo(() => {
  const items: Array<{ titulo: string; valor: string }> = [];

  if (estoqueBaixo.length > 0) {
    items.push({
      titulo: "Estoque baixo",
      valor: `${estoqueBaixo.length} item(ns)`,
    });
  }

  if (produtosSemCusto.length > 0) {
    items.push({
      titulo: "Produtos sem custo",
      valor: `${produtosSemCusto.length} item(ns)`,
    });
  }

  return items;
}, [estoqueBaixo.length, produtosSemCusto.length]);

const alertas = [...alertasFinanceiros, ...alertasOperacionais].slice(0, 3);

  const avisosTopo = useMemo(() => {
    if (!podeVerAvisosFinanceiros) return [];

    const avisos: Array<{
      texto: string;
      className: string;
    }> = [];

    if (boletosAtrasados.length > 0) {
      avisos.push({
        texto: `${boletosAtrasados.length} boleto(s) em atraso`,
        className: "border-red-900/40 bg-red-950/30 text-red-300",
      });
    }

    if (boletosPorVencer.length > 0) {
      avisos.push({
        texto: `${boletosPorVencer.length} boleto(s) por vencer`,
        className: "border-yellow-900/40 bg-yellow-950/30 text-yellow-300",
      });
    }

    if (produtosSemCusto.length > 0) {
      avisos.push({
        texto: `${produtosSemCusto.length} produto(s) sem custo`,
        className: "border-orange-900/40 bg-orange-950/30 text-orange-300",
      });
    }

    return avisos.slice(0, 4);
  }, [podeVerAvisosFinanceiros, boletosAtrasados.length, boletosPorVencer.length, produtosSemCusto.length]);

  function go(path: string) {
    router.push(path);
  }

  if (!loaded || !session) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center">
        <p className="text-zinc-400">Carregando...</p>
      </main>
    );
  }
const saudacao = (() => {
  const nome = (session?.nome || "").toLowerCase();

  const feminino = ["bianca"];
  const masculino = ["leonidas", "leônidas", "marcos", "henrique", "norberto", "hiago"];

  if (feminino.includes(nome)) return "Bem-vinda";
  if (masculino.includes(nome)) return "Bem-vindo";

  return "Bem-vindo";
})();
  return (
    <main className="min-h-screen bg-black text-white px-4 pt-4 pb-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="text-zinc-400 text-sm">Sistema carregado</div>

          <button
            onClick={logout}
            className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${accentClass.button}`}
          >
            Sair
          </button>
        </div>

        <div className="mb-5 flex flex-col items-center">
          <img
            src={session.role === "dev" ? "/logo-dev.png" : "/logo.png"}
            alt="Logo MHN"
            className="h-[95px] sm:h-[110px] md:h-[130px] w-auto mx-auto"
          />

          <p className="mt-2 text-zinc-500 text-center text-[10px] sm:text-xs tracking-[0.25em] uppercase">
            Sistema de vendas e controle financeiro
          </p>
        </div>

        <section
          className={`rounded-3xl border bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 p-5 ${accentClass.glow} ${accentClass.border}`}
        >
          <h1 className="text-2xl sm:text-3xl font-bold">
  {saudacao}, {session.nome}
</h1>

          <p className="mt-2 text-sm text-zinc-400">Painel principal do sistema</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className={`rounded-full border px-3 py-1 text-sm ${accentClass.badge}`}>
              Sessão ativa
            </span>

            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-sm text-zinc-300">
              Sistema online
            </span>

            {avisosTopo.map((aviso) => (
              <span
                key={aviso.texto}
                className={`rounded-full border px-3 py-1 text-sm ${aviso.className}`}
              >
                {aviso.texto}
              </span>
            ))}
          </div>
        </section>

        {alertas.length > 0 && (
          <section className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {alertas.map((alerta) => (
              <div
                key={alerta.titulo}
                className={`rounded-2xl border p-4 ${accentClass.alert}`}
              >
                <p className="text-sm text-zinc-300">{alerta.titulo}</p>
                <p className="mt-1 text-lg font-bold">{alerta.valor}</p>
              </div>
            ))}
          </section>
        )}

        <section className={`mt-5 rounded-3xl border bg-zinc-950 p-4 ${accentClass.borderSoft}`}>
          <div className="mb-4 flex items-start gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl text-lg ${accentClass.icon}`}
            >
              ⚡
            </div>

            <div>
              <h2 className="text-xl font-bold">Operações</h2>
              <p className="text-sm text-zinc-400">Ações rápidas do dia a dia</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <ActionCard
              icon="🛒"
              title="Nova venda"
              desc="Registrar vendas no PDV"
              onClick={() => go("/vendas")}
              accent={accentClass}
            />

            <ActionCard
              icon="📦"
              title="Estoque"
              desc="Controle de produtos e alertas"
              onClick={() => go("/estoque")}
              accent={accentClass}
            />

            {!esconderFinanceiro && (
              <ActionCard
                icon="💳"
                title="Financeiro"
                desc="Lançamentos, contas e recebimentos"
                onClick={() => go("/financeiro")}
                accent={accentClass}
              />
            )}

            <ActionCard
              icon="➕"
              title="Produtos"
              desc="Cadastrar e editar produtos"
              onClick={() => go("/produtos")}
              accent={accentClass}
            />

            {(isCaixa || isPrivileged) && (
              <ActionCard
                icon="🛍️"
                title="Compras"
                desc="Lançar compras feitas com dinheiro da loja"
                onClick={() => go("/compras")}
                accent={accentClass}
              />
            )}
          </div>
        </section>

        {canViewAdminArea && (
          <section className={`mt-5 rounded-3xl border bg-zinc-950 p-4 ${accentClass.borderSoft}`}>
            <div className="mb-4 flex items-start gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-2xl text-lg ${accentClass.icon}`}
              >
                🗂️
              </div>

              <div>
                <h2 className="text-xl font-bold">Administração</h2>
                <p className="text-sm text-zinc-400">
                  Área avançada de gestão
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ActionCard
                icon="📊"
                title="Resumo financeiro"
                desc="Indicadores, lucro e visão geral"
                onClick={() => go("/resumo-financeiro")}
                accent={accentClass}
                compact
              />

              <ActionCard
                icon="🧾"
                title="Auditoria"
                desc="Registro de alterações do sistema"
                onClick={() => go("/auditoria")}
                accent={accentClass}
                compact
              />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function ActionCard({
  icon,
  title,
  desc,
  onClick,
  accent,
  compact = false,
}: {
  icon: string;
  title: string;
  desc: string;
  onClick: () => void;
  accent: {
    borderHover: string;
    icon: string;
  };
  compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-3xl border border-zinc-800 bg-zinc-900 p-4 text-left transition ${accent.borderHover}`}
    >
      <div
        className={`mb-3 flex h-10 w-10 items-center justify-center rounded-2xl text-lg ${accent.icon}`}
      >
        {icon}
      </div>
      <h3 className={`${compact ? "text-lg" : "text-xl"} font-semibold`}>
        {title}
      </h3>
      <p className="mt-1 text-sm text-zinc-400">{desc}</p>
    </button>
  );
}