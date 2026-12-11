export async function onRequestPost(context) {
  const { AI_PROXY_URL, AI_PROXY_TOKEN } = context.env;

  if (!AI_PROXY_URL) {
    return Response.json(
      { error: "AI proxy is not configured." },
      { status: 503 }
    );
  }

  const headers = { "Content-Type": "application/json" };
  if (AI_PROXY_TOKEN) headers.Authorization = `Bearer ${AI_PROXY_TOKEN}`;

  const response = await fetch(AI_PROXY_URL, {
    method: "POST",
    headers,
    body: await context.request.text()
  });

  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("Content-Type") || "application/json" }
  });
}
