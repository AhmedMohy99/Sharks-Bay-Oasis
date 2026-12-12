// Media library files: /media/<id>/<version>/<orig|w480|w960|w1600|w2400>
import { serveMedia } from '../../src/server/admin-media';

export const onRequest: PagesFunction<{ MEDIA?: KVNamespace }> = ({ request, env }) => serveMedia(request, env);
