// Applies published website content (Admin → Website content) to every public page.
import { handlePage, type EdgeEnv } from '../src/server/edge';

export const onRequest: PagesFunction<EdgeEnv> = ({ request, env, next }) => handlePage(request, env, () => next());
