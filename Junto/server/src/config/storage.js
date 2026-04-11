import { S3Client } from "@aws-sdk/client-s3";
import dotenv from "dotenv";

dotenv.config();

export const tebiClient = new S3Client({
  region: process.env.TEBI_REGION || "auto",
  endpoint: process.env.TEBI_ENDPOINT,
  credentials: {
    accessKeyId: process.env.TEBI_ACCESS_KEY_ID,
    secretAccessKey: process.env.TEBI_SECRET_ACCESS_KEY,
  },
  forcePathStyle: true,
});
