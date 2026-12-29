// The product's own name and contact details. Change them here and they change everywhere.
export const PRODUCT = "Racklane";
export const SITE_URL = (process.env.SITE_URL || "http://localhost:4173").replace(/\/$/, "");
export const SUPPORT_WHATSAPP = (process.env.SUPPORT_WHATSAPP || "").replace(/\D/g, "");
export const TRIAL_DAYS = 7;
// What the website shows, in rupees. Setup is free with a yearly plan. Custom is priced for each gym, so it has no price here.
export const PRICES = { basic: { month: 799, quarter: 2199, half: 3999, year: 6999, setup: 0 }, premium: { month: 1199, quarter: 3299, half: 5999, year: 9999, setup: 2499 } };
