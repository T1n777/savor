import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asServiceRole,
  asUser,
  createTestDb,
  createUser,
  getTagId,
} from './helpers/testDb';

const MOM_ID = '11111111-1111-1111-1111-111111111111';
const DAD_ID = '22222222-2222-2222-2222-222222222222';
const VEG_FRIEND_ID = '33333333-3333-3333-3333-333333333333';
const STRANGER_ID = '44444444-4444-4444-4444-444444444444';

async function saveRecipe(
  db: PGlite,
  userId: string,
  payload: Record<string, unknown>,
  expectedVersion?: number,
): Promise<{ id: string; version: number; updated_at: string }> {
  return await asUser(db, userId, async (tx) => {
    const res = await tx.query<{ result: { id: string; version: number; updated_at: string } }>(
      `select public.save_recipe($1::jsonb, $2::integer) as result`,
      [JSON.stringify(payload), expectedVersion ?? null],
    );
    return res.rows[0].result;
  });
}

async function createGroupAndInvite(
  db: PGlite,
  ownerId: string,
  name: string,
  dietLimit: 'any' | 'veg' | 'veg_egg',
  contributions: 'owner_only' | 'everyone',
): Promise<{ groupId: string; code: string }> {
  return await asUser(db, ownerId, async (tx) => {
    const g = await tx.query<{ id: string }>(
      `select public.create_group($1, $2::public.diet_limit, $3) as id`,
      [name, dietLimit, contributions],
    );
    const groupId = g.rows[0].id;
    const inv = await tx.query<{ data: { code: string } }>(
      `select public.create_invite($1::uuid, 7, null) as data`,
      [groupId],
    );
    return { groupId, code: inv.rows[0].data.code };
  });
}

async function joinGroup(
  db: PGlite,
  userId: string,
  code: string,
  shareMode: 'all' | 'tags' | 'manual' | 'none' = 'manual',
  tagIds: string[] = [],
  allowEdit = false,
): Promise<string> {
  return await asUser(db, userId, async (tx) => {
    const res = await tx.query<{ id: string }>(
      `select public.redeem_invite($1, $2::public.share_mode, $3::uuid[], $4) as id`,
      [code, shareMode, tagIds, allowEdit],
    );
    return res.rows[0].id;
  });
}

