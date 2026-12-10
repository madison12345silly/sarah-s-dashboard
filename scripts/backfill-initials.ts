// One-off: give every active client without a code the clinic's short code (KaLo), unique among
// active clients. Leaves codes that are already set alone. Prints counts only.
//   npx tsx --env-file=.env.local scripts/backfill-initials.ts
import pg from "pg";
import { assignInitials } from "../src/lib/format";

async function main() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("begin");
    const { rows } = await db.query(
      "select id, first_name, last_name, display_initials from public.clients where is_active for update",
    );
    const taken = rows
      .filter((r) => r.display_initials)
      .map((r) => r.display_initials as string);
    const codes = assignInitials(
      rows
        .filter((r) => !r.display_initials)
        .map((r) => ({ id: r.id, first: r.first_name, last: r.last_name })),
      taken,
    );
    for (const [id, code] of codes)
      await db.query(
        "update public.clients set display_initials = $2 where id = $1",
        [id, code],
      );
    await db.query("commit");
    console.log(`Codes set: ${codes.size}. Already had one: ${taken.length}.`);
  } catch (e) {
    await db.query("rollback");
    console.error(
      "Backfill failed; nothing was changed.",
      (e as { code?: string }).code ?? "",
    );
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
main();
