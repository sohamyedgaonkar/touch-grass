import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";
export function connect(url) {
    return postgres(url, { onnotice: () => { } });
}
const folder = new URL("../migrations/", import.meta.url);
export async function migrate(sql) {
    await sql `create table if not exists public.migrations (name text primary key, at timestamptz default now())`;
    const done = new Set((await sql `select name from public.migrations`).map((r) => r.name));
    for (const name of (await readdir(folder)).filter((f) => f.endsWith(".sql")).sort()) {
        if (done.has(name))
            continue;
        const text = await readFile(new URL(name, folder), "utf8");
        await sql.begin(async (tx) => {
            await tx.unsafe(text);
            await tx `insert into public.migrations (name) values (${name})`;
        });
    }
}
