// Admin API router primitives, shared by every admin module (admin-api.ts, admin-*.ts).
// ':id' matches a number, ':key' a lower-case id (media), so a path never matches by accident.
import { json } from './http';
import type { Ctx } from './auth';

export interface AdminEnv { DB: D1Database; MEDIA?: KVNamespace }
export type Handler = (ctx: Ctx, req: Request, url: URL, params: string[], db: D1Database, env: AdminEnv) => Promise<Response>;
export interface Route { method: string; pattern: RegExp; handler: Handler }
export const routes: Route[] = [];
export const on = (method: string, path: string, handler: Handler) =>
  routes.push({ method, pattern: new RegExp('^' + path.replace(/:key/g, '([a-z0-9]{10,32})').replace(/:[a-z]+/g, '([0-9]+)') + '$'), handler });
export const ok = (body: Record<string, unknown> = {}) => json(200, { ok: true, ...body });
