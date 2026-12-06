import { readFile } from "node:fs/promises";
import { Router, type IRouter } from "express";
import {
  CreateCardBody,
  CreateCardResponse,
  DeleteCardParams,
  DeleteTestParams,
  DeleteTestResponse,
  ListTestsResponse,
  GetCardsSummaryResponse,
  GetRandomCardQueryParams,
  GetRandomCardResponse,
  ListCardsQueryParams,
  ListCardsResponse,
  RenameCategoryBody,
  RenameCategoryResponse,
  CreateTestBody,
  CreateTestResponse,
  RenameTestBody,
  RenameTestParams,
  RenameTestResponse,
  UpdateCardBody,
  UpdateCardParams,
  UpdateCardResponse,
} from "@workspace/api-zod";
import {
  createCard,
  createTest,
  deleteCard,
  deleteTest,
  getImagePath,
  getRandomCard,
  getSummary,
  listCards,
  listTests,
  renameCategory,
  renameTest,
  updateCard,
} from "../lib/card-store";

const router: IRouter = Router();

function publicCard(card: Awaited<ReturnType<typeof createCard>>) {
  const { imageFile: _imageFile, ...result } = card;
  return result;
}

router.get("/cards/images/:filename", async (req, res, next) => {
  try {
    const imagePath = await getImagePath(req.params.filename);
    if (!imagePath) {
      res.status(404).json({ error: "Image not found" });
      return;
    }
    const image = await readFile(imagePath);
    res
      .type("image/jpeg")
      .set("Cache-Control", "public, max-age=31536000, immutable")
      .send(image);
  } catch (error) {
    next(error);
  }
});

router.get("/cards/summary", async (_req, res, next) => {
  try {
    res.json(GetCardsSummaryResponse.parse(await getSummary()));
  } catch (error) {
    next(error);
  }
});

router.get("/cards/random", async (req, res, next) => {
  try {
    const params = GetRandomCardQueryParams.parse(req.query);
    const card = await getRandomCard(params.category);
    if (!card) {
      res.status(404).json({ error: "No cards found" });
      return;
    }
    res.json(GetRandomCardResponse.parse(publicCard(card)));
  } catch (error) {
    next(error);
  }
});

router.get("/cards", async (req, res, next) => {
  try {
    const params = ListCardsQueryParams.parse(req.query);
    res.json(ListCardsResponse.parse((await listCards(params.category)).map(publicCard)));
  } catch (error) {
    next(error);
  }
});

router.post("/cards", async (req, res, next) => {
  try {
    const body = CreateCardBody.parse(req.body);
    const card = await createCard(body);
    res.status(201).json(CreateCardResponse.parse(publicCard(card)));
  } catch (error) {
    next(error);
  }
});

router.post("/cards/rename-category", async (req, res, next) => {
  try {
    const body = RenameCategoryBody.parse(req.body);
    const category = body.category.trim();
    const newName = body.newName.trim();
    if (!category || !newName) {
      res.status(400).json({ error: "Category names cannot be blank" });
      return;
    }
    const updated = await renameCategory(category, newName);
    res.json(RenameCategoryResponse.parse({ updated }));
  } catch (error) {
    next(error);
  }
});

router.get("/tests", async (_req, res, next) => {
  try {
    res.json(ListTestsResponse.parse(await listTests()));
  } catch (error) {
    next(error);
  }
});

router.post("/tests", async (req, res, next) => {
  try {
    const body = CreateTestBody.parse(req.body);
    const name = body.name.trim();
    if (!name) {
      res.status(400).json({ error: "Test name cannot be blank" });
      return;
    }
    const savedTest = await createTest({ ...body, name });
    res.status(201).json(CreateTestResponse.parse(savedTest));
  } catch (error) {
    next(error);
  }
});

router.patch("/tests/:id", async (req, res, next) => {
  try {
    const params = RenameTestParams.parse(req.params);
    const body = RenameTestBody.parse(req.body);
    const name = body.name.trim();
    if (!name) {
      res.status(400).json({ error: "Test name cannot be blank" });
      return;
    }
    const savedTest = await renameTest(params.id, name);
    if (!savedTest) {
      res.status(404).json({ error: "Test not found" });
      return;
    }
    res.json(RenameTestResponse.parse(savedTest));
  } catch (error) {
    next(error);
  }
});

router.delete("/tests/:id", async (req, res, next) => {
  try {
    const params = DeleteTestParams.parse(req.params);
    if (!(await deleteTest(params.id))) {
      res.status(404).json({ error: "Test not found" });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

router.patch("/cards/:id", async (req, res, next) => {
  try {
    const params = UpdateCardParams.parse(req.params);
    const body = UpdateCardBody.parse(req.body);
    const card = await updateCard(params.id, body);
    if (!card) {
      res.status(404).json({ error: "Card not found" });
      return;
    }
    res.json(UpdateCardResponse.parse(publicCard(card)));
  } catch (error) {
    next(error);
  }
});

router.delete("/cards/:id", async (req, res, next) => {
  try {
    const params = DeleteCardParams.parse(req.params);
    if (!(await deleteCard(params.id))) {
      res.status(404).json({ error: "Card not found" });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;