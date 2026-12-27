import { lightsScript } from "@/lib/lights";
import appCss from "@/styles.css?url";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  useRouterState,
} from "@tanstack/react-router";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.png", type: "image/png", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  // 404.html is shown at other addresses than its own, so the router would not recognise it. Its links work without.
  const isStatic = useRouterState({ select: (state) => state.location.pathname === "/404" });
  return (
    // The script below sets data-theme before React starts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lightsScript }} />
        <HeadContent />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to the content
        </a>
        <Outlet />
        {isStatic ? null : <Scripts />}
      </body>
    </html>
  );
}
