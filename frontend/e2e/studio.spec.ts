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
  await expect(page.locator(".studio-status")).toContainText("Saved locally");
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

test("orbit the live layer stack, recombine and return to editing", async ({
  page,
  context,
}) => {
  await page.goto("/studio?view=layers");
  await ready(page);
  const toggle = page.getByRole("button", { name: "3D layers", exact: true });
  const stack = page.getByRole("group", { name: /Layer stack, drag/ });
  const plates = stack.locator("[data-stack-layer]");
  const rig = stack.locator(".art-planes");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(plates).toHaveCount(6);
  await expect(plates.first()).toHaveAttribute(
    "data-stack-layer",
    "@background",
  );
  await expect(plates.last()).toHaveAttribute("data-stack-layer", "player");
  await expect(stack.locator("img").last()).toBeVisible();
  await context.setOffline(true);

  const before = await rig.getAttribute("style");
  const bounds = (await stack.boundingBox())!;
  await page.mouse.move(bounds.x + 10, bounds.y + 10);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 80, bounds.y + 32, { steps: 5 });
  await page.mouse.up();
  await expect(rig).not.toHaveAttribute("style", before!);
  await stack.press("Home");
  await expect(rig).toHaveAttribute("style", before!);
  await stack.press("ArrowLeft");
  await expect(rig).not.toHaveAttribute("style", before!);
  await page.getByRole("button", { name: "Reset layer view" }).click();
  await expect(rig).toHaveAttribute("style", before!);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();

  await stack.locator('[data-stack-layer="player"] .stack-label').click();
  await expect(
    page.getByRole("textbox", { name: "Object name", exact: true }),
  ).toHaveValue("Traveler");
  await page.getByRole("button", { name: "Hide Forest pine" }).click();
  await expect(plates).toHaveCount(5);
  await page
    .getByRole("button", { name: "Select Woodland cottage", exact: true })
    .click();
  const x = page.getByRole("spinbutton", { name: "Position X", exact: true });
  await x.fill("510");
  await x.press("Enter");
  await expect(stack.locator('[data-stack-layer="cottage"] img')).toHaveCSS(
    "left",
    "510px",
  );
  await page.getByRole("spinbutton", { name: "Depth", exact: true }).fill("12");
  await page
    .getByRole("spinbutton", { name: "Depth", exact: true })
    .press("Enter");
  await expect(plates.last()).toHaveAttribute("data-stack-layer", "cottage");
  const separation = page.getByRole("slider", { name: "Layer separation" });
  await separation.press("Home");
  await expect(separation).toHaveValue("0");
  await expect(page.getByText("Drag an object to move")).toBeVisible();
  await page
    .locator(".asset-dock")
    .getByRole("button", { name: "Traveler", exact: true })
    .click();
  const traveler = page.locator('[data-object="player"]');
  await expect(traveler).toHaveClass(/selected/);
  const y = page.getByRole("spinbutton", { name: "Position Y", exact: true });
  const { startX, startY } = await traveler.evaluate((node) => ({
    startX: parseFloat(node.style.left),
    startY: parseFloat(node.style.top),
  }));
  await expect(x).toHaveValue(String(startX));
  await expect(y).toHaveValue(String(startY));
  const sprite = (await traveler.boundingBox())!;
  const canvas = (await page.locator(".stage-scaler").boundingBox())!;
  const ratio = canvas.width / 960;
  const center = {
    x: sprite.x + sprite.width / 2,
    y: sprite.y + sprite.height / 2,
  };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 40 * ratio, center.y - 20 * ratio, {
    steps: 8,
  });
  await expect(traveler).toHaveCSS("left", startX + 40 + "px");
  await page.mouse.up();
  await expect(x).toHaveValue(String(startX + 40));
  await expect(y).toHaveValue(String(startY - 20));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(x).toHaveValue(String(startX));
  await expect(y).toHaveValue(String(startY));
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await separation.press("End");
  await expect(stack.locator('[data-stack-layer="player"] img')).toHaveCSS(
    "left",
    startX + 40 + "px",
  );
  await expect(stack.locator('[data-stack-layer="player"] img')).toHaveCSS(
    "top",
    startY - 20 + "px",
  );
  await toggle.click();
  await expect(page.locator('[data-object="cottage"]')).toHaveCSS(
    "left",
    "510px",
  );
  await context.setOffline(false);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByLabel("Player position")).not.toHaveText("0,0");
});

