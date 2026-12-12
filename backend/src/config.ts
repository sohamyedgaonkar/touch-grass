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
  /**
   * Signs people in with just a phone number, so testing doesn't need codes. Anyone who can reach
   * the server can then sign in as anyone, so this stays off unless explicitly enabled.
   */
  skipLoginCode: (!production || devTools) && process.env.SKIP_LOGIN_CODE === "1",
};

/**
 * Other people needed nearby before the list is shown. With only a few it's easy to work out who's
 * who, so a lower number is for testing only.
 */
function crowdMinimum(): number {
  const agreed = 20;
  const testing = Number(process.env.CROWD_MINIMUM);
  return (!production || devTools) && Number.isInteger(testing) && testing >= 1 ? testing : agreed;
}

/** Product rules from docs/spec.md. All of these are starting guesses to tune with real usage. */
export const rules = {
  crowdMinimum: crowdMinimum(),
  maxRings: 11,
  ringKm: 0.92,
  listMaximum: 200,
  activeMinutes: 30,
  statusHours: 4,
  usernameChangeHours: 24,
  reappearMinutes: { min: 2, max: 10 },
  openingsPerDay: 20,
  searchesPerDay: 30,
  searchRequestsPerDay: 5,
  searchResults: 10,
  /** Distance is compared on a much coarser grid than the list: cells about 6 km across. */
  distanceResolution: 6,
  distanceRings: { nearby: 1, area: 4 },
  movesPerHour: 30,
  sessionDays: 30,
  codeMinutes: 10,
  codeAttempts: 5,
  codesPerHour: 5,
  codesPerHourPerIp: 20,
};
