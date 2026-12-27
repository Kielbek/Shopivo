-- Product bundles ("zestaw 3 kubków"): a product with one variant made of other products' variants.
-- The bundle sells at its own price; its stock is not kept by hand but derived from the components:
-- how many full sets the available components make. Selling the bundle reserves and writes off the components.

CREATE TABLE bundle_components
(
    tenant_id            uuid    NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    bundle_variant_id    uuid    NOT NULL REFERENCES product_variants (id) ON DELETE CASCADE,
    -- a component in a bundle cannot be deleted (the app refuses with the bundle's name first)
    component_variant_id uuid    NOT NULL REFERENCES product_variants (id) ON DELETE RESTRICT,
    quantity             integer NOT NULL,
    position             integer NOT NULL DEFAULT 0,
    PRIMARY KEY (bundle_variant_id, component_variant_id),
    CONSTRAINT bundle_components_quantity_ck CHECK (quantity BETWEEN 1 AND 100),
    CONSTRAINT bundle_components_self_ck CHECK (bundle_variant_id <> component_variant_id)
);

CREATE INDEX bundle_components_component_idx ON bundle_components (component_variant_id);
CREATE INDEX bundle_components_tenant_idx ON bundle_components (tenant_id);

-- The bundle's stock row is computed, not counted: kept out of stock lists, alerts and stock value.
ALTER TABLE inventory_items ADD COLUMN derived boolean NOT NULL DEFAULT false;

DO $$
BEGIN
    ALTER TABLE bundle_components ENABLE ROW LEVEL SECURITY;
    CREATE POLICY bundle_components_isolation ON bundle_components
        USING (app_bypass_rls() OR tenant_id = app_current_tenant())
        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
END $$;

-- Sets of a bundle that the available stock makes. Untracked components do not limit it; with no tracked component at
-- all the bundle is unlimited (1 000 000, the stock maximum).
CREATE FUNCTION bundle_available(p_bundle uuid) RETURNS integer
    LANGUAGE sql STABLE AS
$$
SELECT coalesce(min(greatest(i.on_hand - i.reserved, 0) / bc.quantity) FILTER (WHERE i.variant_id IS NOT NULL), 1000000)::integer
FROM bundle_components bc
         LEFT JOIN inventory_items i ON i.variant_id = bc.component_variant_id
WHERE bc.bundle_variant_id = p_bundle
$$;

-- Recomputes the stock rows of every bundle that contains the changed component.
CREATE FUNCTION inventory_items_refresh_bundles() RETURNS trigger
    LANGUAGE plpgsql AS
$$
DECLARE
    v uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.variant_id ELSE NEW.variant_id END;
BEGIN
    UPDATE inventory_items b
    SET on_hand = bundle_available(b.variant_id), reserved = 0, updated_at = now()
    WHERE b.derived
      AND b.variant_id IN (SELECT bundle_variant_id FROM bundle_components WHERE component_variant_id = v)
      AND b.on_hand IS DISTINCT FROM bundle_available(b.variant_id);
    RETURN NULL;
END
$$;

-- pg_trigger_depth: the bundle rows' own update does not fire the refresh again
CREATE TRIGGER inventory_items_bundles
    AFTER INSERT OR DELETE OR UPDATE OF on_hand, reserved ON inventory_items
    FOR EACH ROW
    WHEN (pg_trigger_depth() < 1)
EXECUTE FUNCTION inventory_items_refresh_bundles();

-- The composition is shown on the storefront product page: changes refresh the store's cached responses (see V90)
create trigger store_change_ins after insert on bundle_components referencing new table as changed_rows
    for each statement execute function notify_store_change();
create trigger store_change_upd after update on bundle_components referencing new table as changed_rows
    for each statement execute function notify_store_change();
create trigger store_change_del after delete on bundle_components referencing old table as changed_rows
    for each statement execute function notify_store_change();
