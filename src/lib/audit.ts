import { supabase } from "./supabase";

type AuditInput = {
  acao: string;
  detalhes: string;
  usuario_id?: string | null;
  usuario_nome?: string | null;
  referencia_tabela?: string | null;
  referencia_id?: string | null;
};

export async function registrarAuditoria({
  acao,
  detalhes,
  usuario_id,
  usuario_nome,
  referencia_tabela,
  referencia_id,
}: AuditInput) {
  const { error } = await supabase.from("auditoria").insert({
    acao,
    detalhes,
    usuario_id: usuario_id || null,
    usuario_nome: usuario_nome || "Sistema",
    referencia_tabela: referencia_tabela || null,
    referencia_id: referencia_id || null,
  });

  if (error) {
    console.error("Erro ao registrar auditoria:", error);
  }
}