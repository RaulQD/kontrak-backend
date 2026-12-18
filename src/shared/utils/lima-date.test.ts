import { describe, expect, it } from 'vitest';
import { todayInLima } from './lima-date';

describe('todayInLima', () => {
  it('devuelve la fecha de Lima a medianoche UTC', () => {
    expect(todayInLima(new Date('2026-12-16T15:00:00.000Z'))).toEqual(
      new Date('2026-12-16T00:00:00.000Z'),
    );
  });

  it('a las 23:30 de Lima sigue siendo hoy, aunque en UTC ya sea mañana', () => {
    // 2026-12-17T04:30Z es 2026-12-16 23:30 en Lima (UTC-5).
    expect(todayInLima(new Date('2026-12-17T04:30:00.000Z'))).toEqual(
      new Date('2026-12-16T00:00:00.000Z'),
    );
  });

  it('a las 00:00 de Lima ya es el día siguiente', () => {
    expect(todayInLima(new Date('2026-12-17T05:00:00.000Z'))).toEqual(
      new Date('2026-12-17T00:00:00.000Z'),
    );
  });
});
