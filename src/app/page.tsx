"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/src/lib/supabase";

type Role = "dev" | "admin" | "caixa" | "vendedor";

type UserAccount = {
  id: string;
  nome: string;
  role: Role;
  pin: string | null;
};

const STORAGE_SESSION_KEY = "mhn_session";

const DEFAULT_USERS = [
  { nome: "Bianca", role: "caixa" },
  { nome: "Henrique", role: "caixa" },
  { nome: "Hiago", role: "vendedor" },
  { nome: "Norberto", role: "vendedor" },
  { nome: "Marcos", role: "admin" },
  { nome: "Leônidas", role: "dev" },
];

export default function LoginPage() {
  const router = useRouter();

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [selectedUserName, setSelectedUserName] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [overrideRole, setOverrideRole] = useState<Role | "">("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);

  async function seedUsers() {
    const { data } = await supabase.from("usuarios").select("*");
    if (data && data.length > 0) return;
    await supabase.from("usuarios").insert(DEFAULT_USERS);
  }

  async function carregarUsuarios() {
    setCarregandoUsuarios(true);

    const { data, error } = await supabase
      .from("usuarios")
      .select("*")
      .order("nome");

    setCarregandoUsuarios(false);

    if (error) {
      alert("Erro ao carregar usuários");
      return;
    }

    setUsers(data as UserAccount[]);
    setSelectedUserName(data?.[0]?.nome || "");
  }

  useEffect(() => {
    const session = localStorage.getItem(STORAGE_SESSION_KEY);
    if (session) {
      router.push("/dashboard");
      return;
    }

    (async () => {
      await seedUsers();
      await carregarUsuarios();
      setLoaded(true);
    })();
  }, [router]);

  const selectedUser = useMemo(
    () => users.find((u) => u.nome === selectedUserName) || null,
    [users, selectedUserName]
  );

  const firstAccess = selectedUser?.pin == null;
  const isLeonidas = selectedUser?.nome === "Leônidas";

  function createSession(user: UserAccount) {
    const roleFinal = overrideRole || user.role;

    localStorage.setItem(
      STORAGE_SESSION_KEY,
      JSON.stringify({
        nome: user.nome,
        role: roleFinal,
        userId: user.id,
        originalRole: user.role,
      })
    );
  }

  function handleUserSelect(nome: string) {
    setSelectedUserName(nome);
    setPin("");
    setConfirmPin("");
    setOverrideRole("");
    setError("");
  }

  async function handleEnter() {
    setError("");

    if (!selectedUser) {
      setError("Seleciona um usuário.");
      return;
    }

    if (firstAccess) {
      if (pin.length !== 4) {
        setError("PIN deve ter 4 dígitos.");
        return;
      }

      if (pin !== confirmPin) {
        setError("PIN não confere.");
        return;
      }

      const { error } = await supabase
        .from("usuarios")
        .update({ pin })
        .eq("id", selectedUser.id);

      if (error) {
        alert("Erro ao salvar PIN");
        return;
      }

      createSession({ ...selectedUser, pin });
      router.push("/dashboard");
      return;
    }

    if (selectedUser.pin !== pin) {
      setError("PIN incorreto.");
      return;
    }

    createSession(selectedUser);
    router.push("/dashboard");
  }

  if (!loaded) {
    return (
      <main className="min-h-screen bg-black flex items-center justify-center text-white">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 px-6 py-5 shadow-2xl shadow-black/30">
          <p className="text-sm text-zinc-400">Carregando...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white flex items-center justify-center p-6">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl shadow-black/40">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(34,197,94,0.10),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(168,85,247,0.10),transparent_28%)] pointer-events-none" />

        <div className="relative">
          <div className="mb-6">
            <p className="text-[11px] uppercase tracking-[0.25em] text-zinc-500">
              Acesso ao sistema
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Entrar</h1>
            <p className="mt-2 text-sm text-zinc-400">
              Selecione o perfil e informe o PIN para continuar.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {users.map((u) => (
              <button
                key={u.id}
                onClick={() => handleUserSelect(u.nome)}
                className={`rounded-2xl border px-3 py-3 text-sm font-medium transition ${
                  selectedUserName === u.nome
                    ? "border-white bg-white text-black shadow"
                    : "border-zinc-800 bg-zinc-900 text-white hover:border-zinc-700 hover:bg-zinc-800"
                }`}
              >
                {u.nome}
              </button>
            ))}
          </div>

          {isLeonidas && (
            <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
              <p className="mb-3 text-xs uppercase tracking-wide text-zinc-400">
                Entrar como
              </p>

              <div className="grid grid-cols-4 gap-2">
                {(["dev", "admin", "caixa", "vendedor"] as Role[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => setOverrideRole(r)}
                    className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${
                      overrideRole === r
                        ? "border-green-500 bg-green-600 text-white"
                        : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <p className="mt-3 text-xs text-zinc-500">
                {overrideRole
                  ? `Perfil selecionado: ${overrideRole}`
                  : `Perfil padrão: ${selectedUser?.role || "dev"}`}
              </p>
            </div>
          )}

          <div className="mt-6">
            <input
              type="password"
              placeholder="PIN"
              maxLength={4}
              value={pin}
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white outline-none transition placeholder:text-zinc-500 focus:border-green-500/60 focus:bg-zinc-900"
            />
          </div>

          {firstAccess && (
            <div className="mt-3">
              <input
                type="password"
                placeholder="Confirmar PIN"
                maxLength={4}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white outline-none transition placeholder:text-zinc-500 focus:border-green-500/60 focus:bg-zinc-900"
              />
            </div>
          )}

          <button
            onClick={handleEnter}
            disabled={carregandoUsuarios}
            className="mt-5 w-full rounded-2xl bg-green-600 px-4 py-3 font-semibold text-white transition hover:bg-green-500 disabled:opacity-50"
          >
            {firstAccess ? "Criar e entrar" : "Entrar"}
          </button>

          {error && (
            <div className="mt-4 rounded-2xl border border-red-900/40 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}