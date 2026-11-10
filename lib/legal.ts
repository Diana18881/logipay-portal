// Seller details for Impressum, Datenschutz, AGB and AVV come from environment variables,
// so the texts never contain made-up data. Missing values are shown as visible placeholders.

function value(name: string, placeholder: string) {
  return process.env[name]?.trim() || `[${placeholder}]`;
}

export function sellerDetails() {
  return {
    company: value("LEGAL_COMPANY", "Firmenname / Name des Anbieters"),
    representative: value("LEGAL_REPRESENTATIVE", "Vertretungsberechtigte Person"),
    street: value("LEGAL_STREET", "Straße und Hausnummer"),
    city: value("LEGAL_CITY", "PLZ und Ort"),
    country: process.env.LEGAL_COUNTRY?.trim() || "Deutschland",
    email: value("LEGAL_EMAIL", "E-Mail-Adresse"),
    // Optional: a phone number and a VAT ID are only shown when they exist (small businesses may have no USt-IdNr.).
    phone: process.env.LEGAL_PHONE?.trim() || "",
    vatId: process.env.LEGAL_VAT_ID?.trim() || "",
    register: process.env.LEGAL_REGISTER?.trim() || "",
    complete: Boolean(process.env.LEGAL_COMPANY && process.env.LEGAL_STREET && process.env.LEGAL_CITY && process.env.LEGAL_EMAIL),
  };
}

export function contactEmail() {
  return process.env.LEGAL_EMAIL?.trim() || "";
}
