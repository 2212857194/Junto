import { ensureAdmin } from "../roleMiddleware.js";

export default async function requireAdmin(req, res, next) {
  return ensureAdmin(req, res, next);
}
