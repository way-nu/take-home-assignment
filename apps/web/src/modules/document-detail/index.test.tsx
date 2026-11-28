import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentsMock } from "@/mock-data/handlers/documents";
import { setExtractionTime, setScenario } from "@/mock-data/control";
import { pdfFile } from "@/mock-data/test-helpers";
import { renderWithQuery } from "@/test/render";
import DocumentDetail from ".";

const navigation = vi.hoisted(() => ({ id: "doc-report-001", search: "", push: vi.fn() }));

vi.mock("next/navigation", () => ({
    useParams: () => ({ id: navigation.id }),
    useSearchParams: () => new URLSearchParams(navigation.search),
    useRouter: () => ({ push: navigation.push }),
}));

function valueRow(field: string): HTMLElement {
    const row = screen.getAllByTestId("document-detail-value").find((el) => el.getAttribute("data-field") === field);
    if (!row) throw new Error(`no row for ${field}`);
    return row;
}

beforeEach(() => {
    navigation.id = "doc-report-001";
    navigation.search = "";
});

afterEach(() => {
    vi.useRealTimers();
});

describe("DocumentDetail screen", () => {
    it("shows the gap with its reason above the pending values, and highlights the selected quote", async () => {
        const user = userEvent.setup();
        renderWithQuery(<DocumentDetail />);
        const gaps = await screen.findByTestId("document-detail-section-gaps");
        expect(gaps).toHaveTextContent("Gaps · 1");
        expect(within(gaps).getByTestId("document-detail-gap-reason")).toHaveTextContent(
            "Not in document. The report covers vacancy and rents",
        );
        expect(screen.getByTestId("document-detail-section-pending")).toHaveTextContent("Pending · 5");

        // The first pending value with a quote is selected by default.
        expect(screen.getByTestId("document-detail-evidence-mark")).toHaveTextContent("Reporting Period: Q3 2025");
        await user.click(within(valueRow("vacancy_rate")).getByTestId("document-detail-select"));
        expect(screen.getByTestId("document-detail-evidence-mark")).toHaveTextContent("vacancy rate declined to 4.2%");
        expect(screen.getByTestId("document-detail-evidence-caption")).toHaveTextContent(
            "Showing quote for vacancy_rate",
        );
    });

    it("approves a value and confirms a gap; both move to Reviewed", async () => {
        const user = userEvent.setup();
        renderWithQuery(<DocumentDetail />);
        await screen.findByTestId("document-detail-section-pending");

        await user.click(within(valueRow("report_quarter")).getByTestId("document-detail-approve"));
        await user.click(within(valueRow("median_household_income")).getByTestId("document-detail-confirm-gap"));

        const reviewed = await screen.findByTestId("document-detail-section-reviewed");
        await waitFor(() => expect(reviewed).toHaveTextContent("Reviewed · 2"));
        expect(
            within(valueRow("median_household_income")).getByTestId("document-detail-value-state"),
        ).toHaveTextContent("Confirmed not in document");
        expect(screen.queryByTestId("document-detail-section-gaps")).not.toBeInTheDocument();
        expect(screen.getByTestId("document-detail-summary")).toHaveTextContent("4 pending");
    });

    it("corrects a value: a bad input gets a typed error, a good one is saved beside the extracted value", async () => {
        const user = userEvent.setup();
        renderWithQuery(<DocumentDetail />);
        await screen.findByTestId("document-detail-section-pending");

        await user.click(within(valueRow("average_rent_1br")).getByTestId("document-detail-correct"));
        const input = screen.getByTestId("document-detail-correct-value");
        expect(input).toHaveValue("$1,985.00");

        await user.clear(input);
        await user.type(input, "about two grand");
        await user.click(screen.getByTestId("document-detail-correct-save"));
        expect(await screen.findByTestId("document-detail-review-error")).toHaveTextContent(
            "That doesn't look like an amount.",
        );

        await user.clear(input);
        await user.type(input, "$1,990");
        expect(screen.getByTestId("document-detail-correct-preview")).toHaveTextContent("saved as 1990.00 USD");
        await user.type(screen.getByTestId("document-detail-correct-note"), "Asking rent, not achieved rent");
        await user.click(screen.getByTestId("document-detail-correct-save"));

        await waitFor(() =>
            expect(within(valueRow("average_rent_1br")).getByTestId("document-detail-value-state")).toHaveTextContent(
                "Corrected",
            ),
        );
        const row = valueRow("average_rent_1br");
        expect(within(row).getByTestId("document-detail-value-text")).toHaveTextContent("$1,990.00");
        expect(row).toHaveTextContent("Extracted as “$1,985.00 USD” · note: Asking rent, not achieved rent");
    });

    it("tells the reviewer when a newer version took over", async () => {
        const user = userEvent.setup();
        setScenario("values.review", "version_not_current");
        renderWithQuery(<DocumentDetail />);
        await screen.findByTestId("document-detail-section-pending");
        await user.click(within(valueRow("market_area")).getByTestId("document-detail-approve"));
        const error = await screen.findByTestId("document-detail-review-error");
        expect(error).toHaveTextContent("A newer version finished extracting. This review wasn't saved.");
        await user.click(within(error).getByTestId("document-detail-open-latest"));
        expect(navigation.push).toHaveBeenCalledWith("/documents/doc-report-001");
    });

    it("shows changed values beside v1's value and review after a re-extraction", async () => {
        navigation.id = "doc-invoice-001";
        vi.useFakeTimers({ toFake: ["Date"] });
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        vi.setSystemTime(Date.now() + 1000);

        renderWithQuery(<DocumentDetail />);
        expect(await screen.findByTestId("document-detail-summary")).toHaveTextContent(
            "2 values changed in v2 and need review.3 carried over from v1 with their reviews · 0 gaps",
        );
        const changed = screen.getByTestId("document-detail-section-changed");
        expect(changed).toHaveTextContent("Needs review · 2");
        const total = valueRow("total_amount");
        expect(within(total).getByTestId("document-detail-previous")).toHaveTextContent("v1 value$5,230.29");
        expect(within(total).getByTestId("document-detail-previous")).toHaveTextContent("Approved on v1");
        expect(screen.getByTestId("document-detail-section-carried")).toHaveTextContent("Carried over from v1 · 3");
        expect(within(valueRow("vendor_name")).getByTestId("document-detail-value-state")).toHaveTextContent(
            "Carried over · Corrected",
        );
        expect(screen.getByTestId("document-detail-history")).toHaveTextContent("Versions · 2");
    });

    it("shows the extracting state for a fresh upload, then the failed state with retry", async () => {
        const user = userEvent.setup();
        setExtractionTime(60_000);
        const { id } = await documentsMock.upload({ type: "lease", file: pdfFile("lease-excerpt-001.pdf") });
        navigation.id = id;
        const { unmount } = renderWithQuery(<DocumentDetail />);
        expect(await screen.findByTestId("document-detail-queued")).toHaveTextContent("Waiting to extract the lease");
        unmount();

        setExtractionTime(0);
        setScenario("extraction", "failed");
        await new Promise((resolve) => setTimeout(resolve, 450));
        renderWithQuery(<DocumentDetail />);
        const failed = await screen.findByTestId("document-detail-failed");
        expect(failed).toHaveTextContent("Extraction failed");
        expect(failed).toHaveTextContent("llm_timeout");

        setScenario("extraction", "stuck");
        await user.click(screen.getByTestId("document-detail-retry"));
        expect(await screen.findByTestId("document-detail-queued")).toBeInTheDocument();
    });

    it("shows not found for an unknown document", async () => {
        navigation.id = "doc-nope";
        renderWithQuery(<DocumentDetail />);
        expect(await screen.findByTestId("document-detail-error")).toHaveTextContent("Document not found");
    });
});
