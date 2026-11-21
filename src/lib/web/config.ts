import { YouTubeWebConfigDefaults } from '@/lib/web/defaults';

// Loading the composites is what adds them to the registry
import '@/lib/web/routes/composite';

export { RouteConfig } from '@/lib/web/routes/registry';
export type { RouteRegistry } from '@/lib/web/routes/registry';


/**
 * A fresh copy of the web config defaults, safe to modify
 */
export const getWebConfig = (): YouTubeWebConfigDefaults => {
    return structuredClone(YouTubeWebConfigDefaults);
};
