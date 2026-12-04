// P-018 链上执行共享库：只走 Sepolia 测试网，不碰主网/真钱。
// 私钥只从 ../.env 读，绝不打印、绝不写进任何报告或仓库文件。
import dotenv from 'dotenv';
import fs from 'node:fs';
import {
  createPublicClient, createWalletClient, http, fallback,
  keccak256, toHex, namehash, encodeFunctionData, encodeAbiParameters,
  parseAbi, hexToBytes, bytesToHex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { randomBytes } from 'node:crypto';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

export const RPCS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org',
  'https://rpc.sepolia.ethpandaops.io',
];

export const ADDR = {
  ETHRegistrar: '0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3',
  ETHRegistry: '0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4',
  MockUSDC: '0x240b0316df57887dbbe58b586508b19e633a14aa',
  PublicResolverV2: '0xdc4a563d00f5c3012b699794eb9e13a561be386f',
  VerifiableFactory: '0xda70306c98e97ece36f997a21368e53298572991',
  UserRegistryImpl: '0x0822d199699f0a9d378617817a1439663234a126',
  PermissionedResolverImpl: '0x115eb53f0c60696633855f90b138178fb40b2b2c',
  ERC8004Identity: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
  UniversalResolverV2: '0x24e1d8e068620b647ca097f961a61055f4f42d72',
};
export const ZERO = '0x0000000000000000000000000000000000000000';
export const ZERO32 = '0x' + '00'.repeat(32); // bytes32 零值：makeCommitment/register 的 referrer 是 bytes32，不是 address
export const LABEL = 'dreamscape-agents';
export const PARENT = 'dreamscape-agents.eth';
export const DURATION = 31536000n; // 1 年
export const ENDPOINT_URL = 'https://p-018-ens-agent-directory.dxiao0438.workers.dev';
export const ALL_ROLES = 0x1111111111111111111111111111111111111111111111111111111111111111n;
// ERC-7930 (ENSIP-19) 地址：0001|0000|03|aa36a7|14|<20 字节地址>
export const ERC7930 = {
  ethSepolia: '0x0001000003aa36a700',
  mockUsdcSepolia: '0x0001000003aa36a714240b0316df57887dbbe58b586508b19e633a14aa',
  erc8004Identity: '0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e',
};
export const AGENTS = [
  {
    label: 'researcher',
    capabilities: ['research', 'time', 'crypto-price', 'market-brief'],
    description: 'Research agent: fetches live time and crypto prices over MCP and publishes market briefs. Test agent on Sepolia, no real funds.',
  },
  {
    label: 'trader',
    capabilities: ['trading-signals', 'crypto-price', 'time'],
    description: 'Trading-signal agent: watches live ETH/USD and reports price moves over MCP. Test agent on Sepolia, no real funds.',
  },
  {
    label: 'curator',
    capabilities: ['curation', 'discovery', 'time'],
    description: 'Curation agent: collects and ranks agent capabilities from the ENS directory. Test agent on Sepolia, no real funds.',
  },
];

export function loadAbi(file) {
  const j = JSON.parse(fs.readFileSync(new URL(`./abis/${file}`, import.meta.url), 'utf8'));
  return j.abi || j;
}
export const registrarAbi = loadAbi('ETHRegistrar.json');
export const registryAbi = loadAbi('ETHRegistry.json');
export const resolverAbi = loadAbi('PublicResolverV2.json');
export const mockUsdcAbi = loadAbi('MockUSDC.json');

export const verifiableFactoryAbi = parseAbi([
  'function deployProxy(address implementation, uint256 salt, bytes data) returns (address proxy)',
  'event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)',
]);
export const erc8004Abi = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'event Registered(uint256 indexed agentId, address indexed owner, string agentURI)',
  'function ownerOf(uint256 tokenId) view returns (address)',
]);

export function log(...a) { console.log(new Date().toISOString(), ...a); }
export function txLink(hash) { return `https://sepolia.etherscan.io/tx/${hash}`; }
export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

export function loadState() {
  try { return JSON.parse(fs.readFileSync('/tmp/p018-state.json', 'utf8')); } catch { return {}; }
}
export function saveState(patch) {
  const s = { ...loadState(), ...patch };
  fs.writeFileSync('/tmp/p018-state.json', JSON.stringify(s, null, 2), { mode: 0o600 });
  return s;
}

export async function pickRpc() {
  for (const url of RPCS) {
    try {
      const c = createPublicClient({ chain: sepolia, transport: http(url, { timeout: 15000 }) });
      const b = await c.getBlockNumber();
      log('RPC OK:', url, 'block', String(b));
      return url;
    } catch (e) { log('RPC FAIL:', url, String(e?.message || e).slice(0, 120)); }
  }
  throw new Error('ALL RPC FAIL');
}

export async function clients() {
  const url = await pickRpc();
  const publicClient = createPublicClient({ chain: sepolia, transport: http(url, { timeout: 30000 }) });
  const pk = process.env.TEST_PRIVATE_KEY;
  if (!pk) throw new Error('TEST_PRIVATE_KEY missing from .env');
  const account = privateKeyToAccount(pk);
  const wallet = createWalletClient({ account, chain: sepolia, transport: http(url, { timeout: 30000 }) });
  return { publicClient, wallet, account, url };
}

export async function balance(publicClient, address) {
  const bal = await publicClient.getBalance({ address });
  log('balance:', (Number(bal) / 1e18).toFixed(6), 'SepoliaETH');
  return bal;
}

// 发一笔交易并等收据；先模拟（能提前发现 revert，不花 gas）
export async function sendTx(publicClient, wallet, { address, abi, functionName, args, label }) {
  const sim = await publicClient.simulateContract({
    address, abi, functionName, args, account: wallet.account,
  }).catch((e) => { throw new Error(`SIMULATE FAIL ${label}: ${String(e?.message || e).slice(0, 400)}`); });
  const hash = await wallet.writeContract(sim.request);
  log(`TX SENT ${label}:`, hash, txLink(hash));
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const cost = receipt.gasUsed * (receipt.effectiveGasPrice ?? 0n);
  log(`TX DONE ${label}: status=${receipt.status} gasUsed=${receipt.gasUsed} cost=${(Number(cost) / 1e18).toFixed(6)} ETH block=${receipt.blockNumber}`);
  if (receipt.status !== 'success') throw new Error(`TX REVERTED ${label}: ${hash}`);
  return { hash, receipt };
}

export function agentContext(agent) {
  const name = `${agent.label}.${PARENT}`;
  return JSON.stringify({
    name,
    capabilities: agent.capabilities,
    chains: ['sepolia'],
    description: agent.description,
    endpoints: { mcp: ENDPOINT_URL },
  });
}

export function agentUriJson(agent) {
  const name = `${agent.label}.${PARENT}`;
  return JSON.stringify({
    name,
    description: agent.description,
    endpoints: { mcp: ENDPOINT_URL },
    capabilities: agent.capabilities,
    network: 'sepolia',
    ens: name,
  });
}

export function randomSecret() { return '0x' + Buffer.from(randomBytes(32)).toString('hex'); }
export { keccak256, toHex, namehash, encodeFunctionData, encodeAbiParameters, parseAbi, hexToBytes, bytesToHex };
