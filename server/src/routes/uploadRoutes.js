import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = path.join(__dirname, "../../../uploads/images");

fs.mkdirSync(IMAGES_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, IMAGES_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".png";
    cb(null, `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
  },
});

const imgUpload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("이미지 파일만 업로드할 수 있습니다."));
  },
});

const anyStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, IMAGES_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || "";
    const base = path.basename(file.originalname, ext).slice(0, 40).replace(/[^a-zA-Z0-9가-힣._-]/g, "_");
    cb(null, `att_${Date.now()}_${base}${ext}`);
  },
});
const anyUpload = multer({ storage: anyStorage, limits: { fileSize: 20 * 1024 * 1024 } });

const router = Router();

router.post("/upload-image", imgUpload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ message: "파일이 없습니다." });
  res.json({ url: `/uploads/images/${req.file.filename}` });
});

router.post("/upload-file", anyUpload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ message: "파일이 없습니다." });
  res.json({ url: `/uploads/images/${req.file.filename}` });
});

export default router;
