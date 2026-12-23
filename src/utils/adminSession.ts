import { isVerifiedSuperAdminUser } from './adminPermissions';

export interface AdminSession {
  uid: string;
  unitId: string;
  email: string;
  session: string;
  expires: number;
}

export function activeAdminSession(
  grant: AdminSession | null,
  actor: { uid: string; email: string | null; emailVerified: boolean } | null,
  unitId?: string,
  targetEmail?: string,
) {
  return !!grant && !!actor?.emailVerified && isVerifiedSuperAdminUser(actor) &&
    grant.uid === actor.uid && !!grant.session && grant.expires > Date.now() &&
    grant.unitId === unitId && grant.email === targetEmail?.trim().toLowerCase();
}
