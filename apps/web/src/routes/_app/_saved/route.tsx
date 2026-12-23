import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_saved")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
