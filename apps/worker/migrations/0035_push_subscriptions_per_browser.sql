-- Each browser's push subscription once, and each person's ten saved most recently, kept by the
-- Workspace (scope "workspace" in src/migrations.ts). Were subscriptions told apart by their
-- endpoint and both keys, a browser saving other keys would add
-- one, and a message would be pushed to every one: someone saving a subscription thousands of times, each with
-- keys of their own making, would have every message that notifies them pushed thousands of times. A
-- push service's endpoint names one browser's subscription, so here a person has each endpoint once,
-- saving it again replaces its keys, and saving past MAX_PUSH_SUBSCRIPTIONS (@atoll/protocol), ten when
-- this was written, forgets the one saved longest ago. Of the subscriptions saved before, the one saved
-- most recently at each endpoint is kept, then each person's ten saved most recently.
DELETE FROM push_subscriptions WHERE id IN (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY user_id, endpoint ORDER BY updated_at DESC, id DESC) AS recency
    FROM push_subscriptions
  )
  WHERE recency > 1
);
DELETE FROM push_subscriptions WHERE id IN (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY updated_at DESC, id DESC) AS recency
    FROM push_subscriptions
  )
  WHERE recency > 10
);
DROP INDEX IF EXISTS index_push_subscriptions_on_user_id_and_keys;
CREATE UNIQUE INDEX index_push_subscriptions_on_user_id_and_endpoint ON push_subscriptions (user_id, endpoint);
