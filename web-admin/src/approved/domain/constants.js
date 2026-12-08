// Enumerations and fixed approved values shared by the screens and the mock services.
// Codes marked UNVERIFIED have not been checked against the Spring Boot enums.
export const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const TZ_OFFSET = 8 * HOUR; // Asia/Kuala_Lumpur, no daylight saving
export const myt = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi) - TZ_OFFSET;

export const BOOKING_STATUS = { PENDING: 'Pending', ASSIGNED: 'Assigned', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', CANCELLED: 'Cancelled', REJECTED: 'Rejected' };
export const ASSIGNMENT_STATUS = { HELD: 'Held', CONFIRMED: 'Confirmed', RELEASED: 'Released', REASSIGNED: 'Reassigned', COMPLETED: 'Completed' };
export const VERIFICATION = { PENDING: 'Pending', VERIFIED: 'Verified', REJECTED: 'Rejected' };
export const QUOTE_STATUS = { DRAFT: 'Draft', ISSUED: 'Issued', APPROVED: 'Approved', REJECTED: 'Rejected', EXPIRED: 'Expired', SUPERSEDED: 'Superseded' };
export const VEHICLE_STATUS = { ACTIVE: 'Active', MAINTENANCE: 'Maintenance', INACTIVE: 'Inactive' }; // UNVERIFIED
export const MILESTONE_LABELS = { ASSIGNED: 'Assigned', ON_THE_WAY: 'On The Way', ARRIVED_PICKUP: 'Arrived at Pickup', PICKED_UP: 'Passenger Picked Up', ARRIVED_DESTINATION: 'Arrived at Destination', COMPLETED: 'Completed' };
export const MILESTONES = Object.keys(MILESTONE_LABELS);
export const CATEGORY_ORDER = ['SEDAN', 'MPV', 'VAN10', 'VAN14', 'VAN18']; // codes UNVERIFIED
export const LUGGAGE_UNITS = { small: 1, medium: 2, large: 3 };

export const REASSIGN_WINDOW_MIN = 120;   // approved rule
export const SLOT_MINUTES = 30;           // approved rule
export const EXTRA_RATE_PER_MINUTE = 1;   // approved: RM60 per hour, fixed
export const EXPIRY_WARNING_DAYS = 30;    // display hint only, not a business rule

export const COMPANY = { name: 'Fadilah Transportion', docName: 'FADILAH TRANSPORTION', address: '122, Lorong Balai Raya, Batu 4, Jalan Gombak, 53000 Kuala Lumpur, Wilayah Persekutuan', regNo: 'TR0242559-U', phone: '0196668073', email: 'dila3602@gmail.com', bank: 'MAYBANK 164221509046 (FADILAH TRANSPORTION)', preparedBy: 'Fadilah' };
