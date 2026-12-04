import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import fs from 'node:fs';
const pk = generatePrivateKey();
const acct = privateKeyToAccount(pk);
const envPath = new URL('../.env', import.meta.url).pathname;
fs.writeFileSync(envPath, `TEST_PRIVATE_KEY=${pk}\nTEST_ADDRESS=${acct.address}\n`, { mode: 0o600 });
console.log('ADDRESS:', acct.address);
