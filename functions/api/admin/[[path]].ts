// /api/admin/* — the private admin API. All logic, authentication and
// permission checks live in src/server/admin-api.ts.
import { handleAdmin, type AdminEnv } from '../../../src/server/admin-api';

export const onRequest: PagesFunction<AdminEnv> = ({ request, env }) => handleAdmin(request, env);
