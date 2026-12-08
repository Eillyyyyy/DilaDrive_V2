// Read-side helpers used by the screens. In the prototype they are computed from mock data.
// In production the backend returns these results (eligibility, readiness, fare), and this
// module is replaced by calls to it.
export * from './mock/rules.js';
export { PLACES, placeById, isAirportTransfer, estimateRoute } from './mock/places.js';
export { COMPANY } from '../domain/constants.js';
