import postgres from "postgres";

const make = () => postgres(process.env.DATABASE_URL || "postgres://localhost/none", {
  max: 10, idle_timeout: 60, onnotice() {},
  // Keep days as plain text such as "2026-12-24", so a time zone can never move them.
  types: { day: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } }
});
const store = globalThis as unknown as { gymSql?: ReturnType<typeof make> };
export const sql = (store.gymSql ??= make());
export type Tx = postgres.TransactionSql<{ day: string }>;

// All work on a gym's data goes through here. The database itself then hides every other gym's rows.
// `by` is the name saved next to new payments, discounts and expenses.
export function inGym<T>(gymId: string, work: (tx: Tx) => Promise<T>, by = ""): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select set_config('app.gym_id', ${gymId}, true), set_config('app.saved_by', ${by}, true)`;
    await tx`set local role gym_app`;
    return work(tx as unknown as Tx);
  }) as Promise<T>;
}
