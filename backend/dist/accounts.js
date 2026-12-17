import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { config, rules } from "./config.js";
import { UserError } from "./errors.js";
import { withinLimit } from "./limits.js";
import { randomName } from "./names.js";
import { addProfileAlias, finishVerification, realPerson, requestVerification } from "./profiles.js";
const CITY_ALIASES = {
    bangalore: "Bengaluru",
    bombay: "Mumbai",
    calcutta: "Kolkata",
    madras: "Chennai",
    "new york city": "New York",
    nyc: "New York",
};
export function normaliseCity(input) {
    const clean = input.normalize("NFC").trim().replace(/\s+/g, " ");
    if (clean.length < 2 || clean.length > 80 || !/^\p{L}[\p{L}\p{M}\s.'’-]*$/u.test(clean)) {
        throw new UserError(422, "city", "Enter a valid city name.");
    }
    return CITY_ALIASES[clean.toLowerCase()] ?? clean;
}
function isPublicIp(ip) {
    const clean = ip.replace(/^::ffff:/, "");
    if (!clean || clean === "::1" || clean.startsWith("127.") || clean.startsWith("10.") || clean.startsWith("192.168."))
        return false;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(clean))
        return false;
    return true;
}
export async function detectCity(ip, headers) {
    const cfHeader = headers["cf-ipcity"];
    const rawHeader = Array.isArray(cfHeader) ? cfHeader[0] : cfHeader;
    if (rawHeader) {
        try {
            const decoded = decodeURIComponent(rawHeader);
            return { city: normaliseCity(decoded), source: "header" };
        }
        catch {
        }
    }
    const forwarded = headers["x-forwarded-for"];
    const cfIp = headers["cf-connecting-ip"];
    const candidates = [
        Array.isArray(cfIp) ? cfIp[0] : cfIp,
        ...(Array.isArray(forwarded) ? forwarded : [forwarded]).flatMap((v) => (v ?? "").split(",")).map((s) => s.trim()),
        ip,
    ].filter((v) => Boolean(v));
    const cleanIp = candidates.map((c) => c.replace(/^::ffff:/, "")).find(isPublicIp);
    if (!cleanIp)
        return { city: null, source: "none" };
    for (const url of [
        `https://ipwho.is/${encodeURIComponent(cleanIp)}`,
        `https://freeipapi.com/api/json/${encodeURIComponent(cleanIp)}`,
    ]) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
            if (!res.ok)
                continue;
            const data = (await res.json());
            if (data.success === false)
                continue;
            const candidate = data.cityName ?? data.city;
            if (candidate)
                return { city: normaliseCity(candidate), source: "ip" };
        }
        catch {
        }
    }
    return { city: null, source: "none" };
}
export const hash = (kind, value) => createHmac("sha256", config.hashSecret).update(`${kind}:${value}`).digest();
export function normalisePhone(input) {
    const phone = input.replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
        throw new UserError(422, "phone", "Enter your full number with the country code, for example +44 7700 900123.");
    }
    return phone;
}
export async function requestCode(sql, phone) {
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const key = hash("phone", phone);
    const rows = await sql `
    insert into identity.login_codes as c (phone_hmac, code_hash, expires_at)
    values (${key}, ${hash("code", phone + code)}, now() + make_interval(mins => ${rules.codeMinutes}))
    on conflict (phone_hmac) do update set
      code_hash = excluded.code_hash,
      expires_at = excluded.expires_at,
      attempts = 0,
      sent_at = now(),
      window_started_at = case when c.window_started_at < now() - interval '1 hour' then now() else c.window_started_at end,
      sent_in_window = case when c.window_started_at < now() - interval '1 hour' then 1 else c.sent_in_window + 1 end
    where c.window_started_at < now() - interval '1 hour' or c.sent_in_window < ${rules.codesPerHour}
    returning 1`;
    if (rows.length === 0)
        throw new UserError(429, "too_many_codes", "That's too many codes for this number. Try again in an hour.");
    return code;
}
export async function verifyCode(sql, phone, code) {
    const key = hash("phone", phone);
    const [row] = await sql `
    update identity.login_codes set attempts = attempts + 1
    where phone_hmac = ${key} and expires_at > now() and attempts < ${rules.codeAttempts}
    returning code_hash`;
    if (!row || !timingSafeEqual(row.code_hash, hash("code", phone + code))) {
        throw new UserError(401, "wrong_code", "That code is wrong or has expired. Check it, or ask for a new one.");
    }
    await sql `update identity.login_codes set expires_at = now() where phone_hmac = ${key}`;
    return signInWithPhone(sql, phone);
}
export async function signInWithPhone(sql, phone) {
    const [account] = await sql `
    insert into identity.accounts (phone_hmac) values (${hash("phone", phone)})
    on conflict (phone_hmac) do update set phone_hmac = excluded.phone_hmac returning id`;
    return createSession(sql, account.id);
}
export async function createSession(sql, accountId) {
    const token = randomBytes(32).toString("base64url");
    await sql `insert into identity.sessions (token_hash, account_id, expires_at)
    values (${hash("session", token)}, ${accountId}, now() + make_interval(days => ${rules.sessionDays}))`;
    return token;
}
export async function accountForToken(sql, token) {
    if (!token)
        return null;
    const [row] = await sql `
    update identity.sessions
    set expires_at = case
      when expires_at < now() + make_interval(days => ${rules.sessionDays - 30})
        then now() + make_interval(days => ${rules.sessionDays})
      else expires_at
    end
    where token_hash = ${hash("session", token)} and expires_at > now()
    returning account_id`;
    return row?.account_id ?? null;
}
export async function endSession(sql, token) {
    await sql `delete from identity.sessions where token_hash = ${hash("session", token)}`;
}
export async function getMe(sql, accountId) {
    const devTools = config.devTools;
    const [row] = await sql `
    select a.adult_declared_at is not null as adult,
      coalesce(a.refused_until > current_date, false) as refused,
      al.name, a.city, pr_al.id as link_id,
      al.created_at + make_interval(hours => ${rules.usernameChangeHours}) as changeable_at,
      case when al.visible_from > now() then al.visible_from end as visible_from,
      case when p.status_expires_at > now() then p.status end as status,
      pr.state as profile_state, pr.real_name, pr.handle, coalesce(pr.about, '') as about, pr.photo,
      coalesce(pr.searchable, false) as searchable, coalesce(pr.show_distance, false) as show_distance,
      coalesce(pr.search_when_verified, false) as search_when_verified
    from identity.accounts a
    left join identity.profiles pr on pr.account_id = a.id
    left join identity.aliases al on al.account_id = a.id and al.kind = 'nearby' and al.retired_at is null
    left join identity.aliases pr_al on pr_al.account_id = a.id and pr_al.kind = 'profile'
    left join nearby.presence p on p.alias_id = al.id
    where a.id = ${accountId}`;
    if (!row)
        throw new UserError(401, "signed_out", "Sign in to continue.");
    if (row.refused)
        return { stage: "refused", devTools };
    if (!row.adult)
        return { stage: "age", devTools };
    if (!row.real_name || !row.name || !row.link_id)
        return { stage: "name", devTools };
    const profile = {
        state: "verified",
        ...realPerson({ real_name: row.real_name, about: row.about, photo: row.photo }),
        handle: row.handle,
        searchable: row.searchable,
        showDistance: row.show_distance,
    };
    return {
        stage: "ready",
        profile,
        username: row.name,
        city: row.city ?? "Nearby",
        linkId: row.handle ?? row.link_id,
        status: row.status,
        changeableAt: row.changeable_at.toISOString(),
        visibleFrom: row.visible_from?.toISOString() ?? null,
        devTools,
    };
}
export function adultOn(birthDate) {
    const [y, m, d] = birthDate.split("-").map(Number);
    return new Date(Date.UTC(y + 18, m - 1, d)).toISOString().slice(0, 10);
}
export async function declareAge(sql, accountId, birthDate) {
    const today = new Date().toISOString().slice(0, 10);
    const real = !Number.isNaN(Date.parse(birthDate)) && new Date(birthDate).toISOString().slice(0, 10) === birthDate;
    if (!real || birthDate > today || birthDate < "1900-01-01") {
        throw new UserError(422, "birth_date", "Enter your real date of birth.");
    }
    const adult = adultOn(birthDate);
    if (adult > today) {
        await sql `update identity.accounts set refused_until = ${adult} where id = ${accountId} and adult_declared_at is null`;
        return;
    }
    await sql `
    update identity.accounts set adult_declared_at = now(), terms_accepted_at = now()
    where id = ${accountId} and adult_declared_at is null and (refused_until is null or refused_until <= current_date)`;
}
export async function shuffleName(db, accountId) {
    for (;;) {
        const name = randomName();
        const free = await db `
      update identity.accounts set candidate_name = ${name}
      where id = ${accountId} and not exists (select 1 from identity.aliases where name = ${name}) returning 1`;
        if (free.length > 0)
            return name;
    }
}
export async function takeName(sql, accountId) {
    await sql.begin(async (tx) => {
        const [account] = await tx `
      select candidate_name, adult_declared_at is not null as adult from identity.accounts where id = ${accountId} for update`;
        if (!account?.adult)
            throw new UserError(403, "not_ready", "Finish signing up first.");
        const name = account.candidate_name;
        if (!name)
            throw new UserError(409, "no_candidate", "Shuffle a username first.");
        const [current] = await tx `
      select id, created_at > now() - make_interval(hours => ${rules.usernameChangeHours}) as locked
      from identity.aliases where account_id = ${accountId} and kind = 'nearby' and retired_at is null`;
        if (current?.locked)
            throw new UserError(429, "too_soon", "You can change your username once a day.");
        let wait = 0;
        if (current) {
            await tx `update identity.aliases set retired_at = now() where id = ${current.id}`;
            await tx `delete from nearby.presence where alias_id = ${current.id}`;
            wait = randomInt(rules.reappearMinutes.min * 60, rules.reappearMinutes.max * 60 + 1);
        }
        const taken = await tx `
      insert into identity.aliases (account_id, name, visible_from)
      values (${accountId}, ${name}, now() + make_interval(secs => ${wait}))
      on conflict (name) do nothing returning 1`;
        if (taken.length === 0)
            throw new UserError(409, "name_taken", "Someone just took that one. Shuffle again.");
        await tx `update identity.accounts set candidate_name = null where id = ${accountId}`;
    });
}
export async function currentAlias(db, accountId) {
    const [alias] = await db `
    select id, name from identity.aliases where account_id = ${accountId} and kind = 'nearby' and retired_at is null`;
    if (!alias)
        throw new UserError(403, "not_ready", "Finish signing up first.");
    return alias;
}
export async function completeOnboarding(sql, accountId, input) {
    const [account] = await sql `
    select adult_declared_at is not null as adult, city from identity.accounts where id = ${accountId}`;
    if (!account?.adult)
        throw new UserError(403, "not_ready", "Finish signing up first.");
    await requestVerification(sql, accountId, input.name, {
        about: input.about ?? "",
        searchable: input.searchable ?? true,
        handle: input.username,
    });
    await finishVerification(sql, accountId, true);
    await addProfileAlias(sql, accountId);
    const [existingAlias] = await sql `
    select id from identity.aliases where account_id = ${accountId} and kind = 'nearby' and retired_at is null`;
    if (!existingAlias) {
        for (;;) {
            const taken = await sql `
        insert into identity.aliases (account_id, name, kind) values (${accountId}, ${randomName()}, 'nearby')
        on conflict (name) do nothing returning 1`;
            if (taken.length > 0)
                break;
        }
    }
    let city = account.city;
    if (input.city) {
        try {
            city = normaliseCity(input.city);
        }
        catch {
        }
    }
    await setCity(sql, accountId, city || "Nearby", true);
}
export async function setCity(sql, accountId, input, bypassLimit = false) {
    const alias = await currentAlias(sql, accountId);
    const city = normaliseCity(input);
    await sql.begin(async (tx) => {
        const [before] = await tx `select city from identity.accounts where id = ${accountId} for update`;
        const moved = !!before?.city && before.city.toLowerCase() !== city.toLowerCase();
        if (moved && !bypassLimit && !(await withinLimit(tx, accountId, "move", rules.movesPerHour, 1))) {
            throw new UserError(429, "too_many_moves", "You've changed cities too many times recently. Try again later.");
        }
        await tx `update identity.accounts set city = ${city} where id = ${accountId}`;
        await tx `
      insert into nearby.presence (alias_id, city, last_active) values (${alias.id}, ${city}, now())
      on conflict (alias_id) do update set city = excluded.city, last_active = now()`;
    });
    return city;
}
export async function currentCity(db, accountId) {
    const [row] = await db `select city from identity.accounts where id = ${accountId}`;
    return row?.city ?? "Nearby";
}
export async function createOneOffAlias(db, accountId) {
    for (;;) {
        const [alias] = await db `
      insert into identity.aliases (account_id, name, kind) values (${accountId}, ${randomName()}, 'search')
      on conflict (name) do nothing returning id, name`;
        if (alias)
            return alias;
    }
}