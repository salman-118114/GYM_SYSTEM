// Invented sample data. No real people or phone numbers.
window.SAMPLE = {
  today: "2026-12-24", // fixed so every sample number agrees with the others
  // Money collected each day. Today's own total comes from `payments` below.
  thisMonth: [9500, 7000, 12500, 6000, 8500, 3000, 11000, 9000, 4500, 10500, 7500, 8000, 2500, 9500, 13000, 6500, 5500, 12000, 8500, 3500, 10000, 8500, 14200],
  lastMonth: [8000, 6500, 9000, 7500, 10000, 2500, 8000, 9500, 6000, 7000, 5500, 11000, 3000, 8500, 9000, 7500, 6000, 10500, 8000, 2500, 9500, 7000, 8500, 6500, 9000, 5000, 8000, 3500, 7500, 9000],
  // `day` is the date this month. Cash expenses come out of the drawer, so cash closing counts them.
  expenses: [
    { type: "Supplies", note: "Drinking water", amount: 350, mode: "Cash", day: 24 },
    { type: "Supplies", note: "Cleaning liquid", amount: 450, mode: "Cash", day: 22 },
    { type: "Supplies", note: "Tissue rolls", amount: 200, mode: "Cash", day: 20 },
    { type: "Supplies", note: "Towels", amount: 2000, mode: "UPI", day: 18 },
    { type: "Repairs", note: "Treadmill belt", amount: 5200, mode: "UPI", day: 12 },
    { type: "Electricity", note: "", amount: 14500, mode: "Bank", day: 10 },
    { type: "Rent", note: "", amount: 55000, mode: "Bank", day: 3 },
    { type: "Salaries", note: "3 trainers and front desk", amount: 62000, mode: "Bank", day: 1 }
  ],
  // Newest first. Each day starts with what was left in the drawer the day before.
  closings: [
    { day: 23, opening: 2000, cashIn: 3500, cashOut: 0, counted: 5500, leave: 2000, reason: "" },
    { day: 22, opening: 2000, cashIn: 2000, cashOut: 450, counted: 3450, leave: 2000, reason: "Wrong change given" },
    { day: 21, opening: 2000, cashIn: 4000, cashOut: 0, counted: 6000, leave: 2000, reason: "" },
    { day: 20, opening: 2000, cashIn: 1500, cashOut: 200, counted: 3300, leave: 2000, reason: "" },
    { day: 19, opening: 2000, cashIn: 3000, cashOut: 0, counted: 5000, leave: 2000, reason: "" }
  ],
  reminded: [], // which reminders were opened, as "list-memberId"
  // Totals the reports need for days whose single payments are not in this sample.
  report: {
    modesBeforeToday: { UPI: 118200, Cash: 41500, Card: 31000 },
    lastMonth: { joined: 14, plansEnded: 50, renewed: 36, expenses: { Salaries: 62000, Rent: 55000, Electricity: 13200, Repairs: 2500, Supplies: 3100 } },
    visitsByWeekday: { Monday: 92, Tuesday: 88, Wednesday: 85, Thursday: 80, Friday: 76, Saturday: 64, Sunday: 31 }
  },
  members: { joined: 18, plansEnded: 52, renewed: 41, lastMonthRenewalRate: 72 },
  // Used below to make the right number of members on each plan.
  plans: [
    { name: "Monthly", count: 96 },
    { name: "Quarterly", count: 68 },
    { name: "Half-yearly", count: 21 },
    { name: "Yearly", count: 27 }
  ],
  // Check-ins per hour from 5 am. The gym closes at 10 pm; null means not yet.
  hours: { from: 5, counts: [4, 9, 11, 7, 4, 2, 1, 0, 0, 1, 1, 3, 7, 10, 8, null, null] },
  payments: [
    { id: 21, name: "Karan Mehta", amount: 2500, mode: "UPI" },
    { id: 26, name: "Divya Nair", amount: 1500, mode: "Cash" },
    { id: 27, name: "Imran Shaikh", amount: 1500, mode: "UPI" },
    { id: 23, name: "Sneha Reddy", amount: 7000, mode: "Card" },
    { id: 28, name: "Arjun Das", amount: 4000, mode: "UPI" }
  ],
  // Newest first. `amount` is what was taken off, `full` is the usual price, `day` is the date this month.
  discounts: [
    { id: 21, name: "Karan Mehta", plan: "Quarterly", on: "renewal", full: 4000, amount: 500, reason: "Festival offer", day: 22 },
    { id: 24, name: "Gaurav Singh", plan: "Monthly", on: "joining", full: 1500, amount: 300, reason: "Student", day: 20 },
    { id: 25, name: "Meera Pillai", plan: "Monthly", on: "renewal", full: 1500, amount: 200, reason: "Friend or family", day: 13 }
  ],
  due: [
    { id: 1, name: "Rohit Verma", plan: "Quarterly", amount: 2500, days: 18 },
    { id: 2, name: "Fatima Khan", plan: "Yearly", amount: 6000, days: 11 },
    { id: 3, name: "Vikram Rao", plan: "Monthly", amount: 1500, days: 6 },
    { id: 4, name: "Neha Joshi", plan: "Quarterly", amount: 1800, days: 3 }
  ],
  // `at` is minutes after midnight.
  checkins: [
    { id: 3, at: 1182 },
    { id: 21, at: 1176 },
    { id: 25, at: 1171 },
    { id: 6, at: 1160 },
    { id: 23, at: 1154 },
    { id: 24, at: 1142 }
  ],
  // `endsIn` is days until the plan ends. `seen` is days since the last visit. `code` is random and is the only thing inside a member's QR.
  people: [
    { id: 1, name: "Rohit Verma", plan: "Quarterly", endsIn: 55, seen: 2, code: "UUZAPGEG53CG" },
    { id: 2, name: "Fatima Khan", plan: "Yearly", endsIn: 310, seen: 1, code: "3FJSB6NK4KXS" },
    { id: 3, name: "Vikram Rao", plan: "Monthly", endsIn: 12, seen: 0, code: "CNU23UY5ERZN" },
    { id: 4, name: "Neha Joshi", plan: "Quarterly", endsIn: 70, seen: 4, code: "QGBAUK2MPND9" },
    { id: 5, name: "Aditya Kulkarni", plan: "Monthly", endsIn: 0, seen: 1, code: "JS98NFZV8A4A" },
    { id: 6, name: "Pooja Iyer", plan: "Quarterly", endsIn: 1, seen: 0, code: "VS3JK6ZF963K" },
    { id: 7, name: "Sameer Ali", plan: "Monthly", endsIn: 3, seen: 3, code: "9DMJ9NQ5EAH9" },
    { id: 8, name: "Ananya Ghosh", plan: "Half-yearly", endsIn: 5, seen: 2, code: "88GPV2CZP9H3" },
    { id: 9, name: "Manish Patel", plan: "Monthly", endsIn: 7, seen: 5, code: "Q69DPZEPGGTF" },
    { id: 10, name: "Lakshmi Menon", plan: "Yearly", endsIn: 140, seen: 19, code: "78UN6WS6DTT9" },
    { id: 11, name: "Farhan Qureshi", plan: "Quarterly", endsIn: 33, seen: 14, code: "FRMPHNVGPDXY" },
    { id: 12, name: "Ritu Sharma", plan: "Monthly", endsIn: 15, seen: 11, code: "9GNJ2UV4FDQN" },
    { id: 13, name: "Dev Malhotra", plan: "Quarterly", endsIn: 41, seen: 8, code: "P4U4FZBFPKSP" },
    { id: 21, name: "Karan Mehta", plan: "Quarterly", endsIn: 88, seen: 0, code: "CKXPSX8GPS3V" },
    { id: 22, name: "Yusuf Ansari", plan: "Monthly", endsIn: -4, seen: 4, code: "KX9S3JRW7Y5B" },
    { id: 23, name: "Sneha Reddy", plan: "Half-yearly", endsIn: 180, seen: 0, code: "4QKPYA6JDRVW" },
    { id: 24, name: "Gaurav Singh", plan: "Monthly", endsIn: 26, seen: 0, code: "TJZJV9P24GMB" },
    { id: 25, name: "Meera Pillai", plan: "Monthly", endsIn: 19, seen: 0, code: "TND7JGDQ9DCV" },
    { id: 26, name: "Divya Nair", plan: "Monthly", endsIn: 30, seen: 0, code: "H7QKX3WMB9TR" },
    { id: 27, name: "Imran Shaikh", plan: "Monthly", endsIn: 30, seen: 0, code: "Z4NEP8VCJ6GY" },
    { id: 28, name: "Arjun Das", plan: "Quarterly", endsIn: 90, seen: 0, code: "R5DWT2AFU8KM" }
  ]
};

