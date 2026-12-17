const production = process.env.NODE_ENV === "production";
const devTools = process.env.DEV_TOOLS !== "0";
function required(name, localDefault) {
    const value = process.env[name];
    if (value)
        return value;
    if (production && !devTools)
        throw new Error(`${name} must be set in production`);
    return localDefault;
}
export const config = {
    production,
    port: Number(process.env.PORT ?? 8080),
    databaseUrl: required("DATABASE_URL", "postgres://touchgrass:local-only@127.0.0.1:5440/touchgrass"),
    hashSecret: required("HASH_SECRET", "touch-grass-demo-secret"),
    webOrigin: process.env.WEB_ORIGIN ?? (production ? "" : "http://localhost:5190"),
    devTools,
    skipLoginCode: !production && process.env.SKIP_LOGIN_CODE === "1",
};
function crowdMinimum() {
    const agreed = 1;
    const testing = Number(process.env.CROWD_MINIMUM);
    return Number.isInteger(testing) && testing >= 1 ? testing : agreed;
}
export const rules = {
    crowdMinimum: crowdMinimum(),
    listMaximum: 20,
    activeMinutes: 30,
    statusHours: 4,
    usernameChangeHours: 24,
    reappearMinutes: { min: 2, max: 10 },
    openingsPerDay: 20,
    searchesPerDay: 30,
    searchRequestsPerDay: 5,
    searchResults: 10,
    movesPerHour: 30,
    sessionDays: 365,
    codeMinutes: 10,
    codeAttempts: 5,
    codesPerHour: 5,
    codesPerHourPerIp: 20,
};