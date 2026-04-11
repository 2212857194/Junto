// DEPRECATED: auth.js removed — use requireAuth from ./requireAuth.js instead.
console.warn(
  "[DEPRECATED] auth.js is deprecated and should be removed. Use requireAuth middleware instead."
);

const deprecated = (req, res, next) => {
  console.error(
    "[DEPRECATED] auth.js middleware used. Please update imports to use requireAuth."
  );
  return res
    .status(500)
    .json({ success: false, error: "Deprecated middleware used" });
};

export { deprecated as verifyToken, deprecated as ensureGuest };
export default deprecated;
