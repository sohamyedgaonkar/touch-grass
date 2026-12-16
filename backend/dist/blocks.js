export const blockedWith = (db, accountId) => db `
  exists (select 1 from identity.blocks b
    where (b.blocker_id = ${accountId} and b.blocked_id = al.account_id)
       or (b.blocked_id = ${accountId} and b.blocker_id = al.account_id))`;
export const hiddenFrom = (db, accountId) => db `
  exists (select 1 from identity.blocks b
    where ((b.blocker_id = ${accountId} and b.blocked_id = al.account_id)
        or (b.blocked_id = ${accountId} and b.blocker_id = al.account_id))
      and (al.created_at > b.created_at or exists (
        select 1 from identity.block_aliases x
        where x.blocker_id = b.blocker_id and x.blocked_id = b.blocked_id and x.alias_id = al.id)))`;
export async function block(tx, accountId, theirAccount, names) {
    await tx `insert into identity.blocks (blocker_id, blocked_id) values (${accountId}, ${theirAccount}) on conflict do nothing`;
    await tx `
    insert into identity.block_aliases (blocker_id, blocked_id, alias_id)
    select ${accountId}, ${theirAccount}, id from identity.aliases where id = any(${names}) on conflict do nothing`;
}
export async function namesKnownWith(db, owner, viewer, name) {
    const revealed = await db `
    select al.id from identity.aliases al
    join chat.members m on m.alias_id = al.id and m.reveal = 'shown'
    join chat.members other on other.chat_id = m.chat_id and other.alias_id <> m.alias_id
    join identity.aliases seen_by on seen_by.id = other.alias_id and seen_by.account_id = ${viewer}
    where al.account_id = ${owner}`;
    if (revealed.length === 0)
        return [name];
    const profile = await db `select id from identity.aliases where account_id = ${owner} and kind = 'profile'`;
    const known = [...revealed, ...profile].map((r) => r.id);
    return known.includes(name) ? known : [name];
}
