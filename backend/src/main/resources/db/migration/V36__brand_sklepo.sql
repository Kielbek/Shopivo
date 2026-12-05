-- The platform is now called Sklepo: the starter plan's description named the old brand (changed only if an admin
-- has not edited it since).
UPDATE subscription_plans
   SET description = 'Na start: do 100 produktów i adres w domenie Sklepo.', updated_at = now(), version = version + 1
 WHERE code = 'STARTER' AND description = 'Na start: do 100 produktów i adres w domenie Shopivo.';
