const production = process.env.NODE_ENV === "production";
const devTools = process.env.DEV_TOOLS !== "0";

function required(name: string, localDefault: string): string {
  const value = process.env[name];
  if (value) return value;
  if (production && !devTools) throw new Error(`${name} must be set in production`);
  return localDefault;
}

export const config = {
  production,
  port: Number(process.env.PORT ?? 8080),
  databaseUrl: required("DATABASE_URL", "postgres://touchgrass:local-only@127.0.0.1:5440/touchgrass"),
  /** Keys the hashes of phone numbers and login codes, so a leaked database can't be reversed by guessing. */
  hashSecret: required("HASH_SECRET", "touch-grass-demo-secret"),
  webOrigin: process.env.WEB_ORIGIN ?? (production ? "" : "http://localhost:5190"),
  /** Fake users and shortcuts. Enabled for the live demo unless DEV_TOOLS=0. */
  devTools,
};

/** Product rules from docs/spec.md. All of these are starting guesses to tune with real usage. */
export const rules = {
  crowdMinimum: 20,
  maxRings: 11,
  ringKm: 0.92,
  listMaximum: 200,
  activeMinutes: 30,
  statusHours: 4,
  usernameChangeHours: 24,
  reappearMinutes: { min: 2, max: 10 },
  openingsPerDay: 20,
  movesPerHour: 30,
  sessionDays: 30,
  codeMinutes: 10,
  codeAttempts: 5,
  codesPerHour: 5,
  codesPerHourPerIp: 20,
};
