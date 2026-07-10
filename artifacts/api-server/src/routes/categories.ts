import { Router, type IRouter } from "express";
import { asc } from "drizzle-orm";
import { db, categoriesTable } from "@workspace/db";
import {
  ListCategoriesResponse,
  CreateCategoryBody,
  CreateCategoryResponse,
} from "@workspace/api-zod";
import { getApprovedSessionUser } from "../lib/current-user";
import { hasPermission } from "../lib/permissions";

const router: IRouter = Router();

router.get("/categories", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const rows = await db
    .select()
    .from(categoriesTable)
    .orderBy(asc(categoriesTable.position));

  res.json(ListCategoriesResponse.parse(rows));
});

router.post("/categories", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_channels"))) {
    res.status(403).json({ error: "manage_channels permission required" });
    return;
  }

  const parsed = CreateCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [category] = await db
    .insert(categoriesTable)
    .values(parsed.data)
    .returning();

  res.status(201).json(CreateCategoryResponse.parse(category));
});

export default router;
