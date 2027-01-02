declare module 'node:test' {
  export default function test(name: string, fn: () => void | Promise<void>): void;
}

declare module 'node:assert/strict' {
  interface AssertStrict {
    ok(value: unknown, message?: string): asserts value;
    equal<T>(actual: unknown, expected: T, message?: string): void;
    deepEqual<T>(actual: unknown, expected: T, message?: string): void;
  }
  const assert: AssertStrict;
  export default assert;
}
