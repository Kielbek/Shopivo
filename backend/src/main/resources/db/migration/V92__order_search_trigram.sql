-- Order search in the merchant panel matches a fragment anywhere in the e-mail or the buyer's name
-- (lower(...) like '%q%'). B-tree indexes can't serve that, so every search read all of the store's orders.
-- pg_trgm is a trusted extension (PostgreSQL 13+), so the database owner running migrations can create it.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS orders_email_trgm_idx
    ON orders USING gin (lower(email) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS orders_name_trgm_idx
    ON orders USING gin (lower(first_name || ' ' || last_name) gin_trgm_ops);

-- Under row-level security PostgreSQL won't use an index for LIKE (the operator isn't leakproof, so it may only
-- run after the policy check). This function runs the match as the owner, where the trigram indexes apply, and
-- returns at most p_limit ids of the current store: the same tenant the policy uses (app.tenant_id), nothing
-- without one. Callers still read the rows through the policy, so the ids can't expose another store's orders.
-- EXECUTE plans each call for the actual pattern: index for a rare fragment, sequential scan for a common one.
CREATE FUNCTION order_search_ids(p_pattern text, p_number bigint, p_limit int)
    RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
AS $$
BEGIN
    RETURN QUERY EXECUTE
        'SELECT id FROM orders WHERE tenant_id = app_current_tenant()'
        ' AND (number = $2 OR lower(email) LIKE $1 OR lower(first_name || '' '' || last_name) LIKE $1) LIMIT $3'
        USING p_pattern, p_number, p_limit;
END
$$;

REVOKE ALL ON FUNCTION order_search_ids(text, bigint, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION order_search_ids(text, bigint, int) TO ${appRole};
