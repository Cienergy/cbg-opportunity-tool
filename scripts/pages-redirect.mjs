/**
 * Builds the GitHub Pages site: a single page that forwards visitors to the
 * signed-in desk. Pages is static and cannot check logins, so the desk itself
 * and its data are never published here.
 *
 *   DESK_URL=https://… node scripts/pages-redirect.mjs   → dist-pages/
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "dist-pages");
const deskUrl = (process.env.DESK_URL || "").trim().replace(/\/+$/, "");

if (deskUrl && !/^https:\/\/[^\s"'<>]+$/.test(deskUrl)) {
  throw new Error("DESK_URL must be an https:// address");
}

const escape = (text) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const target = escape(deskUrl);
const body = deskUrl
  ? `<p>The Bioenergy Intelligence Platform now asks you to sign in.</p>
      <a class="button" id="go" href="${target}/">Open the desk</a>
      <script>
        var url = ${JSON.stringify(deskUrl)} + "/" + window.location.hash;
        document.getElementById("go").href = url;
        window.location.replace(url);
      </script>`
  : `<p>The Bioenergy Intelligence Platform now asks you to sign in. Ask your Cienergy administrator for the desk link.</p>`;

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    ${deskUrl ? `<meta http-equiv="refresh" content="0; url=${target}/" />` : ""}
    <title>Bioenergy Intelligence Platform · Cienergy</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4faf6;
        font-family: Manrope, "Segoe UI", sans-serif; color: #14241a; }
      main { max-width: 26rem; padding: 2rem; text-align: center; }
      h1 { font-family: Fraunces, Georgia, serif; font-size: 1.8rem; line-height: 1.1; margin: 0 0 1rem; }
      p { color: #5c7364; line-height: 1.5; }
      .button { display: inline-block; margin-top: 0.75rem; padding: 0.8rem 1.4rem; border-radius: 999px;
        background: #14241a; color: #fff; text-decoration: none; font-weight: 600; font-size: 0.9rem; }
    </style>
  </head>
  <body>
    <main>
      <h1>Bioenergy Intelligence Platform</h1>
      ${body}
    </main>
  </body>
</html>
`;

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), html);
fs.writeFileSync(path.join(outDir, "404.html"), html);
console.log(deskUrl ? `Pages forwards to ${deskUrl}` : "Pages shows the sign-in notice (DESK_URL not set)");
