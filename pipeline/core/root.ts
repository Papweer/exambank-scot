// The repository's root, from this file's place (pipeline/core/root.ts), so paths never depend on the working directory.

import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
