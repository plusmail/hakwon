import { Router } from "express";
import { chat } from "../controllers/chatController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.post("/chat", asyncHandler(chat));

export default router;
