/** Data read during render: throws the promise while loading (for Suspense), or the error if it failed. */
export interface Resource<T> {
	read(): T;
}

export default function wrapPromise<T>(promise: Promise<T>): Resource<T> {
	let status: "pending" | "success" | "error" = "pending";
	let result: T;
	let error: unknown;
	const suspender = promise.then(
		(res) => {
			status = "success";
			result = res;
		},
		(err: unknown) => {
			status = "error";
			error = err;
		}
	);

	return {
		read() {
			if (status === "pending") throw suspender;
			if (status === "error") throw error;
			return result;
		},
	};
}
