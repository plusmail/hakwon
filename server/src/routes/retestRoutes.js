import { Router } from "express";
import { updateRetest, deleteRetest } from "../controllers/subjectController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.put("/:id", asyncHandler(updateRetest));
router.delete("/:id", asyncHandler(deleteRetest));

export default router;
