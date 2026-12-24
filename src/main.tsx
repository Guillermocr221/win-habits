import React from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import "./index.css";

// Windows no da el foco al widget por sí solo (ver src-tauri/src/desktop.rs).
window.addEventListener("pointerdown", () => void invoke("focus_widget"), true);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
