import type { NextRequest } from "next/server";
export const dynamic = "force-dynamic";

async function forward(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (path.some((segment) => !/^[a-zA-Z0-9_-]+$/.test(segment)))
    return Response.json({ detail: "Unknown API path" }, { status: 404 });
  const headers = new Headers();
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (
      request.headers.get("x-sceneborn-request") !== "studio" ||
      (origin && new URL(origin).host !== request.headers.get("host"))
    )
      return Response.json(
        { detail: "A same-origin studio request is required." },
        { status: 403 },
      );
    headers.set("x-sceneborn-request", "studio");
    for (const name of ["content-type", "content-length"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
  }
  const url = new URL(
    "/api/" + path.join("/"),
    process.env.SCENEBORN_API_URL || "http://127.0.0.1:8216",
  );
  url.search = request.nextUrl.search;
  try {
    const response = await fetch(url, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : request.body,
      duplex: "half",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    } as RequestInit);
    const outgoing = new Headers();
    for (const name of [
      "content-type",
      "cache-control",
      "x-content-type-options",
    ]) {
      const value = response.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      headers: outgoing,
    });
  } catch {
    return Response.json(
      {
        detail: "SceneBorn API is unavailable. Start the local FastAPI server.",
      },
      { status: 503 },
    );
  }
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
