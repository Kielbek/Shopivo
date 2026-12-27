-- Only update the original seed text, preserving custom plan descriptions.
UPDATE subscription_plans
   SET description = 'Na start: do 100 produktów i adres w domenie Sklepoo.', updated_at = now(), version = version + 1
 WHERE code = 'STARTER' AND description = 'Na start: do 100 produktów i adres w domenie Sklepo.';
