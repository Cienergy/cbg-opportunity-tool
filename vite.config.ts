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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Shared app helpers must not land in a heavy async library chunk —
          // otherwise Home modulepreloads recharts just to get clsx.
          if (
            id.includes("node_modules/clsx/") ||
            id.includes("node_modules/clsx\\") ||
            id.endsWith("/clsx/dist/clsx.mjs") ||
            id.includes("node_modules/tailwind-merge") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router") ||
            id.includes("node_modules/react/") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "react-vendor";
          }
          if (id.includes("node_modules/maplibre-gl")) return "maplibre";
          // Let recharts stay with DistrictCharts' async chunk (no manual split).
        },
      },
    },
  },
});
