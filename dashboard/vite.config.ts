import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/**
 * Adds a Content-Security-Policy to the built index.html. The page may only talk to its own
 * origin and the API; antd writes its styles at runtime, so inline styles stay allowed.
 * Dev builds skip it because Vite's dev client injects inline scripts.
 */
function contentSecurityPolicy(apiUrl: string | undefined): Plugin {
  // No address: the API is behind the page's own, which 'self' covers.
  const api = apiUrl ? new URL(apiUrl) : null;
  const other = api ? ` ${api.origin} ${api.protocol === "https:" ? "wss:" : "ws:"}//${api.host}` : "";
  const policy = [
    "default-src 'self'",
    `connect-src 'self'${other}`,
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    plugins: [react(), contentSecurityPolicy(env.VITE_API_URL)],
    server: { port: 5173 },
    build: { chunkSizeWarningLimit: 2000 },
  };
});
