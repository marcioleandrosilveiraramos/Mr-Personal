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

        const prompt = "Create a premium photorealistic 3D-rendered fitness exercise demonstration for the exercise named: " +
          name + ". Target muscle group: " + group + ". Show one realistic adult human athlete performing the exact exercise with correct, safe biomechanics. The subject must look like a lifelike human being, not a toy, mannequin, action figure, plastic doll, cartoon, stylized character, or simplified anatomy model. Natural realistic skin texture, lifelike face and hands, anatomically accurate muscles and proportions, realistic clothing, physically accurate lighting and shadows, detailed real gym equipment, professional high-end 3D character rendering, clear full-body view and camera angle that makes the movement easy to understand. Use a subtle clean gym background. No text, no labels, no logos, no watermark, no collage, no extra limbs, no distorted hands, no exaggerated muscles.";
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
