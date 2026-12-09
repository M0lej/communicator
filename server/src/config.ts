import multer from "multer";

const maxAvatarSize = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxAvatarSize,
    files: 1,
    fields: 10,
    fieldSize: 16 * 1024,
    parts: 11,
  },
});
const isProduction = process.env.NODE_ENV === "production";
const usernamePattern = /^[A-Za-z0-9_]{3,20}$/;
const sessionCookieOptions = {
  httpOnly: true,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  secure: isProduction,
  path: "/",
  maxAge: 5 * 24 * 60 * 60 * 100,
};

export {
  isProduction,
  usernamePattern,
  sessionCookieOptions,
  maxAvatarSize,
  upload,
};
