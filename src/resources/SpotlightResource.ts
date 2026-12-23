import { fetchCached } from "./fetchCached.ts";
import wrapPromise, { type Resource } from './wrapPromise.ts';
import { WRAP_YEAR } from './wrapYear.ts';
import type { SpotlightCard } from '../types/api.ts';

const COUNT = 8;

let cachedResource: Resource<SpotlightCard[]> | null = null;

export function createSpotlightResource() {
    if (cachedResource) return cachedResource;

    const promise = fetchCached<SpotlightCard[]>(
        `${import.meta.env.REACT_APP_API_ENDPOINT}/users/spotlight?year=${WRAP_YEAR}&count=${COUNT}`,
        `spotlight-${COUNT}`
    );

    cachedResource = wrapPromise(promise);
    return cachedResource;
}