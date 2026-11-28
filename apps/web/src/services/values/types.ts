import type { ReviewRequest, ReviewResponse } from "@app/contracts";

export type { ReviewRequest, ReviewResponse } from "@app/contracts";

export interface ValuesApi {
    review(valueId: string, body: ReviewRequest): Promise<ReviewResponse>;
}
