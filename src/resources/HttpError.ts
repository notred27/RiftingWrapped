/** A failed API response. `status` lets a page tell "not found" or "no data" from a real failure. */
export class HttpError extends Error {
    status: number;

    constructor(status: number, message = `HTTP ${status}`) {
        super(message);
        this.status = status;
    }
}
