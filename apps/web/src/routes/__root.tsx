import paginationCss from "#/components/pagination/pagination.css?url";
import {
  TanstackQueryProvider,
  getTanstackQueryContext,
} from "#/lib/tanstack/query/query-provider";
import { ErrorPage } from "#/routes/-components/ErrorPage";
import { NotFoundPage } from "#/routes/-components/NotFoundPage";
import appCss from "#/styles.css?url";
import { AppConfig } from "#/utils/system";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/tanstack/router/theme-provider";
import type { QueryClient } from "@tanstack/react-query";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const AppDevtools = import.meta.env.DEV
  ? lazy(() =>
      import("#/lib/tanstack/devtools/app-devtools").then((module) => ({
        default: module.AppDevtools,
      })),
    )
  : null;

interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  errorComponent: ErrorPage,
  notFoundComponent: NotFoundPage,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: AppConfig.name },
      { name: "description", content: AppConfig.description },
      { property: "og:type", content: "website" },
      { property: "og:title", content: AppConfig.name },
      { property: "og:description", content: AppConfig.description },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: paginationCss },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.png", type: "image/png", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  const { queryClient } = getTanstackQueryContext();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-background font-sans wrap-anywhere text-foreground antialiased">
        <ThemeProvider storageKey={AppConfig.themeStorageKey}>
          <TanstackQueryProvider queryClient={queryClient}>
            <TooltipProvider>
              <Outlet />
              <Toaster />
            </TooltipProvider>
            {AppDevtools ? (
              <Suspense fallback={null}>
                <AppDevtools />
              </Suspense>
            ) : null}
          </TanstackQueryProvider>
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
