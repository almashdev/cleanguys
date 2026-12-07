import type { Slice } from '../slice';
import { slice as pub } from './public';
import { slice as client } from './client';
import { slice as crew } from './crew';
import { slice as fleet } from './fleet';
import { slice as investor } from './investor';
import { slice as staff } from './staff';
import { slice as staffOps } from './staffOps';
import { slice as admin } from './admin';

export const slices: Slice[] = [pub, client, crew, fleet, investor, staff, staffOps, admin];
export const allPortals = slices.flatMap((s) => s.portals);
export const allAuth = slices.flatMap((s) => s.auth);
export const allScreens = Object.assign({}, ...slices.map((s) => s.screens)) as Slice['screens'];
export const allLinks = Object.assign({}, ...slices.map((s) => s.links)) as Slice['links'];
