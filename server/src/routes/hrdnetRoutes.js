import { Router } from "express";
import { debugPdf, parsePdf, applyPdf } from "../controllers/hrdnetController.js";
import { upload } from "../lib/upload.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.post("/hrdnet-pdf-debug", upload.single("pdf"), asyncHandler(debugPdf));
router.post("/hrdnet-pdf-parse", upload.single("pdf"), asyncHandler(parsePdf));
router.post("/hrdnet-pdf-apply", asyncHandler(applyPdf));

export default router;
