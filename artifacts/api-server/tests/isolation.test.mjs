import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import sharp from "sharp";
import test from "node:test";

const packageRoot = path.resolve(import.meta.dirname, "..");
const entryPoint = path.join(packageRoot, "dist/index.mjs");
const testDataRoot = await mkdtemp(
  path.join(tmpdir(), "picture-flashcards-isolation-"),
);
const staticRoot = path.join(testDataRoot, "static");
await mkdir(staticRoot, { recursive: true });
await writeFile(
  path.join(staticRoot, "index.html"),
  "<!doctype html><html><body><div id=\"root\">flashcards-ui</div></body></html>",
);
await writeFile(path.join(staticRoot, "asset.txt"), "static-asset");

async function getFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

function startApi(port, dataDirectory, staticDirectory = staticRoot) {
  const child = spawn(process.execPath, [entryPoint], {
    cwd: packageRoot,
    env: {
      ...process.env,
      NODE_ENV: "production",
      APPLICATION_NAME: "picture-flashcards-api-test",
      INSTANCE_NAME: "isolation-test",
      HOST: "127.0.0.1",
      PORT: String(port),
      FLASHCARDS_DATA_DIR: dataDirectory,
      FLASHCARDS_STATIC_DIR: staticDirectory,
      SESSION_SECRET: "must-not-appear-in-logs",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let output = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  child.output = () => output;
  return child;
}

async function waitForHealth(child, port) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`API exited before becoming healthy:\n${child.output()}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/healthz`);
      if (response.ok) return response;
    } catch {
      // The server may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`API did not become healthy:\n${child.output()}`);
}

async function waitForExit(child) {
  if (child.exitCode !== null) return child.exitCode;
  const [code] = await once(child, "exit");
  return code;
}

async function stopApi(child) {
  if (child.exitCode === null) {
    child.kill("SIGTERM");
    await waitForExit(child);
  }
}

test.after(async () => {
  await rm(testDataRoot, { recursive: true, force: true });
});

test("rejects occupied ports without affecting the existing listener and shuts down cleanly", async () => {
  const port = await getFreePort();
  const firstDataRoot = path.join(testDataRoot, "first");
  const imageFile = "cache-test.jpg";
  const testImage = await sharp({
    create: {
      width: 8,
      height: 8,
      channels: 3,
      background: "#e5533d",
    },
  }).jpeg().toBuffer();
  const first = startApi(port, firstDataRoot);
  let second;

  try {
    const response = await waitForHealth(first, port);
    assert.deepEqual(await response.json(), { status: "ok" });

    const emptyCatalogue = await fetch(`http://127.0.0.1:${port}/api/cards`);
    assert.deepEqual(await emptyCatalogue.json(), []);
    await stat(path.join(firstDataRoot, "cards.json"));
    await stat(path.join(firstDataRoot, "images"));

    await mkdir(path.join(firstDataRoot, "images"), { recursive: true });
    await writeFile(path.join(firstDataRoot, "images", imageFile), testImage);
    await writeFile(path.join(firstDataRoot, "cards.json"), JSON.stringify([{
      id: "cache-test",
      title: "Persistent test card",
      category: null,
      imageUrl: `/api/cards/images/${imageFile}`,
      imageFile,
      isVisible: true,
      createdAt: "2026-10-12T00:00:00.000Z",
      updatedAt: "2026-10-12T00:00:00.000Z",
    }]));

    const home = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /flashcards-ui/);

    const clientRoute = await fetch(`http://127.0.0.1:${port}/admin`);
    assert.equal(clientRoute.status, 200);
    assert.match(await clientRoute.text(), /flashcards-ui/);

    const asset = await fetch(`http://127.0.0.1:${port}/asset.txt`);
    assert.equal(asset.status, 200);
    assert.equal(await asset.text(), "static-asset");

    const imageResponse = await fetch(
      `http://127.0.0.1:${port}/api/cards/images/${imageFile}`,
    );
    assert.equal(imageResponse.status, 200);
    assert.match(imageResponse.headers.get("content-type") ?? "", /image\/jpeg/);
    assert.equal(
      imageResponse.headers.get("cache-control"),
      "public, max-age=31536000, immutable",
    );
    const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
    assert.ok(imageBytes.length > 0);
    assert.equal(
      Number(imageResponse.headers.get("content-length")),
      imageBytes.length,
    );

    const missingApiRoute = await fetch(
      `http://127.0.0.1:${port}/api/does-not-exist`,
    );
    assert.equal(missingApiRoute.status, 404);

    second = startApi(port, path.join(testDataRoot, "second"));
    const secondExitCode = await waitForExit(second);
    assert.notEqual(secondExitCode, 0);
    assert.match(second.output(), /could not bind its requested listener|EADDRINUSE/);
    assert.doesNotMatch(second.output(), /must-not-appear-in-logs/);

    const firstStillHealthy = await fetch(`http://127.0.0.1:${port}/api/healthz`);
    assert.equal(firstStillHealthy.status, 200);

    await stopApi(first);
    await assert.rejects(
      fetch(`http://127.0.0.1:${port}/api/healthz`),
      /fetch failed|ECONNREFUSED/,
    );

    const replacement = startApi(port, firstDataRoot);
    try {
      const replacementResponse = await waitForHealth(replacement, port);
      assert.equal(replacementResponse.status, 200);
      const persistedCards = await fetch(`http://127.0.0.1:${port}/api/cards`);
      const [persistedCard] = await persistedCards.json();
      assert.equal(persistedCard?.title, "Persistent test card");
      assert.equal(persistedCard?.note, "");
    } finally {
      await stopApi(replacement);
    }
  } finally {
    await stopApi(first);
    if (second) await stopApi(second);
  }
});

