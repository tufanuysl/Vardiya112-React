export function isPermissionDenied(err: unknown): boolean {
  const { code, cause } = (err ?? {}) as { code?: string; cause?: { code?: string } };
  return code === 'permission-denied' || cause?.code === 'permission-denied';
}
