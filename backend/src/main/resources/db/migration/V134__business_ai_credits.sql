-- Business plan (also the trial plan) gets 100 AI product descriptions a month. Only where the value is still the
-- original 0, so a limit already changed in the admin panel is kept.
UPDATE plan_entitlements e
SET value = '100'
FROM subscription_plans p
WHERE e.plan_id = p.id AND p.code = 'BUSINESS' AND e.key = 'ai.monthly_credits' AND e.value = '0';
