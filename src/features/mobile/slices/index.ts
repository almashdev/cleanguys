import type { MobileModule } from '../respond';
import { module as pub } from './public';
import { module as client } from './client';
import { module as crew } from './crew';
import { module as fleet } from './fleet';
import { module as investor } from './investor';
import { module as staff } from './staff';
import { module as staffOps } from './staff-ops';
import { module as admin } from './admin';

/** Every slice module, in match order. The route handler asks the module that owns a matched route to answer it. */
export const MODULES: readonly MobileModule[] = [pub, client, crew, fleet, investor, staff, staffOps, admin];
export const MODULE_ROUTES = MODULES.flatMap((m) => m.routes);
