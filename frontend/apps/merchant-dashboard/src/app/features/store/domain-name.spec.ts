import { normalizeDomain } from './domain-name';

describe('normalizeDomain', () => {
  it('keeps only the hostname of a pasted storefront URL', () => {
    expect(normalizeDomain(' HTTPS://SHOP.Example.com/p/1?a=2#info ')).toBe('shop.example.com');
    expect(normalizeDomain('www.example.pl.')).toBe('www.example.pl');
    expect(normalizeDomain('mójsklep.pl')).toBe('xn--mjsklep-l0a.pl');
  });

  it('rejects credentials, ports, IP addresses and invalid labels', () => {
    for (const host of ['', 'example', 'ab cd.pl', 'ftp://example.com', 'user@example.com',
      'example.com:8080', '127.1', '127.0.0.1', 'a..pl', '-a.pl', 'a-.pl', 'a_b.pl', 'a'.repeat(64) + '.pl']) {
      expect(normalizeDomain(host)).toBeNull();
    }
  });
});
