const SUPABASE_URL = "https://kchqvmquwniketiezzub.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_SB4WbgWKAea1XeVPJr_Awg_gziK-keU";
const MODEL = "@cf/black-forest-labs/flux-1-schnell";

function json(data, status=200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function verifyAdmin(request) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const token = auth.slice(7).trim();
  if (!token || token.length > 5000) return false;

  const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + token }
  });
  if (!userResponse.ok) return false;
  const user = await userResponse.json();
  if (!user?.id) return false;

  const profileUrl = SUPABASE_URL + "/rest/v1/profiles?id=eq." +
    encodeURIComponent(user.id) + "&select=role&limit=1";
  const profileResponse = await fetch(profileUrl, {
    headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + token }
  });
  if (!profileResponse.ok) return false;
  const profiles = await profileResponse.json();
  return Array.isArray(profiles) && profiles[0]?.role === "admin";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/generate-exercise-image") {
      if (request.method !== "POST") return json({ error: "Método não permitido." }, 405);
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return json({ error: "Origem não autorizada." }, 403);

      try {
        if (!await verifyAdmin(request)) return json({ error: "Apenas o administrador pode gerar imagens." }, 403);
        const body = await request.json();
        const name = String(body?.name || "").trim().replace(/[<>\r\n]/g, " ").slice(0, 120);
        const group = String(body?.muscleGroup || "").trim().replace(/[<>\r\n]/g, " ").slice(0, 80);
        if (name.length < 2) return json({ error: "Informe o nome do exercício." }, 400);

        const prompt = [
          "Create ONE highly accurate, photorealistic 3D instructional fitness image. This is an exercise-technique reference, not generic gym artwork.",
          "EXERCISE NAME (must be followed exactly): " + name + ".",
          "SELECTED TARGET MUSCLE GROUP (must be followed exactly): " + (group || "Not specified") + ".",
          "The named exercise is the source of truth for the movement. Depict the standard, recognizable execution of THIS exact exercise only. Do not substitute a similar exercise, do not combine exercises, and do not add unrelated movements.",
          "Show the athlete, body position, joint angles, direction of movement, grip, stance, range of motion, and equipment that belong specifically to the named exercise. Use the correct equipment for that exercise; do not invent equipment or accessories.",
          "The anatomy and visual emphasis must correspond to the selected target muscle group. Make that selected muscle group clearly identifiable with a subtle, anatomically accurate highlight, while keeping all other muscles natural and unhighlighted. Do not highlight a different muscle group.",
          "If the exercise name is ambiguous, choose the most common conventional gym exercise matching that exact name and selected muscle group; do not guess a different exercise.",
          "One adult athlete, full body and all necessary equipment visible, clear instructional camera angle, realistic proportions and biomechanics, lifelike skin and clothing, anatomically correct hands and joints, premium realistic 3D render, natural gym lighting, simple uncluttered gym background.",
          "No text, labels, arrows, logos, watermark, collage, split panels, extra limbs, distorted hands, exaggerated muscles, cartoon, toy, mannequin, or stylized anatomy."
        ].join(" ");
        const generated = await env.AI.run(MODEL, { prompt, steps: 4 });
        if (!generated?.image) return json({ error: "O serviço de IA não retornou uma imagem." }, 502);
        return json({ dataURI: "data:image/jpeg;charset=utf-8;base64," + generated.image });
      } catch (error) {
        return json({ error: error?.message || "Falha temporária no serviço de geração de imagens." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
