import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_EMAIL = "marcioleandro.20@gmail.com";

function normalize(value: unknown): string {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)[0]
    .replace(/[^a-z0-9._-]/g, "");
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Método não permitido." });
    }

    const { username: rawUsername, password } = await req.json();
    const username = normalize(rawUsername);
    const pass = String(password ?? "");

    if (!username || !pass) {
      return json({ error: "Informe o primeiro nome e a senha." });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!url || !serviceKey || !anonKey) {
      return json({ error: "Configuração de autenticação incompleta." });
    }

    const admin = createClient(url, serviceKey);

    const { data: profiles, error: profileError } = await admin
      .from("profiles")
      .select("id, name, username, role");

    if (profileError) {
      console.error("Erro ao consultar perfis:", profileError);
      return json({ error: "Não foi possível consultar os cadastros." });
    }

    let profile = null;

    // Reconhece o administrador pelo primeiro nome e pelo e-mail exato.
    if (username === "marcio") {
      const adminProfiles = (profiles ?? []).filter(
        (p) => p.role === "admin"
      );

      for (const p of adminProfiles) {
        const { data: userData, error: userError } =
          await admin.auth.admin.getUserById(p.id);

        if (
          !userError &&
          userData?.user?.email?.toLowerCase() === ADMIN_EMAIL
        ) {
          profile = p;
          break;
        }
      }
    }

    // Para os demais acessos, mantém a busca normal dos alunos.
    if (!profile) {
      const matches = (profiles ?? []).filter((p) => {
        const savedUsername = normalize(p.username);
        const firstName = normalize(p.name);

        return savedUsername === username || firstName === username;
      });

      const uniqueMatches = [
        ...new Map(matches.map((p) => [p.id, p])).values(),
      ];

      if (uniqueMatches.length === 0) {
        return json({
          error: "Primeiro nome não encontrado. Confira o cadastro.",
        });
      }

      if (uniqueMatches.length > 1) {
        return json({
          error: "Existem cadastros com o mesmo primeiro nome. O administrador precisa corrigir os nomes de acesso.",
        });
      }

      profile = uniqueMatches[0];
    }

    const { data: userData, error: userError } =
      await admin.auth.admin.getUserById(profile.id);

    const email = userData?.user?.email;

    if (userError || !email) {
      console.error("Erro ao localizar conta:", userError);
      return json({ error: "Conta de acesso não encontrada." });
    }

    const auth = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data, error } = await auth.auth.signInWithPassword({
      email,
      password: pass,
    });

    if (error || !data.session) {
      return json({ error: "Primeiro nome ou senha incorretos." });
    }

    return json({
      session: data.session,
      user: data.user,
    });
  } catch (error) {
    console.error("Erro no login:", error);
    return json({ error: "Não foi possível entrar. Tente novamente." });
  }
});
