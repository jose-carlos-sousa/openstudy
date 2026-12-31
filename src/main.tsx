import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { applyTheme } from "./lib/settings.ts";

applyTheme();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