// Everyone else, so the members list has the same 212 active members and 11 who left as the dashboard.
// The names are made up by combining two lists. The numbers come from a fixed seed, so they never change.
(() => {
  const FIRST = ["Aarav", "Aisha", "Bhavna", "Chirag", "Deepa", "Eshan", "Gauri", "Harsh", "Isha", "Jatin", "Kavya", "Kunal", "Leela", "Mohit", "Nandini", "Nikhil", "Omkar", "Priya", "Rahul", "Salma", "Tanvi", "Uday", "Varun", "Zara"];
  const LAST = ["Agarwal", "Bhat", "Chauhan", "Desai", "Fernandes", "Gupta", "Hegde", "Jain", "Kapoor", "Mishra", "Naidu", "Pandey", "Saxena", "Thomas"];
  const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let seed = 20261224;
  const pick = (from, to) => { seed = (seed * 48271) % 2147483647; return from + (seed % (to - from + 1)); };
  const { people, plans, members } = window.SAMPLE;
  const longest = { Monthly: 29, Quarterly: 89, "Half-yearly": 179, Yearly: 364 };
  let made = 0;
  const add = (plan, endsIn, seen) => {
    const name = `${FIRST[made % FIRST.length]} ${LAST[(made + Math.floor(made / FIRST.length)) % LAST.length]}`;
    people.push({ id: 101 + made++, name, plan, endsIn, seen, code: Array.from({ length: 12 }, () => LETTERS[pick(0, 30)]).join("") });
  };
  for (const { name, count } of plans) {
    const missing = count - people.filter((p) => p.plan === name && p.endsIn >= 0).length;
    // Never ending within 7 days or absent, because the dashboard already lists all of those by name.
    for (let i = 0; i < missing; i++) add(name, pick(8, longest[name]), pick(0, 6));
  }
  const left = members.plansEnded - members.renewed - people.filter((p) => p.endsIn < 0).length;
  for (let i = 0; i < left; i++) { const days = pick(6, 23); add("Monthly", -days, days + pick(0, 4)); }
  delete window.SAMPLE.plans; // from here on, counts always come from the people themselves
})();
