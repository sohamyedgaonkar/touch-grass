import { buildApp } from "./app.js";
import { config, rules } from "./config.js";
import { connect, migrate } from "./db.js";
import { rememberCode } from "./dev.js";
if (config.production && !config.devTools)
    throw new Error("There is no SMS provider yet, so this can't run in production. See docs/spec.md.");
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
console.log(`The nearby list opens with ${rules.crowdMinimum} other people around.`);
if (config.skipLoginCode)
    console.log("Login codes are off: any phone number signs straight in.");
for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
        await app.close();
        await sql.end();
        process.exit(0);
    });
}