test("preserves migrated catalogue and images and serves them from the persistent root", async () => {
  const legacyRoot = path.join(testDataRoot, "legacy-update");
  const persistentRoot = path.join(testDataRoot, "persistent-update");
  const imageFile = "migrated-card.jpg";
  const imageBytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#2d8f65" },
  }).jpeg().toBuffer();
  const card = {
    id: "migrated-card",
    title: "Existing card",
    category: "Migration",
    imageUrl: `/api/cards/images/${imageFile}`,
    imageFile,
    isVisible: true,
    createdAt: "2026-10-12T00:00:00.000Z",
    updatedAt: "2026-10-12T00:00:00.000Z",
  };
  await mkdir(path.join(legacyRoot, "images"), { recursive: true });
  await mkdir(persistentRoot, { recursive: true });
  await writeFile(path.join(legacyRoot, "cards.json"), `${JSON.stringify([card])}\n`);
  await writeFile(path.join(legacyRoot, "images", imageFile), imageBytes);

  const migrationScript = path.resolve(packageRoot, "../../scripts/migrate-persistent-data.sh");
  execFileSync("bash", [migrationScript, legacyRoot, persistentRoot], { encoding: "utf8" });
  assert.deepEqual(
    await readFile(path.join(legacyRoot, "cards.json")),
    await readFile(path.join(persistentRoot, "cards.json")),
  );
  assert.deepEqual(
    await readFile(path.join(legacyRoot, "images", imageFile)),
    await readFile(path.join(persistentRoot, "images", imageFile)),
  );

  const port = await getFreePort();
  const api = startApi(port, persistentRoot);
  try {
    await waitForHealth(api, port);
    const response = await fetch(`http://127.0.0.1:${port}/api/cards`);
    assert.equal((await response.json())[0]?.title, card.title);
    const imageResponse = await fetch(
      `http://127.0.0.1:${port}/api/cards/images/${imageFile}`,
    );
    assert.equal(imageResponse.status, 200);
    assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), imageBytes);
  } finally {
    await stopApi(api);
  }
});

test("upscales small uploaded images for crop and card display", async () => {
  const dataRoot = path.join(testDataRoot, "small-upload");
  const port = await getFreePort();
  const api = startApi(port, dataRoot);
  const smallImage = await sharp({
    create: { width: 24, height: 24, channels: 3, background: "#4a90e2" },
  }).png().toBuffer();

  try {
    await waitForHealth(api, port);
    const response = await fetch(`http://127.0.0.1:${port}/api/cards`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Small uploaded picture",
        note: "First line\nSecond line",
        category: null,
        imageData: `data:image/png;base64,${smallImage.toString("base64")}`,
      }),
    });
    const responseBody = await response.text();
    assert.equal(response.status, 201, `${responseBody}\n${api.output()}`);
    const card = JSON.parse(responseBody);
    assert.equal(card.note, "First line\nSecond line");

    const updateResponse = await fetch(
      `http://127.0.0.1:${port}/api/cards/${card.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: card.title,
          note: "Updated note",
          category: null,
        }),
      },
    );
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).note, "Updated note");

    const imageResponse = await fetch(`http://127.0.0.1:${port}${card.imageUrl}`);
    assert.equal(imageResponse.status, 200);
    const output = await sharp(Buffer.from(await imageResponse.arrayBuffer())).metadata();
    assert.ok((output.width ?? 0) >= 1400);
    assert.ok((output.height ?? 0) >= 1750);
  } finally {
    await stopApi(api);
  }
});

