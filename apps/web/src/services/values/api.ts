import { ReviewResponseSchema } from "@app/contracts";
import { request } from "@/services/http";
import type { ValuesApi } from "./types";

export const valuesApi: ValuesApi = {
    review: (valueId, body) =>
        request(`/values/${encodeURIComponent(valueId)}/review`, ReviewResponseSchema, { method: "POST", json: body }),
};
