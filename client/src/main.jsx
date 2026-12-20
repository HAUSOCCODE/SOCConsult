import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import { ErrorState } from "./components/UI";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import "./index.css";
// One route for the whole app; the pages are listed in App.jsx. This kind of router lets
// a page with unsaved text ask before it is left (see UnsavedChangesGuard).
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    ),
    errorElement: (
      <main className="mx-auto grid min-h-screen max-w-xl content-center px-4">
        <ErrorState message="This page could not be shown. Reload the page and try again." onRetry={() => window.location.reload()} />
      </main>
    ),
  },
]);
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
