import { hash } from "./accounts.js";
import { blockedWith, hiddenFrom } from "./blocks.js";
import { rules } from "./config.js";
import { UserError } from "./errors.js";
import { withinLimit } from "./limits.js";
import { findInCity } from "./nearby.js";
import { realPerson, searchWords } from "./profiles.js";
const visible = (db, accountId) => db `
  from identity.profiles pr
  join identity.aliases al on al.account_id = pr.account_id and al.kind = 'profile'
  where pr.searchable and pr.account_id <> ${accountId} and not ${hiddenFrom(db, accountId)}`;
const reachable = (db, accountId) => db `
  from identity.profiles pr
  join identity.aliases al on al.account_id = pr.account_id and al.kind = 'profile'
  where pr.account_id <> ${accountId} and not ${hiddenFrom(db, accountId)}`;
async function toSearchResults(sql, accountId, shown) {
    if (shown.length === 0)
        return [];
    const chats = await sql `
    select mine.chat_id, theirs.alias_id from identity.aliases me
    join chat.members mine on mine.alias_id = me.id and mine.is_sender and not mine.hidden
    join chat.members theirs on theirs.chat_id = mine.chat_id and theirs.alias_id = any(${shown.map((p) => p.id)})
    where me.account_id = ${accountId} and me.kind = 'search'`;
    const chatWith = new Map(chats.map((c) => [c.alias_id, c.chat_id]));
    const bands = await distances(sql, accountId, shown);
    return shown.map((p) => ({
        id: p.id,
        ...realPerson(p),
        distance: bands.get(p.id) ?? null,
        chatId: chatWith.get(p.id) ?? null,
    }));
}
export async function search(sql, accountId, query) {
    const words = searchWords(query);
    if (words.join("").length < 3)
        throw new UserError(422, "short_query", "Type at least three letters of their name.");
    if (!(await withinLimit(sql, accountId, "search", rules.searchesPerDay, 24))) {
        throw new UserError(429, "too_many_searches", "You've searched as much as you can today. Try again tomorrow.");
    }
    const found = await sql `
    select al.id, pr.account_id, pr.real_name, pr.about, pr.photo, pr.show_distance, ${blockedWith(sql, accountId)} as blocked
    ${visible(sql, accountId)} and pr.search_name like all(${words.map((w) => `% ${w}%`)})
    order by pr.real_name, al.id limit ${rules.searchResults + 1}`;
    const shown = found.slice(0, rules.searchResults);
    return {
        people: await toSearchResults(sql, accountId, shown),
        more: found.length > shown.length,
    };
}
function normaliseContactPhone(input) {
    const raw = input.replace(/[\s().-]/g, "");
    if (/^\+[1-9]\d{7,14}$/.test(raw))
        return raw;
    return null;
}
export async function matchContacts(sql, accountId, phones) {
    const hashes = [...new Set(phones.map(normaliseContactPhone).filter((p) => Boolean(p)))].map((p) => hash("phone", p));
    if (hashes.length === 0)
        return [];
    const found = await sql `
    select al.id, pr.account_id, pr.real_name, pr.about, pr.photo, pr.show_distance, ${blockedWith(sql, accountId)} as blocked
    from identity.accounts a
    join identity.profiles pr on pr.account_id = a.id
    join identity.aliases al on al.account_id = a.id and al.kind = 'profile'
    where a.phone_hmac = any(${hashes}::bytea[])
      and pr.account_id <> ${accountId}
      and not ${hiddenFrom(sql, accountId)}
    order by pr.real_name, al.id`;
    return toSearchResults(sql, accountId, found);
}
export async function byLink(sql, accountId, rawId) {
    const id = rawId.trim().replace(/^@+/, "");
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const match = (db) => (isUuid ? db `al.id = ${id}` : db `lower(pr.handle) = lower(${id})`);
    const [self] = await sql `
    select 1 from identity.aliases al
    join identity.profiles pr on pr.account_id = al.account_id
    where al.kind = 'profile' and al.account_id = ${accountId} and ${match(sql)}`;
    if (self)
        return { person: null, isSelf: true };
    const [row] = await sql `
    select al.id, pr.account_id, pr.real_name, pr.about, pr.photo, pr.show_distance, ${blockedWith(sql, accountId)} as blocked
    ${reachable(sql, accountId)} and ${match(sql)}`;
    if (!row)
        return { person: null, isSelf: false };
    const [result] = await toSearchResults(sql, accountId, [row]);
    return { person: result ?? null, isSelf: false };
}
export async function requireFound(db, accountId, id) {
    const [person] = await db `
    select al.id, pr.account_id, pr.real_name, pr.about, pr.photo, pr.show_distance, ${blockedWith(db, accountId)} as blocked
    ${reachable(db, accountId)} and al.id = ${id}`;
    if (!person)
        throw new UserError(404, "gone", "They're no longer available.");
    return person;
}
async function activeCity(db, accountId) {
    const [row] = await db `
    select coalesce(p.city, a.city) as city
    from identity.accounts a
    left join identity.aliases al on al.account_id = a.id and al.kind = 'nearby' and al.retired_at is null
    left join nearby.presence p on p.alias_id = al.id
    where a.id = ${accountId}`;
    return row?.city ?? null;
}
export function band(a, b) {
    return a.trim().toLowerCase() === b.trim().toLowerCase() ? "nearby" : "far";
}
async function distances(sql, accountId, people) {
    const bands = new Map();
    const sharing = people.filter((p) => p.show_distance);
    const mine = sharing.length > 0 ? await activeCity(sql, accountId) : null;
    if (!mine || !(await findInCity(sql, accountId, mine)))
        return bands;
    for (const p of sharing) {
        const theirs = await activeCity(sql, p.account_id);
        if (!theirs || !(await findInCity(sql, p.account_id, theirs)))
            continue;
        const [blockedMe] = await sql `select 1 from identity.blocks where blocker_id = ${p.account_id} and blocked_id = ${accountId}`;
        if (!blockedMe)
            bands.set(p.id, band(mine, theirs));
    }
    return bands;
}