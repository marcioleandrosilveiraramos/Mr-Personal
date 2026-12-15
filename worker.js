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
          "Create a premium photorealistic 3D exercise demonstration image for a professional personal-training app. It must look like a high-end physically based 3D render of a real adult athlete, not a drawing, toy, plastic mannequin or game character.",
          "EXERCISE: " + name + ".",
          "TARGET MUSCLE GROUP: " + (group || "Not specified") + ".",
          exerciseTechnique,
          "REALISM AND ANATOMY: lifelike adult human proportions; realistic skin with subtle pores and natural tonal variation; believable facial features; naturally defined muscles beneath the skin; realistic tendons and joint transitions; anatomically plausible muscle volume and insertions; correct shoulder, hip, knee, wrist and ankle alignment; natural posture and balance. Athletic but ordinary human physique, never exaggerated bodybuilding proportions. Exactly two arms, two legs, two hands and anatomically correct fingers.",
          "BIOMECHANICS: show a physically possible position during the named exercise, with believable center of gravity, stable points of contact, correct grip and realistic equipment interaction. No impossible joint ranges, no floating body parts and no equipment passing through the body.",
          "MUSCLE EMPHASIS: subtly highlight only the specified target muscle group (" + (group || "the primary muscle used") + ") with a restrained translucent red anatomical overlay that follows the actual muscle contours and placement. Keep all other anatomy natural and uncolored; never highlight an unrelated body part.",
          "MATERIALS AND LIGHTING: physically based rendering, detailed natural skin and fabric materials, realistic metal and rubber equipment, soft directional studio lighting, natural contact shadows, ambient occlusion, subtle depth and crisp high-resolution details. Avoid glossy plastic skin.",
          "CAMERA AND COMPOSITION: clear three-quarter side view at an instructional angle; show the complete athlete and all essential equipment with nothing cropped. One athlete, one exercise moment, clean professional gym setting, neutral background with enough contrast to read the movement clearly.",
          "VISUAL QUALITY: premium photorealistic 3D sports-science manual, lifelike human subject, accurate equipment geometry, clean professional fitness editorial presentation.",
          "STRICTLY AVOID: wrong exercise or equipment, incorrect technique, exaggerated muscles, plastic or wax skin, mannequin appearance, cartoon or anime style, game-like CGI, extra or missing limbs, extra fingers, fused hands, twisted wrists, broken joints, impossible angles, floating or intersecting equipment, incorrect muscle highlight, text, labels, arrows, watermark, collage, multiple panels."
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
