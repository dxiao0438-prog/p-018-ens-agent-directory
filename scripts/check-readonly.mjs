// 只读检查：钱包余额、父名可用性、注册价、ERC-8004 注册表代码
// 不发交易，不花钱
import { createPublicClient, http } from 'viem';
import { sepolia } from 'viem/chains';
import fs from 'node:fs';

const RPCS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org',
  'https://rpc.sepolia.ethpandaops.io',
];
const ADDR = '0xA7Ae9CDB69Ea650F1fc28FC9cECbA7B9f1a7616E';
const ETH_REGISTRAR = '0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3';
const MOCK_USDC = '0x240b0316df57887dbbe58b586508b19e633a14aa';
const ERC8004_IDENTITY = '0x8004A818BFB912233c491871b3d84c89A494BD9e';

const registrarAbi = JSON.parse(fs.readFileSync('./abis/ETHRegistrar.json', 'utf8')).abi;

async function tryRpc(url) {
  const client = createPublicClient({ chain: sepolia, transport: http(url, { timeout: 15000 }) });
  const block = await client.getBlockNumber();
  return { client, block };
}

let client, block;
for (const url of RPCS) {
  try {
    ({ client, block } = await tryRpc(url));
    console.log('RPC OK:', url, 'block', String(block));
    break;
  } catch (e) {
    console.log('RPC FAIL:', url, e.message.slice(0, 120));
  }
}
if (!client) { console.log('ALL RPC FAIL'); process.exit(1); }

const bal = await client.getBalance({ address: ADDR });
console.log('wallet balance (wei):', bal.toString(), '=', (Number(bal) / 1e18).toFixed(6), 'SepoliaETH');

for (const label of ['dreamscape-agents', 'dreamscape-agents-2026']) {
  try {
    const avail = await client.readContract({ address: ETH_REGISTRAR, abi: registrarAbi, functionName: 'isAvailable', args: [label] });
    console.log(`isAvailable(${label}.eth):`, avail);
    if (avail) {
      const [base, premium] = await client.readContract({ address: ETH_REGISTRAR, abi: registrarAbi, functionName: 'getRegisterPrice', args: [label, 31536000n, MOCK_USDC] });
      console.log(`  1y price MockUSDC: base=${base} premium=${premium} (6 decimals => $${Number(base + premium) / 1e6})`);
    }
  } catch (e) { console.log(`isAvailable(${label}) ERROR:`, e.message.slice(0, 200)); }
}

const code8004 = await client.getCode({ address: ERC8004_IDENTITY });
console.log('ERC-8004 IdentityRegistry code bytes:', code8004 ? (code8004.length - 2) / 2 : 0);
const codeUsdc = await client.getCode({ address: MOCK_USDC });
console.log('MockUSDC code bytes:', codeUsdc ? (codeUsdc.length - 2) / 2 : 0);
const minCommit = await client.readContract({ address: ETH_REGISTRAR, abi: registrarAbi, functionName: 'MIN_COMMITMENT_AGE' });
const minDur = await client.readContract({ address: ETH_REGISTRAR, abi: registrarAbi, functionName: 'MIN_REGISTER_DURATION' });
console.log('MIN_COMMITMENT_AGE (s):', String(minCommit), ' MIN_REGISTER_DURATION (s):', String(minDur));
