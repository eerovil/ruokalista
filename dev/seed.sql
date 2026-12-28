-- Local development data. Never applied to the real database.
--
-- Two households on purpose: household 2 exists so that anything leaking across
-- the household_id filter shows up immediately in what household 1 can see.

-- #244: what a previous send left on the S-list as text. Points at household
-- only, so it goes before that.
DELETE FROM s_ostoslista_sent_note;
-- Pending image deletions also point at household. Tests start without cleanup work.
DELETE FROM recipe_image_cleanup;
-- #161: the two product tables go first, they point at everything below.
DELETE FROM recipe_ingredient_product;
DELETE FROM recipe_ingredient_omission;
DELETE FROM ingredient_product;
DELETE FROM intake_job;
DELETE FROM recipe_preference;
DELETE FROM recipe_share;
DELETE FROM recipe_category;
DELETE FROM pantry_entry;
DELETE FROM batch_occurrence;
DELETE FROM planned_batch;
DELETE FROM ingredient_line;
DELETE FROM recipe_step;
DELETE FROM recipe;
DELETE FROM ingredient;
DELETE FROM member_invitation;
DELETE FROM member;
DELETE FROM household;

-- The category vocabulary (#199). Seeded by migration 0019 and curated from
-- the admin panel afterwards, so it is reset here like every other table: a
-- local database that has been played with should still start each suite as
-- the nine categories the migration ships.
DELETE FROM category;
INSERT INTO category (slug, label, position) VALUES
  ('pasta',          'Pasta',          1),
  ('keitto',         'Keitto',         2),
  ('salaatti',       'Salaatti',       3),
  ('uuniruoka',      'Uuniruoka',      4),
  ('kastike',        'Kastike',        5),
  ('pizza-piirakka', 'Pizza/piirakka', 6),
  ('leivonta',       'Leivonta',       7),
  ('jalkiruoka',     'Jälkiruoka',     8),
  ('lisuke',         'Lisuke',         9);

INSERT INTO household (id, name) VALUES
  (1, 'Koti'),
  (2, 'Naapuri');

-- Member 1 is the ordinary member almost every test signs in as: not an admin,
-- so anything that quietly stopped refusing shows up as a screen it can suddenly
-- reach. Member 3 is the household's admin, and exists only so the gate has both
-- sides to be proved against.
INSERT INTO member (id, household_id, google_sub, display_name, email, is_admin) VALUES
  (1, 1, 'dev-seed-koti',    'Eero',        'eero@example.com', 0),
  (2, 2, 'dev-seed-naapuri', 'Naapuri',     'naapuri@example.com', 0),
  (3, 1, 'dev-seed-admin',   'Ylläpitäjä',  NULL,               1);

-- An email-only membership waiting for first verified Google sign-in (#187).
-- It keeps the admin screen and backup fixtures in a realistic used state.
INSERT INTO member_invitation (id, household_id, email, created_by) VALUES
  (1, 2, 'odottaa@example.com', 3);

-- The dictionary is global since #143: one row per foodstuff for every
-- household. `naapurin suola` is still here and is still household 2's doing,
-- but it is now a name household 1 can see too — the drift a shared dictionary
-- exists to make visible.
INSERT INTO ingredient (id, name, created_by) VALUES
  (1, 'öljy',           1),
  (2, 'vesi',           1),
  (3, 'valkokaali',     1),
  (4, 'sitruunaruoho',  1),
  (5, 'ananas',         1),  -- used by nothing, so its count must be 0
  (6, 'naapurin suola', 2),  -- coined by household 2
  (7, 'jauheliha',      1),
  (8, 'juusto',         1),
  (9, 'maito',          1),
  (10, 'lasagnelevy',   1);

INSERT INTO recipe
  (id, household_id, title, yield_portions, source_text, source_route, created_by, updated_by)
VALUES
  (1, 1, 'Kaalilaatikko', 4,
   'Kaalilaatikko' || char(10) || '½ dl öljyä' || char(10) || '1–1 ja ½ l vettä'
     || char(10) || '½ (500 g) valkokaali' || char(10) || 'hieman sitruunaruohoa',
   'pasted', 1, 1);

-- No yield_portions: the source never said what this makes. Since #165 that no
-- longer stops it being scaled — the recipe as written is 1x — so it is here to
-- prove exactly that, with one line that states an amount and one that does not.
INSERT INTO recipe
  (id, household_id, title, yield_portions, source_text, source_route, created_by, updated_by)
VALUES
  (2, 1, 'Öljykastike', NULL,
   'Öljykastike' || char(10) || 'öljyä' || char(10) || '2 dl vettä',
   'photographed', 1, 1);

-- A dish written in named parts: the lasagne itself, plus one recipe per part.
-- See docs/adr/0002-a-part-is-a-recipe.md.
INSERT INTO recipe
  (id, household_id, title, yield_portions, source_text, source_route,
   created_by, updated_by, parent_id, part_position)
VALUES
  (3, 1, 'Lasagne', 6,
   'Lasagne' || char(10) || 'Jauhelihakastike' || char(10) || '400 g jauhelihaa'
     || char(10) || 'Juustokastike' || char(10) || '5 dl maitoa'
     || char(10) || '2 dl juustoa',
   'pasted', 1, 1, NULL, NULL),
  (4, 1, 'Jauhelihakastike', NULL,
   'Lasagne', 'pasted', 1, 1, 3, 1),
  (5, 1, 'Juustokastike', NULL,
   'Lasagne', 'pasted', 1, 1, 3, 2);

-- ingredient_refs is issue #120: which words in a step name which of this
-- recipe's own ingredient lines, so the amount can be revealed where the word
-- already is. It carries no amount and no character range — see
-- src/ingredient-refs.ts.
-- Recipe 1 covers the four cases worth seeding: two
-- mentions in one step, one in another, a mention of an ingredient the source
-- gave no amount for (which must stay plain text), and a stale reference to
-- wording that is not in the step at all (which must simply not link).
INSERT INTO recipe_step (recipe_id, position, text, phase, ingredient_refs) VALUES
  (1, 1, 'Kuullota kaali öljyssä.', NULL,
   '[{"ingredientId":3,"matchedText":"kaali","approxPosition":9},'
   || '{"ingredientId":1,"matchedText":"öljyssä","approxPosition":15}]'),
  (1, 2, 'Lisää vesi ja hauduta.', NULL,
   '[{"ingredientId":2,"matchedText":"vesi","approxPosition":6}]'),
  (1, 3, 'Mausta sitruunaruoholla ja tarjoa.', NULL,
   '[{"ingredientId":4,"matchedText":"sitruunaruoholla","approxPosition":7},'
   || '{"ingredientId":3,"matchedText":"kaali","approxPosition":0}]'),
  (2, 1, 'Sekoita.', NULL, NULL),
  -- A legacy parent step remains explicitly unclassified and keeps its old
  -- parent-first position after the phase migration.
  (3, 1, 'Voitele vuoka.', NULL, NULL),
  (3, 2, 'Lämmitä uuni 200 asteeseen.', 'before_parts', NULL),
  (3, 3, 'Kokoa vuokaan ja paista 40 minuuttia.', 'after_parts', NULL),
  (4, 1, 'Ruskista jauheliha.', NULL, NULL),
  -- A part's own step linking a part's own line: the reference resolves inside
  -- the recipe row the part became, never across into the dish or a sibling.
  (4, 2, 'Anna jauhelihan hautua hetki.', NULL,
   '[{"ingredientId":7,"matchedText":"jauhelihan","approxPosition":5}]'),
  (5, 1, 'Kuumenna maito ja sulata juusto joukkoon.', NULL, NULL);

-- One line of each awkward shape the schema exists to hold: a plain amount, a
-- range, a second measurement in another unit, and no amount at all.
INSERT INTO ingredient_line
  (recipe_id, position, quantity, quantity_max, unit, alt_quantity, alt_unit, ingredient_id, source_line, phase)
VALUES
  (1, 1, 0.5, NULL, 'dl',  NULL, NULL, 1, '½ dl öljyä', NULL),
  (1, 2, 1,   1.5,  'l',   NULL, NULL, 2, '1–1 ja ½ l vettä', NULL),
  (1, 3, 0.5, NULL, 'kpl', 500,  'g',  3, '½ (500 g) valkokaali', NULL),
  (1, 4, NULL, NULL, NULL, NULL, NULL, 4, 'hieman sitruunaruohoa', NULL),
  (2, 1, NULL, NULL, NULL, NULL, NULL, 1, 'öljyä', NULL),
  (2, 2, 2,    NULL, 'dl', NULL, NULL, 2, '2 dl vettä', NULL),
  (3, 1, 12,  NULL, 'kpl', NULL, NULL, 10, '12 lasagnelevyä', 'after_parts'),
  (4, 1, 400, NULL, 'g',  NULL, NULL, 7, '400 g jauhelihaa', NULL),
  (5, 1, 5,   NULL, 'dl', NULL, NULL, 9, '5 dl maitoa', NULL),
  (5, 2, 2,   NULL, 'dl', NULL, NULL, 8, '2 dl juustoa', NULL);

-- Household 2's own recipe, already published (#143). It is here so that
-- household 1 always has one real public recipe to look at: the public section,
-- the picker and the shopping list all have a shared recipe to exercise without
-- a test having to publish one first, and anything that quietly stops
-- distinguishing "ours" from "theirs" shows up immediately.
--
-- It deliberately uses ingredients household 1 also uses (öljy, vesi) plus one
-- household 2 coined (naapurin suola), which is the whole point of the global
-- dictionary: the shopping list and the cupboard match on the same ids either
-- way.
INSERT INTO recipe
  (id, household_id, title, yield_portions, source_text, source_route,
   created_by, updated_by, published_at, published_by)
VALUES
  (6, 2, 'Naapurin uunikala', 4,
   'Naapurin uunikala' || char(10) || '2 rkl öljyä' || char(10)
     || '1 dl vettä' || char(10) || '1 tl suolaa',
   'pasted', 2, 2, '2026-08-26 09:00:00', 2);

INSERT INTO recipe_step (recipe_id, position, text, phase, ingredient_refs) VALUES
  (6, 1, 'Voitele vuoka öljyllä.', NULL,
   '[{"ingredientId":1,"matchedText":"öljyllä","approxPosition":14}]'),
  (6, 2, 'Paista 200 asteessa 25 minuuttia.', NULL, NULL);

INSERT INTO ingredient_line
  (recipe_id, position, quantity, quantity_max, unit, alt_quantity, alt_unit, ingredient_id, source_line, phase)
VALUES
  (6, 1, 2, NULL, 'rkl', NULL, NULL, 1, '2 rkl öljyä', NULL),
  (6, 2, 1, NULL, 'dl',  NULL, NULL, 2, '1 dl vettä', NULL),
  (6, 3, 1, NULL, 'tl',  NULL, NULL, 6, '1 tl suolaa', NULL);
