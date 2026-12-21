import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { previewPathRewrite } from "@/lib/preview-path-prefix";
import { routeTree } from "./routeTree.gen";

function Opening() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f3f6fa",
        color: "#0e2a4a",
        fontFamily: "sans-serif",
        padding: 24,
      }}
    >
      <p style={{ fontSize: 18, fontWeight: 700 }}>Opening USSDUHSS…</p>
    </main>
  );
}

export function getRouter() {
  return createRouter({
    routeTree,
    rewrite: previewPathRewrite(),
    defaultErrorComponent: AppErrorComponent,
    defaultPendingComponent: Opening,
    defaultPendingMs: 800,
  });
}
