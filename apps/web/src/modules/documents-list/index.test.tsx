import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { setScenario } from "@/mock-data/control";
import { pdfFile } from "@/mock-data/test-helpers";
import { renderWithQuery } from "@/test/render";
import DocumentsList from ".";

describe("DocumentsList screen", () => {
    it("lists documents, needing attention first, with progress", async () => {
        renderWithQuery(<DocumentsList />);
        const rows = await screen.findAllByTestId("documents-list-row");
        expect(rows.map((r) => r.getAttribute("data-doc-id"))).toEqual([
            "doc-report-001",
            "doc-lease-001",
            "doc-invoice-001",
        ]);
        expect(screen.getByTestId("documents-list-summary")).toHaveTextContent("3 documents · 2 need review");
        const [report, , invoice] = rows;
        expect(within(report as HTMLElement).getByTestId("documents-list-row-action")).toHaveTextContent("Review 6");
        expect(within(report as HTMLElement).getByTestId("documents-list-row-progress")).toHaveTextContent(
            "5 pending · 1 gap",
        );
        expect(within(invoice as HTMLElement).getByTestId("documents-list-row-action")).toHaveTextContent("Open");
    });

    it("shows the empty state", async () => {
        setScenario("documents.list", "empty");
        renderWithQuery(<DocumentsList />);
        expect(await screen.findByTestId("documents-list-empty")).toHaveTextContent("No documents yet");
    });

    it("shows a load error with a retry", async () => {
        setScenario("documents.list", "internal_error");
        renderWithQuery(<DocumentsList />);
        expect(await screen.findByTestId("documents-list-error")).toHaveTextContent("Couldn't load documents");
        expect(screen.getByTestId("documents-list-error-retry")).toBeInTheDocument();
    });

    it("uploads a document and shows friendly upload errors", async () => {
        const user = userEvent.setup();
        renderWithQuery(<DocumentsList />);
        await screen.findAllByTestId("documents-list-row");

        await user.click(screen.getByTestId("documents-list-upload"));
        const submit = screen.getByTestId("upload-dialog-submit");
        expect(submit).toBeDisabled();

        await user.click(screen.getByTestId("upload-dialog-type-lease"));
        await user.upload(screen.getByTestId("upload-dialog-file"), new File(["hello"], "notes.pdf"));
        await user.click(submit);
        expect(await screen.findByTestId("upload-dialog-error")).toHaveTextContent("That file isn't a PDF.");

        await user.upload(screen.getByTestId("upload-dialog-file"), pdfFile("lease-excerpt-001.pdf"));
        expect(screen.getByTestId("upload-dialog-file-name")).toHaveTextContent("lease-excerpt-001.pdf");
        await user.click(submit);
        await waitFor(() => expect(screen.queryByTestId("upload-dialog")).not.toBeInTheDocument());
        await waitFor(() => expect(screen.getAllByTestId("documents-list-row")).toHaveLength(4));
    });
});
