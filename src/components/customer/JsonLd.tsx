// Données lues par Google (prix, disponibilité). « < » est échappé : un nom de produit ne peut pas fermer la balise.
export default function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }} />;
}
