import React from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import { applyTheme } from "./settings";
import "./index.css";

// Windows no da el foco al widget por sí solo (ver src-tauri/src/desktop.rs).
window.addEventListener("pointerdown", () => void invoke("focus_widget"), true);

const root = ReactDOM.createRoot(document.getElementById("root")!);
// Primero el color, para que no se vea un destello verde al abrir.
void applyTheme()
  .catch(console.error)
  .then(() =>
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    ),
  );
