'use client';
import { RouteProgress as KitProgress } from '@almash/kit/loader';
import { shapeFor } from './skeletons';

// The kit's tap feedback and page skeletons (REQ-078) with CleanGuys' route map; a subcontractor's files are downloads.
const DOWNLOADS = ['subcontractor/files'];
export function RouteProgress() { return <KitProgress shapeFor={shapeFor} downloads={DOWNLOADS} />; }
