import { Router } from "express";
import { getSettings, updateSettings } from "../controllers/settingsController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getSettings));
router.put("/", asyncHandler(updateSettings));

export default router;
