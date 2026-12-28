import type { RequestHandler, Router } from "express";

/**
 * Mounts a router that is read from disk on its first request instead of at server start.
 *
 * On Vercel a visitor may be the one who wakes the server, and he waits while every imported file is
 * read. Routes no shopper ever calls should not be part of that wait. A failed load is not remembered,
 * so the next request tries again.
 */
export function lazyRouter(load: () => Promise<Router>): RequestHandler {
  let router: Promise<Router> | null = null;
  return (req, res, next) => {
    router ??= load();
    router.then(
      (ready) => ready(req, res, next),
      (error) => { router = null; next(error); },
    );
  };
}
