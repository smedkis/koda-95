import { buildOrganizationJsonLd } from "@/lib/seo/organization-jsonld";

// schema.org EducationEvent for a single termin — lets Google show date,
// price and location directly in search results instead of just a link.
// Never asserts a specific street address or price we don't actually have:
// zacetna termini with no fixed location/price omit those fields rather
// than guessing, since a wrong fact in structured data is worse than a
// missing one.
export function buildTerminJsonLd({
  title,
  description,
  dateISO,
  startTime,
  endTime,
  address,
  priceEur,
  url,
}: {
  title: string;
  description: string;
  dateISO: string;
  startTime: string | null;
  endTime: string | null;
  address?: string;
  priceEur: number | null;
  url: string;
}) {
  const startDate = startTime ? `${dateISO}T${startTime.slice(0, 5)}:00` : dateISO;
  const endDate = endTime ? `${dateISO}T${endTime.slice(0, 5)}:00` : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "EducationEvent",
    name: title,
    description,
    startDate,
    endDate,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: address
      ? { "@type": "Place", name: address, address }
      : { "@type": "Place", name: "Po dogovoru z organizatorjem" },
    // The same node (same @id, same data) as the company on the program
    // pages, so Google sees one consistent organisation everywhere.
    organizer: buildOrganizationJsonLd(),
    offers:
      priceEur !== null
        ? {
            "@type": "Offer",
            price: priceEur,
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
            url,
          }
        : undefined,
    url,
  };
}
