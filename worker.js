const SUPABASE_URL = "https://kchqvmquwniketiezzub.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_SB4WbgWKAea1XeVPJr_Awg_gziK-keU";
const MODEL = "@cf/black-forest-labs/flux-2-dev";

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
          ? [
              "EXACT MOVEMENT: flat barbell bench press (supino reto com barra), not incline press, not decline press, not dumbbell press, not chest fly.",
              "The athlete lies face-up on a completely horizontal flat bench. Head, upper back and hips remain supported by the bench; feet are planted firmly on the floor. Shoulder blades are gently retracted and stable, with a natural small lower-back arch.",
              "The athlete holds one straight Olympic bar with both hands in a symmetrical overhand grip slightly wider than shoulder width. Wrists remain straight above forearms.",
              "Show one clear mid-repetition position: the bar is lowered under control toward the mid-chest/sternum, elbows bent and angled diagonally down (not flared straight sideways), forearms nearly vertical, bar level and horizontal. This must unmistakably read as a flat barbell bench press.",
              "Correct realistic body proportions, shoulder and elbow joints, hands wrapped around the bar, five fingers per hand, two arms only. Do not bend the bar or merge hands with it."
            ].join(" ")
          : [
              "Depict only the standard conventional execution of the exact exercise named above. Do not substitute another exercise.",
              "Use the correct equipment, body position, grip, joint angles and movement mechanics for that exact exercise."
            ].join(" ");
        const prompt = [
          "Create a highly realistic, anatomically accurate 3D sports-science instructional render for a professional personal-training exercise library.",
          "EXERCISE: " + name + ".",
          "TARGET MUSCLE GROUP: " + (group || "Not specified") + ".",
          exerciseTechnique,
          "ANATOMY: realistic adult human musculoskeletal proportions, correct bone and joint alignment, natural muscle insertions and muscle volumes, two arms and two legs only, anatomically correct hands and fingers. No exaggerated bodybuilding anatomy.",
          "MUSCLE EMPHASIS: subtly highlight only the specified target muscle group (" + (group || "the primary muscle used") + ") with a restrained translucent red overlay that follows the real muscle shape. Keep the rest of the body natural. Do not place a red patch on the wrong area.",
          "CAMERA: clear three-quarter side view at a useful instructional angle, show the whole athlete, bench and complete barbell without cropping. Single athlete, single exercise moment, neutral uncluttered gym background.",
          "STYLE: premium realistic 3D anatomical fitness manual, lifelike human proportions, accurate equipment geometry, crisp detail, soft studio lighting.",
          "STRICTLY AVOID: wrong exercise, wrong bench angle, dumbbells, cables, extra bars, extra limbs, missing fingers, fused hands, twisted wrists, broken elbows, impossible joint angles, floating equipment, distorted chest, oversized muscles, cartoon style, text, labels, arrows, watermark, collage, multiple panels."
        ].join(" ");
        const form = new FormData();
        form.append("prompt", prompt);
        form.append("steps", "25");
        form.append("width", "1024");
        form.append("height", "768");
        form.append("guidance", "4");
        const multipartRequest = new Request("http://mrpersonal-ai-generation", {
          method: "POST",
          body: form
        });
        const generated = await env.AI.run(MODEL, {
          multipart: {
            body: multipartRequest.body,
            contentType: multipartRequest.headers.get("content-type")
          }
        });
        if (!generated?.image) return json({ error: "O serviço de IA não retornou uma imagem." }, 502);
        return json({ dataURI: "data:image/jpeg;charset=utf-8;base64," + generated.image });
      } catch (error) {
        return json({ error: error?.message || "Falha temporária no serviço de geração de imagens." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
