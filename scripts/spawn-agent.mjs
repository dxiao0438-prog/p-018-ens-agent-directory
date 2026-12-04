// spawn-agent.mjs — 舰队 spawn 脚本：签发一个新子名 agent 并写基础记录
// 用法：node spawn-agent.mjs <subname> [description]
// 例如：node spawn-agent.mjs scout1 "Scout agent: probes new markets over MCP."
// 需要 ../.env 里的测试钱包私钥（父名持有者签名）。只走 Sepolia 测试网。
import {
  ADDR, PARENT, ERC7930, ENDPOINT_URL, ALL_ROLES,
  clients, balance, sendTx, log, txLink, saveState, loadState,
  registryAbi, encodeFunctionData, keccak256, toHex,
} from './lib.mjs';
import { packetToBytes } from 'viem/ens';
import { toHex as toHexViem } from 'viem';

const label = process.argv[2];
const description = process.argv[3] || `Scout agent ${label}: spawned from the ${PARENT} fleet. Test agent on Sepolia, no real funds.`;
if (!label || !/^[a-z0-9-]+$/.test(label)) {
  console.error('用法：node spawn-agent.mjs <subname> [description]（小写字母/数字/连字符）');
  process.exit(1);
}
const st = loadState();
if (!st.subregistry || !st.permissionedResolver || !st.parentExpiry) {
  throw new Error('state 不完整（缺 subregistry / permissionedResolver / parentExpiry），先跑阶段 A/B2');
}
const name = `${label}.${PARENT}`;
const { publicClient, wallet, account } = await clients();
await balance(publicClient, account.address);

// 已注册检查
const subreg = st.subregistry;
const status = await publicClient.readContract({
  address: subreg, abi: registryAbi, functionName: 'getStatus',
  args: [BigInt(keccak256(toHex(label)))],
});
if (Number(status) === 2) throw new Error(`${name} 已注册（REGISTERED），换个名字`);

// 1. 注册子名（直接配 PermissionedResolver，省一笔 setResolver 交易）
const { hash: regHash } = await sendTx(publicClient, wallet, {
  address: subreg, abi: registryAbi, functionName: 'register',
  args: [label, account.address, '0x0000000000000000000000000000000000000000', st.permissionedResolver, ALL_ROLES, BigInt(st.parentExpiry)],
  label: `register subname ${name}`,
});

// 3. 写基础记录
const permAbi = (await import('viem')).parseAbi([
  'function setAddress(bytes name, uint256 coinType, bytes addrBytes)',
  'function setText(bytes name, string key, string value)',
  'function multicall(bytes[] data) returns (bytes[])',
]);
const dns = toHexViem(packetToBytes(name));
const enc = (fn, args) => encodeFunctionData({ abi: permAbi, functionName: fn, args });
const ctx = JSON.stringify({
  name, capabilities: ['scout', 'time', 'crypto-price'], chains: ['sepolia'],
  description, endpoints: { mcp: ENDPOINT_URL },
});
const { hash: recHash } = await sendTx(publicClient, wallet, {
  address: st.permissionedResolver, abi: permAbi, functionName: 'multicall',
  args: [[
    enc('setAddress', [dns, 60n, account.address]),
    enc('setText', [dns, 'agent-context', ctx]),
    enc('setText', [dns, 'agent-endpoint[mcp]', ENDPOINT_URL]),
    enc('setText', [dns, 'agent-endpoint', ENDPOINT_URL]),
    enc('setText', [dns, 'payment-asset', 'MockUSDC']),
    enc('setText', [dns, 'payment-chain', 'sepolia']),
  ]],
  label: `records ${name}`,
});

// 4. 验证
const addr = await publicClient.getEnsAddress({ name });
const ep = await publicClient.getEnsText({ name, key: 'agent-endpoint' });
log(`VERIFY ${name}: address=${addr} endpoint=${ep}`);
log(`SPAWN DONE: ${name}`);
log('  register:', txLink(regHash));
log('  records :', txLink(recHash));
saveState({ [`spawn_${label}`]: { regTx: regHash, recordsTx: recHash } });
