// The product's own name and contact details. Change them here and they change everywhere.
export const PRODUCT = "Racklane";
export const SITE_URL = (process.env.SITE_URL || "http://localhost:4173").replace(/\/$/, "");
export const SUPPORT_WHATSAPP = (process.env.SUPPORT_WHATSAPP || "").replace(/\D/g, "");
export const TRIAL_DAYS = 7;
// What the website shows, in rupees. Custom is priced for each gym, so it has no price here.
export const PRICES = { basic: { month: 499, year: 4999, setup: 0 }, premium: { month: 999, year: 9999, setup: 2499 } };
