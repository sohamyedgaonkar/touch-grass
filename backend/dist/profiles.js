import { HANDLE_MAX, HANDLE_MIN, PHOTO_MAX_BYTES } from "./shared.js";
import { UserError } from "./errors.js";
import { screen } from "./screen.js";
const RESERVED_HANDLES = new Set(["nearby", "search", "chats", "you", "to", "api", "dev", "admin", "login", "logout", "health", "app"]);
export function realPerson(row) {
    return {
        name: row.real_name,
        about: row.about,
        photo: row.photo ? `data:image/jpeg;base64,${row.photo.toString("base64")}` : null,
    };
}
export const searchWords = (text) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
export function normaliseHandle(input) {
    const handle = input.trim().replace(/^@+/, "").toLowerCase();
    if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) {
        throw new UserError(422, "handle", `Username must be ${HANDLE_MIN}–${HANDLE_MAX} characters.`);
    }
    if (!/^[a-z0-9][a-z0-9._]*[a-z0-9]$/.test(handle) || handle.includes("..")) {
        throw new UserError(422, "handle", "Use lowercase letters, numbers, dots, or underscores (no spaces or consecutive dots).");
    }
    if (RESERVED_HANDLES.has(handle)) {
        throw new UserError(422, "handle", "That username is reserved. Try another one.");
    }
    return handle;
}
export async function checkHandleAvailability(sql, accountId, raw) {
    let handle;
    try {
        handle = normaliseHandle(raw);
    }
    catch (err) {
        return { available: false, handle: null, reason: err instanceof UserError ? err.message : "Invalid username." };
    }
    const [taken] = await sql `
    select 1 from identity.profiles where lower(handle) = ${handle} and account_id <> ${accountId}`;
    return taken ? { available: false, handle, reason: "That username is already taken." } : { available: true, handle };
}
async function assertHandleAvailable(db, accountId, handle) {
    const [taken] = await db `
    select 1 from identity.profiles where lower(handle) = ${handle} and account_id <> ${accountId}`;
    if (taken)
        throw new UserError(409, "handle_taken", "That username is already taken. Try another one.");
}
function handleTakenOnConflict(err) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
        throw new UserError(409, "handle_taken", "That username is already taken. Try another one.");
    }
    throw err;
}
export async function requestVerification(sql, accountId, input, extra = { about: "", searchable: true }) {
    const about = cleanAbout(extra.about);
    const name = input.normalize("NFC").trim().replace(/\s+/g, " ");
    if (!/^\p{L}[\p{L}\p{M} .'’-]+$/u.test(name)) {
        throw new UserError(422, "real_name", "Enter your real name.");
    }
    const handle = extra.handle !== undefined ? normaliseHandle(extra.handle) : undefined;
    try {
        await sql.begin(async (tx) => {
            if (handle !== undefined)
                await assertHandleAvailable(tx, accountId, handle);
            await tx `
        insert into identity.profiles as p (account_id, real_name, search_name, handle, about, search_when_verified, state, verified_at, searchable)
        values (${accountId}, ${name}, ${searchWords(name).map((w) => ` ${w}`).join("")}, ${handle ?? null}, ${about}, ${extra.searchable}, 'verified', now(), ${extra.searchable})
        on conflict (account_id) do update set real_name = excluded.real_name, search_name = excluded.search_name,
          handle = coalesce(excluded.handle, p.handle),
          about = excluded.about, search_when_verified = excluded.search_when_verified,
          state = 'verified', verified_at = coalesce(p.verified_at, now()), searchable = excluded.searchable`;
            await addProfileAlias(tx, accountId);
        });
    }
    catch (err) {
        handleTakenOnConflict(err);
    }
}
export async function finishVerification(sql, accountId, approved) {
    await sql.begin(async (tx) => {
        const [profile] = await tx `
      update identity.profiles set state = ${approved ? "verified" : "declined"}, verified_at = ${approved ? tx `now()` : null},
        searchable = ${approved} and search_when_verified
      where account_id = ${accountId} and state = 'pending' returning searchable`;
        if (profile?.searchable || approved)
            await addProfileAlias(tx, accountId);
    });
}
function cleanAbout(text) {
    const about = text.trim().replace(/\s+/g, " ");
    if (about)
        screen(about);
    return about;
}
export async function addProfileAlias(tx, accountId) {
    await tx `insert into identity.aliases (account_id, kind) values (${accountId}, 'profile')
    on conflict (account_id) where kind = 'profile' do nothing`;
}
export async function updateProfile(sql, accountId, change) {
    const about = cleanAbout(change.about);
    const realName = change.name?.normalize("NFC").trim().replace(/\s+/g, " ");
    if (realName !== undefined && !/^\p{L}[\p{L}\p{M} .'’-]+$/u.test(realName)) {
        throw new UserError(422, "real_name", "Enter your real name.");
    }
    const handle = change.handle !== undefined ? normaliseHandle(change.handle) : undefined;
    try {
        await sql.begin(async (tx) => {
            const [row] = await tx `
        select state from identity.profiles where account_id = ${accountId} for update`;
            if (!row)
                throw new UserError(403, "not_ready", "Finish setting up your profile first.");
            if (handle !== undefined)
                await assertHandleAvailable(tx, accountId, handle);
            await tx `
        update identity.profiles set
          real_name = coalesce(${realName ?? null}, real_name),
          search_name = coalesce(${realName ? searchWords(realName).map((w) => ` ${w}`).join("") : null}, search_name),
          handle = coalesce(${handle ?? null}, handle),
          about = ${about},
          searchable = ${change.searchable},
          show_distance = ${change.searchable && change.showDistance},
          state = 'verified'
        where account_id = ${accountId}`;
            await addProfileAlias(tx, accountId);
        });
    }
    catch (err) {
        handleTakenOnConflict(err);
    }
}
export async function setPhoto(sql, accountId, base64) {
    const photo = base64 === null ? null : Buffer.from(base64, "base64");
    if (photo && (photo.length > PHOTO_MAX_BYTES || photo.readUIntBE(0, 3) !== 0xffd8ff)) {
        throw new UserError(422, "photo", "That photo can't be used. Try another one.");
    }
    const [profile] = await sql `select 1 from identity.profiles where account_id = ${accountId}`;
    if (!profile)
        throw new UserError(403, "not_ready", "Finish setting up your profile first.");
    await sql `update identity.profiles set photo = ${photo} where account_id = ${accountId}`;
}