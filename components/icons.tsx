const PATHS = {
  calendar: "M4 6h16v14H4zM4 10.500h16M8 3.500v4M16 3.500v4M9 15l2 2 4-4", person: "M12 4a4 4 0 100 8 4 4 0 000-8zM4.500 20.500c0-4 3.500-6 7.500-6s7.500 2 7.500 6",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", scan: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 12l3 3 5-6", rupee: "M7 4h10M7 8h10M7 4c8 0 8 9 0 9l8 7", menu: "M4 7h16M4 12h16M4 17h16",
  people: "M9 4.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 010 6.500M18 14.500c2.300.8 3.500 2.800 3.500 5.500",
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", plus: "M12 5v14M5 12h14", check: "M5 12.500l4.500 4.500L19 7.500", warn: "M12 5v9M12 18.500v.5", cross: "M7 7l10 10M17 7L7 17",
  search: "M11 4.500a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM16 16l4 4", cash: "M3 7h18v10H3zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  chart: "M4 4v16h16M9 16v-4M13 16V8M17 16v-6", sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", swap: "M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7", out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  phone: "M6 3.500h3.500l1.700 4.500-2.200 1.700a11 11 0 005.300 5.300l1.700-2.200 4.500 1.700V18a2.500 2.500 0 01-2.700 2.500A15.500 15.500 0 013.500 6.200 2.500 2.500 0 016 3.500z", weight: "M7 6v12M17 6v12M3.500 9v6M20.500 9v6M7 12h10", pause: "M12 3a9 9 0 100 18 9 9 0 000-18zM9.500 9v6M14.500 9v6",
  chat: "M4 5h16v11H11l-5 4v-4H4z", edit: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
