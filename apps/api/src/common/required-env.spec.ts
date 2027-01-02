import { assertRequiredEnv } from './required-env';

describe('assertRequiredEnv', () => {
  it('passes when every required variable has a value', () => {
    expect(() =>
      assertRequiredEnv({ DATABASE_URL: 'postgresql://db', JWT_SECRET: 's' }),
    ).not.toThrow();
  });

  it('names every variable that is missing or blank', () => {
    expect(() => assertRequiredEnv({ JWT_SECRET: ' ' })).toThrow(
      'Missing required environment variables: DATABASE_URL, JWT_SECRET',
    );
  });
});
