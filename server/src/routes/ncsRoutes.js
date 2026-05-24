import { Router } from "express";
import { searchNcs, parsePdf, autofill, debugPdf, getPdfPages } from "../controllers/ncsController.js";
import { upload } from "../lib/upload.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.post("/ncs-search", asyncHandler(searchNcs));
router.post("/ncs-pdf-parse", upload.single("pdf"), asyncHandler(parsePdf));
router.post("/ncs-autofill", asyncHandler(autofill));
router.post("/ncs-pdf-debug", upload.single("pdf"), asyncHandler(debugPdf));
router.post("/ncs-pdf-pages", upload.single("pdf"), asyncHandler(getPdfPages));

export default router;
