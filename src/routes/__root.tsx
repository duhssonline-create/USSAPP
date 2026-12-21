import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { StaleAssetReload } from "@/lib/error-component";
import appCss from "../styles.css?url";

const APP_NAME = "USSDUHSS";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "description", content: "Daily USS practice for Class 7 — Malayalam and English." },
      { name: "theme-color", content: "#0e2a4a" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
    scripts: [
      {
        children: `(function(){var k="uss-reload-once";function paint(){var b=document.body;if(!b)return;b.innerHTML='<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f3f6fa;color:#0e2a4a;font-family:sans-serif;padding:24px;text-align:center"><div><h1 style="font-size:22px;margin:0">The page did not finish loading</h1><p style="margin:8px 0 0">The last update is ready. Reload once.</p><button style="margin-top:16px;background:#0e2a4a;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-weight:700" onclick="location.reload()">Reload</button></div></main>'}function recover(){try{var s=sessionStorage.getItem(k);if(s==="1"||s==="2"){sessionStorage.setItem(k,"2");paint();return}sessionStorage.setItem(k,"1");location.reload()}catch(e){paint()}}window.addEventListener("vite:preloadError",function(e){e.preventDefault();recover()});window.addEventListener("unhandledrejection",function(e){var m=String(e.reason&&(e.reason.message||e.reason)||"");if(m.indexOf("dynamically imported module")<0&&m.indexOf("module script failed")<0&&m.indexOf("Importing a module script failed")<0&&m.indexOf("Failed to fetch dynamically imported module")<0)return;e.preventDefault();recover()});})();`,
      },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <StaleAssetReload />
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
