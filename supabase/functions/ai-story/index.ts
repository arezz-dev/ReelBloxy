// AI story writer. The API key lives in app_settings; the owner sets it from the owner panel.
// POST { idea, story } -> { story } | { error }
// Only signed-in users with videos left may use it.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const WORDS = `Only use these words:
place: street, room, plaza, gate, school, basement, shrine, forest, beach, rooftop, arena, snow, castle, volcano, moon
time: day, dusk, night, blood, dream, storm (blood is a red sky)
who: leo, mum, dad, brother, girl, rex, mayor, guard, monster, hollow, rival (1 to 4, separated by commas; hollow is the masked monster). says can also be spirit (a deep voice from the sky)
do: idle, walk, run, talk, sad, punch, sweep, shock, raise, point, strike, dash, hit, fly, land, jump, float, powerup, kneel, fall, turn, lookup, stand, combo, stagger, block, dodge, kick, launch, clash, beam, teleport, struck, wave, laugh, cry, cheer, clap, dance, spin, think, shrug, bow, salute, sit, sleep, sneak, shiver, throw, ready, backflip, cartwheel, roll, spinkick, uppercut, slam, cast, soar
mood: neutral, happy, sad, angry, shock (one for each person, in the same order as who)
tone: plain, happy, excited, sad, crying, angry, shout, scared, whisper, calm (how a line in quotes is said; only when the feeling matters)
at: left, middle, right, frontleft, front, frontright, backleft, back, backright (optional, where each person stands, in the same order as who)
look: camera, left, right, away (optional, where each person looks)
back: none, few, many, crowd (optional, people in the background; backdo is their action and backmood their mood)
fx: drop, calm, spirit:blue@leo, aura:purple@leo, versus, slash, impact, speed, crowd, kneeling, hollows, giant, eye, blink, hand, redlight, rain, flash, bell, door, monster, dog, slow, crater, ufo, money, hands:gold@leo, shield:blue@leo, portal, lightning, snow, embers, petals, confetti, none. spirit, aura, hands (glowing hands) and shield need a colour and a character. Colours: red, blue, gold, green, purple, white
cam: push, wide, close, closeside, low, orbit, side, top, bell, wall, sky, behind, spin, rise, crash, pull, tilt, fly, eyes, fist
item: sword, phone, pizza, gift, cake, ball, book, key, moneybag, crown, chest, car (a thing the person holds, wears or stands next to; only when the story has it). A colour and an owner are optional: item=sword:red@leo. Write it on every line where it should be seen.

Reply with the story text only.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "Sign in to use the AI story writer." }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: settings } = await admin.from("app_settings").select("ai_api_key").eq("id", 1).maybeSingle();
    if (!settings?.ai_api_key) return json({ error: "The story writer is not set up yet. Check back soon." }, 503);

    const body = await req.json().catch(() => ({}));
    const idea = String(body.idea ?? "").slice(0, 600).trim();
    if (!idea) return json({ error: "Write your idea first." }, 400);

    const prompt = `Write a 35 to 50 second supernatural anime-style story for a vertical video with block characters. My idea: ${idea}

Rules:
- First line is a hook. Short, simple sentences. 14 to 20 lines. End on a cliffhanger.
- Original characters and story only. Do not use names from existing anime or games.
- Every line starts with directions in square brackets, then what is said. Speech goes in "quotes" and the line needs says=NAME.
- A line with action and no words needs hold=1.5 (seconds).
- Use fx=drop when the heavy music starts and fx=calm when it goes quiet. Use fx=versus when two characters fight, and one action for each of them, such as do=strike,hit.
- Format: the first lines are "title: ...", "series: ..." and "part: 1", then a line with only ---, then the story lines.
- Example of one story line: [place=street time=night who=leo do=walk fx=calm cam=wide] says=leo "Every night at midnight, a red door appears on my street."

${WORDS}`;

    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.ai_api_key}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 1400,
        temperature: 0.9,
      }),
    });
    if (!r.ok) return json({ error: "The story writer is busy. Try again in a minute." }, 502);
    const data = await r.json();
    const story = data?.choices?.[0]?.message?.content;
    if (!story) return json({ error: "The story writer returned nothing. Try again." }, 502);
    return json({ story: String(story).slice(0, 9000) });
  } catch (err) {
    console.error("ai-story failed", err);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
