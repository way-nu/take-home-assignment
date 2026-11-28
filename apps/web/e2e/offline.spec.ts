import { expect, test } from "./support";

test("losing the connection shows a banner and the app picks up again when it's back", async ({ page, context }) => {
    await expect(page.getByTestId("documents-list-row")).toHaveCount(3);
    await context.setOffline(true);
    await expect(page.getByTestId("offline-banner")).toContainText("You're offline");
    await context.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toBeHidden();
    await expect(page.getByTestId("documents-list-row")).toHaveCount(3);
});
