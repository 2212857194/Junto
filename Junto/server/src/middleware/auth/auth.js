import jwt from "jsonwebtoken";

const verifyToken = async (req, res, next) => {
  const token = req.cookies.access_token;
  if (!token) {
    return res.redirect("/auth/login");
  }

  try {
    const {
      data: { user },
    } = await req.supabase.auth.getUser(token);
    if (!user) {
      return res.redirect("/auth/login");
    }

    req.user = user;
    next();
  } catch (error) {
    console.error("JWT verification error:", error);
    res.redirect("/auth/login");
  }
};

export default verifyToken;
