// 阶段 B2：部署 per-account PermissionedResolver → 把父名+3 子名的 resolver 指过去 → 写全部记录
// 用法：node stage-b2-resolver.mjs
import {
  ADDR, ZERO, PARENT, AGENTS, ERC7930, ENDPOINT_URL, ALL_ROLES,
  clients, balance, sendTx, log, txLink, saveState, loadState,
  registryAbi, verifiableFactoryAbi,
  keccak256, toHex, namehash, encodeFunctionData, encodeAbiParameters, hexToBytes,
} from './lib.mjs';
import { packetToBytes } from 'viem/ens';

const st = loadState();
if (!st.subregistry) throw new Error('state 里没有 subregistry，先跑阶段 B');
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address);
await balance(publicClient, account.address);

const permissionedResolverAbi = (await import('viem')).parseAbi([
  'function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)',
  'function setAddress(bytes name, uint256 coinType, bytes addrBytes)',
  'function setText(bytes name, string key, string value)',
  'function setData(bytes name, string key, bytes value)',
  'function multicall(bytes[] data) returns (bytes[])',
  'function grantSetterRoles(bytes setter, address account)',
  'function grantRootRoles(uint256 roleBitmap, address account)',
  'function supportsInterface(bytes4 interfaceId) view returns (bool)',
  'function addr(bytes32 node) view returns (address)',
  'function text(bytes32 node, string key) view returns (string)',
  'function data(bytes32 node, string key) view returns (bytes)',
  'function resolve(bytes name, bytes data) view returns (bytes)',
]);

const dns = (name) => toHex(packetToBytes(name));
const ROLE_SET_RESOLVER = 1n << 24n;

// 0. 查父名上我们持有的角色（确认能否 setResolver）
const parentLabelhash = BigInt(keccak256(toHex('dreamscape-agents')));
const parentRoles = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'roles', args: [parentLabelhash, account.address],
});
log('roles on parent name:', '0x' + parentRoles.toString(16));
log('has ROLE_SET_RESOLVER on parent:', (parentRoles & ROLE_SET_RESOLVER) !== 0n);

// 1. 部署 PermissionedResolver proxy（salt = keccak256("OwnedResolver", owner, 0)）
let resolver = st.permissionedResolver;
if (!resolver) {
  const salt = BigInt(keccak256(encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }],
    [keccak256(toHex('OwnedResolver')), account.address, 0n],
  )));
  const initData = encodeFunctionData({
    abi: permissionedResolverAbi, functionName: 'initialize',
    args: [[{ account: account.address, roleBitmap: ALL_ROLES }], []],
  });
  const { hash, receipt } = await sendTx(publicClient, wallet, {
    address: ADDR.VerifiableFactory, abi: verifiableFactoryAbi, functionName: 'deployProxy',
    args: [ADDR.PermissionedResolverImpl, salt, initData], label: 'deployProxy PermissionedResolver',
  });
  const logs = (await import('viem')).parseEventLogs({
    abi: verifiableFactoryAbi, eventName: 'ProxyDeployed', logs: receipt.logs,
  });
  resolver = logs[0].args.proxyAddress;
  log('PermissionedResolver proxy deployed:', resolver);
  saveState({ resolverTx: hash, permissionedResolver: resolver });
} else {
  log('resolver already deployed:', resolver);
}

// 2. 父名 setResolver（ETHRegistry）
await sendTx(publicClient, wallet, {
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'setResolver',
  args: [parentLabelhash, resolver], label: 'setResolver parent -> PermissionedResolver',
});

// 3. 3 子名 setResolver（subregistry 上，anyId = 子名 labelhash）
for (const agent of AGENTS) {
  const lh = BigInt(keccak256(toHex(agent.label)));
  await sendTx(publicClient, wallet, {
    address: st.subregistry, abi: registryAbi, functionName: 'setResolver',
    args: [lh, resolver], label: `setResolver ${agent.label} -> PermissionedResolver`,
  });
}
const checkRes = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'getResolver', args: ['dreamscape-agents'],
});
log('getResolver(parent) now =', checkRes, checkRes.toLowerCase() === resolver.toLowerCase() ? 'OK' : 'MISMATCH');

// 4. 写记录（DNS-encoded name + multicall / 名）
const { agentContext } = await import('./lib.mjs');
const fleetCtx = JSON.stringify({
  name: PARENT,
  capabilities: ['fleet', 'directory', 'spawn'],
  chains: ['sepolia'],
  description: 'Agent fleet namespace for the P-018 ENS Agent Directory (ETHGlobal Agentic Markets). Spawn agent subnames under this name; each agent publishes its MCP endpoint and ERC-8004 registration on-chain.',
  agents: AGENTS.map((a) => `${a.label}.${PARENT}`),
});
async function writeRecords(name, calls, label) {
  const { hash } = await sendTx(publicClient, wallet, {
    address: resolver, abi: permissionedResolverAbi, functionName: 'multicall',
    args: [calls], label,
  });
  return hash;
}
const enc = (fn, args) => encodeFunctionData({ abi: permissionedResolverAbi, functionName: fn, args });

const parentHash = await writeRecords(PARENT, [
  enc('setAddress', [dns(PARENT), 60n, account.address]),
  enc('setText', [dns(PARENT), 'agent-context', fleetCtx]),
], 'parent records multicall (addr+context)');

for (const agent of AGENTS) {
  const name = `${agent.label}.${PARENT}`;
  const d = dns(name);
  const hash = await writeRecords(name, [
    enc('setAddress', [d, 60n, account.address]),
    enc('setText', [d, 'agent-context', agentContext(agent)]),
    enc('setText', [d, 'agent-endpoint[mcp]', ENDPOINT_URL]),
    enc('setText', [d, 'agent-endpoint', ENDPOINT_URL]),
    enc('setText', [d, 'payment-preference', `${ERC7930.mockUsdcSepolia},${ERC7930.ethSepolia}`]),
    enc('setText', [d, 'payment-asset', 'MockUSDC']),
    enc('setText', [d, 'payment-chain', 'sepolia']),
    enc('setData', [d, `account[${ERC7930.ethSepolia}][0]`, account.address]),
  ], `records multicall ${name}`);
  saveState({ [`recordsTx_${agent.label}`]: hash });
}
saveState({ parentRecordsTx: parentHash });

// 5. 验证：Universal Resolver 实读（与前端同一 viem 调用）
for (const name of [PARENT, ...AGENTS.map((a) => `${a.label}.${PARENT}`)]) {
  const addr = await publicClient.getEnsAddress({ name });
  const ctx = await publicClient.getEnsText({ name, key: 'agent-context' });
  const ep = await publicClient.getEnsText({ name, key: 'agent-endpoint' });
  const epm = await publicClient.getEnsText({ name, key: 'agent-endpoint[mcp]' });
  const pa = await publicClient.getEnsText({ name, key: 'payment-asset' });
  log(`VERIFY ${name}: address=${addr} endpoint=${ep} endpoint[mcp]=${epm} payment-asset=${pa} context_len=${ctx ? ctx.length : null}`);
}
await balance(publicClient, account.address);
log('STAGE B2 DONE. resolver:', resolver);
