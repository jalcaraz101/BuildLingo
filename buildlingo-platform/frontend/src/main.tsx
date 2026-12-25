import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { createQueryClient } from "./api/queries";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Loading } from "./components/ui";
import { LanguageProvider } from "./state/language";
import { LearnerProvider } from "./state/learner";
import { SessionProvider } from "./state/session";
import { ToastProvider } from "./state/toast";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={createQueryClient()}>
        <BrowserRouter>
          <ToastProvider>
            <SessionProvider fallback={<Loading />}>
              <LanguageProvider>
                <LearnerProvider>
                  <App />
                </LearnerProvider>
              </LanguageProvider>
            </SessionProvider>
          </ToastProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
