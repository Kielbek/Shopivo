import { hasBrandLogo } from './brand-logo';
import { CATEGORY_ORDER, INTEGRATIONS, integrationBySlug } from './integration-catalog';

describe('integration catalogue', () => {
  it('has unique addresses and every category in the filter', () => {
    expect(new Set(INTEGRATIONS.map((i) => i.slug)).size).toBe(INTEGRATIONS.length);
    for (const i of INTEGRATIONS) expect(CATEGORY_ORDER).toContain(i.category);
  });

  it('shows a real logo for every integration', () => {
    for (const i of INTEGRATIONS) expect(hasBrandLogo(i.brand), i.slug).toBe(true);
  });

  it('finds an integration by its address', () => {
    expect(integrationBySlug('allegro')?.name).toBe('Allegro');
    expect(integrationBySlug('nie-ma')).toBeNull();
  });
});
