import { fetchCached } from "./fetchCached.ts";
import wrapPromise from './wrapPromise.ts';
import { WRAP_YEAR } from './wrapYear.ts';

let cachedResource = null;
let cachedForCount = null;

export function createSpotlightResource(count = 8) {

    if (cachedResource && cachedForCount === count) {
        return cachedResource;
    }

    const promise = fetchCached(
        `${import.meta.env.REACT_APP_API_ENDPOINT}/users/spotlight?year=${WRAP_YEAR}&count=${count}`,
        `spotlight-${count}`
    );

    cachedResource = wrapPromise(promise);
    cachedForCount = count;
    return cachedResource;
}