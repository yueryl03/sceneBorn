import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
  // The complete app must work on loopback. External requests are a test failure.
  await context.route(/^https?:\/\//, (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost")
      throw Error("Unexpected external request to " + u.hostname);
    return route.continue();
  });
});
async function ready(page: Page) {
  await expect(
    page.getByRole("button", { name: "Select Woodland cottage", exact: true }),
  ).toBeVisible();
}
test("review layers, drag an object, change behaviour, play, interact, save and reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "One image",
  );
  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await expect(page.locator(".art-planes")).toHaveClass(/exploded/);
  await page.getByRole("link", { name: "Open scene editor" }).click();
  await ready(page);
  await page
    .getByRole("button", { name: "Review sample layers", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("checkbox")).toHaveCount(5);
  await page.getByRole("button", { name: "Load sample world" }).click();
  await page
    .getByRole("button", { name: "Select Woodland cottage", exact: true })
    .click();
  const field = page.getByRole("spinbutton", {
    name: "Position X",
    exact: true,
  });
  const startX = Number(await field.inputValue());
  const cottage = page.locator('[data-object="cottage"]');
  const box = (await cottage.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width * 0.5 + 28,
    box.y + box.height * 0.5 + 4,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => Number(await field.inputValue()))
    .toBeGreaterThan(startX);
  const movedX = await field.inputValue();
  await page
    .getByRole("combobox", { name: "Behaviour type" })
    .selectOption("pulse");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.locator("canvas[aria-label='Playable world']"),
  ).toBeVisible();
  const position = page.getByLabel("Player position");
  await expect(position).not.toHaveText("0,0");
  const start = await position.textContent();
  await page.keyboard.down("ArrowRight");
  await expect.poll(() => position.textContent()).not.toBe(start);
  await page.keyboard.up("ArrowRight");
  await expect(page.locator(".game-dialogue")).toContainText("Trail sign");
  await page.keyboard.press("e");
  await expect(page.locator(".game-dialogue")).toContainText(
    "Follow the trail",
  );
  await page.keyboard.down("ArrowLeft");
  try {
    await expect(page.getByLabel("Inventory")).toHaveText("1", {
      timeout: 4000,
    });
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
  await page.getByRole("button", { name: "Restart scene" }).click();
  await expect(page.getByLabel("Inventory")).toHaveText("0");
  await page.getByRole("button", { name: "Editor", exact: true }).click();
  await expect(field).toHaveValue(movedX);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.reload();
  await ready(page);
  await expect(field).toHaveValue(movedX);
  await expect(
    page.getByRole("combobox", { name: "Behaviour type" }),
  ).toHaveValue("pulse");
  await expect(page.locator(".studio-status")).toContainText("Saved locally");
  expect(errors).toEqual([]);
});
test("ZIP export and import retain a changed graph and embedded assets", async ({
  page,
}, info) => {
  await page.goto("/studio");
  await ready(page);
  await page
    .getByRole("textbox", { name: "Object name", exact: true })
    .fill("Valley lodge");
  await page
    .getByRole("textbox", { name: "Object name", exact: true })
    .press("Enter");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const path = info.outputPath("world.zip");
  await (await download).saveAs(path);
  await page.reload();
  await ready(page);
  await page.getByLabel("Scene ZIP file").setInputFiles(path);
  await expect(
    page.getByRole("button", { name: "Select Valley lodge", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".bg-art")).toHaveAttribute(
    "src",
    /^data:image\/png;base64,/,
  );
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByLabel("Player position")).not.toHaveText("0,0");
});
test("layer visibility and history, scene settings and narrow-screen panels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 830 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await ready(page);
  await page.getByRole("button", { name: "Hide Woodland cottage" }).click();
  await expect(page.locator('[data-object="cottage"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator('[data-object="cottage"]')).toHaveCount(1);
  await page
    .getByRole("button", { name: "Scene settings", exact: true })
    .click();
  await expect(
    page.getByRole("spinbutton", { name: "Region width", exact: true }),
  ).toBeVisible();
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflows).toBe(false);
});
test("configured Arcade collision stops an offline player at the cottage wall", async ({
  page,
  context,
}) => {
  await page.goto("/studio");
  await ready(page);
  for (const [name, value] of [
    ["Position X", "440"],
    ["Position Y", "282"],
  ]) {
    const field = page.getByRole("spinbutton", { name, exact: true });
    await field.fill(value);
    await field.press("Enter");
  }
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const output = page.getByLabel("Player position");
  await expect(output).not.toHaveText("0,0");
  await context.setOffline(true);
  const x = async () => Number((await output.textContent())?.split(",")[0]);
  const start = await x();
  await page.keyboard.down("ArrowRight");
  try {
    await expect.poll(x).toBeGreaterThan(start);
    // Half a second of movement would carry an unobstructed player beyond x=500.
    await page.waitForTimeout(550);
    expect(await x()).toBeGreaterThanOrEqual(452);
    expect(await x()).toBeLessThanOrEqual(454);
  } finally {
    await page.keyboard.up("ArrowRight");
    await context.setOffline(false);
  }
});
