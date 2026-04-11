import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);

const model = genAI.getGenerativeModel({ model: process.env.GOOGLE_AI_MODEL });

const result = await model.generateContent("قل مرحبا بالعربية");

console.log(result.response.text());
