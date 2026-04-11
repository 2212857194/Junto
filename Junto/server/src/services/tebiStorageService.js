import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { tebiClient as configuredClient } from "../config/storage.js";

const tebiClient = configuredClient;

class TebiStorageService {
  constructor() {
    this.bucketName = process.env.TEBI_BUCKET_NAME;
  }

  // الوظائف الحالية (محفوظة)
  async uploadFile(fileBuffer, fileName, contentType) {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: `calendar-attachments/${fileName}`,
        Body: fileBuffer,
        ContentType: contentType,
      });

      await tebiClient.send(command);

      return `${process.env.TEBI_PUBLIC_URL}/calendar-attachments/${fileName}`;
    } catch (error) {
      console.error("Error uploading file to TEBI:", error?.message || error);
      throw error;
    }
  }

  async uploadEventAttachments(eventId, files) {
    const attachments = [];

    for (const file of files) {
      const fileUrl = await this.uploadFile(
        file.buffer,
        `${eventId}_${Date.now()}_${file.originalname}`,
        file.mimetype
      );

      attachments.push({
        name: file.originalname,
        url: fileUrl,
        type: file.mimetype,
        size: file.size,
      });
    }

    return attachments;
  }

  async deleteFile(fileUrl) {
    try {
      const fileName = fileUrl.split("/").pop();
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: `calendar-attachments/${fileName}`,
      });

      await tebiClient.send(command);
    } catch (error) {
      console.error("Error deleting file from TEBI:", error?.message || error);
      throw error;
    }
  }

  // الوظائف الجديدة المطلوبة
  async uploadRecording(recordingBlob) {
    try {
      const fileName = `recordings/${Date.now()}-${Math.random()
        .toString(36)
        .substring(7)}.webm`;

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: fileName,
        Body: recordingBlob,
        ContentType: "video/webm",
      });

      await tebiClient.send(command);
      return `${process.env.TEBI_PUBLIC_URL}/${fileName}`;
    } catch (error) {
      console.error(
        "Error uploading recording to TEBI:",
        error?.message || error
      );
      throw error;
    }
  }

  async uploadFileFromData(fileData) {
    try {
      // fileData may include: buffer, name, type, folder
      const folder = (fileData.folder || "files").replace(/^\/+|\/+$/g, "");
      const safeName = fileData.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileName = `${folder}/${Date.now()}-${safeName}`;

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: fileName,
        Body: fileData.buffer,
        ContentType: fileData.type,
      });

      await tebiClient.send(command);
      return `${process.env.TEBI_PUBLIC_URL}/${fileName}`;
    } catch (error) {
      console.error("Error uploading file to TEBI:", error?.message || error);
      throw error;
    }
  }

  async generatePresignedUrl(fileName, responseContentDisposition = null) {
    try {
      const params = {
        Bucket: this.bucketName,
        Key: fileName,
      };

      if (responseContentDisposition) {
        // AWS SDK expects ResponseContentDisposition to be provided in the GetObjectCommand
        params.ResponseContentDisposition = responseContentDisposition;
      }

      const command = new GetObjectCommand(params);

      return await getSignedUrl(tebiClient, command, { expiresIn: 3600 }); // 1 hour
    } catch (error) {
      console.error("Error generating presigned URL:", error?.message || error);
      throw error;
    }
  }
}

export default new TebiStorageService();
