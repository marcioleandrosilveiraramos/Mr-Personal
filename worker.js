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

        const normalizedName = name.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
        const isBenchPress = /supino reto|bench press/.test(normalizedName);
        const exerciseTechnique = isBenchPress
          ? "Exact movement: flat barbell bench press (supino reto com barra), never incline, decline, dumbbells or chest fly. Lie face-up on a fully horizontal flat bench, head and torso supported, feet planted. Hold one straight bar with symmetrical overhand grip slightly wider than shoulders. Show bar lowered under control toward mid-chest, elbows angled down, forearms nearly vertical, bar horizontal."
          : "Reproduce the conventional, recognizable gym execution of this exact exercise: correct body position, movement path, grip, equipment and biomechanics. Show one clear mid-repetition position. Never substitute a similar exercise or invent equipment. Exercise name determines movement; muscle group affects anatomy highlight only.";
        const prompt = [
          "Create a high-quality realistic fitness instructional PHOTOGRAPH, not 3D. One real adult with natural skin and anatomy, modest athletic clothing and training shoes, performing the exercise in a clean modern gym. Natural colors, believable photographic lighting, authentic equipment, slightly blurred simple background.",
          "Composition: square image, one person only, centered, clear three-quarter or side view. Keep the full movement and essential equipment visible; do not crop hands, feet, weights or machine parts.",
          "Exact exercise name: " + name + ". Target muscle group: " + (group || "identify from exercise name") + ".",
          "Exercise accuracy is the highest priority. " + exerciseTechnique,
          "Show natural proportions, correct joints, grip and posture. If useful, add only a subtle anatomically correct highlight to the target muscle; do not highlight unrelated muscles.",
          "No 3D render, mannequin, sculpture, cartoon, illustration, plastic skin, exaggerated physique, extra limbs or fingers, broken joints, wrong equipment, exercise substitution, text, labels, arrows, logos, watermark, collage or multiple panels."
        ].join(" ");
        // FLUX.1 schnell accepts prompts up to 2048 characters.
        const safePrompt = prompt.slice(0, 2000);
        const generated = await env.AI.run(MODEL, {
          prompt: safePrompt,
          steps: 4
        });
        if (!generated?.image) return json({ error: "O serviço de IA não retornou uma imagem." }, 502);
        return json({ dataURI: "data:image/jpeg;charset=utf-8;base64," + generated.image });
      } catch (error) {
        const detail = String(error?.message || error || "");
        if (/4006|daily free allocation|10,000 neurons|10000 neurons/i.test(detail)) {
          return json({
            error: "A cota gratuita diária de geração de imagens da Cloudflare foi atingida. Ela é compartilhada com outros usos de IA da conta e será renovada automaticamente. Tente novamente após a renovação da cota."
          }, 429);
        }
        if (/capacity|overloaded|temporarily unavailable/i.test(detail)) {
          return json({ error: "A IA está temporariamente sem capacidade. Aguarde alguns minutos e tente novamente." }, 503);
        }
        return json({ error: detail || "Falha temporária no serviço de geração de imagens." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
