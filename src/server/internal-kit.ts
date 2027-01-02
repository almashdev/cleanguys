// One import point for the kit's internal API pieces the route uses.
export { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, callStepsRoute, createInternalHandler, parseApprovalAction, parseDoorCall, decodeCursor, healthPayload, MAX_NOTE_CHARS, notSupported, page, REQUIRED_ACTIONS, type Route, type RouteContext } from '@almash/kit/internal';
import { LEAD_STATUSES } from '@almash/kit/track';
export const LEAD_STATUSES_V1 = [...LEAD_STATUSES];
