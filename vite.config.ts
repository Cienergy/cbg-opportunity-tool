import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// API handlers are plain JS (Vercel-compatible); typed loosely for Vite middleware.
// @ts-expect-error no types for api/*.js
import { agroHandler } from "./api/agro.js";
// @ts-expect-error no types for api/*.js
import { bhuvanHandler } from "./api/bhuvan.js";

/** Dev / preview middleware so /api/agro and /api/bhuvan work locally. */
function apiMiddleware(): Plugin {
  return {
    name: "canopy-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const url = req.url || "";
          if (url.startsWith("/api/agro")) {
            await agroHandler(req, res);
            return;
          }
          if (url.startsWith("/api/bhuvan")) {
            await bhuvanHandler(req, res);
            return;
          }
        } catch (e) {
          res.statusCode = 500;
          res.end(String(e));
          return;
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const url = req.url || "";
          if (url.startsWith("/api/agro")) {
            await agroHandler(req, res);
            return;
          }
          if (url.startsWith("/api/bhuvan")) {
            await bhuvanHandler(req, res);
            return;
          }
        } catch (e) {
          res.statusCode = 500;
          res.end(String(e));
          return;
        }
        next();
      });
    },
  };
}

// GitHub Pages project site: set VITE_BASE=/repo-name/ when building for Pages.
export default defineConfig({
  plugins: [react(), tailwindcss(), apiMiddleware()],
  base: process.env.VITE_BASE || "/",
});
