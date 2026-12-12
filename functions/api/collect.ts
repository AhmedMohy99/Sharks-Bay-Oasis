// First-party analytics endpoint (visitors who allowed analytics only).
import { collect, type CollectEnv } from '../../src/server/analytics';

export const onRequest: PagesFunction<CollectEnv> = ({ request, env }) => collect(request, env);
