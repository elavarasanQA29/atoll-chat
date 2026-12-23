import notFoundPage from "../../web/public/404.html";
import failedPage from "../../web/public/500.html";

// The error pages, which the web app's public/ serves as static files too. Each has
// a viewport, without which a phone would shrink it to fit a 980px layout and make Go back too small to tap,
// and a language. HEAD gets no body.

const page = (request: Request, status: number, html: string) =>
  new Response(request.method === "HEAD" ? null : html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

/** "We can’t find that (404)", for a path or method nothing answers. */
export const notFound = (request: Request) => page(request, 404, notFoundPage);

/** "Something went wrong (500)", for an exception. */
export const failed = (request: Request) => page(request, 500, failedPage);
