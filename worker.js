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
          "Create a clean, highly legible 3D exercise instruction render for a professional personal-training app. MATCH THE USER'S VISUAL REFERENCE: monochrome light-gray/white anatomical 3D human figure, smooth matte ceramic/resin-like surface, simplified featureless head and face, clearly modeled muscles and joints, realistic human proportions; deep black/dark charcoal studio background; dark floor with subtle contact shadow; gym equipment rendered in dark graphite/black metal. Minimal, uncluttered, high contrast. The figure should look like the gray anatomical training mannequin in the reference, not a colorful photo-real person.",
          "EXERCISE NAME (must be followed literally): " + name + ".",
          "PRIMARY TARGET MUSCLE GROUP (highlight only this group): " + (group || "Must be identified from the exact exercise name") + ".",
          "FIRST PRIORITY — EXERCISE ACCURACY: the depicted movement, posture, equipment, grip, direction of force and body position must unmistakably match the exact exercise name. Do not create a generic gym pose. Do not substitute another exercise, even if it trains a similar muscle.",
          exerciseTechnique,
          "SECOND PRIORITY — ANATOMICAL ACCURACY: show a single anatomically plausible adult human figure with correct limb count, joint placement, proportions and believable biomechanics. Keep the entire body and all equipment visible. Show one clear mid-repetition position with a technically recognizable range of motion.",
          "MUSCLE GROUP ACCURACY: highlight only the named target group (" + (group || "the primary muscle group actually trained by this exercise") + ") on the correct anatomical location. Use a restrained muted red overlay on the otherwise monochrome gray figure, limited precisely to the target muscles. Do not color unrelated muscles. If the exercise is compound, prioritize the supplied primary group and do not highlight the whole body.",
          "STYLE AND MATERIALS: monochrome white/light-gray matte 3D anatomical mannequin, smooth sculpted surface, subtle muscle definition, no skin pores, no clothing patterns, no facial features, no bright colors except the small red target-muscle overlay. Dark realistic gym machine/equipment. Soft studio rim lighting, gentle shadows and ambient occlusion.",
          "CAMERA: instructional three-quarter side view chosen to clearly show the exercise mechanics; centered full-body composition, square-friendly framing, one figure, one exercise, equipment required by the named movement.",
          "STRICT NEGATIVE INSTRUCTIONS: no exercise substitution, no wrong muscle group, no unrelated equipment, no generic pose, no photoreal human skin, no colorful clothing, no cartoon, no anime, no game character, no exaggerated bodybuilding physique, no extra/missing limbs or fingers, no broken joints, no impossible movement, no cropped body or equipment, no text, labels, arrows, logos, watermark, collage or multiple panels."
        ].join(" ");
        const form = new FormData();
        form.append("prompt", prompt);
        form.append("steps", "25");
        form.append("width", "768");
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
