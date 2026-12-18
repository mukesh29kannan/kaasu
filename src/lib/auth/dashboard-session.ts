import { cache } from 'react';
import { getOptionalSession } from './session';

// Request-scoped React server cache: layout and page share one verified session lookup.
// API handlers continue validating sessions independently on each request.
export const getDashboardSession = cache(getOptionalSession);
