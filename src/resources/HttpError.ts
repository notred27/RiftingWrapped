/** A failed API response. */
export class HttpError extends Error {
    status: number;

    constructor(status: number, message = `HTTP ${status}`) {
        super(message);
        this.status = status;
    }
}
