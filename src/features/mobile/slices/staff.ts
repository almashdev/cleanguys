import { fail, type MobileModule } from '../respond';

export const module: MobileModule = { routes: [], handle: async () => fail('Not found.', 'not_found', 404) };
