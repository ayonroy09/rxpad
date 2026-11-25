import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import "./app.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <Toaster richColors position="top-center" />
  </>,
);
