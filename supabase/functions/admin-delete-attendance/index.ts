import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Método não permitido." }, 405);

  try {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return respond({ error: "Não autenticado." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return respond({ error: "Configuração do servidor incompleta." }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return respond({ error: "Sessão inválida." }, 401);

  const { data: caller, error: callerError } = await adminClient
    .from("profiles").select("role").eq("id", userData.user.id).single();
  if (callerError || caller?.role !== "admin") {
    return respond({ error: "Apenas o administrador pode realizar esta exclusão." }, 403);
  }


    const body = await req.json();
    const attendanceId = String(body?.attendance_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attendanceId)) {
      return respond({ error: "Registro de frequência inválido." }, 400);
    }

    const { data: attendance, error: lookupError } = await adminClient
      .from("attendance").select("id").eq("id", attendanceId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!attendance) return respond({ error: "Registro de frequência não encontrado." }, 404);

    const { error: deleteError } = await adminClient
      .from("attendance").delete().eq("id", attendanceId);
    if (deleteError) throw deleteError;

    return respond({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado.";
    return respond({ error: message }, 500);
  }
});
