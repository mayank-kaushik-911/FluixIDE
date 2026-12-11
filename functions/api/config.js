export async function onRequestGet(context) {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = context.env;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return Response.json(
      { error: "Cloud configuration is not set." },
      { status: 503 }
    );
  }

  return Response.json({
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY
  }, {
    headers: {
      "Cache-Control": "no-store"
    }
  });
}