test("renames every card in a category without changing other cards", async () => {
  const dataRoot = path.join(testDataRoot, "category-rename");
  const port = await getFreePort();
  const api = startApi(port, dataRoot);
  const cards = [
    {
      id: "pet-one",
      title: "Cat",
      category: "Pets",
      imageUrl: "/api/cards/images/pet-one.jpg",
      imageFile: "pet-one.jpg",
      isVisible: true,
      createdAt: "2026-10-12T00:00:00.000Z",
      updatedAt: "2026-10-12T00:00:00.000Z",
    },
    {
      id: "pet-two",
      title: "Dog",
      category: "pets",
      imageUrl: "/api/cards/images/pet-two.jpg",
      imageFile: "pet-two.jpg",
      isVisible: true,
      createdAt: "2026-10-12T00:00:00.000Z",
      updatedAt: "2026-10-12T00:00:00.000Z",
    },
    {
      id: "family-one",
      title: "House",
      category: "Family",
      imageUrl: "/api/cards/images/family-one.jpg",
      imageFile: "family-one.jpg",
      isVisible: true,
      createdAt: "2026-10-12T00:00:00.000Z",
      updatedAt: "2026-10-12T00:00:00.000Z",
    },
  ];
  await mkdir(dataRoot, { recursive: true });
  await writeFile(path.join(dataRoot, "cards.json"), `${JSON.stringify(cards)}\n`);

  try {
    await waitForHealth(api, port);
    const savedTestResponse = await fetch(`http://127.0.0.1:${port}/api/tests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Pet practice",
        categories: ["pets"],
        textCase: "upper",
        clickToReveal: false,
      }),
    });
    assert.equal(savedTestResponse.status, 201);

    const renameResponse = await fetch(
      `http://127.0.0.1:${port}/api/cards/rename-category`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category: "Pets", newName: "Animals" }),
      },
    );
    assert.equal(renameResponse.status, 200);
    assert.deepEqual(await renameResponse.json(), { updated: 2 });

    const listResponse = await fetch(`http://127.0.0.1:${port}/api/cards`);
    const renamedCards = await listResponse.json();
    assert.deepEqual(
      renamedCards.map(({ id, category }) => [id, category]),
      [
        ["pet-one", "Animals"],
        ["pet-two", "Animals"],
        ["family-one", "Family"],
      ],
    );
    const [savedTest] = await (await fetch(`http://127.0.0.1:${port}/api/tests`)).json();
    assert.deepEqual(savedTest?.categories, ["animals"]);
  } finally {
    await stopApi(api);
  }
});

test("saved slideshow tests persist and support rename and delete", async () => {
  const dataRoot = path.join(testDataRoot, "saved-tests");
  const port = await getFreePort();
  const config = {
    name: "Evening practice",
    categories: ["pets", "home"],
    textCase: "mixed",
    clickToReveal: true,
    showCategory: true,
  };
  const firstApi = startApi(port, dataRoot);
  let replacementApi;

  try {
    await waitForHealth(firstApi, port);
    const createResponse = await fetch(`http://127.0.0.1:${port}/api/tests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(config),
    });
    assert.equal(createResponse.status, 201);
    const createdTest = await createResponse.json();
    assert.equal(createdTest.name, config.name);
    assert.deepEqual(createdTest.categories, config.categories);
    assert.equal(createdTest.clickToReveal, true);
    assert.equal(createdTest.showCategory, true);
    await stopApi(firstApi);

    replacementApi = startApi(port, dataRoot);
    await waitForHealth(replacementApi, port);
    const listResponse = await fetch(`http://127.0.0.1:${port}/api/tests`);
    assert.deepEqual(await listResponse.json(), [createdTest]);

    const renameResponse = await fetch(
      `http://127.0.0.1:${port}/api/tests/${createdTest.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Weekend practice" }),
      },
    );
    assert.equal(renameResponse.status, 200);
    assert.equal((await renameResponse.json()).name, "Weekend practice");

    const deleteResponse = await fetch(
      `http://127.0.0.1:${port}/api/tests/${createdTest.id}`,
      { method: "DELETE" },
    );
    assert.equal(deleteResponse.status, 204);
    assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/api/tests`)).json(), []);
  } finally {
    await stopApi(firstApi);
    if (replacementApi) await stopApi(replacementApi);
  }
});