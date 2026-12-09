import { CtaBanner } from "./_landing/cta-banner";
import { Hero } from "./_landing/hero";
import { telegramUrl } from "./_landing/links";
import { OwnerSection } from "./_landing/owner-section";
import { SiteFooter } from "./_landing/site-footer";
import { SiteHeader } from "./_landing/site-header";
import { Steps } from "./_landing/steps";
import { TechStack } from "./_landing/tech-stack";
import { UseCases } from "./_landing/use-cases";

// Landing de producto. Cada sección vive en su archivo dentro de _landing/
// (la carpeta con "_" es privada: Next no la convierte en una página).
export default function Home() {
  const telegram = telegramUrl();
  return (
    <>
      <SiteHeader telegram={telegram} />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pt-8 pb-10 sm:gap-24 lg:pt-14">
        <Hero telegram={telegram} />
        <OwnerSection />
        <Steps />
        <section className="grid gap-4 lg:grid-cols-2">
          <UseCases />
          <TechStack />
        </section>
        <CtaBanner telegram={telegram} />
        <SiteFooter />
      </main>
    </>
  );
}
