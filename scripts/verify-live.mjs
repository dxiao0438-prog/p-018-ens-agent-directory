// 只读验证：经 Sepolia Universal Resolver 实读名字记录（不发交易，不花钱）
// 用法：node verify-live.mjs [ens名字]，默认 researcher.dreamscape-agents.eth
import { createPublicClient, http } from 'viem';
import { getEnsAddress, getEnsText } from 'viem/ens';
import { sepolia } from 'viem/chains';

const UNIVERSAL = '0x24e1d8e068620b647ca097f961a61055f4f42d72';
const RPCS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org',
  'https://rpc.sepolia.ethpandaops.io',
];

let client;
for (const url of RPCS) {
  try {
    client = createPublicClient({ chain: sepolia, transport: http(url, { timeout: 15000 }) });
    const block = await client.getBlockNumber();
    console.log('RPC OK:', url, 'block', String(block));
    break;
  } catch (e) { console.log('RPC FAIL:', url); }
}
if (!client) { console.error('no RPC available'); process.exit(1); }

const name = process.argv[2] || 'researcher.dreamscape-agents.eth';
const addr = await getEnsAddress(client, { name, universalResolverAddress: UNIVERSAL });
console.log(name, '-> address:', addr);
for (const key of ['agent-context', 'agent-endpoint', 'agent-endpoint[mcp]', 'agent-registration', 'payment-asset', 'payment-chain', 'payment-preference']) {
  const v = await getEnsText(client, { name, key, universalResolverAddress: UNIVERSAL })
    .catch((e) => 'ERR ' + String(e?.message || e).slice(0, 120));
  console.log(key, '=>', typeof v === 'string' ? v.slice(0, 400) : v);
}
