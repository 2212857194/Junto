import verifyToken from "./auth.js";

const isAdmin = (req, res, next) => {
  if (req.user?.user_metadata?.role === "admin") {
    next();
  } else {
    res.status(403).send("Access Denied");
  }
};

export { verifyToken, isAdmin };