test("upload a background, manage independent scenes, and reopen after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Upload image", exact: true }).click();
  const upload = page.getByRole("dialog", { name: "Create scene from image" });
  await upload
    .getByLabel("Source image file")
    .setInputFiles("public/world/original.png");
  await upload.getByLabel("Scene name").fill("Harbour study");
  await upload.getByRole("button", { name: "Create background scene" }).click();
  await expect(page.locator(".world-switch strong")).toHaveText(
    "Harbour study",
  );
  await expect(page.locator(".bg-art")).toHaveAttribute(
    "src",
    /^\/api\/assets\/a-/,
  );
  await expect(
    page.getByRole("button", { name: "Select Demo traveler" }),
  ).toBeVisible();
  const originalLink = page.url();

  const libraryButton = page.getByRole("button", {
    name: "Scene library",
    exact: true,
  });
  const library = page.getByRole("dialog", { name: "Scene library" });
  await libraryButton.click();
  await library.getByRole("button", { name: "Save current as copy" }).click();
  await expect(page.locator(".world-switch strong")).toHaveText(
    "Harbour study (copy)",
  );
  expect(page.url()).not.toBe(originalLink);
  await page
    .getByRole("button", { name: "Scene settings", exact: true })
    .click();
  const name = page.getByRole("textbox", { name: "Scene name", exact: true });
  await name.fill("Night harbour");
  await name.press("Enter");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".studio-status")).toContainText("Saved locally");
  await page.reload();
  await expect(page.locator(".world-switch strong")).toHaveText(
    "Night harbour",
  );
  await libraryButton.click();
  await library
    .getByRole("button", { name: "Open Harbour study", exact: true })
    .click();
  await expect(page.locator(".world-switch strong")).toHaveText(
    "Harbour study",
  );
  await libraryButton.click();
  page.once("dialog", (dialog) => dialog.accept());
  await library.getByRole("button", { name: "Delete Night harbour" }).click();
  await expect(
    library.getByRole("button", { name: "Open Night harbour" }),
  ).toHaveCount(0);
  await expect(
    library.getByRole("button", { name: "Open Harbour study", exact: true }),
  ).toBeVisible();
});

test("review a confirmed offline provider response and play its generated scene", async ({
  page,
}) => {
  let submissions = 0;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/decompositions" && request.method() === "POST")
      submissions++;
  });
  const port = Number(process.env.SCENEBORN_TEST_PORT || 3217) + 1;
  await page.goto("http://127.0.0.1:" + port + "/studio?upload=1");
  const upload = page.getByRole("dialog", { name: "Create scene from image" });
  await upload
    .getByLabel("Source image file")
    .setInputFiles("public/world/original.png");
  await upload.getByLabel("Scene name").fill("Generated harbour");
  await upload.getByLabel(/Foreground objects/).fill("Harbour keeper");
  await upload.getByRole("button", { name: "Review estimate" }).click();
  await expect(upload.getByText(/Estimated image output/)).toContainText(
    "0.068",
  );
  expect(submissions).toBe(0);
  await upload
    .getByRole("button", { name: "Confirm paid decomposition" })
    .click();
  const review = page.getByRole("dialog", { name: "Review generated layers" });
  await review.getByLabel("Generated layer 1 name").fill("Harbour keeper");
  await review.getByLabel("Playable character").selectOption("object-0");
  await review
    .getByRole("button", { name: "Create scene", exact: true })
    .click();
  await expect(page.locator(".world-switch strong")).toHaveText(
    "Generated harbour",
  );
  await page.reload();
  await page.getByRole("button", { name: "Select Harbour keeper" }).click();
  await expect(
    page.getByRole("spinbutton", { name: "Position X", exact: true }),
  ).toHaveValue("15");
  await expect(
    page.getByRole("spinbutton", { name: "Position Y", exact: true }),
  ).toHaveValue("20");
  await expect(
    page.getByRole("combobox", { name: "Behaviour type" }),
  ).toHaveValue("player");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByLabel("Player position")).not.toHaveText("0,0");
  expect(submissions).toBe(1);
});
