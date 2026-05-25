import { Router } from "express";
import {
  getSubjects, getSubject, createSubject, updateSubject, deleteSubject, patchElements,
  reorderSubjects,
  getForm1, putForm1, getForm2, putForm2, getForm3, putForm3,
  getForm4, putForm4, getForm5, putForm5, getForm6, putForm6,
  getRetests, createRetest,
  getPoorPerformers, upsertPoorPerformer, importFromExcel,
  getSubjectPdf, uploadSubjectPdf, deleteSubjectPdf,
} from "../controllers/subjectController.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { upload } from "../lib/upload.js";

const router = Router();

router.get("/", asyncHandler(getSubjects));
router.post("/import-from-excel", asyncHandler(importFromExcel));
router.patch("/reorder", asyncHandler(reorderSubjects));
router.get("/:id", asyncHandler(getSubject));
router.post("/", asyncHandler(createSubject));
router.put("/:id", asyncHandler(updateSubject));
router.patch("/:id/elements", asyncHandler(patchElements));
router.delete("/:id", asyncHandler(deleteSubject));

router.get("/:id/form1", asyncHandler(getForm1));
router.put("/:id/form1", asyncHandler(putForm1));
router.get("/:id/form2", asyncHandler(getForm2));
router.put("/:id/form2", asyncHandler(putForm2));
router.get("/:id/form3", asyncHandler(getForm3));
router.put("/:id/form3", asyncHandler(putForm3));
router.get("/:id/form4", asyncHandler(getForm4));
router.put("/:id/form4", asyncHandler(putForm4));
router.get("/:id/form5", asyncHandler(getForm5));
router.put("/:id/form5", asyncHandler(putForm5));
router.get("/:id/form6", asyncHandler(getForm6));
router.put("/:id/form6", asyncHandler(putForm6));

router.get("/:id/pdf", asyncHandler(getSubjectPdf));
router.post("/:id/pdf", upload.single("pdf"), asyncHandler(uploadSubjectPdf));
router.delete("/:id/pdf", asyncHandler(deleteSubjectPdf));

router.get("/:id/retests", asyncHandler(getRetests));
router.post("/:id/retests", asyncHandler(createRetest));
router.get("/:id/poor-performers", asyncHandler(getPoorPerformers));
router.put("/:subId/poor-performers/:traineeId", asyncHandler(upsertPoorPerformer));

export default router;
