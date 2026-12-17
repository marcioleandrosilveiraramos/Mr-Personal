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

        const normalizedName = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const isBenchPress = /supino reto|bench press/.test(normalizedName);
        const exerciseTechnique = isBenchPress
          ? [
              "EXACT MOVEMENT: flat barbell bench press (supino reto com barra), never incline, decline, dumbbell press or chest fly.",
              "Lie face-up on a fully horizontal flat bench, head and torso supported, feet planted on the floor. Hold one straight bar with a symmetrical overhand grip slightly wider than shoulder width.",
              "Show the bar lowered under control toward mid-chest, elbows bent diagonally down, forearms nearly vertical and bar horizontal. This must unmistakably be a flat barbell bench press."
            ].join(" ")
          : [
              "EXACT EXERCISE IDENTITY IS MANDATORY: visually identify the named exercise and reproduce its conventional gym execution, not a generic fitness pose.",
              "Derive the correct starting posture, body orientation, movement path, range of motion, grip, hand placement, joint angles, bench or machine type, attachments and equipment directly from the exact exercise name. If a machine or accessory is named, show that specific equipment. If the exercise is bodyweight, do not add weights or machines.",
              "Show one recognizable mid-repetition position of that exact movement. Do not substitute a similar exercise, do not invent a different machine, and do not use a generic overhead or seated pose unless that is the named exercise.",
              "The exercise name determines the movement and equipment. The target muscle group determines only the highlighted anatomy; never change the exercise to fit the muscle label."
            ].join(" ");
        const prompt = [
          "VISUAL DESIGN — FOLLOW THIS CONSISTENT REFERENCE FOR EVERY EXERCISE: a single full-body, stylized anatomical 3D training mannequin, entirely monochrome pearl-white and light gray, smooth matte sculpted surface, simplified featureless oval head with no eyes or facial details, clearly defined but natural anatomy, clean articulated limbs and hands. It must look like a premium 3D exercise-instruction model, not a real photographed person, not a cartoon and not a toy. Use a nearly black / deep charcoal studio background and dark charcoal gym equipment with realistic metal details. Dark floor, subtle contact shadow, restrained studio lighting and strong readable silhouette. Keep this same mannequin, material, background and visual language across the entire exercise library.",
          "COMPOSITION: one mannequin only, performing one exercise with the exact equipment required. Show the complete body and the complete relevant machine or equipment, without cropping hands, feet, weights, cables or machine parts. Center the subject in a square composition. Use a clear three-quarter or side view selected to explain the movement; do not force the same camera angle when it would hide the exercise mechanics.",
          "EXERCISE NAME (must be followed literally): " + name + ".",
          "PRIMARY TARGET MUSCLE GROUP: " + (group || "identify from the exact exercise name") + ".",
          "FIRST PRIORITY — EXERCISE ACCURACY: the depicted movement, posture, equipment, grip, direction of force and body position must unmistakably match the exact exercise name. Do not create a generic gym pose. Do not substitute another exercise, even if it trains a similar muscle.",
          exerciseTechnique,
          "ANATOMICAL ACCURACY: show one anatomically plausible adult mannequin with correct limb count, joint placement, proportions, hand placement and believable biomechanics. Show a technically recognizable mid-repetition position and natural muscle definition, without exaggerated bodybuilding proportions.",
          "MUSCLE GROUP ACCURACY: keep the mannequin monochrome pearl-white/light-gray. If a target-muscle indication is visually needed, use only a very subtle muted-red translucent highlight on the exact target muscles, never a large red area and never change the overall monochrome reference design. Do not highlight unrelated muscles.",
          "MATERIALS AND LIGHTING: smooth matte ceramic/resin-like white-gray mannequin, subtle sculpted muscle contours, dark graphite/black metal equipment, soft rim lighting, gentle realistic shadows and ambient occlusion. No skin pores, clothing textures or bright colors.",
          "STRICT NEGATIVE INSTRUCTIONS: no photoreal human, no visible face or facial features, no colorful clothing, no bright gym background, no white background, no cartoon, anime, game character, glossy plastic toy, exaggerated physique, extra/missing limbs or fingers, broken joints, impossible movement, incorrect equipment, exercise substitution, cropped body/equipment, text, labels, arrows, logos, watermark, collage or multiple panels."
        ].join(" ");
        const form = new FormData();
        form.append("prompt", prompt);
        form.append("steps", "4");
        form.append("width", "512");
        form.append("height", "512");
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
