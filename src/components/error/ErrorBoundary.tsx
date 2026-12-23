import React, { type ReactNode } from "react";

/** `status` is set when an API request failed (HttpError). */
export type CaughtError = Error & { status?: number };

interface Props {
	fallback?: (error: CaughtError) => ReactNode;
	children?: ReactNode;
}

export default class ErrorBoundary extends React.Component<Props, { error: CaughtError | null }> {
	constructor(props: Props) {
		super(props);
		this.state = { error: null };
	}

	static getDerivedStateFromError(error: CaughtError) {
		return { error };
	}

	render() {
		if (this.state.error) {
			if (this.props.fallback) {
				return this.props.fallback(this.state.error);
			}

			return (
				<span className="generic-error">
					{this.state.error.message || "Unknown error"}
				</span>
			);
		}
		return this.props.children;
	}
}
