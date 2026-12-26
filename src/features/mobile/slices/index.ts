import type { MobileModule } from '../respond';
import { mobileModule as pub } from './public';
import { mobileModule as client } from './client';
import { mobileModule as crew } from './crew';
import { mobileModule as fleet } from './fleet';
import { mobileModule as investor } from './investor';
import { mobileModule as staff } from './staff';
import { mobileModule as staffOps } from './staff-ops';
import { mobileModule as admin } from './admin';
import { mobileModule as glance } from './glance';
import { mobileModule as voice } from './voice';

/** Every slice module, in match order. The route handler asks the module that owns a matched route to answer it. */
export const MODULES: readonly MobileModule[] = [pub, client, crew, fleet, investor, staff, staffOps, admin, glance, voice];
export const MODULE_ROUTES = MODULES.flatMap((m) => m.routes);
