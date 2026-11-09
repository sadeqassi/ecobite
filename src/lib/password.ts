import bcrypt from "bcryptjs";

// One place for the bcrypt cost so signup and admin bootstrap always match.
const BCRYPT_COST = 10;

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, BCRYPT_COST);
}
