// Turns on two-factor for an admin session in tests (as the panel does on first visit).
import { code } from '../lib/totp.mjs';
export async function unlock(call,cookie) {
  const {body}=await call('/api/admin/2fa',{method:'POST',data:{action:'setup'},cookie});
  return call('/api/admin/2fa',{method:'POST',data:{code:code(body.secret)},cookie});
}
