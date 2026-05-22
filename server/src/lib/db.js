import { PrismaLibSql } from "@prisma/adapter-libsql";
import pkg from "@prisma/client";
import path from "path";
import { fileURLToPath } from "url";

const { PrismaClient } = pkg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, "../../trainees.db");

const adapter = new PrismaLibSql({ url: `file:${dbPath}` });

export const prisma = new PrismaClient({ adapter });
