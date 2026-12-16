import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MenuBar } from "@/menubar/MenuBar";
import "@/styles.css";

// Inside the Mac app the window is glass; the page lets it show through.
if ("__TAURI_INTERNALS__" in window) document.documentElement.classList.add("native");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MenuBar />
  </StrictMode>,
);
