import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="wrap flex min-h-[60vh] flex-col items-start justify-center gap-6 py-20"
      >
        <h1 className="display text-5xl md:text-7xl">This page is out of focus</h1>
        <p className="max-w-[48ch] text-lg text-mist">There is nothing at this address.</p>
        <Link to="/" className="button">
          Go to the front page
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
