-- How long the audit log is kept, set by the platform admin. NULL = without limit (the behaviour so far). The floor of
-- 12 months is enforced here, so even the application role cannot shorten it below that.
CREATE TABLE platform_audit_retention
(
    id         smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    months     integer CHECK (months IS NULL OR months BETWEEN 12 AND 120),
    updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform_audit_retention (id, months) VALUES (1, NULL);

GRANT SELECT, UPDATE ON platform_audit_retention TO ${appRole};

-- The audit log stays append-only for the application role (no DELETE). The only way to remove entries is this
-- function: it runs as the owner, reads the period itself and deletes at most p_limit of the oldest entries older than
-- it, so the caller cannot choose what or how recent.
CREATE FUNCTION purge_audit_logs(p_limit int)
    RETURNS int
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = public, pg_temp
AS $$
DECLARE
    cutoff  timestamptz;
    removed int;
BEGIN
    SELECT now() - make_interval(months => months) INTO cutoff
    FROM platform_audit_retention WHERE id = 1 AND months IS NOT NULL;
    IF cutoff IS NULL THEN
        RETURN 0;
    END IF;
    DELETE FROM audit_logs
    WHERE id IN (SELECT id FROM audit_logs WHERE created_at < cutoff ORDER BY created_at LIMIT greatest(least(p_limit, 10000), 1));
    GET DIAGNOSTICS removed = ROW_COUNT;
    RETURN removed;
END
$$;

REVOKE ALL ON FUNCTION purge_audit_logs(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_audit_logs(int) TO ${appRole};
