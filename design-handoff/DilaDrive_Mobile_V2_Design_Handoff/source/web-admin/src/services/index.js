// The only place that chooses between mock and production services.
// The REST adapter in ./api/restService.js is not selectable until its read side exists.
import { createMockService } from './mock/mockService.js';

export const service = createMockService();
