import { createPasswordHash } from "../src/lib/auth";

const password = process.argv[2];

if (!password) {
  console.error('Kullanım: npm run auth:hash -- "güçlü-parolan"');
  process.exit(1);
}

console.log(createPasswordHash(password));
