import { buildApp } from "./app.ts";
import { config } from "./config.ts";
import { connect, migrate } from "./db.ts";
import { rememberCode } from "./dev.ts";

if (config.production && !config.devTools) throw new Error("There is no SMS provider yet, so this can't run in production. See docs/spec.md.");

const sql = connect(config.databaseUrl);
await migrate(sql);
const app = await buildApp(sql, {
  sendCode: (phone, code) => {
    rememberCode(code);
    console.log(`Login code for ${phone}: ${code}`);
  },
});
const host = process.env.HOST ?? "0.0.0.0";
await app.listen({ port: config.port, host });
console.log(`Server ready on http://${host}:${config.port}${config.devTools ? " (developer tools on)" : ""}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    await sql.end();
    process.exit(0);
  });
}
