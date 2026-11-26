import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nProvider } from "./i18n";
import { AccessProvider } from "./access";
import { App } from "./App";
import "./tokens.css";
import "./app2.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <AccessProvider>
        <App />
      </AccessProvider>
    </I18nProvider>
  </StrictMode>,
);
