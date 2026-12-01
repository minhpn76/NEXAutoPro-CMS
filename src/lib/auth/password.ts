import { hash, verify } from "@node-rs/argon2";

/** Argon2id with the library's defaults (memory 19 MiB, 2 passes). */
export const hashPassword = (password: string) => hash(password);
export const verifyPassword = (passwordHash: string, password: string) => verify(passwordHash, password);
