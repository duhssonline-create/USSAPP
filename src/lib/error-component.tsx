import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";
const RELOAD_KEY = "uss-reload-once";

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return FALLBACK_MESSAGE;
}

function staleAsset(error: unknown) {
  const message = errorMessage(error);
  return /dynamically imported module|module script failed|Failed to fetch|Loading chunk|preload/i.test(message);
}

function reloadOnce() {
  if (sessionStorage.getItem(RELOAD_KEY) === "1") return;
  sessionStorage.setItem(RELOAD_KEY, "1");
  window.location.reload();
}

export function StaleAssetReload() {
  useEffect(() => {
    const timer = window.setTimeout(() => sessionStorage.removeItem(RELOAD_KEY), 8000);
    const onPreload = (event: Event) => {
      event.preventDefault();
      reloadOnce();
    };
    window.addEventListener("vite:preloadError", onPreload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("vite:preloadError", onPreload);
    };
  }, []);
  return null;
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  useEffect(() => {
    if (staleAsset(error)) reloadOnce();
  }, [error]);

  return (
    <main
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">
        {staleAsset(error) ? "The page is out of date. Reload it." : errorMessage(error)}
      </p>
      <button
        type="button"
        className="mt-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
        onClick={() => {
          sessionStorage.removeItem(RELOAD_KEY);
          window.location.reload();
        }}
      >
        Reload
      </button>
    </main>
  );
}