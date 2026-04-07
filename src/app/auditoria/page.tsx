"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type SessionData = {
  nome: string;
  role: Role;
};

type AuditEntry = {
  id: string;
  acao: string;
  detalhes: string;
  usuario_nome?: string | null;
  referencia_tabela?: string | null;
  referencia_id?: string | null;
  created_at: string;
};

export default function AuditoriaPage() {
  const router = useRouter();

  const [session, setSession] = useState<SessionData | null>(null);
  const [auditoria, setAuditoria] = useState<AuditEntry[]>([]);
  const [busca, setBusca] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const raw = localStorage.getItem("mhn_session");

    if (!raw) return router.push("/");

    try {
  const parsed = JSON.parse(raw) as SessionData;
  setSession(parsed);

  if (parsed.role !== "dev" && parsed.role !== "admin") {
    router.push("/dashboard");
    return;
  }

  carregar();
} catch {
  localStorage.removeItem("mhn_session");
  router.push("/");
}

    carregar();
  }, []);

  async function carregar() {
  setLoading(true);

  const { data, error } = await supabase
    .from("auditoria")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erro ao carregar auditoria:", error);
    alert("Erro ao carregar auditoria: " + error.message);
    setAuditoria([]);
    setLoading(false);
    return;
  }

  setAuditoria(data || []);
  setLoading(false);
}

  const lista = useMemo(() => {
    const t = busca.toLowerCase();

    return auditoria.filter((a) => {
      return (
        a.acao.toLowerCase().includes(t) ||
        (a.usuario_nome || "").toLowerCase().includes(t) ||
        a.detalhes.toLowerCase().includes(t)
      );
    });
  }, [auditoria, busca]);

  function getCor(tipo: string) {
    if (tipo.includes("VENDA")) return "bg-green-500/20 text-green-400";
    if (tipo.includes("ESTOQUE")) return "bg-blue-500/20 text-blue-400";
    if (tipo.includes("CONTA")) return "bg-yellow-500/20 text-yellow-400";
    if (tipo.includes("COMPRA")) return "bg-purple-500/20 text-purple-400";
    return "bg-zinc-700 text-zinc-300";
  }

  return (
    <main className="min-h-screen bg-black text-white p-6">
      {/* HEADER */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/dashboard")}>←</button>
          <h1 className="text-xl font-semibold">Auditoria do sistema</h1>
        </div>

        <button onClick={carregar}>↻</button>
      </div>

      {/* BUSCA */}
      <input
        placeholder="Buscar qualquer coisa..."
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        className="mt-4 w-full rounded-xl bg-zinc-900 p-3 outline-none"
      />

      {/* INFO */}
      <div className="mt-3 text-sm text-zinc-500">
        {lista.length} registros • {session?.nome}
      </div>

      {/* LISTA */}
      <div className="mt-4 space-y-3">
        {loading ? (
          <div className="text-zinc-500">Carregando...</div>
        ) : lista.length === 0 ? (
          <div className="text-zinc-500">Nada encontrado</div>
        ) : (
          lista.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
            >
              {/* TOP */}
              <div className="flex justify-between items-center">
                <span
                  className={`px-3 py-1 rounded-full text-xs ${getCor(
                    item.acao
                  )}`}
                >
                  {item.acao}
                </span>

                <span className="text-xs text-zinc-500">
                  {new Date(item.created_at).toLocaleString("pt-BR")}
                </span>
              </div>

              {/* USER */}
              <p className="mt-3 text-sm text-zinc-400">Usuário</p>
              <p className="font-medium">
                {item.usuario_nome || "Sistema"}
              </p>

              {/* DETALHES */}
              <div className="mt-3 bg-zinc-900 rounded-xl p-3 text-sm whitespace-pre-wrap">
                {item.detalhes}
              </div>

              {/* META */}
              {(item.referencia_tabela || item.referencia_id) && (
                <div className="mt-3 text-xs text-zinc-500 flex gap-4 flex-wrap">
                  {item.referencia_tabela && (
                    <span>📦 {item.referencia_tabela}</span>
                  )}
                  {item.referencia_id && (
                    <span>🆔 {item.referencia_id}</span>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </main>
  );
}