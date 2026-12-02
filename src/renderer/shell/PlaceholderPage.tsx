import './PlaceholderPage.css';

// A page whose content comes in a later phase (D50): Builds (phase 7) and Models (phase 8). Its title and one line.

export interface PlaceholderPageProps {
  /** The page title, for example "Builds". */
  title: string;
}

export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <section className="placeholder-page" aria-labelledby="placeholder-page-title">
      <h1 id="placeholder-page-title" className="placeholder-page__title">
        {title}
      </h1>
      <p className="placeholder-page__text">This page comes in a later phase.</p>
    </section>
  );
}
