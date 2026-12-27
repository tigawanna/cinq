import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import type { LegalDocument } from "@/content/legal";

/** `[label](address)` becomes a link. The rest of the text is shown as it is. */
function RichText({ children }: { children: string }) {
  return children.split(/(\[[^\]]+\]\([^)]+\))/).map((part) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return part;
    return (
      <a key={part} href={link[2]}>
        {link[1]}
      </a>
    );
  });
}

export function LegalPage({
  document: { title, intro, updated, sections },
}: {
  document: LegalDocument;
}) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap max-w-[46rem] py-14 md:py-20">
        <h1 className="display text-4xl md:text-6xl">{title}</h1>
        <p className="mt-5 text-sm text-mist">Last updated on {updated}</p>
        <p className="mt-8 text-lg">
          <RichText>{intro}</RichText>
        </p>
        {sections.map(({ id, heading, body }) => (
          <section key={id} id={id} className="mt-12 scroll-mt-8">
            <h2 className="display text-xl md:text-2xl">{heading}</h2>
            {body.map((block) =>
              typeof block === "string" ? (
                <p key={block} className="mt-4">
                  <RichText>{block}</RichText>
                </p>
              ) : (
                <ul key={block[0]} className="mt-4 list-disc space-y-2 pl-5 marker:text-logo">
                  {block.map((item) => (
                    <li key={item}>
                      <RichText>{item}</RichText>
                    </li>
                  ))}
                </ul>
              ),
            )}
          </section>
        ))}
      </main>
      <SiteFooter />
    </>
  );
}