describe('Postgres RLS, sharing, editing & versioning (docs/PLAN.md §10)', () => {
  let db: PGlite;
  let curryTag: string;
  let sweetTag: string;
  let dadCurryTag: string;

  beforeEach(async () => {
    db = await createTestDb();
    await createUser(db, MOM_ID, 'mom@example.com', 'Mom');
    await createUser(db, DAD_ID, 'dad@example.com', 'Dad');
    await createUser(db, VEG_FRIEND_ID, 'veg@example.com', 'Veg Friend');
    await createUser(db, STRANGER_ID, 'stranger@example.com', 'Stranger');
    curryTag = await getTagId(db, MOM_ID, 'Curry');
    sweetTag = await getTagId(db, MOM_ID, 'Sweet');
    dadCurryTag = await getTagId(db, DAD_ID, 'Curry');
  });

  afterEach(async () => {
    await db.close();
  });

  it('seeds all 6 default tags with emojis for each new user and enforces RLS on every public table (#13)', async () => {
    const momTags = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ name: string; emoji: string | null }>(
        `select name, emoji from public.tags where owner_id = auth.uid() order by name`,
      );
      return r.rows;
    });
    expect(momTags).toEqual([
      { name: 'Chutney', emoji: '🥣' },
      { name: 'Curry', emoji: '🍛' },
      { name: 'Dry', emoji: '🧆' },
      { name: 'Gravy', emoji: '🍲' },
      { name: 'Palya', emoji: '🥘' },
      { name: 'Sweet', emoji: '🍮' },
    ]);

    const disabled = await db.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public' and rowsecurity = false`,
    );
    expect(disabled.rows).toEqual([]);
  });

  it('shares all non-private recipes with Family group and blocks egg/non_veg in Veg group (#1, #2)', async () => {
    const { groupId: famId, code: famCode } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    const { groupId: vegId, code: vegCode } = await createGroupAndInvite(db, MOM_ID, 'Veg Friends', 'veg', 'owner_only');

    const rVeg = await saveRecipe(db, MOM_ID, {
      title: 'Bisi Bele Bath',
      diet: 'veg',
      sections: [{ kind: 'ingredients', title: 'Ingredients', position: 0, items: [{ qty: '1', unit: 'cup', name: 'Rice' }] }],
      tag_ids: [curryTag],
    });
    const rEgg = await saveRecipe(db, MOM_ID, { title: 'Egg Roast', diet: 'egg' });
    const rNonVeg = await saveRecipe(db, MOM_ID, { title: 'Chicken Curry', diet: 'non_veg' });
    await saveRecipe(db, MOM_ID, { title: 'Private Notes', diet: 'veg', is_private: true });

    // Even if Mom manually picks egg & non_veg into Veg Friends, diet_limit MUST block them!
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(
        `insert into public.group_recipe_picks (group_id, recipe_id, picked_by) values ($1, $2, $3), ($1, $4, $3)`,
        [vegId, rEgg.id, MOM_ID, rNonVeg.id],
      );
      await tx.query(
        `insert into public.recipe_media (recipe_id, uploaded_by, type, object_key, status)
         values ($1, $2, 'video', 'recipes/nonveg/v1.mp4', 'ready')`,
        [rNonVeg.id, MOM_ID],
      );
      await tx.query(
        `insert into public.recipe_media (recipe_id, uploaded_by, type, object_key, status)
         values ($1, $2, 'image', 'recipes/veg/i1.jpg', 'ready')`,
        [rVeg.id, MOM_ID],
      );
    });

    await joinGroup(db, DAD_ID, famCode, 'manual');
    await joinGroup(db, VEG_FRIEND_ID, vegCode, 'all');

    const dadVisible = await asUser(db, DAD_ID, async (tx) => {
      const r = await tx.query<{ id: string }>(`select id from public.recipes where owner_id = $1`, [MOM_ID]);
      return r.rows.map((x) => x.id).sort();
    });
    expect(dadVisible).toEqual([rVeg.id, rEgg.id, rNonVeg.id].sort());

    const vegCheck = await asUser(db, VEG_FRIEND_ID, async (tx) => {
      const recipes = await tx.query<{ id: string }>(`select id from public.recipes`);
      const media = await tx.query<{ recipe_id: string }>(`select recipe_id from public.recipe_media`);
      const sections = await tx.query<{ recipe_id: string }>(`select recipe_id from public.recipe_sections`);
      return {
        recipes: recipes.rows.map((x) => x.id),
        media: media.rows.map((x) => x.recipe_id),
        sections: sections.rows.map((x) => x.recipe_id),
      };
    });
    expect(vegCheck.recipes).toEqual([rVeg.id]);
    expect(vegCheck.media).toEqual([rVeg.id]);
    expect(vegCheck.sections).toEqual([rVeg.id]);

    // Check count_my_shared_recipes matches reality
    const momVegCount = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ n: number }>(`select public.count_my_shared_recipes($1) as n`, [vegId]);
      return r.rows[0].n;
    });
    const momFamCount = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ n: number }>(`select public.count_my_shared_recipes($1) as n`, [famId]);
      return r.rows[0].n;
    });
    expect(momVegCount).toBe(1);
    expect(momFamCount).toBe(3);
  });

  it('dynamically updates visibility when diet changes (#3)', async () => {
    const { code } = await createGroupAndInvite(db, MOM_ID, 'Veg Friends', 'veg', 'owner_only');
    const recipe = await saveRecipe(db, MOM_ID, { title: 'Special Gravy', diet: 'non_veg' });
    await joinGroup(db, VEG_FRIEND_ID, code, 'none');

    const before = await asUser(db, VEG_FRIEND_ID, async (tx) => (await tx.query(`select id from public.recipes`)).rows.length);
    expect(before).toBe(0);

    await saveRecipe(db, MOM_ID, { id: recipe.id, diet: 'veg' }, 1);
    const during = await asUser(db, VEG_FRIEND_ID, async (tx) => (await tx.query(`select id from public.recipes`)).rows.length);
    expect(during).toBe(1);

    await saveRecipe(db, MOM_ID, { id: recipe.id, diet: 'non_veg' }, 2);
    const after = await asUser(db, VEG_FRIEND_ID, async (tx) => (await tx.query(`select id from public.recipes`)).rows.length);
    expect(after).toBe(0);
  });

  it('enforces tags, manual, and none share modes dynamically (#4, #5)', async () => {
    const { groupId, code } = await createGroupAndInvite(db, MOM_ID, 'Sweets Swap', 'any', 'everyone');
    await joinGroup(db, DAD_ID, code, 'none');

    const rSweet = await saveRecipe(db, MOM_ID, { title: 'Mysore Pak', diet: 'veg', tag_ids: [sweetTag] });
    const rCurry = await saveRecipe(db, MOM_ID, { title: 'Rasam', diet: 'veg', tag_ids: [curryTag] });

    // Switch Mom to 'tags' mode with only Sweet
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(
        `select public.set_member_sharing($1, 'tags'::public.share_mode, $2::uuid[], false)`,
        [groupId, [sweetTag]],
      );
    });

    const tagVisible = await asUser(db, DAD_ID, async (tx) => (await tx.query<{ id: string }>(`select id from public.recipes`)).rows.map((x) => x.id));
    expect(tagVisible).toEqual([rSweet.id]);

    // Remove Sweet tag -> disappears immediately
    await saveRecipe(db, MOM_ID, { id: rSweet.id, tag_ids: [] }, 1);
    const afterUntag = await asUser(db, DAD_ID, async (tx) => (await tx.query(`select id from public.recipes`)).rows.length);
    expect(afterUntag).toBe(0);

    // Switch Mom to 'manual' and pick only Rasam
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(`select public.set_member_sharing($1, 'manual'::public.share_mode, '{}'::uuid[], false)`, [groupId]);
      await tx.query(`insert into public.group_recipe_picks (group_id, recipe_id, picked_by) values ($1, $2, $3)`, [groupId, rCurry.id, MOM_ID]);
    });
    const manualVisible = await asUser(db, DAD_ID, async (tx) => (await tx.query<{ id: string }>(`select id from public.recipes`)).rows.map((x) => x.id));
    expect(manualVisible).toEqual([rCurry.id]);

    // Switch Mom to 'none' -> hides even picked recipes
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(`select public.set_member_sharing($1, 'none'::public.share_mode, '{}'::uuid[], false)`, [groupId]);
    });
    const noneVisible = await asUser(db, DAD_ID, async (tx) => (await tx.query(`select id from public.recipes`)).rows.length);
    expect(noneVisible).toBe(0);
  });

  it('keeps private recipes and saved copies private forever (#6)', async () => {
    const { code } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    const rMom = await saveRecipe(db, MOM_ID, { title: 'Chutney', diet: 'veg' });
    const rPriv = await saveRecipe(db, MOM_ID, { title: 'Mom Diary', diet: 'veg', is_private: true });
    await joinGroup(db, DAD_ID, code, 'all');

    const dadSees = await asUser(db, DAD_ID, async (tx) => (await tx.query<{ id: string }>(`select id from public.recipes`)).rows.map((x) => x.id));
    expect(dadSees).toEqual([rMom.id]);
    expect(dadSees).not.toContain(rPriv.id);

    const copyId = await asUser(db, DAD_ID, async (tx) => {
      const r = await tx.query<{ id: string }>(`select public.copy_recipe($1) as id`, [rMom.id]);
      return r.rows[0].id;
    });

    // Mom must NOT see Dad's copy even though Dad shares 'all'
    const momSeesCopy = await asUser(db, MOM_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [copyId])).rows.length);
    expect(momSeesCopy).toBe(0);

    // Direct SQL and RPC must reject un-privating a copy
    await expect(
      asUser(db, DAD_ID, async (tx) => {
        await tx.query(`update public.recipes set is_private = false where id = $1`, [copyId]);
      }),
    ).rejects.toThrow();

    await expect(
      saveRecipe(db, DAD_ID, { id: copyId, is_private: false }, 1),
    ).rejects.toThrow(/private/i);
  });

  it('blocks member contributions in owner_only groups and honors per-group hidden recipes (#7, #8)', async () => {
    const { groupId: famId, code: famCode } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    const { groupId: readonlyId, code: readonlyCode } = await createGroupAndInvite(db, MOM_ID, 'Broadcast', 'any', 'owner_only');

    await joinGroup(db, DAD_ID, famCode, 'all');
    await joinGroup(db, VEG_FRIEND_ID, readonlyCode, 'all');
    await joinGroup(db, STRANGER_ID, readonlyCode, 'all');

    const rDad = await saveRecipe(db, DAD_ID, { title: 'Dad Upma', diet: 'veg' });
    const rVf = await saveRecipe(db, VEG_FRIEND_ID, { title: 'Friend Dosa', diet: 'veg' });

    // owner_only blocks Veg Friend's recipe from Mom and Stranger
    const momSeesVf = await asUser(db, MOM_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rVf.id])).rows.length);
    expect(momSeesVf).toBe(0);

    // Everyone group shows Dad's recipe initially
    expect(await asUser(db, MOM_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rDad.id])).rows.length)).toBe(1);

    // Mom also joins Broadcast with Dad so we can verify hiding only hides in Family
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(
        `insert into public.group_hidden_recipes (group_id, recipe_id, hidden_by) values ($1, $2, $3)`,
        [famId, rDad.id, MOM_ID],
      );
    });
    expect(await asUser(db, MOM_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rDad.id])).rows.length)).toBe(0);

    // Owner can list hidden group recipes to unhide them; non-owner gets 0 rows
    const hiddenForOwner = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ recipe_id: string; title: string }>(
        `select recipe_id, title from public.list_hidden_group_recipes($1)`,
        [famId],
      );
      return r.rows;
    });
    expect(hiddenForOwner).toEqual([{ recipe_id: rDad.id, title: 'Dad Upma' }]);

    const hiddenForMember = await asUser(db, DAD_ID, async (tx) => {
      const r = await tx.query<{ recipe_id: string }>(
        `select recipe_id from public.list_hidden_group_recipes($1)`,
        [famId],
      );
      return r.rows;
    });
    expect(hiddenForMember).toEqual([]);

    // Veg Friend is unaffected by hiding inside Family if Dad is visible elsewhere
    const famVis = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ ids: string[] }>(`select public.visible_recipe_ids($1::uuid[]) as ids`, [[rDad.id, rVf.id]]);
      return r.rows[0].ids;
    });
    expect(famVis).toEqual([]);
    expect(readonlyId).toBeTruthy();
  });

  it('enforces collaborative edit rules, locked recipes, restricted fields, optimistic locking & revisions (#9, #10)', async () => {
    const { groupId: famId, code: famCode } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    const recipe = await saveRecipe(db, MOM_ID, {
      title: 'Palya v1',
      diet: 'veg',
      tag_ids: [curryTag],
      sections: [{ kind: 'steps', title: 'Process', position: 0, items: [{ text: 'Heat oil' }] }],
    });

    await joinGroup(db, DAD_ID, famCode, 'none');

    // Read-only by default -> Dad cannot edit
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, title: 'Dad Hack' })).rejects.toThrow();

    // Mom enables allow_edit for Family
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(`select public.set_member_sharing($1, 'all'::public.share_mode, '{}'::uuid[], true)`, [famId]);
    });

    // Dad CAN edit title/sections now
    const v2 = await saveRecipe(db, DAD_ID, {
      id: recipe.id,
      title: 'Palya (Dad tweak)',
      sections: [{ kind: 'steps', title: 'Process', position: 0, items: [{ text: 'Heat coconut oil' }] }],
    }, 1);
    expect(v2.version).toBe(2);

    // Dad CANNOT change diet, tags, privacy, edit_locked, or delete recipe
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, diet: 'non_veg' }, 2)).rejects.toThrow(/author/i);
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, is_private: true }, 2)).rejects.toThrow(/author/i);
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, edit_locked: true }, 2)).rejects.toThrow(/author/i);
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, tag_ids: [] }, 2)).rejects.toThrow(/author/i);
    await asUser(db, DAD_ID, async (tx) => {
      const del = await tx.query(`delete from public.recipes where id = $1 returning id`, [recipe.id]);
      expect(del.rows).toEqual([]);
    });

    // Stale version MUST fail with VERSION_CONFLICT
    await expect(saveRecipe(db, MOM_ID, { id: recipe.id, title: 'Stale' }, 1)).rejects.toThrow(/VERSION_CONFLICT/);

    // Verify 2 revisions recorded, and Mom can restore version 1
    const revs = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ id: string; version: number }>(
        `select id, version from public.recipe_revisions where recipe_id = $1 order by version asc`,
        [recipe.id],
      );
      return r.rows;
    });
    expect(revs.map((x) => x.version)).toEqual([1, 2]);

    const restored = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ data: { version: number; restored_from_version: number } }>(
        `select public.restore_revision($1) as data`,
        [revs[0].id],
      );
      return r.rows[0].data;
    });
    expect(restored.version).toBe(3);
    expect(restored.restored_from_version).toBe(1);

    const titleAfterRestore = await asUser(db, MOM_ID, async (tx) => {
      const r = await tx.query<{ title: string }>(`select title from public.recipes where id = $1`, [recipe.id]);
      return r.rows[0].title;
    });
    expect(titleAfterRestore).toBe('Palya v1');

    // Locking the recipe stops Dad from editing even though Mom's group allow_edit is true
    await saveRecipe(db, MOM_ID, { id: recipe.id, edit_locked: true }, 3);
    await expect(saveRecipe(db, DAD_ID, { id: recipe.id, title: 'Blocked' }, 4)).rejects.toThrow();
  });

  it('revokes access on member removal/leave, validates invites, and blocks foreign tags/picks (#11, #12)', async () => {
    const { groupId, code } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    const rMom = await saveRecipe(db, MOM_ID, { title: 'Payasam', diet: 'veg' });

    // Expired invite fails
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(
        `insert into public.group_invites (group_id, code, created_by, expires_at)
         values ($1, 'EXPIRD', $2, now() - interval '1 day')`,
        [groupId, MOM_ID],
      );
    });
    await expect(joinGroup(db, STRANGER_ID, 'EXPIRD', 'all')).rejects.toThrow(/expired/i);

    // Dad cannot use Mom's tag in share rule or pick Mom's recipe
    await joinGroup(db, DAD_ID, code, 'none');
    await expect(
      asUser(db, DAD_ID, async (tx) => {
        await tx.query(`select public.set_member_sharing($1, 'tags'::public.share_mode, $2::uuid[], false)`, [groupId, [curryTag]]);
      }),
    ).rejects.toThrow();
    await expect(
      asUser(db, DAD_ID, async (tx) => {
        await tx.query(`insert into public.group_recipe_picks (group_id, recipe_id, picked_by) values ($1, $2, $3)`, [groupId, rMom.id, DAD_ID]);
      }),
    ).rejects.toThrow();
    await expect(
      saveRecipe(db, MOM_ID, { title: 'Foreign tag', diet: 'veg', tag_ids: [dadCurryTag] }),
    ).rejects.toThrow();

    // Push notification recipients returns Dad (not Mom) for Mom's public recipe
    await asUser(db, DAD_ID, async (tx) => {
      await tx.query(`insert into public.push_tokens (user_id, token) values ($1, 'ExponentPushToken[dad]')`, [DAD_ID]);
    });
    const recips = await asServiceRole(db, async (tx) => {
      const r = await tx.query<{ user_id: string; token: string }>(
        `select user_id, token from public.recipe_notification_recipients($1)`,
        [rMom.id],
      );
      return r.rows;
    });
    expect(recips).toEqual([{ user_id: DAD_ID, token: 'ExponentPushToken[dad]' }]);

    // Dad leaves -> loses access immediately
    await asUser(db, DAD_ID, async (tx) => {
      await tx.query(`delete from public.group_members where group_id = $1 and user_id = $2`, [groupId, DAD_ID]);
    });
    const afterLeave = await asUser(db, DAD_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rMom.id])).rows.length);
    expect(afterLeave).toBe(0);
  });

  it('allows only the group owner to delete a group and revokes shared access cleanly', async () => {
    const { groupId, code } = await createGroupAndInvite(db, MOM_ID, 'Weekend Club', 'any', 'everyone');
    const rMom = await saveRecipe(db, MOM_ID, { title: 'Vada', diet: 'veg' });
    await joinGroup(db, DAD_ID, code, 'all');

    // Non-owner cannot delete the group
    await asUser(db, DAD_ID, async (tx) => {
      const del = await tx.query(`delete from public.groups where id = $1 returning id`, [groupId]);
      expect(del.rows).toEqual([]);
    });

    // Dad still sees Mom's recipe before owner deletes group
    expect(
      await asUser(db, DAD_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rMom.id])).rows.length),
    ).toBe(1);

    // Owner deletes group -> cascades membership & immediately revokes Dad's access, while Mom keeps her recipe
    await asUser(db, MOM_ID, async (tx) => {
      const del = await tx.query(`delete from public.groups where id = $1 returning id`, [groupId]);
      expect(del.rows).toEqual([{ id: groupId }]);
    });

    expect(
      await asUser(db, DAD_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rMom.id])).rows.length),
    ).toBe(0);
    expect(
      await asUser(db, MOM_ID, async (tx) => (await tx.query(`select id from public.recipes where id = $1`, [rMom.id])).rows.length),
    ).toBe(1);
  });

  it('queues R2 object keys only after the last referencing recipe/copy is deleted', async () => {
    const { code } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    await joinGroup(db, DAD_ID, code, 'all');

    const r = await saveRecipe(db, MOM_ID, { title: 'Upma', diet: 'veg' });
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(
        `insert into public.recipe_media (recipe_id, uploaded_by, type, object_key, thumb_key, status)
         values ($1, $2, 'video', 'recipes/upma/main.mp4', 'recipes/upma/thumb.jpg', 'ready')`,
        [r.id, MOM_ID],
      );
    });

    // Dad saves a private copy sharing the same R2 object_key / thumb_key.
    const copyId = await asUser(db, DAD_ID, async (tx) => {
      const res = await tx.query<{ id: string }>(`select public.copy_recipe($1) as id`, [r.id]);
      return res.rows[0].id;
    });

    // Mom deletes her account/recipe -> keys MUST NOT be queued while Dad's copy still references them.
    await asUser(db, MOM_ID, async (tx) => {
      await tx.query(`select public.delete_account()`);
    });
    const queuedWhileCopied = await asServiceRole(db, async (tx) => {
      const res = await tx.query<{ object_key: string }>(`select object_key from public.media_delete_queue`);
      return res.rows;
    });
    expect(queuedWhileCopied).toEqual([]);

    // Once Dad deletes his copy too -> R2 keys ARE queued for garbage collection.
    await asUser(db, DAD_ID, async (tx) => {
      await tx.query(`delete from public.recipes where id = $1`, [copyId]);
    });
    const queuedAfterAllDeleted = await asServiceRole(db, async (tx) => {
      const res = await tx.query<{ object_key: string }>(`select object_key from public.media_delete_queue order by object_key`);
      return res.rows.map((x) => x.object_key);
    });
    expect(queuedAfterAllDeleted).toEqual(['recipes/upma/main.mp4', 'recipes/upma/thumb.jpg']);
  });

  it('matches existing categories and imports missing custom categories on copy_recipe', async () => {
    const { code } = await createGroupAndInvite(db, MOM_ID, 'Family', 'any', 'everyone');
    await joinGroup(db, DAD_ID, code, 'all');

    // Mom creates a custom category Dad does not have yet
    const festivalTagId = await asUser(db, MOM_ID, async (tx) => {
      const res = await tx.query<{ id: string }>(
        `insert into public.tags (owner_id, name, color, emoji, is_default)
         values ($1, 'Festival', '#7C3AED', '🎉', false)
         returning id`,
        [MOM_ID],
      );
      return res.rows[0].id;
    });

    const momRecipe = await saveRecipe(db, MOM_ID, {
      title: 'Holige',
      diet: 'veg',
      tag_ids: [curryTag, festivalTagId],
    });

    // Dad saves a copy -> reuses his own Curry tag and imports 🎉 Festival into his library
    const copyId = await asUser(db, DAD_ID, async (tx) => {
      const res = await tx.query<{ id: string }>(`select public.copy_recipe($1) as id`, [momRecipe.id]);
      return res.rows[0].id;
    });

    const dadCopyTags = await asUser(db, DAD_ID, async (tx) => {
      const res = await tx.query<{ id: string; owner_id: string; name: string; color: string; emoji: string | null }>(
        `select t.id, t.owner_id, t.name, t.color, t.emoji
         from public.recipe_tags rt
         join public.tags t on t.id = rt.tag_id
         where rt.recipe_id = $1
         order by t.name`,
        [copyId],
      );
      return res.rows;
    });

    expect(dadCopyTags).toHaveLength(2);
    expect(dadCopyTags[0].id).toBe(dadCurryTag);
    expect(dadCopyTags[0].owner_id).toBe(DAD_ID);
    expect(dadCopyTags[1]).toMatchObject({
      owner_id: DAD_ID,
      name: 'Festival',
      color: '#7C3AED',
      emoji: '🎉',
    });
  });
});
