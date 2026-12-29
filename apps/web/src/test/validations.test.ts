import { describe, expect, it } from 'vitest';
import { cancelRegistrationSchema, signupSchema } from '@/validations/schemas';

describe('validation schemas', () => {
  it('accepts valid student signup input and strips unknown role fields', () => {
    const parsed = signupSchema.safeParse({
      name: 'Alice Student',
      email: 'ALICE@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'Administrator',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('alice@example.com');
      expect('role' in parsed.data).toBe(false);
    }
  });

  it('rejects weak passwords and mismatched confirmation', () => {
    const weak = signupSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'onlyletters',
      confirmPassword: 'onlyletters',
    });
    expect(weak.success).toBe(false);

    const mismatch = signupSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123',
      confirmPassword: 'Different123',
    });
    expect(mismatch.success).toBe(false);
  });

  it('requires a meaningful cancellation reason', () => {
    expect(cancelRegistrationSchema.safeParse({ reason: 'no' }).success).toBe(false);
    expect(
      cancelRegistrationSchema.safeParse({ reason: 'Schedule conflict' }).success
    ).toBe(true);
  });
});
