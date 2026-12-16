export async function withinLimit(db, accountId, kind, max, hours) {
    const [row] = await db `
    select count(*)::int as used from identity.limited_actions
    where account_id = ${accountId} and kind = ${kind} and at > now() - make_interval(hours => ${hours})`;
    if (row.used >= max)
        return false;
    await db `insert into identity.limited_actions (account_id, kind) values (${accountId}, ${kind})`;
    return true;
}
