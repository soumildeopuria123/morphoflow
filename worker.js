/* MorphoFlow — serves the static studio through the Sites asset binding. */
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404 || request.method !== "GET") return response;

    // SPA-style fallback so a deep link still lands on the studio.
    const url = new URL(request.url);
    if (url.pathname.includes(".")) return response;
    return env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
  },
};
