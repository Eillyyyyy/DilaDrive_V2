/**
 * Production boundary for the Spring Boot REST API. NOT IMPLEMENTED.
 *
 * No endpoint is guessed. After the backend contracts are supplied:
 *   1. Map each name in ../contract.js to its real endpoint and DTO.
 *   2. Provide the read side (the screens currently read the mock snapshot through ../queries.js).
 *   3. Select this service in ../index.js.
 */
export function createRestService() {
  const pending = (operation) => ({ ok: false, error: `API integration pending: "${operation}" is not connected to the backend.`, fields: {} });
  return {
    kind: 'rest',
    snapshot() { throw new Error('API integration pending: no read endpoints are mapped.'); },
    async execute(operation) { return pending(operation); },
  };
}
