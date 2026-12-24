import { describe, expect, it } from 'vitest';
import { signInFor, wantedPage } from './sign-in';

describe('the page a person wanted before the sign-in', () => {
  it('is kept when it is a page of this site', () => {
    expect(wantedPage('/account/invoices?paid=1')).toBe('/account/invoices?paid=1');
    expect(signInFor('/account/jobs/1?tip=1')).toBe('/account/login?next=%2Faccount%2Fjobs%2F1%3Ftip%3D1');
    expect(signInFor('/fleet/jobs')).toBe('/fleet/login?next=%2Ffleet%2Fjobs');
  });
  it('is nothing for another site, a script or a sign-in page', () => {
    for (const bad of ['https://evil.example.test/', '//evil.example.test', '/\\evil.example.test', 'javascript:alert(1)', '/account/login', '/account/login?next=/x', '/fleet/login', '', null, undefined, ['/account']]) expect(wantedPage(bad), String(bad)).toBeNull();
  });
});
