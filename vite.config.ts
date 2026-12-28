import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// API handlers are plain JS (Vercel-compatible); typed loosely for Vite middleware.
// @ts-expect-error no types for api/*.js
import { agroHandler } from "./api/agro.js";
// @ts-expect-error no types for api/*.js
import { authHandler } from "./api/auth.js";
// @ts-expect-error no types for api/*.js
import { bhuvanHandler } from "./api/bhuvan.js";
// @ts-expect-error no types for api/*.js
import { dataHandler } from "./api/data.js";
// @ts-expect-error no types for api/*.js
import { usersHandler } from "./api/users.js";

const API_ROUTES: [string, (req: unknown, res: unknown) => Promise<void>][] = [
  ["/api/agro", agroHandler],
  ["/api/auth", authHandler],
  ["/api/bhuvan", bhuvanHandler],
  ["/api/data", dataHandler],
  ["/api/users", usersHandler],
];

const apiMiddleware: Connect.NextHandleFunction = async (req, res, next) => {
  const url = req.url || "";
  const route = API_ROUTES.find(([prefix]) => url === prefix || url.startsWith(`${prefix}?`));
  if (!route) return next();
  try {
    await route[1](req, res);
  } catch (e) {
    res.statusCode = 500;
    res.end(String(e));
  }
};

/** Dev / preview middleware so the /api routes work locally. */
function apiPlugin(): Plugin {
  return {
    name: "canopy-api",
    configureServer(server) {
      server.middlewares.use(apiMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(apiMiddleware);
    },
  };
}

// GitHub Pages project site: set VITE_BASE=/repo-name/ when building for Pages.
export default defineConfig({
  plugins: [react(), tailwindcss(), apiPlugin()],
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
