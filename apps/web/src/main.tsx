import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { StoreProvider } from "./store";
import { App } from "./App";
import { SERVER_URL } from "./lib/api";
import { ensureUserCode } from "./lib/user";
import "./index.css";

// Pairing code first, so the very first request already belongs to this user.
void ensureUserCode(SERVER_URL).finally(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter>
        <StoreProvider>
          <App />
        </StoreProvider>
      </BrowserRouter>
    </StrictMode>,
  ),
);
