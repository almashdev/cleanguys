import { describe, expect, it } from 'vitest';
import { copyLine, csvLine, headerIndex, odaRow, servedBy } from './oda';

const head = headerIndex(csvLine('latitude,longitude,source_id,id,group_id,street_no,street,str_name,str_type,str_dir,unit,city,postal_code,full_addr,city_pcs,csduid,csdname,pruid'));
const row = (o: Partial<Record<'no' | 'street' | 'name' | 'type' | 'unit' | 'city' | 'postal' | 'csd', string>>) =>
  csvLine(`43.44,-79.67,,1,1,${o.no ?? '12'},${o.street ?? '"HERON STREET"'},${o.name ?? ''},${o.type ?? ''},,${o.unit ?? ''},${o.city ?? ''},${o.postal ?? ''},,,,${o.csd ?? 'Oakville'},35`);
describe('the open address file', () => {
  it('reads a row by the names of its columns', () => {
    expect(odaRow(row({ postal: 'l6j1a1', unit: '2' }), head)).toEqual({ province: 'ON', num: '12', street: 'Heron Street', unit: '2', city: 'Oakville', postal: 'L6J 1A1', lat: 43.44, lng: -79.67 });
    expect(odaRow(row({ street: '', name: 'PLOVER', type: 'AVE' }), head)!.street).toBe('Plover Ave');
  });
  it('leaves out a row without a number or a street, and a postal code that is none', () => {
    expect(odaRow(row({ no: '' }), head)).toBeNull(); expect(odaRow(row({ street: '' }), head)).toBeNull();
    expect(odaRow(row({ postal: 'N/A' }), head)!.postal).toBeNull();
  });
  it('keeps the municipalities we serve only', () => {
    const ours = servedBy(['Oakville', 'Whitchurch-Stouffville']);
    expect([ours(row({}), head), ours(row({ csd: 'WHITCHURCH STOUFFVILLE' }), head), ours(row({ csd: 'Ottawa' }), head), ours(row({ csd: 'Ottawa', city: 'oakville' }), head)]).toEqual(['Oakville', 'WHITCHURCH STOUFFVILLE', null, 'oakville']);
    expect(servedBy(['Toronto', 'Scarborough'])(row({ csd: 'Toronto', city: 'Former Toronto' }), head)).toBe('Toronto');
    expect(servedBy(['Toronto', 'Scarborough'])(row({ csd: 'Toronto', city: 'Scarborough' }), head)).toBe('Scarborough');
    expect(odaRow(row({ csd: 'Toronto', city: 'Former Toronto' }), head, 'Toronto')!.city).toBe('Toronto');
  });
  it('writes quotes and commas so that COPY reads them back', () => {
    expect(copyLine({ province: 'ON', num: '12', street: 'The "Old", Road', unit: null, city: null, postal: null, lat: 43, lng: null })).toBe('ON,12,"The ""Old"", Road",,,,43,\n');
  });
});
