import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { App } from "@/App";
import { queryClient } from "@/lib/queryClient";
import { SessionProvider } from "@/lib/session";
import "@/styles.css";

// Inside the Mac app the window is glass; the page lets it show through.
if ("__TAURI_INTERNALS__" in window) document.documentElement.classList.add("native");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
