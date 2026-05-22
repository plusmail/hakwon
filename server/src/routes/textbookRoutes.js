import { Router } from "express";
import { getTextbooks, createTextbook, updateTextbook, deleteTextbook } from "../controllers/textbookController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getTextbooks));
router.post("/", asyncHandler(createTextbook));
router.put("/:id", asyncHandler(updateTextbook));
router.delete("/:id", asyncHandler(deleteTextbook));

export default router;
