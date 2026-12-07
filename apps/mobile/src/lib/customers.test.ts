import type { Customer } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import { findCustomer, initials, matchCustomers } from './customers';

const c = (name: string): Customer => ({
  name,
  payments: 1,
  collectedCents: 1000,
  lastSeenAt: '2026-12-01T10:00:00.000Z',
  lastPaid: null,
});
const list = [c('Sarah Johnson'), c('Dana Levi'), c('Daniel Brown'), c('Sunrise Apartments')];

describe('matchCustomers', () => {
  it('shows the most recent customers when nothing is typed', () => {
    expect(matchCustomers(list, '  ', 2).map((x) => x.name)).toEqual([
      'Sarah Johnson',
      'Dana Levi',
    ]);
  });

  it('puts whole-name prefixes before word prefixes, keeping recent order', () => {
    expect(matchCustomers(list, 'da').map((x) => x.name)).toEqual(['Dana Levi', 'Daniel Brown']);
    expect(matchCustomers(list, 'lev').map((x) => x.name)).toEqual(['Dana Levi']);
    expect(matchCustomers(list, 'S').map((x) => x.name)).toEqual([
      'Sarah Johnson',
      'Sunrise Apartments',
    ]);
  });

  it('ignores case and extra spaces, and drops the customer already typed in full', () => {
    expect(matchCustomers(list, 'DANA  levi')).toEqual([]);
    expect(matchCustomers(list, 'xyz')).toEqual([]);
  });
});

describe('findCustomer', () => {
  it('finds a returning customer by name, whatever the spelling case', () => {
    expect(findCustomer(list, ' dana levi ')?.name).toBe('Dana Levi');
    expect(findCustomer(list, 'Dana')).toBeUndefined();
    expect(findCustomer(list, '')).toBeUndefined();
  });
});

describe('initials', () => {
  it('uses the first and last word', () => {
    expect(initials('Dana Levi')).toBe('DL');
    expect(initials('Mary Ann Smith')).toBe('MS');
    expect(initials('cher')).toBe('C');
    expect(initials('')).toBe('');
  });
});
