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

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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
      return respond({ error: "Apenas o administrador pode excluir alunos." }, 403);
    }

    const body = await req.json();
    const studentId = String(body?.student_id || "");
    if (!studentId || studentId === userData.user.id) {
      return respond({ error: "Aluno inválido para exclusão." }, 400);
    }

    const { data: student, error: studentError } = await adminClient
      .from("profiles").select("id, role").eq("id", studentId).maybeSingle();
    if (studentError) throw studentError;
    if (!student || student.role !== "aluno") return respond({ error: "Aluno não encontrado." }, 404);

    const { data: workoutRows, error: workoutLookupError } = await adminClient
      .from("workouts").select("id").eq("student_id", studentId);
    if (workoutLookupError) throw workoutLookupError;

    const workoutIds = (workoutRows || []).map((row) => row.id);
    if (workoutIds.length) {
      const { error } = await adminClient.from("workout_exercises").delete().in("workout_id", workoutIds);
      if (error) throw error;
    }

    const deletions = await Promise.all([
      adminClient.from("payments").delete().eq("student_id", studentId),
      adminClient.from("attendance").delete().eq("student_id", studentId),
    ]);
    for (const result of deletions) if (result.error) throw result.error;

    const { error: workoutsError } = await adminClient.from("workouts").delete().eq("student_id", studentId);
    if (workoutsError) throw workoutsError;

    const { error: profileError } = await adminClient.from("profiles").delete().eq("id", studentId);
    if (profileError) throw profileError;

    const { error: authError } = await adminClient.auth.admin.deleteUser(studentId);
    if (authError) throw authError;

    return respond({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado.";
    return respond({ error: message }, 500);
  }
});
