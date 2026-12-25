// Everything that differs between clients lives here. The screens never change.
// These are the starting values: the owner can change them on the Settings page.
// Colours, fonts and corner shapes for each gym are in themes.css under the same id.
window.GYMS = {
  iron: {
    name: "Iron Yard",
    mark: "IY",
    // graceDays: how long after expiry a member may still walk in.
    // repeatScanHours: a second scan within this time is flagged.
    rules: { absentAfterDays: 7, graceDays: 0, repeatScanHours: 2 },
    // Shown when adding a member. `days` is also what a renewal adds.
    plans: [
      { name: "Monthly", days: 30, price: 1500 },
      { name: "Quarterly", days: 90, price: 4000 },
      { name: "Half-yearly", days: 180, price: 7000 },
      { name: "Yearly", days: 365, price: 12000 }
    ],
    // "Other", with a note, is always added at the end.
    discountReasons: ["Student", "Friend or family", "Festival offer", "Couple or group"],
    messages: {
      joined: "Hi {first}, welcome to {gym}! Your {plan} plan is valid until {date}. Show this QR at the gate to check in: {link}",
      resend: "Hi {first}, here is your check-in QR for {gym}. Open this link and show it at the gate: {link}",
      due: "Hi {first}, ₹{amount} is pending on your {plan} plan at {gym}. You can pay by UPI or at the desk. Thanks!",
      expiring: "Hi {first}, your {plan} plan at {gym} ends {when}. Renew for ₹{amount} and keep your streak going.",
      absent: "Hi {first}, we haven't seen you at {gym} for {days} days. Everything okay? Tell us when you're coming and we'll plan a session.",
      ended: "Hi {first}, your {plan} plan at {gym} ended on {date}. Come back any time: it is ₹{amount} to start again."
    }
  },
  tula: {
    name: "Tula Fitness",
    mark: "Tu",
    rules: { absentAfterDays: 10, graceDays: 5, repeatScanHours: 2 },
    // Shown when adding a member. `days` is also what a renewal adds.
    plans: [
      { name: "Monthly", days: 30, price: 1500 },
      { name: "Quarterly", days: 90, price: 4000 },
      { name: "Half-yearly", days: 180, price: 7000 },
      { name: "Yearly", days: 365, price: 12000 }
    ],
    // "Other", with a note, is always added at the end.
    discountReasons: ["Student", "Friend or family", "Festival offer", "Couple or group"],
    messages: {
      joined: "Namaste {first}, welcome to {gym}! Your {plan} plan is valid until {date}. Please show this QR at the gate when you visit: {link}",
      resend: "Namaste {first}, here is your check-in QR for {gym}. Please open this link and show it at the gate: {link}",
      due: "Namaste {first}, a gentle reminder that ₹{amount} is pending for your {plan} plan at {gym}. Pay whenever you visit next.",
      expiring: "Namaste {first}, your {plan} plan at {gym} ends {when}. Renewal is ₹{amount}. Shall we continue it for you?",
      absent: "Namaste {first}, it has been {days} days since your last visit to {gym}. We'd love to see you back. Need a different time slot?",
      ended: "Namaste {first}, your {plan} plan at {gym} ended on {date}. We would love to have you back. It is ₹{amount} to restart."
    }
  }
};
